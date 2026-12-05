import type { EnemyKind } from './enemies.ts';
import type { GaitKind } from './mech.ts';
import type { FadeTune, FcsKind, FcsTune, FovTune, MoveTune, QuarterTune } from './tuneTypes.ts';
import type { TargetKind } from './types.ts';

export type { FadeTune, FcsKind, FcsTune, FovTune, MoveTune, QuarterTune } from './tuneTypes.ts';

// Named values for the empty field: the ground, the fog, the camera and the box that shows a mech's size.
export const FIELD_TUNE = {
  groundSize: 400, // the ground plane's side (m)
  fogNear: 60, // where the fog starts (m)
  fogFar: 160, // where the fog hides everything (m)
  viewFar: 200, // the camera's far plane (m), past the fog's end
  camDist: 8.5, // the start camera's horizontal distance from the box (m)
  camHeight: 3, // the start camera's height above the box's middle (m)
  touchMaxFps: 60, // the frame cap on a phone (frames a second)
};

// The player's mech itself (D-24: 4 m tall). The tables below are written for this height.
export const MECH_TUNE = {
  height: 4, // the mech's height (m)
  radius: 1, // the hit radius on the ground (m)
  chestHeight: 2.5, // the height a shot starts from, above the feet (m)
  muzzleSide: 0.9, // how far right of the mech's centre the weapon arm's muzzle sits (m): the arm's mount in data/mech.ts, kept inside the radius
  muzzleForward: 0.4, // how far in front of the mech's centre the muzzle sits (m)
  armor: 200, // the damage the mech takes before it is downed (SB-190; provisional)
  fadeDist: 3.5, // the camera nearer than this to the mech's chest (m) draws the mech see-through
  fadeOpacity: 0.35, // the mech's opacity while see-through
};

// The face a blast stands on: its event carries the height of the ground or the top of a prop under it, and the view
// stands the fire on it. The radius is the mech's own, so only a face the mech itself could stand on lifts a blast.
export const BLAST_FACE_TUNE = {
  maxHeight: 6.5, // the highest face a blast is put on (m); the seawall and a ramp's high end are 6 m
};

// The overview camera's starting values (D-50): a fixed azimuth, looking down at the mech and the ground ahead. The
// values come from the 3D view mock (a mech about 2.6 m tall), scaled by 1.5 for the sortie's 4 m mech.
export const QUARTER_TUNE: QuarterTune = {
  azimuth: Math.PI / 4, // rad; the screen's top runs toward -x and -z, so -z (the way the mech faces at yaw 0) is up-right
  height: 25, // m; the camera's height above the look point (about 51 degrees down)
  back: 20, // m; the camera's horizontal distance behind the look point
  lead: 3.75, // m; how far the look point moves from the mech toward the screen's top
  lookHeight: 1.2, // m; the look point's height above the mech's feet
  fov: 58, // deg; the vertical field of view
  lag: 0.23, // s; the time constant for following the mech; 0 means no lag
  zoomScale: 1.4, // the ratio `height` and `back` grow to while a large enemy is near; the look point stays
  zoomRange: 90, // m; a large enemy within this distance of the mech pulls the camera back
  zoomLag: 0.6, // s; the time constant for pulling back and coming in; 0 means no lag
};

// The enemy kinds large enough to pull the camera back while one is near the mech (SB-2160): the mid boss. The beach's
// machine-gun nests are not in it: six of them stand from the landing on, so the camera would stay pulled back for the
// whole first half. The soldiers are small enough to leave the view as it is.
export const ZOOM_ENEMY_KINDS = ['warden'] as const satisfies readonly EnemyKind[];

// The target kinds large enough to pull the camera back (SB-2160): the coastal battery's main gun and the fortress's
// machine-gun nest. A pillbox, depot or magazine is not counted: pillboxes line the beach, so they would leave the
// camera pulled back almost everywhere.
export const ZOOM_TARGET_KINDS = ['gun', 'fortressGun'] as const satisfies readonly TargetKind[];

// The body's own fields of view (SB-2196). All three are 72, but each is its own value: 72 is not the overview camera's
// fov (QUARTER_TUNE.fov, 58), and changing one changes the aim circle's size or the cutscene's picture.
export const FOV_TUNE: FovTune = {
  feel: 72, // the feel's base field of view (deg)
  ring: 72, // the field of view that sets the aim circle's size (deg)
  cutscene: 72, // the cutscene's field of view (deg)
};

