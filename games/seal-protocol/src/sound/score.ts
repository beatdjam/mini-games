// The music. Searching has almost none: one low breath or one plucked note, far apart. A chase, the sealing and the
// way out are drums, low strings and a machine's pulse in the in-scale on D (D Eb G A Bb), stacked by how bad it is.
import type { Game } from '../logic/types.ts';
import type { Desk, SoundPart } from './part.ts';
import { flat } from './part.ts';
import type { SoundName } from './names.ts';

export type Mode = 'search' | 'chase' | 'seal' | 'after' | 'leave' | 'none';
const BPM: Record<'chase' | 'seal' | 'leave', number> = { chase: 138, seal: 104, leave: 152 };
const AHEAD = 0.16; // s: notes are handed to the clock this early
const STAY = 5; // s a chase's music goes on after the chase
export const AFTER_FOR = 9; // s of quiet music between the sealing and the way out
const SPARSE = [16, 32] as const; // s between two notes while searching
const NEAR = 9; // m: a roaming anomaly nearer than this is a chase

const semi = (n: number): number => 2 ** (n / 12);
// sixteenths in a bar: x the drum's skin, o softer, r the rim
const DRUMS: Record<'chase' | 'seal' | 'leave', readonly string[]> = {
  chase: ['x..o..x.o.x.r.r.', 'x..o..x.x..or.rr'],
  seal: ['x.......o.....r.', 'x.....o.x...r.rr'],
  leave: ['x.o.x.o.x.oox.r.', 'x.o.x.o.xxo.xrrr'],
};
const SHIME = ['..x...x...x..xx.', 'x.x...x.x.x.xxxx'];
const BASS = [0, 0, 1, -2]; // semitones above D, bar by bar: D D Eb C
const LUTE = [12, 0, 0, 13, 0, 0, 7, 0, 8, 0, 0, 7, 0, 0, 1, 0]; // semitones above D3 + 1; 0 is a rest

