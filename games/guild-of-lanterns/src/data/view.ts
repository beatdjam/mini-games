// The page's own values. Everything here is provisional (仮): the battle's values live in src/data/tune.ts.
import type { Element, EncounterId, DungeonId } from './types.ts';

// The six stage backgrounds. Everything here is provisional (仮).
export type BattleBackdropId = 'yard' | 'forest' | 'highland' | 'crypt' | 'storm' | 'cave';

export interface BattleBackdrop {
  shape: 'wall' | 'forest' | 'highland' | 'crypt' | 'storm' | 'cave';
  skyTop: string;
  skyMid: string;
  ground: string;
  far: string; // the far silhouettes (wall, trees, cliffs, tombs, rocks)
  farOpacity: number;
  fog: string;
  fogOpacity: number;
  light: string; // the pool from the party's lanterns
  lightOpacity: number;
  detail: string; // clouds, lightning or the underground lake
  detailOpacity: number;
}

export const BATTLE_BACKDROPS: Record<BattleBackdropId, BattleBackdrop> = {
  // The training yard: a stone arena in daylight.
  yard: {
    shape: 'wall',
    skyTop: '#7fb6d9',
    skyMid: '#d9c79a',
    ground: '#c8a86a',
    far: '#a99a80',
    farOpacity: 0.5,
    fog: 'rgba(255,240,220,0.1)',
    fogOpacity: 1,
    light: 'rgba(255,220,150,0.22)',
    lightOpacity: 1,
    detail: '#ece0c4',
    detailOpacity: 0.5,
  },
  // A bright forest.
  forest: {
    shape: 'forest',
    skyTop: '#5f9a6a',
    skyMid: '#8fbf6a',
    ground: '#6f7f43',
    far: '#3f6b46',
    farOpacity: 0.6,
    fog: 'rgba(200,230,180,0.12)',
    fogOpacity: 1,
    light: 'rgba(255,225,150,0.28)',
    lightOpacity: 1,
    detail: '#cfe8a8',
    detailOpacity: 0.5,
  },
  // The windy highland: blue sky, clouds and cliffs.
  highland: {
    shape: 'highland',
    skyTop: '#6aa9d8',
    skyMid: '#bfe0ef',
    ground: '#7fa957',
    far: '#7d91a0',
    farOpacity: 0.5,
    fog: 'rgba(230,245,255,0.12)',
    fogOpacity: 1,
    light: 'rgba(255,235,170,0.22)',
    lightOpacity: 1,
    detail: '#f2f8fc',
    detailOpacity: 0.8,
  },
  // The underground crypt: green-grey stone with candle light.
  crypt: {
    shape: 'crypt',
    skyTop: '#1a2320',
    skyMid: '#343a32',
    ground: '#3b382d',
    far: '#232b26',
    farOpacity: 0.75,
    fog: 'rgba(150,170,150,0.14)',
    fogOpacity: 1,
    light: 'rgba(255,190,110,0.5)',
    lightOpacity: 1,
    detail: '#c9b98a',
    detailOpacity: 0.5,
  },
  // The stormy waste: purple-grey sky and lightning.
  storm: {
    shape: 'storm',
    skyTop: '#26232f',
    skyMid: '#4a4559',
    ground: '#3a3540',
    far: '#2b2733',
    farOpacity: 0.75,
    fog: 'rgba(170,160,190,0.14)',
    fogOpacity: 1,
    light: 'rgba(200,190,255,0.35)',
    lightOpacity: 1,
    detail: '#e8e2ff',
    detailOpacity: 0.9,
  },
  // The cave and its underground lake: dark rock with blue-green water.
  cave: {
    shape: 'cave',
    skyTop: '#121c1e',
    skyMid: '#1f2d2c',
    ground: '#2a2c28',
    far: '#162322',
    farOpacity: 0.8,
    fog: 'rgba(130,190,190,0.12)',
    fogOpacity: 1,
    light: 'rgba(120,220,210,0.32)',
    lightOpacity: 1,
    detail: '#5fc7bd',
    detailOpacity: 0.7,
  },
};

