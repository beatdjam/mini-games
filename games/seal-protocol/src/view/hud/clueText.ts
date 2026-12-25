// Finds the words for a clue, and the reason why a candidate is crossed off
import { t } from '@engine/core/index.ts';
import { PAPERS, POOLS, TRACES } from '../../data/clues.ts';
import { words } from '../../i18n/words.ts';
import type { Clue, Game, Prop, Slot } from '../../logic/types.ts';

export interface ClueWords {
  title: string;
  body: string;
  why: string;
}
// Which of the texts about this relic a paper carries: another one first in every dive, then the next ones
function paperText(g: Game, paper: Prop): string | undefined {
  const about = PAPERS.filter(c => c.ruledOut === paper.what);
  const nth = g.props.filter(q => q.kind === 'paper' && q.what === paper.what).indexOf(paper);
  return about.length ? about[(g.seed + Math.max(0, nth)) % about.length].text : undefined;
}
const traceText = (by: string, ruledOut: string | null): string | undefined =>
  (TRACES.find(c => c.by === by && c.ruledOut === ruledOut) ?? TRACES.find(c => c.by === by))?.text;
const wordsAt = (key: string | undefined): ClueWords | null => (key && words().clue[key]) || null;

// what a trace or a paper says, also when it crosses nothing off any more
export function propWords(g: Game, q: Prop, clue: Clue | null): ClueWords | null {
  if (q.kind === 'paper') return wordsAt(paperText(g, q));
  if (q.kind === 'trace') return wordsAt(traceText(q.what, clue?.ruledOut ?? null));
  return clue && clueWords(g, clue);
}
export function clueWords(g: Game, clue: Clue): ClueWords | null {
  if (clue.slot === 'kind') return wordsAt(traceText(clue.what, clue.ruledOut));
  if (clue.slot === 'bind') return wordsAt(POOLS.find(c => c.ruledOut === clue.ruledOut)?.text ?? 'pool-gone');
  if (clue.slot !== 'calm') return null;
  const paper = g.props.find(q => q.kind === 'paper' && q.done && q.what === clue.what);
  return paper ? wordsAt(paperText(g, paper)) : null;
}
const BY_OTHERS: Partial<Record<Slot, string>> = { bind: 'book.poolWhy', place: 'book.bellWhy' };
export function whyOut(g: Game, slot: Slot, candidate: string): string {
  const own = g.clues.find(c => c.slot === slot && c.ruledOut === candidate);
  if (own) return clueWords(g, own)?.why ?? t(BY_OTHERS[slot] ?? 'book.wrongWhy');
  // a clue that named the truth took all the others with it
  const key = BY_OTHERS[slot];
  return t(key && g.clues.some(c => c.slot === slot && c.ruledOut === null) ? key : 'book.wrongWhy');
}
// the name of a candidate, a round or a relic
export function nameOf(slot: Slot, id: string): string {
  const w = words();
  const list: Record<string, { name: string } | undefined> =
    slot === 'kind' ? w.kind : slot === 'bind' ? w.sealWord : slot === 'calm' ? w.relic : w.place;
  return list[id]?.name ?? id;
}
