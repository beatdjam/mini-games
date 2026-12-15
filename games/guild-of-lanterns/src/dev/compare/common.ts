// The tools every comparison table shares: how a party is built up, how a build's win rate is counted, and how a table
// and its checks are written out.
import type { ArenaMatch } from '../../data/arena.ts';
import { ELEMENTS, ELEMENT_BEATS } from '../../data/elements.ts';
import {
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
} from '../../data/gambits.ts';
import { LEAGUES, leagueMatchIndexes } from '../../data/leagues.ts';
import { INITIAL_MEMBERS, INITIAL_PARTY, ORIGINAL_FACE_COLOR, ROSTER, type GuildMember } from '../../data/roster.ts';
import { BATTLE_RULES } from '../../data/rules.ts';
import { GAMBIT_TUNE, MASTERY_TUNE } from '../../data/tune.ts';
import type { Element } from '../../data/types.ts';
import {
  arenaEnemyLevelForMatch,
  guildLevelCap,
  memberActions,
  memberConditions,
  memberGrowthKind,
  partySeats,
  type ArenaParts,
} from '../../logic/arena.ts';
import { battleResult, createBattle, stepBattle } from '../../logic/battle.ts';
import { masteryRankCap, masteryRankForPoints, masterySlotBonus } from '../../logic/mastery.ts';

export interface TargetCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export function toCheckMarkdown(title: string, checks: readonly TargetCheck[]): string {
  const lines = [`### ${title}`, '', '| 狙い | 結果 | 実際 |', '| --- | --- | --- |'];
  for (const check of checks) {
    lines.push(`| ${check.label} | ${check.passed ? '届いた' : '届かない'} | ${check.detail} |`);
  }
  return lines.join('\n');
}

export const pct = (value: number): string => `${value.toFixed(1)}%`;

export const ARENA_TRIAL_SEEDS = 50;
export const ARENA_TRIAL_OFFSET = 1000; // the search uses its own seeds, so it does not fit the table's 300
// The members the comparison sends, in the same order as the arena's party: the first three, then the bench swordsman.
const ARENA_MEMBER_IDS: readonly string[] = [
  ...INITIAL_PARTY,
  ...INITIAL_MEMBERS.filter(id => !INITIAL_PARTY.includes(id)),
];
const ARENA_MEMBERS: readonly GuildMember[] = ARENA_MEMBER_IDS.map(id => ROSTER[id]!).filter(Boolean);

// The leagues fully conquered before this match in one straight run of first wins.
function conqueredBefore(index: number): number {
  return LEAGUES.filter(league => {
    const indexes = leagueMatchIndexes(league);
    return indexes.length > 0 && indexes.every(at => at < index);
  }).length;
}

// The party a table cell runs with: its members, the mastery rank the match would meet and every member at the guild's
// level cap at that point. 'normal' is a straight run of first wins; 'cap' is the league's current highest rank. The
// party fills the seats the match has opened.
export function withArenaMastery(parts: ArenaParts, index: number, mode: 'normal' | 'cap'): ArenaParts {
  const members = parts.members ?? ARENA_MEMBERS.slice(0, Math.min(partySeats(index), ARENA_MEMBERS.length));
  const allies = parts.members
    ? parts.allies
    : members.map(member => ({ classKind: member.classKind, row: member.row }));
  const cap = masteryRankCap(conqueredBefore(index));
  const points = index * MASTERY_TUNE.winGain;
  const masteryRanks = members.map(member =>
    mode === 'cap' ? cap : Math.min(masteryRankForPoints(member, points), cap),
  );
  const level = guildLevelCap(conqueredBefore(index));
  const levels = members.map(() => level);
  const growthKinds = members.map(member => memberGrowthKind(member.id));
  const slotLimit = parts.slots + Math.max(0, ...masteryRanks.map(rank => masterySlotBonus(rank)));
  return { ...parts, allies, members, masteryRanks, levels, growthKinds, slotLimit };
}

