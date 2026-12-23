// The loss reasons: the candidates a finished battle's record can support, ordered by weight and capped at three.
// It reads the result and the members' available conditions and actions, never draws, and returns i18n keys.
import { t } from '@engine/core/index.ts';
import '../../i18n/ja.ts';
import { CLASSES } from '../../data/classes.ts';
import { ACTION_TARGET, actionAllowed, pairAllowed, type ActionKind, type ConditionKind } from '../../data/gambits.ts';
import type { ClassKind } from '../../data/types.ts';
import { classNameOf } from './report.ts';
import type { BattleHistory, BattleHistoryEvent, BattleResult, EnemyMove, FallenAlly } from './types.ts';

export type LossReasonKind = 'bigHit' | 'firstFallen' | 'flying' | 'unusedRule' | 'shortage' | 'overHeal';

// One phrase of a reason: an i18n key and the values its placeholders take. The values that name game terms are
// already translated through i18n, so a screen can pass the pair straight to t().
export interface LossReasonText {
  key: string;
  params: Record<string, string | number>;
}

// One loss reason with its heading, one-sentence body with numbers, optional advice, and the scene time in seconds.
export interface LossReason {
  kind: LossReasonKind;
  severity: number;
  title: LossReasonText;
  body: LossReasonText;
  fix: LossReasonText | null;
  atSec: number;
  memberId: string | null;
}

// A party slot as the advice sees it: the battle ally id, its class, an optional name key, and the conditions and
// actions the member may use now. Advice only names a condition or action listed here.
export interface LossReasonMember {
  id: string;
  classKind: ClassKind | null;
  nameKey?: string;
  conditions: readonly ConditionKind[];
  actions: readonly ActionKind[];
}

const MAX_REASONS = 3;
const BIG_HIT_SHARE = 0.25;
const BIG_HIT_MIN_DAMAGE = 10;
const OVERHEAL_SHARE = 0.45;
const OVERHEAL_MIN = 5;

interface Choice {
  condition: ConditionKind;
  action: ActionKind;
}

interface FixChoice extends Choice {
  member: LossReasonMember;
}

const INTERRUPT_CHOICES: readonly Choice[] = [
  { condition: 'castingEnemy', action: 'interruptShot' },
  { condition: 'castingEnemy', action: 'trip' },
];
const WARD_CHOICES: readonly Choice[] = [
  { condition: 'allyHpBelow', action: 'prayer' },
  { condition: 'frontAlly', action: 'prayer' },
];
const WARD_BACK_CHOICES: readonly Choice[] = [{ condition: 'allyHpBelow', action: 'prayer' }];
const GUARD_CHOICES: readonly Choice[] = [{ condition: 'selfHpBelow', action: 'guard' }];
const COVER_CHOICES: readonly Choice[] = [
  { condition: 'frontAlly', action: 'coverFront' },
  { condition: 'allyHpBelow', action: 'coverFront' },
];
const MOVE_BACK_CHOICES: readonly Choice[] = [{ condition: 'selfHpBelow', action: 'moveBack' }];

function text(key: string, params: Record<string, string | number> = {}): LossReasonText {
  return { key, params };
}

function classOf(id: string, members: readonly LossReasonMember[]): ClassKind | null {
  const found = members.find(member => member.id === id);
  if (found?.classKind) return found.classKind;
  const prefix = id.split('-')[0] as ClassKind;
  return ['swordsman', 'archer', 'mage', 'cleric'].includes(prefix) ? prefix : null;
}

function memberLabel(id: string, members: readonly LossReasonMember[]): string {
  const found = members.find(member => member.id === id);
  if (found?.nameKey) return t(found.nameKey);
  const classKind = classOf(id, members);
  if (classKind) return t(`class.${classKind}`);
  return classNameOf(id) ?? id;
}

function enemyLabel(kind: NonNullable<BattleHistoryEvent['actorEnemy']>): string {
  return t(`enemy.${kind}`);
}

function moveOf(event: BattleHistoryEvent): EnemyMove {
  if (event.move) return event.move;
  return event.action === 'enemyArea' ? 'area' : 'attack';
}

function moveLabel(move: EnemyMove): string {
  return t(`lossReason.move.${move}`);
}

function conditionLabel(condition: ConditionKind): string {
  return t(`lossReason.condition.${condition}`);
}

function poolLabel(pool: 'mp' | 'spirit'): string {
  return t(`lossReason.pool.${pool}`);
}

function isEnemyDamage(event: BattleHistoryEvent): boolean {
  return event.actorSide === 'enemy' && (event.action === 'enemyAttack' || event.action === 'enemyArea');
}