// The battlefield each arena match uses. Everything here is provisional (仮).
export const BATTLE_MATCH_BACKDROPS: Partial<Record<string, BattleBackdropId>> = {
  yard: 'yard',
  healers: 'yard',
  sky: 'highland',
  gale: 'highland',
  swarm: 'forest',
  horde: 'forest',
  wall: 'forest',
  crypt: 'crypt',
  cryptDeep: 'crypt',
  stormDeep: 'storm',
  mixedDeep: 'cave',
  last: 'cave',
  wornDown: 'cave',
  wingWall: 'cave',
  flood: 'cave',
};

// A league's default battlefield for a match with no entry of its own. Everything here is provisional (仮).
export const BATTLE_LEAGUE_BACKDROPS: Partial<Record<string, BattleBackdropId>> = {
  novice: 'yard',
  horde: 'forest',
  crypt: 'crypt',
  deep: 'cave',
};

// The trial's encounters, by the field that looks closest. Everything here is provisional (仮).
export const BATTLE_ENCOUNTER_BACKDROPS: Record<EncounterId, BattleBackdropId> = {
  field: 'yard',
  sky: 'highland',
  pack: 'forest',
  guard: 'yard',
  mixed: 'forest',
  brute: 'cave',
  gale: 'highland',
  crypt: 'crypt',
  ambush: 'cave',
  lord: 'forest',
};

// The battlefield each dungeon's floors and cards use. Everything here is provisional (仮).
export const BATTLE_DUNGEON_BACKDROPS: Record<DungeonId, BattleBackdropId> = {
  forest: 'forest',
  cave: 'cave',
  catacomb: 'crypt',
};

// The shared stage values. Everything here is provisional (仮).
export const STAGE_VIEW = {
  horizonY: 0.62, // ratio of the stage height where the ground starts
  frontY: 0.78, // ratio; the line the front row stands on
  backY: 0.44, // ratio; the line the back row stands on
  frontMargin: 64, // px; free space at either side of the front row
  backMargin: 96, // px; free space at either side of the back row
  frontHeight: 128, // px; the tallest front-row body
  backHeight: 96, // px; the tallest back-row body
  spacingFill: 0.78, // ratio; how much of the even spacing a body may take
  backShift: 0.5, // 仮; ratio of a front cell; how far a back-row enemy sits past a front body
  plateSideGap: 4, // 仮; px; free space between two name plates in one row
  plateAboveGap: 5, // 仮; px; free space between a lifted name plate and the top of its picture
  plateArtHeadRatio: 0.5, // 仮; ratio; the top share of a front picture a back plate keeps clear of
  flyLift: 0.42, // ratio of the body height a flying enemy floats above the ground
  flyMoveSec: 0.18, // s; a flying enemy takes this long to rise or come down
  flyShadowWidth: 0.5, // ratio of the body height; the ground shadow's width while flying
  flyShadowHeight: 0.13, // ratio of the body height; the ground shadow's height while flying
  flyShadow: 'rgba(0,0,0,0.28)', // 仮; the ground shadow under a flying enemy
  plateGap: 5, // px; between the ground line and the name plate
  plateHeight: 44, // px
  plateMinWidth: 120, // px
  plateMaxWidth: 196, // px
  platePad: 6, // px
  plateNameSize: 13, // px; the enemy's name
  plateTagSize: 10, // px; the attribute and trait tags
  plateHpSize: 11, // px; the HP numbers
  plateHpHeight: 6, // px; the HP band
  plateGaugeHeight: 3, // px; the action gauge band
  plateFill: 'rgba(30,42,82,0.94)', // 仮; bright enough to frame the names on a dark floor
  plateBorder: '#5c6aa6', // 仮
  plateBossHeight: 50, // px; a boss name plate is a little taller
  plateBossExtraWidth: 24, // px; a boss name plate is a little wider
  plateBossBorder: '#e0a23e', // 仮; the boss name plate's frame
  plateBossRadius: 0, // px; square corners to go with the pixel pictures
  plateTarget: '#ffc46b', // 仮
  plateReach: '#54c8ff', // 仮
  plateName: '#fffdf5', // 仮
  plateInk: '#0a0d18', // 仮
  plateTag: '#dfe7fb', // 仮
  hpFill: '#7ae08a', // 仮
  hpLow: '#ff6b5a', // 仮
  hpTrack: '#252c4a', // 仮
  gaugeFill: '#7fd8ff', // 仮
  downedPlate: 'rgba(48,57,88,0.92)', // 仮
  plateDownedName: '#cdd5ea', // 仮; a downed enemy's name and HP numbers
  plateDownedBar: '#7a84a4', // 仮; a downed enemy's HP band
  weakMark: '#ffe9a0', // 仮
  castRing: '#ff9f43', // 仮
  chargeRing: '#ff8a5a', // 仮
  sparkSec: 0.34, // s; a hit spark grows and fades
  sinkSec: 0.45, // s; a downed enemy sinks and fades
  sinkDrop: 26, // px; how far a downed enemy sinks
  shakeSec: 0.24, // s; the stage shakes on a crit or a weak-point hit
  shakeAmp: 5, // px
  backdropFilm: 'rgba(8,12,24,0.14)', // 仮; the thin film over the backdrop picture so the enemies stand out
};

