import { expect, test } from 'vitest';
import { createRng } from '@engine/core/index.ts';
import { ALLY_HP_TUNE } from '../../src/data/allies.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { DEFENDER_POSTS, DEFENDER_TUNE } from '../../src/data/defenders.ts';
import { SUPPORT_TUNE } from '../../src/data/sectors.ts';
import type { AllyTarget } from '../../src/logic/allyHit.ts';
import { rectBox, rectDistance, type GroundRect } from '../../src/logic/collide.ts';
import { newEnemy, stepEnemy, type EnemyShot, type EnemyState, type EnemyWorld } from '../../src/logic/enemies.ts';
import type { Aabb } from '../../src/logic/fire.ts';
import { NAV_RADIUS } from '../../src/logic/game.ts';
import { buildNavField, buildNavGrid } from '../../src/logic/nav.ts';

const DT = 1 / 60;
const GRUNT = ENEMIES.grunt;
const OPEN: EnemyWorld = {
  rects: [],
  propBoxes: [],
  bounds: { minX: -500, maxX: 500, minZ: -500, maxZ: 500 },
  nav: null,
  others: [],
  allies: [],
};

// The mech's feet at (x, z) on the ground.
const mechAt = (x: number, z: number): { x: number; y: number; z: number } => ({ x, y: 0, z });

const distTo = (e: { x: number; z: number }, m: { x: number; z: number }): number => Math.hypot(e.x - m.x, e.z - m.z);

test('the warden keeps a walker’s nav width: its navRadius, not its hit radius, is what NAV_RADIUS takes', () => {
  expect(ENEMIES.warden.radius).toBe(2.5);
  expect(ENEMIES.warden.navRadius).toBe(0.75);
  expect(NAV_RADIUS).toBe(0.75);
});

test('a warden is born with its own phase state', () => {
  const warden = newEnemy('w-1', 'w', 'warden', 0, -60);
  expect(warden.warden).toMatchObject({ phase: 'walkout', called: false, dying: 0 });
  // the other kinds carry none
  expect(newEnemy('g-1', 'w', 'grunt', 0, -60).warden).toBeUndefined();
});

test('an enemy beyond the notice distance sleeps: it does not move or shoot', () => {
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -(GRUNT.notice + 10));
  const mech = mechAt(0, 0);
  for (let i = 0; i < 600; i++) expect(stepEnemy(enemy, mech, OPEN, DT, createRng(1))).toBeNull();
  expect(enemy.awake).toBe(false);
  expect(enemy.x).toBe(0);
  expect(enemy.z).toBe(-(GRUNT.notice + 10));
});

test('the mech coming within the notice distance wakes the enemy, and it stays awake', () => {
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -(GRUNT.notice - 10));
  const mech = mechAt(0, 0);
  stepEnemy(enemy, mech, OPEN, DT, createRng(1));
  expect(enemy.awake).toBe(true);
  expect(enemy.z).toBeGreaterThan(-(GRUNT.notice - 10));
  // the mech runs far off; the enemy does not go back to sleep and keeps walking toward it
  const far = mechAt(0, 400);
  const before = enemy.z;
  stepEnemy(enemy, far, OPEN, DT, createRng(1));
  expect(enemy.awake).toBe(true);
  expect(enemy.z).toBeGreaterThan(before);
});

test('an awake enemy faces the mech', () => {
  const enemy = newEnemy('w-1', 'w', 'grunt', 30, -60);
  enemy.awake = true;
  const mech = mechAt(0, 0);
  stepEnemy(enemy, mech, OPEN, DT, createRng(1));
  // the mech's front is (-sin yaw, -cos yaw), and the enemy's front points at the mech
  const front = { x: -Math.sin(enemy.yaw), z: -Math.cos(enemy.yaw) };
  const to = { x: mech.x - enemy.x, z: mech.z - enemy.z };
  const length = Math.hypot(to.x, to.z);
  expect(front.x).toBeCloseTo(to.x / length, 6);
  expect(front.z).toBeCloseTo(to.z / length, 6);
});

test('it walks at its speed and stops at the stopping distance', () => {
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -100);
  const mech = mechAt(0, 0);
  stepEnemy(enemy, mech, OPEN, DT, createRng(1));
  expect(100 - distTo(enemy, mech)).toBeCloseTo(GRUNT.speed * DT, 6);
  for (let i = 0; i < 1800; i++) {
    stepEnemy(enemy, mech, OPEN, DT, createRng(1));
    expect(distTo(enemy, mech)).toBeGreaterThanOrEqual(GRUNT.stopDist - 1e-9);
  }
  expect(distTo(enemy, mech)).toBeCloseTo(GRUNT.stopDist, 6);
});

