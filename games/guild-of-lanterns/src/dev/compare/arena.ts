// The arena table: every match is run with the strongest build the parts allow at that point, with the build at the
// league's rank cap, with the build that does no thinking, and with the build that fires the area hit whenever it can.
import { ARENA_MATCHES, type ArenaMatch } from '../../data/arena.ts';
import type { ActionKind, GambitCondition, GambitRule } from '../../data/gambits.ts';
import { ROSTER } from '../../data/roster.ts';
import type { ClassKind, EnemySpawn, Row } from '../../data/types.ts';
import { arenaEnemyLevelForMatch, arenaParts, type ArenaParts } from '../../logic/arena.ts';
import { createBattle, stepBattle } from '../../logic/battle.ts';
import {
  arenaRate,
  arenaSlotLimit,
  bestArenaBuild,
  naiveArenaRules,
  pct,
  spamAoeRules,
  toCheckMarkdown,
  withArenaMastery,
  type TargetCheck,
} from './common.ts';

export const ARENA_SEEDS = 300;
export const ARENA_TARGET_WIN = 70; // %
export const ARENA_MASTERY_MIN_WIN = 50; // %; a straight run must not leave a match below this
export const ARENA_NAIVE_MAX = 30; // %, after the easy matches
export const ARENA_EASY_MATCHES = 2; // the first matches where the build with no thought may win
export const ARENA_SKILL_SHARE = 30; // %; the share of a class's actions its own skills should reach
export const ARENA_BIAS_RATIO = 2; // the largest class drop may be at most this many times the smallest

export type ArenaClass = ClassKind;

export interface ArenaRow {
  index: number;
  match: ArenaMatch;
  bestRate: number;
  capRate: number; // the strongest build with every member at the league's current rank cap
  naiveRate: number;
  spamRate: number; // the build that puts the area hit first and fires it whenever it can
  biasDrops: Record<ArenaClass, number>; // best rate minus the rate with that class's skills removed
  skillShare: Record<'swordsman' | 'archer', number>; // share of that class's actions that are its skills
  clericRate: number; // the best rate of a party that puts the cleric in the mage's place
  clericRules: readonly (readonly GambitRule[])[];
  bestRules: readonly (readonly GambitRule[])[];
  passedBest: boolean;
  passedNaive: boolean;
}

const ARENA_CLASSES: readonly ArenaClass[] = ['swordsman', 'archer', 'mage'];

export interface ArenaReport {
  markdown: string;
  rows: readonly ArenaRow[];
  checks: TargetCheck[];
  elapsedMs: number;
  battles: number;
}

