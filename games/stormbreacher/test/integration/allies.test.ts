import { expect, test } from 'vitest';
import { ALLY_CALL_LINES, ALLY_FIRE_TUNE, ALLY_HIT_TUNE, ALLY_HP_TUNE, ALLY_TUNE } from '../../src/data/allies.ts';
import { CHARGE_TUNE } from '../../src/data/charge.ts';
import { CRAFT_TUNE } from '../../src/data/craft.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { FORTRESS_TUNE } from '../../src/data/fortress.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import { M1_SECTORS, SUPPORT_TUNE } from '../../src/data/sectors.ts';
import type { AllyState } from '../../src/logic/allies.ts';
import { rectBox, type GroundRect } from '../../src/logic/collide.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import {
  newGame,
  retryFromCheckpoint,
  sendToScript,
  step,
  type GameEvent,
  type GameInput,
  type GameModel,
} from '../../src/logic/game.ts';
import { seed } from '../../src/logic/rng.ts';
import { restoreSuspend, suspendOf } from '../../src/logic/suspend.ts';
import { MECH_TUNE } from '../../src/data/tune.ts';
import { clearInfantry, newPlayGame } from './playGame.ts';

const DT = 1 / 60;
const IDLE: GameInput = {
  moveX: 0,
  moveZ: 0,
  turn: 0,
  jump: false,
  jumpHeld: false,
  boost: false,
  fire: false,
  sub: false,
};
const PLACE = M1.paths['beach-run'][M1.paths['beach-run'].length - 1]; // where beach-mid was before the fate went
const COVERS = ['cover-b1', 'cover-b2', 'cover-b3'] as const;
const NEAR_Z = 140; // 20 m inland of the infantry's line at the start (160; under GAUGE_TUNE.warnGap), so the isolation shares stay out of the way
const LONG = 15000; // these tests run many hundreds of frames; the default 5 s is short on a busy CI machine

// Runs `frames` frames; gives back every event, in order.
function run(game: GameModel, input: GameInput, frames: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < frames; i++) {
    step(game, input, DT);
    events.push(...game.events);
  }
  return events;
}

const downs = (events: GameEvent[]) => events.filter(event => event.kind === 'allyDown');
const calls = (events: GameEvent[]) => events.filter(event => event.kind === 'allyCall');

// Breaks both pillboxes, which fires cp1: the checkpoint and the three cover mechs' way to C.
function breakPillboxes(game: GameModel): void {
  for (const id of ['pillbox-1', 'pillbox-2']) {
    const target = game.targets.find(t => t.id === id);
    if (!target) throw new Error(`the map has no ${id}`);
    target.hp = 0;
    sendToScript(game, { kind: 'destroyed', target: id });
  }
}

function allyById(allies: readonly AllyState[], id: string): AllyState {
  const ally = allies.find(entry => entry.id === id);
  if (!ally) throw new Error(`the sortie has no ally "${id}"`);
  return ally;
}

// Steps with the enemies and the shells taken away, so the mech keeps its armour while the allies walk their ways.
function runQuiet(game: GameModel, frames: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < frames; i++) {
    game.enemies = [];
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.armor = MECH_TUNE.armor;
    game.battery.on = false;
    step(game, IDLE, DT);
    events.push(...game.events);
  }
  return events;
}

// Sets a sector to the front so `sectorHold` waits at its line (SB-2305). The lines the mech has not blown would hold
// the infantry back, so both are opened as a run past them would have.
function putFront(game: GameModel, id: string): void {
  game.script.blasts.push('l1-b', 'l2-a');
  const index = M1_SECTORS.findIndex(sector => sector.id === id);
  if (index < 0) throw new Error(`M1 has no sector "${id}"`);
  if (game.sectors === null) throw new Error('this sortie has no sectors');
  game.sectors.phase[index] = 'advancing';
}

// The sea-side fortress wall boxes the allies must stay out of; the gate is the gap between them.
function seaWallBoxes(game: GameModel): { minX: number; maxX: number; minZ: number; maxZ: number }[] {
  const boxes = [];
  for (let i = 0; i < game.propBoxes.length; i++) {
    const prop = game.map.props[game.propRefs[i]];
    if (prop.kind === 'fortWall' && prop.z === FORTRESS_TUNE.seaWallZ) boxes.push(game.propBoxes[i]);
  }
  return boxes;
}

function insideBox(box: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number): boolean {
  return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
}

