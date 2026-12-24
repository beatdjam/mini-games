// Where things stand. Forward is -z; x is 0 in the middle.
export const FIELD_HALF = 25; // the beach is this wide to each side (m)
export const GATE_Z = -236;
export const CHURCH_Z = -620; // the church is laid out around this z
export const CHURCH_HALF = 34; // the mech stays within this of the middle there (m)
export const HOME = { x: 0, z: CHURCH_Z + 9 }; // where the wounded lie

// The four lines of the beach. `need`: the pressure that breaks a part by ramming it. Only the wire is broken that
// way: the sea wall and the inner wall open to the sappers' charges, and the gate to the fortress's own shell.
export interface WallDef {
  z: number;
  height: number; // shots pass over this (m)
  charged: boolean; // the sappers have to set charges on it
  parts: { x0: number; x1: number; need: number }[];
}
export const WALLS: WallDef[] = [
  {
    z: -38,
    height: 2.2,
    charged: false,
    parts: [-25, -15, -5, 5, 15].map(x0 => ({ x0, x1: x0 + 10, need: 25 })),
  },
  {
    z: -82,
    height: 6,
    charged: true,
    parts: [
      { x0: -15, x1: -5, need: 60 },
      { x0: 6, x1: 16, need: 60 },
    ],
  },
  {
    z: -165,
    height: 7.4,
    charged: true,
    parts: [
      { x0: -19, x1: -9, need: 45 }, // thin, in front of a machine gun
      { x0: 8, x1: 18, need: 85 }, // out of its sight, but thick: the charges take longer
    ],
  },
  { z: GATE_Z, height: 16, charged: false, parts: [{ x0: -9, x1: 9, need: 999 }] },
];
// broken walls standing on the field between the lines (x, z)
export const RUINS: [number, number][] = [
  [-21, -104],
  [20, -112],
  [-22, -130],
  [22, -142],
];