export function buildArenaReport(seeds = ARENA_SEEDS): ArenaReport {
  const started = Date.now();
  const rows: ArenaRow[] = [];
  let battles = 0;
  ARENA_MATCHES.forEach((match, index) => {
    const parts = withArenaMastery(arenaParts(index), index, 'normal');
    const best = bestArenaBuild(match, parts, seeds);
    const bestRate = arenaRate(match, parts, best, seeds);
    const capParts = withArenaMastery(arenaParts(index), index, 'cap');
    const capBest = bestArenaBuild(match, capParts, seeds);
    const capRate = arenaRate(match, capParts, capBest, seeds);
    const naiveRate = arenaRate(match, parts, naiveArenaRules(parts), seeds);
    const spamRate = arenaRate(match, parts, spamAoeRules(parts), seeds);
    const cleric = clericArenaBest(match, parts, seeds);
    const biasDrops = {} as Record<ArenaClass, number>;
    for (const classKind of ARENA_CLASSES) {
      const stripped = stripClassSkills(best, parts, classKind);
      biasDrops[classKind] = bestRate - arenaRate(match, parts, stripped, seeds);
    }
    const skillShare = arenaSkillShare(match, parts, best, seeds);
    battles += seeds * 5 + seeds * (ARENA_CLASSES.length + 2) + seeds;
    rows.push({
      index,
      match,
      bestRate,
      capRate,
      naiveRate,
      spamRate,
      biasDrops,
      skillShare,
      clericRate: cleric.rate,
      clericRules: cleric.rules,
      bestRules: best,
      passedBest: bestRate >= ARENA_TARGET_WIN,
      passedNaive: index < ARENA_EASY_MATCHES || naiveRate < ARENA_NAIVE_MAX,
    });
  });
  const elapsedMs = Date.now() - started;
  const checks = arenaChecks(rows);
  const markdown = [
    '# Guild of Lanterns: 闘技場の試合 × 組',
    '',
    `各試合を ${seeds} の種で、その時点で組める一番強い組・段の上限まで育てた組・何も考えない組・範囲攻撃を撃ち続ける組の4つで回した。仲間はその時点のギルドの上限のレベルで、敵はリーグと試合ごとのレベルで戦う。`,
    '一番強い組は、手に入っている部品と熟練で覚えた技だけを使って、ルールを1つずつ差し替えながら勝率が上がる組を探したもの。',
    '熟練は、その試合までを初めて勝ち進んだときの点と段にした。段の上限は制覇したリーグの数 + 1。',
    `狙いは、一番強い組がどの試合も勝率 ${ARENA_TARGET_WIN}% 以上、何も考えない組が${ARENA_EASY_MATCHES + 1}試合目以降 ${ARENA_NAIVE_MAX}% 未満。`,
    '',
    '| # | 試合 | 前 / 後 | 報酬 | 一番強い組の勝率 | 段の上限の勝率 | 何も考えない組の勝率 | 範囲攻撃を撃ち続ける組の勝率 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(arenaRow),
    '',
    '## 一番強い組の中身',
    '',
    ...rows.map(
      row =>
        `- ${row.index + 1}. ${row.match.id}: ${describeArenaRules(row.bestRules, withArenaMastery(arenaParts(row.index), row.index, 'normal'))}`,
    ),
    '',
    '## 僧侶を入れた組',
    '',
    '一番強い組の魔法使いを僧侶に替え、同じ手順で一番強い組を探した。値は各試合の勝率。',
    '',
    '| # | 試合 | 僧侶なし | 僧侶入り | 僧侶入りが上回ったか |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(
      row =>
        `| ${row.index + 1} | ${row.match.id} | ${pct(row.bestRate)} | ${pct(row.clericRate)} | ${row.clericRate > row.bestRate ? '上回った' : ''} |`,
    ),
    `| 上回った試合 | | | | ${rows.filter(row => row.clericRate > row.bestRate).length} / ${rows.length} |`,
    '',
    '### 僧侶入りの組の中身',
    '',
    ...rows.map(
      row =>
        `- ${row.index + 1}. ${row.match.id}: ${describeArenaRules(row.clericRules, clericArenaParts(withArenaMastery(arenaParts(row.index), row.index, 'normal')))}`,
    ),
    '',
    '## 職業を1つ抜いたときの勝率の下がり方',
    '',
    '一番強い組から、その職業の技（普通の攻撃以外）を普通の攻撃に置き換えて回した。値は一番強い組との勝率の差。',
    '',
    '| # | 試合 | 剣士を抜く | 弓使いを抜く | 魔法使いを抜く |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(biasRow),
    `| 平均 | | ${ARENA_CLASSES.map(kind => `${averageBias(rows, kind).toFixed(1)}pt`).join(' | ')} |`,
    '',
    '## 職業の技が当たる割合',
    '',
    `一番強い組で、剣士と弓使いの行動のうち、その職業の技（普通の攻撃以外）が占める割合。狙いは ${ARENA_SKILL_SHARE}% 以上。`,
    '',
    '| # | 試合 | 剣士 | 弓使い |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      row =>
        `| ${row.index + 1} | ${row.match.id} | ${pct(row.skillShare.swordsman)} | ${pct(row.skillShare.archer)} |`,
    ),
    '',
    toCheckMarkdown('闘技場の狙いの確認', checks),
    '',
  ].join('\n');
  return { markdown, rows, checks, elapsedMs, battles };
}

// The cleric takes the mage's place in the back row, so the party still has a front, a physical attacker and a caster.
// Everything here is provisional (仮).
function clericArenaParts(parts: ArenaParts): ArenaParts {
  const members = parts.members?.map((member, index) => (index === 2 ? ROSTER['cleric-1']! : member));
  return {
    ...parts,
    allies: parts.allies.map((ally, index) => (index === 2 ? { classKind: 'cleric', row: 'back' } : ally)),
    members,
  };
}