// Stands the mech at `place` and holds use, as a player plants a charge: the hold and the fuse run, nothing shoots back,
// and the frame the charge blows is the frame the script hears it. Gives back the events of those frames.
function plantAndBlow(game: GameModel, place: { x: number; z: number }, blast: string): GameEvent[] {
  game.mech.x = place.x;
  game.mech.z = place.z;
  game.mech.y = 0;
  game.mech.grounded = true;
  const events: GameEvent[] = [];
  for (let i = 0; i < 60 * 10 && !game.script.blasts.includes(blast); i++) {
    game.enemies = [];
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.armor = MECH_TUNE.armor;
    game.battery.on = false;
    step(game, { ...IDLE, use: true }, DT);
    events.push(...game.events);
  }
  expect(game.script.blasts).toContain(blast);
  return events;
}

test('the five allies step off their craft when the landing hands over, while the mech is still aboard', () => {
  const game = newGame(M1B_HAND);
  step(game, IDLE, 0); // the intro puts them aboard
  step(game, IDLE, DT); // the held landing sets their feet on the decks
  expect(game.allies.map(ally => ally.id).sort()).toEqual(['buddy', 'cover-b1', 'cover-b2', 'cover-b3', 'gunner']);
  const starts = new Map(game.allies.map(ally => [ally.id, { x: ally.x, z: ally.z }]));
  for (const ally of game.allies) expect(ally.y, `${ally.id} stands on the deck`).toBeCloseTo(CRAFT_TUNE.deckTop, 5);
  // the landing ends, and the mech is still on the deck: they start down their own ramps all the same
  sendToScript(game, { kind: 'skip' });
  expect(game.mech.z).toBeGreaterThan(M1B_HAND.bounds.maxZ);
  step(game, IDLE, DT);
  for (const ally of game.allies) {
    expect(ally.z, `${ally.id} steps off at the handover`).toBeLessThan(starts.get(ally.id)?.z ?? 0);
  }
  expect(allyById(game.allies, 'buddy').z).toBeLessThan(starts.get('buddy')?.z ?? 0);
  // and they keep going down the ramps and out onto the beach without waiting for the mech
  runQuiet(game, 60);
  for (const ally of game.allies) {
    expect(ally.z, `${ally.id} has left its craft`).toBeLessThan((starts.get(ally.id)?.z ?? 0) - 1);
    expect(ally.y, `${ally.id} is off the deck`).toBeLessThan(CRAFT_TUNE.deckTop);
    expect(ally.down).toBe(false);
  }
});

test(
  'the buddy runs to beach-mid, past where it used to fall, and lives on unless the enemy’s fire brings it down',
  () => {
    const game = newPlayGame(M1B_HAND);
    const buddy = allyById(game.allies, 'buddy');
    const start = buddy.z;
    const events = runQuiet(game, 60);
    expect(buddy.z).toBeLessThan(start - ALLY_TUNE.speed / 2);
    expect(downs(events)).toHaveLength(0);
    events.push(...runQuiet(game, 60 * 20));
    expect(buddy.down).toBe(false);
    expect(downs(events)).toHaveLength(0);
    expect([buddy.x, buddy.z]).toEqual([PLACE.x, PLACE.z]);
    expect(buddy.next).toBe(buddy.way.length);
    // no fate, so no call about one
    expect(calls(events)).toHaveLength(0);
    // it stays where the way ends and reports nothing more
    expect(downs(runQuiet(game, 120))).toHaveLength(0);
    expect([buddy.x, buddy.z]).toEqual([PLACE.x, PLACE.z]);
  },
  LONG,
);

test(
  'the allies’ fire touches only the enemies: the mech, the shots and the targets go the same without them',
  () => {
    const play = (withAllies: boolean) => {
      seed(11);
      const game = newPlayGame(M1B_HAND);
      if (!withAllies) game.allies = [];
      // the mech walks along the buddy's way and fires all the while
      const events = run(game, { ...IDLE, moveZ: 1, fire: true }, 60 * 12);
      return {
        game,
        events: events.filter(event => event.kind !== 'allyDown' && event.kind !== 'allyCall'),
      };
    };
    const a = play(true);
    const b = play(false);
    expect(allyById(a.game.allies, 'buddy').down).toBe(false);
    expect(a.game.mech).toEqual(b.game.mech);
    expect(a.game.armor).toBe(b.game.armor);
    expect(a.game.bullets).toEqual(b.game.bullets);
    expect(a.game.targets).toEqual(b.game.targets);
    // the new part is the enemies: an ally's shot is reported, and the mech's own fight does not change because of it
    expect(a.events.some(event => event.kind === 'allyFire')).toBe(true);
    expect(b.events.some(event => event.kind === 'allyFire')).toBe(false);
  },
  LONG,
);

