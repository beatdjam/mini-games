// The sectors in the sortie (SB-2210): the beach is cleared, the infantry moves up to its hold line and digs in; a
// suspend brings the sector's state and the waiting line back; a wiped-out crowd is made up from behind; and a game made
// with sectors off keeps the hold at the water's edge and says nothing about sectors.
import { describe, expect, test } from 'vitest';
import { FORTRESS_TUNE } from '../../src/data/fortress.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import { PAYOFF_TUNE } from '../../src/data/payoff.ts';
import { PROP_SIZE } from '../../src/data/props.ts';
import { M1_SECTORS, SECURE_TUNE, SECTOR_TUNE, type SectorId } from '../../src/data/sectors.ts';
import { GAUGE_TUNE, MECH_TUNE, RESERVE_TUNE } from '../../src/data/tune.ts';
import {
  fortressBlast,
  newGame,
  restartGame,
  sendToScript,
  step,
  type GameInput,
  type GameModel,
} from '../../src/logic/game.ts';
import { rectDistance, type GroundRect } from '../../src/logic/collide.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { hudModel } from '../../src/logic/hud.ts';
import { seed } from '../../src/logic/rng.ts';
import { arrivedSoldiers, sectorHold } from '../../src/logic/sectors.ts';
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

function alive(game: GameModel): number {
  return game.battle.crowd.soldiers.filter(soldier => soldier.alive).length;
}

// Takes every living enemy of the sector down and leaves the mech just inside it. An enemy on the sector's own wall's
// top counts too, though it stands landward of the sector's landZ (SB-2304).
function enterSector(game: GameModel, id: SectorId): void {
  const sector = M1_SECTORS.find(entry => entry.id === id);
  if (sector === undefined) throw new Error(`M1 has no ${id} sector`);
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0) continue;
    const onOwnWall =
      enemy.y !== undefined &&
      enemy.y > 0 &&
      (sector.spawn ?? []).some(zone => zone.y !== undefined && enemy.z >= zone.minZ);
    if (enemy.z < sector.landZ && !onOwnWall) continue;
    if (enemy.z > sector.seaZ + SECTOR_TUNE.seaMargin) continue;
    enemy.hp = 0;
  }
  game.mech.z = sector.seaZ - SECTOR_TUNE.enterDepth - 1;
}

// Blows a line's point as the game does when its charge goes off: the script's record is what the hold reads.
function blowLine(game: GameModel, id: string): void {
  sendToScript(game, { kind: 'blast', id });
}

// The sectors cleared this frame, so a failed check shows which ones.
function clearedNow(game: GameModel): string[] {
  return game.events.flatMap(event => (event.kind === 'sectorCleared' ? [event.sector] : []));
}

function said(game: GameModel, line: string): boolean {
  return game.radio?.line === line || game.radioQueue.some(item => item.line === line);
}

