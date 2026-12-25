// The names of rooms, and which one a door leads to
import { t } from '@engine/core/index.ts';
import type { Door, Level, Room, School } from '../../data/school/types.ts';
import { words } from '../../i18n/words.ts';
import { roomOf } from '../../logic/space.ts';
import type { Vec } from '../../logic/types.ts';

const NAMELESS = ['stairs', 'yard']; // walked through without a word
const DOOR_NEAR = 2.4; // m
const BEYOND = 0.7; // m: this far behind a door is the room it leads to
const UPPER = 1.8; // m above the ground: the feet are on the upper floor
export const levelOf = (y: number): Level => (y > UPPER ? 1 : 0);

export function roomName(r: Room): string {
  const w = words();
  if (r.id === 'walk') return t('room.walk');
  // (class2c: the third class of the second year, as its plate says)
  const plate = /^class(\d)([a-z])$/.exec(r.id);
  if (plate) return t('room.class', { year: plate[1], nth: plate[2].charCodeAt(0) - 96 });
  return w.room[r.kind].name;
}
// with its floor, where the name alone would not do
export function roomNameFrom(r: Room, y: number): string {
  const tell = r.level !== levelOf(y) || (r.kind === 'corridor' && r.id !== 'walk');
  return tell ? t(`room.on${r.level}`, { room: roomName(r) }) : roomName(r);
}
export const roomById = (school: School, id: string): Room | null => school.rooms.find(r => r.id === id) ?? null;

function behind(school: School, d: Door, p: Vec): Room | null {
  const [side, x, z] = d.along === 'x' ? [Math.sign(d.z - p.z), 0, 1] : [Math.sign(d.x - p.x), 1, 0];
  return roomOf(school, d.x + x * side * BEYOND, d.z + z * side * BEYOND, p.y);
}
// the room the player is in, or stands in front of
export function roomAhead(school: School, p: Vec & { yaw: number }): Room | null {
  let best: Door | null = null;
  let bestD = DOOR_NEAR;
  for (const d of school.doors) {
    if (d.level !== levelOf(p.y)) continue;
    const [dx, dz] = [d.x - p.x, d.z - p.z];
    const far = Math.hypot(dx, dz);
    // only what lies ahead
    if (far >= bestD || -Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz < 0) continue;
    best = d;
    bestD = far;
  }
  const room = (best && behind(school, best, p)) ?? roomOf(school, p.x, p.z, p.y);
  return room && !NAMELESS.includes(room.kind) ? room : null;
}
