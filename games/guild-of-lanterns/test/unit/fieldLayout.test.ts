import { expect, test } from 'vitest';
import { STAGE_VIEW } from '../../src/data/view.ts';
import type { EnemyKind, Row } from '../../src/data/types.ts';
import { MONSTER_SCALE } from '../../src/ui/monsters.ts';
import {
  backCenters,
  rowCenters,
  rowFrame,
  stageLayout,
  type StagePlacement,
  type StageUnit,
} from '../../src/ui/fight/layout.ts';

function foe(id: string, kind: EnemyKind, row: Row): StageUnit {
  return {
    id,
    row,
    scale: MONSTER_SCALE[kind],
    alive: true,
    flying: false,
    airborne: false,
    first: false,
    lift: 0,
  };
}

function rectOf(place: StagePlacement): { left: number; top: number; right: number; bottom: number } {
  return {
    left: place.plateLeft,
    top: place.plateTop,
    right: place.plateLeft + place.plateWidth,
    bottom: place.plateTop + place.plateHeight,
  };
}

function overlaps(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

test('the front row keeps the old gaps at 1280 wide and the back row takes them', () => {
  const frame = rowFrame(1280, 3, STAGE_VIEW.frontMargin, STAGE_VIEW.frontHeight);
  expect(frame).toEqual({ spacing: 384, base: 128 });
  const frontXs = rowCenters(3, STAGE_VIEW.frontMargin, frame.spacing);
  expect(frontXs).toEqual([256, 640, 1024]);
  expect(backCenters(1280, frontXs, frame.spacing, 2)).toEqual([448, 832]);
});

test('the guard line keeps the same places at 1280x800', () => {
  const layout = stageLayout(1280, 800, [
    foe('golem', 'golem', 'front'),
    foe('grunt-1', 'grunt', 'front'),
    foe('grunt-2', 'grunt', 'front'),
    foe('shaman', 'shaman', 'back'),
  ]);

  const golem = layout.get('golem')!;
  expect(golem.x).toBe(256);
  expect(golem.groundY).toBe(624);
  expect(golem.height).toBeCloseTo(138.24);
  expect(golem.plateWidth).toBeCloseTo(196);
  expect(golem.plateLeft).toBeCloseTo(158);
  expect(golem.plateTop).toBe(629);
  expect(golem.plateAbove).toBe(false);

  const grunt = layout.get('grunt-1')!;
  expect(grunt.x).toBe(640);
  expect(grunt.height).toBeCloseTo(115.2);
  expect(grunt.plateWidth).toBeCloseTo(172.8);
  expect(grunt.plateLeft).toBeCloseTo(553.6);

  const shaman = layout.get('shaman')!;
  expect(shaman.x).toBe(448);
  expect(shaman.groundY).toBe(352);
  expect(shaman.height).toBeCloseTo(92.16);
  expect(shaman.plateWidth).toBeCloseTo(138.24);
  expect(shaman.plateLeft).toBeCloseTo(378.88);
  expect(shaman.plateTop).toBe(357);
  expect(shaman.plateAbove).toBe(false);
  expect(shaman.hitTop).toBeCloseTo(253.84);
  expect(shaman.hitHeight).toBeCloseTo(148.16);
});

test('the pack keeps its eight name plates apart at 1280x800', () => {
  const units = [
    foe('shaman-1', 'shaman', 'back'),
    foe('shaman-2', 'shaman', 'back'),
    foe('wolf-1', 'wolf', 'front'),
    foe('wolf-2', 'wolf', 'front'),
    foe('wolf-3', 'wolf', 'front'),
    foe('wolf-4', 'wolf', 'front'),
    foe('wolf-5', 'wolf', 'front'),
    foe('wolf-6', 'wolf', 'front'),
  ];
  const layout = stageLayout(1280, 800, units);
  const places = units.map(unit => layout.get(unit.id)!);
  expect(places).toHaveLength(8);
  for (const place of places) {
    expect(place.plateWidth).toBeGreaterThan(0);
    expect(place.plateHeight).toBe(STAGE_VIEW.plateHeight);
  }
  for (let i = 0; i < places.length; i++) {
    for (let j = i + 1; j < places.length; j++) {
      expect(overlaps(rectOf(places[i]!), rectOf(places[j]!)), `plates ${i} and ${j}`).toBe(false);
    }
  }
  expect(places.map(place => place.x)).toEqual([448, 832, 160, 352, 544, 736, 928, 1120]);
});

test('a boss name plate is a little larger than an ordinary one', () => {
  const units = [{ ...foe('lord', 'forestLord', 'front'), boss: true }, foe('harpy', 'harpy', 'back')];
  const layout = stageLayout(1280, 800, units);
  const lord = layout.get('lord')!;
  const harpy = layout.get('harpy')!;
  expect(lord.plateHeight).toBe(STAGE_VIEW.plateBossHeight);
  expect(lord.plateHeight).toBeGreaterThan(harpy.plateHeight);
  expect(lord.plateWidth).toBeGreaterThan(STAGE_VIEW.plateMaxWidth);
  expect(overlaps(rectOf(lord), rectOf(harpy))).toBe(false);
});

test('a back plate moves above its picture when the stage is too short for the rows', () => {
  const units = [
    foe('grunt-1', 'grunt', 'front'),
    foe('grunt-2', 'grunt', 'front'),
    foe('grunt-3', 'grunt', 'front'),
    foe('shaman-1', 'shaman', 'back'),
    foe('shaman-2', 'shaman', 'back'),
    foe('shaman-3', 'shaman', 'back'),
    foe('shaman-4', 'shaman', 'back'),
    foe('shaman-5', 'shaman', 'back'),
  ];
  const layout = stageLayout(1280, 300, units);
  const first = layout.get('shaman-1')!;
  expect(first.x).toBeCloseTo(313.6);
  expect(first.plateAbove).toBe(true);
  expect(first.plateTop).toBeCloseTo(300 * STAGE_VIEW.backY - first.height - STAGE_VIEW.plateAboveGap - 44);
  expect(layout.get('shaman-5')!.plateAbove).toBe(false);
});