// The low props that fade instead of staying solid (SB-2048).
export const FADE_TUNE: FadeTune = {
  wallHeight: 6, // a blocking prop at least this tall does not fade (seawall, bunker, stairs, ramp, cliff, fortWall); a lower one fades (m)
  fadeOpacity: 0.35, // how much of a faded prop is left (0-1)
  fadeIn: 0.12, // the time a prop takes to fade out once it is between the camera and the mech (s)
  fadeOut: 0.25, // the time it takes to come back once it is clear (s)
  fadePad: 0.5, // how far beside a faded prop's box the camera-to-mech line may pass and still fade it (m)
};

// The mech's movement on flat ground (SB-025). Speeds are m/s, accelerations m/s^2.
export const MOVE_TUNE: MoveTune = {
  walk: 8, // the walking speed (m/s)
  stepHeight: 0.75, // the highest ledge the mech walks onto without a jump (m); provisional, SB-120's low obstacles settle it
  accel: 40, // how fast walking speeds up (m/s^2)
  decel: 90, // how fast the mech slows down with no input (m/s^2)
  jump: 10, // the upward speed a jump starts with (m/s); the peak is about 2.5 m
  gravity: 20, // the downward pull in the air (m/s^2)
  airControl: 0.4, // the share of the walking acceleration that works in the air (0-1)
  boost: 25, // the boost's speed (m/s)
  boostAccel: 80, // how fast the boost speeds up (m/s^2)
  boostDrain: 0.3, // the gauge a second of boosting uses (gauge/s)
  boostRegen: 0.35, // the gauge a second on the ground gives back (gauge/s)
  hoverFall: 1.5, // the fastest a hover lets the mech fall (m/s)
  hoverDrain: 0.3, // the gauge a second of hovering uses (gauge/s)
  boostLift: 0, // the upward acceleration while boosting in the air (m/s^2); 0 falls while moving forward
  landStop: 0.12, // how long a landing stops the mech from walking (s)
  turn: 2.6, // how fast the turn keys change the yaw (rad/s)
  faceRate: 30, // how fast the mech turns toward the point it is aimed at (rad/s); 0.5 rad a frame at 60 fps
  maxStep: 1 / 120, // the longest step a frame is split into (s)
};

// What each kind of legs changes in MOVE_TUNE (SB-130's third card; provisional). Only the items that differ are
// written; the biped is the standard and changes none. The mech's own table is made by moveTuneOf (logic/mechTune.ts).
export const LEG_MOVE_TUNE: Record<GaitKind, Partial<MoveTune>> = {
  biped: {},
  reverse: { walk: 8.5, accel: 44, jump: 10.4, boostDrain: 0.25, stepHeight: 0.6 }, // fast, jumps high, boosts long
  multi: { walk: 6.2, jump: 7.05, stepHeight: 0.6 }, // slow, jumps low
};

// How the mech's body moves while it walks, boosts, jumps and fires (SB-130's third card; view only, provisional).
// Lengths are ratios of the mech's height.
export const MOTION_TUNE = {
  walkSpeed: 6, // the speed at which the legs swing fully (m/s)
  idleSpeed: 0.3, // below this speed the legs stand (m/s)
  walkRate: 6, // how fast the swing grows and dies away (1/s)
  airRate: 12, // how fast the legs tuck and come back (1/s)
  boostRate: 8, // how fast the lean and the flame come and go (1/s)
  lean: 0.2, // how far the body leans forward while boosting (rad)
  flameLength: 0.22, // the flame's length at full boost
  flameSize: 0.035, // the flame's width and height
  flameShow: 0.02, // the flame is drawn above this share of full boost
  recoilBack: 0.06, // how far a shot pulls the arms back
  recoilTime: 0.16, // how long the arms take to come back (s)
  punchBack: 0.12, // how far a melee blow draws the fist back in its windup
  punchReach: 0.22, // how far a melee blow throws the arm forward
  punchTwist: 0.45, // how far the torso turns with a blow (rad)
  punchLean: 0.18, // how far the torso tips forward into a blow (rad)
  punchDip: 0.05, // how far the body sinks as the blow lands
  landDip: 0.05, // how far a landing at landSpeed sinks the body
  landSpeed: 10, // the falling speed that sinks the body fully (m/s)
  landTime: 0.2, // how long the body takes to come back up (s)
};

