// Reads one stored value of any shape: a broken or missing value takes the fallback each reader names.

export function readCount(value: unknown): number {
  const number = readNumber(value);
  return number === null ? 0 : Math.max(0, Math.floor(number));
}

export function clampCount(value: unknown, min: number, max: number): number {
  const number = readNumber(value);
  if (number === null) return min;
  return Math.max(min, Math.min(max, Math.round(number)));
}

export function readSeed(value: unknown): number {
  const number = readNumber(value);
  return number === null ? 0 : number >>> 0;
}

export function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function unique(value: string, at: number, list: readonly string[]): boolean {
  return list.indexOf(value) === at;
}
