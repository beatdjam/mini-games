import { expect, test } from 'vitest';
import { LANG } from '@engine/core/index.ts';
import { ALLY_CALL_LINES } from '../../src/data/allies.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import '../../src/i18n/ja.ts';
import '../../src/i18n/en.ts';

// The script holds language keys, not words. logic/ cannot read the language files, so this test checks that every
// radio line and every objective the M1 script names has text in both languages.
test('every M1 radio line and objective has text in ja and en', () => {
  const keys = new Set<string>();
  for (const cue of M1.cues) {
    for (const action of cue.actions) {
      if (action.kind === 'radio') keys.add(action.line);
      else if (action.kind === 'objective') keys.add(`obj.${action.id}`);
    }
  }
  // the allies' calls about their health (SB-2303) are game events, not script lines
  for (const lines of Object.values(ALLY_CALL_LINES)) {
    keys.add(lines.hurt);
    keys.add(lines.down);
  }
  // the beach's threat calls (SB-2311) are game events too
  keys.add('m1.threat-mortar');
  keys.add('m1.threat-gun');
  expect(keys.size).toBeGreaterThan(0);
  for (const code of ['ja', 'en']) {
    const ui = LANG[code].ui;
    for (const key of keys) expect(ui[key], `${code} is missing "${key}"`).toBeTruthy();
  }
});

test('the fortress blast’s lines have text in ja and en', () => {
  const keys = ['cutscene.blast.fall', 'cutscene.blast.gun'];
  for (const code of ['ja', 'en']) {
    for (const key of keys) expect(LANG[code].ui[key], `${code} is missing "${key}"`).toBeTruthy();
  }
});