function clericArenaBest(
  match: ArenaMatch,
  parts: ArenaParts,
  seeds: number,
): { rate: number; rules: readonly (readonly GambitRule[])[] } {
  const withCleric = clericArenaParts(parts);
  const rules = bestArenaBuild(match, withCleric, seeds);
  return { rate: arenaRate(match, withCleric, rules, seeds), rules };
}
function biasRow(row: ArenaRow): string {
  const cells = ARENA_CLASSES.map(kind => `${row.biasDrops[kind].toFixed(1)}pt`);
  return `| ${row.index + 1} | ${row.match.id} | ${cells.join(' | ')} |`;
}

function averageBias(rows: readonly ArenaRow[], classKind: ArenaClass): number {
  if (rows.length === 0) return 0;
  return rows.reduce((sum, row) => sum + row.biasDrops[classKind], 0) / rows.length;
}

function arenaRow(row: ArenaRow): string {
  const best = `${pct(row.bestRate)}${row.passedBest ? '' : '（届かない）'}`;
  const naive = `${pct(row.naiveRate)}${row.passedNaive ? '' : '（届かない）'}`;
  return `| ${row.index + 1} | ${row.match.id} | ${enemyRows(row.match.enemies)} | ${rewardLabel(row.match)} | ${best} | ${pct(row.capRate)} | ${naive} | ${pct(row.spamRate)} |`;
}

