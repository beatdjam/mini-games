// The things of a dive, one function for each look, to be swapped one by one. A thing is written around its own place:
// it looks to -z, its back to +z, and `rest` says what it lies on.
import * as THREE from 'three';
import type { Build, Vec3 } from '../geo.ts';
import { rope } from './outside.ts';
import { PAINT } from './paints.ts';
import type { Sheets } from './prints.ts';

export interface Rest {
  y: number; // of the surface it lies on, over the floor (m)
  back: number; // from the spot to the middle of where it lies, or to the wall (m)
  wall: boolean; // there is a wall behind it, and nothing before it
  ceiling: number; // over the floor (m)
}
export interface PropPen {
  b: Build;
  glow: Build; // shines by itself
  s: Sheets; // prints with see-through edges
  rest: Rest;
  roll: (from?: number, to?: number) => number;
  // a print at a local place; yaw 0 looks to -z
  print: (name: string, at: Vec3, yaw: number, wide: number, o?: Parameters<Sheets['hang']>[6]) => void;
}
export type PropShape = (pen: PropPen) => void;

const FLAT = Math.PI / 2;
const BRASS = { rough: 0.3, metal: 0.85 };
const WOOD = { rough: 0.6, grain: 1 };

// ---- the marks that tell which anomaly it is
export const TRACES: Record<string, PropShape> = {
  // bare feet that come, stop, and turn round on the spot
  mikaeri: ({ print }) => {
    const steps: [number, number, number][] = [
      [-1.5, -0.1, 0],
      [-1.02, 0.09, 0.05],
      [-0.55, -0.08, 0.2],
      [-0.16, 0.1, 0.9],
      [0.02, -0.12, 1.9],
      [0.05, 0.12, 2.7],
      [-0.42, -0.42, 3.5],
      [-0.86, -0.3, 3.3],
    ];
    steps.forEach(([x, z, turn], i) =>
      print(i % 2 ? 'foot-left' : 'foot-right', [x, 0.008 + i * 0.0005, z - 0.35], FLAT + turn, 0.13, { pitch: FLAT }),
    );
  },
  // a cupboard nailed up from within, and ears drawn all over it
  yobigoe: ({ b, rest, roll, print }) => {
    const z = rest.back;
    b.paint(PAINT.timberDark, WOOD, 1.2).box(1, 1.98, 0.05, 0, 0.99, z - 0.03, { c: 0.008 });
    b.paint(PAINT.timber, WOOD).box(0.86, 1.84, 0.02, 0, 0.99, z - 0.06);
    b.paint(PAINT.desktop, { rough: 0.9, grain: 1 }, 0.8);
    for (const y of [0.45, 0.95, 1.5])
      b.box(1.24, 0.13, 0.024, roll(-0.05, 0.05), y, z - 0.085, { rz: roll(-0.16, 0.16) });
    b.paint(PAINT.steelDark, { rough: 0.5, metal: 0.7 });
    for (const y of [0.45, 0.95, 1.5])
      for (const s of [-1, 1]) b.cyl(0.008, 0.008, 0.01, s * 0.5, y, z - 0.1, { rx: FLAT, seg: 5 });
    print('ears', [0, 1.18, z - 0.1], 0, 0.95);
    print('ears', [0.92, 1.3, z - 0.012], 0, 0.6, { roll: 0.8 });
    print('ears', [-0.95, 0.9, z - 0.012], 0, 0.55, { roll: -1 });
  },
  // a bulb burnt black to the core, soot on the wall behind it
  hikui: ({ b, rest, print }) => {
    const z = rest.back - 0.3;
    b.paint(PAINT.black, { rough: 0.7 }).cable(
      [
        [0, rest.ceiling, z],
        [0.01, 2.6, z],
        [0, 2.02, z],
      ],
      0.007,
      8,
    );
    b.cyl(0.02, 0.024, 0.07, 0, 1.99, z, { seg: 10 });
    b.paint(PAINT.black, { rough: 0.2 }, 0.5).lathe(
      [
        [0.001, -0.16],
        [0.045, -0.14],
        [0.06, -0.09],
        [0.035, -0.03],
        [0.02, 0],
      ],
      0,
      1.96,
      z,
      14,
    );
    print('scorch', [0, 1.95, rest.back - 0.01], 0, 1.25);
    print('scorch', [0.02, 0.006, z - 0.1], 0, 0.7, { pitch: FLAT });
  },
};
// ---- the four relics
export const RELICS: Record<string, PropShape> = {
  comb: ({ b, rest }) => {
    b.push(0, rest.y + 0.012, rest.back, 0.4).paint(PAINT.timberDark, { rough: 0.25, grain: 1 }, 1.6);
    b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 20, 1, false, 0, Math.PI).rotateY(-FLAT), 0, 0, 0.0);
    for (let i = 0; i < 17; i++) b.box(0.0045, 0.008, 0.045, -0.066 + i * 0.00825, 0, -0.022);
    b.paint(PAINT.crimson, { rough: 0.4 }).ball(0.008, -0.02, 0.007, 0.035).ball(0.008, 0.02, 0.007, 0.035).pop();
  },
  watch: ({ b, rest }) => {
    b.push(0, rest.y + 0.012, rest.back, -0.3)
      .paint(PAINT.brass, BRASS, 1.15)
      .cyl(0.034, 0.034, 0.016, 0, 0, 0, { seg: 24 })
      .box(0.01, 0.01, 0.016, 0, 0, 0.042);
    b.add(new THREE.TorusGeometry(0.012, 0.0025, 6, 14).rotateX(FLAT), 0, 0, 0.056);
    b.paint(PAINT.paper, { rough: 0.3 }).cyl(0.028, 0.028, 0.002, 0, 0.009, 0, { seg: 24 });
    b.paint(PAINT.black, { rough: 0.5 })
      .box(0.002, 0.002, 0.022, 0, 0.011, 0.01)
      .box(0.002, 0.002, 0.016, 0.006, 0.011, -0.005, { ry: 1.1 });
    b.paint(PAINT.brass, BRASS)
      .cable(
        [
          [0, 0, 0.065],
          [0.05, 0, 0.09],
          [0.1, 0, 0.04],
          [0.13, 0, 0.08],
          [0.18, 0, 0.05],
        ],
        0.003,
        26,
        4,
      )
      .pop();
  },
  charm: ({ b, rest }) => {
    b.push(0, rest.y + 0.012, rest.back, 0.2)
      .paint(PAINT.crimson, { rough: 0.9, grain: 0.4 }, 0.9)
      .box(0.055, 0.014, 0.085, 0, 0, 0, { c: 0.005 });
    b.paint(PAINT.brass, BRASS).box(0.022, 0.002, 0.05, 0, 0.0085, -0.006);
    b.paint(PAINT.paper, { rough: 0.9 })
      .cable(
        [
          [0, 0, 0.042],
          [-0.02, 0.004, 0.07],
          [0, 0.004, 0.1],
          [0.02, 0.004, 0.07],
          [0, 0, 0.042],
        ],
        0.0035,
        18,
        5,
      )
      .pop();
  },
  badge: ({ b, rest }) => {
    b.push(0, rest.y + 0.006, rest.back, 0.5).paint(PAINT.brass, BRASS, 1.2);
    for (let i = 0; i < 5; i++)
      b.box(0.016, 0.006, 0.034, Math.sin(i * 1.257) * 0.016, 0, Math.cos(i * 1.257) * 0.016, {
        ry: i * 1.257,
        c: 0.003,
      });
    b.cyl(0.011, 0.012, 0.012, 0, 0, 0, { seg: 12 });
    b.paint(PAINT.sheetBlue, { rough: 0.9 }, 0.4).box(0.13, 0.004, 0.1, 0, -0.005, 0, { ry: 0.3 }).pop();
  },
};
// ---- supplies: a field pouch or a box of rounds, by what is in it
const roundsBox =
  (color: number): PropShape =>
  ({ b, rest }) => {
    b.push(0, rest.y, rest.back, 0.25)
      .paint(PAINT.olive, { rough: 0.7 })
      .box(0.22, 0.11, 0.14, 0, 0.055, 0, { c: 0.01 });
    b.paint(color, { rough: 0.8 }, 0.95).box(0.224, 0.035, 0.144, 0, 0.06, 0);
    b.paint(PAINT.steelDark, { rough: 0.5, metal: 0.6 }).box(0.05, 0.02, 0.01, 0, 0.09, -0.073).pop();
  };
