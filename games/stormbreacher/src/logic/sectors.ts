// The sectors of M1's front (SB-2210, SB-2220): a sector is cleared when the mech has gone in, no enemy is left in it
// and its goals are down, secured when enough of the infantry has reached its hold line, and then counterattacked once
// before it is stable.
// The game asks these pure functions, so a node test runs them without a page; game.ts is not imported (game.ts imports
// this file). +z is the sea.
import { clamp, type Rng } from '@engine/core/index.ts';
import { ENEMIES } from '../data/enemies.ts';
import { FORTRESS_TUNE, GATE_SHUTTER } from '../data/fortress.ts';
import { PROP_SIZE } from '../data/props.ts';
import { HOLD_TUNE, M1_SECTORS, SECTOR_TUNE, SWEEP_TUNE, type Sector, type SectorId } from '../data/sectors.ts';
import { SPAWN_AHEAD_TUNE } from '../data/trickle.ts';
import type { MapBounds, Prop } from '../data/types.ts';
import { rectDistance, type GroundRect } from '@engine/world/index.ts';
import type { Crowd, Soldier } from './crowd.ts';
import { sideEdge, wallSide, yardHalfX } from './fortressSide.ts';

// 'secured' is only the step between a secured sector and its counterattack: stepSectors moves a sector on to 'counter'
// in the same frame, so a state that is read between frames never holds it (a test may set it).
export type SectorPhase = 'idle' | 'advancing' | 'secured' | 'counter' | 'stable';

export interface SectorsState {
  phase: SectorPhase[]; // one for each sector of M1_SECTORS, front to back
  counterLeft: number[]; // the counterattack enemies not put out yet (count)
  counterT: number[]; // the seconds to the next counterattack enemy (s)
  counterIds: string[][]; // the counterattack enemies put out, by id
  arrived: number[]; // the soldiers at the hold line when the sector was secured
  weak: boolean[]; // whether the hold was weak when it became stable
  frontAt: number[]; // the game time the sector became the front, as the one before it was secured (s); -1 before (SB-2310)
  securedAt: number[]; // the game time the sector was secured (s); -1 before (SB-2310)
  sweptZ: number[]; // how far into the sector the mech has swept the infantry's line (m; SB-2319), front to back
}

// What the sectors need to know of one enemy or one target.
interface SectorFoe {
  id: string;
  z: number;
  y?: number; // above 0 while it stands on a wall's top or falls from it (SB-2304)
  hp: number;
  awake?: boolean; // false for one put out asleep; it does not hold the sweep until a script wakes it (SB-2319)
}

interface SectorTarget {
  kind: string;
  hp: number;
}

// What a frame of the sectors needs: the mech, the enemies and targets, the ground's rects, the infantry's crowd, the
// map's edges, its props (for the cover a secured sector's soldiers post behind) and the script's state its goals read.
export interface SectorWorld {
  mech: { z: number };
  enemies: readonly SectorFoe[];
  targets: readonly SectorTarget[];
  rects: readonly GroundRect[];
  battle: { crowd: Crowd };
  bounds: MapBounds;
  props: readonly Prop[];
  flags: readonly string[];
  wardenDown: boolean;
  holding?: boolean; // field 1's counterattack is replaced by the last stand's waves, so the sector waits on it (SB-2361)
}

// What a sector's goals are read against: the targets, the script's flags and whether the mid boss is down.
export interface SectorGoalView {
  targets: readonly SectorTarget[];
  flags: readonly string[];
  wardenDown: boolean;
}

export type SectorEvent =
  | { kind: 'sectorCleared'; sector: SectorId }
  | { kind: 'sectorSecured'; sector: SectorId }
  | { kind: 'sectorCounter'; sector: SectorId }
  | { kind: 'sectorSpawn'; sector: SectorId; x: number; z: number; y?: number }
  | { kind: 'sectorStable'; sector: SectorId; weak: boolean };

export interface SectorHold {
  holdZ: number; // where the infantry waits now (m)
  held: boolean; // whether it waits there instead of walking on
}

// What a sector needs to know of a blast point: the line it belongs to (null for the pillbox and fortress points).
export interface BlastLine {
  id: string;
  line: number | null;
}