function arenaMemberAt(parts: ArenaParts, index: number): GuildMember {
  const member = parts.members?.[index];
  if (member) return member;
  const ally = parts.allies[index];
  return {
    id: `slot-${index}`,
    classKind: ally?.classKind ?? 'swordsman',
    row: ally?.row ?? 'front',
    temperament: 'brave',
    name: 'member.name.lisa',
    face: 'swordsman-1',
    faceColor: ORIGINAL_FACE_COLOR,
    growthKind: 'normal',
    growthCap: 30,
    condition: 'nearestEnemy',
  };
}

function arenaRankAt(parts: ArenaParts, index: number): number {
  return parts.masteryRanks?.[index] ?? 1;
}

export function arenaSlotLimit(parts: ArenaParts): number {
  return parts.slotLimit ?? parts.slots;
}
export function naiveArenaRules(parts: ArenaParts): GambitRule[][] {
  return parts.allies.map(() =>
    Array.from({ length: arenaSlotLimit(parts) }, () => ({
      when: { kind: 'nearestEnemy' } as const,
      then: 'attack' as const,
    })),
  );
}

// The actions one party slot can offer: the archive's actions plus the skills its mastery has opened.
function arenaActionsFor(parts: ArenaParts, index: number): ActionKind[] {
  return memberActions(parts, arenaMemberAt(parts, index), arenaRankAt(parts, index));
}

// The build that never saves the area hit: the mage puts it first and fires it whenever there is an enemy.
export function spamAoeRules(parts: ArenaParts): GambitRule[][] {
  const slots = arenaSlotLimit(parts);
  return parts.allies.map(ally =>
    Array.from({ length: slots }, (_, slot) => ({
      when: { kind: 'nearestEnemy' } as const,
      then: (slot === 0 && ally.classKind === 'mage' ? 'aoe' : 'attack') as ActionKind,
    })),
  );
}

interface ArenaCell {
  winRate: number; // %
  avgHp: number; // the party's remaining HP over its full HP (%)
}
// A build's two numbers: the wins it takes, and the HP it keeps. The HP share tells two builds that win or lose the same
// apart, so a search does not stop as soon as every start loses.
function arenaCell(
  match: ArenaMatch,
  parts: ArenaParts,
  rules: readonly (readonly GambitRule[])[],
  seeds: number,
  offset = 0,
): ArenaCell {
  let wins = 0;
  let hp = 0;
  for (let seed = offset; seed < offset + seeds; seed++) {
    const run = createBattle({
      enemies: match.enemies,
      seed,
      levels: parts.levels,
      growth: parts.growthKinds,
      enemyLevel: arenaEnemyLevelForMatch(match.id),
      party: parts.allies,
      partyGambits: rules as GambitRule[][],
      slotLimit: arenaSlotLimit(parts),
      masteryRanks: parts.masteryRanks,
    });
    while (!run.done) stepBattle(run);
    const result = battleResult(run);
    if (result.outcome === 'win') wins++;
    hp += result.allyHpRatio;
  }
  return { winRate: (wins / seeds) * 100, avgHp: (hp / seeds) * 100 };
}

function strongerArena(cell: ArenaCell, held: ArenaCell): boolean {
  return cell.winRate > held.winRate || (cell.winRate === held.winRate && cell.avgHp > held.avgHp);
}

export function arenaRate(
  match: ArenaMatch,
  parts: ArenaParts,
  rules: readonly (readonly GambitRule[])[],
  seeds: number,
  offset = 0,
): number {
  return arenaCell(match, parts, rules, seeds, offset).winRate;
}
// Start from a few sensible orders (healer first, flyers first, and so on) and let each settle one rule at a time.
// Trying more than one start keeps rules that only help together from being lost behind the plain attack.
const ARENA_START_ORDERS: readonly (readonly ArenaAnswer[])[] = [
  ['simmer', 'casting', 'healer', 'flying', 'tough', 'horde', 'element', 'guard', 'mend', 'lowest'],
  ['casting', 'simmer', 'flying', 'healer', 'tough', 'horde', 'element', 'guard', 'lowest'],
  ['healer', 'flying', 'tough', 'horde', 'element', 'guard', 'mend', 'lowest'],
  ['horde', 'element', 'simmer', 'casting', 'tough', 'healer', 'flying', 'guard', 'lowest'],
  ['casting', 'simmer', 'element', 'healer', 'flying', 'tough', 'horde', 'guard', 'lowest'],
  ['element', 'healer', 'flying', 'simmer', 'casting', 'tough', 'horde', 'guard', 'lowest'],
  ['simmer', 'guard', 'taunt', 'cover', 'healer', 'flying', 'casting', 'tough', 'horde', 'element', 'lowest'],
];

