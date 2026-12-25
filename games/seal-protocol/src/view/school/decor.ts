// What people left behind: blackboards, calligraphy, timetables, curtains, notices, leaves blown in through a broken
// window; and the parts of the building that nobody walks into.
import * as THREE from 'three';
import type { Room, School, Wall } from '../../data/school/types.ts';
import { dice, type Build, type Vec3 } from '../geo.ts';
import { PAINT } from './paints.ts';
import { HALF_WALL, floorOf } from './plan.ts';
import type { Sheets } from './prints.ts';

const [NORTH, WEST, SOUTH, EAST] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const FLAT = Math.PI / 2; // on the floor
const FACE = HALF_WALL + 0.006; // m from the middle of a wall to a paper on it
const WOOD = { rough: 0.55, grain: 1 };
const STEEL = { rough: 0.42, metal: 0.7 };
type Roll = (from?: number, to?: number) => number;

interface Hand {
  b: Build;
  s: Sheets;
  roll: Roll;
  y: number; // the floor
  room: Room;
}

export function decorate(
  school: School,
  indexOf: (id: string) => number,
  build: (room: number) => Build,
  sheets: (room: number) => Sheets,
): void {
  const hand = (id: string, seed: number): Hand => {
    const i = indexOf(id);
    const [b, s, room] = [build(i), sheets(i), school.rooms[i]];
    b.room = i;
    s.room = i;
    return { b, s, roll: dice(seed), y: floorOf(room.level), room };
  };
  trims(school, build);
  ['class1a', 'class1b', 'class2a', 'class2b', 'class2c'].forEach((id, i) =>
    classroom(hand(id, 40 + i), ['board-lesson', 'board-plain', 'board-lesson', 'board-lesson', 'board-farewell'][i]),
  );
  science(hand('science', 51));
  music(hand('music', 52));
  office(hand('office', 53));
  infirmary(hand('infirmary', 54));
  library(hand('library', 55));
  art(hand('art', 56));
  broadcast(hand('broadcast', 57));
  entrance(hand('entrance', 58));
  hall(school, hand('hall1', 59));
  hall(school, hand('hall2', 60));
  leak(hand('hall2', 61));
  stairs(hand('stairW1', 62), hand('stairW2', 62), 1);
  stairs(hand('stairE1', 63), hand('stairE2', 63), -1);
  walk(hand('walk', 64));
  gym(hand('gym', 65));
}

// ---- in every room: the rail over the boards, the strip at the foot of the wall, the sills
function trims(school: School, build: (room: number) => Build): void {
  school.rooms.forEach((r, i) => {
    if (r.kind === 'yard' || r.id === 'walk' || r.kind === 'stairs') return;
    const b = build(i);
    b.room = i;
    const y = floorOf(r.level);
    const rail = r.kind === 'corridor' || r.kind === 'class' || r.kind === 'library' || r.kind === 'art' ? 1 : 0;
    const along = (w: Wall, alongX: boolean, face: number, a: number, e: number): void => {
      const put = (high: number, deep: number, at: number): void => {
        if (alongX) b.box(e - a, high, deep, (a + e) / 2, y + at, face);
        else b.box(deep, high, e - a, face, y + at, (a + e) / 2);
      };
      if (w.window) return;
      if (w.low === 0) {
        b.paint(r.kind === 'toilet' ? PAINT.stone : PAINT.timberDark, WOOD, 1.1);
        put(0.1, 0.03, 0.05);
        if (rail && w.high > 0.95) put(0.045, 0.045, Math.min(rail, w.high - 0.02));
      }
    };
    for (const w of school.walls) {
      if (w.level !== r.level) continue;
      const alongX = w.z0 === w.z1;
      const [a, e] = alongX
        ? [Math.max(w.x0, r.x0), Math.min(w.x1, r.x1)]
        : [Math.max(w.z0, r.z0), Math.min(w.z1, r.z1)];
      if (e - a < 0.05) continue;
      const at = alongX ? w.z0 : w.x0;
      const [low, high] = alongX ? [r.z0, r.z1] : [r.x0, r.x1];
      if (Math.abs(at - low) < 0.01) along(w, alongX, at + HALF_WALL + 0.012, a, e);
      if (Math.abs(at - high) < 0.01) along(w, alongX, at - HALF_WALL - 0.012, a, e);
    }
  });
}

