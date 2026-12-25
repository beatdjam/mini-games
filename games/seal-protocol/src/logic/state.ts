// The few changes that many rules make: the stage, the taint, and the player being hurt
import { clamp } from '@engine/core/index.ts';
import type { FoeKind } from '../data/ids.ts';
import { TAINT } from '../data/tune.ts';
import { vec } from './geom.ts';
import { mindOf } from './mind.ts';
import type { Game, Stage, Vec } from './types.ts';

export function setStage(g: Game, stage: Stage): void {
  if (g.stage === stage) return;
  g.stage = stage;
  g.emit({ type: 'stage', stage });
}
export const isOver = (g: Game): boolean => g.stage === 'out' || g.stage === 'dead';
export const levelOf = (taint: number): 0 | 1 | 2 => (taint >= TAINT.levels[1] ? 2 : taint >= TAINT.levels[0] ? 1 : 0);
export function addTaint(g: Game, n: number): void {
  g.taint = clamp(g.taint + n, 0, 100);
  const m = mindOf(g);
  const level = levelOf(g.taint);
  if (level === m.level) return;
  m.level = level;
  g.emit({ type: 'taint', level });
}
export function hurtPlayer(g: Game, by: FoeKind | 'anomaly', damage: number, from: Vec): void {
  if (isOver(g)) return;
  const p = g.p;
  p.hp = Math.max(0, p.hp - damage);
  p.hurtT = 0;
  // a blow breaks off what the hands were doing; a reload goes on
  if (p.doing !== 'reload') p.doing = 'none';
  mindOf(g).useHeld = true;
  g.emit({ type: 'hurt', by, damage, from: vec(from) });
  if (p.hp <= 0) setStage(g, 'dead');
}