test('a wall turns the walk into a slide along it, and the enemy never stands inside the wall', () => {
  // a long wall across the way to the mech, which is a little to the left of straight ahead
  const wall: GroundRect = { x: 0, z: -20, halfW: 15, halfD: 1, yaw: 0, top: 6 };
  const world: EnemyWorld = { ...OPEN, rects: [wall] };
  const enemy = newEnemy('w-1', 'w', 'grunt', 10, -10);
  const mech = mechAt(0, -100);
  for (let i = 0; i < 300; i++) {
    stepEnemy(enemy, mech, world, DT, createRng(1));
    expect(rectDistance(wall, enemy.x, enemy.z)).toBeGreaterThanOrEqual(GRUNT.radius - 1e-9);
  }
  // it stands on this side of the wall (z -19 is the wall's face), slid toward the mech's side along it
  expect(enemy.z).toBeGreaterThan(-19);
  expect(enemy.x).toBeLessThan(9);
});

test('an enemy stays inside the map', () => {
  const world: EnemyWorld = { ...OPEN, bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 } };
  const enemy = newEnemy('w-1', 'w', 'grunt', 40, 0);
  enemy.awake = true;
  const mech = mechAt(200, 0);
  for (let i = 0; i < 600; i++) stepEnemy(enemy, mech, world, DT, createRng(1));
  expect(enemy.x).toBeCloseTo(50 - GRUNT.radius, 6);
});

// Runs `seconds` of frames with the enemy awake at `dist` from a mech at the origin; returns the frame of each shot.
function shotFrames(
  dist: number,
  seconds: number,
  world: EnemyWorld = OPEN,
): { frames: number[]; shots: EnemyShot[]; distances: number[] } {
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -dist);
  enemy.awake = true;
  const rng = createRng(7);
  const mech = mechAt(0, 0);
  const out: { frames: number[]; shots: EnemyShot[]; distances: number[] } = { frames: [], shots: [], distances: [] };
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const shot = stepEnemy(enemy, mech, world, DT, rng);
    if (!shot) continue;
    out.frames.push(i);
    out.shots.push(shot);
    out.distances.push(distTo(enemy, mech));
  }
  return out;
}

test('it shoots once every interval while the mech is within the firing range', () => {
  const { frames, shots } = shotFrames(GRUNT.stopDist, 4.9);
  expect(frames).toHaveLength(3);
  for (let i = 1; i < frames.length; i++) expect((frames[i] - frames[i - 1]) * DT).toBeCloseTo(GRUNT.fireInterval, 1);
  // each shot leaves the chest (0.7 of the height) toward the mech's chest, within the spread
  for (const shot of shots) {
    expect(shot.y).toBeCloseTo(GRUNT.height * 0.7, 6);
    expect(Math.hypot(shot.dx, shot.dy, shot.dz)).toBeCloseTo(1, 6);
    expect(shot.dz).toBeGreaterThan(0.99);
  }
});

test('it does not shoot from beyond the firing range, and shoots once it has walked within it', () => {
  const { frames, distances } = shotFrames(GRUNT.fireRange + 20, 10);
  expect(frames.length).toBeGreaterThan(0);
  // it needs (fireRange + 20 - fireRange) / speed seconds to come in range, and the first shot waits for that
  expect(frames[0] * DT).toBeGreaterThan(20 / GRUNT.speed - 0.1);
  for (const distance of distances) expect(distance).toBeLessThanOrEqual(GRUNT.fireRange + 1e-9);
});

test('a prop between the enemy and the mech holds its fire, and it shoots again once the prop is gone', () => {
  const wall: Aabb = { minX: -10, maxX: 10, minY: 0, maxY: 10, minZ: -15, maxZ: -12 };
  // a solid wall: the enemy, finding no way round it (no nav), slides at it head-on and never gets a clear line
  const rect: GroundRect = { x: 0, z: -13.5, halfW: 10, halfD: 1.5, yaw: 0, top: 10 };
  expect(shotFrames(GRUNT.stopDist, 6, { ...OPEN, rects: [rect], propBoxes: [wall] }).frames).toHaveLength(0);
  // the same wall too low to reach the line from chest to chest (2.1 m to 2.5 m)
  const low: Aabb = { ...wall, maxY: 1 };
  expect(shotFrames(GRUNT.stopDist, 6, { ...OPEN, rects: [rect], propBoxes: [low] }).frames.length).toBeGreaterThan(0);
  expect(shotFrames(GRUNT.stopDist, 6).frames.length).toBeGreaterThan(0);
});

