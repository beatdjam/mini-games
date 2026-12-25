// Save codes and the two modes: a code read in the other mode's screen must leave that mode's save as it was. Runs in
// node: src/core/save.ts needs only localStorage and location, which are put in place before it is loaded.
import { beforeEach, expect, test, vi } from 'vitest';
import { decodeStore, encodeStore } from '@engine/core/index.ts';
import type { GameMode } from '../../src/data/types.ts';

const TAG = 'SDX1';
const stored = new Map<string, string>();

// the game as it starts in `mode`, with what is stored now
async function open(mode: GameMode) {
  vi.resetModules();
  stored.set('sdx-mode', mode);
  return import('../../src/core/save.ts');
}
// the save as a code was before codes carried the mode
const oldCode = (part: Record<string, unknown>) => encodeStore(TAG, { v: 2, bits: 5, ...part });

beforeEach(() => {
  stored.clear();
  vi.stubGlobal('location', { hash: '', search: '' });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
});

test.each<[GameMode, GameMode]>([
  ['arcade', 'endless'],
  ['endless', 'arcade'],
])('a code written in %s is not read into %s', async (from, to) => {
  const writer = await open(from);
  writer.save.bits = 777;
  const code = writer.exportSave();

  const reader = await open(to);
  reader.save.bits = 12;
  reader.persist();
  const before = new Map(stored);
  expect(reader.importSave(code)).toBe(false);
  expect(reader.importProblem(code)).toBe('otherMode');
  expect(reader.save.bits).toBe(12);
  expect(stored, 'neither the save nor the settings are written').toEqual(before);
});

test.each<GameMode>(['arcade', 'endless'])('a code written in %s is read back there', async mode => {
  const writer = await open(mode);
  writer.save.bits = 777;
  const code = writer.exportSave();
  stored.clear();

  const reader = await open(mode);
  expect(reader.importProblem(code)).toBeNull();
  expect(reader.importSave(code)).toBe(true);
  expect(reader.save.bits).toBe(777);
  expect(reader.save, 'the mode belongs to the code, not to the save').not.toHaveProperty('mode');
});

test.each<GameMode>(['arcade', 'endless'])('an old code that does not tell its mode is read in %s', async mode => {
  const { importSave, defaultSave, save } = await open(mode);
  expect(importSave(oldCode({}))).toBe(true);
  // what either mode's save can hold: a clear, and the row a save from before the records gets
  const records = { ...defaultSave().records, cleared: true };
  records.endless[0] = { ...records.endless[0]!, partial: true, best: 9, titan: true };
  expect(importSave(oldCode({ ...save, records }))).toBe(true);
});

test.each<[string, GameMode, Record<string, unknown>]>([
  ['a clear time', 'arcade', { records: { bestTime: 900 } }],
  ['a clear time after a CONTINUE', 'arcade', { records: { bestTimeContinued: 900 } }],
  ['a CONTINUE on offer', 'arcade', { continueFrom: { time: 1 } }],
  ['a second loop', 'endless', { loop: 2 }],
  ['a challenge', 'endless', { challenge: { restriction: 'kit' } }],
  ['a recorded dive', 'endless', { records: { endless: [{ loop: 1, dives: 3 }] } }],
])('an old code with %s is known to be from %s', async (_, mode, part) => {
  const code = oldCode(part);
  expect((await open(mode)).importProblem(code)).toBeNull();
  expect((await open(mode === 'arcade' ? 'endless' : 'arcade')).importProblem(code)).toBe('otherMode');
});

test('an old code with the marks of both modes is read in either', async () => {
  const code = oldCode({ loop: 2, records: { bestTime: 900 } });
  expect((await open('arcade')).importProblem(code)).toBeNull();
  expect((await open('endless')).importProblem(code)).toBeNull();
});

test('a code that is cut off or edited is invalid', async () => {
  const { exportSave, importProblem, importSave } = await open('endless');
  const code = exportSave();
  expect(decodeStore(TAG, code)).not.toBeNull();
  for (const bad of ['', code.slice(0, -1), `${TAG}:abc.00000000`, encodeStore(TAG, { name: 'x' })]) {
    expect(importProblem(bad), bad).toBe('invalid');
    expect(importSave(bad), bad).toBe(false);
  }
});
