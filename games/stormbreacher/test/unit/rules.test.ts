import { beforeEach, expect, test } from 'vitest';
import { CHURCH_Z } from '../../src/data/field.ts';
import { PRESSURE, SALVO } from '../../src/data/tune.ts';
import { hurtEnemy, hurtMan, shoot, spawnEnemy } from '../../src/logic/combat.ts';
import { seedDice } from '../../src/logic/dice.ts';
import { catchShell } from '../../src/logic/shell.ts';
import { newSortie, retrySortie, stepSortie } from '../../src/logic/sortie.ts';
import type { Controls, Game, GameEvents, Mission } from '../../src/logic/types.ts';
import { newWalker } from '../../src/logic/walker.ts';

const still: Controls = { mx: 0, mz: 0, yaw: 0, fire: false, guard: false, dash: false, aim: null };
const guard: Controls = { ...still, guard: true };
let heard: (keyof GameEvents)[] = [];
function sortie(mission: Mission, roster: string[] = []): Game {
  return newSortie(mission, type => heard.push(type), roster);
}
function run(g: Game, c: Controls, sec: number): void {
  for (let i = 0; i < sec * 60; i++) stepSortie(g, c, 1 / 60);
}
// a bullet flying at the mech from straight ahead
function shotAt(g: Game): void {
  const m = g.mech;
  shoot(g, {
    ours: false,
    from: [m.x, m.y + 2, m.z - 6],
    to: [m.x, m.y + 2, m.z],
    speed: 40,
    spread: 0,
    damage: 4,
    pressure: 5,
  });
}
beforeEach(() => {
  seedDice(1);
  heard = [];
});

test('the raised shield turns a bullet into pressure; without it the mech is hurt', () => {
  const g = sortie('church');
  run(g, guard, 0.3);
  shotAt(g);
  run(g, guard, 0.3);
  expect(g.mech.press).toBe(5);
  expect(g.mech.hp).toBe(100);
  run(g, still, 0.3);
  shotAt(g);
  run(g, still, 0.3);
  expect(g.mech.press).toBe(5);
  expect(g.mech.hp).toBeLessThan(100);
});
test('letting the shield go throws back what it took, and the pressure stays', () => {
  const g = sortie('church');
  const e = spawnEnemy(g, 'grunt', 0, CHURCH_Z - 24, { hold: 99, hp: 40 });
  run(g, guard, 0.4);
  shotAt(g);
  run(g, guard, 0.3);
  const { press } = g.mech;
  expect(press).toBeGreaterThan(0);
  g.men = []; // nobody else shoots at it
  run(g, still, 0.6);
  expect(heard).toContain('returnFire');
  expect(e.hp).toBeLessThan(40);
  expect(g.mech.press).toBe(press);
});
test('a stand that took nothing throws nothing back', () => {
  const g = sortie('church');
  run(g, guard, 1);
  run(g, still, 0.3);
  expect(heard).not.toContain('returnFire');
});
test('the squad shoots at whoever the mech faces, behind the raised shield too', () => {
  const g = sortie('church');
  spawnEnemy(g, 'grunt', 0, CHURCH_Z - 22, { hold: 99, hp: 999 });
  run(g, guard, 1);
  expect(g.mark?.ready).toBeGreaterThan(0);
  expect(heard).toContain('rifle');
});
test('held at full pressure too long, the shield bursts and is gone for a while', () => {
  const g = sortie('church');
  run(g, guard, 0.3);
  g.mech.press = 100;
  run(g, guard, PRESSURE.critSec + 0.1);
  expect(heard).toContain('shatter');
  expect(g.mech.press).toBe(0);
  expect(g.mech.guard).toBe(0);
  expect(g.mech.broken).toBeGreaterThan(0);
});
test('rifles do nothing to a ram; a charge breaks it', () => {
  const g = sortie('church');
  const ram = spawnEnemy(g, 'ram', 0, CHURCH_Z - 20);
  hurtEnemy(g, ram, 9999, 'men');
  expect(ram.hp).toBe(ram.maxHp);
  g.mech.press = 60;
  run(g, guard, 0.3);
  run(g, { ...guard, fire: true }, 0.8);
  expect(ram.hp).toBeLessThanOrEqual(0);
});
test('the enemy line fires together and then reloads', () => {
  const g = sortie('church');
  for (let i = 0; i < 4; i++) spawnEnemy(g, 'grunt', i * 2 - 3, CHURCH_Z - 22, { hold: 99, hp: 999 });
  run(g, guard, SALVO.rest + 0.1);
  expect(g.salvo.st).toBe('aim');
  expect(heard).not.toContain('gruntGun');
  run(g, guard, SALVO.aim + 0.6);
  expect(g.salvo.st).toBe('fire');
  expect(heard).toContain('gruntGun');
});
test('those left outside are not hit until the squad goes for them', () => {
  const g = sortie('church');
  const w = g.wounded.find(q => q.outside);
  if (!w) throw new Error('nobody is outside');
  hurtMan(g, w, 999);
  expect(w.dead).toBe(false);
  g.night.part = 2;
  hurtMan(g, w, 999);
  expect(w.dead).toBe(true);
});
test('the men who came through the beach hold the church under their names', () => {
  const g = sortie('church', ['s5', 's9', 's12']);
  expect(g.men.filter(m => m.vet).map(m => m.name)).toEqual(['s5', 's9', 's12']);
  expect(g.men).toHaveLength(8);
});
test('after a defeat at the church there are always enough men and wounded to go on', () => {
  const g = sortie('church');
  g.night.checkpoint.men.length = 1;
  g.night.checkpoint.wounded.length = 1;
  g.mech.hp = 0.1;
  shotAt(g);
  run(g, still, 0.4);
  expect(g.phase).toBe('lost');
  retrySortie(g);
  expect(g.phase).toBe('play');
  expect(g.men.length).toBeGreaterThanOrEqual(5);
  expect(g.wounded.length).toBeGreaterThanOrEqual(4);
});
test('knocked down while the fuse burns, the charge can be set again', () => {
  const g = sortie('beach');
  const wall = g.walls[1];
  g.checkpoint = { x: 0, z: -45, zone: 1, men: 8, flags: {} };
  wall.parts[0].fuse = 1;
  g.blowing = { wall, part: wall.parts[0], t: 1, lit: true };
  g.phase = 'lost';
  retrySortie(g);
  expect(g.blowing).toBeNull();
  expect(wall.parts[0].fuse).toBeLessThan(1);
});