test('a shot passing through the buddy goes on, and the mech stands where the buddy stands', () => {
  const game = newPlayGame(M1B_HAND);
  const buddy = allyById(game.allies, 'buddy');
  game.mech.x = buddy.x;
  game.mech.z = buddy.z;
  game.bullets.push({
    weapon: game.main.id,
    x: buddy.x,
    y: 1.5,
    z: buddy.z + 1,
    dx: 0,
    dy: 0,
    dz: -1,
    left: 100,
  });
  run(game, IDLE, 1);
  expect(game.events.filter(event => event.kind === 'hit')).toHaveLength(0);
  expect(game.bullets).toHaveLength(1);
  expect(game.bullets[0].z).toBeLessThan(buddy.z + 1);
});

test('a charge blown in the game tells the script, and the cover mechs take the first hole of the line', () => {
  const game = newPlayGame(M1B_HAND);
  runQuiet(game, 60 * 5); // the cover mechs reach their waiting cover
  game.charges.push({ blast: 'l1-b', left: 0, total: CHARGE_TUNE.fuse });
  step(game, IDLE, DT);
  expect(game.script.blasts).toEqual(['l1-b']);
  for (const id of COVERS) {
    const way = id.replace('cover-', '');
    expect(allyById(game.allies, id).way).toEqual(M1.paths[`${way}-run-l1b`]);
  }

  // the same line's other point can still be planted, but the way stays the first hole's
  game.charges.push({ blast: 'l1-a', left: 0, total: CHARGE_TUNE.fuse });
  step(game, IDLE, DT);
  expect(game.script.blasts).toEqual(['l1-b', 'l1-a']);
  for (const id of COVERS) {
    const way = id.replace('cover-', '');
    expect(allyById(game.allies, id).way).toEqual(M1.paths[`${way}-run-l1b`]);
  }
});

test('blowing l1-a first sends the cover mechs through its hole, and a suspend keeps that way', () => {
  const game = newPlayGame(M1B_HAND);
  runQuiet(game, 60 * 5);
  game.charges.push({ blast: 'l1-a', left: 0, total: CHARGE_TUNE.fuse });
  step(game, IDLE, DT);
  expect(game.script.blasts).toEqual(['l1-a']);
  for (const id of COVERS) {
    const way = id.replace('cover-', '');
    expect(allyById(game.allies, id).way).toEqual(M1.paths[`${way}-run-l1a`]);
  }
  // the suspend keeps the blown point and the allies' ways, so a resume still goes through l1-a
  const back = restoreSuspend(suspendOf(game));
  if (!back) throw new Error('the suspend did not read back');
  expect(back.script.blasts).toEqual(['l1-a']);
  for (const id of COVERS) {
    const way = id.replace('cover-', '');
    expect(allyById(back.allies, id).way).toEqual(M1.paths[`${way}-run-l1a`]);
  }
});

