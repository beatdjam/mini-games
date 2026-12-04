// The held ground and the front line drawn on the battlefield (SB-2322): the ally's pale wash over a secured sector's
// band and the thin line that follows the infantry's waiting line. 仮。遊んで直す.
export const HELD_GROUND_TUNE = {
  opacity: 0.14, // the held ground's wash (0-1)
  lift: 0.03, // how far above the ground the wash sits, so it does not fight it (m)
  frontWidth: 0.6, // the front line's depth along z (m)
  frontOpacity: 0.8, // the front line's opacity (0-1)
  frontLift: 0.04, // how far above the ground the front line sits (m)
  frontLerp: 8, // how fast the front line comes to the waiting line (m/s)
  fillSec: 0.8, // how long a newly secured sector's wash takes to spread from the sea to the land (s)
} as const;