export const SUPPLIES: Record<string, PropShape> = {
  ball: roundsBox(PAINT.brass),
  salt: roundsBox(PAINT.salt),
  iron: roundsBox(PAINT.steelDark),
  paper: roundsBox(PAINT.crimson),
  bandage: ({ b, rest }) => {
    b.push(0, rest.y, rest.back, -0.2)
      .paint(PAINT.cloth, { rough: 0.95 })
      .cyl(0.036, 0.036, 0.07, -0.045, 0.036, 0, { rz: FLAT, seg: 14 })
      .cyl(0.036, 0.036, 0.07, 0.045, 0.036, 0.01, { rz: FLAT, seg: 14 });
    b.box(0.09, 0.004, 0.16, 0.05, 0.004, -0.09).pop();
  },
};
// ---- what may be carried home: a few shapes that share the names of the rules
const LOOTS: PropShape[] = [
  // a doll without a face
  ({ b, rest }) => {
    b.push(0, rest.y, rest.back, 0.2)
      .paint(PAINT.curtain, { rough: 0.95 }, 0.95)
      .lathe(
        [
          [0.05, 0],
          [0.045, 0.06],
          [0.022, 0.13],
          [0.012, 0.145],
        ],
        0,
        0,
        0,
        12,
      )
      .ball(0.032, 0, 0.17, 0, { seg: 12 });
    b.paint(PAINT.black, { rough: 0.6 }, 1.2)
      .add(new THREE.SphereGeometry(0.034, 12, 8, 0, 6.3, 0, 1.7), 0, 0.173, 0.004)
      .pop();
  },
  // a tied bundle of letters
  ({ b, rest, roll }) => {
    b.push(0, rest.y, rest.back, 0.4).paint(PAINT.paper, { rough: 0.95 }, 0.85);
    for (let i = 0; i < 6; i++) b.box(0.17, 0.006, 0.115, 0, 0.004 + i * 0.0065, 0, { ry: roll(-0.05, 0.05) });
    b.paint(PAINT.straw, { rough: 1 })
      .box(0.176, 0.043, 0.006, 0, 0.021, 0)
      .box(0.006, 0.043, 0.122, 0, 0.021, 0)
      .pop();
  },
  // a hand mirror, face down
  ({ b, rest }) => {
    b.push(0, rest.y + 0.008, rest.back, -0.5)
      .paint(PAINT.timberDark, { rough: 0.2, grain: 1 }, 1.5)
      .cyl(0.058, 0.058, 0.012, 0, 0, 0, { seg: 24 })
      .box(0.022, 0.011, 0.12, 0, 0, -0.11, { c: 0.004 });
    b.paint(PAINT.brass, BRASS)
      .add(new THREE.TorusGeometry(0.036, 0.002, 5, 24).rotateX(FLAT), 0, 0.006, 0)
      .pop();
  },
  // a small bell on a cord
  ({ b, rest }) => {
    b.push(0, rest.y, rest.back)
      .paint(PAINT.brass, BRASS, 1.1)
      .lathe(
        [
          [0.03, 0],
          [0.031, 0.012],
          [0.022, 0.05],
          [0.006, 0.062],
        ],
        0,
        0,
        0,
        16,
      );
    b.paint(PAINT.crimson, { rough: 0.9 })
      .cable(
        [
          [0, 0.06, 0],
          [0.03, 0.05, -0.03],
          [0.07, 0.005, -0.05],
          [0.12, 0.005, -0.02],
        ],
        0.004,
        16,
        5,
      )
      .pop();
  },
];
export const lootShape = (what: string): PropShape =>
  LOOTS[[...what].reduce((sum, c) => sum + c.charCodeAt(0), 0) % LOOTS.length];