// The sweep's landward stop before the fortress's sea wall and its gate's shutter (SB-2319): the wall's seaward face plus
// wallGap, so a hold line that would start inside the wall stops short of it instead.
const SWEEP_WALL_Z = GATE_SHUTTER.z + FORTRESS_TUNE.wallT / 2 + SWEEP_TUNE.wallGap;
// The landward side of the same band: a line that falls between the two would stand in the wall's thickness, in the
// gate's opening, so it waits at the seaward face until the mech is well past the wall instead.
const SWEEP_WALL_FAR_Z = GATE_SHUTTER.z - FORTRESS_TUNE.wallT / 2 - SWEEP_TUNE.wallGap;

// Where a sector's sweep starts: its sea-side edge, or the seaward face of the fortress wall when that edge lies inside
// the wall (yard and the sectors past it; SB-2319).
function sweepStartZ(sector: Sector): number {
  return Math.max(sector.seaZ, SWEEP_WALL_Z);
}

export function newSectors(): SectorsState {
  const none = () => M1_SECTORS.map(() => 0);
  return {
    phase: M1_SECTORS.map(() => 'idle'),
    counterLeft: none(),
    counterT: none(),
    counterIds: M1_SECTORS.map(() => []),
    arrived: none(),
    weak: M1_SECTORS.map(() => false),
    // the beach is the front from the start; the others wait until the sector before them is secured
    frontAt: M1_SECTORS.map((_sector, i) => (i === 0 ? 0 : -1)),
    securedAt: M1_SECTORS.map(() => -1),
    // each sector's sweep waits at its sea-side edge until the mech goes into it
    sweptZ: M1_SECTORS.map(sweepStartZ),
  };
}

const POST_COVER_GAP = 1.5; // how far landward of a cover's face a soldier posts (m)
const POST_EDGE = 3; // how far inside the map's side edges a spread post stays (m)
const POST_CLEAR = 0.8; // how far off a blocking rect a post stays, so no soldier stands inside a wall or a block (m)
// The depths inside a spawn rectangle that counterPoint tries, as a share of its depth: the middle first, then two others,
// so a rect whose middle is covered still has somewhere inside it to come out at (SB-2285).
const ZONE_DEPTHS = [0.5, 0.25, 0.75] as const;
// How far a counterattack point slides along x (2m at a time) to get clear of a rect before it gives up.
const COUNTER_SLIDES = 10;

// The living soldiers at or past `holdZ` (within arriveBand of it, on the landward side), and every soldier that has
// taken a post in a secured sector: a posted soldier counts as arrived however far behind the line it stands (SB-2262).
export function arrivedSoldiers(crowd: Crowd, holdZ: number): Soldier[] {
  return crowd.soldiers.filter(
    soldier => soldier.alive && (soldier.post !== null || soldier.z <= holdZ + SECTOR_TUNE.arriveBand),
  );
}

// The covering things of a sector: its blocking rects (a blown prop is already out of `rects`) and its craters, which
// are no blockers but still make a place to lie behind.
function coverRects(sector: Sector, rects: readonly GroundRect[], props: readonly Prop[]): GroundRect[] {
  const covers: GroundRect[] = [];
  for (const rect of rects) {
    if (rect.z < sector.landZ || rect.z > sector.seaZ) continue;
    covers.push(rect);
  }
  const crater = PROP_SIZE.crater;
  for (const prop of props) {
    if (prop.kind !== 'crater' || prop.z < sector.landZ || prop.z > sector.seaZ) continue;
    covers.push({
      x: prop.x,
      z: prop.z,
      halfW: (crater.w * prop.scale) / 2,
      halfD: (crater.d * prop.scale) / 2,
      yaw: prop.yaw,
    });
  }
  return covers;
}

// The post behind a cover: squarely on its seaward side, `POST_COVER_GAP` off its face. The enemy comes from the land,
// so the cover's shadow falls seaward (+z). A turned rect's reach along z is its two half-lengths turned into that axis.
function coverPost(cover: GroundRect): { x: number; z: number } {
  const reachZ = Math.abs(Math.sin(cover.yaw)) * cover.halfW + Math.abs(Math.cos(cover.yaw)) * cover.halfD;
  return { x: cover.x, z: cover.z + reachZ + POST_COVER_GAP };
}