type ArenaAnswer =
  | 'healer'
  | 'flying'
  | 'tough'
  | 'horde'
  | 'element'
  | 'guard'
  | 'mend'
  | 'cover'
  | 'taunt'
  | 'lowest'
  | 'casting'
  | 'simmer';

export function bestArenaBuild(match: ArenaMatch, parts: ArenaParts, seeds: number): GambitRule[][] {
  const starts = [naiveArenaRules(parts), ...ARENA_START_ORDERS.map(order => arenaOrderBuild(match, parts, order))];
  const candidates = [...starts];
  for (const start of starts) {
    candidates.push(polishArenaBuild(match, parts, start, ARENA_TRIAL_SEEDS, ARENA_TRIAL_OFFSET));
  }
  let best = candidates[0];
  let bestCell: ArenaCell = { winRate: -1, avgHp: -1 };
  for (const rules of candidates) {
    const cell = arenaCell(match, parts, rules, seeds);
    if (strongerArena(cell, bestCell)) {
      best = rules;
      bestCell = cell;
    }
  }
  return best;
}

// One pass over every slot: try every unlocked rule there and keep it when the build gets stronger. A tie in win rate
// goes to the build that keeps more HP, so a losing start can still move towards the answer.
function polishArenaBuild(
  match: ArenaMatch,
  parts: ArenaParts,
  start: GambitRule[][],
  seeds: number,
  offset: number,
): GambitRule[][] {
  const rules = start.map(list => list.map(rule => ({ ...rule })));
  const slots = arenaSlotLimit(parts);
  let best = arenaCell(match, parts, rules, seeds, offset);
  for (let member = 0; member < parts.allies.length; member++) {
    const candidates = arenaRuleCandidates(match, parts, member);
    for (let slot = 0; slot < slots; slot++) {
      let held = rules[member][slot];
      for (const candidate of candidates) {
        if (JSON.stringify(candidate) === JSON.stringify(held)) continue;
        rules[member][slot] = candidate;
        const cell = arenaCell(match, parts, rules, seeds, offset);
        if (strongerArena(cell, best)) {
          best = cell;
          held = candidate;
        } else {
          rules[member][slot] = held;
        }
      }
      rules[member][slot] = held;
    }
  }
  return rules;
}

// A build that puts each answer in the order given, as far as the class and the unlocked parts allow.
function arenaOrderBuild(match: ArenaMatch, parts: ArenaParts, order: readonly ArenaAnswer[]): GambitRule[][] {
  const slots = arenaSlotLimit(parts);
  return parts.allies.map((_ally, index) => {
    const rules: GambitRule[] = [];
    for (const answer of order) {
      for (const rule of answerRules(answer, index, match, parts)) {
        if (rules.length >= slots) break;
        if (!arenaRuleCandidates(match, parts, index).some(item => JSON.stringify(item) === JSON.stringify(rule)))
          continue;
        if (rules.some(item => JSON.stringify(item) === JSON.stringify(rule))) continue;
        rules.push(rule);
      }
    }
    while (rules.length < slots) {
      rules.push({ when: { kind: 'nearestEnemy' }, then: 'attack' });
    }
    return rules;
  });
}

