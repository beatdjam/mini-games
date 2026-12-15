// The stage's and the board's sizes on a screen, worked out from the screen's width and height alone. The values are
// the px of STAGE_VIEW and BOARD_VIEW at DESKTOP_VIEW, shrunk on a smaller screen; a portrait name plate keeps its
// desktop height so its HP numbers stay inside it. Everything here is provisional (仮).
import { BOARD_VIEW, STAGE_VIEW } from '../data/view.ts';

// The screen the current look is drawn for. Everything here is provisional (仮).
export const DESKTOP_VIEW = { width: 1280, height: 800 } as const;

// The smallest share of the desktop's px a screen keeps. Everything here is provisional (仮).
export const LAYOUT_MIN_SCALE = 0.75;

// The smallest share on a phone held upright, where the screen is narrow and tall. Everything here is provisional (仮).
export const PORTRAIT_MIN_SCALE = 0.5;

// The widest screen that counts as a phone held upright, and the point where a taller-than-wide screen does too.
export const PORTRAIT_MAX_WIDTH = 600;

// A name plate draws its rows at fixed px from its top, so a portrait screen keeps the desktop height for it even while
// the rest of the stage shrinks. Everything here is provisional (仮).
export const PORTRAIT_PLATE_HEIGHT = STAGE_VIEW.plateHeight;
export const PORTRAIT_PLATE_BOSS_HEIGHT = STAGE_VIEW.plateBossHeight;

// Whether the screen is a phone held upright: narrow, or longer than it is wide.
export function isPortraitView(width: number, height: number): boolean {
  return width <= PORTRAIT_MAX_WIDTH || height > width;
}

// The stage's px at a screen size. Everything here is provisional (仮).
export interface StageMetrics {
  frontMargin: number;
  backMargin: number;
  frontHeight: number;
  backHeight: number;
  plateSideGap: number;
  plateAboveGap: number;
  plateGap: number;
  plateHeight: number;
  plateBossHeight: number;
  plateBossExtraWidth: number;
  plateMinWidth: number;
  plateMaxWidth: number;
  platePad: number;
  plateNameSize: number;
  plateTagSize: number;
  plateHpSize: number;
  plateHpHeight: number;
  plateGaugeHeight: number;
  sinkDrop: number;
  shakeAmp: number;
}

// The board's px at a screen size. Everything here is provisional (仮).
export interface BoardMetrics {
  pad: number;
  gutter: number;
  gapX: number;
  gapY: number;
  middleGap: number;
  allyFacePx: number;
  allyFaceRadius: number;
  nameSize: number;
  nameHpGap: number;
  seatSize: number;
  markSize: number;
  countSize: number;
  sideSize: number;
  hpBarHeight: number;
  hpBarBottom: number;
  hpBarPad: number;
  selectedRing: number;
  selectedGap: number;
  arrowWidth: number;
  arrowHead: number;
  arrowGap: number;
  airMarkWidth: number;
  emptyDash: number;
}

// How much of the desktop's px this screen keeps: 1 at DESKTOP_VIEW and larger, never below the screen's smallest share.
export function layoutScale(width: number, height: number): number {
  const share = Math.min(width / DESKTOP_VIEW.width, height / DESKTOP_VIEW.height);
  const smallest = isPortraitView(width, height) ? PORTRAIT_MIN_SCALE : LAYOUT_MIN_SCALE;
  return Math.min(1, Math.max(smallest, share));
}

export function stageMetrics(width: number, height: number): StageMetrics {
  const scale = layoutScale(width, height);
  return {
    frontMargin: STAGE_VIEW.frontMargin * scale,
    backMargin: STAGE_VIEW.backMargin * scale,
    frontHeight: STAGE_VIEW.frontHeight * scale,
    backHeight: STAGE_VIEW.backHeight * scale,
    plateSideGap: STAGE_VIEW.plateSideGap * scale,
    plateAboveGap: STAGE_VIEW.plateAboveGap * scale,
    plateGap: STAGE_VIEW.plateGap * scale,
    plateHeight: isPortraitView(width, height) ? PORTRAIT_PLATE_HEIGHT : STAGE_VIEW.plateHeight * scale,
    plateBossHeight: isPortraitView(width, height) ? PORTRAIT_PLATE_BOSS_HEIGHT : STAGE_VIEW.plateBossHeight * scale,
    plateBossExtraWidth: STAGE_VIEW.plateBossExtraWidth * scale,
    plateMinWidth: STAGE_VIEW.plateMinWidth * scale,
    plateMaxWidth: STAGE_VIEW.plateMaxWidth * scale,
    platePad: STAGE_VIEW.platePad * scale,
    plateNameSize: STAGE_VIEW.plateNameSize * scale,
    plateTagSize: STAGE_VIEW.plateTagSize * scale,
    plateHpSize: STAGE_VIEW.plateHpSize * scale,
    plateHpHeight: STAGE_VIEW.plateHpHeight * scale,
    plateGaugeHeight: STAGE_VIEW.plateGaugeHeight * scale,
    sinkDrop: STAGE_VIEW.sinkDrop * scale,
    shakeAmp: STAGE_VIEW.shakeAmp * scale,
  };
}

export function boardMetrics(width: number, height: number): BoardMetrics {
  const scale = layoutScale(width, height);
  return {
    pad: BOARD_VIEW.pad * scale,
    gutter: BOARD_VIEW.gutter * scale,
    gapX: BOARD_VIEW.gapX * scale,
    gapY: BOARD_VIEW.gapY * scale,
    middleGap: BOARD_VIEW.middleGap * scale,
    allyFacePx: BOARD_VIEW.allyFacePx * scale,
    allyFaceRadius: BOARD_VIEW.allyFaceRadius * scale,
    nameSize: BOARD_VIEW.nameSize * scale,
    nameHpGap: BOARD_VIEW.nameHpGap * scale,
    seatSize: BOARD_VIEW.seatSize * scale,
    markSize: BOARD_VIEW.markSize * scale,
    countSize: BOARD_VIEW.countSize * scale,
    sideSize: BOARD_VIEW.sideSize * scale,
    hpBarHeight: BOARD_VIEW.hpBarHeight * scale,
    hpBarBottom: BOARD_VIEW.hpBarBottom * scale,
    hpBarPad: BOARD_VIEW.hpBarPad * scale,
    selectedRing: BOARD_VIEW.selectedRing * scale,
    selectedGap: BOARD_VIEW.selectedGap * scale,
    arrowWidth: BOARD_VIEW.arrowWidth * scale,
    arrowHead: BOARD_VIEW.arrowHead * scale,
    arrowGap: BOARD_VIEW.arrowGap * scale,
    airMarkWidth: BOARD_VIEW.airMarkWidth * scale,
    emptyDash: BOARD_VIEW.emptyDash * scale,
  };
}

// The values at DESKTOP_VIEW, for a caller that has no screen to read.
export const DESKTOP_STAGE = stageMetrics(DESKTOP_VIEW.width, DESKTOP_VIEW.height);
export const DESKTOP_BOARD = boardMetrics(DESKTOP_VIEW.width, DESKTOP_VIEW.height);
