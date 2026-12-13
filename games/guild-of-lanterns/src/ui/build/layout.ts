// Where the build screen's board puts its seats, worked out from the board's width and height and the screen's px.
// The board only writes these values to its canvas and DOM. Everything here is provisional (仮).
import { BOARD_VIEW } from '../../data/view.ts';
import { DESKTOP_BOARD, type BoardMetrics } from '../layout.ts';

export interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoardLayout {
  cellW: number;
  cellH: number;
  ally: Map<number, BoardRect>;
  enemy: Map<number, BoardRect>;
  enemyLabelY: number;
  allyLabelY: number;
  dividerY: number;
  dividerX1: number;
  dividerX2: number;
}

export function boardLayout(w: number, h: number, metrics: BoardMetrics = DESKTOP_BOARD): BoardLayout {
  const { pad, gutter, gapX, gapY, middleGap } = metrics;
  const cellW = Math.max(1, (w - pad * 2 - gutter - gapX * 2) / 3);
  const cellH = Math.max(1, (h - pad * 2 - gapY * 2 - middleGap) / 4);
  const x = pad + gutter;
  const rowY = [
    pad,
    pad + cellH + gapY,
    pad + 2 * cellH + 2 * gapY + middleGap,
    pad + 3 * cellH + 3 * gapY + middleGap,
  ];
  const ally = new Map<number, BoardRect>();
  const enemy = new Map<number, BoardRect>();
  for (let col = 0; col < 3; col++) {
    const cellX = x + col * (cellW + gapX);
    ally.set(col + 1, { x: cellX, y: rowY[2]!, w: cellW, h: cellH });
    ally.set(col + 4, { x: cellX, y: rowY[3]!, w: cellW, h: cellH });
    enemy.set(col + 1, { x: cellX, y: rowY[1]!, w: cellW, h: cellH });
    enemy.set(col + 4, { x: cellX, y: rowY[0]!, w: cellW, h: cellH });
  }
  return {
    cellW,
    cellH,
    ally,
    enemy,
    enemyLabelY: rowY[1]! + cellH / 2,
    allyLabelY: rowY[2]! + cellH / 2,
    dividerY: (rowY[1]! + cellH + rowY[2]!) / 2,
    dividerX1: pad,
    dividerX2: w - pad,
  };
}

export function allyAnchor(rect: BoardRect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h * BOARD_VIEW.allyFaceCenterRatio };
}

export function allyRadius(rect: BoardRect, metrics: BoardMetrics = DESKTOP_BOARD): number {
  return Math.min(metrics.allyFaceRadius, rect.w / 2 - 4, rect.h * 0.4);
}

export function enemyAnchor(rect: BoardRect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h * BOARD_VIEW.enemyArtCenterRatio };
}

export function enemyRadius(rect: BoardRect): number {
  return Math.min(rect.h * BOARD_VIEW.enemyArtRadiusRatio, rect.w / 2 - 4);
}
