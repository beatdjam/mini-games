import { expect, test } from 'vitest';
import { createRng } from '@engine/core/index.ts';
import { FCS_TUNE, FEEL_TUNE, MECH_TUNE, MOVE_TUNE, type FcsKind } from '../../src/data/tune.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { fireRay } from '../../src/logic/fire.ts';
import { newFcs, spreadDir, stepFcs } from '../../src/logic/fcs.ts';
import { enemyBox } from '../../src/logic/game.ts';
import { newMech, stepMech, type MechInput } from '../../src/logic/mech.ts';

const DEG = Math.PI / 180;
const FRAMES = 300; // 5 s at 60 steps a second
const CHEST = MECH_TUNE.chestHeight; // the chest above the feet (m)
// The enemy's home in front of the mech (m). At this distance the enemy fills most of the 1.5 degree spread cone,
// and its 10 m circle plus the aim's 6 degree offset stays inside hard's 20 degree break cone.
const DISTANCE = 42;
const OFFSET = 6; // how far the aim is turned from the enemy's centre (deg)
const CIRCLE_RADIUS = 10; // the circle the enemy walks round its home (m)
const CIRCLE_SPEED = 8; // how fast it goes round the circle (m/s)

interface Rates {
  shots: number;
  hits: number;
  rate: number;
}

// A still mech fires at one circling enemy for 5 s; the aim line stays at what was 6 degrees from its centre. The
// enemy moves, so the aim assist's reach and follow speed matter (a still enemy makes soft's pull and hard's lock
// race on the same clock, where the values above let soft start hitting first).
function run(kind: FcsKind): Rates {
  const enemy = newEnemy('target', 'fcs', 'grunt', 0, -DISTANCE);
  const box = enemyBox(enemy);
  const centre = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, z: (box.minZ + box.maxZ) / 2 };

  const mech = newMech();
  const state = newFcs();
  const spreadRng = createRng(99);
  const toCentre = { dx: centre.x, dy: centre.y - CHEST, dz: centre.z };
  const a = OFFSET * DEG;
  const aim = {
    ox: 0,
    oy: CHEST,
    oz: 0,
    dx: toCentre.dx * Math.cos(a) - toCentre.dz * Math.sin(a),
    dy: toCentre.dy,
    dz: toCentre.dx * Math.sin(a) + toCentre.dz * Math.cos(a),
  };
  const input: MechInput = {
    moveX: 0,
    moveZ: 0,
    turn: 0,
    jump: false,
    jumpHeld: false,
    boost: false,
    fire: true,
  };
  const tune = FCS_TUNE[kind];
  let shots = 0;
  let hits = 0;

  for (let frame = 0; frame < FRAMES; frame++) {
    const phase = (frame / 60) * (CIRCLE_SPEED / CIRCLE_RADIUS);
    enemy.x = Math.cos(phase) * CIRCLE_RADIUS;
    enemy.z = -DISTANCE + Math.sin(phase) * CIRCLE_RADIUS;
    const targetBox = enemyBox(enemy);
    const events = stepMech(mech, input, 1 / 60, MOVE_TUNE, FEEL_TUNE.fireRate);
    const targets = [
      {
        id: 0,
        box: targetBox,
        cx: (targetBox.minX + targetBox.maxX) / 2,
        cy: (targetBox.minY + targetBox.maxY) / 2,
        cz: (targetBox.minZ + targetBox.maxZ) / 2,
        alive: enemy.hp > 0,
      },
    ];
    const result = stepFcs(state, kind, tune, aim, { x: mech.x, y: mech.y + CHEST, z: mech.z }, targets, 1 / 60);
    for (const event of events) {
      if (event.kind !== 'fire') continue;
      shots++;
      const dir = spreadDir(result.shotDir, tune.spread, spreadRng);
      const hit = fireRay(mech.x, mech.y + CHEST, mech.z, dir.dx, dir.dy, dir.dz, tune.range, [targetBox]);
      if (hit >= 0) hits++;
    }
  }
  return { shots, hits, rate: shots > 0 ? hits / shots : 0 };
}

test('the three kinds hit moving enemies more often in the order manual, soft, hard', () => {
  const manual = run('manual');
  const soft = run('soft');
  const hard = run('hard');
  expect(manual.rate).toBeLessThan(soft.rate);
  expect(soft.rate).toBeLessThan(hard.rate);
  // the grunt's box is smaller than the old dummy's, so even a locked shot misses more often
  expect(hard.rate).toBeGreaterThan(0.7);
});

test('the same run twice gives the same numbers', () => {
  expect(run('hard')).toEqual(run('hard'));
});
