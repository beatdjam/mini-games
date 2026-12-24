// Reads the rules a save keeps: each member's list and fixed last row, the retreat rows and the unused parts of the
// archive.
import {
  COMMON_ACTIONS,
  RETREAT_KINDS,
  type ActionKind,
  type GambitRule,
  type RetreatRule,
} from '../../../data/gambits.ts';
import { OMEN_KINDS } from '../../../data/omen.ts';
import type { GuildMember } from '../../../data/roster.ts';
import type { OmenKind } from '../../../data/types.ts';
import { arenaParts, normalizeMemberRules } from '../../arena.ts';
import { masteryRankCap } from '../../mastery.ts';
import { ACTION_KINDS, CONDITION_KINDS, parseGambitRule } from '../page.ts';
import { clampCount, isString, readNumber, unique } from './values.ts';

// The rules are kept per member. An older save kept one list per party slot, but an older save now starts fresh, so
// only the per-member lists are read here. A list with a part the archive no longer holds falls back in normalize.
export function readRules(
  raw: unknown,
  cleared: number,
  roster: readonly string[],
  conquered: number,
  members: Readonly<Record<string, GuildMember>>,
): Record<string, GambitRule[]> {
  const parts = arenaParts(cleared, roster, members);
  const out: Record<string, GambitRule[]> = {};
  const lists = new Map<string, readonly unknown[]>();
  if (raw && typeof raw === 'object') {
    for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
      if (Array.isArray(list)) lists.set(id, list);
    }
  }
  for (const id of roster) {
    const member = members[id];
    if (!member) continue;
    const parsed: GambitRule[] = [];
    for (const item of lists.get(id) ?? []) {
      const rule = parseGambitRule(item, member.classKind);
      if (rule) parsed.push(rule);
    }
    const rank = masteryRankCap(conquered);
    out[id] = normalizeMemberRules(parsed, parts, member, rank);
  }
  return out;
}

// The fixed last row's action, by member. Only the common actions may stand there; a missing or older value attacks.
export function readFallbacks(
  raw: unknown,
  roster: readonly string[],
  members: Readonly<Record<string, GuildMember>>,
): Record<string, ActionKind> {
  const fallbacks: Record<string, ActionKind> = {};
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const id of roster) {
    if (!members[id]) continue;
    const value = saved[id];
    fallbacks[id] =
      isString(value) && (COMMON_ACTIONS as readonly string[]).includes(value) ? (value as ActionKind) : 'attack';
  }
  return fallbacks;
}

export function readRetreatRules(raw: unknown, floors: number): RetreatRule[] {
  if (!Array.isArray(raw)) return [{ when: { kind: 'never' } }];
  const rules: RetreatRule[] = [];
  for (const item of raw) {
    const rule = readRetreatRule(item, floors);
    if (rule) rules.push(rule);
  }
  return rules.length > 0 ? rules : [{ when: { kind: 'never' } }];
}

function readRetreatRule(raw: unknown, floors: number): RetreatRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const when = (raw as { when?: unknown }).when;
  if (!when || typeof when !== 'object') return null;
  const value = when as { kind?: unknown; floor?: unknown; pct?: unknown; omen?: unknown };
  if (typeof value.kind !== 'string' || !(RETREAT_KINDS as readonly string[]).includes(value.kind)) return null;
  if (value.kind === 'reachedFloor') {
    const floor = readNumber(value.floor);
    if (floor === null) return null;
    return { when: { kind: 'reachedFloor', floor: clampCount(floor, 1, floors) } };
  }
  if (
    value.kind === 'allyHpBelow' ||
    value.kind === 'anyAllyHpBelow' ||
    value.kind === 'mageMpBelow' ||
    value.kind === 'carryAtLeast'
  ) {
    const pct = readNumber(value.pct);
    if (pct === null) return null;
    return { when: { kind: value.kind, pct: clampCount(pct, 1, 100) } };
  }
  if (value.kind === 'nextFloorOmen') {
    if (typeof value.omen !== 'string' || !(OMEN_KINDS as readonly string[]).includes(value.omen)) return null;
    return { when: { kind: value.kind, omen: value.omen as OmenKind } };
  }
  if (value.kind === 'allyFell' || value.kind === 'never') return { when: { kind: value.kind } };
  return null;
}

// The archive's parts the guild has not used yet, once each. A part the game no longer knows is dropped.
export function readFresh(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter(isString).filter(isSkillKey).filter(unique) : [];
}

function isSkillKey(key: string): boolean {
  const [kind, value] = key.split(':');
  if (!value) return false;
  if (kind === 'condition') return (CONDITION_KINDS as readonly string[]).includes(value);
  if (kind === 'action') return (ACTION_KINDS as readonly string[]).includes(value);
  return false;
}
