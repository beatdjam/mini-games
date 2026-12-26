// The sealing: altar, binding, chant, a wrong protocol, and the way out
import { expect, test } from 'vitest';
import { SEAL, SEAL_LESSON, TAINT } from '../../src/data/tune.ts';
import { altarPlace, altarUse, canChant, collapse, missing } from '../../src/logic/dive.ts';
import { mindOf } from '../../src/logic/mind.ts';
import { placeVec } from '../../src/logic/notebook.ts';
import { bindHit, feed } from '../../src/logic/seal.ts';
import { addFoe } from '../../src/logic/foes.ts';
import { sendRound } from '../../src/logic/gun.ts';
import { hurtPlayer } from '../../src/logic/state.ts';
import type { Game } from '../../src/logic/types.ts';
import { heard, letIn, put, quiet, run } from '../bots/kit.ts';
import type { Scene } from '../bots/kit.ts';

const TUNE = SEAL_LESSON[3];
// at the true place with the true relic and protocol, the anomaly 3 m off
function atAltar(change?: (g: Game) => void): Scene {
  const s = quiet(6, 'mikaeri');
  const { g } = s;
  g.truth.place = 'shrine';
  g.chosen = { ...g.truth };
  g.relics = [g.truth.calm];
  change?.(g);
  Object.assign(g.p, placeVec(g, 'shrine'), { yaw: 0 });
  run(g, SEAL.altarSec + 0.1, { use: true });
  letIn(g, g.p.x, 0, g.p.z - 3);
  run(g, 0.05);
  return s;
}
const hits = Math.ceil(100 / TUNE.perHit);
// rounds that all hit while it is open
const bind = (g: Game, n = hits): void => {
  g.anomaly.open = 1;
  for (let i = 0; i < n; i++) bindHit(g, g.chosen.bind ?? 'ball');
};

