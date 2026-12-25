// Whole dives, played by bots: they end, nothing goes out of its bounds, and looking for clues pays
import { expect, test } from 'vitest';
import { KINDS } from '../../src/data/ids.ts';
import { FOE, GUN } from '../../src/data/tune.ts';
import type { Game } from '../../src/logic/types.ts';
import type { Style } from '../bots/bot.ts';
import { runDive } from '../bots/run.ts';
import type { RunResult } from '../bots/run.ts';
import { SMALL } from '../bots/smallSchool.ts';

const SEEDS = [1, 2, 3, 4, 5, 6];
const LONGEST = 900; // s
function check(g: Game): void {
  const { p, anomaly: a } = g;
  const numbers = [p.x, p.y, p.z, p.vx, p.vz, p.yaw, p.spread, a.x, a.y, a.z, a.bind, a.charge, g.taint];
  for (const f of g.foes) numbers.push(f.x, f.y, f.z, f.yaw, f.hp);
  const within = (n: number, min: number, max: number): boolean => n >= min && n <= max;
  const good = [
    numbers.every(Number.isFinite),
    ...[within(p.hp, 0, 100), within(p.mag, 0, GUN.mag), within(g.taint, 0, 100), within(a.bind, 0, 100)],
    ...[within(p.y, -0.01, 3.61), Object.values(p.reserve).every(n => n >= 0)],
    g.foes.filter(f => f.state !== 'dead').length <= FOE.max,
  ];
  if (good.includes(false)) throw new Error(`out of bounds at ${g.t}`);
}
const play = (style: Style, wise = true): RunResult[] =>
  KINDS.flatMap(kind =>
    SEEDS.map(seed => runDive({ school: SMALL, seed, style, kind, wise, maxSec: LONGEST, each: check })),
  );

test('every dive ends, and the careful seal far more often than the lucky', { timeout: 60000 }, () => {
  const careful = play('careful');
  const lucky = play('guess');
  expect([...careful, ...lucky].filter(r => r.end === 'stuck')).toHaveLength(0);
  const sealed = (rs: RunResult[]): number => rs.filter(r => r.end === 'sealed').length;
  expect(sealed(careful)).toBeGreaterThanOrEqual(careful.length * 0.6);
  expect(sealed(lucky)).toBeLessThanOrEqual(lucky.length * 0.35);
  // knowing the anomaly's rule pays as well
  expect(sealed(careful)).toBeGreaterThan(sealed(play('careful', false)));
  for (const kind of KINDS) expect(careful.some(r => r.end === 'sealed' && r.g.truth.kind === kind)).toBe(true);
  // the shooting and the chanting take turns
  const turns = careful.filter(r => r.end === 'sealed').map(r => r.turns);
  expect(turns.reduce((s, n) => s + n, 0) / turns.length).toBeGreaterThan(2);
});
test('the same seed plays out the same', () => {
  const tell = (r: RunResult): string =>
    JSON.stringify([r.end, r.t, r.shots, r.g.p, r.g.anomaly, r.g.foes, r.g.clues, r.events]);
  const once = runDive({ school: SMALL, seed: 9, style: 'careful' });
  expect(tell(runDive({ school: SMALL, seed: 9, style: 'careful' }))).toBe(tell(once));
  expect(tell(runDive({ school: SMALL, seed: 10, style: 'careful' }))).not.toBe(tell(once));
});