describe('the sectors of M1', () => {
  test('the infantry waits before a closed line and pours in once the mech blows it open', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const beach = M1_SECTORS[0];
    const line1 = M1B_HAND.blasts?.find(point => point.id === 'l1-a')?.line ?? 0;
    const waitZ = line1 + SECTOR_TUNE.lineMargin;
    enterSector(game, 'beach');
    const before = game.battle.crowd.soldiers.length;
    step(game, idle, DT);
    expect(game.sectors?.phase[0]).toBe('advancing');
    expect(game.events.some(event => event.kind === 'sectorCleared')).toBe(true);
    // line 1 is still closed: the hold is 6m seaward of it, and the radio says to blow it open. A cleared sector has no
    // radio of its own any more (SB-2314).
    expect(game.battle.crowd.holdZ).toBe(waitZ);
    expect(game.battle.crowd.soldiers.length).toBe(before + SECTOR_TUNE.surge);
    expect(said(game, 'm1.sector-cleared')).toBe(false);
    expect(said(game, 'm1.sector-line-closed')).toBe(true);

    // The infantry walks to the closed line and waits there: it is not at the beach's hold, so the beach is not secured.
    // Armour set aside and the held line's loss off, so the test is about the walk and the wait.
    game.armor = Number.MAX_SAFE_INTEGER;
    game.battleTune = { ...game.battleTune, holdLossRate: 0, holdLossRamp: 0 };
    let secured = false;
    for (let frame = 0; frame < 60 * 20 && !secured; frame++) {
      step(game, idle, DT);
      secured = game.events.some(event => event.kind === 'sectorSecured');
    }
    expect(secured).toBe(false);
    expect(
      game.battle.crowd.soldiers.filter(soldier => soldier.alive).every(soldier => soldier.z >= waitZ - 1e-9),
    ).toBe(true);
    expect(game.sectors?.phase[0]).toBe('advancing');

    // A blast on line 1 opens it: the hold moves to the beach's own line, the infantry pours through, and the sector is
    // secured and counterattacked.
    blowLine(game, 'l1-a');
    step(game, idle, DT);
    expect(game.battle.crowd.holdZ).toBe(beach.holdZ);
    for (let frame = 0; frame < 60 * 60 && !secured; frame++) {
      step(game, idle, DT);
      secured = game.events.some(event => event.kind === 'sectorSecured');
    }
    expect(secured).toBe(true);
    expect(game.events.some(event => event.kind === 'sectorCounter')).toBe(true);
    expect(game.sectors?.phase[0]).toBe('counter');
  });

  // SB-2333: securing a sector gives some armour back, never past the mech's full armour.
  test('a securing gives the mech some armour back, up to its full armour', () => {
    // A securing with no enemy left to fire that frame, so only the securing changes the armour.
    function secureArmour(startArmor: number): number {
      seed(7);
      const game = newPlayGame(M1B_HAND);
      enterSector(game, 'beach');
      step(game, idle, DT);
      blowLine(game, 'l1-a');
      game.armor = startArmor;
      for (let frame = 0; frame < 60 * 60; frame++) {
        for (const enemy of game.enemies) enemy.hp = 0;
        const before = game.armor;
        step(game, idle, DT);
        if (game.events.some(event => event.kind === 'sectorSecured')) {
          expect(game.armor).toBe(Math.min(MECH_TUNE.armor, before + SECURE_TUNE.armor));
          return game.armor;
        }
      }
      throw new Error('the beach was not secured');
    }
    expect(secureArmour(MECH_TUNE.armor - SECURE_TUNE.armor - 10)).toBe(MECH_TUNE.armor - 10);
    expect(secureArmour(MECH_TUNE.armor - 10)).toBe(MECH_TUNE.armor);
  });

  // SB-2319: the line follows the mech into a sector it is clearing, so the mech is not taken for isolated while it goes
  // in to clear the sector.
  test('the infantry follows the mech into a sector it is clearing', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const beach = M1_SECTORS[0];
    for (const enemy of game.enemies) enemy.hp = 0;
    // a dormant keeper in the beach keeps it to be cleared
    game.enemies.push(newEnemy('keeper', 'test', 'grunt', 0, beach.landZ + 5, 0, true));
    game.mech.z = (beach.seaZ + beach.landZ) / 2;
    step(game, idle, DT);
    expect(game.sectors?.phase[0]).toBe('idle');
    const holdZ = game.battle.crowd.holdZ;
    if (holdZ === null) throw new Error('the beach has no hold line');
    expect(game.mech.z - holdZ).toBeLessThan(GAUGE_TUNE.warnGap);
    expect(game.isolation).toBe('near');
  });

  test('the infantry at the beach hold line shoots an enemy inland', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    enterSector(game, 'beach');
    step(game, idle, DT);
    blowLine(game, 'l1-a');
    game.armor = Number.MAX_SAFE_INTEGER;
    let secured = false;
    for (let frame = 0; frame < 60 * 60 && !secured; frame++) {
      step(game, idle, DT);
      secured = game.events.some(event => event.kind === 'sectorSecured');
    }
    expect(secured).toBe(true);
    const holdZ = game.battle.crowd.holdZ;
    if (holdZ === null) throw new Error('the beach has no hold line');
    expect(arrivedSoldiers(game.battle.crowd, holdZ).length).toBeGreaterThan(0);

    // clear the field so the only enemy the test watches is its own, then put it 40 m inland of the hold line
    for (const enemy of game.enemies) enemy.hp = 0;
    const target = newEnemy('support-target', 'support', 'grunt', 0, holdZ - 40);
    target.awake = true;
    game.enemies.push(target);
    const full = target.hp;
    let hurt = false;
    let down = false;
    for (let frame = 0; frame < 60 * 30 && !down; frame++) {
      step(game, idle, DT);
      if (target.hp < full) hurt = true;
      down = target.hp <= 0;
    }
    expect(hurt).toBe(true);
    expect(down).toBe(true);
  });

  test('the secured beach is counterattacked, and becomes stable once its three are down', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const beach = M1_SECTORS[0];
    enterSector(game, 'beach');
    step(game, idle, DT);
    blowLine(game, 'l1-a');
    game.armor = Number.MAX_SAFE_INTEGER;
    let countered = false;
    for (let frame = 0; frame < 60 * 60 && !countered; frame++) {
      step(game, idle, DT);
      countered = game.events.some(event => event.kind === 'sectorCounter');
    }
    expect(countered).toBe(true);
    expect(game.sectors?.phase[0]).toBe('counter');

    // one enemy every counterEvery, at the sector's land-side edge less counterBack
    const spawns: { x: number; z: number; frame: number }[] = [];
    for (let frame = 0; frame < 60 * 10 && spawns.length < beach.counter; frame++) {
      step(game, idle, DT);
      for (const event of game.events) {
        if (event.kind === 'sectorSpawn') spawns.push({ x: event.x, z: event.z, frame });
      }
    }
    expect(spawns).toHaveLength(beach.counter);
    const z = beach.landZ - SECTOR_TUNE.counterBack;
    for (const spawn of spawns) expect(spawn.z).toBeCloseTo(z);
    // the spawns are counterEvery apart, give or take the frame the timer lands on
    const every = Math.round(SECTOR_TUNE.counterEvery / DT);
    for (let i = 1; i < spawns.length; i++) {
      const gap = spawns[i].frame - spawns[i - 1].frame;
      expect(gap).toBeGreaterThanOrEqual(every - 1);
      expect(gap).toBeLessThanOrEqual(every + 1);
    }
    const counterEnemies = game.enemies.filter(enemy => enemy.wave === 'counter-beach');
    expect(counterEnemies).toHaveLength(beach.counter);
    expect(game.sectors?.counterIds[0]).toHaveLength(beach.counter);

    // with the counterattack still standing the sector is not stable; all down, it is
    expect(game.sectors?.phase[0]).toBe('counter');
    for (const enemy of counterEnemies) enemy.hp = 0;
    step(game, idle, DT);
    expect(game.events.some(event => event.kind === 'sectorStable' && event.sector === 'beach')).toBe(true);
    expect(game.sectors?.phase[0]).toBe('stable');
  });

  test('a thin line at the hold makes a weak hold', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const beach = M1_SECTORS[0];
    enterSector(game, 'beach');
    step(game, idle, DT);
    expect(game.sectors?.phase[0]).toBe('advancing');
    // need soldiers, fewer than weakArrived, stand at the hold line
    expect(beach.need).toBeLessThan(SECTOR_TUNE.weakArrived);
    game.battle.crowd.soldiers.forEach((soldier, index) => {
      soldier.alive = index < beach.need;
      soldier.post = null;
      soldier.z = beach.holdZ;
    });
    step(game, idle, DT);
    expect(game.events.some(event => event.kind === 'sectorSecured' && event.sector === 'beach')).toBe(true);

    // no counterattack enemy stands: the sector becomes stable with a weak hold
    game.sectors!.counterLeft[0] = 0;
    game.enemies = [];
    step(game, idle, DT);
    expect(game.events).toContainEqual({ kind: 'sectorStable', sector: 'beach', weak: true });
    expect(game.sectors?.weak[0]).toBe(true);
  });

  test('the sectors do not move while a cutscene plays, the mech is downed or the sortie is cleared', () => {
    for (const hold of ['cutscene', 'downed', 'cleared'] as const) {
      seed(7);
      const game = newPlayGame(M1B_HAND);
      enterSector(game, 'beach');
      if (hold === 'cutscene') game.script.cutscene = { id: 'beach-held', left: 1000 };
      else game[hold] = true;
      for (let frame = 0; frame < 60; frame++) step(game, idle, DT);
      expect(game.sectors?.phase[0], hold).toBe('idle');
      expect(
        game.events.some(event => event.kind === 'sectorCleared'),
        hold,
      ).toBe(false);
    }
  });

  test('a restart makes the sectors, the trickle, the support and the battle layer again, as a new game has them', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    enterSector(game, 'beach');
    step(game, idle, DT);
    expect(game.sectors?.phase[0]).toBe('advancing');
    const again = restartGame(game);
    expect(again.battle).not.toBe(game.battle);
    expect(again.sectors?.phase).toEqual(M1_SECTORS.map(() => 'idle'));
    expect(again.battle.crowd.holdZ).toBe(SECTOR_TUNE.startHoldZ);
    expect(again.trickle?.spent.every(spent => spent === 0)).toBe(true);
    expect(again.supportT).toBe(0);
  });

  test('a suspend brings the sectors and the waiting line back', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    enterSector(game, 'beach');
    step(game, idle, DT);
    const back = restoreSuspend(JSON.parse(JSON.stringify(suspendOf(game))));
    if (back === null) throw new Error('the suspend was not read');
    const line1 = M1B_HAND.blasts?.find(point => point.id === 'l1-a')?.line ?? 0;
    expect(back.sectors).toEqual(game.sectors);
    expect(back.battle.crowd.holdZ).toBe(line1 + SECTOR_TUNE.lineMargin);
  });

  test('a wiped-out crowd is made up from behind while the line is held', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    for (const soldier of game.battle.crowd.soldiers) soldier.alive = false;
    expect(alive(game)).toBe(0);
    expect(game.reserve).toBe(RESERVE_TUNE.start);
    step(game, idle, DT);
    expect(alive(game)).toBe(SECTOR_TUNE.refill);
    // SB-2320: the refill comes out of the reserve
    expect(game.reserve).toBe(RESERVE_TUNE.start - SECTOR_TUNE.refill);
  });

  // SB-2320: a cleared sector's wave and a wiped-out line's refill come out of a finite reserve, and a securing adds some
  // back. A thin reserve sends only what is left.
  test('a cleared sector takes its wave from the reserve, and a securing puts soldiers back into it', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const beach = M1_SECTORS[0];
    const before = game.battle.crowd.soldiers.length;
    expect(game.reserve).toBe(RESERVE_TUNE.start);
    enterSector(game, 'beach');
    step(game, idle, DT);
    expect(clearedNow(game)).toEqual(['beach']);
    expect(game.battle.crowd.soldiers.length).toBe(before + SECTOR_TUNE.surge);
    expect(game.reserve).toBe(RESERVE_TUNE.start - SECTOR_TUNE.surge);

    // the infantry reaches the beach's hold line: securing puts perSecure soldiers back into the reserve
    for (const soldier of game.battle.crowd.soldiers) {
      soldier.alive = true;
      soldier.post = null;
      soldier.z = beach.holdZ;
    }
    step(game, idle, DT);
    expect(game.events.some(event => event.kind === 'sectorSecured' && event.sector === 'beach')).toBe(true);
    expect(game.reserve).toBe(RESERVE_TUNE.start - SECTOR_TUNE.surge + RESERVE_TUNE.perSecure);
  });

  test('a reserve that is too thin sends only the soldiers it has, and an empty one sends none', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    game.reserve = SECTOR_TUNE.surge - 3;
    const before = game.battle.crowd.soldiers.length;
    enterSector(game, 'beach');
    step(game, idle, DT);
    expect(clearedNow(game)).toEqual(['beach']);
    expect(game.battle.crowd.soldiers.length).toBe(before + SECTOR_TUNE.surge - 3);
    expect(game.reserve).toBe(0);

    // the beach is behind the line now; the next clearing asks for a wave with nothing behind it, so none comes
    game.sectors!.phase[0] = 'stable';
    const line1 = M1_SECTORS[1];
    const empty = game.battle.crowd.soldiers.length;
    game.mech.z = line1.seaZ - SECTOR_TUNE.enterDepth - 1;
    for (const enemy of game.enemies) {
      if (enemy.z >= line1.landZ && enemy.z <= line1.seaZ + SECTOR_TUNE.seaMargin) enemy.hp = 0;
    }
    step(game, idle, DT);
    expect(clearedNow(game)).toEqual(['line1']);
    expect(game.battle.crowd.soldiers.length).toBe(empty);
    expect(game.reserve).toBe(0);
  });

  test('with the reserve empty, one soldier walks up every trickleSec', () => {
    seed(7);
    // no cues or waves of the mission: the thin trickle is the only soldier that comes
    const game = newPlayGame(M1B_HAND, { ...M1, cues: [], waves: [] });
    const beach = M1_SECTORS[0];
    // the beach is the front and still to be cleared; the sectors behind stay idle, so the line is held
    game.sectors!.phase.fill('idle');
    game.sectors!.phase[0] = 'advancing';
    game.mech.z = beach.seaZ - SECTOR_TUNE.enterDepth - 1;
    for (const enemy of game.enemies) enemy.hp = 0;
    game.trickle = null;
    game.armor = Number.MAX_SAFE_INTEGER;
    game.battleTune = { ...game.battleTune, allyWaves: 0, shellEvery: 0 };
    for (const soldier of game.battle.crowd.soldiers) soldier.alive = false;
    game.reserve = 0;
    game.reserveT = RESERVE_TUNE.trickleSec;

    const until = (count: number): void => {
      for (let frame = 0; frame < 60 * 30 && alive(game) < count; frame++) step(game, idle, DT);
    };
    until(1);
    expect(alive(game)).toBe(1);
    // no second soldier comes until the next trickleSec
    for (let frame = 0; frame < Math.round(RESERVE_TUNE.trickleSec / DT) - 10; frame++) step(game, idle, DT);
    expect(alive(game)).toBe(1);
    until(2);
    expect(alive(game)).toBe(2);
    expect(game.reserve).toBe(0);
  });

  // SB-2320: the front is slowed, not shut, by an empty reserve. The thin trickle feeds the line until the sector's need
  // stands at the hold line, and the sector is still secured.
  test('a wiped-out line with an empty reserve still secures the sector after waiting', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND, { ...M1, cues: [], waves: [] });
    const beach = M1_SECTORS[0];
    // the sectors behind the beach stay idle: the line is held while the beach is still to be cleared
    game.sectors!.phase.fill('idle');
    game.sectors!.phase[0] = 'advancing';
    game.mech.z = beach.seaZ - SECTOR_TUNE.enterDepth - 1;
    for (const enemy of game.enemies) enemy.hp = 0;
    game.trickle = null;
    game.armor = Number.MAX_SAFE_INTEGER;
    game.battleTune = { ...game.battleTune, allyWaves: 0, shellEvery: 0 };
    // the beach's own hold line is where it waits, not the closed line before it
    blowLine(game, 'l1-a');
    for (const soldier of game.battle.crowd.soldiers) soldier.alive = false;
    game.reserve = 0;
    game.reserveT = RESERVE_TUNE.trickleSec;

    let securedAt: number | null = null;
    for (let frame = 0; frame < 60 * 180 && securedAt === null; frame++) {
      step(game, idle, DT);
      if (game.events.some(event => event.kind === 'sectorSecured' && event.sector === 'beach')) securedAt = frame + 1;
    }
    expect(securedAt).not.toBeNull();
    expect(game.battle.crowd.holdZ).toBe(beach.holdZ);
  }, 20_000);

  // SB-2320: a line a few short of `need` with some soldiers still alive and a reserve behind it is made up from the
  // reserve; the wave only comes when every soldier is down and the thin trickle only when the reserve is empty.
  test('a line short of need with soldiers alive is topped up from the reserve', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND, { ...M1, cues: [], waves: [] });
    const beach = M1_SECTORS[0];
    game.sectors!.phase.fill('idle');
    game.sectors!.phase[0] = 'advancing';
    game.mech.z = beach.seaZ - SECTOR_TUNE.enterDepth - 1;
    for (const enemy of game.enemies) enemy.hp = 0;
    game.trickle = null;
    game.armor = Number.MAX_SAFE_INTEGER;
    game.battleTune = { ...game.battleTune, allyWaves: 0, shellEvery: 0 };
    blowLine(game, 'l1-a');
    // only need - 2 soldiers are left, far from the line, and every one of them walks with it
    const left = beach.need - 2;
    game.battle.crowd.soldiers.forEach((soldier, index) => {
      soldier.alive = index < left;
      soldier.post = null;
      soldier.z = beach.holdZ + 80;
    });
    game.reserve = 10;
    step(game, idle, DT);
    expect(alive(game)).toBe(beach.need);
    expect(game.reserve).toBe(10 - 2);
    // the line is at need now: nothing more is taken from the reserve
    step(game, idle, DT);
    expect(game.reserve).toBe(10 - 2);
  });

  test('a game with the sectors off keeps the hold at the water’s edge and says nothing', () => {
    seed(7);
    const game = newGame(M1B_HAND, M1, { sectors: false });
    step(game, idle, 0);
    sendToScript(game, { kind: 'skip' });
    game.mech.z = 160;
    for (const enemy of game.enemies) enemy.hp = 0;
    const kinds = new Set<string>();
    const lines = new Set<string>();
    for (let frame = 0; frame < 60 * 30; frame++) {
      step(game, idle, DT);
      for (const event of game.events) kinds.add(event.kind);
      if (game.radio !== null) lines.add(game.radio.line);
    }
    expect(game.sectors).toBeNull();
    expect(kinds.has('sectorCleared')).toBe(false);
    expect(kinds.has('sectorSecured')).toBe(false);
    expect([...lines].some(line => line.startsWith('m1.sector'))).toBe(false);
    expect(game.battle.crowd.holdZ).toBe(SECTOR_TUNE.startHoldZ);
  });
});

