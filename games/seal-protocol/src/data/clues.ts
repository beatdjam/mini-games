// What the clues say, as a list: which slot of the protocol each one speaks of, and which candidate it crosses off. The
// words are in src/i18n/ (data.clue, by `text`); the picture of a clue is told by `Prop.what`.
import type { CalmId, KindId, SealId } from './ids.ts';

export interface TraceText {
  text: string;
  slot: 'kind';
  by: KindId; // whose mark it is
  ruledOut: KindId;
}
export interface PoolText {
  text: string;
  slot: 'bind';
  ruledOut: SealId; // the round that the pool swallowed
}
export interface PaperText {
  text: string;
  slot: 'calm';
  ruledOut: CalmId; // the relic it speaks of
}
export const TRACES: readonly TraceText[] = [
  { text: 'steps-bell', slot: 'kind', by: 'mikaeri', ruledOut: 'yobigoe' },
  { text: 'steps-lamp', slot: 'kind', by: 'mikaeri', ruledOut: 'hikui' },
  { text: 'door-torch', slot: 'kind', by: 'yobigoe', ruledOut: 'hikui' },
  { text: 'door-watch', slot: 'kind', by: 'yobigoe', ruledOut: 'mikaeri' },
  { text: 'bulb-chair', slot: 'kind', by: 'hikui', ruledOut: 'mikaeri' },
  { text: 'bulb-clock', slot: 'kind', by: 'hikui', ruledOut: 'yobigoe' },
];
export const POOLS: readonly PoolText[] = [
  { text: 'pool-salt', slot: 'bind', ruledOut: 'salt' },
  { text: 'pool-iron', slot: 'bind', ruledOut: 'iron' },
  { text: 'pool-paper', slot: 'bind', ruledOut: 'paper' },
];
// three for each relic, so that a second paper about the same one says something new
export const PAPERS: readonly PaperText[] = [
  { text: 'mother-letter', slot: 'calm', ruledOut: 'comb' },
  { text: 'drama-notes', slot: 'calm', ruledOut: 'comb' },
  { text: 'library-card', slot: 'calm', ruledOut: 'comb' },
  { text: 'duty-log', slot: 'calm', ruledOut: 'watch' },
  { text: 'repair-slip', slot: 'calm', ruledOut: 'watch' },
  { text: 'class-essay', slot: 'calm', ruledOut: 'watch' },
  { text: 'craft-diary', slot: 'calm', ruledOut: 'charm' },
  { text: 'brother-memo', slot: 'calm', ruledOut: 'charm' },
  { text: 'nurse-log', slot: 'calm', ruledOut: 'charm' },
  { text: 'radio-log', slot: 'calm', ruledOut: 'badge' },
  { text: 'lost-list', slot: 'calm', ruledOut: 'badge' },
  { text: 'song-request', slot: 'calm', ruledOut: 'badge' },
];
