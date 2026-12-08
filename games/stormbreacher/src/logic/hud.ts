// The values the HUD shows, built from the GameModel. Nothing here reads three or the DOM, so a node test can run it.
// view/hud.ts draws them. There is no heat.
import { ENEMIES, type EnemyKind } from '../data/enemies.ts';
import { MAGAZINE_ASSAULT_TUNE } from '../data/battery.ts';
import { PAYOFFS, PAYOFF_TUNE } from '../data/payoff.ts';
import { CALLOUT_TUNE, RADIO_TUNE, OBJECTIVE_COUNT } from '../data/script.ts';
import { TARGET_CHARGE_ONLY, TARGET_HP } from '../data/props.ts';
import { M1_SECTORS, SECURE_TUNE, type SectorId } from '../data/sectors.ts';
import { GAUGE_TUNE, HUD_TUNE, MECH_TUNE } from '../data/tune.ts';
import type { TargetKind } from '../data/types.ts';
import { WARDEN_TUNE } from '../data/warden.ts';
import { WEAPONS, type WeaponId } from '../data/weapons.ts';
import { blastHoldSec, blastTarget, nearBlast, targetStands } from './blasts.ts';
import { pillboxShot } from './blastMarks.ts';
import type { Aabb } from '@engine/world/index.ts';
import { armoured } from './battery.ts';
import { frontOf } from './front.ts';
import { gaugeRatio, gaugeSpan, isolation, sectorFills, type SectorFill, type Isolation } from './frontGauge.ts';
import { enemyBox, type GameModel } from './game.ts';
import { inCircle } from './hazards.ts';
import { frontNeed, sectorHold } from './sectors.ts';
import type { WeaponState } from './weapons.ts';

export interface HudAmmo {
  id: WeaponId;
  ammo: number;
  max: number; // WEAPONS[id].ammo
}

// angle: deg from the mech's front, or from the screen's top when the view passes its azimuth, + to the right; dist: 0
// at the centre, 1 at the edge
export interface HudRadarMark {
  kind: TargetKind | EnemyKind | 'blast'; // `blast` is a pillbox's blast point (SB-2017)
  angle: number;
  dist: number;
}

// A point on the radar, as `bearing` gives it (angle in degrees, distance as a share of the radar's range). A front line
// is two of these, one at each side of the map; a point past the edge is clipped by the view.
export interface HudRadarPoint {
  angle: number;
  dist: number;
}

export interface HudFront {
  a: HudRadarPoint;
  b: HudRadarPoint;
}

// The front gauge (SB-2270, SB-2281): the whole front as one line, 0 at the sea's edge and 1 at the last sector's land
// side.
export interface HudGauge {
  mech: number; // the mech's place on the gauge
  front: number; // the line the allies hold on the same gauge
  fills: SectorFill[]; // one fill a sector, front to back
  isolation: Isolation; // how far inland of the front the mech stands
  marks: number[]; // the sector boundaries' places on the gauge
}

// The mid boss's gauge (SB-2342): its name, its health as a share, and the places its stages change on the same share.
export interface HudBoss {
  name: string; // the language key of the boss's name
  ratio: number; // 0-1, hp / ENEMIES.warden.hp
  marks: number[]; // the shares at which the stages go up
}

export interface HudModel {
  boost: number; // 0-1, the mech's gauge
  armor: number; // 0-1, game.armor / MECH_TUNE.armor
  sub: HudAmmo;
  objective: { key: string; count: { done: number; total: number; label?: string } | null; time?: string } | null; // the script's objective (`obj.<id>`); count is set for the objectives in OBJECTIVE_COUNT and for the magazine's charges (a `label` before the numbers); time is the countdown of the last stand's hold (`obj.hold`) or the magazine's fuse (`obj.assault-clear`), left out otherwise
  optional: { key: string; distance: number } | null; // the side goal (the depot) once the leader asks; distance is on the ground (m)
  radio: string | null; // the language key of the radio line on screen while it is within RADIO_TUNE.minSec, else null
  radioSector: SectorId | null; // the sector the on-screen radio line speaks of; null for a line about no sector
  callout: string | null; // the language key of the short order near the aim (SB-2028): the on-screen radio line's `callout` for CALLOUT_TUNE.sec, and never while a shell warning shows; else null
  lock: Aabb | null; // the box of the target or enemy `enemy` describes, for the lock frame; null when `enemy` is
  enemy: { kind: TargetKind | EnemyKind; ratio: number } | null; // the living target or enemy the soft FCS pulls toward (game.aimTarget); ratio is hp / TARGET_HP[kind] or hp / ENEMIES[kind].hp; a charge-only target (a pillbox) is never shown
  boss: HudBoss | null; // the mid boss's gauge while it is out, through its fall; null before its walkout and after it blows
  radar: HudRadarMark[]; // the living targets and enemies within HUD_TUNE.radarRange, and the pillboxes' blast points
  front: HudFront; // the line the allies hold, as two points across the map (SB-2010)
  gauge: HudGauge | null; // the whole front as one line with the mech's and the front's places (SB-2270); null in the plaza
  infantry: { alive: number; reserve: number; need: number | null; short: number } | null; // the living infantry, the reserve, the front sector's need and how many it is short of (SB-2320); null in the plaza
  headline: string | null; // the short heading a milestone or a secured sector puts up (`m1.breach`), or null
  headlineSector: SectorId | null; // the sector a secured heading names; null for a milestone's
  headlineSub: string | null; // the small second line of a secured heading (the time to secure, `0:42`), or null
  warning: 'shell' | null; // 'shell' while the mech stands inside a warned shell's blast, else null
  use: { key: 'hud.use'; progress: number } | null; // the use prompt near a blast point; progress is the hold, 0-1
  charge: { left: number; total: number } | null; // the first planted charge's fuse left and its full length (s)
}

