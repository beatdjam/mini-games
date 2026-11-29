// The fortress's charge (SB-1860, SB-2307): the mid boss's fall opens the land wall, a 3 s fuse runs on the HUD, the blast
// brings the walls and the land door down, wrecks the nest on the sea wall and changes the objective to the battery. It
// hurts no one inside: the mech, the infantry and the allies keep their armour and health. cp3 is taken by the blast and
// does not play the cutscene again when it is restored.
import { expect, test } from 'vitest';
import { CHARGE_TUNE } from '../../src/data/charge.ts';
import { FORT_BLAST_TUNE } from '../../src/data/fortress.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { MECH_TUNE } from '../../src/data/tune.ts';
import { newAlly } from '../../src/logic/allies.ts';
import type { GameEvent, GameInput, GameModel } from '../../src/logic/game.ts';
import { retryFromCheckpoint, sendToScript, step } from '../../src/logic/game.ts';
import { targetStands } from '../../src/logic/blasts.ts';
import { hudModel } from '../../src/logic/hud.ts';
import { restoreCheckpoint } from '../../src/logic/script.ts';
import { restoreSuspend, suspendOf } from '../../src/logic/suspend.ts';
import { newPlayGame } from './playGame.ts';

const DT = 1 / 60;
const idle: GameInput = {
  moveX: 0,
  moveZ: 0,
  turn: 0,
  jump: false,
  jumpHeld: false,
  boost: false,
  fire: false,
  sub: false,
};
// the same input with the use key held
const use: GameInput = { ...idle, use: true };

// A game at the land wall with the yard and the approach already entered, so their cues do not put out enemies while the
// charge's fuse burns; the fortress gun is held off so only the blast can take armour. The mid boss is down, so the
// land wall is open to a charge (`open` false leaves it shut).
function atTheMagazine(open = true): GameModel {
  const game = newPlayGame(M1B_HAND);
  // this test is about the blast: the front's trickle would shoot the mech (SB-2230)
  game.trickle = null;
  if (open) sendToScript(game, { kind: 'wardenDown' });
  game.mech.x = 0;
  game.mech.z = -120;
  game.mech.y = 0;
  game.mech.grounded = true;
  game.mech.yaw = 0;
  game.barrages = [];
  game.aimed = null;
  game.shells = [];
  game.enemies = [];
  game.fortressGun.wait = 1e9;
  game.armor = MECH_TUNE.armor;
  // the yard's cue fires on the first frame here; its waves are cleared so only the blast can take armour
  step(game, idle, DT);
  game.enemies = [];
  game.assist = null;
  return game;
}

// Holds use at the land wall until the charge is on the fort-bomb and returns the game at that frame.
function plant(game: GameModel): GameModel {
  for (let i = 0; i < Math.ceil(CHARGE_TUNE.holdSec / DT) + 2 && !game.charges.length; i++) step(game, use, DT);
  expect(game.charges).toHaveLength(1);
  expect(game.charges[0].blast).toBe('fort-bomb');
  return game;
}

interface Run {
  game: GameModel;
  events: GameEvent[];
}

// Runs the fuse out with the mech left where it is; the game stops on the frame the script hears `fortressDown`.
function toTheBlast(game: GameModel): Run {
  const events: GameEvent[] = [];
  const limit = Math.ceil((FORT_BLAST_TUNE.fuseSec + 2) / DT);
  for (let i = 0; i < limit && !game.script.fortressDown; i++) {
    step(game, idle, DT);
    events.push(...game.events);
    // the yard's waves and their assist are not what this test reads; keep their shots off the mech
    if (!game.script.fortressDown) {
      game.enemies = [];
      game.assist = null;
    }
  }
  return { game, events };
}

const blastEvents = (events: readonly GameEvent[]): number =>
  events.filter(event => event.kind === 'blast' && event.id === 'fort-bomb').length;

// The place in map.props of the land gate's door.
const doorIndex = (): number => {
  const index = M1B_HAND.props.findIndex(prop => prop.kind === 'fortWall' && prop.x === 0 && prop.collapse === true);
  if (index < 0) throw new Error('the hand map has no land door');
  return index;
};