// The feel of moving and firing (SB-025): camera and screen effects. Angles are in degrees, but only the FOV uses them.
export const FEEL_TUNE = {
  boostFov: 10, // how much wider the field of view gets while boosting (deg)
  fovRate: 8, // how fast the field of view reaches its target (1/s)
  landShake: 0.35, // the landing's shake at a falling speed of 10 m/s (m)
  fireShake: 0.06, // the shake a shot adds (m)
  damageShake: 0.2, // the shake a hit on the mech adds (m)
  shakeMax: 0.9, // the most a frame's shake may reach when blasts add to it (m; the biggest blast 0.7 plus a hit's 0.2)
  shakeDecay: 10, // how fast the shake dies away (1/s)
  hitStop: 0.025, // how long a kill stops the mech (s); a plain hit does not (8 shots a second made it stutter)
  dust: 1, // the multiplier on how much dust a burst makes; 0 makes none
  fireRate: 8, // the shots a second while the fire key is held (shots/s)
};

export type FeelTune = typeof FEEL_TUNE;

// The feel of a blow that lands (SB-2400, 仮): the enemy's flash, the mark a kill leaves, the tick of a hit and the short
// stop a heavy fall asks for. The flash's tint multiplies the enemy's baked colours, so the gain is what lifts the dark
// plates toward white.
export const HIT_FEEL_TUNE = {
  flashSec: 0.07, // how long a hit enemy stays lit (s; 仮)
  flashTint: 0xffffff, // the lit copy's colour (0xRRGGBB; 仮)
  flashGain: 3, // how many times the tint a lit copy takes, so the dark plates read white (仮)
  tickGap: 0.05, // the least gap between two hit ticks (s; 仮)
  heavyStop: 0.05, // how long the world stops when a heavy, a nest or the mid boss falls (s; 仮)
  stopScale: 0.05, // the share of time the world keeps during a stop (0-1; 仮)
  killMark: {
    size: 1.2, // the mark's width (m; 仮)
    sec: 0.35, // how long it takes to spread and go (s; 仮)
    max: 24, // the most marks drawn at once (仮)
    lift: 1, // how far above the fallen enemy's feet the mark's middle sits (m; 仮)
    color: 0xfff1c8, // the mark's colour (0xRRGGBB; 仮)
  },
} as const;

// The starting values of each kind. The numbers decide nothing here: SB-060 compares them by hand.
export const FCS_TUNE: Record<FcsKind, FcsTune> = {
  manual: {
    cone: 0,
    range: 200,
    spread: 0.5,
    nearRange: 15,
    nearSpread: 0.25,
    pull: 0,
    lockTime: 0,
    trackRate: 0,
    breakCone: 0,
  },
  soft: {
    cone: 10,
    range: 200,
    spread: 0.8,
    nearRange: 20,
    nearSpread: 0.25,
    pull: 25,
    lockTime: 0,
    trackRate: 0,
    breakCone: 0,
  },
  hard: {
    cone: 12,
    range: 180,
    spread: 1.5,
    nearRange: 15,
    nearSpread: 0.5,
    pull: 0,
    lockTime: 0.35,
    trackRate: 90,
    breakCone: 20,
  },
};

// The soft values the body and the arena use while the player aims with the cursor on the top-down camera (SB-2120): a
// wider circle measured on the level that reaches about as far as the screen shows, pulled in almost at once. Kept out of
// FCS_TUNE, which stays keyed by the three kinds.
export const FCS_QUARTER: FcsTune = {
  flat: true,
  cone: 20,
  range: 45,
  spread: 0.8,
  nearRange: 12,
  nearSpread: 0.25,
  pull: 720,
  lockTime: 0,
  trackRate: 0,
  breakCone: 0,
};

// The HUD's values (SB-160). All provisional.
export const HUD_TUNE = {
  radarRange: 200, // how far the radar sees (m); a target farther than this is not drawn
};

// The mid boss's gauge (SB-2342, 仮): a long bar at the top of the screen, above the enemy's health bar, with the name on
// its left and a thin line at each place its stage goes up. The bar is the drawn width and height (px, for 1280x720);
// `top` keeps it clear of the pause and fullscreen buttons at the screen's corners and of the radar below it.
export const BOSS_BAR_TUNE = {
  width: 420, // px, the bar's width
  height: 10, // px, the bar's height
  top: 24, // px, the bar's top from the screen's top
  nameGap: 8, // px, between the name's right end and the bar's left end
  markWidth: 1, // px, a stage boundary's thickness
} as const;