test('a fallen enemy does nothing', () => {
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -GRUNT.stopDist);
  enemy.awake = true;
  enemy.hp = 0;
  const before = { ...enemy };
  for (let i = 0; i < 300; i++) expect(stepEnemy(enemy, mechAt(0, 0), OPEN, DT, createRng(1))).toBeNull();
  expect(enemy).toEqual(before);
});

// A wall across the way at z 0 with a gap at x 30..40, seen as walls and as boxes that stop a shot, with the way round it
// to a mech at (mechX, mechZ) and the other enemies it keeps clear of.
function defenceLine(mechX: number, mechZ: number, others: readonly EnemyState[] = []): EnemyWorld {
  const rects: GroundRect[] = [
    { x: -30, z: 0, halfW: 60, halfD: 1, yaw: 0, top: 4 },
    { x: 80, z: 0, halfW: 40, halfD: 1, yaw: 0, top: 4 },
  ];
  const bounds = { minX: -100, maxX: 120, minZ: -100, maxZ: 100 };
  const nav = buildNavField(buildNavGrid(rects, bounds, GRUNT.radius), mechX, mechZ);
  return { rects, propBoxes: rects.map(rectBox), bounds, nav, others, allies: [] };
}

test('an enemy beyond a defence line comes through its gap to the mech’s side, and without the nav it stays behind', () => {
  const mech = mechAt(0, 40);
  const through = newEnemy('w-1', 'w', 'grunt', 0, -30);
  through.awake = true;
  const world = defenceLine(mech.x, mech.z);
  let crossedAt: number | null = null;
  for (let i = 0; i < 30 * 60; i++) {
    stepEnemy(through, mech, world, DT, createRng(1));
    if (crossedAt === null && through.z > 0) crossedAt = through.x;
  }
  expect(through.z).toBeGreaterThan(0);
  expect(crossedAt).toBeGreaterThan(30);
  expect(crossedAt).toBeLessThan(40);
  // the control: the same enemy with no way found slides along the wall and does not come through in that time
  const stuck = newEnemy('w-1', 'w', 'grunt', 0, -30);
  stuck.awake = true;
  for (let i = 0; i < 30 * 60; i++) stepEnemy(stuck, mech, { ...world, nav: null }, DT, createRng(1));
  expect(stuck.z).toBeLessThan(0);
});

test('without a clear line it does not stop at the stopping distance, and with one it stands and shoots', () => {
  // 20 m from the mech, inside the stopping distance, with the wall between them
  const mech = mechAt(0, 10);
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -10);
  enemy.awake = true;
  const world = defenceLine(mech.x, mech.z);
  expect(distTo(enemy, mech)).toBeLessThan(GRUNT.stopDist);
  const start = { x: enemy.x, z: enemy.z };
  for (let i = 0; i < 120; i++) expect(stepEnemy(enemy, mech, world, DT, createRng(1))).toBeNull();
  expect(Math.hypot(enemy.x - start.x, enemy.z - start.z)).toBeGreaterThan(GRUNT.speed * 1.5);
  // it goes on until the wall is no longer between them, then stands still and shoots
  let shots = 0;
  const rng = createRng(3);
  for (let i = 0; i < 30 * 60; i++) if (stepEnemy(enemy, mech, world, DT, rng)) shots++;
  const standing = { x: enemy.x, z: enemy.z };
  for (let i = 0; i < 300; i++) if (stepEnemy(enemy, mech, world, DT, rng)) shots++;
  expect(enemy.x).toBeCloseTo(standing.x, 6);
  expect(enemy.z).toBeCloseTo(standing.z, 6);
  expect(shots).toBeGreaterThan(0);
  expect(distTo(enemy, mech)).toBeLessThanOrEqual(GRUNT.stopDist);
});

test('enemies that start on the same spot walk on without standing inside each other', () => {
  const squad = [0, 1, 2, 3, 4].map(n => newEnemy(`w-${n}`, 'w', 'grunt', n * 0.2, -60));
  for (const enemy of squad) enemy.awake = true;
  const world: EnemyWorld = { ...OPEN, others: squad };
  const mech = mechAt(0, 0);
  for (let i = 0; i < 600; i++) {
    for (const enemy of squad) stepEnemy(enemy, mech, world, DT, createRng(1));
  }
  for (let a = 0; a < squad.length; a++) {
    for (let b = a + 1; b < squad.length; b++) {
      expect(distTo(squad[a], squad[b])).toBeGreaterThanOrEqual(GRUNT.radius * 2);
    }
  }
});

