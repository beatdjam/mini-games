// Where things stand. Forward is -z; x is 0 in the middle.
export const FIELD_HALF = 25; // the beach is this wide to each side (m)
export const GATE_Z = -236;
export const CHURCH_Z = -620; // the church is laid out around this z
export const CHURCH_HALF = 34; // the mech stays within this of the middle there (m)
export const HOME = { x: 0, z: CHURCH_Z + 9 }; // where the wounded lie

// The drill yard, far behind the lines
export const DRILL = {
  mechZ: -985,
  wallZ: -1026,
  wallId: 4, // the practice wall comes after the beach's four in the picture (view/world.ts)
  need: 40, // pressure that breaks it
  nestX: -13,
  nestZ: -1018,
  targets: [
    [-5, -1010],
    [0, -1013],
    [6, -1009],
  ] as [number, number][],
  cannonZ: -1070,
};
// where the mech may go: metres to each side, and from north to south
export const AREAS = {
  beach: { half: FIELD_HALF, north: -Infinity, south: Infinity },
  church: { half: CHURCH_HALF, north: CHURCH_Z - 46, south: CHURCH_Z + 4 },
  drill: { half: 16, north: -1050, south: -978 },
};

// The four lines of the beach. `need`: the pressure that breaks a part by ramming it. `opens`: what it takes
// before that: nothing for the wire, the sappers' charges for the sea wall and the inner wall (they open the hole
// themselves), and the fortress's own shell for the gate (it cracks it, and the charge goes through the crack).
export interface WallDef {
  z: number;
  height: number; // shots pass over this (m)
  opens: 'charge' | 'sappers' | 'shell';
  parts: { x0: number; x1: number; need: number }[];
}
export const WALLS: WallDef[] = [
  {
    z: -38,
    height: 2.2,
    opens: 'charge',
    parts: [-25, -15, -5, 5, 15].map(x0 => ({ x0, x1: x0 + 10, need: 25 })),
  },
  {
    z: -82,
    height: 6,
    opens: 'sappers',
    parts: [
      { x0: -15, x1: -5, need: 60 },
      { x0: 6, x1: 16, need: 60 },
    ],
  },
  {
    z: -165,
    height: 7.4,
    opens: 'sappers',
    parts: [
      { x0: -19, x1: -9, need: 45 }, // thin, in front of a machine gun
      { x0: 8, x1: 18, need: 85 }, // out of its sight, but thick: the charges take longer
    ],
  },
  { z: GATE_Z, height: 16, opens: 'shell', parts: [{ x0: -9, x1: 9, need: 60 }] },
];
// broken walls standing on the field between the lines (x, z)
export const RUINS: [number, number][] = [
  [-21, -104],
  [20, -112],
  [-22, -130],
  [22, -142],
];
