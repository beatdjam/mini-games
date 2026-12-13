import { expect, test } from 'vitest';
import { boardMetrics, layoutScale, stageMetrics } from '../../src/ui/layout.ts';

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

test('a 390x844 screen keeps three quarters of the desktop px', () => {
  expect(stageMetrics(390, 844)).toEqual({
    frontMargin: 48,
    backMargin: 72,
    frontHeight: 96,
    backHeight: 72,
    plateSideGap: 3,
    plateAboveGap: 3.75,
    plateGap: 3.75,
    plateHeight: 33,
    plateMinWidth: 90,
    plateMaxWidth: 147,
    platePad: 4.5,
    plateNameSize: 9.75,
    plateTagSize: 7.5,
    plateHpSize: 8.25,
    plateHpHeight: 4.5,
    plateGaugeHeight: 2.25,
    sinkDrop: 19.5,
    shakeAmp: 3.75,
  });
  expect(boardMetrics(390, 844)).toEqual({
    pad: 9,
    gutter: 34.5,
    gapX: 7.5,
    gapY: 6,
    middleGap: 16.5,
    allyFacePx: 57,
    allyFaceRadius: 28.5,
    nameSize: 9,
    nameHpGap: 6.75,
    seatSize: 7.5,
    markSize: 7.5,
    countSize: 8.25,
    sideSize: 8.25,
    hpBarHeight: 3.75,
    hpBarBottom: 2.25,
    hpBarPad: 13.5,
    selectedRing: 2.25,
    selectedGap: 3,
    arrowWidth: 2.25,
    arrowHead: 9,
    arrowGap: 5.25,
    airMarkWidth: 3,
    emptyDash: 3.75,
  });
});

test('the px shrink with the screen but never past the smallest share', () => {
  expect(layoutScale(1280, 800)).toBe(1);
  expect(layoutScale(1920, 1080)).toBe(1);
  expect(layoutScale(1024, 800)).toBeCloseTo(0.8);
  expect(layoutScale(390, 844)).toBe(0.75);
  expect(layoutScale(320, 568)).toBe(0.75);
});