export const paperShape: PropShape = ({ rest, roll, print, b }) => {
  const name = `note${Math.floor(roll(0, 4))}`;
  if (rest.wall) {
    print(name, [0, 1.5, rest.back - 0.012], 0, 0.24, { lift: 0.03, roll: roll(-0.06, 0.06) });
    return;
  }
  b.push(0, rest.y, rest.back, Math.PI + roll(-0.25, 0.25))
    .paint(PAINT.timberDark, { rough: 0.8 })
    .box(0.25, 0.008, 0.33, 0, 0.004, 0, { c: 0.003 })
    .pop();
  print(name, [0, rest.y + 0.011, rest.back], Math.PI + roll(-0.2, 0.2), 0.22, { pitch: FLAT });
};
// a plate with two rockers; its small lamp can be found in the dark
export const switchShape: PropShape = ({ b, glow, rest }) => {
  const z = rest.back - 0.01;
  b.paint(PAINT.wallCream, { rough: 0.4 }).box(0.075, 0.125, 0.014, 0, 1.22, z, { c: 0.004 });
  b.paint(PAINT.cloth, { rough: 0.35 })
    .box(0.03, 0.042, 0.014, 0, 1.246, z - 0.008, { rx: 0.14 })
    .box(0.03, 0.042, 0.014, 0, 1.194, z - 0.008, { rx: 0.14 });
  glow.paint(PAINT.tube, {}, 0.5).box(0.006, 0.004, 0.003, 0, 1.22, z - 0.009);
};