const DEG = 180 / Math.PI;

// How the place (x, z) sits from the mech: the angle from `yaw`'s front in degrees (+ to the right) and the distance
// (m). The front is (-sin yaw, -cos yaw) and its right is (cos yaw, -sin yaw) on the ground plane; a target's place is
// the middle of its box. `yaw` is the mech's own unless the view passes the screen's azimuth (a fixed-azimuth camera),
// so the radar turns with the screen there.
function bearing(game: GameModel, x: number, z: number, yaw = game.mech.yaw): { angle: number; dist: number } {
  const mech = game.mech;
  const dx = x - mech.x;
  const dz = z - mech.z;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const ahead = dx * -sin + dz * -cos;
  const side = dx * cos - dz * sin;
  return { angle: Math.atan2(side, ahead) * DEG, dist: Math.hypot(dx, dz) };
}

// One weapon as the HUD shows it: the id, the shots left and the most a sortie loads.
function hudAmmo(weapon: WeaponState): HudAmmo {
  return { id: weapon.id, ammo: weapon.ammo, max: WEAPONS[weapon.id].ammo };
}

// The short heading a milestone put up, while it is within PAYOFF_TUNE.headlineSec of its cue. The cue's time is the
// script's own clock, so a checkpoint or a suspend that brings the cue back brings the heading with it.
// `at` is the moment asked about (the game's time by default); a cue fired after it does not count.
function headlineOf(game: GameModel, at: number = game.time): string | null {
  for (const def of Object.values(PAYOFFS)) {
    if (def.headline === null || def.flag === null) continue;
    if (!game.script.flags.includes(def.flag)) continue;
    const fired = game.script.fired[def.cue];
    if (fired !== undefined && fired <= at && at - fired <= PAYOFF_TUNE.headlineSec) return def.headline;
  }
  return null;
}

// The short heading the last stand's relief puts up (SB-2361): the same "breach" as line 1's, for the frame it comes and
// the heading's seconds after.
function holdHeadlineOf(game: GameModel): string | null {
  if (game.lastStand === null || game.lastStand.at < 0 || game.time - game.lastStand.at > PAYOFF_TUNE.headlineSec) {
    return null;
  }
  return 'm1.breach';
}

// The heading a just-secured sector puts up (SB-2310): its name and the time from when it became the front to when the
// infantry dug in. The most recent securing wins; the heading stays for the same PAYOFF_TUNE.headlineSec as a milestone's.
// A securing that came while a milestone's heading was up gave way to it (as its slowdown does), so it puts up none.
function secureHeadlineOf(game: GameModel): { key: string; sector: SectorId; sub: string } | null {
  if (game.sectors === null) return null;
  let latest = -1;
  for (let i = 0; i < M1_SECTORS.length; i++) {
    const at = game.sectors.securedAt[i];
    if (at < 0 || game.time - at > PAYOFF_TUNE.headlineSec || headlineOf(game, at) !== null) continue;
    if (latest < 0 || at > game.sectors.securedAt[latest]) latest = i;
  }
  if (latest < 0) return null;
  const front = Math.max(0, game.sectors.frontAt[latest]);
  return {
    key: 'm1.sector-secured-heading',
    sector: M1_SECTORS[latest].id,
    sub: clock(game.sectors.securedAt[latest] - front),
  };
}