test('the altar needs the chosen place and the chosen relic', () => {
  const { g } = quiet(6);
  g.chosen = { ...g.truth, place: 'shrine' };
  Object.assign(g.p, placeVec(g, 'shrine'));
  expect(altarPlace(g)).toBeNull();
  expect(missing(g)).toBe('relic');
  g.relics = [g.truth.calm];
  expect(altarPlace(g)).toBe('shrine');
  expect(missing(g)).toBe('altar');
  run(g, SEAL.altarSec + 0.1, { use: true });
  expect(g).toMatchObject({ stage: 'seal', altar: { place: 'shrine', chant: 0 } });
  expect(g.taint).toBeGreaterThanOrEqual(TAINT.altar);
  expect(missing(g)).toBeNull();
});
test('only rounds of the chosen kind bind, and only near the altar', () => {
  const { g } = atAltar();
  bindHit(g, 'ball');
  expect(g.anomaly.bind).toBe(0);
  g.anomaly.z -= SEAL.field;
  bind(g, 1);
  expect(g.anomaly.bind).toBe(0);
  g.anomaly.z += SEAL.field;
  bind(g);
  expect(g.anomaly.state).toBe('bound');
});
test('a round binds in full only while it is open, and in good part once it is bound', () => {
  const { g } = atAltar();
  const kind = g.chosen.bind ?? 'ball';
  g.anomaly.open = 0;
  bindHit(g, kind);
  expect(g.anomaly.bind).toBeCloseTo(TUNE.perHit * SEAL.shut.mikaeri);
  for (const share of Object.values(SEAL.shut)) {
    expect(share).toBeGreaterThanOrEqual(0.3);
    expect(share).toBeLessThanOrEqual(0.4);
  }
  bind(g);
  g.anomaly.bind = 50;
  bindHit(g, kind);
  expect(g.anomaly.bind).toBeCloseTo(50 + TUNE.perHit * SEAL.held);
});
test('the case fills the chosen rounds up, as often as asked, and a blow breaks it off', () => {
  const s = atAltar();
  const { g } = s;
  const kind = g.chosen.bind ?? 'salt';
  put(g.anomaly, 1, 0, -5);
  const all = (): number => g.p.reserve[kind] + (g.p.ammo === kind ? g.p.mag : 0);
  for (const left of [3, SEAL.spare - 1, 0]) {
    g.p.reserve[kind] = left;
    expect(altarUse(g)).toBe('spare');
    run(g, 0.05);
    run(g, SEAL.spareSec - 0.1, { use: true });
    expect(all()).toBe(left);
    run(g, 0.2, { use: true });
    expect(all()).toBe(SEAL.spare);
  }
  expect(heard(s, 'spare')).toHaveLength(3);
  expect(altarUse(g)).toBe('candles');
  g.p.reserve[kind] = 0;
  run(g, 0.05);
  run(g, SEAL.spareSec - 0.5, { use: true });
  hurtPlayer(g, 'shade', 1, g.anomaly);
  run(g, 1, { use: true });
  expect(all()).toBe(0);
});
test('a shade put down feeds the binding, but shades alone never bring it to hold', () => {
  const s = atAltar();
  const { g } = s;
  const fell = (): void => {
    const f = addFoe(g, 'shade', { x: g.p.x, y: 0, z: g.p.z - 1 }, Math.PI);
    f.hp = 1;
    sendRound(g, { x: g.p.x, y: 1.2, z: g.p.z }, { x: 0, y: 0, z: -1 }, 'ball');
    expect(f.state).toBe('dead');
  };
  fell();
  expect(heard(s, 'fed')).toMatchObject([{ gain: SEAL.feed }]);
  for (let i = 0; i < 40; i++) fell();
  expect(g.anomaly).toMatchObject({ state: 'roam', bind: SEAL.feedMax });
  bind(g);
  g.anomaly.bind = 40;
  fell();
  expect(g.anomaly.bind).toBeCloseTo(40 + SEAL.feedSec * TUNE.hold);
  // nothing before there is an altar
  const far = quiet(6);
  far.g.anomaly.state = 'bound';
  feed(far.g, 1);
  expect(heard(far, 'fed')).toHaveLength(0);
});
test('the binding runs out in about eight seconds', () => {
  const s = atAltar();
  bind(s.g);
  run(s.g, 7.5);
  expect(s.g.anomaly.state).toBe('bound');
  run(s.g, 1);
  expect(heard(s, 'anomaly').pop()?.what).toBe('loose');
});
test('one binding is not enough for the chant; what was chanted stays', () => {
  const s = atAltar();
  bind(s.g);
  run(s.g, 5, { use: true, mz: 1, fire: true });
  expect(s.g.p.doing).toBe('chant');
  expect(heard(s, 'shot')).toHaveLength(0);
  run(s.g, 5, { use: true });
  expect(s.g.anomaly.state).not.toBe('sealed');
  const so = s.g.altar?.chant ?? 0;
  expect(so).toBeGreaterThan(7);
  letIn(s.g, s.g.p.x, 0, s.g.p.z - 3);
  bind(s.g);
  expect(canChant(s.g)).toBe(true);
  run(s.g, TUNE.chantSec - so + 0.2, { use: true });
  expect(s.g).toMatchObject({ stage: 'leave', anomaly: { state: 'sealed' } });
});
test('a wrong protocol breaks at 100, names one wrong slot and crosses it off', () => {
  const s = atAltar(g => {
    g.chosen.kind = 'hikui';
    g.chosen.bind = g.truth.bind === 'salt' ? 'iron' : 'salt';
  });
  const { g } = s;
  const before = g.taint;
  bind(g, hits - 1);
  expect(heard(s, 'wrong')).toHaveLength(0);
  bind(g, 1);
  const [wrong] = heard(s, 'wrong');
  expect(['kind', 'bind']).toContain(wrong.slot);
  expect(g.left[wrong.slot]).not.toContain(wrong.was);
  expect(g.chosen[wrong.slot]).toBeNull();
  expect(g.taint - before).toBeCloseTo(TAINT.wrong);
  expect(g.altar).not.toBeNull();
  expect(g.anomaly).toMatchObject({ state: 'gone', wrath: SEAL.wrath });
  // and the case is closed for a while
  expect(g.altar?.caseShut).toBe(SEAL.shutSec);
  g.chosen = { ...g.truth };
  g.p.reserve[g.truth.bind] = 0;
  expect(altarUse(g)).toBe('candles');
  run(g, SEAL.shutSec + 0.1, {}, () => {
    g.p.hp = 100;
  });
  expect(g.altar?.caseShut).toBe(0);
  expect(altarUse(g)).toBe('spare');
});
test('after the sealing the back way opens, and the school does not wait for ever', () => {
  const s = atAltar();
  bind(s.g);
  if (s.g.altar) s.g.altar.chant = TUNE.chantSec - 0.1;
  run(s.g, 0.5, { use: true });
  expect(s.g.stage).toBe('leave');
  mindOf(s.g).leaveT = 200;
  expect(collapse(s.g)).toBe(1);
  run(s.g, 1);
  expect(s.g.p.hp).toBeLessThan(100);
  Object.assign(s.g.p, { x: 18, y: 0, z: -5 });
  run(s.g, 3, { use: true });
  expect(s.g.stage).toBe('out');
});

test('a wrong protocol during the first sight does not keep the anomaly away for good', () => {
  const s = atAltar(g => {
    g.chosen.kind = 'hikui';
  });
  mindOf(s.g).anomaly.show = 'on';
  bind(s.g);
  expect(heard(s, 'wrong')).toHaveLength(1);
  s.events.length = 0;
  run(s.g, 12, {}, () => {
    s.g.p.hp = 100;
  });
  expect(heard(s, 'anomaly').map(e => e.what)).toContain('appear');
});
