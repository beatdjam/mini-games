import { releaseInputs } from '@engine/ui/index.ts';
// What the player is holding down besides what the engine keeps (engine/src/ui/input.ts). Apart from ui/input.ts, so that the
// screens a dive ends on (screens/result.ts, flow/home.ts) can let go of it without an import cycle
// dash request, the dash button held (touch) and for how long, the run kept on after letting it go (touch), and the
// full-stick dash timer
export const controlState = { dashReq: false, dashHeld: false, heldT: 0, runLatch: false, stickT: 0, stickArmed: true };
// Lets go of everything held. A button pressed between a dive's end and its result screen is hidden before it is let go:
// a new dive must not set out with it down. Not done as a dive starts: what the player holds then is meant for it
export function dropHeldInput() {
  releaseInputs();
  Object.assign(controlState, { dashReq: false, dashHeld: false, heldT: 0, runLatch: false });
}