// Seconds as the heading's small clock (`0:42`), rounded down to the second.
function clock(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// The front line as two points on the radar: the ends of the line across the map's width. The view clips the stretch to
// the radar's circle, so a line behind the mech or past the edge shows only where it crosses the dial.
function radarFront(game: GameModel, yaw: number): HudFront {
  const front = frontOf(game.script.flags);
  const a = bearing(game, game.map.bounds.minX, front.z, yaw);
  const b = bearing(game, game.map.bounds.maxX, front.z, yaw);
  const range = HUD_TUNE.radarRange;
  return {
    a: { angle: a.angle, dist: a.dist / range },
    b: { angle: b.angle, dist: b.dist / range },
  };
}

// The front gauge (SB-2270), built from the sectors' phases and the waiting line. The plaza has no sectors, so it has no
// gauge. The marks are the sectors' own edges, so they and the fills always agree.
function gaugeOf(game: GameModel): HudGauge | null {
  if (game.sectors === null) return null;
  const { fromZ, toZ } = gaugeSpan(M1_SECTORS);
  const hold = sectorHold(game.sectors, game.mech.z, game.enemies, game.script.blasts, game.map.blasts ?? []);
  const flash = game.sectors.securedAt.map(at => at >= 0 && game.time - at <= SECURE_TUNE.flashSec);
  const fills = sectorFills(game.sectors.phase, M1_SECTORS, flash);
  return {
    mech: gaugeRatio(game.mech.z, fromZ, toZ),
    front: gaugeRatio(hold.holdZ, fromZ, toZ),
    fills,
    isolation: isolation(game.mech.z, hold.holdZ, GAUGE_TUNE),
    marks: fills.slice(1).map(fill => fill.from),
  };
}

// The infantry line's numbers (SB-2320): the living soldiers, the reserve, the front sector's need and how many soldiers
// it is short of. The need is the front sector's while it is still to be secured (idle or advancing); a secured sector
// needs no more. The plaza has no front, so it has none.
function infantryOf(game: GameModel): HudModel['infantry'] {
  if (game.sectors === null) return null;
  const alive = game.battle.crowd.soldiers.filter(soldier => soldier.alive).length;
  const front = frontNeed(game.sectors, game.battle.crowd);
  return { alive, reserve: game.reserve, need: front?.need ?? null, short: front?.short ?? 0 };
}

// The mid boss's gauge (SB-2342): it comes up once the warden has walked out of the gate, stays through its fall, and
// goes when it has blown (`dying` falls to -1). The marks are the shares at which its stages go up.
function bossOf(game: GameModel): HudModel['boss'] {
  const warden = game.enemies.find(enemy => enemy.kind === 'warden');
  if (warden === undefined || warden.warden === undefined) return null;
  if (warden.warden.phase === 'walkout' || warden.warden.dying < 0) return null;
  return {
    name: 'hud.boss.warden',
    ratio: Math.max(0, warden.hp / ENEMIES.warden.hp),
    marks: [WARDEN_TUNE.stage2At, WARDEN_TUNE.stage3At],
  };
}

export function hudModel(game: GameModel, viewYaw?: number): HudModel {
  const yaw = viewYaw ?? game.mech.yaw;
  const living = game.targets.filter(target => target.hp > 0);

  const aimed = game.targets.find(target => target.id === game.aimTarget);
  const aimedEnemy = game.enemies.find(placed => placed.id === game.aimTarget);
  let enemy: HudModel['enemy'] = null;
  let lock: Aabb | null = null;
  // A target only a charge breaks (a pillbox) or one behind its plate is never the aim target; if one is named anyway, no
  // bar and no frame.
  if (aimed && aimed.hp > 0 && !TARGET_CHARGE_ONLY[aimed.kind] && !armoured(game.shutters, aimed.id)) {
    enemy = { kind: aimed.kind, ratio: aimed.hp / TARGET_HP[aimed.kind] };
    lock = aimed.box;
  } else if (aimedEnemy && aimedEnemy.hp > 0) {
    enemy = { kind: aimedEnemy.kind, ratio: aimedEnemy.hp / ENEMIES[aimedEnemy.kind].hp };
    lock = enemyBox(aimedEnemy);
  }

  const radar: HudRadarMark[] = [];
  const marks = [
    ...living.map(target => ({
      kind: target.kind,
      x: (target.box.minX + target.box.maxX) / 2,
      z: (target.box.minZ + target.box.maxZ) / 2,
    })),
    ...game.enemies.filter(placed => placed.hp > 0).map(placed => ({ kind: placed.kind, x: placed.x, z: placed.z })),
    // A pillbox's points are the ones the player must find behind the box: the radar marks them like an objective until
    // their charge is planted or their pillbox falls (SB-2017). The lines' points are left off, so the small dial keeps
    // the four the player is looking for apart from the six the lines already show.
    ...game.blasts
      .filter(blast => {
        if (blast.blasted) return false;
        if (blastTarget(game.map, blast.id) === undefined) return false;
        if (game.charges.some(charge => charge.blast === blast.id)) return false;
        // a pillbox's points show on the small map only once it has been shot (SB-2022)
        if (!pillboxShot(game, blastTarget(game.map, blast.id) ?? '')) return false;
        return targetStands(blast, game);
      })
      .map(blast => ({ kind: 'blast' as const, x: blast.x, z: blast.z })),
  ];
  for (const mark of marks) {
    const { angle, dist } = bearing(game, mark.x, mark.z, yaw);
    if (dist > HUD_TUNE.radarRange) continue;
    radar.push({ kind: mark.kind, angle, dist: dist / HUD_TUNE.radarRange });
  }

  const id = game.script.objective;
  let objective: HudModel['objective'] = null;
  // The last stand's hold takes the objective line while it runs (SB-2361): the seconds to the relief count down.
  if (game.lastStand !== null && game.lastStand.left > 0) {
    objective = { key: 'obj.hold', count: null, time: clock(Math.ceil(game.lastStand.left)) };
  } else if (id !== null) {
    const names = OBJECTIVE_COUNT[id];
    const counted = names === undefined ? [] : game.targets.filter(target => names.includes(target.id));
    // The magazine's assault counts the charges set (SB-2312); while the fuse burns the line shows the seconds to the
    // blast instead.
    if (id === 'cover-assault' && game.assault.fuseLeft !== null) {
      objective = { key: 'obj.assault-clear', count: null, time: clock(Math.ceil(game.assault.fuseLeft)) };
    } else {
      const count =
        id === 'cover-assault'
          ? { done: game.assault.planted, total: MAGAZINE_ASSAULT_TUNE.need, label: 'hud.assault-planted' }
          : counted.length === 0
            ? null
            : { done: counted.filter(target => target.hp <= 0).length, total: counted.length };
      objective = { key: `obj.${id}`, count };
    }
  }
  const radio = game.radio;
  const warning: HudModel['warning'] = game.shells.some(shell => inCircle(shell, shell.radius, game.mech))
    ? 'shell'
    : null;
  const callout =
    warning === null && radio?.callout !== undefined && game.time - radio.time < CALLOUT_TUNE.sec
      ? radio.callout
      : null;
  // The side goal: the depot stays worth showing once the shelling has started and while it still stands; the flag, not
  // the walk into the hollow, is what takes it away.
  const depot = game.targets.find(target => target.id === 'depot' && target.hp > 0);
  const started = Object.prototype.hasOwnProperty.call(game.script.fired, 'shelling-start');
  let optional: HudModel['optional'] = null;
  if (depot !== undefined && started && !game.script.flags.includes('depot-down')) {
    const x = (depot.box.minX + depot.box.maxX) / 2;
    const z = (depot.box.minZ + depot.box.maxZ) / 2;
    optional = { key: 'hud.optional.depot', distance: Math.hypot(x - game.mech.x, z - game.mech.z) };
  }
  const near = nearBlast(game.blasts, game.charges, game.mech, game);
  const nearHold = near === null ? 0 : game.plant !== null && game.plant.blast === near.id ? game.plant.hold : 0;
  const use = near === null ? null : { key: 'hud.use' as const, progress: Math.min(1, nearHold / blastHoldSec(near)) };
  const planted = game.charges[0];
  // A milestone's payoff is the stronger moment: when both it and a securing are up, its heading wins (SB-2310). The
  // last stand's breach wins over the securing of field 2 that may come near it (SB-2361).
  const holdHeadline = holdHeadlineOf(game);
  const payoffHeadline = holdHeadline ?? headlineOf(game);
  const secured = payoffHeadline === null ? secureHeadlineOf(game) : null;

  return {
    boost: game.mech.gauge,
    armor: game.armor / MECH_TUNE.armor,
    sub: hudAmmo(game.sub),
    objective,
    optional,
    radio: radio !== null && game.time - radio.time < RADIO_TUNE.minSec ? radio.line : null,
    radioSector: radio !== null && game.time - radio.time < RADIO_TUNE.minSec ? (radio.sector ?? null) : null,
    enemy,
    boss: bossOf(game),
    lock,
    radar,
    front: radarFront(game, yaw),
    gauge: gaugeOf(game),
    infantry: infantryOf(game),
    headline: payoffHeadline ?? secured?.key ?? null,
    headlineSector: secured?.sector ?? null,
    headlineSub: secured?.sub ?? null,
    warning,
    callout,
    use,
    charge: planted === undefined ? null : { left: Math.max(0, planted.left), total: planted.total },
  };
}
