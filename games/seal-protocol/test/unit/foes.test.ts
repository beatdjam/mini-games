// The shades: what rounds do to them, and their blows
import { expect, test } from 'vitest';
import { AMMO } from '../../src/data/ids.ts';
import type { AmmoId, FoeKind } from '../../src/data/ids.ts';
import { FOE_TUNE, GUN, VEIL } from '../../src/data/tune.ts';
import { newDive } from '../../src/logic/dive.ts';
import { addFoe, shootFoe } from '../../src/logic/foes.ts';
import { sendRound } from '../../src/logic/gun.ts';
import { flat, offAngle } from '../../src/logic/geom.ts';
import { mindOf } from '../../src/logic/mind.ts';
import { addClue } from '../../src/logic/notebook.ts';
import type { Foe, Game } from '../../src/logic/types.ts';
import { SMALL } from '../bots/smallSchool.ts';
import { heard, put, quiet, run } from '../bots/kit.ts';

// a shade in the south yard that faces the player, who stands to its south
function face(g: Game, kind: FoeKind, far: number): Foe {
  put(g.p, 5, 0, 21);
  g.p.yaw = 0;
  return addFoe(g, kind, { x: 5, y: 0, z: 21 - far }, Math.PI);
}
const roundsFor = (kind: FoeKind, ammo: AmmoId, head = false, behind = false): number => {
  const { g } = quiet();
  const f = face(g, kind, 5);
  if (behind) f.yaw = 0;
  let n = 0;
  while (f.state !== 'dead') {
    shootFoe(g, f, ammo, head, g.p);
    n++;
  }
  return n;
};

test('the head counts double, and every kind of round hurts the same', () => {
  expect(roundsFor('shade', 'ball')).toBe(Math.ceil(FOE_TUNE.shade.hp / GUN.damage));
  expect(roundsFor('shade', 'ball', true)).toBe(2);
  for (const ammo of AMMO) {
    expect(roundsFor('shade', ammo)).toBe(roundsFor('shade', 'ball'));
    expect(roundsFor('crawler', ammo)).toBe(roundsFor('crawler', 'ball'));
  }
});
test("the veil's cloth holds rounds from the front; iron tears it soon, and its back is bare", () => {
  const front = roundsFor('veil', 'ball');
  expect(front).toBeGreaterThan(roundsFor('veil', 'iron') * 1.8);
  expect(front).toBeGreaterThan(roundsFor('veil', 'ball', false, true) * 3);
});
test('a magazine of common rounds from the front tears the cloth', () => {
  const { g } = quiet();
  const f = face(g, 'veil', 5);
  f.hp = 1e6;
  for (let i = 0; i < GUN.mag; i++) shootFoe(g, f, 'ball', false, g.p);
  expect(f.shroud).toBe(0);
});
test('the first lesson has no veil, and the second shows its first one alone, in view and from afar', () => {
  let met = 0;
  for (let seed = 0; seed < 12; seed++)
    for (const lesson of [1, 2] as const) {
      const g = newDive(seed, SMALL, () => {}, lesson);
      put(g.p, 3, 0, 10.7);
      addClue(g, 'bind', 'salt', null);
      g.taint = 80;
      mindOf(g).anomaly.waitT = 1e9;
      mindOf(g).anomaly.show = 'done';
      let first = true;
      run(g, 60, { yaw: -Math.PI / 2 }, () => {
        g.p.hp = 100;
        const veil = g.foes.find(f => f.kind === 'veil');
        if (veil && lesson === 1) throw new Error('a veil in the first lesson');
        if (veil && first) {
          first = false;
          met++;
          expect(g.foes).toHaveLength(1);
          expect(flat(veil, g.p)).toBeGreaterThan(VEIL.near - 0.5);
          expect(offAngle(g.p, veil)).toBeLessThan(0.75);
        }
        // nobody stays, so that there is room for it
        g.foes = g.foes.filter(f => f.stateT < 0.5);
      });
    }
  expect(met).toBeGreaterThan(0);
});
test('a round along the line of sight finds the head and the body', () => {
  const s = quiet();
  const f = face(s.g, 'shade', 6);
  const at = { x: 5, y: 1.5, z: 21 };
  const tall = FOE_TUNE.shade.tall - FOE_TUNE.shade.head;
  const d = Math.hypot(6, tall - 1.5);
  sendRound(s.g, at, { x: 0, y: (tall - 1.5) / d, z: -6 / d }, 'ball');
  sendRound(s.g, at, { x: 0, y: -0.1, z: -Math.sqrt(0.99) }, 'ball');
  sendRound(s.g, at, { x: 0.2, y: 0, z: -Math.sqrt(0.96) }, 'ball');
  expect(heard(s, 'shot').map(e => e.hit)).toEqual(['head', 'foe', 'wall']);
  expect(f.hp).toBe(FOE_TUNE.shade.hp - GUN.damage * 3);
});
test('each kind comes and strikes, with a warning before the blow', () => {
  for (const kind of ['shade', 'crawler', 'veil'] as const) {
    const s = quiet();
    face(s.g, kind, 5);
    let warned = -1;
    let hit = -1;
    run(s.g, 9, {}, () => {
      if (warned < 0 && heard(s, 'foe').some(e => e.what === 'wind')) warned = s.g.t;
      if (hit < 0 && s.g.p.hp < 100) hit = s.g.t;
    });
    expect(warned).toBeGreaterThan(0);
    expect(hit - warned).toBeGreaterThan(FOE_TUNE[kind].wind - 0.05);
    expect(heard(s, 'hurt')[0]).toMatchObject({ by: kind, damage: FOE_TUNE[kind].damage });
  }
});
test('stepping back out of the blow is enough against a shade', () => {
  const s = quiet();
  const f = face(s.g, 'shade', 3);
  run(s.g, 4, {}, () => {
    if (f.state === 'wind' || f.state === 'strike') s.g.p.z += 2.1 / 60;
  });
  expect(heard(s, 'foe').some(e => e.what === 'strike')).toBe(true);
  expect(s.g.p.hp).toBe(100);
});
test('a shade comes over the stairs to a sound on the other floor', () => {
  const { g } = quiet();
  put(g.p, 9.5, 3.6, 6);
  const f = addFoe(g, 'shade', { x: 9.5, y: 0, z: 5.5 }, 0);
  run(g, 40, {}, () => {
    if (f.stateT > 0.5 && g.t % 3 < 0.02) g.p.mag = 1;
  });
  expect(f.y).toBe(0); // it knows nothing of the player
  g.p.pitch = 1.2;
  g.p.mag = 1;
  run(g, 0.05, { fire: true, pitch: 1.2 });
  run(g, 25);
  expect(f.y).toBeGreaterThan(3);
});