test('the charge on the fort-bomb shows the short fuse on the HUD and blows once, leaving a mech inside unhurt', () => {
  const game = plant(atTheMagazine());
  const planted = hudModel(game).charge;
  expect(planted?.total).toBe(FORT_BLAST_TUNE.fuseSec);
  expect(planted?.left).toBeLessThanOrEqual(FORT_BLAST_TUNE.fuseSec);
  expect(planted?.left).toBeGreaterThan(FORT_BLAST_TUNE.fuseSec - 0.1);

  // a second of the fuse is one second off the HUD's bar
  for (let i = 0; i < 60; i++) step(game, idle, DT);
  const later = hudModel(game).charge;
  expect(later?.left).toBeLessThan((planted?.left ?? 0) - 0.8);

  // the mech stays inside: the blast leaves it alone, is reported once and the walls come down. The approach has woken
  // the nest, so its plate is up and the blast can wreck it (the sortie walks in that way)
  const nest = game.shutters.find(shutter => shutter.target === 'fortress-gun');
  if (nest) nest.open = true;
  const run = toTheBlast(game);
  expect(blastEvents(run.events)).toBe(1);
  expect(run.game.armor).toBe(MECH_TUNE.armor);
  expect(run.game.downed).toBe(false);
  expect(run.game.brokenProps.length).toBeGreaterThan(0);
  expect(run.game.brokenProps).toContain(doorIndex());
  expect(run.game.propRefs).not.toContain(doorIndex());
  expect(run.game.targets.find(target => target.id === 'fortress-gun')?.hp).toBe(0);
  expect(run.game.script.fortressDown).toBe(true);
  // the walls in the box are down; the sea wall (the gun's) is left standing
  const seaWalls = M1B_HAND.props.flatMap((prop, index) => (prop.kind === 'fortWall' && prop.z === -71 ? [index] : []));
  expect(seaWalls).toHaveLength(6);
  for (const index of seaWalls) {
    expect(M1B_HAND.props[index].collapse).toBeUndefined();
    expect(run.game.brokenProps).not.toContain(index);
    expect(run.game.propRefs).toContain(index);
  }
  // every `collapse` prop of the map came down
  const collapsing = M1B_HAND.props.flatMap((prop, index) => (prop.collapse === true ? [index] : []));
  expect([...run.game.brokenProps].sort((a, b) => a - b)).toEqual(collapsing);
});

test('the blast changes the objective, takes cp3 and sends the battery, and a retry does not play the cutscene again', () => {
  const game = plant(atTheMagazine());
  const { game: blown } = toTheBlast(game);
  expect(blown.script.cutscene?.id).toBe('fortress-blast');
  expect(blown.script.objective).toBe('silence-battery');
  expect(blown.script.flags).toContain('fortress-down');
  expect(blown.checkpoint?.id).toBe('cp3');
  expect(blown.checkpoint?.script.cutscene).toBeNull();
  expect(blown.script.spawned).toContain('battery');
  expect(blown.battery.on).toBe(true);

  // the live script still plays the cutscene; the copy the checkpoint kept does not
  const restored = restoreCheckpoint(blown.script);
  expect(restored.cutscene).toBeNull();
  const again = retryFromCheckpoint(blown);
  expect(again.script.cutscene).toBeNull();
  expect(again.script.fortressDown).toBe(true);
  expect(again.brokenProps).toEqual(blown.brokenProps);
});

test('the blast hurts no one inside: the mech, the infantry and the allies keep their armour and health', () => {
  const game = atTheMagazine();
  const soldier = game.battle.crowd.soldiers[0];
  if (!soldier) throw new Error('the battle has no soldier');
  soldier.alive = true;
  soldier.x = 0;
  soldier.z = -110;
  const ally = newAlly('buddy', [
    { x: 0, z: -110 },
    { x: 0, z: -112 },
  ]);
  game.allies = [ally];
  game.mech.x = 0;
  game.mech.z = -115;
  game.mech.y = 0;
  const armor = game.armor;
  const soldierHp = soldier.hp;
  const allyHp = ally.hp;

  const bomb = game.blasts.find(blast => blast.id === 'fort-bomb');
  if (!bomb) throw new Error('the map has no fort-bomb');
  game.charges.push({ blast: bomb.id, left: 0, total: FORT_BLAST_TUNE.fuseSec });
  step(game, idle, DT);

  expect(game.script.fortressDown).toBe(true);
  expect(game.armor).toBe(armor);
  expect(soldier.hp).toBe(soldierHp);
  expect(ally.hp).toBe(allyHp);
  expect(ally.down).toBe(false);
});