function answerRules(answer: ArenaAnswer, index: number, match: ArenaMatch, parts: ArenaParts): GambitRule[] {
  const classKind = parts.allies[index]?.classKind ?? 'swordsman';
  const has = (trait: 'flying' | 'healer' | 'tough'): boolean =>
    match.enemies.some(spawn => BATTLE_RULES.enemies[spawn.kind].traits.includes(trait));
  const allowedConditions = memberConditions(parts, arenaMemberAt(parts, index), arenaRankAt(parts, index));
  const hasCondition = (condition: ConditionKind): boolean => allowedConditions.includes(condition);
  const hasAction = (action: ActionKind): boolean => arenaActionsFor(parts, index).includes(action);
  switch (answer) {
    case 'healer': {
      if (!has('healer') || !hasCondition('healerEnemy')) return [];
      if (classKind === 'archer' && hasAction('interruptShot')) {
        return [
          { when: { kind: 'healerEnemy' }, then: 'interruptShot' },
          { when: { kind: 'healerEnemy' }, then: 'attack' },
        ];
      }
      return hasAction('attack') ? [{ when: { kind: 'healerEnemy' }, then: 'attack' }] : [];
    }
    case 'flying':
      if (classKind === 'swordsman' || !has('flying') || !hasCondition('flyingEnemy')) return [];
      return hasAction('attack') ? [{ when: { kind: 'flyingEnemy' }, then: 'attack' }] : [];
    case 'tough':
      if (!has('tough') || !hasCondition('toughEnemy')) return [];
      if (classKind === 'archer' && hasAction('aimedShot'))
        return [{ when: { kind: 'toughEnemy' }, then: 'aimedShot' }];
      return hasAction('attack') ? [{ when: { kind: 'toughEnemy' }, then: 'attack' }] : [];
    case 'horde':
      return match.enemies.length >= 4 && hasCondition('nearestEnemy') && hasAction('aoe')
        ? [{ when: { kind: 'nearestEnemy' }, then: 'aoe' }]
        : [];
    case 'element': {
      const out: GambitRule[] = [];
      if (!hasCondition('enemyWeakTo')) return out;
      for (const spawn of match.enemies) {
        const enemyElement = BATTLE_RULES.enemies[spawn.kind].element;
        if (!enemyElement) continue;
        for (const element of ELEMENTS) {
          if (ELEMENT_BEATS[element] !== enemyElement) continue;
          const action = classKind === 'cleric' ? (element === 'light' ? 'purify' : null) : elementAction(element);
          if (!action || !hasAction(action)) continue;
          out.push({ when: { kind: 'enemyWeakTo', element }, then: action });
        }
      }
      return out;
    }
    case 'guard':
      if (hasCondition('selfHpBelow') && hasAction('guard'))
        return [{ when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'guard' }];
      return [];
    case 'mend':
      if (classKind === 'cleric' && hasCondition('allyHpBelow') && hasAction('heal'))
        return [{ when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'heal' }];
      return classKind === 'mage' && hasCondition('allyHpBelow') && hasAction('mend')
        ? [{ when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'mend' }]
        : [];
    case 'cover':
      return classKind === 'swordsman' && hasCondition('allyHpBelow') && hasAction('coverFront')
        ? [{ when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'coverFront' }]
        : [];
    case 'taunt':
      return classKind === 'swordsman' && hasCondition('enemyTargetingAlly') && hasAction('taunt')
        ? [{ when: { kind: 'enemyTargetingAlly' }, then: 'taunt' }]
        : [];
    case 'lowest':
      return hasCondition('lowestHpEnemy') && hasAction('attack')
        ? [{ when: { kind: 'lowestHpEnemy' }, then: 'attack' }]
        : [];
    case 'casting': {
      if (!hasCaster(match) || !hasCondition('castingEnemy')) return [];
      if (classKind === 'archer' && hasAction('interruptShot'))
        return [{ when: { kind: 'castingEnemy' }, then: 'interruptShot' }];
      if (classKind === 'swordsman' && hasAction('trip')) return [{ when: { kind: 'castingEnemy' }, then: 'trip' }];
      return [];
    }
    case 'simmer': {
      const out: GambitRule[] = [];
      if (classKind === 'swordsman') {
        if (hasAction('trip')) out.push({ when: { kind: 'nearestEnemy' }, then: 'trip' });
        if (hasAction('assault')) out.push({ when: { kind: 'nearestEnemy' }, then: 'assault' });
      }
      if (classKind === 'archer') {
        if (hasAction('slowArrow')) out.push({ when: { kind: 'nearestEnemy' }, then: 'slowArrow' });
        if (hasAction('aimedShot') && (has('flying') || has('tough')))
          out.push({ when: { kind: 'nearestEnemy' }, then: 'aimedShot' });
      }
      if (classKind === 'cleric' && hasAction('purify')) out.push({ when: { kind: 'nearestEnemy' }, then: 'purify' });
      return out;
    }
  }
}

