// The page's own values. Everything here is provisional (仮): the battle's values live in src/data/tune.ts.
import type { Element } from './types.ts';

// The four stage backgrounds, one per league. Everything here is provisional (仮).
export type BattleBackdropId = 'novice' | 'horde' | 'crypt' | 'deep';

export interface BattleBackdrop {
  shape: 'wall' | 'forest' | 'crypt' | 'cave';
  skyTop: string;
  skyMid: string;
  ground: string;
  far: string; // the far silhouettes (wall, trees, tombs, rocks)
  farOpacity: number;
  fog: string;
  fogOpacity: number;
  light: string; // the warm pool from the party's lanterns
  lightOpacity: number;
}

export const BATTLE_BACKDROPS: Record<BattleBackdropId, BattleBackdrop> = {
  // The novice league: an arena's stone wall.
  novice: {
    shape: 'wall',
    skyTop: '#151a24',
    skyMid: '#241c18',
    ground: '#2e2116',
    far: '#20242e',
    farOpacity: 0.7,
    fog: 'rgba(150,160,190,0.14)',
    fogOpacity: 1,
    light: 'rgba(255,170,80,0.55)',
    lightOpacity: 1,
  },
  // The horde and the gale: a forest.
  horde: {
    shape: 'forest',
    skyTop: '#121a18',
    skyMid: '#201c16',
    ground: '#2a2114',
    far: '#1b2720',
    farOpacity: 0.72,
    fog: 'rgba(140,170,150,0.13)',
    fogOpacity: 1,
    light: 'rgba(255,180,90,0.52)',
    lightOpacity: 1,
  },
  // The crypt and the storm below it: a crypt forest.
  crypt: {
    shape: 'crypt',
    skyTop: '#141826',
    skyMid: '#231c1a',
    ground: '#2e2016',
    far: '#181c2a',
    farOpacity: 0.78,
    fog: 'rgba(120,130,160,0.16)',
    fogOpacity: 1,
    light: 'rgba(255,170,80,0.55)',
    lightOpacity: 1,
  },
  // The deep matches: a cave.
  deep: {
    shape: 'cave',
    skyTop: '#0f141c',
    skyMid: '#1a1a1e',
    ground: '#281d15',
    far: '#151a22',
    farOpacity: 0.82,
    fog: 'rgba(120,140,170,0.12)',
    fogOpacity: 1,
    light: 'rgba(255,165,75,0.5)',
    lightOpacity: 1,
  },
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
  flyLift: 0.42, // ratio of the body height a flying enemy floats above the ground
  plateGap: 5, // px; between the ground line and the name plate
  plateHeight: 32, // px
  plateMinWidth: 104, // px
  plateMaxWidth: 180, // px
  platePad: 6, // px
  plateFill: 'rgba(12,16,32,0.82)', // 仮
  plateBorder: '#5c6aa6', // 仮
  plateTarget: '#ffc46b', // 仮
  plateReach: '#54c8ff', // 仮
  plateName: '#eef0fa', // 仮
  plateInk: '#0a0d18', // 仮
  plateTag: '#cfd8e8', // 仮
  hpFill: '#7ae08a', // 仮
  hpLow: '#ff6b5a', // 仮
  hpTrack: '#252c4a', // 仮
  gaugeFill: '#7fd8ff', // 仮
  downedPlate: 'rgba(34,40,60,0.78)', // 仮
  weakMark: '#ffe9a0', // 仮
  castRing: '#ff9f43', // 仮
  chargeRing: '#ff8a5a', // 仮
  sparkSec: 0.34, // s; a hit spark grows and fades
  sinkSec: 0.45, // s; a downed enemy sinks and fades
  sinkDrop: 26, // px; how far a downed enemy sinks
  shakeSec: 0.24, // s; the stage shakes on a crit or a weak-point hit
  shakeAmp: 5, // px
};

// The build screen's board: two facing 2x3 grids with a token on each seat. Everything here is provisional (仮).
export const BOARD_VIEW = {
  pad: 12, // px; free space at the board's edge
  gutter: 46, // px; the side label's column on the left
  gapX: 10, // px; between two columns
  gapY: 8, // px; between two rows of one side
  middleGap: 22, // px; between the enemy grid and the party grid
  tokenCenterRatio: 0.38, // ratio of a cell's height where a token's centre sits
  tokenRadiusRatio: 0.36, // ratio of a cell's height; capped by `tokenMaxRadius`
  tokenWidthRatio: 0.22, // ratio of a cell's width; capped by `tokenMaxRadius`
  tokenMaxRadius: 34, // px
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
  hpPctSteps: [25, 30, 50, 75] as const, // the HP thresholds the builder offers (%)
  attackSec: 0.22, // s; a line or a shot from the actor to a target
  floatSec: 0.7, // s; a damage or heal number floats up and fades
  downSlowSec: 0.45, // s; extra wait on the frame where someone falls
  ruleFlashSec: 0.9, // s; a matched rule row stays lit
  betweenSec: 1.1, // s; the pause between floors that shows the cleared floor and the retreat check
  pushSec: 0.4, // s; a pushed character slides into the front row
  pushDist: 56, // px; how far the slide starts behind the front row
  pushMarkSec: 0.8, // s; the short "front" mark above a pushed character
  deadRuleOpacity: 0.45, // 仮; how faint a rule that can never be read is shown
  deadRuleColor: '#8aa0b3', // 仮; the note under a rule that can never be read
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
};

// The color of each attribute, used by the marks, the shots, the skill names and the matchup chart. Everything here
// is provisional (仮).
export const ELEMENT_VIEW: { colors: Record<Element, string> } = {
  colors: {
    fire: '#ff8a5a',
    water: '#5ab0ff',
    wind: '#7ee0a8',
    earth: '#d8b36a',
    light: '#ffe27a',
    dark: '#b58cff',
  },
};
