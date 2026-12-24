// From the way the fingers move to the controls, and on to what the mech does with them.
import { beforeEach, expect, test } from 'vitest';
import { createTouchPad, STICK_R, type TouchPad } from '../../src/app/touchPad.ts';
import { seedDice } from '../../src/logic/dice.ts';
import { newSortie, stepSortie } from '../../src/logic/sortie.ts';
import type { Game, GameEvents } from '../../src/logic/types.ts';

const WIDTH = 844;
const FRAME = 1 / 60;
const SHIELD = { x: 750, y: 300 };
let pad: TouchPad;
let yaw = 0;
let pitch = 0;
beforeEach(() => {
  yaw = 0;
  pitch = 0;
  pad = createTouchPad({
    width: () => WIDTH,
    look(dYaw, dPitch) {
      yaw += dYaw;
      pitch += dPitch;
    },
  });
});
const nothing = { mx: 0, mz: 0, fire: false, guard: false, dash: false };

test('the left half is a stick that starts where the finger lands', () => {
  pad.down(1, 200, 250, null);
  expect(pad.read()).toMatchObject({ mx: 0, mz: 0 });
  pad.move(1, 200, 250 - STICK_R / 2);
  expect(pad.read().mz).toBeCloseTo(0.5);
  pad.move(1, 200 + STICK_R * 3, 250);
  expect(pad.read().mx).toBeCloseTo(1);
  expect(pad.stick()).toMatchObject({ x: 200, y: 250, knobX: STICK_R });
  expect(yaw).toBe(0);
  pad.up(1);
  expect(pad.read()).toMatchObject({ mx: 0, mz: 0 });
  expect(pad.stick()).toBeNull();
});
test('the stick keeps its finger across the middle and off the screen', () => {
  pad.down(1, 60, 250, null);
  pad.move(1, 700, 250);
  expect(pad.read().mx).toBeCloseTo(1);
  pad.move(1, -40, 250);
  expect(pad.read().mx).toBeCloseTo(-1);
  expect(yaw).toBe(0);
});
test('a finger on the right half turns the view: right is right, up is up', () => {
  pad.down(1, 600, 200, null);
  pad.move(1, 640, 180);
  expect(yaw).toBeLessThan(0);
  expect(pitch).toBeGreaterThan(0);
  expect(pad.read()).toEqual(nothing);
});
test('the finger on the shield turns the view and keeps the shield up, wherever it slides', () => {
  pad.down(1, SHIELD.x, SHIELD.y, 'shield');
  pad.move(1, SHIELD.x - 300, SHIELD.y);
  expect(yaw).toBeGreaterThan(1);
  expect(pad.read()).toEqual({ ...nothing, guard: true });
  pad.up(1);
  expect(pad.read()).toEqual(nothing);
});
test('a finger pushed against the right edge keeps turning; one that landed there does not', () => {
  pad.down(1, SHIELD.x, SHIELD.y, 'shield');
  pad.tick(FRAME);
  expect(yaw).toBe(0);
  pad.move(1, WIDTH - 2, SHIELD.y);
  const dragged = yaw;
  for (let i = 0; i < 60; i++) pad.tick(FRAME);
  expect(yaw).toBeLessThan(dragged - 1);
  pad.up(1);
  const let0 = yaw;
  pad.down(2, WIDTH - 5, 100, null);
  pad.tick(FRAME);
  expect(yaw).toBe(let0);
});
test('moving, aiming behind the shield and charging go on together, each with its own finger', () => {
  pad.down(1, 150, 250, null);
  pad.down(2, SHIELD.x, SHIELD.y, 'shield');
  pad.move(1, 150, 250 - STICK_R);
  pad.move(2, SHIELD.x - 40, SHIELD.y);
  pad.down(3, 750, 180, 'charge');
  expect(pad.read()).toMatchObject({ mz: 1, guard: true, fire: true });
  expect(yaw).toBeGreaterThan(0);
  pad.up(2); // the shield's finger goes first; the stick stays
  pad.up(3);
  pad.tick(1);
  expect(pad.read()).toEqual({ ...nothing, mz: 1 });
});
test('a second finger takes a part over, and the end of the first changes nothing', () => {
  pad.down(1, SHIELD.x, SHIELD.y, 'shield');
  pad.down(2, SHIELD.x, SHIELD.y, 'shield');
  pad.up(1);
  expect(pad.held('shield')).toBe(true);
  pad.up(2);
  expect(pad.held('shield')).toBe(false);
});
test('a dash waits until the rules have taken it, even when the finger is gone', () => {
  pad.down(1, 650, 320, 'dash');
  pad.up(1);
  expect(pad.read().dash).toBe(true);
  pad.dashDone();
  expect(pad.read().dash).toBe(false);
});
test('after a pause no finger is left, and one still on the glass does nothing', () => {
  pad.down(1, 150, 250, null);
  pad.move(1, 150, 190);
  pad.down(2, SHIELD.x, SHIELD.y, 'shield');
  pad.down(3, 750, 180, 'charge');
  pad.down(4, 650, 320, 'dash');
  pad.release();
  pad.move(1, 100, 100);
  pad.move(2, 100, 100);
  expect(pad.read()).toEqual(nothing);
  expect(yaw).toBe(0);
});

function play(g: Game, sec: number): void {
  for (let i = 0; i < sec / FRAME; i++) {
    pad.tick(FRAME);
    stepSortie(g, { ...pad.read(), yaw, aim: null }, FRAME);
    pad.dashDone();
  }
}
function sortie(): { g: Game; heard: (keyof GameEvents)[] } {
  seedDice(1);
  const heard: (keyof GameEvents)[] = [];
  return { g: newSortie('church', type => heard.push(type)), heard };
}
test('letting the shield button go throws back what it took', () => {
  const { g, heard } = sortie();
  pad.down(1, SHIELD.x, SHIELD.y, 'shield');
  play(g, 0.4);
  expect(g.mech.guard).toBe(1);
  g.mech.took = 30;
  pad.up(1);
  play(g, 0.3);
  expect(heard).toContain('returnFire');
});
test.each([
  ['a short tap alone', false],
  ['a tap with the shield held', true],
])('the charge button lets the pressure go: %s', (_, shield) => {
  const { g, heard } = sortie();
  if (shield) pad.down(1, SHIELD.x, SHIELD.y, 'shield');
  play(g, 0.4);
  g.mech.press = 60;
  pad.down(2, 750, 180, 'charge');
  play(g, 0.03);
  pad.up(2);
  play(g, 0.3);
  expect(heard.filter(type => type === 'charge')).toHaveLength(1);
  expect(g.mech.press).toBeLessThan(60);
});
