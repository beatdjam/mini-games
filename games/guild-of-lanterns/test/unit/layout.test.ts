import { expect, test } from 'vitest';
import { boardMetrics, isPortraitView, layoutScale, stageMetrics } from '../../src/ui/layout.ts';

test('the stage keeps the old px at 1280x800', () => {
  expect(stageMetrics(1280, 800)).toEqual({
    frontMargin: 64,
    backMargin: 96,
    frontHeight: 128,
    backHeight: 96,
    plateSideGap: 4,
    plateAboveGap: 5,
    plateGap: 5,
    plateHeight: 44,
    plateBossHeight: 50,
    plateBossExtraWidth: 24,
    plateMinWidth: 120,
    plateMaxWidth: 196,
    platePad: 6,
    plateNameSize: 13,
    plateTagSize: 10,
    plateHpSize: 11,
    plateHpHeight: 6,
    plateGaugeHeight: 3,
    sinkDrop: 26,
    shakeAmp: 5,
  });
});

test('the board keeps the old px at 1280x800', () => {
  expect(boardMetrics(1280, 800)).toEqual({
    pad: 12,
    gutter: 46,
    gapX: 10,
    gapY: 8,
    middleGap: 22,
    allyFacePx: 76,
    allyFaceRadius: 38,
    nameSize: 12,
    nameHpGap: 9,
    seatSize: 10,
    markSize: 10,
    countSize: 11,
    sideSize: 11,
    hpBarHeight: 5,
    hpBarBottom: 3,
    hpBarPad: 18,
    selectedRing: 3,
    selectedGap: 4,
    arrowWidth: 3,
    arrowHead: 12,
    arrowGap: 7,
    airMarkWidth: 4,
    emptyDash: 5,
  });
});

test('a 390x844 screen keeps half of the desktop px', () => {
  expect(stageMetrics(390, 844)).toEqual({
    frontMargin: 32,
    backMargin: 48,
    frontHeight: 64,
    backHeight: 48,
    plateSideGap: 2,
    plateAboveGap: 2.5,
    plateGap: 2.5,
    plateHeight: 44,
    plateBossHeight: 50,
    plateBossExtraWidth: 12,
    plateMinWidth: 60,
    plateMaxWidth: 98,
    platePad: 3,
    plateNameSize: 6.5,
    plateTagSize: 5,
    plateHpSize: 5.5,
    plateHpHeight: 3,
    plateGaugeHeight: 1.5,
    sinkDrop: 13,
    shakeAmp: 2.5,
  });
  expect(boardMetrics(390, 844)).toEqual({
    pad: 6,
    gutter: 23,
    gapX: 5,
    gapY: 4,
    middleGap: 11,
    allyFacePx: 38,
    allyFaceRadius: 19,
    nameSize: 6,
    nameHpGap: 4.5,
    seatSize: 5,
    markSize: 5,
    countSize: 5.5,
    sideSize: 5.5,
    hpBarHeight: 2.5,
    hpBarBottom: 1.5,
    hpBarPad: 9,
    selectedRing: 1.5,
    selectedGap: 2,
    arrowWidth: 1.5,
    arrowHead: 6,
    arrowGap: 3.5,
    airMarkWidth: 2,
    emptyDash: 2.5,
  });
});

test('the px shrink with the screen but never past the smallest share', () => {
  expect(layoutScale(1280, 800)).toBe(1);
  expect(layoutScale(1920, 1080)).toBe(1);
  expect(layoutScale(1024, 800)).toBeCloseTo(0.8);
  expect(layoutScale(700, 500)).toBe(0.75);
  expect(layoutScale(390, 844)).toBe(0.5);
  expect(layoutScale(320, 568)).toBe(0.5);
});

test('a narrow or taller-than-wide screen is a phone held upright', () => {
  expect(isPortraitView(390, 844)).toBe(true);
  expect(isPortraitView(600, 400)).toBe(true);
  expect(isPortraitView(601, 900)).toBe(true);
  expect(isPortraitView(1280, 800)).toBe(false);
  expect(isPortraitView(900, 600)).toBe(false);
});