// Whether a soldier could stand at the point: no blocking rect (a wall, a block, a hedgehog) within POST_CLEAR of it.
function standable(rects: readonly GroundRect[], x: number, z: number): boolean {
  return rects.every(rect => rectDistance(rect, x, z) >= POST_CLEAR);
}

// The places `count` soldiers post at in a secured sector (SB-2262): the seaward side of the sector's cover first (out of
// the land enemy's sight), spread along the sector's width, and then the sector's hold line across the map's width when
// there is not enough cover. The points are distinct, inside the sector and the map (never in the sea) and its `postRange`
// when it has one, and clear of the blocking rects, sorted by x. Pure, so a node test can read the choice.
export function sectorPosts(
  sector: Sector,
  bounds: MapBounds,
  rects: readonly GroundRect[],
  props: readonly Prop[],
  count: number,
): { x: number; z: number }[] {
  const want = Math.max(0, Math.floor(count));
  if (want === 0) return [];
  const minZ = Math.max(Math.min(sector.landZ, sector.seaZ), bounds.minZ);
  const maxZ = Math.min(Math.max(sector.landZ, sector.seaZ), bounds.maxZ);
  // a sector inside the fortress keeps its posts between the walls (its `postRange`), where the sea gate leads
  const minX = Math.max(bounds.minX + POST_EDGE, sector.postRange?.minX ?? -Infinity);
  const maxX = Math.min(bounds.maxX - POST_EDGE, sector.postRange?.maxX ?? Infinity);
  const covers = coverRects(sector, rects, props)
    .map(cover => {
      const post = coverPost(cover);
      return { x: Math.min(Math.max(post.x, minX), maxX), z: post.z };
    })
    .filter(post => post.z >= minZ && post.z <= maxZ && standable(rects, post.x, post.z))
    .sort((a, b) => a.x - b.x || a.z - b.z);
  const posts: { x: number; z: number }[] = [];
  // Pick the covers evenly through the sorted list, so the posts do not all gather at one end of the sector.
  const picked = Math.min(want, covers.length);
  for (let i = 0; i < picked; i++) {
    posts.push(covers[Math.floor((i * covers.length) / picked)]);
  }
  // Not enough cover: the rest stand across the sector's width on its hold line.
  const rest = want - posts.length;
  if (rest > 0) {
    const z = Math.min(Math.max(sector.holdZ, minZ), maxZ);
    for (let i = 0; i < rest; i++) {
      const base = rest === 1 ? (minX + maxX) / 2 : minX + ((maxX - minX) * (i + 0.5)) / rest;
      // a point a rect covers (the hold line can cross a hedgehog line) slides along x until it is clear
      let x = base;
      for (let move = 1; move <= 20 && !standable(rects, x, z); move++) {
        const slid = base + (move % 2 === 1 ? 1 : -1) * Math.ceil(move / 2) * 1.5;
        x = Math.min(Math.max(slid, minX), maxX);
      }
      posts.push({ x, z });
    }
  }
  return posts.sort((a, b) => a.x - b.x || a.z - b.z);
}

// Gives every soldier that has just reached the sector's hold line a post in the sector; one posted in an earlier
// sector keeps its place.
function postArrived(world: SectorWorld, sector: Sector): void {
  const crowd = world.battle.crowd;
  const fresh = arrivedSoldiers(crowd, sector.holdZ).filter(soldier => soldier.post === null);
  const posts = sectorPosts(sector, world.bounds, world.rects, world.props, fresh.length);
  // soldiers and posts both go in x order, so the ones walking to their posts do not cross each other
  fresh.sort((a, b) => a.x - b.x);
  for (let i = 0; i < fresh.length; i++) {
    fresh[i].post = posts[i];
    fresh[i].waited = true;
  }
}

// Lets some posted soldiers go on with the line when the next sector is cleared: `stayShare` of them keep the ground
// they took, and the rest walk on to the new waiting line. The pick needs no draw of its own.
export function releasePosts(crowd: Crowd, stayShare: number): void {
  const posted = crowd.soldiers.filter(soldier => soldier.alive && soldier.post !== null);
  // at least one goes on, so the line always has a soldier to walk to the new hold
  const share = Math.round(posted.length * Math.min(1, Math.max(0, stayShare)));
  const stay = Math.max(0, Math.min(posted.length - 1, share));
  for (let i = stay; i < posted.length; i++) posted[i].post = null;
}

