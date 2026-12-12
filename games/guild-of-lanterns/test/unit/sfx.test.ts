import { expect, test } from 'vitest';
import { ACTION_KINDS } from '../../src/ui/save.ts';
import type { BattleEvent } from '../../src/logic/battle.ts';
import { EVENT_SFX, battleSfxCues, eventAccent, eventSfx, playSfxCues, type SfxActor } from '../../src/logic/sfx.ts';
import { SFX_GAP, SFX_LAYERS, type SfxName } from '../../src/data/sfx.ts';
import { GL_MUSIC_STYLES } from '../../src/data/music.ts';
import { AUDITION_MUSIC, AUDITION_SFX } from '../../src/data/sound.ts';

const swordsman: SfxActor = { attack: 'melee', classKind: 'swordsman', side: 'ally' };
const archer: SfxActor = { attack: 'ranged', classKind: 'archer', side: 'ally' };
const mage: SfxActor = { attack: 'magic', classKind: 'mage', side: 'ally' };
const cleric: SfxActor = { attack: 'magic', classKind: 'cleric', side: 'ally' };
const enemy: SfxActor = { attack: 'melee', classKind: null, side: 'enemy' };

function strike(
  action: BattleEvent['action'],
  effect: BattleEvent['targets'][number]['effect'] = 'normal',
): BattleEvent {
  return {
    actorId: 'swordsman-0',
    action,
    rule: 0,
    targets: [{ id: 'grunt-0', damage: effect === 'blocked' ? 0 : 5, heal: 0, effect, crit: false }],
  };
}

test('the event table has a sound for every event kind', () => {
  const expected = [
    ...new Set([...ACTION_KINDS, 'enemyAttack', 'enemyArea', 'casting', 'pushFront', 'moveBlocked']),
  ].sort();
  expect(Object.keys(EVENT_SFX).sort()).toEqual(expected);
});

test("a plain hit follows the character's attack, and the cleric carries light", () => {
  const event = strike('attack');
  expect(eventSfx(event, swordsman)).toBe('gl.hitSword');
  expect(eventSfx(event, archer)).toBe('gl.hitArrow');
  expect(eventSfx(event, mage)).toBe('gl.hitMagic');
  expect(eventSfx(event, cleric)).toBe('gl.hitLight');
  expect(eventSfx(event, enemy)).toBe('gl.hitSword');
});

test("an elemental skill changes only the hit's voice, and a blocked blow is the air being cut", () => {
  expect(eventSfx(strike('fireAttack'), mage)).toBe('gl.hitFire');
  expect(eventSfx(strike('waterAttack'), mage)).toBe('gl.hitWater');
  expect(eventSfx(strike('windAttack'), mage)).toBe('gl.hitWind');
  expect(eventSfx(strike('earthAttack'), mage)).toBe('gl.hitEarth');
  expect(eventSfx(strike('lightAttack'), mage)).toBe('gl.hitLight');
  expect(eventSfx(strike('purify'), cleric)).toBe('gl.purify');
  expect(eventSfx(strike('attack', 'blocked'), swordsman)).toBe('gl.miss');
  expect(eventSfx({ actorId: 'archer-0', action: 'interruptShot', rule: 0, targets: [] }, archer)).toBe('gl.miss');
});

test('a weak-point hit and a crit each add one accent', () => {
  expect(eventAccent(strike('attack', 'strong'))).toBe('gl.strong');
  const crit = strike('attack');
  crit.targets[0]!.crit = true;
  expect(eventAccent(crit)).toBe('gl.crit');
  expect(eventAccent(strike('attack'))).toBe(null);
});

test('the instant speed plays no battle sound at all', () => {
  const events = [strike('attack'), strike('heal')];
  const played: SfxName[] = [];
  const count = playSfxCues(
    battleSfxCues(events, () => swordsman, 'instant', 1),
    name => played.push(name),
  );
  expect(count).toBe(0);
  expect(played).toEqual([]);
});

test('4x keeps the skills and lets ordinary hits through on every other step', () => {
  const hits = [strike('attack'), strike('attack'), strike('attack')];
  const skills = [strike('heavyBlow')];
  expect(battleSfxCues(hits, () => swordsman, 1, 1)).toHaveLength(3);
  expect(battleSfxCues(hits, () => swordsman, 4, 0)).toHaveLength(1);
  expect(battleSfxCues(hits, () => swordsman, 4, 1)).toHaveLength(0);
  expect(battleSfxCues(skills, () => swordsman, 4, 1)).toHaveLength(1);
});

test('the audition page lists every effect and every song or jingle', () => {
  expect([...AUDITION_SFX].sort()).toEqual(Object.keys(SFX_GAP).sort());
  expect([...AUDITION_MUSIC].sort()).toEqual(Object.keys(GL_MUSIC_STYLES).sort());
});

test('every effect has a table, and the rebuilt sounds stack two or more layers', () => {
  expect(Object.keys(SFX_LAYERS).sort()).toEqual(Object.keys(SFX_GAP).sort());
  for (const layers of [SFX_LAYERS['gl.hitSword'], SFX_LAYERS['gl.hitFire'], SFX_LAYERS['gl.win']]) {
    expect(layers.length).toBeGreaterThanOrEqual(2);
    for (const layer of layers) expect(layer.type).toBeTruthy();
  }
  const win = SFX_LAYERS['gl.win'];
  expect(win.length).toBeGreaterThanOrEqual(2);
  for (const layer of win) expect(layer.type).toBeTruthy();
});

test('a weak-point or critical hit carries the boost, and an interrupted shot stops a cast', () => {
  expect(battleSfxCues([strike('attack', 'strong')], () => swordsman, 1)).toMatchObject([
    { name: 'gl.hitSword', accent: 'strong' },
  ]);
  const crit = strike('attack');
  crit.targets[0]!.crit = true;
  expect(battleSfxCues([crit], () => swordsman, 1)).toMatchObject([{ name: 'gl.hitSword', accent: 'crit' }]);
  const stop = strike('interruptShot');
  stop.interrupted = true;
  const names = battleSfxCues([stop], () => archer, 1).map(cue => cue.name);
  expect(names).toEqual(['gl.interruptShot', 'gl.castStop']);
});