test('an enemy that comes in above the ground falls to it without shooting, and lands clear of the wall it stood on', () => {
  const wall: GroundRect = { x: 0, z: -70, halfW: 20, halfD: 5, yaw: 0, top: 6 };
  const world: EnemyWorld = { ...OPEN, rects: [wall] };
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -70, 6);
  const mech = mechAt(0, -20);
  let landed = -1;
  for (let i = 0; i < 120 && landed < 0; i++) {
    expect(stepEnemy(enemy, mech, world, DT, createRng(1))).toBeNull();
    if (enemy.y === 0) landed = i;
  }
  // 6 m at 20 m/s^2 takes a little under 0.8 s
  expect(landed * DT).toBeGreaterThan(0.6);
  expect(landed * DT).toBeLessThan(1);
  expect(enemy.y).toBe(0);
  expect(rectDistance(wall, enemy.x, enemy.z)).toBeGreaterThanOrEqual(GRUNT.radius - 1e-9);
  expect(enemy.z).toBeGreaterThan(-65);
});

const NEST = ENEMIES.emplacement;
const NEST_BURST = NEST.burst;
if (NEST_BURST === undefined) throw new Error('the nest has a burst');

// The horizontal way a shot goes, in degrees either side of straight ahead (+z). The mech stands at the origin through
// the nest's x, so the aim itself is +z.
const sweepOf = (shot: EnemyShot): number => (Math.atan2(shot.dx, shot.dz) * 180) / Math.PI;

test('a nest is awake as soon as it is put out, stands still and fires after its first wait', () => {
  const enemy = newEnemy('e-1', 'w', 'emplacement', 0, -60);
  expect(enemy.burstLeft).toBe(NEST_BURST.shots);
  const start = { x: enemy.x, z: enemy.z };
  expect(stepEnemy(enemy, mechAt(0, 0), OPEN, DT, createRng(1))).toBeNull();
  expect(enemy.awake).toBe(true);
  let frame = -1;
  for (let i = 0; i < Math.round(NEST.fireInterval / DT) + 3 && frame < 0; i++) {
    if (stepEnemy(enemy, mechAt(0, 0), OPEN, DT, createRng(1))) frame = i;
  }
  expect(frame).toBeGreaterThanOrEqual(0);
  // the first step already counted, so the shot comes a frame short of the interval
  expect((frame + 1) * DT).toBeCloseTo(NEST.fireInterval, 1);
  expect({ x: enemy.x, z: enemy.z }).toEqual(start);
});

test('a burst sweeps six shots from the left of its arc to the right, interval apart, then rests', () => {
  const enemy = newEnemy('e-1', 'w', 'emplacement', 0, -60);
  const rng = createRng(7);
  const frames: number[] = [];
  const angles: number[] = [];
  const wanted = Math.round((NEST.fireInterval + NEST_BURST.interval * 5 + 3) / DT);
  for (let i = 0; i < wanted; i++) {
    const shot = stepEnemy(enemy, mechAt(0, 0), OPEN, DT, rng);
    if (!shot) continue;
    frames.push(i);
    angles.push(sweepOf(shot));
  }
  expect(frames.length).toBeGreaterThanOrEqual(NEST_BURST.shots + 1); // the second burst starts in the window too
  const first = angles.slice(0, NEST_BURST.shots);
  first.forEach((angle, i) => {
    const want = -NEST_BURST.arcDeg / 2 + (NEST_BURST.arcDeg * i) / (NEST_BURST.shots - 1);
    // the spread is laid on top of the sweep, so each shot is within the spread of its place on the arc
    expect(Math.abs(angle - want)).toBeLessThanOrEqual(NEST.spread + 1e-6);
  });
  for (let i = 1; i < first.length; i++) expect((frames[i] - frames[i - 1]) * DT).toBeCloseTo(NEST_BURST.interval, 1);
  // after the last shot of the burst the rest passes before the next burst's first shot, back at the left edge
  expect((frames[NEST_BURST.shots] - frames[NEST_BURST.shots - 1]) * DT).toBeCloseTo(NEST_BURST.rest, 1);
  expect(Math.abs(angles[NEST_BURST.shots] + NEST_BURST.arcDeg / 2)).toBeLessThanOrEqual(NEST.spread + 1e-6);
});

