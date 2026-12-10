import { describe, expect, test } from 'vitest';
import { ROSTER_ORDER } from '../../src/data/roster.ts';
import { MEMBER_ART } from '../../src/ui/members.ts';

describe('member art', () => {
  test('every member in the roster has a portrait and a face', () => {
    for (const id of ROSTER_ORDER) {
      const art = MEMBER_ART[id];
      expect(art, id).toBeTruthy();
      expect(art!.portrait, id).toMatch(/\.png/);
      expect(art!.face, id).toMatch(/\.png/);
    }
    expect(Object.keys(MEMBER_ART).sort()).toEqual([...ROSTER_ORDER].sort());
  });
});
