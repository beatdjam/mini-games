// One step of a save's version: it takes the stored shape at version n and returns the shape at n+1. The runner stamps
// the new version, so a step only changes the fields.
export type SaveMigration<T> = (raw: T) => T;

// Carries a stored save from its version to `version`, one step per version. A save before `base` or after `version`,
// a missing step, or a save without a whole number version returns null so the reader starts from the beginning instead
// of reading a shape it does not know. The stored value is not changed.
export function migrateSave<T extends { v?: unknown }>(
  raw: unknown,
  version: number,
  base: number,
  migrations: Readonly<Record<number, SaveMigration<T>>>,
): (T & { v: number }) | null {
  if (!raw || typeof raw !== 'object') return null;
  const stored = raw as T;
  const from = stored.v;
  if (typeof from !== 'number' || !Number.isInteger(from)) return null;
  if (from < base || from > version) return null;
  let current = stored;
  for (let at = from; at < version; at++) {
    const step = migrations[at];
    if (!step) return null;
    const next = step(current);
    if (!next || typeof next !== 'object') return null;
    current = { ...next, v: at + 1 };
  }
  return { ...current, v: version };
}
