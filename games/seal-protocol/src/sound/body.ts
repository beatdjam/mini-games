// The player's own sounds: the rifle, the reload, the steps, wounds and the heart.
import type { AmmoId } from '../data/ids.ts';
import type { Doing, Game, GameEvent } from '../logic/types.ts';
import type { Desk, SoundPart } from './part.ts';
import { flat } from './part.ts';
import type { SoundName } from './names.ts';
import { openOf } from './soon.ts';
import { floorOf, roomAt } from './space.ts';
import type { Floor } from './space.ts';

const SHOT: Record<AmmoId, SoundName> = { ball: 'shotBall', salt: 'shotSalt', iron: 'shotIron', paper: 'shotPaper' };
const STEP: Record<Floor, SoundName> = { board: 'stepBoard', resin: 'stepResin', gym: 'stepGym', soil: 'stepSoil' };
const SHELL: Record<Floor, SoundName> = {
  board: 'shellBoard',
  resin: 'shellResin',
  gym: 'shellGym',
  soil: 'shellSoil',
};
type ShotHit = Extract<GameEvent, { type: 'shot' }>['hit'];
const HIT: Record<ShotHit, SoundName | null> = {
  none: null,
  wall: 'hitWall',
  foe: 'hitFoe',
  head: 'hitHead',
  shroud: 'hitShroud',
  anomaly: 'hitTurned', // 'hitCore' while it is open
  pool: 'hitPool',
};
// when each part of the reload is heard, as a share of the whole
const RELOAD: readonly (readonly [at: number, name: SoundName])[] = [
  [0.1, 'magOut'],
  [0.52, 'magIn'],
  [0.8, 'charge'],
];
const FAINT_HP = 40; // below this the heart is heard
const RUN = { gain: 1.45, rate: 1.05 };
const WALK = { gain: 0.85, rate: 1 };
const CROUCH = { gain: 0.3, rate: 0.9 };

export function createBody(desk: Desk): SoundPart {
  const { mix, rng } = desk;
  let reloaded = 0; // how many parts of the reload have been heard
  let doing: Doing = 'none';
  let rummageT = 0;
  let heartT = 0;
  let steps = 0;

  const step = (g: Game, e: Extract<GameEvent, { type: 'step' }>): void => {
    const name = STEP[floorOf(roomAt(g.school, e.at))];
    const gait = g.p.crouch > 0.5 ? CROUCH : g.p.sprinting ? RUN : WALK;
    steps++;
    mix.play(name, {
      gain: gait.gain * rng.rand(0.85, 1.1),
      rate: gait.rate * rng.rand(0.95, 1.05),
      pan: steps % 2 ? -0.12 : 0.12,
      heard: flat(e.at, g.p) > 2 ? desk.hear(g, e.at, name) : undefined,
    });
    if (g.p.sprinting && steps % 2) mix.play('gear', { gain: rng.rand(0.7, 1.1), when: 0.03 });
  };
  const shot = (g: Game, e: Extract<GameEvent, { type: 'shot' }>): void => {
    mix.play(SHOT[e.ammo], { rate: rng.rand(0.98, 1.02), gain: rng.rand(0.95, 1) });
    mix.playApart(0.1, SHELL[floorOf(roomAt(g.school, g.p))], {
      when: rng.rand(0.38, 0.5),
      pan: rng.rand(0.25, 0.6),
      rate: rng.rand(0.93, 1.08),
    });
    const a = g.anomaly;
    // bound, it is held open: a round that tops up the binding goes in too
    const core = e.hit === 'anomaly' && (openOf(a) > 0 || a.state === 'bound');
    const hit = core ? 'hitCore' : HIT[e.hit];
    if (!hit) return;
    // the binding is heard filling: the ring climbs an octave
    const rate = e.hit === 'anomaly' ? 2 ** (Math.min(100, a.bind) / 100) : rng.rand(0.95, 1.05);
    desk.at(g, e.to, hit, { rate, when: 0.012 });
  };

  return {
    update: (g, dt) => {
      const { p } = g;
      if (p.doing !== doing) {
        if (p.doing === 'heal') mix.play('bandage');
        rummageT = 0;
        doing = p.doing;
      }
      if (doing === 'reload' && p.doFor > 0) {
        while (reloaded < RELOAD.length && p.doT / p.doFor >= RELOAD[reloaded][0]) mix.play(RELOAD[reloaded++][1]);
      }
      if (doing === 'use') {
        rummageT -= dt;
        if (rummageT <= 0) {
          mix.play('rummage', { rate: rng.rand(0.9, 1.1), pan: rng.rand(-0.3, 0.3) });
          rummageT = rng.rand(0.28, 0.48);
        }
      }
      const faint = p.hp > 0 && g.stage !== 'out' ? Math.max(0, 1 - p.hp / FAINT_HP) : 0;
      if (faint > 0) {
        heartT -= dt;
        if (heartT <= 0) {
          mix.play('heart', { gain: 0.45 + 0.55 * faint });
          heartT = 1.05 - 0.5 * faint;
        }
      } else heartT = 0;
    },
    on: (e, g) => {
      if (e.type === 'shot') shot(g, e);
      else if (e.type === 'dry') mix.playApart(0.12, 'dry');
      else if (e.type === 'reload' && e.phase === 'start') reloaded = 0;
      else if (e.type === 'step') step(g, e);
      else if (e.type === 'torch') mix.play(e.on ? 'torchOn' : 'torchOff');
      else if (e.type === 'healed') mix.play('healed');
      else if (e.type === 'hurt') {
        // the blow comes from its side, but close: it is on the player's own body
        const h = desk.hear(g, e.from, 'hurt');
        const side = Math.max(-0.7, Math.min(0.7, h.x));
        const big = e.by === 'anomaly';
        mix.play(big ? 'hurtBig' : 'hurt', { pan: side });
        mix.dull(big ? 480 : 1100, big ? 2.4 : 1);
      }
    },
    reset: () => {
      reloaded = RELOAD.length;
      doing = 'none';
      heartT = 0;
    },
  };
}
