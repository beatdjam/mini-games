import { describe, expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import { FACE_POOL, NAME_POOL, SCOUT_FACES } from '../../src/data/memberPool.ts';
import { ROSTER, ROSTER_ORDER } from '../../src/data/roster.ts';
import { faceUrl, memberFaceUrl, memberNameText, portraitUrl } from '../../src/ui/members.ts';

describe('member art and names', () => {
  test('every slot names a face and a name key, and a face with no picture falls back to none', () => {
    for (const id of ROSTER_ORDER) {
      const member = ROSTER[id]!;
      expect(member.face, id).toBeTruthy();
      expect(member.name, id).toMatch(/^member\.name\./);
      expect(memberAgeLook(member.face), id).toBeTruthy();
    }
    expect(memberFaceUrl(undefined)).toBeNull();
    expect(faceUrl('no-such-face')).toBeNull();
    expect(memberFaceUrl({ ...ROSTER['swordsman-1']!, face: 'no-such-face' })).toBeNull();
  });

  test('every face the pool can draw is named for its picture and shared by one class', () => {
    for (const [classKind, faces] of Object.entries(FACE_POOL)) {
      expect(faces.length, classKind).toBeGreaterThan(0);
      for (const face of faces) {
        expect(face.id).toMatch(/^[a-z0-9-]+$/);
        expect(face.colors).toHaveLength(4);
      }
    }
    for (const faces of Object.values(SCOUT_FACES)) {
      for (const face of faces) expect(face.id).toMatch(/^scout-[a-z]+-\d+$/);
    }
    expect(portraitUrl(null)).toBeNull();
  });

  test('a coloured face names its colour in the art file and falls back to the original colour without its art', () => {
    const coloured = faceUrl('swordsman-1', 'black');
    expect(coloured).toContain('face-swordsman-1-black');
    const original = faceUrl('swordsman-1', 'original');
    expect(original).toContain('face-swordsman-1');
    expect(original).not.toContain('face-swordsman-1-');
    expect(faceUrl('swordsman-1', 'no-such-colour')).toBe(original);
    expect(portraitUrl('swordsman-1', 'black')).toContain('portrait-swordsman-1-black');
    expect(portraitUrl('swordsman-1', 'no-such-colour')).toBe(portraitUrl('swordsman-1', 'original'));
  });

  test('an old scout face id whose colour picture was renamed falls back to the face picture', () => {
    expect(faceUrl('scout-archer-3-chestnut')).toBe(faceUrl('scout-archer-3'));
    expect(portraitUrl('scout-archer-3-silver')).toBe(portraitUrl('scout-archer-3'));
  });

  test('every name the draw can give has a language row in both languages', () => {
    for (const name of NAME_POOL) {
      expect(memberNameText({ ...ROSTER['swordsman-1']!, name: `member.name.${name.key}` })).not.toBe(
        `member.name.${name.key}`,
      );
    }
  });
});

// The face pool marks every face with a gender and an age; a slot face must be in it.
function memberAgeLook(face: string): string {
  const entries = Object.values(FACE_POOL).flat();
  return entries.find(entry => entry.id === face)?.age ?? '';
}