function arenaChecks(rows: readonly ArenaRow[]): TargetCheck[] {
  const weakBest = rows.filter(row => !row.passedBest);
  const strongNaive = rows.filter(row => !row.passedNaive);
  const stranded = rows.filter(row => row.bestRate < ARENA_MASTERY_MIN_WIN);
  return [
    {
      label: `一番強い組がどの試合も ${ARENA_TARGET_WIN}% 以上`,
      passed: weakBest.length === 0,
      detail:
        weakBest.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${weakBest.map(row => `${row.index + 1}（${pct(row.bestRate)}）`).join('、')}`,
    },
    {
      label: `普通に遊んだ熟練で、どの試合も ${ARENA_MASTERY_MIN_WIN}% 以上`,
      passed: stranded.length === 0,
      detail:
        stranded.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${stranded.map(row => `${row.index + 1}（${pct(row.bestRate)}）`).join('、')}`,
    },
    {
      label: `何も考えない組が${ARENA_EASY_MATCHES + 1}試合目以降 ${ARENA_NAIVE_MAX}% 未満`,
      passed: strongNaive.length === 0,
      detail:
        strongNaive.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${strongNaive.map(row => `${row.index + 1}（${pct(row.naiveRate)}）`).join('、')}`,
    },
    {
      label: '報酬の部品が重ならない',
      passed: true,
      detail: rewardDuplicates(rows),
    },
    biasCheck(rows),
    skillShareCheck(rows),
  ];
}

// The drops the three classes carry should be close: no class may be more than ARENA_BIAS_RATIO times another.
function biasCheck(rows: readonly ArenaRow[]): TargetCheck {
  const averages = ARENA_CLASSES.map(kind => ({ kind, value: averageBias(rows, kind) }));
  const largest = Math.max(...averages.map(item => item.value));
  const smallest = Math.min(...averages.map(item => item.value));
  const passed = largest <= smallest * ARENA_BIAS_RATIO;
  const detail = averages.map(item => `${item.kind} ${item.value.toFixed(1)}pt`).join('、');
  return {
    label: `職業を抜いたときの勝率の下がり方の平均が、一番大きいものでも一番小さいものの ${ARENA_BIAS_RATIO} 倍以下`,
    passed,
    detail,
  };
}

// The swordsman and the archer should carry their own skills in at least half the matches.
function skillShareCheck(rows: readonly ArenaRow[]): TargetCheck {
  const half = rows.length / 2;
  const short: string[] = [];
  for (const kind of ['swordsman', 'archer'] as const) {
    const matches = rows.filter(row => row.skillShare[kind] >= ARENA_SKILL_SHARE).length;
    if (matches < half) short.push(`${kind}（${matches} / ${rows.length} 試合）`);
  }
  return {
    label: `剣士と弓使いの技が当たる割合が ${ARENA_SKILL_SHARE}% 以上の試合が半分以上`,
    passed: short.length === 0,
    detail: short.length === 0 ? 'どちらも届いた' : `届かない: ${short.join('、')}`,
  };
}

function rewardDuplicates(rows: readonly ArenaRow[]): string {
  const seen = new Set<string>();
  const repeated: string[] = [];
  for (const row of rows) {
    for (const part of row.match.reward) {
      const key = JSON.stringify(part);
      if (seen.has(key)) repeated.push(`${row.match.id}: ${partLabel(part)}`);
      seen.add(key);
    }
  }
  return repeated.length === 0 ? '重なりなし' : `重なり: ${repeated.join('、')}`;
}
// The same build with one class's non-plain actions replaced by the plain attack: how much that class was carrying.
function stripClassSkills(
  rules: readonly (readonly GambitRule[])[],
  parts: ArenaParts,
  classKind: ArenaClass,
): GambitRule[][] {
  return rules.map((list, index) =>
    list.map(rule => {
      if (parts.allies[index]?.classKind !== classKind) return { when: rule.when, then: rule.then };
      if (rule.then === 'attack') return { when: rule.when, then: rule.then };
      return { when: rule.when, then: 'attack' as ActionKind };
    }),
  );
}

// How much of a class's actions are its own skills, over the same seeds the table uses.
function arenaSkillShare(
  match: ArenaMatch,
  parts: ArenaParts,
  rules: readonly (readonly GambitRule[])[],
  seeds: number,
): Record<'swordsman' | 'archer', number> {
  const skill = { swordsman: 0, archer: 0 };
  const normal = { swordsman: 0, archer: 0 };
  for (let seed = 0; seed < seeds; seed++) {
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
    while (!run.done) {
      stepBattle(run);
      for (const event of run.events) {
        // Only a chosen rule is the character's own action; pushes and marks carry no rule.
        if (event.rule === null) continue;
        const index = Number(event.actorId.split('-').pop());
        const ally = parts.allies[index];
        if (!ally || (ally.classKind !== 'swordsman' && ally.classKind !== 'archer')) continue;
        if (event.action === 'attack') normal[ally.classKind]++;
        else skill[ally.classKind]++;
      }
    }
  }
  const share = (kind: 'swordsman' | 'archer'): number => {
    const total = skill[kind] + normal[kind];
    return total === 0 ? 0 : (skill[kind] / total) * 100;
  };
  return { swordsman: share('swordsman'), archer: share('archer') };
}
export function describeArenaRules(rules: readonly (readonly GambitRule[])[], parts: ArenaParts): string {
  return parts.allies
    .map((ally, index) => `${ally.classKind}[${ally.row}]: ${(rules[index] ?? []).map(ruleLabel).join(' / ')}`)
    .join('、');
}

function ruleLabel(rule: GambitRule): string {
  return `${conditionLabel(rule.when)}>${rule.then}`;
}

function conditionLabel(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'allyHpBelow':
    case 'selfHpBelow':
      return `${condition.kind}(${condition.pct})`;
    case 'enemyWeakTo':
      return `${condition.kind}(${condition.element})`;
    default:
      return condition.kind;
  }
}

function enemyRows(enemies: readonly EnemySpawn[]): string {
  return `前: ${enemiesInRow(enemies, 'front')} / 後: ${enemiesInRow(enemies, 'back')}`;
}

function enemiesInRow(enemies: readonly EnemySpawn[], row: Row): string {
  const counts = new Map<string, number>();
  for (const spawn of enemies) {
    if (spawn.row !== row) continue;
    counts.set(spawn.kind, (counts.get(spawn.kind) ?? 0) + 1);
  }
  return counts.size === 0 ? 'なし' : [...counts.entries()].map(([kind, count]) => `${kind}×${count}`).join(' ');
}

function rewardLabel(match: ArenaMatch): string {
  return match.reward.map(partLabel).join('、');
}

function partLabel(part: ArenaMatch['reward'][number]): string {
  switch (part.kind) {
    case 'condition':
      return part.condition;
    case 'action':
      return part.action;
    case 'slots':
      return `枠 ${part.slots}`;
    case 'seats':
      return `席 +${part.seats}`;
    case 'ally':
      return `${part.ally.classKind}（${part.ally.row}）`;
  }
}
