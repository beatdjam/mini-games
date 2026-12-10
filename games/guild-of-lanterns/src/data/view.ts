// The page's own values. Everything here is provisional (仮): the battle's values live in src/data/tune.ts.
import type { Element } from './types.ts';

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