// Whether any of a sector's goals still stands (SB-2283): a target of the goal's kind with health left, a flag not yet
// raised, or the mid boss not down. A sector with no goals has none standing.
export function goalsStanding(sector: Sector, view: SectorGoalView): boolean {
  for (const goal of sector.goals ?? []) {
    if (goal.kind === 'target') {
      if (view.targets.some(target => target.kind === goal.target && target.hp > 0)) return true;
    } else if (goal.kind === 'flag') {
      if (!view.flags.includes(goal.name)) return true;
    } else if (!view.wardenDown) {
      return true;
    }
  }
  return false;
}

// Whether an enemy still above the ground stands over one of the sector's own wall-top spawn rectangles (SB-2304), or
// has dropped from it and is seaward of it. Its wall lies past the sector's landZ, so the z band alone would not count it.
function onOwnWall(sector: Sector, enemy: SectorFoe): boolean {
  if (enemy.y === undefined || enemy.y <= 0) return false;
  return (sector.spawn ?? []).some(zone => zone.y !== undefined && enemy.z >= zone.minZ);
}

// Whether a sector has no living enemy left in it. Its enemies count from its landZ to seaMargin past its seaZ, so the
// margin overlaps the sector seaward of it (an enemy there counts for both; the sectors are looked at front to back, so
// the front one decides); the sector's goals have to be down too.
function sectorClear(sector: Sector, world: SectorWorld): boolean {
  if (world.mech.z > sector.seaZ - SECTOR_TUNE.enterDepth) return false;
  for (const enemy of world.enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.z > sector.seaZ + SECTOR_TUNE.seaMargin) continue;
    if (enemy.z < sector.landZ && !onOwnWall(sector, enemy)) continue;
    return false;
  }
  if (goalsStanding(sector, world)) return false;
  return true;
}

// The living soldiers that walk with the line: the ones posted in an earlier sector hold that ground and are not asked
// to come (SB-2320).
function walkingSoldiers(crowd: Crowd): Soldier[] {
  return crowd.soldiers.filter(soldier => soldier.alive && soldier.post === null);
}

// Whether `need` soldiers that walk with the line stand at the sector's hold line (SB-2320): a fixed number for the
// sector, not a share of the living, so a thinned line has to wait for the reserve or the thin trickle to reach it.
// With every soldier down nothing is secured; the refill in game.ts puts the next wave out instead.
function sectorSecured(crowd: Crowd, holdZ: number, need: number): boolean {
  if (!crowd.soldiers.some(soldier => soldier.alive)) return false;
  // With none of the walking ones left the sector is taken as it is, so posts alone never shut the front.
  const walking = walkingSoldiers(crowd);
  if (walking.length === 0) return true;
  return walking.filter(soldier => soldier.z <= holdZ + SECTOR_TUNE.arriveBand).length >= need;
}

// The front sector's need and how many soldiers it is short of (SB-2320), for the HUD and the game's top-up. Only a
// sector still to be secured (idle or advancing) has one. While it is advancing the soldiers that count are the walking
// ones; while it is idle the posted ones are about to be let go with the line, so every living soldier is counted.
// `null` when no sector is waiting on soldiers.
export function frontNeed(state: SectorsState, crowd: Crowd): { need: number; short: number } | null {
  const front = state.phase.findIndex(phase => phase !== 'stable');
  const phase = front >= 0 ? state.phase[front] : undefined;
  if (phase !== 'idle' && phase !== 'advancing') return null;
  const need = M1_SECTORS[front].need;
  const have =
    phase === 'idle' ? crowd.soldiers.filter(soldier => soldier.alive).length : walkingSoldiers(crowd).length;
  // an advancing sector with no walking soldier at all is taken as it is, so it is short of nothing
  const idleOut = phase === 'advancing' && have === 0;
  return { need, short: idleOut ? 0 : Math.max(0, need - have) };
}

