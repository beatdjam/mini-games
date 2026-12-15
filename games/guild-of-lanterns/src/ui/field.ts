// The battle stage is split into its parts: the stage draws, the backdrop paints the battlefield, the layout places
// the enemies and their plates. This file is the entry the page and the tests import.
export { BattleField } from './fight/stage.ts';
export type { FieldHooks, FieldLabel } from './fight/stage.ts';
export {
  backdropCodeDrawCount,
  backdropImage,
  backdropReady,
  backdropSourceUrl,
  backdropState,
  buildBackground,
  preloadBackdrops,
  prepareBackdrop,
} from './fight/backdrop.ts';
export type { BackdropState } from './fight/backdrop.ts';