test(
  'the three cover mechs wait sea-side of line 1 and go through its hole once the line is blasted',
  () => {
    const game = newPlayGame(M1B_HAND);
    run(game, IDLE, 60 * 20);
    for (const id of COVERS) {
      const ally = allyById(game.allies, id);
      // the way they were given ends at the cover sea-side of line 1; they do not run through the closed line
      expect(ally.next).toBe(ally.way.length);
      expect(ally.z).toBeGreaterThan(150);
      expect(ally.down).toBe(false);
    }
    const waits = COVERS.map(id => {
      const ally = allyById(game.allies, id);
      return { x: ally.x, z: ally.z };
    });

    // l1-b blows: the script hears the blast and sends the three through the hole
    sendToScript(game, { kind: 'blast', id: 'l1-b' });
    COVERS.forEach((id, i) => {
      const ally = allyById(game.allies, id);
      expect(ally.way[0]).toEqual(waits[i]);
      expect(ally.next).toBe(1);
    });
    const before = allyById(game.allies, 'cover-b1').z;
    run(game, IDLE, 180); // around the low wall at x 30 and then through the hole
    expect(allyById(game.allies, 'cover-b1').z).toBeLessThan(before);

    // they reach the posts behind line 1
    runQuiet(game, 60 * 20);
    for (const id of COVERS) {
      const ally = allyById(game.allies, id);
      expect(ally.next).toBe(ally.way.length);
      expect(ally.down).toBe(false);
    }
    const posts = COVERS.map(id => {
      const ally = allyById(game.allies, id);
      return { x: ally.x, z: ally.z };
    });

    // l2-a blows: they follow through its hole at once, without waiting for the pillboxes (SB-2044)
    sendToScript(game, { kind: 'blast', id: 'l2-a' });
    COVERS.forEach((id, i) => {
      const ally = allyById(game.allies, id);
      expect(ally.way[0]).toEqual(posts[i]);
      expect(ally.next).toBe(1);
    });
    runQuiet(game, 60 * 25);
    const pillboxPosts = COVERS.map(id => {
      const ally = allyById(game.allies, id);
      expect(ally.next).toBe(ally.way.length);
      expect(ally.z).toBeLessThan(15); // the posts before the pillbox line
      return { x: ally.x, z: ally.z };
    });

    breakPillboxes(game);
    COVERS.forEach((id, i) => {
      const ally = allyById(game.allies, id);
      // the next way starts at the post the ally stands on
      expect(ally.way[0]).toEqual(pillboxPosts[i]);
      expect(ally.next).toBe(1);
    });
    // the wave2-sinks cutscene holds them, then they run on to C's front
    runQuiet(game, 60 * 40);
    const cPosts = COVERS.map(id => {
      const ally = allyById(game.allies, id);
      expect(ally.next).toBe(ally.way.length);
      return { x: ally.x, z: ally.z };
    });

    // the gate's area alone does not send them through the shut gate: they wait on their C posts (SB-2300)
    sendToScript(game, { kind: 'enter', area: 'fortress-gate' });
    for (const id of COVERS) {
      const ally = allyById(game.allies, id);
      expect(ally.next).toBe(ally.way.length);
    }
    // the wall's nest falls and the gate opens: they take the way through it
    sendToScript(game, { kind: 'destroyed', target: 'fortress-gun' });
    COVERS.forEach((id, i) => {
      const ally = allyById(game.allies, id);
      expect(ally.way[0]).toEqual(cPosts[i]);
      expect(ally.next).toBe(1);
    });
  },
  LONG,
);

test(
  'on the way to the boss the cover mechs go through the sea gate into the fortress yard',
  () => {
    const game = newPlayGame(M1B_HAND);
    breakPillboxes(game);
    runQuiet(game, 60 * 40);
    sendToScript(game, { kind: 'enter', area: 'fortress-gate' });
    // the shut gate waits for the wall's nest (SB-2300)
    sendToScript(game, { kind: 'destroyed', target: 'fortress-gun' });

    const ally = allyById(game.allies, 'cover-b1');
    for (let i = 0; i < 60 * 25 && ally.z > -90; i++) runQuiet(game, 1);
    expect(ally.z).toBeLessThan(-74);
    expect(ally.y).toBe(0);
  },
  LONG,
);

test(
  'entering the yard sends the surviving cover mechs to their post by the sea gate',
  () => {
    const game = newPlayGame(M1B_HAND);
    sendToScript(game, { kind: 'enter', area: 'fortress-yard' });
    for (const id of COVERS) {
      expect(allyById(game.allies, id).way).toEqual(M1.paths['yard-cover']);
    }
    // they run from where they were given the way to the gate's inner side and stop there
    runQuiet(game, 60 * 30);
    for (const id of COVERS) {
      const ally = allyById(game.allies, id);
      expect(ally.down).toBe(false);
      expect(ally.next).toBe(ally.way.length);
      expect(ally.z).toBeGreaterThan(-80);
      expect(ally.z).toBeLessThan(-70);
      expect(Math.abs(ally.x)).toBeLessThanOrEqual(6);
    }
  },
  LONG,
);

