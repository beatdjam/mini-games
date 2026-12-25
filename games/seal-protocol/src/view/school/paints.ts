// The colours of the old building, as the eye sees them in daylight. Crimson is kept for the things of the shrine and
// for the haunting.
export const PAINT = {
  floorHall: 0xa07b52,
  floorClass: 0xb08a5c,
  floorGym: 0xc39a62,
  floorTiles: 0xa3a496,
  floorBare: 0x8f8e88,
  floorToilet: 0x9fb0ae,
  earth: 0xa1937c,
  boards: 0x8a6440, // the lower part of the walls
  wallWarm: 0xd6d1be,
  wallCream: 0xd9d0b0,
  wallGreen: 0x8fa08c,
  wallBlue: 0x9db0b4,
  wallTile: 0xcfd8d4,
  wallBare: 0xb3b1a8,
  outside: 0xb9b4a4,
  outsideLow: 0x7d7b74,
  blockWall: 0x9b9a94,
  ceiling: 0xdedbd0,
  slab: 0x8c8a84,
  sash: 0xc6c8bc, // window frames
  sashOld: 0x7e8a80,
  door: 0x9c7750,
  steel: 0x9aa0a2,
  steelDark: 0x4a5054,
  steelGreen: 0x5d6f64,
  desktop: 0xc79a63,
  timber: 0x8f6a44,
  timberDark: 0x573d28,
  rust: 0x6e4a34,
  black: 0x1b1d20,
  slate: 0x2f4a40, // a blackboard
  chalk: 0xe8e8e0,
  paper: 0xe9e6da,
  cloth: 0xd8dad6,
  clothDull: 0xa9aba4,
  curtain: 0xcac5b0,
  rubber: 0x2a2c2e,
  stone: 0x8d9089,
  moss: 0x5f6b4a,
  bark: 0x544a40,
  leaf: 0x4b5a3a,
  leafDry: 0x8d6c42,
  sheetBlue: 0x3f6a96, // a builder's tarpaulin
  tape: 0xd2c37c,
  cone: 0xb8b4a6,
  brass: 0xb59a56,
  bookRed: 0x5d2f2a,
  bookBlue: 0x31425a,
  bookGreen: 0x3f5141,
  bookBrown: 0x6b5a3c,
  ball: 0x8a5230,
  crimson: 0xb3261e,
  flame: 0xffc37a,
  tube: 0xe8fbf4,
  olive: 0x5a5d49, // the field cases of the unit
  straw: 0xc9b078,
  salt: 0xeef2f4,
  ooze: 0x08080c, // what the haunting leaves
} as const;
// the same colour for a canvas
export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