test('a burst that loses its line stops, and the next burst starts again after the rest', () => {
  const boxes: Aabb[] = [];
  const world: EnemyWorld = { ...OPEN, propBoxes: boxes };
  const enemy = newEnemy('e-1', 'w', 'emplacement', 0, -60);
  const rng = createRng(3);
  const shots: number[] = [];
  for (let i = 0; i < Math.round(6 / DT) && shots.length < 2; i++) {
    if (stepEnemy(enemy, mechAt(0, 0), world, DT, rng)) shots.push(i);
  }
  expect(shots).toHaveLength(2);
  expect(enemy.burstLeft).toBe(NEST_BURST.shots - 2);
  // a wall between the nest and the mech: the next due shot is dropped and the burst is put back
  boxes.push({ minX: -10, maxX: 10, minY: 0, maxY: 10, minZ: -31, maxZ: -29 });
  for (let i = 0; i < 30; i++) expect(stepEnemy(enemy, mechAt(0, 0), world, DT, rng)).toBeNull();
  expect(enemy.burstLeft).toBe(NEST_BURST.shots);
  // the wall goes: the rest has to pass, then the burst starts at the left edge again
  boxes.length = 0;
  let first: EnemyShot | null = null;
  for (let i = 0; i < Math.round((NEST_BURST.rest + 1) / DT) && first === null; i++) {
    first = stepEnemy(enemy, mechAt(0, 0), world, DT, rng);
  }
  expect(first).not.toBeNull();
  expect(Math.abs(sweepOf(first as EnemyShot) + NEST_BURST.arcDeg / 2)).toBeLessThanOrEqual(NEST.spread + 1e-6);
});

test('a nest is not pushed by the enemies near it, and a walker still is', () => {
  const nest = newEnemy('e-1', 'w', 'emplacement', 0, -60);
  const grunt = newEnemy('w-1', 'w', 'grunt', 0.5, -60);
  const world: EnemyWorld = { ...OPEN, others: [nest, grunt] };
  const start = { x: nest.x, z: nest.z };
  for (let i = 0; i < 120; i++) stepEnemy(nest, mechAt(0, 0), world, DT, createRng(1));
  expect({ x: nest.x, z: nest.z }).toEqual(start);
});

// The seconds from the first frame to a grunt's first shot, at its stopping distance.
function firstShotAfter(suppressed: boolean): number {
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -GRUNT.stopDist);
  enemy.awake = true;
  if (suppressed) enemy.suppressT = 10;
  const rng = createRng(3);
  for (let i = 1; i <= 600; i++) if (stepEnemy(enemy, mechAt(0, 0), OPEN, DT, rng)) return i * DT;
  return Infinity;
}

test('suppression makes a grunt wait suppressFire times longer for its shot', () => {
  const calm = firstShotAfter(false);
  const slow = firstShotAfter(true);
  expect(calm).toBeCloseTo(GRUNT.fireInterval, 1);
  expect(slow / calm).toBeCloseTo(SUPPORT_TUNE.suppressFire, 1);
});

test('suppression slows a walking enemy to suppressMove', () => {
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -100);
  enemy.awake = true;
  enemy.suppressT = 10;
  const before = enemy.z;
  for (let i = 0; i < 60; i++) stepEnemy(enemy, mechAt(0, 0), OPEN, DT, createRng(1));
  expect(enemy.z - before).toBeCloseTo(GRUNT.speed * SUPPORT_TUNE.suppressMove, 4);
});

// SB-2308: when an enemy has no line to the mech, it fires at an ally it can see instead.
const allyAt = (x: number, z: number): AllyTarget => ({
  id: 'cover-b1',
  x,
  y: 0,
  z,
  down: false,
  hp: ALLY_HP_TUNE.sniper,
});

// A wall across the way at z -10, long enough that a walker cannot go round it inside a test.
function blindWall(): { rect: GroundRect; box: Aabb } {
  const rect: GroundRect = { x: 0, z: -10, halfW: 80, halfD: 1, yaw: 0, top: 10 };
  return { rect, box: rectBox(rect) };
}

