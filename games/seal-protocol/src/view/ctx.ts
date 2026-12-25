// What the view is showing now. The app writes it, the parts of the screen read it.
import type { Game } from '../logic/types.ts';
import type { Look } from './camera.ts';

export type Mode = 'title' | 'brief' | 'play' | 'pause' | 'end';
export interface Ctx {
  g: Game;
  mode: Mode;
  look: Look; // where the player looks; the mouse changes it
  book: boolean; // the notebook is open
  calm: boolean; // it is open for the first time ever: the dive stands still until it is closed
}