// SB-2305: an ally that has run out its way outside the fortress follows the line into the yard. It walks through the
// sea gate the infantry uses and never stands inside a sea-side wall box on the way.
test(
  'an ally outside the fortress follows the line into the yard through the sea gate',
  () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    clearInfantry(game);
    // the wall's nest falls, so the sea gate's shutter is open as it is when the line reaches the yard
    sendToScript(game, { kind: 'destroyed', target: 'fortress-gun' });
    putFront(game, 'yard');
    // the script's own `allyMove`s for the blasted lines fire before the ally is put on the line
    runQuiet(game, 2);
    const ally = allyById(game.allies, 'cover-b1');
    game.allies = [ally];
    ally.x = 0;
    ally.y = 0;
    ally.z = -60;
    ally.next = ally.way.length;
    const walls = seaWallBoxes(game);
    expect(walls.length).toBeGreaterThan(0);

    for (let i = 0; i < 60 * 30; i++) {
      runQuiet(game, 1);
      for (const box of walls) {
        expect(insideBox(box, ally.x, ally.z), `cover-b1 inside a sea wall at ${ally.x}, ${ally.z}`).toBe(false);
      }
    }
    // through the gate and `followBack` seaward of the yard's line (z -85), at its own x
    expect(ally.z).toBeLessThan(-74);
    expect(ally.z).toBeCloseTo(-85 + ALLY_TUNE.followBack, 6);
    expect(ally.x).toBeCloseTo(ALLY_TUNE.followSlots['cover-b1'], 6);
    expect(ally.down).toBe(false);
  },
  LONG,
);

// SB-2305: when the magazine is the front, an ally that has run out its way comes on to the field before it.
test(
  'an ally that has run out its way comes up to the magazine’s line',
  () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    clearInfantry(game);
    putFront(game, 'magazine');
    // the script's own `allyMove`s for the blasted lines fire before the ally is put on the line
    runQuiet(game, 2);
    const ally = allyById(game.allies, 'cover-b2');
    game.allies = [ally];
    ally.x = 0;
    ally.y = 0;
    ally.z = -150;
    ally.next = ally.way.length;

    for (let i = 0; i < 60 * 30; i++) runQuiet(game, 1);
    expect(ally.z).toBeCloseTo(-232 + ALLY_TUNE.followBack, 6);
    expect(ally.x).toBeCloseTo(ALLY_TUNE.followSlots['cover-b2'], 6);
    expect(ally.down).toBe(false);
  },
  LONG,
);

test(
  'the gunner waits by line 1 and takes the first blown hole in the order the sortie runs',
  () => {
    // b-line from the inside: the mech enters B on its way to l1-b, before the charge blows
    const inside = newPlayGame(M1B_HAND);
    const gunnerInside = allyById(inside.allies, 'gunner');
    expect(gunnerInside.way).toEqual(M1.paths['gunner-wait']);
    plantAndBlow(inside, { x: 40, z: 149 }, 'l1-b');
    expect(gunnerInside.way).toEqual(M1.paths['gunner-run-l1b']);

    // the band outside b-line: l1-b is still in reach, so the mech plants it without ever entering B
    const band = newPlayGame(M1B_HAND);
    plantAndBlow(band, { x: 40, z: 151.3 }, 'l1-b');
    expect(allyById(band.allies, 'gunner').way).toEqual(M1.paths['gunner-run-l1b']);

    // l1-a blown first
    const left = newPlayGame(M1B_HAND);
    plantAndBlow(left, { x: -55, z: 148 }, 'l1-a');
    expect(allyById(left.allies, 'gunner').way).toEqual(M1.paths['gunner-run-l1a']);
    // line1-open fires only on the blast: the way was never picked from the fallback
    expect(left.script.fired['line1-open']).toBeTypeOf('number');
  },
  LONG,
);

test(
  'the gunner comes out with the beach and runs line 1’s hole without falling',
  () => {
    const game = newPlayGame(M1B_HAND);
    expect(game.allies).toHaveLength(5);
    expect(allyById(game.allies, 'gunner').way).toEqual(M1.paths['gunner-wait']);
    // the sortie's order: the mech enters B (the pillboxes wake), then a charge blows line 1
    game.mech.x = 0;
    game.mech.z = 140;
    step(game, IDLE, DT);
    expect(game.script.fired['pillboxes']).toBeTypeOf('number');
    sendToScript(game, { kind: 'blast', id: 'l1-b' });
    const gunner = allyById(game.allies, 'gunner');
    expect(gunner.way).toEqual(M1.paths['gunner-run-l1b']);
    // with nothing shooting at it, the gunner runs the way out and lives
    const events = runQuiet(game, 60 * 20);
    expect(gunner.down).toBe(false);
    expect(gunner.next).toBe(gunner.way.length);
    expect(downs(events)).toHaveLength(0);
    expect(events.filter(event => event.kind === 'allyCall' && event.id === 'gunner')).toHaveLength(0);
  },
  LONG,
);

