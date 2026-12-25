// The furniture of the school, each piece written around its own middle: it stands on y = 0, looks to -z, and is `w`
// wide and `d` deep. What stands in the plan as a block gets its shape here by its `look`.
import * as THREE from 'three';
import type { Block, School } from '../../data/school/types.ts';
import { dice, standing, type Build, type Vec3 } from '../geo.ts';
import { PAINT } from './paints.ts';
import { floorOf, roomAt } from './plan.ts';
import type { Sheets } from './prints.ts';

type Roll = (from?: number, to?: number) => number;
interface Piece {
  b: Build;
  w: number;
  d: number;
  top: number;
  roll: Roll;
  // a print on the piece, by its middle; yaw 0 looks to -z like the piece itself
  print: (
    name: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    wide: number,
    o?: Parameters<Sheets['hang']>[6],
  ) => void;
}
type Shape = (p: Piece) => void;

const WOOD = { rough: 0.5, grain: 1 };
const DULL_WOOD = { rough: 0.8, grain: 1 };
const STEEL = { rough: 0.42, metal: 0.75 };
const ENAMEL = { rough: 0.38, metal: 0.2 };
const FLAT = Math.PI / 2;

const legs = (b: Build, w: number, d: number, h: number, r: number): void => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(r, r, h, x * w, h / 2, z * d, { seg: 6 });
};
function schoolDesk(b: Build, roll: Roll): void {
  b.paint(PAINT.desktop, { rough: 0.36, grain: 1 }, roll(0.72, 1));
  b.box(0.65, 0.024, 0.45, 0, 0.7, 0, { c: 0.008 });
  b.paint(PAINT.steel, ENAMEL);
  b.box(0.52, 0.012, 0.36, 0, 0.57, 0).box(0.52, 0.1, 0.01, 0, 0.62, -0.18);
  for (const s of [-1, 1]) {
    b.box(0.01, 0.1, 0.36, s * 0.26, 0.62, 0);
    b.pipe([s * 0.27, 0.68, -0.15], [s * 0.27, 0.02, -0.15], 0.013).pipe(
      [s * 0.27, 0.68, 0.15],
      [s * 0.27, 0.02, 0.15],
      0.013,
    );
    b.pipe([s * 0.27, 0.025, -0.21], [s * 0.27, 0.025, 0.21], 0.014);
    b.pipe([s * 0.27, 0.3, -0.15], [s * 0.27, 0.3, 0.15], 0.009);
  }
  b.pipe([-0.27, 0.3, -0.15], [0.27, 0.3, -0.15], 0.01);
}
function schoolChair(b: Build, roll: Roll): void {
  b.paint(PAINT.desktop, { rough: 0.38, grain: 1 }, roll(0.68, 0.98));
  b.box(0.38, 0.018, 0.36, 0, 0.42, 0, { c: 0.007 });
  b.box(0.37, 0.15, 0.014, 0, 0.72, 0.19, { rx: 0.12, c: 0.006 });
  b.paint(PAINT.steel, ENAMEL);
  for (const s of [-1, 1]) {
    b.pipe([s * 0.18, 0.8, 0.205], [s * 0.18, 0.41, 0.15], 0.011).pipe(
      [s * 0.18, 0.41, 0.15],
      [s * 0.18, 0, 0.19],
      0.012,
    );
    b.pipe([s * 0.18, 0.41, -0.15], [s * 0.18, 0, -0.17], 0.012).pipe(
      [s * 0.18, 0.14, -0.16],
      [s * 0.18, 0.14, 0.17],
      0.009,
    );
  }
}
const paperPile = (p: Piece, x: number, y: number, z: number, h: number): void => {
  const { b, roll } = p;
  for (let done = 0; done < h;) {
    const t = roll(0.008, 0.045);
    b.paint(
      [PAINT.paper, PAINT.paper, PAINT.wallBlue, PAINT.curtain][Math.floor(roll(0, 4))],
      { rough: 0.9 },
      roll(0.6, 0.95),
    );
    b.box(0.22, t, 0.3, x + roll(-0.015, 0.015), y + done + t / 2, z + roll(-0.015, 0.015), { ry: roll(-0.14, 0.14) });
    done += t;
  }
};
// rows of low open boxes with doors or without
function cells(p: Piece, across: number, rows: number, color: number, k = 1): void {
  const { b, w, d, top } = p;
  b.paint(color, DULL_WOOD, k);
  b.box(w, 0.025, d, 0, top - 0.0125, 0, { c: 0.004 }).box(w, 0.06, d, 0, 0.03, 0);
  b.box(w, top, 0.015, 0, top / 2, d / 2 - 0.008);
  for (let i = 0; i <= across; i++)
    b.box(0.02, top - 0.02, d - 0.01, -w / 2 + 0.01 + ((w - 0.02) * i) / across, top / 2, 0);
  for (let j = 1; j < rows; j++) b.box(w - 0.02, 0.018, d - 0.01, 0, 0.05 + ((top - 0.06) * j) / rows, 0);
}
function shoes(p: Piece): void {
  const { b, w, d, top, roll } = p;
  const across = Math.round(w / 0.3);
  cells(p, across, 6, PAINT.timber, 0.95);
  const [cw, ch] = [(w - 0.02) / across, (top - 0.06) / 6];
  for (let i = 0; i < across; i++)
    for (let j = 0; j < 6; j++) {
      const [x, y] = [-w / 2 + 0.01 + cw * (i + 0.5), 0.05 + ch * j];
      const luck = roll();
      if (luck < 0.6) {
        // a small door; some hang open
        const open = roll() > 0.88 ? roll(0.5, 1.9) : 0;
        b.push(x - cw / 2 + 0.012, y + ch / 2 + 0.008, -d / 2 - 0.004, open);
        b.paint(PAINT.timber, WOOD, roll(0.95, 1.25)).box(cw - 0.024, ch - 0.03, 0.013, cw / 2 - 0.012, 0, 0, {
          c: 0.004,
        });
        b.paint(PAINT.steelDark, STEEL).box(0.018, 0.03, 0.02, cw - 0.06, 0, -0.012);
        b.paint(PAINT.paper, { rough: 0.9 }, 0.8).box(0.08, 0.022, 0.003, cw / 2 - 0.02, ch * 0.24, -0.008);
        b.pop();
      } else if (luck > 0.84) {
        // indoor shoes that nobody took home
        for (const s of [-0.055, 0.055]) {
          b.paint(PAINT.cloth, { rough: 0.8 }, roll(0.55, 0.8));
          b.box(0.075, 0.05, 0.2, x + s, y + 0.045, -0.04, { c: 0.022, taper: 0.8 });
          b.paint(PAINT.wallGreen, { rough: 0.7 }, 0.6).box(0.078, 0.018, 0.21, x + s, y + 0.02, -0.04, { c: 0.008 });
        }
      }
    }
}
const books = (p: Piece, wall: boolean): void => {
  const { b, w, d, top, roll, print } = p;
  const across = Math.max(1, Math.round(w / 0.9));
  b.paint(PAINT.timberDark, WOOD, 1.25);
  const sides = wall ? [-1] : [-1, 1];
  b.box(w, 0.04, d + 0.03, 0, top - 0.02, 0, { c: 0.008 }).box(w, 0.09, d, 0, 0.045, 0);
  b.box(w, top, 0.02, 0, top / 2, wall ? d / 2 - 0.01 : 0);
  const SHELVES = 6;
  for (let i = 0; i <= across; i++) b.box(0.03, top, d, -w / 2 + 0.015 + ((w - 0.03) * i) / across, top / 2, 0);
  const step = (top - 0.13) / SHELVES;
  for (let j = 0; j < SHELVES; j++) {
    const y = 0.09 + step * j;
    if (j) b.box(w - 0.03, 0.022, d - 0.01, 0, y, 0);
    for (let i = 0; i < across; i++)
      for (const s of sides) {
        const cw = (w - 0.03) / across - 0.04;
        const x = -w / 2 + 0.015 + ((w - 0.03) * (i + 0.5)) / across;
        const full = roll() > 0.86 ? roll(0.3, 0.6) : 1;
        const from = roll(0, 1 - 0.4 * full);
        const deep = (wall ? d - 0.09 : d / 2 - 0.05) * s;
        print(
          `books${Math.floor(roll(0, 3))}`,
          x - s * ((1 - full) * cw * 0.5),
          y + 0.011 + step * 0.42,
          deep * 0.82,
          s < 0 ? 0 : Math.PI,
          cw * full,
          {
            h: step * 0.84,
            part: [from, from + 0.4 * full],
            tone: 0.8,
          },
        );
        b.paint(PAINT.paper, { rough: 0.95 }, 0.42).box(
          cw * full,
          0.01,
          Math.abs(deep) * 0.8,
          x - s * ((1 - full) * cw * 0.5),
          y + step * 0.8,
          deep * 0.42,
        );
        b.paint(PAINT.timberDark, WOOD, 1.25);
      }
  }
};
const cloth = (b: Build, w: number, h: number, d: number, folds: number, roll: Roll): void => {
  // a sheet thrown over something: its edge falls in folds and just touches the floor
  const turnOff = roll(0, 6);
  b.sheet(48, 12, (u, v) => {
    const turn = u * Math.PI * 2;
    const down = v * v;
    const wave = 1 + (0.09 * Math.sin(turn * folds + turnOff) + 0.05 * Math.sin(turn * (folds * 2 + 1))) * down;
    const box = Math.min(1 / Math.max(Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn)), 0.001), 1.25);
    const r = Math.min(1, v * 2.4) * box * wave;
    return [
      (Math.cos(turn) * r * w) / 2,
      h - (v < 0.42 ? 0.02 * v : ((v - 0.42) / 0.58) ** 0.9 * (h - 0.02)),
      (Math.sin(turn) * r * d) / 2,
    ] as Vec3;
  });
};
const officeDesk: Shape = p => {
  const { b, w, d, top, roll, print } = p;
  b.paint(PAINT.steel, ENAMEL, 0.95);
  b.box(w - 0.01, 0.03, d - 0.01, 0, top - 0.015, 0, { c: 0.006 });
  b.paint(PAINT.steelGreen, ENAMEL, 1.15);
  b.box(0.4, top - 0.09, d - 0.08, w / 2 - 0.22, top / 2 + 0.01, 0, { c: 0.006 });
  b.box(0.03, top - 0.05, d - 0.08, -w / 2 + 0.03, top / 2 - 0.01, 0).box(
    w - 0.1,
    0.3,
    0.015,
    0,
    top - 0.2,
    d / 2 - 0.06,
  );
  b.paint(PAINT.steel, STEEL);
  for (let i = 0; i < 3; i++) {
    b.box(0.36, 0.004, 0.012, w / 2 - 0.22, 0.24 + i * 0.17, -d / 2 + 0.036).box(
      0.12,
      0.014,
      0.02,
      w / 2 - 0.22,
      0.32 + i * 0.17,
      -d / 2 + 0.03,
    );
  }
  if (roll() > 0.25) paperPile(p, roll(-0.4, -0.25), top, roll(-0.02, 0.12), roll(0.08, 0.34));
  if (roll() > 0.5) paperPile(p, 0.32, top, 0.08, roll(0.04, 0.2));
  print(`note${Math.floor(roll(0, 4))}`, roll(-0.05, 0.12), top + 0.003, -0.1, Math.PI + roll(-0.4, 0.4), 0.2, {
    pitch: FLAT,
  });
  if (roll() > 0.6) {
    b.paint(PAINT.black, { rough: 0.5 }).box(0.17, 0.06, 0.2, 0.36, top + 0.03, -0.12, { c: 0.02, taper: 0.8 });
    b.box(0.05, 0.04, 0.22, 0.31, top + 0.08, -0.12, { c: 0.015 });
  }
  // the swivel chair
  if (roll() > 0.3) {
    b.push(roll(-0.2, 0.15), 0, -d / 2 - 0.05, roll(-0.8, 0.8));
    b.paint(PAINT.steelDark, STEEL).cyl(0.025, 0.03, 0.4, 0, 0.22, 0);
    for (let i = 0; i < 5; i++)
      b.pipe([0, 0.08, 0], [Math.cos(i * 1.257) * 0.24, 0.04, Math.sin(i * 1.257) * 0.24], 0.016);
    b.paint(PAINT.wallBlue, { rough: 0.9 }, 0.5)
      .box(0.42, 0.07, 0.4, 0, 0.45, 0, { c: 0.025 })
      .box(0.38, 0.3, 0.06, 0, 0.78, -0.2, { c: 0.025, rx: -0.1 });
    b.pop();
  }
};
const stand: Shape = ({ b, roll }) => {
  b.paint(PAINT.steelDark, STEEL).cyl(0.011, 0.011, 0.95, 0, 0.5, 0);
  for (let i = 0; i < 3; i++) b.pipe([0, 0.22, 0], [Math.cos(i * 2.09) * 0.2, 0.01, Math.sin(i * 2.09) * 0.2], 0.008);
  b.box(0.46, 0.3, 0.012, 0, 1.06, 0.03, { rx: 0.35 }).box(0.46, 0.012, 0.05, 0, 0.92, -0.03);
  b.paint(PAINT.paper, { rough: 0.95 }, roll(0.7, 0.9)).box(0.4, 0.28, 0.004, 0.01, 1.07, 0.016, { rx: 0.35 });
};
const upright = (b: Build, w: number, d: number, top: number): void => {
  const gloss = { rough: 0.12 };
  b.paint(PAINT.black, gloss, 1.1);
  b.box(w, top * 0.55, d * 0.55, 0, top * 0.275 + 0.03, d * 0.2, { c: 0.01 });
  b.box(w, top * 0.45, d * 0.5, 0, top * 0.77, d * 0.24, { c: 0.01 });
  b.box(w, 0.09, d * 0.55, 0, top * 0.52, -d * 0.2, { c: 0.01 });
  for (const s of [-1, 1]) b.box(0.05, top * 0.52, 0.06, s * (w / 2 - 0.05), top * 0.26, -d * 0.38, { c: 0.01 });
  b.paint(PAINT.cloth, { rough: 0.3 }).box(w - 0.14, 0.015, 0.13, 0, top * 0.52 + 0.05, -d * 0.36);
  b.paint(PAINT.black, gloss);
  for (let i = 0; i < 36; i++)
    if (![2, 6].includes(i % 7))
      b.box(0.012, 0.012, 0.08, -w / 2 + 0.09 + ((w - 0.18) * i) / 36, top * 0.52 + 0.062, -d * 0.31);
};
const tree: Shape = ({ b, roll }) => {
  // bare in winter: a trunk that forks four times
  b.paint(PAINT.bark, { rough: 0.95, grain: 0.8 });
  const grow = (from: Vec3, way: Vec3, long: number, r: number, left: number): void => {
    const to: Vec3 = [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long];
    const shape = new THREE.CylinderGeometry(r * 0.72, r, long, left > 2 ? 8 : left > 0 ? 5 : 3, 1);
    shape.applyMatrix4(standing(new THREE.Vector3(...way)));
    b.add(shape, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    if (!left) return;
    const count = left > 3 ? 3 : left > 1 ? 3 : 2;
    const spin = roll(0, 6);
    for (let i = 0; i < count; i++) {
      const turnBy = spin + (i * Math.PI * 2) / count + roll(-0.4, 0.4);
      const lean = roll(0.45, 0.85);
      const next = new THREE.Vector3(
        way[0] + Math.cos(turnBy) * lean,
        way[1] + roll(0.05, 0.35),
        way[2] + Math.sin(turnBy) * lean,
      ).normalize();
      grow(to, [next.x, next.y, next.z], long * roll(0.62, 0.85), r * 0.66, left - 1);
    }
  };
  grow([0, -0.1, 0], [roll(-0.08, 0.08), 0.99, roll(-0.08, 0.08)], 2.3, 0.21, 4);
};
const busts: Shape = p => {
  const { b, w, top, roll } = p;
  cells(p, 4, 2, PAINT.timber, 0.9);
  for (let i = 0; i < 4; i++) {
    b.push(-w / 2 + (w * (i + 0.5)) / 4, top, 0, roll(-0.5, 0.5));
    b.paint(PAINT.cloth, { rough: 0.75 }, 0.95);
    if (i === 2) {
      b.at(0, 0, 0, 0, () => cloth(b, 0.36, 0.5, 0.34, 6, roll)); // one of them is covered
    } else {
      b.lathe(
        [
          [0.001, 0],
          [0.12, 0],
          [0.12, 0.03],
          [0.07, 0.06],
          [0.08, 0.1],
        ],
        0,
        0,
        0,
      );
      b.ball(0.15, 0, 0.17, 0, { seg: 12 }).cyl(0.052, 0.07, 0.14, 0, 0.3, 0);
      b.add(new THREE.SphereGeometry(0.1, 14, 10).scale(0.84, 1.18, 0.98), 0, 0.45, -0.01);
      b.add(new THREE.SphereGeometry(0.108, 12, 8).scale(0.9, 1.0, 0.95), 0, 0.49, 0.022);
      b.box(0.022, 0.05, 0.035, 0, 0.445, -0.105, { c: 0.008, taper: 0.6 }).box(0.11, 0.014, 0.03, 0, 0.482, -0.086, {
        c: 0.006,
      });
      b.box(0.045, 0.012, 0.02, 0, 0.395, -0.09, { c: 0.005 });
    }
    b.pop();
  }
};

// a tree without a place in the plan, for what stands behind the walls
export const plantTree = (b: Build, seed: number): void =>
  tree({ b, w: 1, d: 1, top: 5, roll: dice(seed), print: () => undefined });

const SHAPES: Record<string, Shape> = {
  desk: ({ b, roll }) => {
    b.push(0, 0, -0.25);
    schoolDesk(b, roll);
    b.pop();
    b.push(roll(-0.03, 0.03), 0, 0.2 + roll(0, 0.06), roll(-0.12, 0.12));
    schoolChair(b, roll);
    b.pop();
  },
  chair: ({ b, roll }) => schoolChair(b, roll),
  deskPile: ({ b, w, roll }) => {
    const count = Math.max(1, Math.floor(w / 0.72));
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / count;
      b.at(x, 0, -0.18, roll(-0.05, 0.05), () => schoolDesk(b, roll));
      b.push(x + roll(-0.03, 0.03), 1.28, -0.12, roll(-0.2, 0.2), Math.PI, 0);
      schoolChair(b, roll);
      b.pop();
      b.at(x, 0, 0.25, Math.PI + roll(-0.1, 0.1), () => schoolDesk(b, roll));
      if (roll() > 0.4) {
        b.push(x + roll(-0.05, 0.05), 1.28, 0.24, Math.PI + roll(-0.2, 0.2), Math.PI, 0);
        schoolChair(b, roll);
        b.pop();
      }
    }
  },
  lectern: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.timber, WOOD, 1.1);
    b.box(w, 0.04, d + 0.04, 0, top - 0.02, 0, { c: 0.01 });
    b.box(w - 0.08, top - 0.06, 0.025, 0, top / 2, -d / 2 + 0.05).box(w - 0.08, 0.05, d - 0.08, 0, 0.05, 0);
    for (const s of [-1, 1]) b.box(0.03, top - 0.05, d - 0.06, s * (w / 2 - 0.05), top / 2, 0, { c: 0.005 });
    b.box(w - 0.12, 0.02, d - 0.1, 0, top * 0.55, 0.02);
    b.paint(PAINT.black, { rough: 0.8 }).box(0.25, 0.03, 0.32, -w * 0.2, top + 0.015, roll(-0.05, 0.05), { ry: 0.2 });
  },
  cubby: p => {
    const across = Math.round(p.w / 0.4);
    cells(p, across, 3, PAINT.timber, 1.05);
    const { b, w, top, roll } = p;
    for (let i = 0; i < across; i++)
      for (let j = 0; j < 3; j++) {
        if (roll() < 0.72) continue;
        const [x, y] = [-w / 2 + (w * (i + 0.5)) / across, 0.07 + ((top - 0.06) * j) / 3];
        if (roll() > 0.5) paperPile(p, x, y, 0.02, roll(0.03, 0.14));
        else
          b.paint([PAINT.sheetBlue, PAINT.wallGreen, PAINT.leafDry][Math.floor(roll(0, 3))], { rough: 0.9 }, 0.5).box(
            0.26,
            0.17,
            0.2,
            x,
            y + 0.085,
            0,
            { c: 0.05 },
          );
      }
    if (roll() > 0.3) paperPile(p, w * roll(-0.4, 0.4), top, 0, roll(0.05, 0.2));
  },
  // the steel locker for the brooms, its door ajar
  broom: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.steel, ENAMEL, 0.82);
    b.box(0.015, top, d - 0.02, -w / 2 + 0.01, top / 2, 0).box(0.015, top, d - 0.02, w / 2 - 0.01, top / 2, 0);
    b.box(w, 0.02, d - 0.02, 0, top - 0.01, 0)
      .box(w, 0.06, d - 0.02, 0, 0.03, 0)
      .box(w, top, 0.015, 0, top / 2, d / 2 - 0.01);
    b.push(-w / 2, 0, -d / 2 + 0.01, roll(0.15, 0.6));
    b.box(w - 0.01, top - 0.08, 0.018, w / 2, top / 2 + 0.02, 0, { c: 0.004 });
    b.paint(PAINT.steelDark, STEEL).box(0.02, 0.12, 0.03, w - 0.06, top * 0.55, -0.015);
    for (let i = 0; i < 5; i++) b.box(w * 0.5, 0.008, 0.004, w / 2, top - 0.2 - i * 0.03, -0.011);
    b.pop();
    b.paint(PAINT.timber, DULL_WOOD);
    for (const x of [-0.1, 0.02, 0.12]) b.pipe([x, 0.2, 0.05], [x + 0.03, 1.45, 0.14], 0.011);
    b.paint(PAINT.straw, { rough: 1 }).box(0.24, 0.16, 0.05, 0, 0.16, 0.04, { taper: 0.7 });
  },
  shelfLow: p => {
    cells(p, Math.max(1, Math.round(p.w / 0.9)), 2, PAINT.timber, 0.95);
    for (let i = 0; i < 4; i++)
      paperPile(p, p.w * p.roll(-0.42, 0.42), p.roll() > 0.4 ? p.top : 0.07, 0, p.roll(0.06, 0.25));
  },
  shoes: p => shoes(p),
  shoesTwin: p => {
    for (const yaw of [0, Math.PI])
      p.b.at(0, 0, 0, yaw, () => p.b.at(0, 0, -p.d / 4, 0, () => shoes({ ...p, d: p.d / 2 })));
  },
  umbrella: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.steel, STEEL);
    for (const y of [0.06, top])
      for (const s of [-1, 1]) b.pipe([-w / 2, y, (s * d) / 2], [w / 2, y, (s * d) / 2], 0.01);
    for (let i = 0; i <= 5; i++)
      for (const y of [0.06, top]) b.pipe([-w / 2 + (w * i) / 5, y, -d / 2], [-w / 2 + (w * i) / 5, y, d / 2], 0.007);
    legs(b, w / 2, d / 2, top, 0.011);
    b.paint(PAINT.sheetBlue, { rough: 0.7 }, 0.35);
    b.push(-w * 0.2, 0, 0, 0, 0.12, 0.1).cyl(0.008, 0.045, 0.62, 0, 0.42, 0, { seg: 7 });
    b.paint(PAINT.timber, WOOD).cyl(0.012, 0.012, 0.16, 0, 0.8, 0).pop();
    b.paint(PAINT.cloth, { rough: 0.35 }, roll(0.5, 0.7))
      .push(w * 0.22, 0, 0.02, 0, -0.1, 0.06)
      .cyl(0.008, 0.04, 0.6, 0, 0.42, 0, { seg: 7 })
      .pop();
  },
  labDesk: p => labTable(p, true),
  labTable: p => labTable(p, false),
  specimens: p => {
    cells(p, 4, 2, PAINT.steelGreen, 1.1);
    const { b, w, top, roll } = p;
    for (let i = 0; i < 15; i++) {
      // jars with something pale in them
      const [x, r, h] = [-w / 2 + 0.14 + i * (w / 15.5), roll(0.04, 0.075), roll(0.13, 0.3)];
      const y = i % 3 === 1 ? 0.07 + (top - 0.06) / 2 : top;
      b.paint(0x54635a, { rough: 0.08, metal: 0.1 }, roll(0.7, 1.1)).cyl(r, r, h, x, y + h / 2, roll(-0.06, 0.06), {
        seg: 12,
      });
      b.paint(PAINT.black, { rough: 0.5 }).cyl(r * 0.94, r * 0.94, 0.03, x, y + h + 0.015, 0, { seg: 12 });
      b.paint(PAINT.paper, { rough: 0.9 }, 0.9).box(r * 1.2, h * 0.3, 0.004, x, y + h * 0.4, -r - 0.05);
    }
  },
  anatomy: ({ b }) => {
    // the model from the science lesson: a smooth body without a face, half of it lifted away
    b.paint(PAINT.timberDark, WOOD).box(0.5, 0.16, 0.5, 0, 0.08, 0, { c: 0.01 });
    b.paint(PAINT.steelDark, STEEL).cyl(0.018, 0.018, 0.62, 0, 0.45, 0.04);
    b.paint(0xc3a98d, { rough: 0.35 });
    b.lathe(
      [
        [0.02, 0.62],
        [0.16, 0.66],
        [0.17, 0.78],
        [0.135, 0.95],
        [0.165, 1.12],
        [0.19, 1.28],
        [0.15, 1.38],
        [0.055, 1.44],
        [0.05, 1.52],
      ],
      0,
      0,
      0,
      18,
    );
    b.add(new THREE.SphereGeometry(0.095, 16, 12).scale(0.85, 1.22, 1), 0, 1.63, -0.005);
    for (const s of [-1, 1]) b.ball(0.062, s * 0.19, 1.33, 0, { seg: 10 });
    b.paint(0x8f7565, { rough: 0.4 }).add(new THREE.SphereGeometry(0.125, 14, 10).scale(1, 1.65, 0.6), 0, 1.08, -0.1);
    b.paint(0xb9a58e, { rough: 0.4 });
    for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.055, 10, 8).scale(0.9, 1.9, 0.7), s * 0.06, 1.17, -0.14);
    b.paint(0x9a8a78, { rough: 0.4 });
    for (let i = 0; i < 4; i++)
      b.add(new THREE.TorusGeometry(0.052, 0.018, 6, 12), 0, 0.84 + i * 0.045, -0.13, { ry: i % 2 ? 0.4 : -0.4 });
  },
  sheeted: ({ b, w, top, roll }) => {
    b.paint(PAINT.cloth, { rough: 0.95 }, 0.88);
    cloth(b, w * 0.82, top, w * 0.76, 7, roll);
    b.push(0.02, top - 0.1, -0.02)
      .paint(PAINT.cloth, { rough: 0.95 }, 0.88)
      .ball(0.14, 0, 0, 0, { seg: 12 })
      .pop();
  },
  officeDesk,
  cabinet: ({ b, w, d, top, roll, print }) => {
    const across = Math.round(w / 0.9);
    for (let i = 0; i < across; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / across;
      const cw = w / across - 0.01;
      b.paint(PAINT.steelGreen, ENAMEL, 1.2).box(cw, top, d - 0.02, x, top / 2, 0, { c: 0.008 });
      b.paint(PAINT.steelDark, STEEL);
      if (i % 2) {
        for (let j = 0; j < 4; j++) {
          b.box(cw - 0.06, 0.006, 0.006, x, 0.08 + (j + 1) * (top - 0.14) * 0.25, -d / 2 + 0.008).box(
            0.1,
            0.02,
            0.025,
            x,
            0.32 + j * (top - 0.14) * 0.25,
            -d / 2,
          );
          b.paint(PAINT.paper, { rough: 0.9 }, 0.8).box(
            0.09,
            0.035,
            0.004,
            x,
            0.39 + j * (top - 0.14) * 0.25,
            -d / 2 + 0.006,
          );
          b.paint(PAINT.steelDark, STEEL);
        }
      } else {
        print(`books${i % 3}`, x, top * 0.75, -d / 2 + 0.004, 0, cw * 0.86, {
          h: top * 0.17,
          part: [0.1, 0.6],
          tone: 0.7,
        });
        print(`books${(i + 1) % 3}`, x, top * 0.56, -d / 2 + 0.004, 0, cw * 0.86, {
          h: top * 0.15,
          part: [0.3, 0.8],
          tone: 0.7,
        });
        b.box(cw * 0.92, 0.02, 0.02, x, top * 0.655, -d / 2 + 0.002).box(
          0.012,
          top * 0.92,
          0.012,
          x,
          top / 2,
          -d / 2 + 0.004,
        );
      }
      if (roll() > 0.4)
        b.paint(PAINT.desktop, DULL_WOOD, 0.75).box(0.42, 0.26, 0.3, x + roll(-0.15, 0.15), top + 0.13, 0, {
          ry: roll(-0.2, 0.2),
        });
    }
  },
  copier: ({ b, w, d, top }) => {
    b.paint(PAINT.cloth, { rough: 0.5 }, 0.8).box(w, top - 0.12, d, 0, top / 2 - 0.06, 0, { c: 0.02 });
    b.paint(PAINT.steelDark, { rough: 0.5 }).box(w - 0.04, 0.05, d - 0.06, 0, top - 0.08, 0, { c: 0.01 });
    b.paint(PAINT.cloth, { rough: 0.5 }, 0.72).box(w - 0.06, 0.07, d - 0.16, 0, top - 0.03, 0.03, { c: 0.02 });
    b.paint(PAINT.black, { rough: 0.3 }).box(w * 0.4, 0.015, 0.1, -w * 0.15, top - 0.06, -d / 2 + 0.06, { rx: 0.2 });
  },
  bed: ({ b, w, d, top }) => {
    b.paint(PAINT.steel, ENAMEL);
    // its head is at +x
    for (const s of [-1, 1]) {
      const h = s > 0 ? 0.95 : 0.75;
      for (const z of [-1, 1]) b.cyl(0.018, 0.018, h, s * (w / 2 - 0.03), h / 2, z * (d / 2 - 0.04));
      b.pipe([s * (w / 2 - 0.03), h, -d / 2 + 0.04], [s * (w / 2 - 0.03), h, d / 2 - 0.04], 0.018);
      for (let i = 1; i < 6; i++)
        b.pipe([s * (w / 2 - 0.03), 0.4, -d / 2 + (d * i) / 6], [s * (w / 2 - 0.03), h, -d / 2 + (d * i) / 6], 0.007);
    }
    b.box(w - 0.08, 0.05, d - 0.08, 0, 0.36, 0);
    b.paint(PAINT.cloth, { rough: 0.95 }, 0.8).box(w - 0.12, 0.15, d - 0.08, 0, 0.46, 0, { c: 0.04 });
    b.paint(PAINT.cloth, { rough: 0.95 }, 1).box(0.34, 0.1, 0.56, w / 2 - 0.3, 0.58, 0, { c: 0.045 });
    // the cover is turned back, as if someone had just got up
    b.paint(PAINT.wallBlue, { rough: 0.95 }, 0.85);
    b.sheet(26, 16, (u, v) => {
      const x = -w / 2 + 0.05 + u * w * 0.62;
      const side = (v - 0.5) * 2;
      const over = Math.max(0, Math.abs(side) - 0.82) / 0.18;
      const wrinkle = 0.022 * Math.sin(u * 17 + v * 9) * Math.sin(v * 13 + u * 5);
      const back = u > 0.8 ? (u - 0.8) * 5 : 0;
      return [
        x - back * v * 0.35,
        top - 0.045 + wrinkle + back * 0.07 * Math.sin(back * 3) - over * 0.26,
        side * (d / 2 - 0.02) * (1 + over * 0.02),
      ];
    });
  },
  screen: ({ b, w, top, roll }) => {
    b.paint(PAINT.steel, STEEL);
    for (const s of [-1, 0, 1])
      b.cyl(0.013, 0.013, top, (s * w) / 2, top / 2, 0).box(0.03, 0.03, 0.42, (s * w) / 2, 0.02, 0);
    b.pipe([-w / 2, top, 0], [w / 2, top, 0], 0.011);
    b.paint(PAINT.cloth, { rough: 0.95 }, 0.95);
    for (const s of [-1, 1]) {
      const phase = roll(0, 5);
      b.sheet(44, 2, (u, v) => [
        s * (0.03 + u * (w / 2 - 0.06)),
        0.24 + v * (top - 0.27),
        0.028 * Math.sin(u * 34 + phase) * (1.15 - v * 0.6),
      ]);
    }
  },
  medicine: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.cloth, ENAMEL, 0.85).box(w, top * 0.45, d, 0, top * 0.225, 0, { c: 0.01 });
    b.box(w, 0.03, d, 0, top - 0.015, 0).box(w, top * 0.55, 0.015, 0, top * 0.72, d / 2 - 0.01);
    for (const s of [-1, 0, 1]) b.box(0.03, top * 0.55, d - 0.02, s * (w / 2 - 0.015), top * 0.72, 0);
    for (let j = 0; j < 3; j++) {
      const y = top * (0.45 + j * 0.18);
      b.paint(PAINT.cloth, ENAMEL, 0.85).box(w - 0.04, 0.012, d - 0.04, 0, y, 0);
      for (let i = 0; i < 14; i++) {
        if (roll() > 0.74) continue;
        const [r, h] = [roll(0.02, 0.04), roll(0.07, 0.19)];
        b.paint(
          [0x5a3a22, 0x3f5a52, PAINT.cloth, PAINT.wallBlue][Math.floor(roll(0, 4))],
          { rough: 0.12 },
          roll(0.6, 1),
        );
        b.cyl(r, r, h, -w / 2 + 0.1 + (i * (w - 0.2)) / 13, y + h / 2, roll(-0.1, 0.08), { seg: 8 });
      }
    }
  },
  stalls: ({ b, w, d, top, roll }) => {
    // three doors side by side; the last one is shut
    b.paint(PAINT.wallBlue, { rough: 0.6 }, 0.95);
    for (let i = 0; i <= 3; i++) b.box(0.05, top - 0.1, d, -w / 2 + 0.025 + ((w - 0.05) * i) / 3, top / 2 + 0.05, 0);
    b.box(w, 0.06, 0.05, 0, top - 0.03, -d / 2 + 0.025);
    for (let i = 0; i < 3; i++) {
      const cw = w / 3 - 0.06;
      b.push(-w / 2 + (w * i) / 3 + 0.05, 0, -d / 2 + 0.03, i === 2 ? 0 : roll(0.5, 1.2));
      b.paint(PAINT.wallCream, { rough: 0.55 }, 0.9).box(cw, top - 0.3, 0.03, cw / 2, top / 2 + 0.02, 0, { c: 0.004 });
      b.paint(PAINT.steelDark, STEEL)
        .box(0.05, 0.05, 0.05, cw - 0.07, 1, 0)
        .pop();
      b.paint(PAINT.cloth, { rough: 0.15 }, 1).box(0.3, 0.2, 0.62, -w / 2 + (w * (i + 0.5)) / 3, 0.1, 0.1, { c: 0.08 });
      b.box(0.34, 0.3, 0.16, -w / 2 + (w * (i + 0.5)) / 3, 0.62, d / 2 - 0.12, { c: 0.03 });
    }
  },
  basins: ({ b, w, d, top }) => {
    b.paint(PAINT.wallTile, { rough: 0.3 }, 0.9)
      .box(w, 0.2, d, 0, top - 0.1, 0, { c: 0.02 })
      .box(w - 0.1, top - 0.2, 0.1, 0, top / 2 - 0.1, d / 2 - 0.06);
    b.paint(PAINT.steelDark, { rough: 0.3, metal: 0.4 }).box(w - 0.12, 0.012, d - 0.14, 0, top + 0.002, -0.02);
    b.paint(PAINT.brass, STEEL, 1.1);
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / 4;
      b.pipe([x, top + 0.24, d / 2], [x, top + 0.26, d / 2 - 0.15], 0.013).pipe(
        [x, top + 0.26, d / 2 - 0.15],
        [x, top + 0.16, d / 2 - 0.17],
        0.012,
      );
      b.box(0.07, 0.015, 0.02, x, top + 0.3, d / 2 - 0.1);
    }
    // the mirror over it: old silver, black at the edges
    b.paint(0x6c7a86, { rough: 0.05, metal: 1 }).box(w - 0.1, 0.72, 0.012, 0, top + 0.78, d / 2 + 0.1);
    b.paint(PAINT.steel, STEEL)
      .box(w - 0.06, 0.02, 0.03, 0, top + 0.41, d / 2 + 0.1)
      .box(w - 0.06, 0.02, 0.03, 0, top + 1.15, d / 2 + 0.1);
  },
  piano: ({ b, w, d, top }) => {
    // the keys at -z, the lid propped open
    const body = new THREE.Shape();
    body.moveTo(-w / 2, -d / 2);
    body.lineTo(w / 2, -d / 2);
    body.lineTo(w / 2, d * 0.02);
    body.bezierCurveTo(w / 2, d * 0.28, w * 0.12, d * 0.16, w * 0.08, d * 0.36);
    body.bezierCurveTo(w * 0.04, d * 0.52, -w * 0.3, d * 0.52, -w * 0.44, d * 0.45);
    body.lineTo(-w / 2, d * 0.38);
    body.closePath();
    const flat = (h: number): THREE.BufferGeometry => {
      const made = new THREE.ExtrudeGeometry(body, { depth: h, bevelEnabled: false, curveSegments: 10 });
      made.rotateX(Math.PI / 2);
      made.computeVertexNormals();
      return made;
    };
    const gloss = { rough: 0.1 };
    b.paint(PAINT.black, gloss, 1.2).add(flat(0.3), 0, top - 0.02, 0);
    b.paint(PAINT.brass, STEEL, 0.8).add(flat(0.01).scale(0.94, 1, 0.92), 0, top - 0.012, 0.03);
    b.paint(PAINT.black, gloss, 1.2);
    b.push(-w / 2 + 0.02, top, 0, 0, 0, 0.72)
      .add(flat(0.02), w / 2, 0.02, 0)
      .pop();
    b.pipe([w * 0.36, top, -d * 0.05], [w * 0.12, top + 0.62, -d * 0.05], 0.012);
    b.box(w, 0.1, 0.24, 0, top - 0.24, -d / 2 - 0.02, { c: 0.01 });
    for (const [x, z] of [
      [-w * 0.4, -d * 0.36],
      [w * 0.4, -d * 0.36],
      [-w * 0.24, d * 0.34],
    ])
      b.cyl(0.05, 0.035, top - 0.3, x, (top - 0.3) / 2, z, { seg: 8 });
    b.box(0.3, 0.05, 0.05, 0, 0.12, -d * 0.36)
      .pipe([-0.08, 0.12, -d * 0.36], [-0.08, top - 0.3, -d * 0.3], 0.012)
      .pipe([0.08, 0.12, -d * 0.36], [0.08, top - 0.3, -d * 0.3], 0.012);
    b.paint(PAINT.cloth, { rough: 0.25 }).box(w - 0.18, 0.02, 0.15, 0, top - 0.18, -d / 2 - 0.05);
    b.paint(PAINT.black, gloss);
    for (let i = 0; i < 50; i++)
      if (![2, 6].includes(i % 7))
        b.box(0.013, 0.014, 0.09, -w / 2 + 0.11 + ((w - 0.22) * i) / 50, top - 0.163, -d / 2 - 0.02);
    b.box(w * 0.6, 0.26, 0.014, 0, top + 0.13, -d * 0.36, { rx: 0.25 });
    b.paint(PAINT.paper, { rough: 0.95 }, 0.95).box(0.44, 0.28, 0.006, -0.04, top + 0.15, -d * 0.36 - 0.016, {
      rx: 0.25,
    });
  },
  organ: ({ b, w, d, top }) => upright(b, w, d, top),
  upright: ({ b, w, d, top }) => upright(b, w, d, top),
  musicChairs: ({ b, w, roll }) => {
    for (let i = 0; i < 3; i++) b.at(-w / 2 + (w * (i + 0.5)) / 3, 0, 0, roll(-0.2, 0.2), () => schoolChair(b, roll));
  },
  stand,
  timpani: ({ b, w, top }) => {
    b.paint(PAINT.brass, { rough: 0.25, metal: 0.9 });
    b.lathe(
      [
        [0.001, 0.22],
        [0.16, 0.26],
        [0.32, 0.45],
        [w / 2 - 0.02, top - 0.05],
      ],
      0,
      0,
      0,
      20,
    );
    b.paint(PAINT.steel, STEEL).cyl(w / 2, w / 2, 0.05, 0, top - 0.04, 0, { seg: 20 });
    b.paint(PAINT.paper, { rough: 0.6 }, 0.85).cyl(w / 2 - 0.02, w / 2 - 0.02, 0.03, 0, top - 0.02, 0, { seg: 20 });
    b.paint(PAINT.steelDark, STEEL);
    for (let i = 0; i < 4; i++)
      b.pipe(
        [Math.cos(i * 1.57) * 0.36, top - 0.08, Math.sin(i * 1.57) * 0.36],
        [Math.cos(i * 1.57) * 0.3, 0, Math.sin(i * 1.57) * 0.3],
        0.013,
      );
  },
  books: p => books(p, false),
  booksWall: p => books(p, true),
  table: ({ b, w, d, top, roll, print }) => {
    b.paint(PAINT.desktop, { rough: 0.4, grain: 1 }, 0.88).box(w, 0.035, d, 0, top - 0.018, 0, { c: 0.01 });
    b.paint(PAINT.timberDark, WOOD, 1.2)
      .box(w - 0.14, 0.07, 0.025, 0, top - 0.07, -d / 2 + 0.07)
      .box(w - 0.14, 0.07, 0.025, 0, top - 0.07, d / 2 - 0.07);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b.box(0.055, top - 0.04, 0.055, x * (w / 2 - 0.07), top / 2 - 0.02, z * (d / 2 - 0.07), { c: 0.006 });
    print(`note${Math.floor(roll(0, 4))}`, roll(-0.3, 0.3), top + 0.002, roll(-0.1, 0.1), roll(0, 6), 0.21, {
      pitch: FLAT,
    });
    for (const s of [-1, 1]) {
      if (roll() < 0.25) continue;
      b.push(roll(-0.25, 0.25) * w, 0, s * (d / 2 + 0.02), s < 0 ? Math.PI + roll(-0.3, 0.3) : roll(-0.3, 0.3));
      schoolChair(b, roll);
      b.pop();
    }
  },
  easel: ({ b, top, roll }) => {
    b.paint(PAINT.timber, WOOD, 1.1);
    for (const s of [-1, 1]) b.pipe([s * 0.08, top, 0.02], [s * 0.27, 0, -0.18], 0.017, 4);
    b.pipe([0, top - 0.05, 0.03], [0, 0, 0.3], 0.016, 4).box(0.5, 0.03, 0.06, 0, 0.66, -0.13);
    const tall = roll(0.55, 0.75);
    b.paint(PAINT.paper, { rough: 0.95 }, 0.86).box(0.52, tall, 0.02, 0, 0.68 + tall / 2, -0.09, { rx: 0.11 });
    // a landscape that was given up half way
    b.paint(PAINT.wallBlue, { rough: 0.9 }, 0.55).box(0.44, tall * 0.3, 0.004, 0, 0.68 + tall * 0.68, -0.076, {
      rx: 0.11,
    });
    b.paint(PAINT.moss, { rough: 0.9 }, 0.6).box(0.44, tall * 0.2, 0.004, 0, 0.68 + tall * 0.38, -0.108, { rx: 0.11 });
  },
  busts,
  console: ({ b, w, d, top }) => {
    b.paint(PAINT.timberDark, WOOD, 1.1).box(w, top - 0.2, d - 0.1, 0, top / 2 - 0.1, 0.03, { c: 0.01 });
    b.paint(PAINT.steelDark, { rough: 0.45, metal: 0.5 }, 1.1).box(w - 0.06, 0.05, d - 0.06, 0, top - 0.15, 0, {
      rx: -0.16,
      c: 0.01,
    });
    for (let i = 0; i < 16; i++) {
      const x = -w / 2 + 0.18 + i * 0.1;
      b.paint(PAINT.black, { rough: 0.4 }).box(0.01, 0.004, 0.2, x, top - 0.145, -0.12, { rx: -0.16 });
      b.paint(i % 4 ? PAINT.cloth : PAINT.brass, { rough: 0.4 }, 0.8).box(
        0.024,
        0.024,
        0.04,
        x,
        top - 0.13,
        -0.2 + ((i * 7) % 5) * 0.035,
        { c: 0.005 },
      );
      for (let j = 0; j < 3; j++) b.cyl(0.011, 0.013, 0.022, x, top - 0.105 + j * 0.009, 0.05 + j * 0.055, { seg: 8 });
    }
    b.paint(PAINT.steelDark, STEEL).box(0.62, 0.36, 0.3, w / 2 - 0.4, top + 0.05, 0.16, { c: 0.01 });
    b.paint(PAINT.paper, { rough: 0.4 }, 0.8)
      .box(0.2, 0.1, 0.01, w / 2 - 0.52, top + 0.1, 0.005)
      .box(0.2, 0.1, 0.01, w / 2 - 0.27, top + 0.1, 0.005);
    // the microphone that every announcement was read into
    b.paint(PAINT.steel, STEEL).cyl(0.06, 0.07, 0.02, -0.3, top - 0.09, -0.1, { seg: 14 });
    b.cable(
      [
        [-0.3, top - 0.08, -0.1],
        [-0.3, top + 0.1, -0.09],
        [-0.29, top + 0.2, -0.14],
        [-0.28, top + 0.24, -0.2],
      ],
      0.008,
    );
    b.paint(PAINT.black, { rough: 0.7 }).ball(0.036, -0.28, top + 0.25, -0.22, { seg: 10 });
    b.at(0.35, 0, -d / 2 - 0.02, Math.PI + 0.4, () => undefined);
  },
  rack: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.steelDark, { rough: 0.5, metal: 0.5 }).box(w, top, d, 0, top / 2, 0, { c: 0.01 });
    for (let j = 0; j < 7; j++) {
      const y = 0.2 + j * 0.22;
      b.paint(PAINT.steel, { rough: 0.4, metal: 0.5 }, roll(0.3, 0.8)).box(w - 0.1, 0.19, 0.03, 0, y, -d / 2 - 0.005, {
        c: 0.004,
      });
      for (let i = 0; i < 6; i++)
        b.paint(PAINT.black, { rough: 0.4 }).cyl(
          0.017,
          0.02,
          0.03,
          -w / 2 + 0.16 + i * roll(0.12, 0.2),
          y - 0.02,
          -d / 2 - 0.03,
          { rx: FLAT, seg: 10 },
        );
    }
  },
  vault: ({ b, w, d, top }) => {
    const layers = Math.round((top - 0.15) / 0.2);
    for (let j = 0; j < layers; j++) {
      const k = 1 - (j / layers) * 0.3;
      b.paint(PAINT.desktop, WOOD, j % 2 ? 0.86 : 0.98).box(w * k, 0.19, d * (0.7 + 0.3 * k), 0, 0.1 + j * 0.2, 0, {
        c: 0.008,
        taper: 0.965,
      });
      b.paint(PAINT.black, { rough: 0.8 }).box(0.16, 0.045, d * (0.7 + 0.3 * k) + 0.004, 0, 0.12 + j * 0.2, 0);
    }
    b.paint(PAINT.cloth, { rough: 0.9 }, 0.72).box(w * 0.72, 0.16, d * 0.94, 0, top - 0.08, 0, { c: 0.055 });
  },
  mats: ({ b, w, d, top, roll }) => {
    for (let y = 0.05; y < top; y += 0.1) {
      b.paint(PAINT.cloth, { rough: 0.95 }, roll(0.55, 0.72)).box(
        w - 0.06,
        0.095,
        d - 0.06,
        roll(-0.03, 0.03),
        y,
        roll(-0.03, 0.03),
        { ry: roll(-0.025, 0.025), c: 0.03 },
      );
      for (const s of [-1, 1])
        b.paint(PAINT.timberDark, { rough: 0.9 }).box(0.16, 0.025, 0.03, s * w * 0.28, y, -d / 2 + 0.01);
    }
  },
  balls: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.steel, STEEL);
    for (const y of [0.2, top]) {
      for (const s of [-1, 1])
        b.pipe([-w / 2, y, (s * d) / 2], [w / 2, y, (s * d) / 2], 0.012).pipe(
          [(s * w) / 2, y, -d / 2],
          [(s * w) / 2, y, d / 2],
          0.012,
        );
    }
    for (let i = 0; i <= 8; i++)
      for (const s of [-1, 1])
        b.pipe([-w / 2 + (w * i) / 8, 0.2, (s * d) / 2], [-w / 2 + (w * i) / 8, top, (s * d) / 2], 0.005, 4);
    for (let i = 0; i <= 5; i++)
      for (const s of [-1, 1])
        b.pipe([(s * w) / 2, 0.2, -d / 2 + (d * i) / 5], [(s * w) / 2, top, -d / 2 + (d * i) / 5], 0.005, 4);
    legs(b, w / 2, d / 2, 0.2, 0.014);
    for (let i = 0; i < 15; i++) {
      b.paint(i % 3 ? PAINT.ball : PAINT.wallCream, { rough: 0.75 }, roll(0.7, 1));
      b.ball(0.12, ((i % 5) - 2) * (w / 5.4), 0.34 + Math.floor(i / 10) * 0.2, i % 2 ? d * 0.22 : -d * 0.2, {
        seg: 12,
      });
    }
  },
  chairCart: ({ b, w, d, top }) => {
    b.paint(PAINT.steelDark, STEEL).box(w, 0.06, d - 0.1, 0, 0.14, 0);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        b.cyl(0.05, 0.05, 0.04, x * (w / 2 - 0.15), 0.05, z * (d / 2 - 0.12), { rz: FLAT, seg: 10 });
    for (let i = 0; i < 20; i++) {
      const x = -w / 2 + 0.12 + (i * (w - 0.24)) / 19;
      b.paint(PAINT.steelGreen, { rough: 0.7 }, 0.75).box(0.022, 0.4, 0.4, x, top - 0.32, 0, { rz: 0.07, c: 0.008 });
      b.paint(PAINT.steel, STEEL)
        .pipe([x, 0.17, -0.19], [x + 0.02, top, -0.19], 0.009, 5)
        .pipe([x, 0.17, 0.19], [x + 0.02, top, 0.19], 0.009, 5);
    }
  },
  bench: ({ b, w, d, top }) => {
    b.paint(PAINT.desktop, WOOD, 0.9).box(w, 0.035, d, 0, top - 0.018, 0, { c: 0.01 });
    b.paint(PAINT.timberDark, WOOD);
    for (const s of [-1, 1]) b.box(0.05, top - 0.04, d - 0.06, s * (w / 2 - 0.25), top / 2 - 0.02, 0);
    b.box(w - 0.5, 0.06, 0.03, 0, top * 0.5, 0);
  },
  stageBox: ({ b, w, d, top }) => {
    // the headmaster's desk, pushed to the side under a cloth
    b.at(0, top / 2, 0, 0, () => {
      b.paint(PAINT.timberDark, { rough: 0.3, grain: 1 }, 1.2)
        .box(w, 0.86, d, 0, 0.43, 0, { c: 0.02 })
        .box(w + 0.05, 0.05, d + 0.05, 0, 0.88, 0, { c: 0.015 });
      b.paint(PAINT.brass, STEEL).cyl(0.13, 0.13, 0.015, 0, 0.5, -d / 2 - 0.006, { rx: FLAT, seg: 20 });
    });
  },
  statue: ({ b, w, d, top }) => {
    // a boy who reads as he walks, with firewood on his back
    b.paint(PAINT.stone, { rough: 0.95 })
      .box(w, 0.4, d, 0, 0.2, 0, { c: 0.03 })
      .box(w * 0.74, 0.72, d * 0.74, 0, 0.75, 0, { c: 0.03, taper: 0.9 });
    b.paint(PAINT.black, { rough: 0.5 }).box(0.34, 0.2, 0.01, 0, 0.8, -d * 0.355, { rx: -0.05 });
    b.push(0, 1.11, 0);
    b.paint(0x5c6660, { rough: 0.6, metal: 0.45 });
    const k = top - 1.11;
    b.box(0.09, 0.42 * k, 0.12, -0.07, 0.2 * k, -0.08, { rx: 0.22, c: 0.03 }).box(
      0.09,
      0.42 * k,
      0.12,
      0.07,
      0.2 * k,
      0.07,
      { rx: -0.25, c: 0.03 },
    );
    b.lathe(
      [
        [0.17, 0.3 * k],
        [0.15, 0.5 * k],
        [0.13, 0.62 * k],
        [0.15, 0.74 * k],
        [0.06, 0.8 * k],
      ],
      0,
      0,
      0,
      12,
    );
    b.ball(0.1, 0, 0.9 * k, -0.03, { seg: 12 }).ball(0.06, 0, 0.98 * k, 0.03, { seg: 8 });
    b.pipe([-0.15, 0.72 * k, 0], [-0.17, 0.55 * k, -0.08], 0.04).pipe(
      [-0.17, 0.55 * k, -0.08],
      [-0.05, 0.62 * k, -0.2],
      0.035,
    );
    b.pipe([0.15, 0.72 * k, 0], [0.17, 0.55 * k, -0.08], 0.04).pipe(
      [0.17, 0.55 * k, -0.08],
      [0.05, 0.62 * k, -0.2],
      0.035,
    );
    b.box(0.17, 0.02, 0.13, 0, 0.66 * k, -0.24, { rx: 0.5 });
    for (let i = 0; i < 12; i++)
      b.cyl(
        0.024,
        0.024,
        0.5,
        -0.12 + (i % 4) * 0.08,
        (0.62 + Math.floor(i / 4) * 0.05) * k,
        0.17 + Math.floor(i / 4) * 0.035,
        { rz: FLAT, seg: 6 },
      );
    b.pop();
  },
  platform: ({ b, w, d, top }) => {
    b.paint(PAINT.steel, ENAMEL, 0.9).box(w, 0.05, d - 0.4, 0, top - 0.025, -0.2, { c: 0.01 });
    for (const x of [-1, 1])
      for (const z of [-1, 0.45]) b.box(0.05, top, 0.05, x * (w / 2 - 0.05), top / 2, z * (d / 2 - 0.05));
    for (const s of [-1, 1])
      b.pipe(
        [-w / 2 + 0.05, 0.1, (s > 0 ? 0.45 : -1) * (d / 2 - 0.05)],
        [w / 2 - 0.05, top - 0.1, (s > 0 ? 0.45 : -1) * (d / 2 - 0.05)],
        0.014,
      );
    for (let i = 0; i < 3; i++) b.box(0.8, 0.03, 0.2, 0, (top * (i + 1)) / 4, d / 2 - 0.08 - i * 0.14);
    for (const s of [-1, 1]) b.pipe([s * 0.42, 0, d / 2], [s * 0.42, top + 0.7, 0.1], 0.016);
  },
  planter: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.stone, { rough: 0.95 }, 0.9);
    for (const s of [-1, 1])
      b.box(w, top - 0.12, 0.1, 0, top / 2 - 0.06, s * (d / 2 - 0.05), { c: 0.02 }).box(
        0.1,
        top - 0.12,
        d,
        s * (w / 2 - 0.05),
        top / 2 - 0.06,
        0,
        { c: 0.02 },
      );
    b.paint(PAINT.earth, { rough: 1 }, 0.4).box(w - 0.1, top - 0.2, d - 0.1, 0, top / 2 - 0.1, 0);
    for (let i = 0; i < 60; i++) {
      // dry stalks
      b.paint(i % 3 ? PAINT.leafDry : PAINT.moss, { rough: 1 }, roll(0.4, 0.8));
      const [x, z] = [roll(-0.46, 0.46) * w, roll(-0.36, 0.36) * d];
      b.pipe([x, top - 0.2, z], [x + roll(-0.12, 0.12), top + roll(-0.05, 0.4), z + roll(-0.12, 0.12)], 0.006, 3);
    }
  },
  barrier: ({ b, w, top }) => {
    b.paint(PAINT.steel, STEEL);
    for (const s of [-1, 1])
      b.pipe([s * (w / 2 - 0.1), top, 0], [s * (w / 2 - 0.1), 0, -0.18], 0.016).pipe(
        [s * (w / 2 - 0.1), top, 0],
        [s * (w / 2 - 0.1), 0, 0.18],
        0.016,
      );
    for (let i = 0; i < 9; i++)
      b.paint(i % 2 ? PAINT.black : PAINT.tape, { rough: 0.6 }, 0.9).box(
        w / 9 + 0.002,
        0.2,
        0.02,
        -w / 2 + (w * (i + 0.5)) / 9,
        top - 0.12,
        -0.03,
      );
    b.paint(PAINT.paper, { rough: 0.6 }, 0.8).box(w * 0.8, 0.14, 0.015, 0, top - 0.38, -0.07, { rx: -0.2 });
  },
  tarp: ({ b, w, d, top, roll }) => {
    b.paint(PAINT.sheetBlue, { rough: 0.45 }, 0.62);
    const bump = roll(0, 5);
    b.sheet(30, 24, (u, v) => {
      const [x, z] = [(u - 0.5) * 2, (v - 0.5) * 2];
      const edge = Math.max(Math.abs(x), Math.abs(z));
      const h = edge > 0.8 ? Math.max(0, 1 - (edge - 0.8) / 0.2) ** 0.6 : 1;
      const lumps = 0.86 + 0.1 * Math.sin(x * 4 + bump) * Math.cos(z * 3) + 0.05 * Math.sin(x * 13 + z * 9);
      return [x * w * 0.52, top * h * lumps * 0.95 + 0.01, z * d * 0.52];
    });
    b.paint(PAINT.straw, { rough: 1 }, 0.8);
    for (const s of [-0.3, 0.3])
      b.cable(
        [
          [s * w, 0.02, -d * 0.52],
          [s * w, top * 0.9, -d * 0.36],
          [s * w, top * 0.97, 0],
          [s * w, top * 0.9, d * 0.36],
          [s * w, 0.02, d * 0.52],
        ],
        0.014,
        20,
      );
    b.paint(PAINT.steelDark, STEEL);
    for (let i = 0; i < 3; i++)
      b.pipe([-w * 0.5 + i * 0.2, 0.05 + i * 0.05, -d * 0.62], [w * 0.62, 0.05 + i * 0.03, -d * 0.58], 0.024, 7);
  },
  tree,
  bikes: ({ b, w, d, roll }) => {
    b.paint(PAINT.steelDark, STEEL);
    for (const s of [-1, 1])
      b.pipe([s * w * 0.48, 0, d * 0.4], [s * w * 0.48, 2.1, d * 0.4], 0.04, 8).pipe(
        [s * w * 0.48, 2.1, d * 0.4],
        [s * w * 0.48, 2.25, -d * 0.7],
        0.03,
        8,
      );
    b.paint(PAINT.steel, { rough: 0.6, metal: 0.4 }, 0.6).box(w * 1.06, 0.03, d * 1.35, 0, 2.2, -d * 0.12, {
      rx: -0.09,
    });
    for (let i = 0; i < 3; i++) {
      b.push(-w * 0.32 + i * 0.5 + (i === 2 ? 0.9 : 0), 0, 0, FLAT, 0, i === 2 ? 0.16 : roll(0.03, 0.1));
      b.paint(PAINT.black, { rough: 0.8 });
      for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.3, 0.018, 5, 22), s * 0.52, 0.32, 0);
      b.paint([PAINT.sheetBlue, PAINT.steel, PAINT.moss][i], { rough: 0.35, metal: 0.4 }, 0.6);
      b.pipe([-0.52, 0.32, 0], [-0.4, 0.86, 0], 0.014)
        .pipe([-0.43, 0.72, 0], [0.12, 0.3, 0], 0.016)
        .pipe([0.12, 0.3, 0], [0.24, 0.82, 0], 0.014)
        .pipe([0.12, 0.3, 0], [0.52, 0.32, 0], 0.011)
        .pipe([0.52, 0.32, 0], [0.2, 0.68, 0], 0.01)
        .pipe([-0.42, 0.8, 0], [0.2, 0.68, 0], 0.013);
      b.paint(PAINT.black, { rough: 0.6 })
        .box(0.24, 0.05, 0.13, 0.26, 0.86, 0, { c: 0.02 })
        .pipe([-0.38, 0.95, -0.24], [-0.38, 0.95, 0.24], 0.012);
      b.paint(PAINT.steel, STEEL).box(0.24, 0.2, 0.3, -0.6, 0.82, 0, { taper: 1.15 }).pop();
    }
  },
  fence: ({ b, w, top }) => {
    // steel boards around what the wreckers have begun
    const n = Math.round(w / 0.5);
    for (let i = 0; i < n; i++)
      b.paint(PAINT.cloth, { rough: 0.5, metal: 0.2 }, i % 2 ? 0.62 : 0.72).box(
        w / n - 0.01,
        top,
        0.03,
        -w / 2 + (w * (i + 0.5)) / n,
        top / 2 + 0.05,
        i % 2 ? 0.02 : 0,
      );
    b.paint(PAINT.steelDark, STEEL)
      .pipe([-w / 2, top * 0.8, 0.06], [w / 2, top * 0.8, 0.06], 0.024)
      .pipe([-w / 2, top * 0.25, 0.06], [w / 2, top * 0.25, 0.06], 0.024);
    for (let i = 0; i <= 2; i++)
      b.pipe([-w / 2 + (w * i) / 2, 0, 0.07], [-w / 2 + (w * i) / 2, top + 0.25, 0.07], 0.024);
  },
  shrine: ({ b, top, roll }) => {
    b.paint(PAINT.stone, { rough: 0.95 }, 0.85)
      .box(1.1, 0.26, 1, 0, 0.13, 0, { c: 0.04 })
      .box(0.86, 0.3, 0.76, 0, 0.4, 0.02, { c: 0.03 });
    b.paint(PAINT.timber, { rough: 0.95, grain: 1 }, 0.72);
    b.push(0, 0.55, 0.04);
    b.box(0.62, 0.05, 0.56, 0, 0.025, 0, { c: 0.008 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.05, 0.62, 0.05, x * 0.25, 0.34, z * 0.2);
    b.box(0.46, 0.56, 0.02, 0, 0.33, 0.2);
    for (const s of [-1, 1]) b.box(0.02, 0.56, 0.4, s * 0.24, 0.33, 0);
    for (const s of [-1, 1]) b.box(0.21, 0.5, 0.02, s * 0.12, 0.32, -0.17, { ry: s * 0.12 });
    b.box(0.74, 0.04, 0.05, 0, 0.66, -0.2);
    // the roof: two slopes that turn up at the eaves
    b.paint(PAINT.timberDark, { rough: 0.95, grain: 1 }, 0.95);
    for (const s of [-1, 1])
      b.sheet(8, 6, (u, v) => [
        (u - 0.5) * 1.02,
        0.62 + 0.42 * (1 - v) ** 1.5 + 0.02 * Math.cos((u - 0.5) * 6),
        s * v * 0.48,
      ]).sheet(8, 6, (u, v) => [
        (u - 0.5) * 1.02,
        0.66 + 0.42 * (1 - v) ** 1.5 + 0.02 * Math.cos((u - 0.5) * 6),
        s * v * 0.5,
      ]);
    b.box(1.06, 0.07, 0.09, 0, 1.08, 0, { c: 0.015 });
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.03, 0.26, 0.035, s * 0.47, 1.18, 0, { rx: t * 0.7 });
    b.paint(PAINT.moss, { rough: 1 }, 0.55);
    for (let i = 0; i < 12; i++)
      b.ball(roll(0.03, 0.07), roll(-0.45, 0.45), 0.84 + roll(-0.1, 0.16), roll(-0.3, 0.3), { seg: 5 });
    b.pop();
    // cups for the water, a fallen vase
    b.paint(PAINT.cloth, { rough: 0.3 }, 0.9);
    for (const s of [-1, 1])
      b.cyl(0.035, 0.025, 0.06, s * 0.18, 0.58, -0.32).cyl(0.02, 0.045, 0.16, s * 0.34, 0.63, -0.3);
    b.paint(PAINT.straw, { rough: 1 }).cable(
      [
        [-0.36, top - 0.72, -0.2],
        [-0.15, top - 0.8, -0.24],
        [0.15, top - 0.8, -0.24],
        [0.36, top - 0.72, -0.2],
      ],
      0.026,
      16,
      6,
    );
  },
  weather: ({ b, w, top }) => {
    b.paint(PAINT.cloth, { rough: 0.85, grain: 0.6 }, 0.86);
    legs(b, w / 2 - 0.08, w / 2 - 0.08, top - 0.6, 0.028);
    for (const s of [-1, 1]) b.box(0.04, 0.56, w - 0.12, s * (w / 2 - 0.07), top - 0.34, 0);
    for (let i = 0; i < 9; i++)
      for (const s of [-1, 1])
        b.box(w - 0.18, 0.045, 0.012, 0, top - 0.58 + i * 0.06, s * (w / 2 - 0.07), { rx: s * 0.6 });
    b.box(w + 0.06, 0.04, w + 0.06, 0, top - 0.03, 0, { rx: 0.08, c: 0.01 });
  },
  shed: ({ b, w, d, top }) => {
    b.paint(PAINT.steelGreen, { rough: 0.6, metal: 0.25 }, 0.9).box(w, top - 0.1, d, 0, top / 2 - 0.05, 0, { c: 0.01 });
    for (let i = 0; i < 12; i++)
      b.paint(PAINT.steelGreen, { rough: 0.6, metal: 0.25 }, 0.75).box(
        0.02,
        top - 0.25,
        0.02,
        -w / 2 + (w * (i + 0.5)) / 12,
        top / 2 - 0.05,
        -d / 2 - 0.005,
      );
    b.paint(PAINT.rust, { rough: 0.9 }, 0.8).box(w + 0.16, 0.06, d + 0.2, 0, top - 0.05, 0, { rx: 0.05 });
    b.paint(PAINT.steelDark, STEEL).box(0.05, 0.2, 0.05, 0.1, 1.1, -d / 2 - 0.02);
  },
  stoneBench: ({ b, w, d, top }) => {
    b.paint(PAINT.stone, { rough: 0.95 }).box(w, 0.1, d, 0, top - 0.05, 0, { c: 0.02 });
    for (const s of [-1, 1]) b.box(0.18, top - 0.1, d - 0.1, s * (w / 2 - 0.25), top / 2 - 0.05, 0, { c: 0.02 });
  },
  burner: ({ b, w, top }) => {
    // the incinerator that no school may light any more
    b.paint(PAINT.stone, { rough: 0.95 }, 0.7).box(w, 1.05, w, 0, 0.525, 0, { c: 0.03 });
    b.paint(PAINT.rust, { rough: 0.8, metal: 0.4 }, 0.9)
      .box(0.5, 0.45, 0.04, 0, 0.62, -w / 2 - 0.01, { c: 0.01 })
      .cyl(0.13, 0.15, top + 0.6, 0.2, 1 + (top + 0.6) / 2, 0.1, { seg: 12 });
    b.add(new THREE.ConeGeometry(0.24, 0.14, 12), 0.2, top + 1.75, 0.1);
  },
};
function labTable(p: Piece, desk: boolean): void {
  const { b, w, d, top, roll, print } = p;
  b.paint(PAINT.black, { rough: 0.3 }, 1.7).box(w, 0.04, d, 0, top - 0.02, 0, { c: 0.008 });
  b.paint(PAINT.timber, WOOD, 0.95).box(w - 0.3, top - 0.14, d - 0.24, 0, top / 2 + 0.02, 0, { c: 0.006 });
  b.paint(PAINT.timberDark, WOOD).box(w - 0.34, 0.1, d - 0.3, 0, 0.05, 0);
  // the sink with its curved tap, and a pair of gas cocks
  b.paint(PAINT.cloth, { rough: 0.2 }, 0.55).box(0.34, 0.012, 0.28, 0, top + 0.003, 0);
  b.paint(PAINT.steel, STEEL).cable(
    [
      [0, top, 0.17],
      [0, top + 0.3, 0.17],
      [0, top + 0.36, 0.1],
      [0, top + 0.26, 0.03],
    ],
    0.012,
  );
  b.paint(PAINT.brass, STEEL);
  for (const s of [-1, 1])
    b.cyl(0.012, 0.018, 0.09, s * w * 0.3, top + 0.045, 0).box(0.07, 0.014, 0.014, s * w * 0.3, top + 0.08, 0);
  for (let i = 0; i < (desk ? 5 : 3); i++) {
    // glass that was never put away
    const [x, z, h, r] = [
      roll(-0.42, 0.42) * w,
      (roll() > 0.5 ? 1 : -1) * roll(0.2, 0.42) * d,
      roll(0.09, 0.2),
      roll(0.03, 0.055),
    ];
    b.paint(0x7f97a0, { rough: 0.06, metal: 0.15 }, 0.8);
    if (roll() > 0.5)
      b.lathe(
        [
          [r * 1.3, 0],
          [r * 1.3, 0.01],
          [r * 0.45, h * 0.75],
          [r * 0.45, h],
        ],
        x,
        top,
        z,
        10,
      );
    else b.cyl(r, r, h, x, top + h / 2, z, { seg: 10 });
  }
  print(`note${Math.floor(roll(0, 4))}`, w * 0.25, top + 0.002, d * 0.3, roll(0, 6), 0.2, { pitch: FLAT });
  if (desk) return;
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      // square stools, most of them pushed under
      if (roll() < 0.18) continue;
      b.push((s * w) / 4 + roll(-0.05, 0.05), 0, t * (d / 2 + roll(-0.12, 0.1)), roll(-0.5, 0.5));
      b.paint(PAINT.timber, WOOD, 1.1).box(0.28, 0.03, 0.28, 0, 0.44, 0, { c: 0.006 });
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.028, 0.43, 0.028, x * 0.115, 0.215, z * 0.115);
      b.box(0.22, 0.025, 0.02, 0, 0.18, 0.115).box(0.22, 0.025, 0.02, 0, 0.18, -0.115).pop();
    }
}

export function furnish(school: School, block: Block, index: number, b: Build, sheets: Sheets): void {
  const shape = SHAPES[block.look];
  if (!shape) throw new Error(`no shape for the furniture '${block.look}'`);
  const [x, z] = [(block.x0 + block.x1) / 2, (block.z0 + block.z1) / 2];
  const [along, across] = [block.x1 - block.x0, block.z1 - block.z0];
  const sideways = Math.abs(Math.sin(block.yaw)) > 0.72;
  const y = floorOf(block.level);
  const room = roomAt(school, block.level, x, z);
  b.room = room;
  b.push(x, y, z, block.yaw);
  const [sin, cos] = [Math.sin(block.yaw), Math.cos(block.yaw)];
  shape({
    b,
    w: sideways ? across : along,
    d: sideways ? along : across,
    top: block.top,
    roll: dice(index * 1.37 + 5),
    print: (name, px, py, pz, yaw, wide, o) => {
      sheets.room = room;
      sheets.hang(name, x + px * cos + pz * sin, y + py, z - px * sin + pz * cos, block.yaw + yaw, wide, o);
    },
  });
  b.pop();
}