// SB-2280: the front runs on past the pillbox line to the magazine, and the securing, the counterattack and the
// waiting line go on there too.
describe('the sectors past the pillbox line', () => {
  const CBAND = M1_SECTORS.find(entry => entry.id === 'cband')!;
  const YARD = M1_SECTORS.find(entry => entry.id === 'yard')!;

  // The fortress walls that stand before the blast (SB-2284): the sea wall and the two side walls. The land wall is
  // `collapse`, so the charge takes it away and it is not one of the walls the infantry walks round.
  function standingFortWalls(): GroundRect[] {
    const size = PROP_SIZE.fortWall;
    return M1B_HAND.props
      .filter(prop => prop.kind === 'fortWall' && prop.z !== FORTRESS_TUNE.landWallZ)
      .map(prop => ({
        x: prop.x,
        z: prop.z,
        halfW: (size.w * prop.scale) / 2,
        halfD: (size.d * prop.scale) / 2,
        yaw: prop.yaw,
      }));
  }

  // Puts every living soldier at a sector's hold line, walking (no post), so the sector is secured on the next frame.
  function lineAtHold(game: GameModel, holdZ: number): void {
    for (const soldier of game.battle.crowd.soldiers) {
      soldier.alive = true;
      soldier.post = null;
      soldier.z = holdZ;
    }
  }

  test('a new game has eleven sectors, all the enemy’s land', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    expect(game.sectors?.phase).toHaveLength(11);
    expect(game.sectors?.phase.every(phase => phase === 'idle')).toBe(true);
  });

  test('the cband is cleared and secured in the sortie, and its counterattack is called', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    // the sectors before it are behind the line, so cband is the front
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[4] = 'idle';
    enterSector(game, 'cband');
    step(game, idle, DT);
    expect(game.sectors?.phase[4]).toBe('advancing');
    expect(said(game, 'm1.sector-cleared')).toBe(false);

    lineAtHold(game, CBAND.holdZ);
    game.radio = null;
    game.radioQueue.length = 0;
    step(game, idle, DT);
    expect(game.sectors?.phase[4]).toBe('counter');
    expect(said(game, 'm1.sector-secured-counter')).toBe(true);
    expect(said(game, 'm1.sector-secured')).toBe(false);
    const securedLines = [...(game.radio === null ? [] : [game.radio]), ...game.radioQueue].filter(
      entry => entry.line === 'm1.sector-secured-counter',
    );
    expect(securedLines).toHaveLength(1);

    // the counterattack comes out on the sea wall's top (SB-2304); the points themselves are the unit's counterPoint test
    let first: (typeof game.enemies)[number] | undefined;
    for (let frame = 0; frame < 60 * 10 && first === undefined; frame++) {
      step(game, idle, DT);
      first = game.enemies.find(enemy => enemy.wave === 'counter-cband');
    }
    expect(first?.y).toBe(FORTRESS_TUNE.wallH);
  });

  test('a later sector with no counterattack of its own says nothing about one', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[6] = 'advancing';
    lineAtHold(game, YARD.holdZ);
    game.radio = null;
    game.radioQueue.length = 0;
    step(game, idle, DT);
    expect(game.sectors?.phase[6]).toBe('counter');
    expect(said(game, 'm1.sector-secured')).toBe(true);
    expect(said(game, 'm1.sector-secured-counter')).toBe(false);
    // the next frame it is stable; the stable sector has no radio of its own any more (SB-2314)
    game.radio = null;
    game.radioQueue.length = 0;
    step(game, idle, DT);
    expect(game.sectors?.phase[6]).toBe('stable');
    expect(said(game, 'm1.sector-stable')).toBe(false);
    expect(game.sectors?.weak[6]).toBe(false);
  });

  test('the infantry’s hold line is the cband’s once it is cleared', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    game.sectors!.phase.fill('idle');
    for (let i = 0; i < 4; i++) game.sectors!.phase[i] = 'stable';
    game.sectors!.phase[4] = 'secured';
    const open = (M1B_HAND.blasts ?? []).filter(point => point.line !== null).map(point => point.id);
    expect(sectorHold(game.sectors, game.mech.z, game.enemies, open, M1B_HAND.blasts ?? [])).toEqual({
      holdZ: CBAND.holdZ,
      held: true,
    });
  });

  test('a suspend keeps all eleven sectors', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[4] = 'advancing';
    game.sectors!.phase[10] = 'counter';
    game.sectors!.counterLeft[10] = 3;
    const back = restoreSuspend(JSON.parse(JSON.stringify(suspendOf(game))));
    if (back === null) throw new Error('the suspend was not read');
    expect(back.sectors).toEqual(game.sectors);
    expect(back.sectors?.phase).toHaveLength(11);
  });

  // SB-2283: the gate's gun, the plug's mid boss and the magazine's guns keep their sector from being cleared.
  test('the gate is cleared once its fortress gun is down and every enemy is out of it', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const index = M1_SECTORS.findIndex(entry => entry.id === 'gate');
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[index] = 'idle';
    enterSector(game, 'gate');
    step(game, idle, DT);
    expect(game.sectors?.phase[index]).toBe('idle');
    expect(clearedNow(game)).toEqual([]);

    const gun = game.targets.find(target => target.kind === 'fortressGun');
    if (gun === undefined) throw new Error('the map has no fortress gun');
    gun.hp = 0;
    enterSector(game, 'gate');
    step(game, idle, DT);
    expect(clearedNow(game)).toEqual(['gate']);
    expect(game.sectors?.phase[index]).toBe('advancing');
  });

  test('the plug is cleared once the warden is down, even before it has come out', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const index = M1_SECTORS.findIndex(entry => entry.id === 'plug');
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[index] = 'idle';
    enterSector(game, 'plug');
    step(game, idle, DT);
    expect(game.sectors?.phase[index]).toBe('idle');
    expect(game.script.wardenDown).toBe(false);

    game.script.wardenDown = true;
    enterSector(game, 'plug');
    step(game, idle, DT);
    expect(clearedNow(game)).toEqual(['plug']);
    expect(game.sectors?.phase[index]).toBe('advancing');
  });

  test('the magazine is cleared once its two main guns are down, not when the magazine itself breaks', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const index = M1_SECTORS.findIndex(entry => entry.id === 'magazine');
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[index] = 'idle';
    enterSector(game, 'magazine');
    step(game, idle, DT);
    expect(game.sectors?.phase[index]).toBe('idle');
    expect(clearedNow(game)).toEqual([]);

    for (const target of game.targets) {
      if (target.kind === 'gun') target.hp = 0;
    }
    const magazine = game.targets.find(target => target.kind === 'magazine');
    if (magazine === undefined) throw new Error('the map has no magazine');
    expect(magazine.hp).toBeGreaterThan(0);
    enterSector(game, 'magazine');
    step(game, idle, DT);
    expect(clearedNow(game)).toEqual(['magazine']);
    expect(game.sectors?.phase[index]).toBe('advancing');
  });

  // SB-2284: the yard's hold line stands behind the sea wall, so the infantry has to go through the sea gate, and it
  // never stands inside a wall on the way.
  test('the infantry goes through the sea gate without entering a wall, and the yard is secured', () => {
    seed(7);
    // A mission with no cues of its own: the yard's script waves would come out and take the test off the walls.
    const game = newPlayGame(M1B_HAND, { ...M1, cues: [], waves: [] });
    const index = M1_SECTORS.findIndex(entry => entry.id === 'yard');
    // the gate is behind the line, and the later sectors are still the enemy's: the yard is the front
    game.sectors!.phase.fill('idle');
    for (let i = 0; i < index; i++) game.sectors!.phase[i] = 'stable';
    game.script.flags.push('yard-1-clear', 'yard-2-clear', 'yard-3-clear');
    game.trickle = null;
    game.enemies = [];
    game.armor = Number.MAX_SAFE_INTEGER;
    game.battleTune = { ...game.battleTune, allyWaves: 0, shellEvery: 0 };
    // every defence line behind the yard is open, as it is when the mech has come this far
    for (const point of M1B_HAND.blasts ?? []) if (point.line !== null) blowLine(game, point.id);
    // the infantry is up at the open ground before the fortress, as the earlier sectors leave it
    game.battle.crowd.soldiers.forEach((soldier, i) => {
      soldier.alive = true;
      soldier.post = null;
      soldier.waited = false;
      soldier.x = -30 + (i % 16) * 4;
      soldier.z = -50 - Math.floor(i / 16) * 2;
    });
    enterSector(game, 'yard');
    step(game, idle, DT);
    expect(game.sectors?.phase[index]).toBe('advancing');
    expect(game.battle.crowd.holdZ).toBe(YARD.holdZ);

    const walls = standingFortWalls();
    expect(walls.length).toBeGreaterThan(0);
    let securedAt = 0;
    for (let frame = 0; frame < 60 * 60; frame++) {
      step(game, idle, DT);
      game.battle.crowd.soldiers.forEach((soldier, who) => {
        if (!soldier.alive) return;
        walls.forEach((wall, which) => {
          const at = `frame ${frame}, soldier ${who} at (${soldier.x.toFixed(1)}, ${soldier.z.toFixed(1)}), wall ${which}`;
          expect(rectDistance(wall, soldier.x, soldier.z), at).toBeGreaterThan(0);
        });
      });
      if (securedAt === 0 && game.events.some(event => event.kind === 'sectorSecured' && event.sector === 'yard')) {
        securedAt = frame + 1;
      }
    }
    expect(securedAt).toBeGreaterThan(0);
    expect(['counter', 'stable']).toContain(game.sectors?.phase[index]);
    // every posted soldier gets to its post inside the yard: none is left pressed against a wall on the way
    const posted = game.battle.crowd.soldiers.filter(soldier => soldier.alive && soldier.post !== null);
    expect(posted.length).toBeGreaterThan(0);
    for (const soldier of posted) {
      const post = soldier.post!;
      const at = `soldier at (${soldier.x.toFixed(1)}, ${soldier.z.toFixed(1)}), post (${post.x.toFixed(1)}, ${post.z.toFixed(1)})`;
      expect(Math.hypot(soldier.x - post.x, soldier.z - post.z), at).toBeLessThan(1);
    }
    // the gate costs the line some time, but it gets in well inside a minute
    expect(securedAt / 60).toBeLessThan(60);
    // the swarm (SB-2333) made this run slower; with the other files running beside it, 20 s was too tight
  }, 60000);

  test('once the blast takes the land wall down, the infantry walks through where it stood', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    game.sectors!.phase.fill('stable');
    game.trickle = null;
    game.enemies = [];
    game.armor = Number.MAX_SAFE_INTEGER;
    game.battleTune = { ...game.battleTune, allyWaves: 0, shellEvery: 0 };
    game.mech.z = 0;
    // one soldier just seaward of the land wall, posted on its far side
    const soldier = game.battle.crowd.soldiers[0];
    game.battle.crowd.soldiers = [soldier];
    soldier.alive = true;
    soldier.post = { x: -12, z: -140 };
    soldier.x = -12;
    soldier.z = -118;
    // the wall stands: it stops just before it
    for (let frame = 0; frame < 120; frame++) step(game, idle, DT);
    expect(soldier.z).toBeGreaterThan(-121.5);
    // the charge in the land wall blows: the land wall, the side walls and the door come out of the rects
    const bomb = game.blasts.find(blast => blast.id === 'fort-bomb');
    if (bomb === undefined) throw new Error('the map has no fort-bomb');
    const before = game.rects.length;
    fortressBlast(game);
    expect(game.rects.length).toBeLessThan(before);
    for (let frame = 0; frame < 60 * 10; frame++) step(game, idle, DT);
    expect(soldier.z).toBeLessThan(-131);
  });
});