// one leaf of the back gate, from its hinge at x = 0 towards +x
export const BACK_LEAF = 1.24; // m
export const backLeafShape: PropShape = ({ b, print }) => {
  b.paint(PAINT.rust, { rough: 0.7, metal: 0.4 }, 0.5).box(BACK_LEAF - 0.02, 2, 0.03, BACK_LEAF / 2, 1.08, 0, {
    c: 0.006,
  });
  b.paint(PAINT.steelDark, { rough: 0.5, metal: 0.6 });
  for (const y of [0.25, 1.08, 1.9]) b.box(BACK_LEAF - 0.06, 0.07, 0.055, BACK_LEAF / 2, y, 0);
  b.box(0.04, 0.2, 0.1, BACK_LEAF - 0.1, 1.15, 0);
  for (const s of [-1, 1]) print('talisman', [BACK_LEAF * 0.6, 1.5, s * 0.032], s < 0 ? 0 : Math.PI, 0.12);
};

// The altar: everything comes out of one folding field case. Its front (-z) looks at the one who chants.
export const altarShape: PropShape = ({ b, glow, print }) => {
  const steel = { rough: 0.45, metal: 0.6 };
  // the case, opened into a table on crossed legs
  b.paint(PAINT.steelDark, steel);
  for (const s of [-1, 1])
    b.pipe([s * 0.46, 0.02, -0.2], [s * 0.46, 0.62, 0.2], 0.013).pipe(
      [s * 0.46, 0.02, 0.2],
      [s * 0.46, 0.62, -0.2],
      0.013,
    );
  b.paint(PAINT.olive, { rough: 0.75 })
    .box(1.06, 0.07, 0.5, 0, 0.65, 0, { c: 0.012 })
    .box(1.06, 0.34, 0.035, 0, 0.87, 0.255, { rx: -0.12, c: 0.01 });
  b.paint(PAINT.steelDark, steel);
  for (const s of [-1, 1]) b.box(0.06, 0.05, 0.02, s * 0.36, 0.65, -0.255).box(0.04, 0.09, 0.05, s * 0.5, 0.68, 0.24);
  b.paint(PAINT.cloth, { rough: 0.95 }, 1.1)
    .box(0.8, 0.006, 0.44, 0, 0.689, -0.02)
    .box(0.8, 0.3, 0.005, 0, 0.545, -0.262);
  b.paint(PAINT.crimson, { rough: 0.9 }).box(0.8, 0.02, 0.006, 0, 0.42, -0.264);
  // the stand for the relic, salt in two dishes, water, two candles
  b.paint(PAINT.desktop, WOOD, 1.05)
    .box(0.2, 0.012, 0.2, 0, 0.8, -0.02, { c: 0.004 })
    .box(0.13, 0.1, 0.13, 0, 0.745, -0.02);
  for (const s of [-1, 1]) {
    b.paint(PAINT.cloth, { rough: 0.3 }).cyl(0.05, 0.03, 0.018, s * 0.2, 0.702, -0.12, { seg: 16 });
    b.paint(PAINT.salt, { rough: 0.9 }).add(new THREE.ConeGeometry(0.036, 0.06, 12), s * 0.2, 0.738, -0.12);
    b.paint(PAINT.brass, BRASS).lathe(
      [
        [0.045, 0],
        [0.012, 0.02],
        [0.01, 0.12],
        [0.03, 0.14],
        [0.03, 0.146],
      ],
      s * 0.36,
      0.69,
      0,
      14,
    );
    b.paint(PAINT.paper, { rough: 0.5 }).cyl(0.014, 0.015, 0.13, s * 0.36, 0.9, 0, { seg: 10 });
    glow.paint(PAINT.flame, {}, 5).add(new THREE.SphereGeometry(0.011, 8, 8).scale(1, 2.6, 1), s * 0.36, 0.998, 0);
  }
  // four telescopic poles around it, and the rope with its paper strips
  const R = 1.05;
  b.paint(PAINT.steelDark, steel);
  for (const [x, z] of [
    [-R, -R],
    [R, -R],
    [R, R],
    [-R, R],
  ]) {
    b.pipe([x, 0, z], [x, 1.5, z], 0.013, 7).pipe([x, 1.0, z], [x, 1.04, z], 0.02, 7);
    for (let i = 0; i < 3; i++)
      b.pipe([x, 0.2, z], [x + Math.cos(i * 2.09) * 0.17, 0.01, z + Math.sin(i * 2.09) * 0.17], 0.008, 5);
  }
  rope(b, [-R, 1.44, R], [R, 1.44, R], 0.16, 0.026, 5);
  rope(b, [-R, 1.44, -R], [-R, 1.44, R], 0.16, 0.026, 5);
  rope(b, [R, 1.44, R], [R, 1.44, -R], 0.16, 0.026, 5);
  // (the front stays open: only a low rope of paper on the ground)
  for (const s of [-1, 1]) print('talisman', [s * R, 1.18, -R - 0.02], 0, 0.1);
  print('talisman', [0, 0.9, 0.225], 0, 0.11);
};
