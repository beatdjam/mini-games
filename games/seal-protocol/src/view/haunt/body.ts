// What haunt.ts asks of each anomaly's figure.
import type * as THREE from 'three';
import type { Anomaly, Game } from '../../logic/types.ts';
import type { BoneDef, Guise, Rig } from './rig.ts';
import type { SkinLook } from './skin.ts';

export interface Mood {
  g: Game;
  a: Anomaly;
  dt: number; // 0 while the hit holds it still
  t: number; // s of its own time
  tight: number; // 0..1: how firmly it is held
  reel: number; // 1 at the hit .. 0
  strike: number; // 0..1..0 through the blow
  open: number; // 0..1: it has been lured by its own rule and is off its guard
  calm: number; // 0..1: the struggle goes out of it as the sealing ends
  away: { x: number; z: number }; // the way the last round went, in the axes of the figure
  floor: number;
}
export interface Girth {
  bone: string; // the rope goes round here
  dy: number;
  rx: number;
  rz: number;
}
// The shape of a figure, apart from how it moves: this is what to replace when a figure is modelled anew. The motion asks
// for its bones by name; `shape` gives a geometry with position, normal, color, aLook (rough, relief, thin, glow), aBone
// (four bone numbers) and aBy (their weights), in metres, facing -z, standing on y 0.
export interface Model {
  tall: number;
  bones: BoneDef[];
  shape: () => THREE.BufferGeometry;
  look: SkinLook;
  girths: Girth[]; // from the feet up; the ropes and the papers hold on to these
}
export interface Body {
  root: THREE.Group;
  rig: Rig;
  guise: Guise;
  girths: Girth[]; // from the feet up; the ropes and the papers hold on to these
  tall: number;
  move: (m: Mood) => void; // poses the rig and draws it
  light: { color: number; power: number; at: THREE.Vector3 }; // the light it gives off
  dispose: () => void;
}