// The i-th point the counterattack comes out at (SB-2220, SB-2285). A sector with spawn rectangles (`cband`, `gate`) puts
// it in one of them: the i-th one is given to rect `i % zones.length`, at the middle of that rect's depth, and spread
// evenly along its width with the other counterattacks given to the same rect. A sector without them keeps the old band:
// z is counterBack inland of the sector's land-side edge, and x runs evenly from -counterSpread to +counterSpread. A point
// that a ground rect covers is moved 2m at a time along x, inside the rect's width for a zone; if it is still covered
// after ten moves, a zone tries other depths inside the rect, and the last point tried is used if every one is covered,
// so the counterattack always comes out. A rectangle on a wall's top (SB-2304) is not held to the ground rects: the
// point stands over that wall on purpose, and its y comes back with it.
export function counterPoint(
  sector: Sector,
  index: number,
  rects: readonly GroundRect[],
): { x: number; z: number; y?: number } {
  const radius = ENEMIES[SECTOR_TUNE.counterKind].radius;
  const clear = (x: number, z: number): boolean => rects.every(rect => rectDistance(rect, x, z) > radius);
  const zones = sector.spawn;
  if (zones !== undefined && zones.length > 0) {
    const zone = zones[index % zones.length];
    // the counterattacks this rect holds, and which of them this one is
    const count = Math.floor((sector.counter - 1 - (index % zones.length)) / zones.length) + 1;
    const slot = Math.floor(index / zones.length);
    const base = zone.minX + ((zone.maxX - zone.minX) * (slot + 0.5)) / count;
    // a rectangle with a height stands on its wall, so no ground rect can cover it
    const raised = zone.y !== undefined;
    const at = (x: number, z: number): { x: number; z: number; y?: number } =>
      raised ? { x, z, y: zone.y } : { x, z };
    let last = at(base, (zone.minZ + zone.maxZ) / 2);
    // the middle of the rect first; if that is covered even after sliding, other depths inside it
    for (const depth of ZONE_DEPTHS) {
      const z = zone.minZ + (zone.maxZ - zone.minZ) * depth;
      for (let move = 0; move <= COUNTER_SLIDES; move++) {
        const x = Math.min(base + move * 2, zone.maxX);
        last = at(x, z);
        if (raised || clear(x, z)) return last;
      }
    }
    return last;
  }
  const z = sector.landZ - SECTOR_TUNE.counterBack;
  const spread = SECTOR_TUNE.counterSpread;
  const base = sector.counter <= 1 ? 0 : -spread + (2 * spread * index) / (sector.counter - 1);
  let x = base;
  for (let move = 0; move <= COUNTER_SLIDES; move++) {
    x = base + move * 2;
    if (clear(x, z)) break;
  }
  return { x, z };
}

// A point kept off the mech's back (SB-2331): one at the mech's back comes out of the band `minAhead` in front of it
// instead; a spawn rectangle's point moves only once the mech is past it. A point of the band (or a moved one) beyond a
// fortress wall from the mech, or beside the fortress, comes out on the mech's side of that wall. Both a sector's
// counterattack and the last stand's waves go through this rule (SB-2361).
function pointAhead(
  point: { x: number; z: number; y?: number },
  sector: Sector,
  index: number,
  world: Pick<SectorWorld, 'mech' | 'rects'>,
  placed: boolean,
): { x: number; z: number; y?: number } {
  let at = point;
  if (point.z > world.mech.z - (placed ? 0 : SPAWN_AHEAD_TUNE.minAhead)) {
    at = counterPoint(
      { ...sector, spawn: undefined, landZ: world.mech.z - SPAWN_AHEAD_TUNE.minAhead },
      index,
      world.rects,
    );
  } else if (placed) {
    return point;
  }
  const side = wallSide(world.mech.z);
  if (side === 2 || wallSide(at.z, at.x) === side) return at;
  // as far ahead of the mech as its side of the walls allows
  const landZ = Math.max(sideEdge(side) + SECTOR_TUNE.counterBack, world.mech.z - SPAWN_AHEAD_TUNE.minAhead);
  const near = counterPoint({ ...sector, spawn: undefined, landZ }, index, world.rects);
  // inside the fortress the band keeps off the side walls, so nothing comes out beside it
  return side === 1 ? { ...near, x: clamp(near.x, -yardHalfX(), yardHalfX()) } : near;
}

// The i-th counterattack point as counterPoint gives it, kept off the mech's back (SB-2331).
function counterPointAhead(
  sector: Sector,
  index: number,
  world: Pick<SectorWorld, 'mech' | 'rects'>,
): { x: number; z: number; y?: number } {
  const placed = sector.spawn !== undefined && sector.spawn.length > 0;
  return pointAhead(counterPoint(sector, index, world.rects), sector, index, world, placed);
}

