import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { shortfallReason, shortageReason } from '../../src/ui/reasons.ts';

test('a money shortage names how much is missing', () => {
  expect(shortfallReason('money', 60, 100)).toBe(t('reason.moneyShort', { n: 40 }));
  expect(shortfallReason('money', 100, 100)).toBeNull();
  expect(shortfallReason('money', 120, 100)).toBeNull();
});

test('a material shortage names how much is missing', () => {
  expect(shortfallReason('materials', 4, 10)).toBe(t('reason.materialsShort', { n: 6 }));
  expect(shortfallReason('materials', 10, 10)).toBeNull();
});

test('a full roster names the places in use out of the cap', () => {
  expect(shortageReason({ roster: { count: 4, cap: 4 } })).toBe(t('reason.rosterFull', { have: 4, cap: 4 }));
  expect(shortageReason({ roster: { count: 3, cap: 4 } })).toBeNull();
});

test('several shortages join into one line and no shortage gives no reason', () => {
  expect(shortageReason({ money: { have: 10, need: 50 }, materials: { have: 2, need: 8 } })).toBe(
    [t('reason.moneyShort', { n: 40 }), t('reason.materialsShort', { n: 6 })].join(t('list.sep')),
  );
  expect(
    shortageReason({
      money: { have: 0, need: 100 },
      materials: { have: 0, need: 5 },
      roster: { count: 8, cap: 8 },
    }),
  ).toBe(
    [
      t('reason.moneyShort', { n: 100 }),
      t('reason.materialsShort', { n: 5 }),
      t('reason.rosterFull', { have: 8, cap: 8 }),
    ].join(t('list.sep')),
  );
  expect(shortageReason({ money: { have: 100, need: 100 }, materials: { have: 5, need: 5 } })).toBeNull();
});