test('a checkpoint keeps all five allies with their height, health call and way, and coming back matches it', () => {
  const game = newPlayGame(M1B_HAND);
  game.mech.x = 0;
  game.mech.z = 140;
  step(game, IDLE, DT); // the pillboxes wake
  sendToScript(game, { kind: 'blast', id: 'l1-b' }); // the gunner takes its way before the checkpoint
  breakPillboxes(game);

  const kept = structuredClone(game.checkpoint?.allies ?? []);
  expect(kept.map(ally => ally.id).sort()).toEqual(['buddy', 'cover-b1', 'cover-b2', 'cover-b3', 'gunner']);
  expect(game.checkpoint?.allies).toEqual(game.allies);
  for (const ally of kept) {
    expect(ally.y).toBeTypeOf('number');
    expect(ally.hurtCalled).toBeTypeOf('boolean');
    expect(ally.way.length).toBeGreaterThan(1);
  }

  const again = retryFromCheckpoint(game);
  expect(again.allies).toEqual(kept);
  expect(again.allies[0]).not.toBe(game.checkpoint?.allies[0]);
});

test(
  'going back to the checkpoint brings the buddy back as the checkpoint kept it',
  () => {
    const game = newPlayGame(M1B_HAND);
    runQuiet(game, 60);
    // cp1 is taken while the buddy is still running
    breakPillboxes(game);
    const kept = structuredClone(allyById(game.allies, 'buddy'));
    expect(kept.down).toBe(false);
    expect(allyById(game.checkpoint?.allies ?? [], 'buddy')).toEqual(kept);
    runQuiet(game, 60 * 20);
    expect(allyById(game.allies, 'buddy').down).toBe(false); // no fate brings it down any more

    const again = retryFromCheckpoint(game);
    const keptAgain = allyById(again.allies, 'buddy');
    expect(keptAgain).toEqual(kept);
    expect(keptAgain).not.toBe(game.checkpoint?.allies.find(ally => ally.id === 'buddy'));
    expect(again.allies.map(ally => ally.id)).toEqual(['buddy', 'cover-b1', 'cover-b2', 'cover-b3', 'gunner']);
    // it runs on from there and still lives
    expect(downs(runQuiet(again, 60 * 20))).toHaveLength(0);
    // and the checkpoint itself still holds the buddy running
    expect(allyById(game.checkpoint?.allies ?? [], 'buddy')).toEqual(kept);
  },
  LONG,
);

// SB-2301: an ally's shot takes health now. A sniper 60 m from an enemy takes its kit's share, suppresses it, and reports
// the tracer from its own chest to the enemy's.
test('a standing sniper’s shot takes an enemy’s health, suppresses it and reports the tracer', () => {
  seed(7);
  const game = newPlayGame(M1B_HAND);
  clearInfantry(game);
  game.sectors = null;
  game.trickle = null;
  game.armor = Number.MAX_SAFE_INTEGER;
  const sniper = allyById(game.allies, 'cover-b1');
  game.allies = [sniper];
  sniper.x = 0;
  sniper.y = 0;
  sniper.z = 100;
  sniper.next = sniper.way.length;
  sniper.down = false;
  sniper.fireT = 0;
  const target = newEnemy('ally-fire-target', 'ally-fire', 'grunt', 0, 40);
  target.awake = true;
  game.enemies = [target];
  const full = ENEMIES.grunt.hp;

  step(game, IDLE, DT);
  expect(target.hp).toBeCloseTo(full - full * ALLY_FIRE_TUNE.sniper.share, 6);
  expect(target.suppressT).toBeCloseTo(SUPPORT_TUNE.suppressSec, 6);
  const shot = game.events.find(event => event.kind === 'allyFire');
  expect(shot).toBeDefined();
  if (shot !== undefined && shot.kind === 'allyFire') {
    expect(shot.id).toBe('cover-b1');
    expect(shot.kit).toBe('sniper');
    expect(shot.from).toEqual({ x: 0, y: sniper.y + ALLY_TUNE.fireHeight, z: 100 });
    expect(shot.to.z).toBeCloseTo(target.z, 6);
  }
});

test('the allies hold their fire during the landing cutscene', () => {
  const game = newGame(M1B_HAND);
  step(game, IDLE, 0); // the intro puts them aboard
  expect(game.script.cutscene).not.toBeNull();
  const sniper = allyById(game.allies, 'cover-b1');
  sniper.fireT = 0;
  const target = newEnemy('ally-fire-target', 'ally-fire', 'grunt', sniper.x, sniper.z - 60);
  target.awake = true;
  game.enemies = [target];
  for (let i = 0; i < 10; i++) step(game, IDLE, DT);
  expect(game.events.some(event => event.kind === 'allyFire')).toBe(false);
  expect(target.hp).toBe(ENEMIES.grunt.hp);
});