// The enemy kinds that take time before their action lands: the healer, the brute and the storm.
function hasCaster(match: ArenaMatch): boolean {
  return match.enemies.some(spawn => {
    const def = BATTLE_RULES.enemies[spawn.kind];
    return spawn.kind === 'brute' || spawn.kind === 'storm' || def.traits.includes('healer');
  });
}

const ARENA_SKIP_ACTIONS: readonly ActionKind[] = ['moveFront', 'moveBack'];

function arenaRuleCandidates(match: ArenaMatch, parts: ArenaParts, index: number): GambitRule[] {
  const conditions = arenaConditions(match, parts, index);
  const actions = arenaActionsFor(parts, index).filter(action => !ARENA_SKIP_ACTIONS.includes(action));
  const out: GambitRule[] = [];
  const seen = new Set<string>();
  for (const when of conditions) {
    for (const then of actions) {
      if (!pairAllowed(when.kind, then)) continue;
      const key = `${JSON.stringify(when)}>${then}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ when, then });
    }
  }
  return out;
}

// The selectors worth trying for one member in a match: the ones whose enemy mark is there, plus the ones that pick an
// ally or the character itself.
function arenaConditions(match: ArenaMatch, parts: ArenaParts, index: number): GambitCondition[] {
  const has = (trait: 'flying' | 'healer' | 'tough'): boolean =>
    match.enemies.some(spawn => BATTLE_RULES.enemies[spawn.kind].traits.includes(trait));
  const allowed = memberConditions(parts, arenaMemberAt(parts, index), arenaRankAt(parts, index));
  const conditions: GambitCondition[] = [];
  const add = (condition: GambitCondition): void => {
    if (!allowed.includes(condition.kind)) return;
    if (conditions.some(item => JSON.stringify(item) === JSON.stringify(condition))) return;
    conditions.push(condition);
  };
  add({ kind: 'nearestEnemy' });
  add({ kind: 'lowestHpEnemy' });
  if (has('flying')) add({ kind: 'flyingEnemy' });
  if (has('healer')) add({ kind: 'healerEnemy' });
  if (has('tough')) add({ kind: 'toughEnemy' });
  if (hasCaster(match)) add({ kind: 'castingEnemy' });
  const elements = new Set<Element>();
  for (const spawn of match.enemies) {
    const element = BATTLE_RULES.enemies[spawn.kind].element;
    if (element) elements.add(element);
  }
  for (const element of ELEMENTS) {
    if (!parts.allies.some((_, at) => arenaActionsFor(parts, at).includes(elementAction(element)))) continue;
    for (const enemyElement of elements) {
      if (ELEMENT_BEATS[element] === enemyElement) add({ kind: 'enemyWeakTo', element });
    }
  }
  add({ kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct });
  add({ kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct });
  add({ kind: 'frontAlly' });
  add({ kind: 'alwaysSelf' });
  add({ kind: 'enemyTargetingAlly' });
  add({ kind: 'enemyTargetingSelf' });
  return conditions;
}

function elementAction(element: Element): ActionKind {
  switch (element) {
    case 'fire':
      return 'fireAttack';
    case 'water':
      return 'waterAttack';
    case 'wind':
      return 'windAttack';
    case 'earth':
      return 'earthAttack';
    case 'light':
      return 'lightAttack';
    case 'dark':
      return 'attack';
  }
}
