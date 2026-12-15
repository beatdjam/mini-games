// Where the enemies stand and where their name plates go, worked out from the stage's width and height and the
// screen's px. The stage only writes these values to its DOM and canvas. Everything here is provisional (仮).
import { STAGE_VIEW } from '../../data/view.ts';
import type { Row } from '../../data/types.ts';
import { DESKTOP_STAGE, type StageMetrics } from '../layout.ts';

// The air a hit area keeps above the picture and below the plate (px). Everything here is provisional (仮).
const HIT_MARGIN = 6;

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export interface StageUnit {
  id: string;
  row: Row;
  scale: number | null; // the body's height against its row's base height; null leaves the unit out
  alive: boolean;
  flying: boolean; // has the flying trait
  airborne: boolean; // a flying enemy is up now
  first: boolean; // the first layout of this battle, where a flying enemy starts in the air
  lift: number; // px; how high a flying enemy is drawn now
  boss?: boolean; // the enemy is a boss, so its name plate is a little larger
}

export interface StagePlacement {
  x: number;
  groundY: number;
  height: number;
  lift: number; // px; how high the enemy is drawn for this placement
  plateWidth: number;
  plateAbove: boolean;
  plateLeft: number;
  plateTop: number;
  plateHeight: number;
  hitTop: number;
  hitHeight: number;
}

interface RowFrame {
  spacing: number;
  base: number;
}

export function rowFrame(width: number, count: number, margin: number, baseHeight: number): RowFrame {
  const usable = Math.max(1, width - margin * 2);
  const spacing = usable / Math.max(1, count);
  return { spacing, base: Math.min(baseHeight, spacing * STAGE_VIEW.spacingFill) };
}

export function rowCenters(count: number, margin: number, spacing: number): number[] {
  return Array.from({ length: count }, (_, index) => margin + spacing * (index + 0.5));
}