// The aim marks' sizes for layouts D, E and F (SB-2155, revised SB-2157 and SB-2158, shared in SB-2159, 仮): the small
// aim mark at the cursor (px, for 1280x720), the arcs and the bars that show the gauges round it. `gap` is one distance,
// from the aim circle to the arcs and from the arcs to the bars, and `stroke` is one thickness for both the arcs and the
// bars. A bar is as long as a full arc opens, so an arc and a bar read the same length. `shadow` is the thin dark edge
// each side of an arc or bar that keeps it readable over the bright sand. The shares fix where the ammo stops being quiet
// and where the armour's shades change; view/hudRing.ts is the pure side that turns these into lengths, cells and shades.
export const HUD_RING_TUNE = {
  reticle: {
    radius: 12, // px; the small circle round the centre dot
    thickness: 1.4, // px; the circle's line
    dotRadius: 2.2, // px; the centre dot
    gap: 12, // px; from the aim circle to the arcs, and from the arcs to the bars
    stroke: 3, // px; the arcs' and bars' line, one thickness for both
    shadow: 1, // px; the dark edge each side of an arc or bar
    arc: {
      radius: 26, // px; the arcs' middle line (radius + gap + stroke / 2, rounded)
      openDeg: 96, // degrees; the widest each arc opens at a full gauge (about 44px of arc)
      armorOpacity: 0.7, // the armour arc's opacity at rest (0-1)
      boostFullOpacity: 0.22, // the boost arc's opacity while the gauge is full
      boostLowOpacity: 0.85, // the boost arc's opacity while any of it is spent
    },
    bar: {
      width: 44, // px; a full arc's length at radius 26 over 96 degrees, so the bars and the arcs match
      segmentGap: 1, // px, between one round's cell and the next on a sub bar or arc
      maxSegments: 16, // a fuller magazine than this shows its share as one length instead of cells
    },
    armorMid: 0.6, // share above which the armour stays the high shade; at the value it is the mid one
    armorLow: 0.28, // share above which it is the mid shade; at the value it is the low one
    glowSec: 0.35, // s; how long the armour stays lit after a hit
    ammo: {
      warnShare: 0.25, // the share of a magazine at or below which a gauge takes the warn colour (0 is empty)
      blinkHz: 1, // the red blink of an empty gauge (cycles a second); slow, so it tells without shouting
      blinkMin: 0.5, // the darkest the blink goes (0-1); the gauge never goes out, it only dims
    },
    margin: 8, // px, kept from the screen's edge by the arcs and the bars
  },
} as const;

export type HudRingTune = typeof HUD_RING_TUNE;

// The front gauge (SB-2270, SB-2281, 仮): the whole front as one line from the sea's edge to the magazine, at the right
// edge below the radar. The gauge's span comes from M1_SECTORS, and its height grows with the window's height from
// `baseHeight`, the way the aim circle's radius does. The marks keep their px sizes (SB-2281): the front is a thick bar,
// a sector boundary a thin line, and the mech a small diamond, so they stay readable when a sector shrinks to a few px.
// `isolatedGap` is the support fire's reach (SUPPORT_TUNE.range in data/sectors.ts): inland of it the mech is out of the
// infantry's cover. It is written out here because data/sectors.ts reads this file, so this one cannot read it back; a
// unit test keeps the two equal.
export const GAUGE_TUNE = {
  height: 150, // px, the gauge's height at baseHeight: it ends above the touch boost button (y 378 at 720) with the loss pop under it
  baseHeight: 720, // px, the window height the sizes are written for
  warnGap: 30, // m inland of the front where the mech's mark starts to change colour
  isolatedGap: 57, // m inland of the front where the mark turns red (SUPPORT_TUNE.range)
  edgeOverhang: 4, // px, how far the front line and the boundaries reach past the gauge's sides
  frontThickness: 3, // px, the front line's thickness
  boundaryThickness: 1, // px, a sector boundary's thickness
  mechSize: 6, // px, the mech's diamond's side (turned, its diagonal is 8.5px; the smallest sector is 5.3px at `height`)
} as const;

export type GaugeTune = typeof GAUGE_TUNE;