test('an enemy with no line to the mech fires at an ally it sees, at its own interval', () => {
  const { rect, box } = blindWall();
  const world: EnemyWorld = { ...OPEN, rects: [rect], propBoxes: [box], allies: [allyAt(20, 0)] };
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, 0);
  enemy.awake = true;
  const rng = createRng(3);
  const shots: { frame: number; shot: EnemyShot }[] = [];
  for (let i = 0; i < Math.round(4.9 / DT); i++) {
    const shot = stepEnemy(enemy, mechAt(0, -20), world, DT, rng);
    if (shot) shots.push({ frame: i, shot });
  }
  expect(shots.length).toBeGreaterThanOrEqual(3);
  for (const { shot } of shots) expect(shot.at).toBe('ally');
  for (let i = 1; i < shots.length; i++) {
    expect((shots[i].frame - shots[i - 1].frame) * DT).toBeCloseTo(GRUNT.fireInterval, 1);
  }
});

test('with no line to the mech and no ally it sees, an enemy holds its fire', () => {
  const { rect, box } = blindWall();
  const world: EnemyWorld = { ...OPEN, rects: [rect], propBoxes: [box] };
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, 0);
  enemy.awake = true;
  for (let i = 0; i < Math.round(6 / DT); i++) {
    expect(stepEnemy(enemy, mechAt(0, -20), world, DT, createRng(3))).toBeNull();
  }
});

test('with a line to the mech it keeps firing at the mech, not at an ally', () => {
  const world: EnemyWorld = { ...OPEN, allies: [allyAt(20, -10)] };
  const enemy = newEnemy('w-1', 'w', 'grunt', 0, -GRUNT.stopDist);
  enemy.awake = true;
  const rng = createRng(3);
  let shot: EnemyShot | null = null;
  for (let i = 0; i < Math.round(2 / DT) && shot === null; i++) {
    shot = stepEnemy(enemy, mechAt(0, 0), world, DT, rng);
  }
  expect(shot).not.toBeNull();
  expect((shot as EnemyShot).at).toBeUndefined();
  expect((shot as EnemyShot).dz).toBeGreaterThan(0.99);
});

test('a posted defender with no line to the mech fires at an ally too', () => {
  const post = DEFENDER_POSTS[0];
  const wall: Aabb = {
    minX: post.peekX - 3,
    maxX: post.peekX + 3,
    minY: 0,
    maxY: 10,
    minZ: post.peekZ - 41,
    maxZ: post.peekZ - 39,
  };
  const world: EnemyWorld = { ...OPEN, propBoxes: [wall], allies: [allyAt(post.peekX + 20, post.peekZ)] };
  const out = newEnemy('d-1', 'w', 'grunt', post.peekX, post.peekZ);
  out.awake = true;
  out.post = 0;
  out.holdOut = true;
  out.holdLeft = 100;
  out.wait = 0;
  const mech = mechAt(post.peekX, post.peekZ - 40);
  const rng = createRng(3);
  const shots: { frame: number; shot: EnemyShot }[] = [];
  for (let i = 0; i < Math.round(6 / DT); i++) {
    const shot = stepEnemy(out, mech, world, DT, rng);
    if (shot) shots.push({ frame: i, shot });
  }
  expect(shots.length).toBeGreaterThanOrEqual(2);
  for (const { shot } of shots) expect(shot.at).toBe('ally');
});

test('suppression slows a posted defender’s step and its shot too', () => {
  const post = DEFENDER_POSTS[0];
  const hidden = newEnemy('d-1', 'w', 'grunt', post.x + 10, post.z);
  hidden.awake = true;
  hidden.post = 0;
  hidden.holdOut = false;
  hidden.holdLeft = 100;
  hidden.suppressT = 10;
  const before = hidden.x;
  stepEnemy(hidden, mechAt(post.x + 10, post.z - 40), OPEN, DT, createRng(1));
  expect(before - hidden.x).toBeCloseTo(DEFENDER_TUNE.stepSpeed * DT * SUPPORT_TUNE.suppressMove, 6);

  const out = newEnemy('d-2', 'w', 'grunt', post.peekX, post.peekZ);
  out.awake = true;
  out.post = 0;
  out.holdOut = true;
  out.holdLeft = 100;
  out.suppressT = 10;
  out.wait = DEFENDER_TUNE.fireInterval;
  const rng = createRng(3);
  let shotAt = Infinity;
  for (let i = 1; i <= 600; i++) {
    if (stepEnemy(out, mechAt(post.peekX, post.peekZ - 40), OPEN, DT, rng)) {
      shotAt = i * DT;
      break;
    }
  }
  expect(shotAt).toBeCloseTo(DEFENDER_TUNE.fireInterval * SUPPORT_TUNE.suppressFire, 1);
});