const frame = (b: Build, x: number, y: number, z: number, yaw: number, w: number, h: number, t = 0.05): void => {
  b.push(x, y, z, yaw);
  for (const s of [-1, 1])
    b.box(w + t * 2, t, 0.03, 0, (s * (h + t)) / 2, 0, { c: 0.005 }).box(t, h, 0.03, (s * (w + t)) / 2, 0, 0, {
      c: 0.005,
    });
  b.pop();
};
// the blackboard on the west wall, with its tray, the clock and the loudspeaker over it
function blackboard({ b, s, roll, y, room }: Hand, print: string, wide = 3.6): void {
  const x = room.x0 + FACE + 0.02;
  const z = (room.z0 + room.z1) / 2;
  const high = 1.2;
  b.paint(PAINT.timber, WOOD);
  frame(b, x, y + 1.62, z, EAST, wide, high);
  b.box(0.1, 0.03, wide, x + 0.05, y + 0.99, z);
  b.paint(PAINT.slate, { rough: 0.8 }).box(0.02, high, wide, x - 0.012, y + 1.62, z);
  s.hang(print, x + 0.004, y + 1.62, z, EAST, wide, { h: high });
  b.paint(PAINT.chalk, { rough: 1 });
  for (let i = 0; i < 5; i++)
    b.cyl(0.006, 0.006, roll(0.03, 0.08), x + 0.05, y + 1.012, z + roll(-1.5, 1.5), { rx: FLAT, seg: 5 });
  b.paint(PAINT.sheetBlue, { rough: 0.95 }, 0.5).box(0.06, 0.05, 0.14, x + 0.05, y + 1.03, z + 0.7, { c: 0.01 });
  b.paint(PAINT.timberDark, WOOD).box(0.16, 0.24, 0.34, x + 0.06, y + 2.62, z + 0.5, { c: 0.01 });
  b.paint(PAINT.black, { rough: 0.95 }).box(0.01, 0.18, 0.28, x + 0.145, y + 2.62, z + 0.5);
  clock(b, s, x, y + 2.62, z, EAST);
}
function clock(b: Build, s: Sheets, x: number, y: number, z: number, yaw: number, r = 0.16): void {
  b.push(x, y, z, yaw)
    .paint(PAINT.black, { rough: 0.4 })
    .cyl(r + 0.018, r + 0.018, 0.05, 0, 0, 0, { rx: FLAT, seg: 28 })
    .pop();
  s.hang('clock', x - Math.sin(yaw) * 0.028, y, z - Math.cos(yaw) * 0.028, yaw, r * 2);
}
// curtains on the south windows, tied back or half drawn
function curtains({ b, roll, y, room }: Hand, drawn = 0): void {
  const z = room.z1 - HALF_WALL - 0.09;
  b.paint(PAINT.steel, STEEL).pipe([room.x0 + 0.2, y + 2.55, z], [room.x1 - 0.2, y + 2.55, z], 0.012);
  for (let x = room.x0; x < room.x1; x += 4)
    for (const s of [-1, 1]) {
      if (room.id === 'infirmary' && x === 24 && s > 0) continue; // the way out to the yard
      const wide = roll() < drawn ? roll(0.9, 1.6) : roll(0.28, 0.44);
      const edge = x + 2 + s * 1.86;
      const tied = wide < 0.5;
      const [phase, k] = [roll(0, 6), roll(0.75, 0.95)];
      b.paint(PAINT.curtain, { rough: 1 }, k);
      b.sheet(tied ? 18 : 40, 12, (u, v) => {
        const waist = tied ? 1 - 0.5 * Math.exp(-(((v - 0.36) / 0.16) ** 2)) : 1;
        const px = edge - s * u * wide * waist;
        return [
          px,
          y + 0.72 + v * 1.83,
          z + 0.045 * Math.sin(u * (tied ? 22 : wide * 30) + phase) * (0.6 + 0.5 * (1 - v)),
        ] as Vec3;
      });
    }
}
const scatter = ({ s, roll, y, room }: Hand, count: number, inset = 0.8): void => {
  for (let i = 0; i < count; i++)
    s.hang(
      `note${Math.floor(roll(0, 4))}`,
      roll(room.x0 + inset, room.x1 - inset),
      y + 0.004 + i * 0.0004,
      roll(room.z0 + inset, room.z1 - inset),
      roll(0, 6),
      0.21,
      { pitch: FLAT, tone: roll(0.55, 0.9) },
    );
};
function classroom(h: Hand, print: string): void {
  const { b, s, roll, y, room } = h;
  blackboard(h, print);
  curtains(h, room.id === 'class1b' ? 0.7 : room.id === 'class2c' ? 0.5 : 0.2);
  const west = room.x0 + FACE;
  s.hang('timetable', west, y + 1.75, room.z0 + 1.35, EAST, 0.62, { lift: 0.02 });
  s.hang('poster0', west, y + 1.72, room.z1 - 1.3, EAST, 0.42, { lift: 0.03 });
  // calligraphy over the lockers, two rows; a few have fallen
  const east = room.x1 - FACE;
  b.paint(PAINT.timber, WOOD, 0.95).box(0.012, 1.02, 5.3, east + 0.002, y + 1.85, room.z0 + 4.1);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 14; i++) {
      const luck = roll();
      if (luck < 0.14) continue;
      const loose = luck > 0.9;
      s.hang(
        `brush${Math.floor(roll(0, 4))}`,
        east - 0.008,
        y + 2.1 - j * 0.47 - (loose ? 0.05 : 0),
        room.z0 + 1.7 + i * 0.37,
        WEST,
        0.29,
        {
          lift: loose ? 0.14 : roll(0.005, 0.04),
          roll: loose ? roll(-0.5, 0.5) : roll(-0.02, 0.02),
          tone: roll(0.8, 1),
        },
      );
    }
  for (let i = 0; i < 3; i++)
    s.hang(`brush${i}`, room.x1 - roll(0.8, 1.5), y + 0.005, room.z0 + roll(2, 6), roll(0, 6), 0.24, {
      pitch: FLAT,
      tone: 0.8,
    });
  s.hang('poster3', room.x0 + 7.86, y + 1.6, room.z0 + FACE, SOUTH, 0.2);
  scatter(h, 5);
}
function science(h: Hand): void {
  const { b, s, y, room } = h;
  blackboard(h, 'board-lesson', 4);
  curtains(h, 0.3);
  const east = room.x1 - FACE;
  s.hang('elements', east, y + 1.75, 8, WEST, 1.9, { lift: 0.03 });
  b.paint(PAINT.timberDark, WOOD).box(0.03, 0.03, 2, east - 0.012, y + 2.28, 8);
  s.hang('poster4', east, y + 1.7, 10.4, WEST, 0.46, { lift: 0.02 });
  // skeletons of small animals would be too much: a row of leaves pressed in frames
  for (let i = 0; i < 3; i++) {
    b.paint(PAINT.timberDark, WOOD);
    frame(b, east - 0.01, y + 1.75, 5.2 + i * 0.5, WEST, 0.3, 0.4, 0.025);
    b.paint(PAINT.paper, { rough: 0.95 }, 0.8).box(0.006, 0.4, 0.3, east, y + 1.75, 5.2 + i * 0.5);
    b.paint(PAINT.moss, { rough: 1 }, 0.5).box(0.004, 0.24, 0.1, east - 0.005, y + 1.75, 5.2 + i * 0.5, { rx: 0.4 });
  }
  scatter(h, 7);
}
function music(h: Hand): void {
  const { b, s, y, room } = h;
  blackboard(h, 'board-music', 4);
  curtains(h, 0.35);
  for (let i = 0; i < 4; i++) {
    const z = 6.1 + i * 1.15;
    b.paint(PAINT.timberDark, { rough: 0.35, grain: 1 });
    frame(b, room.x1 - FACE - 0.012, y + 2.3, z, WEST, 0.42, 0.56, 0.045);
    s.hang(`portrait${i}`, room.x1 - FACE - 0.012, y + 2.3, z, WEST, 0.42, { h: 0.56, roll: i === 2 ? 0.09 : 0 });
  }
  scatter(h, 9);
}
function office(h: Hand): void {
  const { b, s, y, room } = h;
  const west = room.x0 + FACE + 0.02;
  b.paint(PAINT.timber, WOOD);
  frame(b, west, y + 1.7, 7.4, EAST, 3, 1.1);
  s.hang('board-plain', west, y + 1.7, 7.4, EAST, 3, { h: 1.1, part: [0.3, 1] });
  clock(b, s, west, y + 2.6, 7.4, EAST);
  curtains(h, 0.1);
  // the board of keys, half of the hooks empty
  const x = 13.8;
  b.paint(PAINT.timberDark, WOOD).box(0.9, 0.6, 0.03, x + 5.9, y + 1.6, room.z0 + 0.12);
  b.paint(PAINT.brass, STEEL);
  for (let i = 0; i < 18; i++) {
    const [px, py] = [x + 5.53 + (i % 6) * 0.15, y + 1.8 - Math.floor(i / 6) * 0.18];
    b.box(0.012, 0.012, 0.03, px, py, room.z0 + 0.15);
    if ((i * 7) % 5 < 3)
      b.box(0.02, 0.06, 0.006, px, py - 0.035, room.z0 + 0.158).box(0.03, 0.03, 0.004, px, py - 0.08, room.z0 + 0.158);
  }
  s.hang('work', 14.05, y + 1.62, room.z0 + FACE, SOUTH, 0.24);
  s.hang('patrol', 17.45, y + 1.62, room.z0 + FACE, SOUTH, 0.18, { lift: 0.02 });
  scatter(h, 16);
}
function infirmary(h: Hand): void {
  const { b, s, y, room } = h;
  curtains(h, 0.6);
  s.hang('poster1', room.x1 - FACE, y + 1.65, 9.4, WEST, 0.5, { lift: 0.02 });
  s.hang('poster0', room.x1 - FACE, y + 1.65, 10.2, WEST, 0.5, { lift: 0.05 });
  // the scales with their long pole
  b.paint(PAINT.cloth, { rough: 0.4 }, 0.8)
    .box(0.36, 0.08, 0.46, 27.6, y + 0.04, 5.3, { c: 0.015 })
    .pipe([27.75, y, 5.3], [27.75, y + 1.9, 5.3], 0.018);
  b.box(0.3, 0.02, 0.05, 27.62, y + 1.72, 5.3);
  clock(b, s, 24.2, y + 2.55, room.z0 + FACE + 0.02, SOUTH);
  scatter(h, 3);
}
function library(h: Hand): void {
  const { b, s, roll, y, room } = h;
  curtains(h, 0.4);
  s.hang('poster2', room.x0 + FACE, y + 1.7, 5.2, EAST, 0.46, { lift: 0.03 });
  s.hang('poster2', room.x0 + FACE, y + 1.72, 10.6, EAST, 0.46, { lift: 0.06, roll: 0.05 });
  clock(b, s, room.x0 + FACE + 0.02, y + 2.5, 8, EAST);
  // books that fell, and nobody put back
  for (let i = 0; i < 26; i++) {
    const near = [14.4, 16.8][i % 2] + (roll() > 0.5 ? 1 : -1) * roll(0.4, 0.9);
    b.paint([PAINT.bookRed, PAINT.bookBlue, PAINT.bookGreen, PAINT.bookBrown][i % 4], { rough: 0.8 }, roll(0.6, 1.1));
    const [px, pz, turn] = [near, roll(6.8, 10.6), roll(0, 6)];
    b.box(0.15, 0.03, 0.21, px, y + 0.016, pz, { ry: turn });
    b.paint(PAINT.paper, { rough: 0.95 }, 0.7).box(0.14, 0.02, 0.2, px + 0.006, y + 0.018, pz, { ry: turn });
  }
}
function art(h: Hand): void {
  const { s, roll, y, room } = h;
  curtains(h, 0.2);
  for (let i = 0; i < 7; i++)
    s.hang(`poster${i % 5}`, room.x0 + FACE, y + 1.7 + roll(-0.12, 0.12), 4.9 + i * 1, EAST, 0.46, {
      lift: roll(0.01, 0.06),
      tone: 0.95,
    });
  s.hang('brush0', room.x1 - FACE, y + 1.7, 5.4, WEST, 0.4);
  scatter(h, 6);
}
function broadcast({ b, s, y, room }: Hand): void {
  clock(b, s, 19.6, y + 2.62, room.z0 + FACE + 0.02, SOUTH);
  s.hang('patrol', room.x1 - FACE, y + 1.6, -4.4, WEST, 0.24, { lift: 0.02 });
  s.hang('timetable', room.x1 - FACE, y + 1.6, -3.6, WEST, 0.5, { lift: 0.02 });
  // a swivel chair, turned to the door
  b.push(19.3, y, -4.75, SOUTH - 0.5);
  b.paint(PAINT.steelDark, STEEL).cyl(0.025, 0.03, 0.42, 0, 0.22, 0);
  for (let i = 0; i < 5; i++)
    b.pipe([0, 0.08, 0], [Math.cos(i * 1.257) * 0.24, 0.04, Math.sin(i * 1.257) * 0.24], 0.016);
  b.paint(PAINT.black, { rough: 0.9 }, 2)
    .box(0.42, 0.07, 0.4, 0, 0.46, 0, { c: 0.025 })
    .box(0.38, 0.32, 0.06, 0, 0.8, 0.2, { c: 0.025, rx: 0.1 });
  b.pop();
}
function entrance({ b, s, roll, y, room }: Hand): void {
  // duckboards to change shoes on
  for (const [x, w] of [
    [2.1, 2.4],
    [5.85, 2.4],
  ]) {
    b.paint(PAINT.timber, { rough: 0.8, grain: 1 }, 1.1);
    for (let i = 0; i < 9; i++) b.box(w, 0.018, 0.085, x, y + 0.045, 5 + i * 0.115, { ry: 0.01 });
    for (const t of [-1, 0, 1]) b.box(0.06, 0.036, 1, x + t * (w / 2 - 0.15), y + 0.018, 5.46);
  }
  s.hang('work', 4, y + 1.4, 10.9 + 0.012, SOUTH, 0.42);
  s.hang('closed', 5.05, y + 1.45, room.z1 - 0.3, NORTH, 0.62, { roll: 0.03 });
  s.hang('closed', 1.7, y + 1.45, room.z1 + 0.3, SOUTH, 0.62, { roll: -0.02 });
  leaves(b, roll, 70, () => [roll(1.2, 6.8), y + 0.012, 12 - roll(0, 1) ** 2 * 6]);
  scatter({ b, s, roll, y, room }, 3, 1.4);
}
// dry leaves: small bent squares
function leaves(b: Build, roll: Roll, count: number, at: () => Vec3): void {
  for (let i = 0; i < count; i++) {
    b.paint(roll() > 0.4 ? PAINT.leafDry : PAINT.leaf, { rough: 0.95 }, roll(0.35, 0.85));
    const [x, y, z] = at();
    const size = roll(0.035, 0.075);
    b.push(x, y + roll(0, 0.012), z, roll(0, 6), roll(-0.35, 0.35), roll(-0.35, 0.35));
    b.box(size, 0.003, size * 1.5, 0, 0.004, 0, { taper: 0.6 }).pop();
  }
}
function hall(school: School, h: Hand): void {
  const { b, s, roll, y, room } = h;
  const upper = room.level === 1;
  // name plates that stand out over the doors, to be read from both ends
  for (const d of school.doors) {
    if (d.level !== room.level || Math.abs(d.z - (d.along === 'x' ? 4 : 99)) > 0.01) continue;
    const id = d.id.replace(/-(front|back)$/, '');
    if (!d.id.endsWith('-front')) continue;
    b.paint(PAINT.timberDark, WOOD)
      .box(0.035, 0.2, 0.56, d.x, y + 2.36, 3.6)
      .box(0.03, 0.03, 0.12, d.x, y + 2.44, 3.88);
    s.hang(`plate-${id}`, d.x - 0.02, y + 2.36, 3.6, WEST, 0.5).hang(
      `plate-${id}`,
      d.x + 0.02,
      y + 2.36,
      3.6,
      EAST,
      0.5,
    );
  }
  for (const x of upper ? [-19.5, 19.5] : [-19.5]) {
    b.paint(PAINT.timberDark, WOOD)
      .box(0.035, 0.2, 0.56, x + 1.1, y + 2.36, 0.4)
      .box(0.03, 0.03, 0.12, x + 1.1, y + 2.44, 0.12);
    const id = x < 0 ? (upper ? 'wc2' : 'wc1') : 'broadcast';
    s.hang(`plate-${id}`, x + 1.08, y + 2.36, 0.4, WEST, 0.5).hang(`plate-${id}`, x + 1.12, y + 2.36, 0.4, EAST, 0.5);
  }
  // posters on the piers between the rooms
  const south = room.z1 - FACE;
  [-16, -8, 0, 8, 20].forEach((x, i) => {
    if (!upper && (x === 0 || x === 8)) return;
    s.hang(`poster${(i + (upper ? 2 : 0)) % 5}`, x, y + 1.62, south, NORTH, 0.44, {
      lift: roll(0.01, 0.05),
      roll: roll(-0.02, 0.02),
    });
  });
  // hooks under the windows of the classrooms, with what was forgotten on them
  for (const x of [-16, -8, ...(upper ? [0] : [])]) {
    b.paint(PAINT.timberDark, WOOD, 1.1).box(3.4, 0.07, 0.025, x + 4, y + 0.9, south);
    b.paint(PAINT.brass, STEEL);
    for (let i = 0; i < 12; i++)
      b.pipe([x + 2.45 + i * 0.28, y + 0.9, south - 0.01], [x + 2.45 + i * 0.28, y + 0.915, south - 0.05], 0.006, 4);
    for (let i = 0; i < 12; i++) {
      if (roll() < 0.74) continue;
      b.paint(
        [PAINT.wallBlue, PAINT.curtain, PAINT.moss, PAINT.sheetBlue][Math.floor(roll(0, 4))],
        { rough: 1 },
        roll(0.4, 0.7),
      );
      b.box(0.2, 0.26, 0.09, x + 2.45 + i * 0.28, y + 0.66, south - 0.06, { c: 0.04, taper: 0.55 });
    }
  }
  // the hydrant in its steel box, an extinguisher on the other pier
  b.paint(PAINT.steel, { rough: 0.5, metal: 0.3 }, 0.75).box(0.72, 1.05, 0.12, -16.5, y + 1.1, FACE + 0.05, {
    c: 0.012,
  });
  b.paint(PAINT.steelDark, STEEL)
    .box(0.6, 0.6, 0.012, -16.5, y + 0.95, FACE + 0.115)
    .box(0.05, 0.05, 0.04, -16.3, y + 1.02, FACE + 0.13);
  s.hang('hydrant', -16.5, y + 1.47, FACE + 0.116, SOUTH, 0.4);
  b.paint(PAINT.steel, STEEL, 0.6).ball(0.055, -16.5, y + 1.75, FACE + 0.03, { seg: 10 });
  b.paint(PAINT.stone, { rough: 0.35 }, 0.62)
    .cyl(0.075, 0.08, 0.46, 16.45, y + 0.26, 0.24, { seg: 14 })
    .cyl(0.025, 0.07, 0.09, 16.45, y + 0.53, 0.24, { seg: 12 });
  b.paint(PAINT.black, { rough: 0.6 }).cable(
    [
      [16.45, y + 0.57, 0.24],
      [16.54, y + 0.6, 0.3],
      [16.56, y + 0.4, 0.33],
    ],
    0.012,
  );
  s.hang('extinguisher', 16.45, y + 1.2, FACE, SOUTH, 0.12);
  // a pipe along the ceiling
  b.paint(PAINT.wallWarm, { rough: 0.6 }, 0.85).pipe([-28, y + 2.86, 0.2], [28, y + 2.86, 0.2], 0.035, 8);
  for (let x = -26; x < 28; x += 4) b.paint(PAINT.steelDark, STEEL).box(0.03, 0.12, 0.1, x, y + 2.9, 0.2);
  scatter(h, 10, 0.7);
  if (!upper) leaves(b, roll, 90, () => [-10 + roll(-1, 1) * roll(0.3, 2.6), y + 0.006, 0.1 + roll(0, 1) ** 1.6 * 3]);
}
// upstairs the rain came through: a board of the ceiling hangs down, a bucket stands under it
function leak({ b, s, roll, y }: Hand): void {
  const [x, z] = [-12.4, 1.8];
  b.paint(PAINT.black, { rough: 1 }).box(0.92, 0.01, 0.9, x, y + 2.985, z);
  b.paint(PAINT.timberDark, { rough: 0.9, grain: 1 });
  for (const t of [-0.25, 0.2]) b.box(0.92, 0.05, 0.05, x, y + 2.96, z + t);
  b.paint(PAINT.ceiling, { rough: 0.95 }, 0.72).box(0.9, 0.012, 0.88, x + 0.42, y + 2.58, z + 0.04, { rz: 1.1 });
  b.paint(PAINT.black, { rough: 0.7 }).cable(
    [
      [x - 0.2, y + 3, z],
      [x - 0.24, y + 2.6, z + 0.06],
      [x - 0.14, y + 2.35, z + 0.02],
      [x - 0.2, y + 2.2, z + 0.12],
    ],
    0.008,
  );
  for (let i = 0; i < 16; i++)
    b.paint(PAINT.ceiling, { rough: 0.95 }, roll(0.45, 0.7)).box(
      roll(0.04, 0.22),
      0.012,
      roll(0.04, 0.2),
      x + roll(-0.9, 1),
      y + 0.008,
      z + roll(-0.7, 0.8),
      { ry: roll(0, 3), rx: roll(-0.1, 0.1) },
    );
  b.paint(PAINT.steel, { rough: 0.35, metal: 0.8 }, 0.75).lathe(
    [
      [0.001, 0.01],
      [0.11, 0.01],
      [0.15, 0.27],
      [0.157, 0.27],
      [0.12, 0],
    ],
    x - 0.35,
    y,
    z - 0.55,
    18,
  );
  b.paint(PAINT.black, { rough: 0.03 }).cyl(0.138, 0.138, 0.004, x - 0.35, y + 0.21, z - 0.55, { seg: 18 });
  s.hang('note1', x + 0.7, y + 0.02, z + 0.7, 0.6, 0.2, { pitch: FLAT, tone: 0.5 });
}
// the balustrade between the flights, its handrail, the rail around the well upstairs, the strips on the steps
function stairs(low: Hand, up: Hand, side: 1 | -1): void {
  const { b, room } = low;
  const middle = (room.x0 + room.x1) / 2;
  const RUN = 3.6;
  // (the upper flight is on the outer side; it climbs to the south)
  const rail = (x: number, y0: number, y1: number): void => {
    b.paint(PAINT.timberDark, { rough: 0.25, grain: 1 }, 1.3).pipe([x, y0, -RUN], [x, y1, 0], 0.032, 8);
    b.ball(0.034, x, y0, -RUN, { seg: 8 }).ball(0.034, x, y1, 0, { seg: 8 });
  };
  b.paint(PAINT.wallWarm, { rough: 0.85 });
  const wall = new THREE.Shape();
  wall.moveTo(0, 0);
  wall.lineTo(RUN, 0);
  wall.lineTo(RUN, 2.7);
  wall.lineTo(0, 4.5);
  wall.closePath();
  const solid = new THREE.ExtrudeGeometry(wall, { depth: 0.14, bevelEnabled: false }).rotateY(Math.PI / 2);
  b.add(solid, middle - 0.07, 0, 0);
  rail(middle, 2.74, 4.54);
  b.paint(PAINT.wallWarm, { rough: 0.85 });
  // handrails along the outer walls
  const inner = side > 0 ? room.x1 : room.x0;
  const outer = side > 0 ? room.x0 : room.x1;
  b.paint(PAINT.timberDark, { rough: 0.3, grain: 1 }, 1.3);
  b.pipe([inner - side * 0.14, 2.7, -RUN], [inner - side * 0.14, 0.9, 0], 0.026, 8).pipe(
    [outer + side * 0.14, 2.7, -RUN],
    [outer + side * 0.14, 4.5, 0],
    0.026,
    8,
  );
  b.paint(PAINT.rubber, { rough: 0.8 }, 1.6);
  const strip = (x: number, y: number, z: number): void => void b.box(2.84, 0.012, 0.045, x, y + 0.004, z);
  for (let i = 0; i < 12; i++) {
    strip(middle + side * 1.5, 0.15 * (i + 1), -i * 0.3 - 0.03);
    strip(middle - side * 1.5, 1.8 + 0.15 * (i + 1), -RUN + i * 0.3 + 0.03);
  }
  const { b: t } = up;
  t.paint(PAINT.wallWarm, { rough: 0.85 }).box(2.92, 1.08, 0.14, middle + side * 1.5, 3.6 + 0.54, 0);
  t.paint(PAINT.timberDark, { rough: 0.25, grain: 1 }, 1.3).box(2.96, 0.05, 0.18, middle + side * 1.5, 3.6 + 1.1, 0, {
    c: 0.015,
  });
  low.s.hang('poster0', inner - side * FACE, 3.4, -4.8, side > 0 ? WEST : EAST, 0.5, { lift: 0.03 });
}
function walk({ b, s, roll, room }: Hand): void {
  b.paint(PAINT.steelGreen, { rough: 0.6, metal: 0.3 });
  for (let z = room.z0 + 0.2; z < -6; z += 2.75) {
    b.pipe([17, 0, z], [17, 2.8, z], 0.05, 8);
    b.box(5, 0.12, 0.08, 19.5, 2.74, z);
  }
  b.paint(PAINT.rust, { rough: 0.85, metal: 0.2 }, 0.8)
    .box(5.7, 0.05, 14.2, 19.4, 2.88, -13.1)
    .box(0.1, 0.12, 14.2, 16.55, 2.86, -13.1);
  leaves(b, roll, 150, () => [17 + roll(0, 1) ** 1.8 * 4.8, 0.008, roll(-19.6, -6.4)]);
  s.hang('closed', 22 - FACE, 1.6, -8.4, WEST, 0.7, { lift: 0.04 });
  // a broken umbrella rack and boxes were left against the wall in autumn
  b.paint(PAINT.desktop, { rough: 0.95 }, 0.7)
    .box(0.5, 0.34, 0.4, 21.55, 0.17, -15.2, { ry: 0.2 })
    .box(0.42, 0.3, 0.36, 21.6, 0.49, -15.2, { ry: -0.15 });
}
function gym(h: Hand): void {
  const { b, s, roll, room } = h;
  // the lines of the court
  const line = (x0: number, z0: number, x1: number, z1: number): void => {
    b.box(Math.abs(x1 - x0) + 0.05, 0.003, Math.abs(z1 - z0) + 0.05, (x0 + x1) / 2, 0.003, (z0 + z1) / 2);
  };
  b.paint(PAINT.paper, { rough: 0.5 }, 0.72);
  const [x0, x1, z0, z1] = [4.6, 23.2, -37, -21];
  line(x0, z0, x1, z0);
  line(x0, z1, x1, z1);
  line(x0, z0, x0, z1);
  line(x1, z0, x1, z1);
  line((x0 + x1) / 2, z0, (x0 + x1) / 2, z1);
  b.add(new THREE.RingGeometry(1.78, 1.83, 48).rotateX(-FLAT), (x0 + x1) / 2, 0.0045, (z0 + z1) / 2);
  b.paint(PAINT.moss, { rough: 0.5 }, 1);
  for (const x of [8.5, 19.3]) line(x, z0 + 1, x, z1 - 1);
  // steel trusses under the roof
  b.paint(PAINT.steelGreen, { rough: 0.6, metal: 0.3 }, 0.8);
  for (let x = 0; x <= 20; x += 4) {
    b.box(0.12, 0.12, 18, x, 7.86, -29).box(0.1, 0.1, 18, x, 7, -29);
    for (let i = 0; i < 9; i++)
      b.pipe([x, 7, -38 + i * 2], [x, 7.86, -37 + i * 2], 0.028, 4).pipe(
        [x, 7.86, -37 + i * 2],
        [x, 7, -36 + i * 2],
        0.028,
        4,
      );
    for (const z of [-37.75, -20.25]) b.box(0.3, 7, 0.3, x, 3.5, z, { c: 0.02 });
  }
  for (const z of [-34, -29, -24]) b.box(28, 0.08, 0.08, 10, 7.95, z);
  // a gallery rail under the high windows
  b.paint(PAINT.steel, STEEL, 0.8);
  for (const y of [3.6, 4.1]) b.pipe([2, y, -37.2], [24, y, -37.2], 0.022, 6);
  for (let x = 2; x <= 24; x += 1.1) b.pipe([x, 3.2, -37.2], [x, 4.1, -37.2], 0.014, 5);
  b.paint(PAINT.timberDark, WOOD).box(22, 0.09, 0.85, 13, 3.18, -37.5);
  // hoops on both long walls
  for (const [z, yaw] of [
    [-37, SOUTH],
    [-20.3, NORTH],
  ]) {
    b.push(14, 0, z, yaw);
    b.paint(PAINT.cloth, { rough: 0.6 }, 0.85).box(1.8, 1.05, 0.04, 0, 3.4, -0.7, { c: 0.01 });
    b.paint(PAINT.black, { rough: 0.6 });
    for (const t of [-1, 1])
      b.box(0.6, 0.04, 0.006, 0, 3.2 + t * 0.22, -0.724).box(0.04, 0.45, 0.006, t * 0.29, 3.2, -0.724);
    b.paint(PAINT.rust, { rough: 0.6, metal: 0.4 }, 1.1).add(
      new THREE.TorusGeometry(0.23, 0.012, 6, 24).rotateX(FLAT),
      0,
      3.02,
      -1,
    );
    b.paint(PAINT.steelDark, STEEL)
      .pipe([-0.5, 3.1, 0.05], [-0.4, 3.3, -0.68], 0.025)
      .pipe([0.5, 3.1, 0.05], [0.4, 3.3, -0.68], 0.025);
    b.paint(PAINT.cloth, { rough: 0.9 }, 0.8);
    for (let i = 0; i < 12; i++) {
      const [a, e] = [(i / 12) * 6.283, ((i + 1) / 12) * 6.283];
      b.pipe(
        [Math.cos(a) * 0.23, 3.01, -1 + Math.sin(a) * 0.23],
        [Math.cos(e) * 0.14, 2.62, -1 + Math.sin(e) * 0.14],
        0.005,
        3,
      );
      b.pipe(
        [Math.cos(e) * 0.23, 3.01, -1 + Math.sin(e) * 0.23],
        [Math.cos(a) * 0.14, 2.62, -1 + Math.sin(a) * 0.14],
        0.005,
        3,
      );
    }
    b.pop();
  }
  // climbing bars on the east wall
  b.paint(PAINT.timber, WOOD);
  for (let k = 0; k < 3; k++) {
    const z = -33.6 + k * 1.1;
    for (const t of [-0.5, 0.5]) b.box(0.12, 2.6, 0.05, room.x1 - 0.16, 1.4, z + t);
    for (let i = 0; i < 13; i++)
      b.pipe([room.x1 - 0.17, 0.3 + i * 0.19, z - 0.5], [room.x1 - 0.17, 0.3 + i * 0.19, z + 0.5], 0.018, 6);
  }
  // the stage: the beam over it, curtains drawn to the sides, a cloth at the back
  b.paint(PAINT.timberDark, WOOD, 1.1).box(0.2, 2.6, 18, 2, 6.2, -29);
  b.paint(PAINT.boards, WOOD).box(0.24, 0.16, 18, 2.02, 4.94, -29).box(0.12, 0.08, 11.6, 1.98, 0.94, -29);
  const drape = (
    x: number,
    za: number,
    ze: number,
    high: number,
    folds: number,
    color: number,
    k: number,
    deep = 0.12,
  ): void => {
    b.paint(color, { rough: 1 }, k);
    b.sheet(folds * 6, 6, (u, v) => [
      x + deep * Math.sin(u * folds * 6.283) * (1.15 - 0.4 * v),
      0.92 + v * high,
      za + (ze - za) * u,
    ]);
  };
  drape(1.55, -37.9, -34.9, 4.1, 8, 0x33425e, 0.8);
  drape(1.55, -23.1, -20.1, 4.1, 8, 0x33425e, 0.8);
  drape(1.5, -37.9, -20.1, 0.01, 2, 0x33425e, 0.8);
  drape(-3.5, -37.8, -20.2, 4.6, 26, 0x4a4d55, 0.6, 0.07);
  s.hang('song', 2.6, 4.1, -20 - FACE - 0.02, NORTH, 1.9);
  b.paint(PAINT.timberDark, WOOD);
  frame(b, 2.6, 4.1, -20 - FACE - 0.015, NORTH, 1.9, 1.27, 0.06);
  clock(b, s, 24 - FACE - 0.03, 5, -29, WEST, 0.34);
  // the climbing rope, tied up; a ball that rolled into the middle
  b.paint(PAINT.straw, { rough: 1 }, 0.7).cable(
    [
      [20, 7, -24],
      [20.05, 5, -24.1],
      [20, 3, -24],
      [20.1, 1.4, -24.06],
    ],
    0.024,
    24,
    6,
  );
  b.paint(PAINT.ball, { rough: 0.7 }).ball(0.122, 9.9, 0.122, -30.6, { seg: 16 });
  scatter({ b, s, roll, y: 0, room }, 5, 6);
}
