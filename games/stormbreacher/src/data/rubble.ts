// The rubble a broken prop or target leaves (SB-2412, 仮): one shape per material, built in a 1 m footprint and scaled
// to the object it replaces, and a scorched ring on the ground below. Every length and turn here is provisional and is
// turned from the shots; the shapes themselves are built in view/outdoor.ts.
import type { PropKind, TargetKind } from './types.ts';

export type RubbleMaterial = 'concrete' | 'iron' | 'wood';
export type RubbleShade = 'base' | 'dark' | 'light' | 'steel';

export interface RubblePiece {
  w: number; // the piece's width (m)
  h: number; // its height (m)
  d: number; // its depth (m)
  x: number; // where its middle sits in the 1 m footprint (m)
  y: number;
  z: number;
  turnY: number; // how far it is turned about up (rad)
  turnZ: number; // how far it leans about z (rad)
  cut: number; // how far a concrete chunk is chamfered (m; 0 draws a plain box)
  shade: RubbleShade; // which colour of RUBBLE_COLOR it takes
}

// How much of the object's footprint the rubble covers, and the pieces of each material. The pieces overlap across most
// of the 1 m footprint and rise to a low mound, so an object's foot reads as its own debris rather than a few planks.
export const RUBBLE_DETAIL = {
  spread: 0.95, // the rubble's width and depth as a share of the broken object's own (the pieces fill most of its foot)
  concrete: {
    pieces: [
      // broken slabs lying flat, with another tipped over them
      { w: 0.58, h: 0.12, d: 0.5, x: -0.1, y: 0.06, z: 0.05, turnY: 0.35, turnZ: 0.03, cut: 0.03, shade: 'base' },
      { w: 0.5, h: 0.1, d: 0.44, x: 0.16, y: 0.08, z: -0.12, turnY: -0.5, turnZ: -0.1, cut: 0.02, shade: 'dark' },
      { w: 0.46, h: 0.09, d: 0.4, x: -0.18, y: 0.12, z: -0.22, turnY: 0.9, turnZ: 0.12, cut: 0.02, shade: 'light' },
      // the larger chunks of the wall, stacked to a low crown
      { w: 0.34, h: 0.26, d: 0.3, x: -0.14, y: 0.2, z: 0.1, turnY: 0.6, turnZ: 0.14, cut: 0.05, shade: 'base' },
      { w: 0.3, h: 0.22, d: 0.28, x: 0.2, y: 0.16, z: 0.16, turnY: -0.25, turnZ: -0.18, cut: 0.04, shade: 'light' },
      { w: 0.26, h: 0.3, d: 0.24, x: 0.02, y: 0.2, z: -0.02, turnY: 0.15, turnZ: 0.2, cut: 0.04, shade: 'dark' },
      { w: 0.22, h: 0.18, d: 0.2, x: -0.3, y: 0.12, z: -0.28, turnY: 1, turnZ: 0.2, cut: 0.03, shade: 'base' },
      { w: 0.2, h: 0.14, d: 0.18, x: 0.3, y: 0.09, z: -0.3, turnY: -0.7, turnZ: -0.12, cut: 0.03, shade: 'light' },
      // the smaller chips along the edge
      { w: 0.16, h: 0.12, d: 0.15, x: 0.32, y: 0.07, z: 0.3, turnY: 0.4, turnZ: -0.12, cut: 0.02, shade: 'dark' },
      { w: 0.14, h: 0.1, d: 0.14, x: -0.34, y: 0.06, z: 0.3, turnY: -0.4, turnZ: 0.22, cut: 0.02, shade: 'base' },
      { w: 0.12, h: 0.16, d: 0.12, x: 0.04, y: 0.1, z: 0.34, turnY: 0.8, turnZ: 0.18, cut: 0.02, shade: 'light' },
      { w: 0.12, h: 0.13, d: 0.12, x: -0.04, y: 0.09, z: -0.34, turnY: -0.9, turnZ: -0.16, cut: 0.02, shade: 'dark' },
      // the reinforcing bars left standing in the pile
      { w: 0.025, h: 0.34, d: 0.025, x: -0.18, y: 0.2, z: 0.02, turnY: 0.3, turnZ: 0.55, cut: 0, shade: 'steel' },
      { w: 0.025, h: 0.3, d: 0.025, x: 0.1, y: 0.18, z: -0.22, turnY: -0.6, turnZ: -0.7, cut: 0, shade: 'steel' },
    ] satisfies RubblePiece[],
  },
  iron: {
    pieces: [
      // bent frame beams crossing on the ground
      { w: 0.62, h: 0.08, d: 0.08, x: -0.08, y: 0.06, z: 0.12, turnY: 0.25, turnZ: 0.03, cut: 0, shade: 'base' },
      { w: 0.56, h: 0.07, d: 0.07, x: 0.06, y: 0.12, z: 0.2, turnY: -0.4, turnZ: 0.05, cut: 0, shade: 'base' },
      { w: 0.5, h: 0.06, d: 0.06, x: 0.12, y: 0.2, z: -0.08, turnY: 0.7, turnZ: 0.35, cut: 0, shade: 'dark' },
      { w: 0.44, h: 0.05, d: 0.05, x: -0.18, y: 0.28, z: 0.02, turnY: -0.7, turnZ: -0.4, cut: 0, shade: 'steel' },
      // the upright stubs of the frame
      { w: 0.08, h: 0.34, d: 0.08, x: -0.3, y: 0.17, z: -0.22, turnY: 0.2, turnZ: 0.2, cut: 0, shade: 'dark' },
      { w: 0.07, h: 0.28, d: 0.07, x: 0.28, y: 0.14, z: -0.18, turnY: -0.3, turnZ: -0.25, cut: 0, shade: 'base' },
      // torn plates, leaning and flat
      { w: 0.34, h: 0.05, d: 0.3, x: 0.16, y: 0.1, z: 0.14, turnY: -0.45, turnZ: -0.25, cut: 0, shade: 'light' },
      { w: 0.3, h: 0.04, d: 0.26, x: -0.14, y: 0.16, z: 0.22, turnY: 0.6, turnZ: 0.3, cut: 0, shade: 'dark' },
      { w: 0.28, h: 0.05, d: 0.22, x: -0.18, y: 0.08, z: -0.2, turnY: 0.35, turnZ: -0.15, cut: 0, shade: 'base' },
      { w: 0.24, h: 0.04, d: 0.2, x: 0.22, y: 0.22, z: -0.02, turnY: -0.8, turnZ: -0.4, cut: 0, shade: 'light' },
      // rods and a torn angle thrown clear
      { w: 0.04, h: 0.3, d: 0.04, x: 0.02, y: 0.15, z: -0.3, turnY: 0.4, turnZ: -0.5, cut: 0, shade: 'steel' },
      { w: 0.035, h: 0.26, d: 0.035, x: 0.3, y: 0.13, z: 0.28, turnY: -0.6, turnZ: 0.6, cut: 0, shade: 'steel' },
      { w: 0.3, h: 0.05, d: 0.2, x: 0.02, y: 0.12, z: 0.34, turnY: 0.2, turnZ: 0.1, cut: 0, shade: 'light' },
      { w: 0.18, h: 0.12, d: 0.16, x: -0.02, y: 0.06, z: -0.34, turnY: 0.9, turnZ: 0.12, cut: 0, shade: 'dark' },
    ] satisfies RubblePiece[],
  },
  wood: {
    pieces: [
      // broken boards, the middle ones leaning on the heap
      { w: 0.6, h: 0.05, d: 0.16, x: -0.05, y: 0.05, z: 0.1, turnY: 0.15, turnZ: 0.04, cut: 0, shade: 'base' },
      { w: 0.56, h: 0.05, d: 0.14, x: 0.1, y: 0.1, z: 0.18, turnY: -0.3, turnZ: -0.05, cut: 0, shade: 'dark' },
      { w: 0.5, h: 0.05, d: 0.13, x: -0.12, y: 0.16, z: -0.05, turnY: 0.5, turnZ: 0.18, cut: 0, shade: 'base' },
      { w: 0.46, h: 0.05, d: 0.12, x: 0.14, y: 0.22, z: -0.2, turnY: -0.6, turnZ: -0.18, cut: 0, shade: 'dark' },
      { w: 0.42, h: 0.05, d: 0.11, x: -0.2, y: 0.28, z: -0.26, turnY: 0.25, turnZ: 0.35, cut: 0, shade: 'base' },
      { w: 0.38, h: 0.04, d: 0.1, x: 0.22, y: 0.08, z: 0.3, turnY: -0.8, turnZ: -0.08, cut: 0, shade: 'dark' },
      { w: 0.34, h: 0.04, d: 0.1, x: -0.28, y: 0.1, z: 0.28, turnY: 1, turnZ: 0.06, cut: 0, shade: 'base' },
      { w: 0.32, h: 0.04, d: 0.09, x: 0.3, y: 0.15, z: 0.05, turnY: 0.4, turnZ: -0.12, cut: 0, shade: 'dark' },
      { w: 0.3, h: 0.04, d: 0.09, x: -0.3, y: 0.2, z: 0.1, turnY: -0.5, turnZ: 0.14, cut: 0, shade: 'base' },
      { w: 0.28, h: 0.04, d: 0.08, x: 0.06, y: 0.12, z: 0.36, turnY: 0.7, turnZ: 0.1, cut: 0, shade: 'dark' },
      { w: 0.26, h: 0.04, d: 0.08, x: -0.05, y: 0.2, z: 0.38, turnY: -0.3, turnZ: -0.06, cut: 0, shade: 'base' },
      { w: 0.24, h: 0.04, d: 0.08, x: 0.3, y: 0.26, z: 0.22, turnY: 0.9, turnZ: 0.22, cut: 0, shade: 'dark' },
      // the broken sides of a crate at the heap's edge
      { w: 0.22, h: 0.16, d: 0.04, x: -0.1, y: 0.08, z: -0.38, turnY: 0.2, turnZ: 0.1, cut: 0, shade: 'base' },
      { w: 0.2, h: 0.1, d: 0.04, x: 0.12, y: 0.06, z: -0.35, turnY: -0.4, turnZ: -0.12, cut: 0, shade: 'dark' },
    ] satisfies RubblePiece[],
  },
} as const;

// The burnt ring under a broken prop or target.
export const SCORCH_DETAIL = {
  share: 0.8, // its radius as a share of the object's wider side
  y: 0.02, // how far it stands above the ground it lies on (m)
  opacity: 0.9, // how dark it reads over the sand
};

// Which rubble a prop kind leaves, or null for the kinds that are never broken.
export const RUBBLE_OF: Record<PropKind, RubbleMaterial | null> = {
  tile: null,
  hedgehog: 'iron',
  block: 'concrete',
  bunker: 'concrete',
  seawall: 'concrete',
  cliff: 'concrete',
  crater: null,
  wreck: 'iron',
  lowWall: 'concrete',
  stairs: null,
  ramp: null,
  fortWall: 'concrete',
};

// Which rubble a broken target leaves, or null for the pillbox, which keeps its own sinking fall.
export const TARGET_RUBBLE: Record<TargetKind, RubbleMaterial | null> = {
  pillbox: null,
  depot: 'wood',
  gun: 'iron',
  magazine: 'concrete',
  fortressGun: 'concrete',
};