// SB-2310: securing a sector is a step of its own, with a heading, a soft knock and a glow on the front gauge.
describe('securing a sector', () => {
  // Puts every living soldier at the hold line, walking (no post), so the sector is secured on the next frame.
  function lineAtHold(game: GameModel, holdZ: number): void {
    for (const soldier of game.battle.crowd.soldiers) {
      soldier.alive = true;
      soldier.post = null;
      soldier.z = holdZ;
    }
  }

  test('puts up the sector’s name and time, slows the world and holds the trickle', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const beach = M1_SECTORS[0];
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[0] = 'advancing';
    lineAtHold(game, beach.holdZ);
    step(game, idle, DT);

    expect(game.events.some(event => event.kind === 'sectorSecured' && event.sector === 'beach')).toBe(true);
    expect(game.slow).toEqual({ left: SECURE_TUNE.slowSec, scale: SECURE_TUNE.slowScale });
    expect(game.secureCalmT).toBeGreaterThan(0);
    const hud = hudModel(game);
    expect(hud.headline).toBe('m1.sector-secured-heading');
    expect(hud.headlineSector).toBe('beach');
    expect(hud.headlineSub).toBe('0:00');
    // the secured sector's band glows for flashSec
    expect(hud.gauge?.fills[0].flash).toBe(true);

    // the next sector is the front now; the trickle would come out of it, but the securing holds it
    game.sectors!.phase[1] = 'advancing';
    const spent = (): number => game.trickle!.spent.reduce((sum, count) => sum + count, 0);
    const before = spent();
    for (let frame = 0; frame < Math.round((SECURE_TUNE.calmSec - 0.1) / DT); frame++) step(game, idle, DT);
    expect(game.secureCalmT).toBeGreaterThan(0);
    expect(spent()).toBe(before);
  });

  test('a milestone’s payoff in the same frame keeps its slowdown and lull', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    const beach = M1_SECTORS[0];
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[0] = 'advancing';
    lineAtHold(game, beach.holdZ);
    // a charge about to blow opens line 1 in this frame, with the milestone's payoff
    game.charges.push({ blast: 'l1-b', left: 1e-6, total: 0.01 });
    step(game, idle, DT);

    expect(game.events.some(event => event.kind === 'payoff' && event.id === 'breach')).toBe(true);
    expect(game.events.some(event => event.kind === 'sectorSecured' && event.sector === 'beach')).toBe(true);
    expect(game.slow?.scale).toBe(PAYOFF_TUNE.slowScale);
    expect(game.secureCalmT).toBe(0);
    // the stronger heading is the payoff's; the securing does not add its small clock under it
    const hud = hudModel(game);
    expect(hud.headline).toBe('m1.breach');
    expect(hud.headlineSub).toBeNull();
  });

  test('a stronger slowdown still running is not replaced, and the next sector becomes the front', () => {
    seed(7);
    const game = newPlayGame(M1B_HAND);
    game.sectors!.phase.fill('stable');
    game.sectors!.phase[0] = 'advancing';
    lineAtHold(game, M1_SECTORS[0].holdZ);
    game.slow = { left: PAYOFF_TUNE.slowSec, scale: PAYOFF_TUNE.slowScale };
    step(game, idle, DT);

    expect(game.events.some(event => event.kind === 'sectorSecured')).toBe(true);
    expect(game.slow?.scale).toBe(PAYOFF_TUNE.slowScale);
    // the sector after the secured one is the front from that moment (as the trickle's frontSector reads it)
    expect(game.sectors!.frontAt[1]).toBe(game.sectors!.securedAt[0]);
  });
});