function findChoice(members: readonly LossReasonMember[], choices: readonly Choice[]): FixChoice | null {
  for (const choice of choices) {
    for (const member of members) {
      if (!member.conditions.includes(choice.condition)) continue;
      if (!member.actions.includes(choice.action)) continue;
      if (!pairAllowed(choice.condition, choice.action)) continue;
      const classKind = classOf(member.id, members);
      if (classKind && !actionAllowed(classKind, choice.action)) continue;
      return { ...choice, member };
    }
  }
  return null;
}

function fixText(kind: 'interrupt' | 'ward' | 'guard' | 'cover' | 'moveBack', choice: FixChoice): LossReasonText {
  return text(`lossReason.fix.${kind}`, {
    member: memberLabel(choice.member.id, [choice.member]),
    action: t(`action.${choice.action}`),
    condition: conditionLabel(choice.condition),
  });
}

function chosenFix(
  choice: FixChoice | null,
  kind: 'interrupt' | 'ward' | 'guard' | 'cover' | 'moveBack',
): LossReasonText | null {
  return choice ? fixText(kind, choice) : null;
}

function canHitFlying(action: ActionKind, classKind: ClassKind | null): boolean {
  if (ACTION_TARGET[action] !== 'enemy') return false;
  if (action === 'aoe' || action === 'trip' || action === 'interruptShot') return true;
  if (classKind === null) return false;
  return CLASSES[classKind].attack !== 'melee';
}

function fixForMove(move: EnemyMove, members: readonly LossReasonMember[]): LossReasonText | null {
  const interrupt = chosenFix(findChoice(members, INTERRUPT_CHOICES), 'interrupt');
  if (interrupt) return interrupt;
  if (move === 'attack' || move === 'heavyAttack') {
    const cover = chosenFix(findChoice(members, COVER_CHOICES), 'cover');
    if (cover) return cover;
  }
  const ward = chosenFix(findChoice(members, WARD_CHOICES), 'ward');
  if (ward) return ward;
  return chosenFix(findChoice(members, GUARD_CHOICES), 'guard');
}

interface DamageGroup {
  kind: NonNullable<BattleHistoryEvent['actorEnemy']>;
  move: EnemyMove;
  damage: number;
  firstAt: number;
}

function topGroup(groups: ReadonlyMap<string, DamageGroup>): DamageGroup | null {
  let best: DamageGroup | null = null;
  for (const group of groups.values()) {
    if (!best || group.damage > best.damage) best = group;
  }
  return best;
}

function bigHitReason(result: BattleResult, members: readonly LossReasonMember[]): LossReason | null {
  const groups = new Map<string, DamageGroup>();
  let taken = 0;
  for (const event of result.history?.events ?? []) {
    if (!isEnemyDamage(event) || !event.actorEnemy) continue;
    const move = moveOf(event);
    for (const target of event.targets) {
      if (target.damage <= 0) continue;
      taken += target.damage;
      const key = `${event.actorEnemy}:${move}`;
      const group = groups.get(key);
      if (group) group.damage += target.damage;
      else groups.set(key, { kind: event.actorEnemy, move, damage: target.damage, firstAt: event.at });
    }
  }
  if (taken <= 0) return null;
  const top = topGroup(groups);
  if (!top) return null;
  const share = top.damage / taken;
  if (share < BIG_HIT_SHARE || top.damage < BIG_HIT_MIN_DAMAGE) return null;
  const enemy = enemyLabel(top.kind);
  const move = moveLabel(top.move);
  return {
    kind: 'bigHit',
    severity: 0.25 + share * 0.9,
    title: text('lossReason.bigHit.title', { enemy, move }),
    body: text('lossReason.bigHit.body', {
      enemy,
      move,
      taken,
      damage: top.damage,
      pct: Math.round(share * 100),
    }),
    fix: fixForMove(top.move, members),
    atSec: top.firstAt,
    memberId: null,
  };
}

