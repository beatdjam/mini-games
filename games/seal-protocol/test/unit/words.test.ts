// Every clue the rules can give has words in both languages, and no paper speaks against the truth
import { describe, expect, it } from 'vitest';
import { LANG } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import '../../src/i18n/en.ts';
import { PAPERS, POOLS, TRACES } from '../../src/data/clues.ts';
import { CALMS, KINDS, SEALS } from '../../src/data/ids.ts';
import { LOOT } from '../../src/data/tune.ts';
import type { Words } from '../../src/i18n/words.ts';
import { HINT_OF } from '../../src/view/hud/directions.ts';
import { propWords, whyOut } from '../../src/view/hud/clueText.ts';
import { newDive } from '../../src/logic/dive.ts';
import { finishProp } from '../../src/logic/use.ts';
import { SMALL } from '../bots/smallSchool.ts';

const LANGS = ['ja', 'en'];
const wordsOf = (code: string): Words => LANG[code].data as Words;

describe.each(LANGS)('the words of %s', code => {
  it('cover every clue and every thing that is carried home', () => {
    const w = wordsOf(code);
    for (const c of [...TRACES, ...POOLS, ...PAPERS]) expect(w.clue[c.text]?.why, c.text).toBeTruthy();
    for (const id of LOOT) expect(w.loot[id]?.body, id).toBeTruthy();
  });
});
describe('the hints for someone who is lost', () => {
  it('exist for every sort of room, and never name the room', () => {
    for (const code of LANGS) {
      const w = wordsOf(code);
      for (const key of [...Object.values(HINT_OF), 'floor0', 'floor1']) {
        const text = (w.talk[`hint-${key}`] ?? []).map(([, line]) => line).join(' ');
        expect(text, `${code} ${key}`).toBeTruthy();
        for (const id of ['office', 'infirmary', 'science', 'music', 'library', 'art'] as const)
          expect(text).not.toContain(w.room[id].name);
      }
    }
  });
});
describe('the list of clues', () => {
  it('has a trace of every kind against each of the two others, and papers about every relic', () => {
    for (const by of KINDS)
      expect(new Set(TRACES.filter(c => c.by === by).map(c => c.ruledOut))).toEqual(
        new Set(KINDS.filter(k => k !== by)),
      );
    for (const id of CALMS) expect(PAPERS.filter(c => c.ruledOut === id)).toHaveLength(3);
    for (const id of SEALS) expect(POOLS.some(c => c.ruledOut === id)).toBe(true);
  });
});
describe('what the notebook says', () => {
  it.each([1, 2, 3, 4, 5, 6])('tells why a candidate is out, with the paper that was read (seed %i)', seed => {
    const g = newDive(seed, SMALL, () => {});
    const texts = new Set<string>();
    for (const q of g.props) {
      if (q.kind !== 'trace' && q.kind !== 'paper') continue;
      const before = g.clues.length;
      finishProp(g, q);
      const w = propWords(g, q, g.clues[before] ?? null);
      expect(w?.body).toBeTruthy();
      if (q.kind === 'paper' && w) texts.add(w.title);
    }
    // no paper is found twice
    expect(texts.size).toBe(g.props.filter(q => q.kind === 'paper').length);
    const reasons = Object.values(wordsOf('ja').clue).map(c => c?.why);
    for (const id of KINDS) if (id !== g.truth.kind) expect(reasons).toContain(whyOut(g, 'kind', id));
    for (const id of CALMS) if (id !== g.truth.calm) expect(reasons).toContain(whyOut(g, 'calm', id));
  });
});