export function createScore(desk: Desk): SoundPart & { mode: () => Mode } {
  const { mix, rng } = desk;
  let mode: Mode = 'none';
  let beatAt = 0; // the clock's time of the next sixteenth
  let count = 0;
  let sparseT = 14;
  let stay = 0;
  let heat = 0; // 0..1: how many layers
  let sealedFor = -1; // s since the sealing; -1 before it

  const note = (name: SoundName, at: number, gain: number, semitones = 0, long?: number): void =>
    mix.play(name, { at, gain, rate: semi(semitones), long });

  const wanted = (g: Game, dt: number): Mode => {
    if (g.stage === 'out' || g.stage === 'dead') return 'none';
    if (g.stage === 'leave') return sealedFor >= 0 && sealedFor < AFTER_FOR ? 'after' : 'leave';
    const a = g.anomaly;
    if (g.altar && (a.state === 'bound' || g.p.doing === 'chant' || a.state === 'hunt' || a.state === 'reel'))
      return 'seal';
    const hunted = a.state === 'hunt' || a.state === 'strike' || (a.state === 'roam' && flat(a, g.p) < NEAR);
    stay = hunted ? STAY : stay - dt;
    if (stay > 0) return 'chase';
    return g.altar ? 'seal' : 'search';
  };
  const heatOf = (g: Game): number => {
    const a = g.anomaly;
    if (mode === 'leave') return 1;
    if (mode === 'chase') return Math.max(0.3, Math.min(1, 1.25 - flat(a, g.p) / 14)) * (stay < STAY ? 0.6 : 1);
    if (a.state === 'hidden' || a.state === 'gone') return 0.15;
    return Math.min(1, 0.3 + a.bind / 250 + (g.altar?.chant ?? 0) / 24);
  };

  const sixteenth = (m: 'chase' | 'seal' | 'leave', chanting: boolean, at: number, long: number): void => {
    const s = count % 16;
    const bar = Math.floor(count / 16);
    // under the words of the rite the drums hold their breath
    const drums = chanting ? 0.55 : 1;
    const hit = DRUMS[m][bar % 2][s];
    if (hit === 'x') note('taiko', at, drums);
    else if (hit === 'o' && heat > 0.25) note('taiko', at, 0.5 * drums, 2);
    else if (hit === 'r' && heat > 0.4) note('rim', at, 0.8 * drums);
    if (heat > 0.6 && !chanting && SHIME[bar % 2][s] === 'x') note('shime', at, s % 4 === 2 ? 0.8 : 0.5);
    if (heat > 0.75 && s === 0 && bar % 2 === 0) note('kane', at, 0.8);
    const root = BASS[bar % 4];
    if (s % 8 === 0 && !(m === 'seal' && s === 8))
      note('bow', at, 0.7 + 0.3 * heat, root, long * (m === 'seal' ? 15 : 7));
    if (heat > 0.35 && s % 2 === 0 && !chanting) note('pulse', at, 0.5 + 0.5 * heat, root + (s === 14 ? 12 : 0));
    const lute = LUTE[s];
    if (heat > 0.5 && !chanting && lute && bar % 4 > 1) note('biwa', at, 0.8, lute - 1);
  };
  // the quiet after the sealing: the reeds, and a koto that finds its way down to D
  const after = (): void => {
    const t = mix.now() + 1.6;
    note('reeds', t, 0.9);
    note('reeds', t + 3.6, 0.6, -5);
    [
      [0.4, 12],
      [1.2, 9],
      [2, 7],
      [3.2, 4],
      [4, 7],
      [4.8, 2],
      [5.8, 0],
    ].forEach(([at, n]) => note('koto', t + at, 0.8, n));
    note('flute', t + 3.4, 0.6, 7);
  };
  // the page of results: handed over whole, since the game may stop calling `update` there
  const home = (): void => {
    const t = mix.now() + 1.1;
    note('reeds', t, 0.9);
    note('reeds', t + 4.4, 0.8, -2);
    note('reeds', t + 8.6, 0.9);
    [
      [0, 0],
      [0.5, 7],
      [1, 9],
      [1.5, 12],
      [2.5, 14],
      [3, 12],
      [3.5, 9],
      [4.4, 7],
      [4.9, 9],
      [5.4, 14],
      [6.4, 12],
      [6.9, 9],
      [7.4, 7],
      [8.6, 12],
      [8.75, 7],
      [8.9, 0],
    ].forEach(([at, n]) => note('koto', t + at, 0.9, n));
    [
      [0, 0],
      [4.4, -2],
      [8.6, 0],
    ].forEach(([at, n]) => note('bow', t + at, 0.35, n));
    note('flute', t + 2.4, 0.8, 14);
    note('flute', t + 6.2, 0.7, 12);
  };
  const lost = (): void => {
    const t = mix.now() + 1.5;
    note('dark', t, 1);
    [
      [0.3, 7],
      [1.5, 1],
      [2.9, 0],
    ].forEach(([at, n]) => note('koto', t + at, 0.8, n - 12));
    note('flute', t + 4, 0.7, 1);
    note('dark', t + 4.4, 0.8, -2);
  };

  return {
    mode: () => mode,
    update: (g, dt) => {
      if (sealedFor >= 0) sealedFor += dt;
      const next = wanted(g, dt);
      const now = mix.now();
      if (next !== mode) {
        mode = next;
        beatAt = now + 0.06;
        count = 0;
        if (mode === 'after') after();
      }
      if (mode === 'none' || mode === 'after') return;
      if (mode === 'search') {
        sparseT -= dt;
        if (sparseT > 0) return;
        sparseT = rng.rand(SPARSE[0], SPARSE[1]) * (1 - g.taint / 250);
        if (rng.next() < 0.5) note('dark', now, 0.7, rng.pick([0, -2, 1]));
        else note('koto', now, 0.5, rng.pick([0, 1, 7, 8, -5]) - 12);
        return;
      }
      heat += (heatOf(g) - heat) * Math.min(1, dt * 1.5);
      const long = 15 / BPM[mode];
      // after a stall the beat starts again from now instead of catching up in a burst
      if (beatAt < now - 0.1) beatAt = now + 0.02;
      while (beatAt < now + AHEAD) {
        sixteenth(mode, g.p.doing === 'chant', beatAt, long);
        beatAt += long;
        count++;
      }
    },
    on: e => {
      if (e.type === 'anomaly' && e.what === 'sealed') sealedFor = 0;
      else if (e.type === 'stage' && e.stage === 'out') home();
      else if (e.type === 'stage' && e.stage === 'dead') lost();
    },
    reset: () => {
      mode = 'none';
      sparseT = 14;
      stay = 0;
      heat = 0;
      sealedFor = -1;
    },
  };
}