// SB-2302: the enemies' fire at the allies. A grunt within reach of both the mech and the sniper puts a share of its
// shots at the sniper, and its health can run out.
test(
  'an enemy’s shot at an ally takes its health and brings it down by the gun',
  () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    clearInfantry(game);
    game.mech.x = 0;
    game.mech.z = NEAR_Z;
    game.armor = Number.MAX_SAFE_INTEGER;
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.battery.on = false;
    const sniper = allyById(game.allies, 'cover-b1');
    game.allies = [sniper];
    sniper.x = 0;
    sniper.y = 0;
    sniper.z = NEAR_Z - 10; // 10 m in front of the mech, as it was
    sniper.next = sniper.way.length;
    sniper.down = false;
    sniper.fireT = Number.MAX_SAFE_INTEGER; // its own fire must not take the grunt down first
    sniper.hp = ALLY_HP_TUNE.sniper - 1;
    const target = newEnemy('ally-hit-target', 'ally-hit', 'grunt', 0, NEAR_Z - 50);
    target.awake = true;
    game.enemies = [target];

    const events = run(game, IDLE, 60 * 45);
    const targeted = events.filter(event => event.kind === 'allyTargeted');
    expect(targeted.length).toBeGreaterThan(0);
    expect(targeted.every(event => event.kind === 'allyTargeted' && event.id === 'cover-b1')).toBe(true);
    expect(targeted.some(event => event.kind === 'allyTargeted' && event.hit)).toBe(true);
    expect(sniper.hp).toBeLessThan(ALLY_HP_TUNE.sniper - 1);
    expect(sniper.down).toBe(true);
    expect(events.find(event => event.kind === 'allyDown')).toMatchObject({
      kind: 'allyDown',
      id: 'cover-b1',
      by: 'gun',
    });
  },
  LONG,
);

test(
  'a scout’s health calls once when it falls below half, and calls again when it falls',
  () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    clearInfantry(game);
    game.mech.x = 0;
    game.mech.z = 110;
    game.armor = Number.MAX_SAFE_INTEGER;
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.battery.on = false;
    const buddy = allyById(game.allies, 'buddy');
    game.allies = [buddy];
    buddy.x = 0;
    buddy.y = 0;
    buddy.z = 100;
    buddy.next = buddy.way.length;
    buddy.down = false;
    buddy.fireT = Number.MAX_SAFE_INTEGER; // its own fire must not take the grunt down first
    buddy.hp = ALLY_HP_TUNE.scout * ALLY_TUNE.callAt + 1; // one hit takes it below half
    const target = newEnemy('ally-hit-target', 'ally-hit', 'grunt', 0, 60);
    target.awake = true;
    game.enemies = [target];

    const events = run(game, IDLE, 60 * 45);
    const hurt = events.filter(event => event.kind === 'allyCall' && event.line === ALLY_CALL_LINES.scout.hurt);
    expect(hurt).toEqual([{ kind: 'allyCall', id: 'buddy', line: 'm1.ally-hurt.scout' }]);
    expect(buddy.down).toBe(true);
    expect(events.find(event => event.kind === 'allyDown')).toMatchObject({
      kind: 'allyDown',
      id: 'buddy',
      by: 'gun',
    });
    const down = events.filter(event => event.kind === 'allyCall' && event.line === ALLY_CALL_LINES.scout.down);
    expect(down).toEqual([{ kind: 'allyCall', id: 'buddy', line: 'm1.ally-down.scout' }]);
    expect(events.indexOf(hurt[0])).toBeLessThan(events.indexOf(down[0]));
  },
  LONG,
);

