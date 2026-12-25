// The names on the shield: every one of them can be written, always in the same hand, and they all find room.
import { LANG } from '@engine/core/index.ts';
import { expect, test } from 'vitest';
import { RECRUIT_NAMES, SQUAD_NAMES, WOUNDED_NAMES } from '../../src/data/names.ts';
import '../../src/i18n/en.ts';
import '../../src/i18n/ja.ts';
import { handOf, writeName } from '../../src/view/chalk/hand.ts';
import { AREAS, type ChalkName, placeNames } from '../../src/view/chalk/places.ts';

const IDS = [...SQUAD_NAMES, ...RECRUIT_NAMES, ...WOUNDED_NAMES];
const NAMES = ['ja', 'en'].map(lang => ({
  lang,
  names: IDS.map(id => String(LANG[lang].ui[`name.${id}`])),
}));
const MANY: [number, number][] = [1, 6, 12].flatMap(men =>
  [0, 1, 5, 14, 15, 28, 30, 40].map((fallen): [number, number] => [men, Math.min(fallen, IDS.length - men)]),
);
const sideways = (a: ChalkName, b: ChalkName): number => Math.abs(a.x - b.x) - (a.ink.w + b.ink.w) / 2;
const upright = (a: ChalkName, b: ChalkName): number => Math.abs(a.y - b.y) - (a.ink.h + b.ink.h) / 2;

for (const { lang, names } of NAMES) {
  test(`${lang}: everyone's ink stays on the free paint and off the others'`, () => {
    for (const [men, fallen] of MANY) {
      const placed = placeNames(names.slice(0, men), names.slice(men, men + fallen));
      const when = `${men} men, ${fallen} fallen`;
      expect(placed.length, when).toBe(men + fallen);
      placed.forEach((p, i) => {
        const { x0, x1, y0, y1 } = p.area;
        const slack = 0.005;
        expect(p.x - p.ink.w / 2, `${when}: ${p.text} left`).toBeGreaterThan(x0 - slack);
        expect(p.x + p.ink.w / 2, `${when}: ${p.text} right`).toBeLessThan(x1 + slack);
        expect(p.y - p.ink.h / 2, `${when}: ${p.text} foot`).toBeGreaterThan(y0 - slack);
        expect(p.y + p.ink.h / 2, `${when}: ${p.text} top`).toBeLessThan(y1 + slack);
        expect(AREAS.some(a => a.panel === p.area.panel && a.x0 <= x0 && a.x1 >= x1 && a.y0 <= y0)).toBe(true);
        for (const q of placed.slice(i + 1))
          expect(Math.max(sideways(p, q), upright(p, q)), `${when}: ${p.text} on ${q.text}`).toBeGreaterThan(0);
      });
    }
  });
  test(`${lang}: a man writes the same way every time, and not like the next`, () => {
    for (const name of names) expect(writeName(name, handOf(name))).toEqual(writeName(name, handOf(name)));
    const hands = names.map(name => JSON.stringify(handOf(name)));
    expect(new Set(hands).size).toBe(names.length);
  });
  test(`${lang}: the sergeant's names come last, in one hand and one size`, () => {
    const placed = placeNames(names.slice(0, 6), names.slice(6, 26));
    const list = placed.slice(6);
    expect(list.map(p => p.text)).toEqual(names.slice(6, 26));
    expect(new Set(list.map(p => p.hand.size)).size).toBe(1);
    expect(new Set(list.map(p => p.hand.slant)).size).toBe(1);
    expect(Math.min(...list.map(p => p.from))).toBeGreaterThanOrEqual(Math.max(...placed.slice(0, 6).map(p => p.to)));
    expect(placed[25].to).toBeCloseTo(1);
  });
}