// Where one enemy of the last stand's waves comes out (SB-2361): one point in three on the band landward of field 1's
// hold line, and one from each flank of the map, so the line is pressed from the front and both sides. The point goes
// through the counterattack's rules, so it never comes out at the mech's back or beyond a fortress wall. 仮。遊んで直す.
export function lastStandPoint(
  sector: Sector,
  slot: number,
  world: Pick<SectorWorld, 'mech' | 'rects' | 'bounds'>,
  rng: Rng,
): { x: number; z: number } {
  const band = slot % 3;
  const z = sector.holdZ - HOLD_TUNE.frontBack - rng.rand(0, HOLD_TUNE.frontDepth);
  if (band === 0) {
    const point = { x: rng.rand(-HOLD_TUNE.frontSpread, HOLD_TUNE.frontSpread), z };
    // the counterattack's spread has a fixed number of slots, so a long hold does not walk its fallback off the map
    const spreadSlot = sector.counter > 0 ? slot % sector.counter : 0;
    return pointAhead(point, sector, spreadSlot, world, false);
  }
  const side = band === 1 ? -1 : 1;
  const edge = side < 0 ? world.bounds.minX + HOLD_TUNE.sideInset : world.bounds.maxX - HOLD_TUNE.sideInset;
  const point = { x: edge - side * rng.rand(0, HOLD_TUNE.sideWidth), z };
  return pointAhead(point, sector, slot, world, false);
}

// Moves the sectors on by one frame. Only the frontmost sector that is not stable is looked at, so the ones behind it
// wait until it is stable in turn. A secured sector's arriving soldiers take posts there, and a sector cleared lets
// some of the posted ones stay and sends the rest on (SB-2262). Gives back the events of a sector cleared, secured,
// counterattacked or made stable this frame, and of each counterattack enemy to put out.
export function stepSectors(state: SectorsState, world: SectorWorld, dt: number): SectorEvent[] {
  for (let i = 0; i < M1_SECTORS.length; i++) {
    const phase = state.phase[i];
    if (phase === 'stable') continue;
    const sector = M1_SECTORS[i];
    if (phase === 'idle') {
      if (!sectorClear(sector, world)) return [];
      state.phase[i] = 'advancing';
      // the line moves on: some of the posted infantry stays in the ground it took, the rest walk to the new line
      releasePosts(world.battle.crowd, SECTOR_TUNE.postStayShare);
      return [{ kind: 'sectorCleared', sector: sector.id }];
    }
    if (phase === 'advancing' || phase === 'secured') {
      if (phase === 'advancing' && !sectorSecured(world.battle.crowd, sector.holdZ, sector.need)) return [];
      state.arrived[i] = arrivedSoldiers(world.battle.crowd, sector.holdZ).filter(
        soldier => soldier.post === null,
      ).length;
      if (phase === 'advancing') postArrived(world, sector);
      state.phase[i] = 'counter';
      state.counterLeft[i] = sector.counter;
      state.counterT[i] = SECTOR_TUNE.counterEvery;
      state.counterIds[i] = [];
      return [
        { kind: 'sectorSecured', sector: sector.id },
        { kind: 'sectorCounter', sector: sector.id },
      ];
    }
    if (phase === 'counter' && world.holding === true && sector.id === 'field1') {
      // field 1's counterattack is the last stand's own waves; the sector stays at the counter stage until they are done
      return [];
    }
    if (state.counterLeft[i] > 0) {
      state.counterT[i] -= dt;
      if (state.counterT[i] > 0) return [];
      state.counterT[i] += SECTOR_TUNE.counterEvery;
      const index = sector.counter - state.counterLeft[i];
      const point = counterPointAhead(sector, index, world);
      state.counterLeft[i] -= 1;
      return [{ kind: 'sectorSpawn', sector: sector.id, ...point }];
    }
    const standing = state.counterIds[i].some(id => {
      const enemy = world.enemies.find(entry => entry.id === id);
      return enemy !== undefined && enemy.hp > 0;
    });
    if (standing) return [];
    state.phase[i] = 'stable';
    state.weak[i] = state.arrived[i] < SECTOR_TUNE.weakArrived;
    return [{ kind: 'sectorStable', sector: sector.id, weak: state.weak[i] }];
  }
  return [];
}