test(
  'two allies that fall in the same frame call it once, in the first one’s kit',
  () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    clearInfantry(game);
    game.mech.x = 0;
    game.mech.z = NEAR_Z;
    game.armor = Number.MAX_SAFE_INTEGER;
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.battery.on = false;
    const left = allyById(game.allies, 'buddy');
    const right = allyById(game.allies, 'cover-b3');
    game.trickle = null;
    game.propBoxes = []; // an open field, so every grunt has its line to the mech and to its ally
    game.targets = [];
    game.allies = [left, right];
    for (const [ally, x] of [
      [left, -20],
      [right, 0],
    ] as const) {
      ally.x = x;
      ally.y = 0;
      ally.z = NEAR_Z - 10; // 10 m in front of the mech, as it was
      ally.next = ally.way.length;
      ally.down = false;
      ally.fireT = Number.MAX_SAFE_INTEGER; // their own fire must not take the grunts down first
      ally.hp = 1;
    }
    // one grunt in front of each ally
    game.enemies = [-20, 0].map(x => {
      const grunt = newEnemy(`pair-${x}`, 'pair', 'grunt', x, NEAR_Z - 50);
      grunt.awake = true;
      return grunt;
    });
    // every shot that is not the infantry's goes at an ally, and every one of them hits
    const kept = { share: ALLY_HIT_TUNE.allyShare, chance: ALLY_HIT_TUNE.allyHitChance };
    ALLY_HIT_TUNE.allyShare = 1;
    ALLY_HIT_TUNE.allyHitChance = 1;
    try {
      let frame: GameEvent[] = [];
      for (let i = 0; i < 60 * 10 && !frame.some(event => event.kind === 'allyDown'); i++) {
        for (const grunt of game.enemies) grunt.wait = 0; // both ready on every frame, so they shoot on the same one
        step(game, IDLE, DT);
        frame = [...game.events];
      }
      expect(frame.filter(event => event.kind === 'allyDown').map(event => event.id)).toEqual(['buddy', 'cover-b3']);
      expect(frame.filter(event => event.kind === 'allyCall')).toEqual([
        { kind: 'allyCall', id: 'buddy', line: ALLY_CALL_LINES.scout.down },
      ]);
    } finally {
      ALLY_HIT_TUNE.allyShare = kept.share;
      ALLY_HIT_TUNE.allyHitChance = kept.chance;
    }
  },
  LONG,
);

// SB-2308: an enemy that cannot see the mech fires at the ally it can see. The wall is too long for the grunt to go round
// inside the test, so its line to the mech stays shut while the sniper stands in the open beside it.
test(
  'an enemy with no line to the mech fires at the ally it sees',
  () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    clearInfantry(game);
    game.armor = Number.MAX_SAFE_INTEGER;
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.battery.on = false;
    game.targets = [];
    const wall: GroundRect = { x: 0, z: -10, halfW: 80, halfD: 1, yaw: 0, top: 10 };
    game.rects = [wall];
    game.propBoxes = [rectBox(wall)];
    game.mech.x = 0;
    game.mech.y = 0;
    game.mech.z = -20;
    game.mech.grounded = true;
    const sniper = allyById(game.allies, 'cover-b1');
    game.allies = [sniper];
    sniper.x = 20;
    sniper.y = 0;
    sniper.z = 0;
    sniper.next = sniper.way.length;
    sniper.down = false;
    sniper.fireT = Number.MAX_SAFE_INTEGER; // its own fire must not take the grunt down first
    const target = newEnemy('ally-blind-target', 'ally-blind', 'grunt', 0, 0);
    target.awake = true;
    game.enemies = [target];

    const events = run(game, IDLE, 60 * 12);
    const targeted = events.filter(event => event.kind === 'allyTargeted');
    expect(targeted.length).toBeGreaterThan(0);
    expect(targeted.every(event => event.kind === 'allyTargeted' && event.id === 'cover-b1')).toBe(true);
    expect(targeted.some(event => event.kind === 'allyTargeted' && event.hit)).toBe(true);
    expect(sniper.hp).toBeLessThan(ALLY_HP_TUNE.sniper);
  },
  LONG,
);

test(
  'in the arena every shot still goes at the mech, so an ally is never hit',
  () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    clearInfantry(game);
    game.sectors = null;
    game.trickle = null;
    game.mech.x = 0;
    game.mech.z = 110;
    game.armor = Number.MAX_SAFE_INTEGER;
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.battery.on = false;
    const sniper = allyById(game.allies, 'cover-b1');
    game.allies = [sniper];
    sniper.x = 0;
    sniper.y = 0;
    sniper.z = 100;
    sniper.next = sniper.way.length;
    sniper.down = false;
    sniper.fireT = Number.MAX_SAFE_INTEGER;
    const target = newEnemy('ally-hit-target', 'ally-hit', 'grunt', 0, 60);
    target.awake = true;
    game.enemies = [target];

    const events = run(game, IDLE, 60 * 45);
    expect(events.some(event => event.kind === 'allyTargeted')).toBe(false);
    expect(events.some(event => event.kind === 'allyDown')).toBe(false);
    expect(sniper.hp).toBe(ALLY_HP_TUNE.sniper);
  },
  LONG,
);