// How the mech's isolation bites (SB-2315, 仮): past the front's warning line the enemy's fire leans toward the mech, and
// once isolated it all comes at the mech, faster, with the aimed mortar on its feet every few seconds. The gaps that say
// which stage the mech is in stay in GAUGE_TUNE. All provisional.
export const ISOLATION_TUNE = {
  warnShareMul: 0.5, // the infantry's and the allies' share of the shots is multiplied by this while warn (0-1; 仮)
  fireMul: 0.7, // the enemies' interval between shots is this many times as long while isolated (仮; 0.7 = faster)
  mortarEvery: 4, // seconds between the aimed mortar's warnings at the mech's feet while isolated (s; 仮)
} as const;

// The signs of being under fire (SB-1380): the red edge a hit from a direction lights, the white flash of a blast close
// by, and the dark, drained edge while the armour is low. Colours are 0xRRGGBB and shares are 0-1. All provisional,
// settled by eye in #view-hurt.
export const HURT_TUNE = {
  edgeColor: 0xff2a1a, // the edge's colour (0xRRGGBB)
  edgeAlpha: 0.55, // the strongest a lit edge gets (0-1)
  edgeWidth: 0.28, // how far the glow reaches in, as a share of the screen's farthest side from its anchor (0-1)
  edgeFade: 0.8, // how long a hit's glow takes to go (s)
  flashColor: 0xffffff, // the white flash's colour (0xRRGGBB)
  flashAlpha: 0.35, // the flash at 0m from the mech (0-1)
  flashNear: 15, // a blast closer than this whitens the screen (m)
  flashFade: 0.3, // how long the white takes to go (s)
  armorDarkFrom: 0.5, // the armour's share below which the edge darkens (1 = full armour)
  armorDarkMax: 0.7, // the edge's darkness at no armour (0-1)
  armorDrain: 0.45, // the share of the colour the screen loses at no armour (0-1)
  armorColor: 0x000000, // the darkening edge's colour (0xRRGGBB)
};

export type HurtTune = typeof HURT_TUNE;

// The look and the battle effects of #view-fx (SB-045): the resolution and the colour, the shells near the mech, the
// smoke they leave, the tracers that cross the view, the allies walking landward and the planes overhead. The values
// are the middle of the three strengths; FX_STAGES turns them down or up. Colours are 0xRRGGBB.
export const FX_TUNE = {
  pixel: 0.4, // the share of the screen's pixels to draw (1 draws them all; the canvas is stretched back up)
  saturate: 0.61, // the CSS filter's saturation (1 leaves the colour as it is)
  contrast: 1.01, // the CSS filter's contrast (1 leaves it as it is)
  sepia: 0.16, // the CSS filter's sepia (0 leaves it as it is)
  haze: 0.25, // how far the fog's near side comes toward the camera (0 leaves it where #view-map has it)
  fogColor: 0x9aa9b0, // the fog's colour (0xRRGGBB)
  skyColor: 0x93a3ac, // the background's colour behind everything (0xRRGGBB)
  light: 0.6, // the multiplier on every light in the scene (1 leaves them as they are)
  sun: 1, // a further multiplier on the directional light (1 leaves it as it is)
  groundColor: 0x7a6a4f, // the ground tiles' colour (0xRRGGBB)

  shellEvery: 10, // seconds between two shells (0 makes none)
  shellNear: 17, // the nearest a shell falls from the mech (m)
  shellFar: 70, // the farthest a shell falls from the mech (m)
  shellShake: 0.14, // the shake a shell 10 m away adds (m); farther shells add less

  smokeLife: 5.5, // how long a shell's smoke stays (s)
  smokeCubes: 10, // the puffs one shell makes
  smokeMax: 270, // the most puffs drawn at once
  wreckSmoke: 3, // how many of the map's wrecks keep a column of smoke
  smokeColor: 0xb0aaa0, // a fresh puff's colour (0xRRGGBB)
  smokeDark: 0x3f3d3a, // a puff's colour just before it goes (0xRRGGBB)

  craters: 90, // the shell holes scattered over the map at the start (0 makes none)
  craterMin: 2.5, // the smallest hole's radius (m)
  craterMax: 8, // the largest hole's radius (m)
  craterWater: 0.2, // the share of holes with water in them (0 keeps them dry)
  shellCrater: 1, // whether a shell leaves a new hole (0 or 1)
  craterCap: 50, // the most holes a shell may add; the oldest goes when it is full

  tracers: 15, // the lines a second crossing the view (0 makes none)
  tracerSpeed: 80, // how fast a tracer flies (m/s)

  allies: 300, // the allies in each wave (0 makes none)
  allyWaves: 5, // seconds between one wave and the next (0 makes no more waves)
  allySpeed: 2, // how fast an ally walks landward (m/s)
  allyDeathRate: 0.1, // the chance that one ally falls in a second (0 keeps them all up)
  allyCatchGap: 40, // an ally this far behind the mech (sea side of it) starts to hurry (m; SB-2044)
  allySpawnBehind: 0, // a new wave comes in this far behind the mech instead of at the sea edge, once the mech is past it (m; 0 keeps the sea edge; SB-2044)
  allyCatchMul: 1, // how many times allySpeed it walks at 2 x allyCatchGap behind (1 keeps the pace; #view-fx has no leader)
  holdLossRate: 0, // the chance a second that one held ally falls at the waiting line, before the ramp (SB-2020)
  holdLossRamp: 0, // how much holdLossRate grows for each second the line is held (0 keeps it flat)
  holdLossMax: 0.12, // the most the held line's loss reaches (a chance a second; SB-2020)

  squads: 0, // the squads in a wave (0 keeps the old scatter)
  squad: 0, // the soldiers in one squad (0 keeps the old scatter)
  squadFallShare: 0, // the share of a squad that falls at the machine-gun nests (0-1; 0 keeps them up)
  squadFallRadius: 0, // how near a machine-gun nest a squad falls (m; 0 keeps them up)
  shellFallRadius: 0, // a shell this near a soldier may make it fall (m; 0 keeps them up)
  shellFallShare: 0, // the chance that a soldier inside shellFallRadius falls (0-1; 0 keeps them up)

  planes: 8, // the planes in the air at once (0 makes none)
  planeHeight: 80, // how high a plane flies (m)
  planeSpeed: 30, // how fast a plane crosses (m/s)
};

