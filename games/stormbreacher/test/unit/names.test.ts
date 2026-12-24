// A name belongs to one man: whoever joins later is neither one of those standing there nor one of those who fell.
import { expect, test } from 'vitest';
import { lose } from '../../src/logic/combat.ts';
import { newSortie, retrySortie } from '../../src/logic/sortie.ts';
import type { Game, Mission } from '../../src/logic/types.ts';

function check(g: Game, before: readonly string[], when: string): void {
  const names = [...g.men, ...g.wounded].filter(p => !p.dead).map(p => p.name);
  expect(new Set(names).size, `${when}: ${names.join(' ')}`).toBe(names.length);
  expect(
    names.filter(n => g.fallen.includes(n) || before.includes(n)),
    `${when}: has fallen`,
  ).toEqual([]);
}
test.each(['church', 'bridge', 'capital'] as Mission[])(
  '%s: a recruit who fell before does not come again',
  mission => {
    const gone = ['r0', 'r1', 's5'];
    check(
      newSortie(mission, () => {}, ['s0', 's1'], gone),
      gone,
      'at the start',
    );
  },
);
test.each(['beach', 'church', 'town'] as Mission[])('%s: nor after a defeat', mission => {
  const g = newSortie(mission, () => {});
  // half of them fall and it is tried again, three times
  for (let n = 1; n <= 3; n++) {
    for (const p of [...g.men, ...g.wounded].slice(0, 5)) {
      p.dead = true;
      g.fallen.push(p.name);
    }
    if (g.march) Object.assign(g.march.checkpoint, { men: g.men.filter(m => !m.dead), fallen: [...g.fallen] });
    if (mission === 'church')
      Object.assign(g.night.checkpoint, {
        men: g.men.filter(m => !m.dead),
        wounded: g.wounded.filter(w => !w.dead),
        fallen: [...g.fallen],
      });
    lose(g, 'mech');
    retrySortie(g);
    check(g, [], `try ${n + 1}`);
  }
});
