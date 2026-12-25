// What a won match brought: each member's experience, the money and materials, the conquest's member, seat and skills, and
// the parts a first win added. Pure models.
import { t } from '@engine/core/index.ts';
import type { ArenaExample, ArenaPart } from '../../data/arena.ts';
import type { GuildMember } from '../../data/roster.ts';
import {
  guildLevelCap,
  guildParts,
  memberDef,
  memberSlotsFor,
  type ArenaSettle,
  type GuildProgress,
  type MasteryUnlock,
} from '../../logic/arena.ts';
import { levelProgress, memberLevelCap } from '../../logic/growth.ts';
import { describeAction, describeCondition } from '../describe.ts';
import { memberNameById, memberNameText, memberPortraitUrl } from '../members.ts';
import { makeCondition } from '../save.ts';
import { arenaPartName } from '../screens/leagues.ts';
import { memberMeta } from '../screens/roster.ts';

export interface ConquestMemberModel {
  name: string;
  meta: string;
  portrait: string | null;
}

// The conquest's frame: the member it brought, the seat it opened, the cap it raised and one short line per skill,
// slot or stat gain.
export interface ConquestModel {
  title: string;
  members: ConquestMemberModel[];
  seats: string | null;
  capLine: string | null;
  unlockLines: string[];
}

export function conquestModel(
  arena: GuildProgress,
  members: readonly GuildMember[],
  alwaysRewards: readonly ArenaPart[],
  unlocks: readonly MasteryUnlock[],
  conquered: number,
): ConquestModel {
  const seats = alwaysRewards.reduce((sum, part) => (part.kind === 'seats' ? sum + part.seats : sum), 0);
  const capAfter = guildLevelCap(arena.conquered.length);
  const capBefore = guildLevelCap(Math.max(0, arena.conquered.length - conquered));
  return {
    title: t('guild.conquest.title'),
    members: members.map(member => ({
      name: memberNameText(member),
      meta: memberMeta(arena, member),
      portrait: memberPortraitUrl(member),
    })),
    seats: seats > 0 ? t('guild.conquest.seats', { n: seats }) : null,
    capLine: capAfter > capBefore ? t('guild.capRise', { before: capBefore, after: capAfter }) : null,
    unlockLines: masteryUnlockLines(arena, unlocks),
  };
}

// What the conquest's new rank opened: the learned skills in one line, the rule slots and stat gain every member gets
// in one "all" line, and a line for each gain that only some members get. There is no explanation.
function masteryUnlockLines(arena: GuildProgress, unlocks: readonly MasteryUnlock[]): string[] {
  const lines: string[] = [];
  const skills: string[] = [];
  const everyone = unlocks.length === arena.roster.length;
  const first = unlocks[0];
  const uniformSlots =
    everyone && first !== undefined && first.slots > 0 && unlocks.every(unlock => unlock.slots === first.slots);
  const uniformStat =
    everyone &&
    first !== undefined &&
    first.statGain > 0 &&
    unlocks.every(unlock => unlock.statGain === first.statGain);
  const allGains: string[] = [];
  for (const unlock of unlocks) {
    const name = memberNameText(unlock.member);
    if (unlock.actions.length > 0) {
      const actions = unlock.actions.map(action => t(`action.${action}`)).join(t('guild.conquest.actionSep'));
      skills.push(t('guild.conquest.learned', { name, action: actions }));
    }
    if (uniformSlots) continue;
    if (unlock.slots > 0) {
      const after = memberSlotsFor(guildParts(arena), unlock.member, unlock.rank);
      lines.push(unlockLine(name, t('guild.conquest.slots', { before: after - unlock.slots, after })));
    }
  }
  if (uniformSlots && first) allGains.push(t('guild.conquest.slotsGain', { n: first.slots }));
  if (uniformStat && first) allGains.push(t('guild.conquest.stat', { pct: Math.round(first.statGain * 100) }));
  const head: string[] = [];
  if (allGains.length > 0) {
    head.push(unlockLine(t('guild.conquest.all'), allGains.join(t('guild.conquest.sep'))));
  }
  if (skills.length > 0) {
    head.push(t('guild.conquest.newSkills', { list: skills.join(t('guild.conquest.skillSep')) }));
  }
  if (!uniformStat) {
    for (const unlock of unlocks) {
      if (unlock.statGain > 0) {
        const name = memberNameText(unlock.member);
        lines.push(unlockLine(name, t('guild.conquest.stat', { pct: Math.round(unlock.statGain * 100) })));
      }
    }
  }
  return [...head, ...lines];
}