function firstFallenReason(result: BattleResult, members: readonly LossReasonMember[]): LossReason | null {
  const fall = result.firstFallen;
  if (!fall) return null;
  const member = memberLabel(fall.id, members);
  const row = t(`row.${fall.row}`);
  const at = fall.at.toFixed(1);
  const groups = new Map<string, DamageGroup>();
  for (const event of result.history?.events ?? []) {
    if (!isEnemyDamage(event) || !event.actorEnemy || event.at > fall.at + 0.0001) continue;
    const move = moveOf(event);
    for (const target of event.targets) {
      if (target.id !== fall.id || target.damage <= 0) continue;
      const key = `${event.actorEnemy}:${move}`;
      const group = groups.get(key);
      if (group) group.damage += target.damage;
      else groups.set(key, { kind: event.actorEnemy, move, damage: target.damage, firstAt: event.at });
    }
  }
  const top = topGroup(groups);
  const body = top
    ? text('lossReason.firstFallen.body', {
        at,
        row,
        member,
        enemy: enemyLabel(top.kind),
        move: moveLabel(top.move),
        damage: top.damage,
      })
    : text('lossReason.firstFallen.bodyUnknown', { at, row, member });
  const early = result.sec > 0 && fall.at <= result.sec * 0.5;
  return {
    kind: 'firstFallen',
    severity: 0.5 + (early ? 0.12 : 0),
    title: text('lossReason.firstFallen.title', { member }),
    body,
    fix: firstFallenFix(fall, members),
    atSec: fall.at,
    memberId: fall.id,
  };
}

function firstFallenFix(fall: FallenAlly, members: readonly LossReasonMember[]): LossReasonText | null {
  const fallen = members.find(member => member.id === fall.id) ?? null;
  const others = members.filter(member => member.id !== fall.id);
  if (fall.row === 'front') {
    const cover = chosenFix(findChoice(others, COVER_CHOICES), 'cover');
    if (cover) return cover;
    const ward = chosenFix(findChoice(members, WARD_CHOICES), 'ward');
    if (ward) return ward;
  } else {
    const ward = chosenFix(findChoice(members, WARD_BACK_CHOICES), 'ward');
    if (ward) return ward;
  }
  if (fallen) {
    const guard = chosenFix(findChoice([fallen], GUARD_CHOICES), 'guard');
    if (guard) return guard;
    if (fall.row === 'front') {
      const moveBack = chosenFix(findChoice([fallen], MOVE_BACK_CHOICES), 'moveBack');
      if (moveBack) return moveBack;
    }
  }
  return text('lossReason.fix.firstFallen');
}

function flyingCount(result: BattleResult): number {
  let count = 0;
  for (const enemy of result.remainingEnemies) if (enemy.traits.includes('flying')) count += enemy.count;
  return count;
}

function flyingFix(members: readonly LossReasonMember[]): LossReasonText | null {
  for (const member of members) {
    if (!member.conditions.includes('flyingEnemy')) continue;
    const classKind = classOf(member.id, members);
    for (const action of member.actions) {
      if (!pairAllowed('flyingEnemy', action)) continue;
      if (classKind && !actionAllowed(classKind, action)) continue;
      if (!canHitFlying(action, classKind)) continue;
      return text('lossReason.fix.flying', {
        member: memberLabel(member.id, members),
        action: t(`action.${action}`),
        condition: conditionLabel('flyingEnemy'),
      });
    }
  }
  return null;
}

function flyingReason(result: BattleResult, members: readonly LossReasonMember[]): LossReason | null {
  const n = flyingCount(result);
  if (n <= 0) return null;
  return {
    kind: 'flying',
    severity: 0.55 + Math.min(0.25, n * 0.05) + (result.flyingBlocked ? 0.05 : 0),
    title: text('lossReason.flying.title'),
    body: text('lossReason.flying.body', { n }),
    fix: flyingFix(members),
    atSec: result.sec,
    memberId: null,
  };
}

function firstUnusedTime(history: BattleHistory | undefined, allyId: string, row: number): number {
  if (!history) return 0;
  for (const skip of history.skips) {
    if (skip.allyId === allyId && skip.rule === row - 1) return skip.at;
  }
  return history.firstActionAt[allyId] ?? 0;
}

function unusedReasons(result: BattleResult, members: readonly LossReasonMember[]): LossReason[] {
  const out: LossReason[] = [];
  for (const member of result.unusedRules) {
    const name = memberLabel(member.id, members);
    for (const rule of member.rules) {
      out.push({
        kind: 'unusedRule',
        severity: 0.3,
        title: text('lossReason.unusedRule.title', { member: name, row: rule.row }),
        body: text('lossReason.unusedRule.body', { member: name, row: rule.row }),
        fix: text('lossReason.fix.unusedRule'),
        atSec: firstUnusedTime(result.history, member.id, rule.row),
        memberId: member.id,
      });
    }
  }
  return out;
}

interface ShortageGroup {
  allyId: string;
  action: ActionKind;
  pool: 'mp' | 'spirit';
  count: number;
  firstAt: number;
  need: number;
  have: number;
}

