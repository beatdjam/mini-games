// engine: Saved data in localStorage. loadStore merges what was saved over fresh defaults, so fields added in a later
// version appear in old saves. Plain objects merge key by key (deeply); arrays and other values are replaced.
type Obj = Record<string, any>;
// keys that would reach Object.prototype instead of the save's own data (a pasted save code is just JSON)
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export function mergeDefaults<T extends Obj>(d: T, s: Obj): T {
  for (const k of Object.keys(s)) {
    if (UNSAFE_KEYS.has(k)) continue;
    const a = d[k],
      b = s[k];
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b))
      mergeDefaults(a, b);
    else (d as Obj)[k] = b;
  }
  return d;
}
// returns { data, raw }: data = defaults with the save merged in, raw = the save as stored (null if none / unreadable),
// so the game can convert data from older versions by looking at raw. The two share nothing: a conversion that changes
// data still finds the stored values in raw
export function loadStore<T extends Obj>(key: string, defaults: () => T): { data: T; raw: Obj | null } {
  const d = defaults();
  try {
    const text = localStorage.getItem(key) ?? 'null',
      s = JSON.parse(text);
    if (s && typeof s === 'object' && !Array.isArray(s)) return { data: mergeDefaults(d, s), raw: JSON.parse(text) };
  } catch (e) {}
  return { data: d, raw: null };
}
// One step of a versioned save's conversion: `to` is the version whose shape the function makes, and `migrate` changes
// the save (the defaults with the stored values merged in) to that shape, in place. `raw` is the save as stored.
// It returns undefined, not void: a function that builds a new save and returns it would pass as void, and its result
// would be dropped without a word.
export type StoreMigration<T> = [to: number, migrate: (data: T, raw: Obj) => undefined];
// Converts a versioned save to `version`. A stored save without `v` counts as version 0, and every step above the
// stored version runs in order. `data` is the defaults with the save merged in; `raw` is the save as stored (null when
// there is none). Throws when the steps are not in rising order or one goes past `version` (it would run on every load);
// on the dev server and in tests also when a step returns something (a value typed any gets past StoreMigration).
export function migrateStore<T extends { v: number }>(
  data: T,
  raw: Obj | null,
  version: number,
  migrations: readonly StoreMigration<T>[],
): T {
  migrations.forEach(([to], n) => {
    if (n > 0 && to <= migrations[n - 1]![0]) throw new Error(`migrateStore: the step to ${to} is out of order`);
    if (to > version) throw new Error(`migrateStore: the step to ${to} is past the version ${version}`);
  });
  const v = typeof raw?.v === 'number' ? raw.v : 0;
  if (raw)
    for (const [to, migrate] of migrations) {
      if (to <= v) continue;
      const returned: unknown = migrate(data, raw);
      if (import.meta.env.DEV && returned !== undefined)
        throw new Error(`migrateStore: the step to ${to} returned a value; it has to change data in place`);
    }
  data.v = version;
  return data;
}
// never throws; false when the save was not stored (storage full or blocked)
export function saveStore(key: string, obj: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(obj));
    return true;
  } catch (e) {
    return false;
  }
}
export function clearStore(key: string) {
  try {
    localStorage.removeItem(key);
  } catch (e) {}
}
// small per-browser conveniences (a remembered tab and the like); never throws
export function prefGet(key: string, fallback: string): string {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}
export function prefSet(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch (e) {}
}

// Save codes: a save as one line of text, to move it to another device. Not encryption: it only keeps the JSON
// from being read or edited by hand at a glance (XOR with a key from the tag, then base64), and a checksum of the
// JSON catches hand edits and copy-paste damage. Format: <tag>:<base64url>.<checksum, 8 hex digits>
const utf8 = new TextEncoder(),
  fromUtf8 = new TextDecoder();
function checksum(bytes: Uint8Array): string {
  let h = 0x811c9dc5; // FNV-1a 32-bit
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
function scramble(bytes: Uint8Array, tag: string): Uint8Array {
  const k = utf8.encode(tag + '/save-code');
  return bytes.map((b, i) => b ^ k[i % k.length]! ^ ((i * 131) & 255)); // the same call undoes it
}
export function encodeStore(tag: string, obj: unknown): string {
  const raw = utf8.encode(JSON.stringify(obj));
  let bin = '';
  scramble(raw, tag).forEach(b => {
    bin += String.fromCharCode(b);
  });
  return `${tag}:${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.${checksum(raw)}`;
}
// the object, or null when the code is not a valid code for this tag (wrong game, edited, cut off)
export function decodeStore(tag: string, code: string): unknown {
  const m = code.replace(/\s+/g, '').match(/^([^:]+):([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/);
  if (!m || m[1] !== tag) return null;
  try {
    let b64 = m[2]!.replace(/-/g, '+').replace(/_/g, '/');
    b64 += '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = scramble(
      Uint8Array.from(atob(b64), c => c.charCodeAt(0)),
      tag,
    );
    if (checksum(raw) !== m[3]) return null;
    return JSON.parse(fromUtf8.decode(raw));
  } catch (e) {
    return null;
  }
}

// Flags as short text, for a save: one bit per entry (0 or not), 8 to a character code, base64. For things like the
// explored tiles of a map, which are many and only on or off
export function packBits(bits: ArrayLike<number>): string {
  let text = '';
  for (let k = 0; k < bits.length; k += 8) {
    let byte = 0;
    for (let n = 0; n < 8; n++) if (bits[k + n]) byte |= 1 << n;
    text += String.fromCharCode(byte);
  }
  return btoa(text);
}
// puts packed flags back into `into` (1 or 0 per entry, as many as it holds). Returns false and leaves `into` as it
// was when the text is not base64 (a broken save); a text too short leaves the entries past its end at 0
export function unpackBits(packed: string, into: Uint8Array): boolean {
  let text = '';
  try {
    text = atob(packed);
  } catch (err) {
    return false;
  }
  for (let k = 0; k < into.length; k++) into[k] = (text.charCodeAt(k >> 3) >> (k & 7)) & 1 ? 1 : 0;
  return true;
}