// The build screen's board: two facing 2x3 grids with a token on each seat. Everything here is provisional (仮).
export const BOARD_VIEW = {
  pad: 12, // px; free space at the board's edge
  gutter: 46, // px; the side label's column on the left
  gapX: 10, // px; between two columns
  gapY: 8, // px; between two rows of one side
  middleGap: 22, // px; between the enemy grid and the party grid
  allyFacePx: 76, // px; a party seat's face
  allyFaceRadius: 38, // px; half of the face, for the arrow's start
  allyFaceCenterRatio: 0.34, // ratio of a cell's height where the face's centre sits
  enemyArtCenterRatio: 0.42, // ratio of a cell's height where the enemy picture's centre sits
  enemyArtRadiusRatio: 0.3, // ratio of a cell's height; half the picture's height
  nameSize: 12, // px
  nameHpGap: 9, // px; from the name's baseline to the top of the HP band
  seatSize: 10, // px
  markSize: 10, // px
  countSize: 11, // px
  sideSize: 11, // px
  hpBarHeight: 5, // px
  hpBarBottom: 3, // px; the HP band's space above the cell's bottom edge
  hpBarPad: 18, // px; free space at either side of the HP band
  hpLowRatio: 0.3, // ratio; below this the band turns red
  selectedRing: 3, // px; the gold ring around the picked token
  selectedGap: 4, // px; between the token and that ring
  arrowWidth: 3, // px
  arrowHead: 12, // px
  arrowGap: 7, // px; free space between an arrow's end and a token
  dimAlpha: 0.32, // 倍; how faint an enemy out of reach is drawn
  airAlpha: 0.8, // 倍; how faint an enemy a melee cannot reach while it flies is drawn
  airMarkScale: 1.4, // 倍; the × size against the token radius
  airMarkWidth: 4, // px; the × line
  emptyDash: 5, // px; the dash of an empty cell
  background: '#0a0d18', // 仮
  cellLine: '#2c3458', // 仮
  cellFill: 'rgba(148,163,234,0.06)', // 仮
  divider: '#5c6aa6', // 仮
  seatInk: '#8a93bb', // 仮
  sideInk: '#c9a35e', // 仮
  allyFill: '#1f2745', // 仮
  allyRim: '#ffc46b', // 仮
  enemyFill: '#121728', // 仮
  enemyRim: '#5c6aa6', // 仮
  nameInk: '#eef0fa', // 仮
  subInk: '#b8bfe0', // 仮
  hpTrack: '#252c4a', // 仮
  hpFill: '#7ae08a', // 仮
  hpLow: '#ff6b5a', // 仮
  arrowInk: '#54c8ff', // 仮
  selectedInk: '#ffc46b', // 仮
  airInk: '#ff9a8a', // 仮
  weakInk: '#ffd25a', // 仮
  warnInk: '#ffcf6a', // 仮
  countInk: '#eef0fa', // 仮
} as const;