export type FxTune = typeof FX_TUNE;

// The infantry's health and the enemies' fire at it (SB-2271, 仮). The enemies that walk, the posted defenders and the
// machine-gun nests aim a share of their shots at the soldiers instead of the mech; a soldier that walks forward is
// picked before one that has taken its ground, and one that has taken its ground takes less. The values are the middle
// of the ride's ticket and are meant to be settled by eye and by how many fall in one sector.
export const INFANTRY_TUNE = {
  hp: 28, // the health one soldier starts with (仮)
  targetShare: 0.6, // the share of an enemy's shots that go at the infantry rather than the mech (仮)
  postedMul: 0.2, // the share of a shot's damage a soldier takes once it is posted or at the waiting line (仮)
  shellDamage: 34, // the damage a shell near a walking soldier does (仮)
  shellDamageProne: 17, // the damage a shell near a posted or waiting soldier does (仮)
  hitChance: 0.5, // the chance that one shot at the infantry hits (仮)
  sweepRadius: 3, // how far round the picked soldier a machine-gun nest's shot sweeps (m; 仮)
  shotDamage: {
    grunt: 7, // 4 shots down a soldier (仮)
    assault: 5, // 仮
    heavy: 28, // one shot down a soldier (仮)
    emplacement: 5, // 仮
  } satisfies Record<Exclude<EnemyKind, 'warden'>, number>,
  targetedSec: 1.5, // how long a soldier counts as aimed at after the last shot at it (s; 仮)
};

export type InfantryTune = typeof INFANTRY_TUNE;

// The soldiers the sortie keeps in reserve (SB-2320, 仮): a sector's clearing and a wiped-out line call soldiers up from
// it, and a securing adds some back. With the reserve empty, one soldier at a time walks up from the sea side instead,
// so the front is slowed but never shut.
export const RESERVE_TUNE = {
  start: 30, // the soldiers the reserve holds at the start of the sortie (soldiers; 仮)
  perSecure: 4, // the soldiers a secured sector adds to the reserve (soldiers; 仮)
  trickleSec: 10, // the seconds between one soldier and the next while the reserve is empty (s; 仮)
} as const;

