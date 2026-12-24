// Small maths shared by the rules and the view. Everything here is a pure function.
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
// moves a toward b at a rate that does not depend on the frame rate
export const damp = (a: number, b: number, rate: number, dt: number): number => lerp(a, b, 1 - Math.exp(-rate * dt));
export function smooth(from: number, to: number, x: number): number {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
// the shorter way round from a to b (radians)
export function angDiff(a: number, b: number): number {
  const d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  return d < -Math.PI ? d + Math.PI * 2 : d;
}
// Forward is -z: yaw 0 looks up the beach, and it grows turning left.
export const forward = (yaw: number): [number, number] => [-Math.sin(yaw), -Math.cos(yaw)];
export const yawTo = (ax: number, az: number, bx: number, bz: number): number => Math.atan2(-(bx - ax), -(bz - az));

// value noise on a grid of hashed corners
function corner(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(corner(xi, yi), corner(xi + 1, yi), u), lerp(corner(xi, yi + 1), corner(xi + 1, yi + 1), u), v);
}
// three octaves of it, 0..1
export const fbm = (x: number, y: number): number =>
  noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15;