// at the fortress gate, with the gun's shell just caught
function atGate(): Game {
  const g = sortie('beach');
  for (const w of g.walls.slice(0, 3)) {
    w.parts[0].alive = false;
    w.gap = w.parts[0];
  }
  Object.assign(g, { zone: 3, zoneWas: 3, zoneT: 5 });
  Object.assign(g.mech, { x: 0, z: -205, guard: 1, press: 10 });
  g.flags.gate = true;
  g.gun.st = 'hold';
  catchShell(g);
  return g;
}
test('the gate does not give way to a charge before it is cracked', () => {
  const g = atGate();
  Object.assign(g.mech, { shell: false, press: 99, z: -215 });
  g.gun.st = 'idle';
  run(g, guard, 0.1);
  run(g, { ...guard, fire: true }, 1);
  expect(heard).toContain('bounce');
  expect(g.phase).toBe('play');
});
test('letting go throws the fortress shell back: the gate cracks, and a charge with the pressure left breaks it', () => {
  const g = atGate();
  expect(g.mech.press).toBe(70);
  run(g, still, 1);
  expect(heard).toContain('gateCrack');
  expect(g.gun.st).toBe('cracked');
  expect(g.mech.press).toBeGreaterThanOrEqual(70); // throwing it back costs nothing
  g.mech.z = -218;
  run(g, guard, 0.3);
  run(g, { ...guard, fire: true }, 0.2);
  expect(heard).toContain('finalCharge');
  expect(g.phase).toBe('won');
});
test('a shell thrown past the gate is lost, and the gun loads again', () => {
  const g = atGate();
  g.mech.yaw = 1.2;
  run(g, { ...still, yaw: 1.2 }, 0.5);
  expect(g.mech.shell).toBe(false);
  expect(g.gun.st).toBe('idle');
  expect(g.walls[3].parts[0].fuse).toBe(0);
});
test('knocked down after the gate is cracked, the crack is still there', () => {
  const g = atGate();
  run(g, still, 1);
  g.checkpoint = { x: 0, z: -172, zone: 3, men: 8, flags: {} };
  g.phase = 'lost';
  retrySortie(g);
  expect(g.gun.st).toBe('cracked');
});
test('letting go throws the walking battery its own shell', () => {
  const g = sortie('church');
  g.night.part = 4;
  g.night.flags = { walker: true, line: true };
  g.night.walker = { ...newWalker(), x: 0, st: 'walk' };
  g.mech.guard = 1;
  catchShell(g);
  run(g, guard, 0.2);
  expect(heard).not.toContain('shellBack');
  run(g, still, 1.2);
  expect(heard).toContain('shellBack');
  expect(g.night.walker.hits).toBe(1);
});
test('with the gate cracked and the pressure spent, someone mans a gun again', () => {
  const g = atGate();
  run(g, still, 1);
  Object.assign(g.mech, { press: 0, z: -205 });
  g.enemies = [];
  g.men = [];
  run(g, guard, 5);
  expect(g.enemies.some(e => e.kind === 'nest')).toBe(true);
});