// The feedback of the infantry's being under fire (SB-2272, 仮): the mark over a soldier that is aimed at, the spark of
// a hit, the man-down call and the loss pop at the screen's edge. The marks are drawn in the world, so their size is in
// metres (sized to read at the quarter camera); the rest is time, px or an effect's strength. All provisional.
export const FEEDBACK_TUNE = {
  maxMarks: 24, // the most marks drawn at once, nearest to the camera first (soldiers; 仮)
  markSize: 1.2, // the mark's width and height (m; 仮): about 24 px at the default quarter camera
  markLift: 0.4, // how far above the soldier's head the mark's point sits (m; 仮)
  markRedShare: 0.5, // the health share at or below which a hurt soldier's mark is fully red (仮)
  sparkHeight: 1.6, // how high above the feet a hit sparks: the head's height (m; 仮)
  sparkSize: 2.5, // the grain's scale against the engine's default grain (仮)
  sparkGap: 0.4, // the least gap between two hit sparks on the same soldier (s; 仮)
  sparkCount: 3, // the sparks of one hit (仮)
  sparkSpeed: 4, // how fast they fly (m/s; 仮)
  sparkLife: 0.35, // how long they live (s; 仮)
  sparkGravity: 6, // how fast they fall (m/s²; 仮)
  downRadioGap: 15, // the least gap between two man-down calls from one sector (s; 仮)
  popSec: 2.5, // how long the loss pop stays when no new loss comes (s; 仮)
  popGap: 6, // how far below the front gauge's foot the pop sits (px; 仮)
  allyPopSec: 3.5, // how long an ally's loss pop stays before the infantry's losses show (s; 仮)
};

// The battle layer of the main sortie. #view-fx keeps FX_TUNE, so the tools can still compare 150/300/450.
export const BATTLE_TUNE = {
  allies: 20, // the allies in each wave of the main sortie (0 makes none)
  allyWaves: 10, // seconds between one wave and the next (s)
  allySpeed: 3.5, // how fast an ally walks landward (m/s)
  // No soldier falls to a reasonless draw any more (SB-2271): the enemies' fire and the shells take them, and every
  // fall has a cause on the screen. The SB-1610 draw stays in FxTune for #view-fx.
  allyDeathRate: 0,
  allyCatchGap: 15, // an ally this far behind the mech starts to hurry after it (m; SB-2044; 仮, 40 before SB-2333)
  allySpawnBehind: 60, // a new wave comes in this far behind the mech instead of at the sea edge, once the mech is past it (m)
  allyCatchMul: 4, // how many times allySpeed it walks at 2 x allyCatchGap behind the mech (仮, 2.5 before SB-2333)
  // The waiting line no longer bleeds (SB-2262): the sortie's infantry is there when the line moves, and only a shell or
  // a mine takes one. The SB-2020 loss stays in FxTune for #view-fx, which changes nothing here.
  holdLossRate: 0,
  holdLossRamp: 0,
  holdLossMax: 0,
  squads: 2, // the squads that walk on a machine-gun nest; the rest of the wave comes in scattered
  squad: 5, // the soldiers in one squad
  // A squad still walks on a nest, but its fall is the nest's own fire now (SB-2271), not a scripted share.
  squadFallShare: 0,
  squadFallRadius: 10, // how near a machine-gun nest a squad falls (m)
  shellFallRadius: 10, // a shell this near a soldier may hurt it (m)
  shellFallShare: 0.5, // the chance that a soldier inside shellFallRadius is hit (0-1)
  // The z the allies wait at until the pillboxes are down. It sits 5 m seaward of the pillboxes' boxes (z -19..-11), so
  // they stop just short of the line. A guess, to be judged on the screen.
  holdZ: -6,
  // The waiting lines between the milestones (SB-2010, SB-2020): the beach just seaward of line 1, the cover behind
  // line 1 and the cover behind line 2. A guess, to be judged on the screen.
  holdBeachZ: 150,
  holdLine1Z: 122,
  // SB-2044: the wait behind line 2 stood at z 60, 70 to 100 m behind the mech while it fought the pillboxes; it now stands
  // at z 30, just seaward of the cover mechs' posts before the pillbox line (z 1..9)
  holdLine2Z: 30,
};

