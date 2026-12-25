// How the parts of the picture and the sound fit together. Each part is made by one `create…` function that returns one
// of these; `view.ts` owns the scene, calls them in order every frame, and hands every event of the rules to all of them.
import type * as THREE from 'three';
import type { Game, GameEvent, Player } from '../logic/types.ts';

export interface Part {
  update: (g: Game, dt: number) => void; // once a frame, after the rules
  on: (e: GameEvent, g: Game) => void;
}
// view/stage.ts: the renderer, the camera, fog, moonlight and the last pass over the picture
export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  // 0..1 each: red edges when hurt, noise and torn colours as the taint and the anomaly come near, closed eyelids
  feel: { hurt: number; dread: number; blink: number };
  render: (dt: number) => void;
}
// view/school/: `createSchoolView(stage, school)`: walls, furniture, lamps, props lying about, the altar
export type SchoolView = Part;
// view/heroine/: `createHeroine()`: the miko, her outfit, hair and rifle; also shown alone on the title
export interface HeroineView extends Part {
  root: THREE.Group; // stands on the ground, looks to -z at yaw 0
  muzzle: THREE.Object3D; // looks along the barrel (-z)
  torch: THREE.Object3D; // the lamp under the barrel (-z)
  pose: (p: Player, dt: number) => void; // what `update` does with g.p, for a figure without a dive
}
// view/haunt/: `createHaunt(scene)`: the anomaly, the shades, and what they leave behind
export type HauntView = Part;
// view/fx.ts: `createFx(stage)`: flashes, tracers, marks on walls, dust, ash, paper
export type FxView = Part;
// sound/: `createSound()`: silent until `start`, which a press must call
export interface SoundView extends Part {
  start: () => void;
  hold: (on: boolean) => void; // the pause
  setVolume: (volume: number) => void; // 0..1
}