export const VIEW_TUNE = {
  speeds: [1, 2, 4] as const, // playback speeds, as a multiple of BATTLE_TUNE.dt a second
  batchRuns: 100, // battles the batch button runs
  batchWinRateHighPct: 70, // 仮; %; a trial win rate at or above this earns the high line
  batchWinRateLowPct: 20, // 仮; %; a trial win rate below this earns the low line
  hpPctSteps: [25, 30, 50, 75] as const, // the HP thresholds the builder offers (%)
  attackSec: 0.22, // s; a line or a shot from the actor to a target
  floatSec: 0.7, // s; a damage or heal number floats up and fades
  downSlowSec: 0.45, // s; extra wait on the frame where someone falls
  ruleFlashSec: 0.9, // s; a matched rule row stays lit
  betweenSec: 1.1, // s; the pause between floors that shows the cleared floor and the retreat check
  pushSec: 0.4, // s; a pushed character slides into the front row
  pushDist: 56, // px; how far the slide starts behind the front row
  pushMarkSec: 0.8, // s; the short "front" mark above a pushed character
  deadRuleColor: '#8aa0b3', // 仮; the words and the mark of a rule that can never be read
  zeroHitColor: '#ff9a8a', // 仮; the count of a rule that never held in the last battle
  missColor: '#d8b36a', // 仮; the "missed n" count beside a rule that fired with no target
  statusMarkColor: '#ffcf6a', // 仮; the small state mark above a character and the floating effect words
  slowGaugeColor: '#b58cff', // 仮; the action gauge of a slowed enemy
  tauntLineColor: '#ff9a8a', // 仮; the faint line from an enemy pulled to a taunting swordsman
  tauntLineOpacity: 0.35, // 仮; how faint that line is
  effectMarkSec: 0.8, // 仮; s; a floating effect word stays
  reachColor: '#54c8ff', // 仮; the border of an enemy the chosen member or action reaches
  outReachColor: '#33475b', // 仮; the border of an enemy out of that reach
  outReachOpacity: 0.45, // 仮; how faint an enemy out of reach is shown
  airReachColor: '#ff9a8a', // 仮; the × on an enemy a melee cannot reach while it flies
  memberEmblemColor: '#e8c98f', // 仮; the code-drawn class emblem on a member card
  critColor: '#ffd25a', // 仮; a critical number and the "会心" tag
  weakColor: '#9aa7b3', // 仮; a resisted number and the "いまひとつ" tag
  interruptColor: '#7fd8ff', // 仮; the "中断！" spark and word
  ruleDragLift: 4, // 仮; px; how far a rule row rises while it is dragged
  ruleDropLine: 2, // 仮; px; the thin line at the place a dragged row will land
  ruleDropColor: '#ffc46b', // 仮; the color of that line
  ruleDragShadow: '0 8px 18px rgba(4,7,16,0.55)', // 仮; the shadow under a lifted row
  ruleDragThreshold: 3, // 仮; px; how far the pointer must move before the drop line shows
  ruleAutoNoteSec: 3, // s; how long the line beside a rule stays after a condition changes its action
  lossSceneLeadSec: 1.5, // s; how far before a loss reason's moment the scene review starts
};

// The pixel-effect layer over the fight screen. Everything here is provisional (仮).
export const PIXEL_FX_VIEW = {
  lowResDivisor: 4, // 仮; the effect layer is this many times smaller than the fight screen
  glyphGap: 1, // 仮; bitmap dots between two glyphs
  outlineDots: 1, // 仮; bitmap dots of the dark outline
  wordScales: { tag: 2, mark: 3, interrupt: 4, push: 2 }, // 仮; CSS px per bitmap dot of the Latin word marks
  ink: '#160f12', // 仮; outline and dark edge
  damage: '#f6e3b4', // 仮
  crit: '#ffd25a', // 仮
  weak: '#9aa7b3', // 仮
  ranged: '#d6e2ee', // 仮
  magic: '#b58cff', // 仮
  heal: '#7ee08a', // 仮
  slash: '#fff2cf', // 仮
  cast: '#ff9f43', // 仮
  charge: '#ff8a5a', // 仮
  taunt: '#ff9a8a', // 仮
  spark: '#7ae08a', // 仮
  core: '#fffbe8', // 仮; brightest step
  lightMix: 0.45, // 仮; how far the bright step leans to the core
  darkMix: 0.5, // 仮; how far the dark step leans to the ink
} as const;

// The color of each attribute, used by the marks, the shots, the skill names and the matchup chart. Everything here
// is provisional (仮).
export const ELEMENT_VIEW: { colors: Record<Element, string> } = {
  colors: {
    fire: '#ff8a5a',
    water: '#5ec8e6',
    wind: '#7ee0a8',
    earth: '#d8b36a',
    light: '#ffe27a',
    dark: '#b58cff',
  },
};