// Only FxTune's own values: BATTLE_TUNE.holdZ is the view's and must not ride along in the look. All provisional.
export const PLAY_BATTLE_TUNE: FxTune = {
  ...FX_TUNE,
  // the beach's smoke columns (SB-1440) already rise from the wrecks, so the battle's own three would double them
  wreckSmoke: 0,
  allies: BATTLE_TUNE.allies,
  allyWaves: BATTLE_TUNE.allyWaves,
  allySpeed: BATTLE_TUNE.allySpeed,
  allyDeathRate: BATTLE_TUNE.allyDeathRate,
  allyCatchGap: BATTLE_TUNE.allyCatchGap,
  allyCatchMul: BATTLE_TUNE.allyCatchMul,
  allySpawnBehind: BATTLE_TUNE.allySpawnBehind,
  holdLossRate: BATTLE_TUNE.holdLossRate,
  holdLossRamp: BATTLE_TUNE.holdLossRamp,
  holdLossMax: BATTLE_TUNE.holdLossMax,
  squads: BATTLE_TUNE.squads,
  squad: BATTLE_TUNE.squad,
  squadFallShare: BATTLE_TUNE.squadFallShare,
  squadFallRadius: BATTLE_TUNE.squadFallRadius,
  shellFallRadius: BATTLE_TUNE.shellFallRadius,
  shellFallShare: BATTLE_TUNE.shellFallShare,
};

// What each strength changes; the rest stays as FX_TUNE. Stage 0 is #view-map's look with every effect off, so the two
// can be compared. Stage 2 is FX_TUNE itself.
const FX_OFF: Partial<FxTune> = {
  pixel: 1,
  saturate: 1,
  contrast: 1,
  sepia: 0,
  haze: 0,
  fogColor: 0x9db8c6,
  skyColor: 0x9db8c6,
  light: 1,
  sun: 1,
  groundColor: 0xc2a878,
  shellEvery: 0,
  shellShake: 0,
  smokeCubes: 0,
  smokeMax: 0,
  wreckSmoke: 0,
  craters: 0,
  shellCrater: 0,
  craterCap: 0,
  tracers: 0,
  allies: 0,
  allyWaves: 0,
  planes: 0,
};

const FX_WEAK: Partial<FxTune> = {
  pixel: 0.75,
  saturate: 0.85,
  contrast: 1,
  sepia: 0.05,
  haze: 0.12,
  fogColor: 0x9db2ba,
  skyColor: 0x9aadb6,
  light: 0.75,
  groundColor: 0x9a8660,
  shellEvery: 20,
  shellNear: 17,
  shellFar: 70,
  shellShake: 0.07,
  smokeLife: 5.5,
  smokeCubes: 5,
  smokeMax: 135,
  wreckSmoke: 0, // the air builds the wrecks' columns (SB-1440)
  craters: 45,
  craterMin: 2.5,
  craterMax: 8,
  craterWater: 0.1,
  shellCrater: 1,
  craterCap: 25,
  tracers: 7.5,
  tracerSpeed: 80,
  allies: 150,
  allyWaves: 10,
  allySpeed: 2,
  allyDeathRate: 0.05,
  planes: 4,
  planeHeight: 80,
  planeSpeed: 30,
};

const FX_STRONG: Partial<FxTune> = {
  pixel: 0.35,
  saturate: 0.45,
  contrast: 1.18,
  sepia: 0.25,
  haze: 0.45,
  fogColor: 0x8b959b,
  skyColor: 0x889399,
  light: 0.5,
  groundColor: 0x5f5340,
  shellEvery: 6.7,
  shellNear: 17,
  shellFar: 70,
  shellShake: 0.21,
  smokeLife: 5.5,
  smokeCubes: 15,
  smokeMax: 405,
  wreckSmoke: 0, // the air builds the wrecks' columns (SB-1440)
  craters: 135,
  craterMin: 2.5,
  craterMax: 8,
  craterWater: 0.3,
  shellCrater: 1,
  craterCap: 75,
  tracers: 22.5,
  tracerSpeed: 80,
  allies: 450,
  allyWaves: 3.3,
  allySpeed: 2,
  allyDeathRate: 0.15,
  planes: 12,
  planeHeight: 80,
  planeSpeed: 30,
};

// Stage 0 (off), 1 (weak), 2 (middle, FX_TUNE) and 3 (strong).
export const FX_STAGES: readonly FxTune[] = [
  { ...FX_TUNE, ...FX_OFF },
  { ...FX_TUNE, ...FX_WEAK },
  FX_TUNE,
  { ...FX_TUNE, ...FX_STRONG },
];