function shortageReasons(result: BattleResult, members: readonly LossReasonMember[]): LossReason[] {
  const groups = new Map<string, ShortageGroup>();
  for (const skip of result.history?.skips ?? []) {
    if (skip.reason !== 'cost' || !skip.pool) continue;
    const key = `${skip.allyId}:${skip.action}:${skip.pool}`;
    const group = groups.get(key);
    if (group) group.count++;
    else {
      groups.set(key, {
        allyId: skip.allyId,
        action: skip.action,
        pool: skip.pool,
        count: 1,
        firstAt: skip.at,
        need: skip.need ?? 0,
        have: skip.have ?? 0,
      });
    }
  }
  const out: LossReason[] = [];
  for (const group of groups.values()) {
    const member = memberLabel(group.allyId, members);
    const action = t(`action.${group.action}`);
    const pool = poolLabel(group.pool);
    out.push({
      kind: 'shortage',
      severity: 0.32 + Math.min(0.2, group.count * 0.04),
      title: text('lossReason.shortage.title', { member, action, pool }),
      body: text('lossReason.shortage.body', {
        member,
        action,
        pool,
        count: group.count,
        need: group.need,
        have: group.have,
      }),
      fix: text('lossReason.fix.shortage', { pool }),
      atSec: group.firstAt,
      memberId: group.allyId,
    });
  }
  return out;
}

interface OverHealGroup {
  allyId: string;
  action: ActionKind;
  over: number;
  actual: number;
  count: number;
  firstAt: number;
}

function overHealReasons(result: BattleResult, members: readonly LossReasonMember[]): LossReason[] {
  const groups = new Map<string, OverHealGroup>();
  for (const event of result.history?.events ?? []) {
    if (event.actorSide !== 'ally') continue;
    if (event.action !== 'heal' && event.action !== 'mend') continue;
    const over = event.overHeal ?? 0;
    if (over <= 0) continue;
    const actual = event.targets.reduce((sum, target) => sum + target.heal, 0);
    const group = groups.get(event.actorId);
    if (group) {
      group.over += over;
      group.actual += actual;
      group.count++;
    } else {
      groups.set(event.actorId, {
        allyId: event.actorId,
        action: event.action,
        over,
        actual,
        count: 1,
        firstAt: event.at,
      });
    }
  }
  const out: LossReason[] = [];
  for (const group of groups.values()) {
    const total = group.over + group.actual;
    if (group.over < OVERHEAL_MIN || total <= 0 || group.over / total < OVERHEAL_SHARE) continue;
    const name = memberLabel(group.allyId, members);
    out.push({
      kind: 'overHeal',
      severity: 0.15 + (group.over / total) * 0.25,
      title: text('lossReason.overHeal.title', { member: name }),
      body: text('lossReason.overHeal.body', { member: name, total, over: group.over, count: group.count }),
      fix: overHealFix(group.allyId, group.action, members),
      atSec: group.firstAt,
      memberId: group.allyId,
    });
  }
  return out;
}

function overHealFix(allyId: string, action: ActionKind, members: readonly LossReasonMember[]): LossReasonText | null {
  const member = members.find(item => item.id === allyId);
  if (!member) return null;
  if (!member.actions.includes(action)) return null;
  const classKind = classOf(allyId, members);
  if (classKind && !actionAllowed(classKind, action)) return null;
  const condition: ConditionKind = 'allyHpBelow';
  if (!member.conditions.includes(condition) || !pairAllowed(condition, action)) return null;
  return text('lossReason.fix.overHeal', {
    member: memberLabel(allyId, members),
    action: t(`action.${action}`),
    condition: conditionLabel(condition),
  });
}

// The loss reasons of a finished battle, heaviest first and at most three. A win or draw returns an empty list. The
// members carry the conditions and actions their fixes may name; without them the fixes that need a member are null.
export function lossReasons(result: BattleResult, members: readonly LossReasonMember[] = []): LossReason[] {
  if (result.outcome !== 'lose') return [];
  const candidates: LossReason[] = [];
  const add = (reason: LossReason | null): void => {
    if (reason) candidates.push(reason);
  };
  add(bigHitReason(result, members));
  add(firstFallenReason(result, members));
  add(flyingReason(result, members));
  candidates.push(...unusedReasons(result, members));
  candidates.push(...shortageReasons(result, members));
  candidates.push(...overHealReasons(result, members));
  candidates.sort((a, b) => b.severity - a.severity || a.atSec - b.atSec);
  return candidates.slice(0, MAX_REASONS);
}