function unlockLine(name: string, text: string): string {
  return t('guild.conquest.unlock', { name, text });
}

// One part a first win added: its kind, its name, what it does, and a rule that shows how to use it.
export interface RewardPartModel {
  kind: string;
  name: string;
  description: string | null;
  example: string;
  index: number;
  exampleAt: ArenaExample;
}

export interface RewardModel {
  title: string;
  parts: RewardPartModel[];
}

export function rewardModel(parts: readonly ArenaPart[], opponentCount: number): RewardModel {
  return {
    title: t('arena.reveal.title'),
    parts: parts.map((part, index) => ({
      kind: arenaPartKind(part),
      name: arenaPartName(part),
      description: arenaPartDescription(part, opponentCount),
      example: t('arena.reveal.example', {
        className: t(`class.${part.example.classKind}`),
        when: t(`condition.${part.example.condition}`),
        then: t(`action.${part.example.action}`),
      }),
      index,
      exampleAt: part.example,
    })),
  };
}

// The reward's skills also get their explanation, so a match says what its prize does before the fight.
function arenaPartDescription(part: ArenaPart, opponentCount = 0): string | null {
  if (part.kind === 'condition') {
    const condition = makeCondition(part.condition, { kind: 'nearestEnemy' });
    return describeCondition(condition);
  }
  if (part.kind === 'action') return describeAction(part.action, opponentCount || undefined);
  return null;
}

// The reveal names a part's kind apart from its name, so "an ally" does not read as "Ally: swordsman".
function arenaPartKind(part: ArenaPart): string {
  return t(`arena.partKind.${part.kind}`);
}

// One member's experience after a won match: the band before and after it, the experience gained, and the level word
// it reached or the cap word when it can take no more.
export interface ArenaExpRowModel {
  id: string;
  name: string;
  gained: number;
  beforeRatio: number;
  afterRatio: number;
  level: string | null;
  capped: boolean;
}

// What a won match changed: each member's experience, and the money and materials only when they increased.
export interface ArenaGainModel {
  title: string;
  exp: ArenaExpRowModel[];
  money: string | null;
  materials: string | null;
}

// The experience band a level progress stands at, from 0 for a fresh level to 1 for a full one or a capped member.
function expBandRatio(progress: { atCap: boolean; into: number; need: number }): number {
  if (progress.atCap) return 1;
  return progress.need > 0 ? Math.max(0, Math.min(1, progress.into / progress.need)) : 1;
}

// The win's changes from the settle's before and after numbers: each fighting member's experience band and level word,
// and the money and materials rows only when they grew.
export function arenaGainsModel(arena: GuildProgress, settle: ArenaSettle): ArenaGainModel | null {
  if (!settle.won) return null;
  const exp = settle.expChanges.map(change => {
    const cap = memberLevelCap(arena.conquered.length, change.id, memberDef(arena, change.id));
    const before = levelProgress(change.before, cap);
    const after = levelProgress(change.after, cap);
    const gained = Math.max(0, Math.floor(change.after) - Math.floor(change.before));
    const capped = after.atCap;
    return {
      id: change.id,
      name: memberNameById(arena, change.id),
      gained,
      // A member who is already at its cap shows a full band even when no experience went in.
      beforeRatio: capped && gained === 0 ? 1 : expBandRatio(before),
      afterRatio: capped ? 1 : expBandRatio(after),
      level: capped
        ? t('guild.capReached')
        : after.level > before.level
          ? t('guild.levelUp', { before: before.level, after: after.level })
          : null,
      capped,
    };
  });
  return {
    title: t('dive.expTitle'),
    exp,
    money: settle.moneyGained > 0 ? t('result.moneyGain', { n: settle.moneyGained }) : null,
    materials: settle.materialsGained > 0 ? t('result.materialsGain', { n: settle.materialsGained }) : null,
  };
}