test('the mid boss’s blast does not open the land door; only the charge does', () => {
  const game = atTheMagazine(false);
  expect(game.propRefs).toContain(doorIndex());
  sendToScript(game, { kind: 'wardenDown' });
  step(game, idle, DT);
  expect(game.script.objective).toBe('bomb-fortress');
  expect(game.propRefs).toContain(doorIndex());

  plant(game);
  toTheBlast(game);
  expect(game.propRefs).not.toContain(doorIndex());
});

test('the fuse does not burn while a cutscene plays', () => {
  const game = plant(atTheMagazine());
  const left = game.charges[0].left;
  game.script.cutscene = { id: 'fortress-blast', left: 1 };
  for (let i = 0; i < 60; i++) step(game, idle, DT);
  expect(game.charges[0].left).toBe(left);
  // and once the cutscene ends it runs on
  game.script.cutscene = null;
  for (let i = 0; i < 30; i++) step(game, idle, DT);
  expect(game.charges).toHaveLength(1);
  expect(game.charges[0].left).toBeLessThan(left);
});

test('the land wall takes no charge until the mid boss is down, and shows no prompt or ring until then', () => {
  const game = atTheMagazine(false);
  const bomb = game.blasts.find(blast => blast.id === 'fort-bomb');
  if (!bomb) throw new Error('the map has no fort-bomb');
  expect(hudModel(game).use).toBeNull();
  expect(targetStands(bomb, game)).toBe(false);
  for (let i = 0; i < Math.ceil((CHARGE_TUNE.holdSec * 2) / DT); i++) step(game, use, DT);
  expect(game.charges).toHaveLength(0);
  expect(game.plant).toBeNull();

  // the mid boss goes down: the same hold now plants
  sendToScript(game, { kind: 'wardenDown' });
  step(game, idle, DT);
  expect(targetStands(bomb, game)).toBe(true);
  expect(hudModel(game).use).not.toBeNull();
  plant(game);
});

test('a suspend in the middle of the fuse comes back with the fuse and the HUD, and the blast comes once', () => {
  const game = plant(atTheMagazine());
  for (let i = 0; i < 60; i++) step(game, idle, DT);
  const before = hudModel(game).charge;
  expect(before?.total).toBe(FORT_BLAST_TUNE.fuseSec);
  const back = restoreSuspend(JSON.parse(JSON.stringify(suspendOf(game))));
  if (!back) throw new Error('the suspend was not read');
  expect(back.charges).toEqual(game.charges);
  expect(hudModel(back).charge).toEqual(before);
  const run = toTheBlast(back);
  expect(blastEvents(run.events)).toBe(1);
  expect(run.game.script.fortressDown).toBe(true);
  expect(run.game.armor).toBe(MECH_TUNE.armor);
});

test('a mech downed in the middle of the fuse goes back to the checkpoint before it, with no fuse running', () => {
  const game = atTheMagazine();
  // both pillboxes down takes cp1: the checkpoint the retry goes back to
  for (const id of ['pillbox-1', 'pillbox-2']) {
    const target = game.targets.find(entry => entry.id === id);
    if (!target) throw new Error(`the map has no ${id}`);
    target.hp = 0;
    sendToScript(game, { kind: 'destroyed', target: id });
  }
  step(game, idle, DT);
  game.enemies = [];
  game.slow = null; // the milestone's slowdown would stretch the hold
  game.calm = null;
  game.assist = null;
  expect(game.checkpoint?.id).toBe('cp1');
  plant(game);
  for (let i = 0; i < 60; i++) step(game, idle, DT);
  expect(game.charges).toHaveLength(1);
  game.armor = 0;
  game.downed = true;
  const again = retryFromCheckpoint(game);
  expect(again.checkpoint?.id).toBe('cp1');
  expect(again.charges).toEqual([]);
  expect(again.plant).toBeNull();
  expect(again.script.fortressDown).toBe(false);
  expect(again.brokenProps).toEqual([]);
  expect(again.downed).toBe(false);
});