// The hold a still-closed defence line puts on the infantry: the seaward-most of the closed lines, 6m before it. A line
// is open once any of its points is among `blasts` (the script's record of what the game has blown). Null when every
// line is open or the map has none.
function closedLineHoldZ(blasts: readonly string[], blastPoints: readonly BlastLine[]): number | null {
  let holdZ: number | null = null;
  const opened = new Set<number>();
  for (const point of blastPoints) {
    if (point.line !== null && blasts.includes(point.id)) opened.add(point.line);
  }
  const seen = new Set<number>();
  for (const point of blastPoints) {
    if (point.line === null || opened.has(point.line) || seen.has(point.line)) continue;
    seen.add(point.line);
    const lineHoldZ = point.line + SECTOR_TUNE.lineMargin;
    if (holdZ === null || lineHoldZ > holdZ) holdZ = lineHoldZ;
  }
  return holdZ;
}

// The seaward-most depth a sector's sweep may reach this frame (SB-2319): behind the mech, but not past the seaward-most
// living, awake enemy of the sector, so the line does not run into an enemy the mech has left standing. With no enemy in
// the sector, it comes to the mech's seaward side. It takes the seaward-most (the larger z) of the two bounds, because a
// line at either is still seaward of what it may not pass.
function sweepCandidate(sector: Sector, mechZ: number, enemies: readonly SectorFoe[]): number {
  let enemyZ: number | null = null;
  for (const enemy of enemies) {
    if (enemy.hp <= 0 || enemy.awake === false) continue;
    if (enemy.z > sector.seaZ + SECTOR_TUNE.seaMargin) continue;
    if (enemy.z < sector.landZ && !onOwnWall(sector, enemy)) continue;
    if (enemyZ === null || enemy.z > enemyZ) enemyZ = enemy.z;
  }
  const behindMech = mechZ + SWEEP_TUNE.behind;
  return enemyZ === null ? behindMech : Math.max(behindMech, enemyZ + SWEEP_TUNE.gap);
}

// Moves the front sector's sweep on (SB-2319): it only ever goes landward, so a mech that steps back does not pull the
// line back with it.
function stepSweep(state: SectorsState, index: number, mechZ: number, enemies: readonly SectorFoe[]): void {
  const candidate = sweepCandidate(M1_SECTORS[index], mechZ, enemies);
  if (candidate < state.sweptZ[index]) state.sweptZ[index] = candidate;
}

// Where the infantry waits now: the last sector that is advancing or further on, or the water's edge before the first.
// While the front sector is still to be cleared, the line follows the mech into it, no further landward than the sector's
// own hold line (SB-2319). A sector hold that stands inland of a defence line the mech has not opened yet is pulled back
// to 6m seaward of that line, so the infantry waits before it and pours through the hole once a blast opens it. It waits
// until the last sector (the magazine) is secured and then walks on.
export function sectorHold(
  state: SectorsState | null,
  mechZ: number,
  enemies: readonly SectorFoe[],
  blasts: readonly string[],
  blastPoints: readonly BlastLine[],
): SectorHold {
  let holdZ = SECTOR_TUNE.startHoldZ;
  for (let i = 0; i < M1_SECTORS.length; i++) {
    const phase = state?.phase[i];
    if (phase === 'idle' || phase === undefined) continue;
    holdZ = M1_SECTORS[i].holdZ;
  }
  // the front is the first sector not yet stable; only while it is still to be cleared does the line sweep into it
  const front = state === null ? -1 : state.phase.findIndex(phase => phase !== 'stable');
  if (state !== null && front >= 0 && state.phase[front] === 'idle') {
    stepSweep(state, front, mechZ, enemies);
    const sector = M1_SECTORS[front];
    let swept = Math.max(state.sweptZ[front], sector.holdZ);
    if (swept < SWEEP_WALL_Z && swept > SWEEP_WALL_FAR_Z) swept = SWEEP_WALL_Z;
    if (swept < holdZ) holdZ = swept;
  }
  const closed = closedLineHoldZ(blasts, blastPoints);
  if (closed !== null && closed > holdZ) holdZ = closed;
  const last = state?.phase[M1_SECTORS.length - 1];
  const holding = last !== 'secured' && last !== 'counter' && last !== 'stable';
  return { holdZ, held: holding };
}
