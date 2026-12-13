// The novice league with three members: the strongest build the parts at that point allow, for the first league's
// matches. Everything here is provisional (仮).
import { ARENA_MATCHES } from '../../data/arena.ts';
import type { GambitRule } from '../../data/gambits.ts';
import { LEAGUES, leagueMatchIndexes } from '../../data/leagues.ts';
import { INITIAL_PARTY, PARTY_TUNE, ROSTER } from '../../data/roster.ts';
import { arenaParts } from '../../logic/arena.ts';
import { ARENA_SEEDS, ARENA_TARGET_WIN, describeArenaRules } from './arena.ts';
import { arenaRate, bestArenaBuild, pct, toCheckMarkdown, withArenaMastery, type TargetCheck } from './common.ts';

// The first league with only the seats the party starts with. It checks that three members can still win every novice
// match with the strongest build the parts at that point allow. Everything here is provisional (仮).
const PARTY_THREE_MEMBERS = INITIAL_PARTY.slice(0, PARTY_TUNE.seats).map(id => ROSTER[id]!);
const PARTY_THREE_PARTY = PARTY_THREE_MEMBERS.map(member => ({ classKind: member.classKind, row: member.row }));

export interface PartyThreeRow {
  match: string;
  bestRate: number; // %
  bestRules: readonly (readonly GambitRule[])[];
}

export interface PartyThreeReport {
  markdown: string;
  rows: readonly PartyThreeRow[];
  checks: TargetCheck[];
  elapsedMs: number;
  battles: number;
}

export function buildPartyThreeReport(seeds = ARENA_SEEDS): PartyThreeReport {
  const started = Date.now();
  const league = LEAGUES[0]!;
  const rows: PartyThreeRow[] = [];
  let battles = 0;
  for (const index of leagueMatchIndexes(league)) {
    const match = ARENA_MATCHES[index]!;
    const parts = withArenaMastery(
      { ...arenaParts(index), allies: PARTY_THREE_PARTY, members: PARTY_THREE_MEMBERS },
      index,
      'normal',
    );
    const bestRules = bestArenaBuild(match, parts, seeds);
    const bestRate = arenaRate(match, parts, bestRules, seeds);
    battles += seeds;
    rows.push({ match: match.id, bestRate, bestRules });
  }
  const elapsedMs = Date.now() - started;
  const weak = rows.filter(row => row.bestRate < ARENA_TARGET_WIN);
  const checks: TargetCheck[] = [
    {
      label: `3人で組める一番強い組がどの試合も ${ARENA_TARGET_WIN}% 以上`,
      passed: weak.length === 0,
      detail:
        weak.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${weak.map(row => `${row.match}（${pct(row.bestRate)}）`).join('、')}`,
    },
  ];
  const markdown = [
    '# Guild of Lanterns: 見習いリーグを3人で回す',
    '',
    `最初の3人（${PARTY_THREE_PARTY.map(ally => ally.classKind).join('・')}）で、各試合を ${seeds} の種で回した。`,
    '各試合の部品は、その試合までに手に入る物だけ。一番強い組は、ルールを1つずつ差し替えながら勝率が上がる組を探したもの。',
    `狙いは、一番強い組がどの試合も勝率 ${ARENA_TARGET_WIN}% 以上。`,
    '',
    '| # | 試合 | 一番強い組の勝率 |',
    '| --- | --- | --- |',
    ...rows.map((row, at) => `| ${at + 1} | ${row.match} | ${pct(row.bestRate)} |`),
    '',
    '## 一番強い組の中身',
    '',
    ...rows.map((row, at) => {
      const parts = withArenaMastery(
        {
          ...arenaParts(leagueMatchIndexes(league)[at]!),
          allies: PARTY_THREE_PARTY,
          members: PARTY_THREE_MEMBERS,
        },
        leagueMatchIndexes(league)[at]!,
        'normal',
      );
      return `- ${at + 1}. ${row.match}: ${describeArenaRules(row.bestRules, parts)}`;
    }),
    '',
    toCheckMarkdown('3人の狙いの確認', checks),
    '',
  ].join('\n');
  return { markdown, rows, checks, elapsedMs, battles };
}
