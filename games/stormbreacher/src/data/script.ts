// The lengths the mission script needs (SB-050). The cutscene table is a starting point: the staging ticket (SB-045)
// may change the seconds. RADIO_TUNE is the screen's rule, not the script's: one radio line stays up at least this
// long, and lines that arrive together wait their turn.
import type { CutsceneId } from './types.ts';

export const CUTSCENE_SEC: Record<CutsceneId, number> = {
  landing: 12,
  'wave2-sinks': 6,
  'beach-held': 8,
  'fortress-blast': 10,
};

export const RADIO_TUNE = {
  minSec: 3, // how long one radio line stays on screen (s)
  maxPending: 8, // the most lines that may wait behind the one on screen
  // How long a waiting line may sit before it is dropped as out of date (s, SB-2314). `high` lines are never dropped
  // for age. 仮。遊んで直す.
  staleSec: {
    normal: 4,
    low: 3,
  },
};

// How important each radio line is (SB-2314). A `high` line goes before the others in the queue and is never dropped for
// age; `normal` and `low` wait their turn and are dropped after RADIO_TUNE.staleSec. A key not in the table is `normal`.
// 仮。遊んで直す.
export type RadioWeight = 'high' | 'normal' | 'low';
export const RADIO_WEIGHT: Record<string, RadioWeight> = {
  // a boss or a big weapon is about to act: the player has to know now
  'm1.warden-warn': 'high',
  'm1.warden': 'high',
  // the mid boss changes stage (SB-2341): the second opens its mortars and the third takes its front plate off
  'm1.warden-stage2': 'high',
  'm1.warden-stage3': 'high',
  'm1.fortress-gun-wake': 'high',
  'm1.gate-open': 'high',
  'm1.bomb-armed': 'high',
  'm1.assault-go': 'high',
  'm1.assault-half': 'high',
  'm1.assault-clear': 'high',
  'm1.threat-mortar': 'high',
  'm1.threat-gun': 'high',
  'm1.yard-trap': 'high',
  // the mech is too far ahead of the infantry (SB-2315): the fire is about to come at it alone
  'm1.isolated': 'high',
  // the push into the yard and the order to blow a closed line open: the line must not wait behind chatter
  'm1.fortress-yard': 'high',
  'm1.sector-line-closed': 'high',
  // a securing is the clearest sign of the push, and its line carries the counterattack too (SB-2317)
  'm1.sector-secured': 'high',
  'm1.sector-secured-counter': 'high',
  // the reserve is gone (SB-2320): the line will be slow to make up from now on
  'm1.reserve-empty': 'high',
  // field 1's last stand (SB-2361): the whole line must hold, then push on the relief
  'm1.hold-start': 'high',
  'm1.hold-almost': 'high',
  'm1.relief': 'high',
  // the lines that carry a callout: the order near the aim must not wait behind chatter
  'm1.line2-support': 'high',
  'm1.line2-hold': 'high',
  'm1.line2-ammo': 'high',
  'm1.pillbox-charge': 'high',
  // losses and cheers are the chatter the player can do without
  'm1.man-down': 'low',
  'm1.ally-hurt.sniper': 'low',
  'm1.ally-hurt.scout': 'low',
  'm1.ally-down.sniper': 'low',
  'm1.ally-down.scout': 'low',
  'm1.line1-cheer': 'low',
  'm1.line2-cheer': 'low',
};

// The short order near the aim (SB-2028). A radio line that asks the player to act carries a `callout` key; while that
// line is up (and for `sec` s at most) the HUD writes the order above the aim circle, where the eyes are in a fight. The
// radio band keeps the full line. A shell warning takes the place: while one shows, no callout does. The place and the
// size are CALLOUT_LAYOUT in view/hud.ts (provisional).
export const CALLOUT_TUNE = {
  sec: 2.5, // how long the order stays up from the moment its radio line comes up (s); under RADIO_TUNE.minSec
};

// A cutscene takes no skip this soon after it starts: the Space, shot or Enter that starts one (wave2-sinks, beach-held)
// comes in the same frame, and must not pass the cutscene over before it is drawn. Presses before this are thrown away.
export const CUTSCENE_SKIP_GUARD_SEC = 0.4;

// The objectives that show a count on the HUD: the objective's id and the ids of the targets it counts. The HUD writes
// "done/total" for these; an objective that is not here shows no count. A target the map does not have is not counted.
export const OBJECTIVE_COUNT: Record<string, readonly string[]> = {
  'break-pillboxes': ['pillbox-1', 'pillbox-2'],
  'stop-fortress-gun': ['fortress-gun'],
  'silence-battery': ['main-gun-1', 'main-gun-2'],
};
