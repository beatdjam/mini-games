import { expect, test } from 'vitest';
import { BOARD_VIEW } from '../../src/data/view.ts';
import { allyAnchor, allyRadius, boardLayout, enemyAnchor, enemyRadius } from '../../src/ui/build/layout.ts';

test('the board keeps the old places at 1280x800', () => {
  const layout = boardLayout(1280, 800);

  expect(layout.cellW).toBeCloseTo(1190 / 3);
  expect(layout.cellH).toBeCloseTo(184.5);
  expect(layout.enemy.get(1)).toEqual({ x: 58, y: 204.5, w: layout.cellW, h: 184.5 });
  expect(layout.enemy.get(4)).toEqual({ x: 58, y: 12, w: layout.cellW, h: 184.5 });
  expect(layout.ally.get(1)).toEqual({ x: 58, y: 419, w: layout.cellW, h: 184.5 });
  expect(layout.ally.get(4)).toEqual({ x: 58, y: 611.5, w: layout.cellW, h: 184.5 });
  expect(layout.enemy.get(3)!.x).toBeCloseTo(58 + 2 * (layout.cellW + BOARD_VIEW.gapX));
  expect(layout.enemyLabelY).toBeCloseTo(296.75);
  expect(layout.allyLabelY).toBeCloseTo(511.25);
  expect(layout.dividerY).toBeCloseTo(404);
  expect(layout.dividerX1).toBe(12);
  expect(layout.dividerX2).toBe(1268);
});

test('the arrows start and end on the same points at 1280x800', () => {
  const layout = boardLayout(1280, 800);
  const ally = layout.ally.get(1)!;
  const enemy = layout.enemy.get(1)!;

  expect(allyAnchor(ally)).toEqual({ x: 58 + layout.cellW / 2, y: 419 + 184.5 * BOARD_VIEW.allyFaceCenterRatio });
  expect(allyAnchor(ally).y).toBeCloseTo(481.73);
  expect(allyRadius(ally)).toBe(BOARD_VIEW.allyFaceRadius);
  expect(enemyAnchor(enemy)).toEqual({ x: 58 + layout.cellW / 2, y: 204.5 + 184.5 * BOARD_VIEW.enemyArtCenterRatio });
  expect(enemyAnchor(enemy).y).toBeCloseTo(281.99);
  expect(enemyRadius(enemy)).toBeCloseTo(55.35);
});

test('the board follows the width and height it is given', () => {
  const layout = boardLayout(640, 400);

  expect(layout.cellW).toBeCloseTo(550 / 3);
  expect(layout.cellH).toBeCloseTo(84.5);
  expect(layout.ally.get(1)!.y).toBeCloseTo(12 + 2 * 84.5 + 2 * BOARD_VIEW.gapY + BOARD_VIEW.middleGap);
  expect(layout.allyLabelY).toBeCloseTo(12 + 2 * 84.5 + 2 * BOARD_VIEW.gapY + BOARD_VIEW.middleGap + 84.5 / 2);
  expect(layout.dividerX2).toBe(628);
  expect(allyRadius(layout.ally.get(1)!)).toBeCloseTo(84.5 * 0.4);
  expect(enemyRadius(layout.enemy.get(1)!)).toBeCloseTo(84.5 * BOARD_VIEW.enemyArtRadiusRatio);
});

test('an empty board still gives each cell a size of at least one', () => {
  const layout = boardLayout(0, 0);

  expect(layout.cellW).toBe(1);
  expect(layout.cellH).toBe(1);
  expect(layout.dividerX2).toBe(-12);
});
