// Shorthands for the tests: idle controls, a dive on the small school, and time going by
import type { School } from '../../src/data/school/types.ts';
import { STEP } from '../../src/data/tune.ts';
import type { KindId } from '../../src/data/ids.ts';
import { newDive, step } from '../../src/logic/dive.ts';
import { mindOf } from '../../src/logic/mind.ts';
import type { Controls, Game, GameEvent } from '../../src/logic/types.ts';
import { SMALL } from './smallSchool.ts';

export const idle = (g: Game, more: Partial<Controls> = {}): Controls => ({
  ...{ mx: 0, mz: 0, yaw: g.p.yaw, pitch: g.p.pitch, fire: false, aim: false, sprint: false, crouch: false },
  ...{ use: false, reload: false, ammo: null, light: false, bell: false, heal: false, ...more },
});
export interface Scene {
  g: Game;
  events: GameEvent[];
}
// a dive with nobody in it: no shade rises and the anomaly stays away unless the test puts one in
export function quiet(seed = 1, kind: KindId = 'mikaeri', school: School = SMALL): Scene {
  const events: GameEvent[] = [];
  const g = newDive(seed, school, e => events.push(e));
  g.truth.kind = kind;
  g.anomaly.kind = kind;
  const m = mindOf(g);
  m.spawnT = 1e9;
  m.anomaly.waitT = 1e9;
  return { g, events };
}
export function put(at: { x: number; y: number; z: number }, x: number, y: number, z: number): void {
  Object.assign(at, { x, y, z });
}
// the anomaly walks in at a place, for as long as the test needs it
export function letIn(g: Game, x: number, y: number, z: number): void {
  put(g.anomaly, x, y, z);
  g.anomaly.state = 'roam';
  g.anomaly.stateT = 0;
  mindOf(g).anomaly.stayT = 1e9;
}
// `sec` of steps; pressed keys (light, bell, reload, ammo, heal) count in the first step only
export function run(g: Game, sec: number, more: Partial<Controls> = {}, each?: () => void): void {
  for (let i = 0; i < Math.round(sec / STEP); i++) {
    const c = idle(g, more);
    if (i > 0) Object.assign(c, { light: false, bell: false, reload: false, ammo: null, heal: false });
    step(g, c, STEP);
    each?.();
  }
}
export const heard = <T extends GameEvent['type']>(s: Scene, type: T): Extract<GameEvent, { type: T }>[] =>
  s.events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