// The back row takes the gaps of the front row: every slot sits half a front cell past a front body, so no back
// enemy stands straight above one. Each back enemy snaps to the nearest free slot; a crowd larger than the gaps
// falls back to its own even spacing, and the plates below take care of the rest.
export function backCenters(
  width: number,
  frontXs: readonly number[],
  frontSpacing: number,
  count: number,
  metrics: StageMetrics = DESKTOP_STAGE,
): number[] {
  if (count === 0) return [];
  const usable = Math.max(1, width - metrics.backMargin * 2);
  const own = rowCenters(count, metrics.backMargin, usable / count);
  if (!frontXs.length) return own;
  const half = frontSpacing * STAGE_VIEW.backShift;
  const slots = [frontXs[0]! - half, ...frontXs.map(x => x + half)];
  const inset = metrics.plateMaxWidth / 2;
  if (count > slots.length) {
    // Too many for the front gaps: keep the row's own spacing. An odd count has one enemy at the row's middle,
    // so the whole row stops half a back cell past it; an even count holds no middle slot already.
    const shift = count % 2 === 1 ? (usable / count) * STAGE_VIEW.backShift : 0;
    return own.map(x => Math.min(width - inset, Math.max(inset, x + shift)));
  }
  const taken = new Set<number>();
  return own.map(x => {
    let best = 0;
    let bestDistance = Infinity;
    slots.forEach((slot, index) => {
      if (taken.has(index)) return;
      const distance = Math.abs(slot - x);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    taken.add(best);
    return Math.min(width - inset, Math.max(inset, slots[best]!));
  });
}

// The placement of every enemy whose kind is known, keyed by the enemy's id. `width` and `height` are the stage's
// own size in px, and `metrics` is the screen's px.
export function stageLayout(
  width: number,
  height: number,
  units: readonly StageUnit[],
  metrics: StageMetrics = DESKTOP_STAGE,
): Map<string, StagePlacement> {
  const front = units.filter(unit => unit.row === 'front');
  const back = units.filter(unit => unit.row === 'back');
  const frontFrame = rowFrame(width, front.length, metrics.frontMargin, metrics.frontHeight);
  const backFrame = rowFrame(width, back.length, metrics.backMargin, metrics.backHeight);
  const frontXs = rowCenters(front.length, metrics.frontMargin, frontFrame.spacing);
  const backXs = backCenters(width, frontXs, frontFrame.spacing, back.length, metrics);
  const placements = new Map<string, StagePlacement>();
  placeRow(placements, front, STAGE_VIEW.frontY, frontFrame.spacing, frontFrame.base, frontXs, height, metrics);
  placeRow(placements, back, STAGE_VIEW.backY, backFrame.spacing, backFrame.base, backXs, height, metrics);
  placePlates(placements, units, metrics);
  return placements;
}

function placeRow(
  placements: Map<string, StagePlacement>,
  list: readonly StageUnit[],
  yRatio: number,
  spacing: number,
  base: number,
  xs: readonly number[],
  height: number,
  metrics: StageMetrics,
): void {
  if (!list.length) return;
  // Keep two plates of one row apart: the widest a plate may grow is the nearest gap between the row's bodies.
  const pitch = xs.length > 1 ? Math.min(...xs.slice(1).map((next, i) => next - (xs[i] ?? 0))) : spacing;
  list.forEach((unit, index) => {
    if (unit.scale === null) return;
    const x = xs[index] ?? 0;
    const groundY = height * yRatio;
    const bodyHeight = base * unit.scale;
    const maxWidth = metrics.plateMaxWidth + (unit.boss ? metrics.plateBossExtraWidth : 0);
    const naturalWidth = Math.min(maxWidth, bodyHeight * 1.5 + (unit.boss ? metrics.plateBossExtraWidth : 0));
    const plateWidth = Math.max(metrics.plateMinWidth, Math.min(naturalWidth, pitch - metrics.plateSideGap));
    const lift = unit.first && unit.flying && unit.airborne ? bodyHeight * STAGE_VIEW.flyLift : unit.lift;
    placements.set(unit.id, {
      x,
      groundY,
      height: bodyHeight,
      plateWidth,
      plateAbove: false,
      plateLeft: 0,
      plateTop: 0,
      plateHeight: unit.boss ? metrics.plateBossHeight : metrics.plateHeight,
      hitTop: 0,
      hitHeight: 0,
      lift,
    });
  });
}

// A back plate that would cover a front enemy's head (the top half of its picture) moves above its own picture,
// so the front face stays clear. Every plate also writes its rectangle for the tests, and its hit area grows to
// reach a lifted plate.
function placePlates(
  placements: Map<string, StagePlacement>,
  units: readonly StageUnit[],
  metrics: StageMetrics,
): void {
  const heads: Rect[] = [];
  for (const unit of units) {
    if (unit.row !== 'front' || !unit.alive) continue;
    const place = placements.get(unit.id);
    if (!place) continue;
    const top = place.groundY - place.lift - place.height;
    heads.push({
      left: place.x - place.height / 2,
      top,
      right: place.x + place.height / 2,
      bottom: top + place.height * STAGE_VIEW.plateArtHeadRatio,
    });
  }
  for (const unit of units) {
    const place = placements.get(unit.id);
    if (!place) continue;
    const plateHeight = place.plateHeight;
    const plateLeft = place.x - place.plateWidth / 2;
    const belowTop = place.groundY + metrics.plateGap;
    const aboveTop = place.groundY - place.lift - place.height - metrics.plateAboveGap - plateHeight;
    const art: Rect = {
      left: place.x - place.height / 2,
      top: place.groundY - place.lift - place.height,
      right: place.x + place.height / 2,
      bottom: place.groundY - place.lift,
    };
    const below: Rect = {
      left: plateLeft,
      top: belowTop,
      right: plateLeft + place.plateWidth,
      bottom: belowTop + plateHeight,
    };
    const above = unit.row === 'back' && heads.some(head => overlaps(below, head) || overlaps(art, head));
    const maxLift = unit.flying ? place.height * STAGE_VIEW.flyLift : 0;
    const lifted = above ? plateHeight + metrics.plateAboveGap : 0;
    place.plateAbove = above;
    place.plateLeft = plateLeft;
    place.plateTop = above ? aboveTop : belowTop;
    place.hitTop = place.groundY - place.height - maxLift - HIT_MARGIN - lifted;
    place.hitHeight = place.height + maxLift + plateHeight + HIT_MARGIN * 2 + lifted;
  }
}
