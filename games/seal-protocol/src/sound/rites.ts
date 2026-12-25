// The bell and what answers it, the altar, the chant, and the small sounds of finding things out.
import type { Game, GameEvent, PropKind } from '../logic/types.ts';
import type { Desk, SoundPart } from './part.ts';
import type { SoundName } from './names.ts';

const CHANT_WHOLE = 12; // s of chanting that seal it (spec/02-protocol.md)
const FOUND: Record<PropKind, SoundName | null> = {
  trace: 'foundTrace',
  pool: null, // the round that washed it away is heard
  paper: 'foundPaper',
  relic: 'foundRelic',
  supply: 'foundSupply',
  loot: 'foundLoot',
  switch: null, // the lamp is heard
  exit: null,
};
// the answer: each layer from this `answer` on, and full after another ANSWER_RISE
const ANSWER: readonly (readonly [from: number, name: SoundName])[] = [
  [0, 'answerLow'],
  [0.3, 'answerMid'],
  [0.6, 'answerHigh'],
];
const ANSWER_RISE = 0.4;
const ANSWER_FADE = 0.16; // s
const ANSWER_AFTER = 0.42; // s after the bell: the place takes a breath
const ANSWER_LONG = [0.5, 5.5] as const; // s it rings, for 0 and for 1
const BELL_GAP = [2.6, 1.05] as const; // s between the bowls over the chant, at its start and at its end
const BELL_NOTES = [1, 1.1225, 1.2599, 1.4983, 1.6818, 2]; // D E F# A B D

export function createRites(desk: Desk): SoundPart {
  const { mix } = desk;
  const voice = mix.loop('chant');
  const reeds = [mix.loop('sho1'), mix.loop('sho2'), mix.loop('sho3')];
  let chanting = false;
  let bowlT = 0;
  let bowls = 0;

  const answer = (k: number): void => {
    const long = ANSWER_LONG[0] + (ANSWER_LONG[1] - ANSWER_LONG[0]) * k;
    for (const [from, name] of ANSWER) {
      const gain = from === 0 ? 0.16 + 0.84 * k : Math.min(1, (k - from) / ANSWER_RISE);
      if (gain > 0) mix.play(name, { when: ANSWER_AFTER + from * 0.25, gain, long, letGo: ANSWER_FADE });
    }
  };
  const found = (e: Extract<GameEvent, { type: 'found' }>): void => {
    const name = FOUND[e.prop.kind];
    if (name) mix.play(name);
    if (e.clue?.ruledOut) mix.play('crossOff', { when: name ? 0.6 : 0.35 });
  };
  const progress = (g: Game): number => Math.min(1, (g.altar?.chant ?? 0) / CHANT_WHOLE);

  return {
    update: (g, dt) => {
      const done = progress(g);
      const on = chanting && g.p.doing === 'chant';
      voice.set(on ? 0.8 + 0.2 * done : 0, { tau: on ? 0.12 : 0.03 });
      reeds.forEach((r, i) => {
        // one after the other, the first from the start
        const level = Math.max(0, Math.min(1, done * 3 - i + 0.35));
        r.set(on ? level : 0, { tau: on ? 0.5 : 0.05 });
      });
      if (!on) return;
      bowlT -= dt;
      if (bowlT > 0) return;
      bowlT = BELL_GAP[0] + (BELL_GAP[1] - BELL_GAP[0]) * done;
      const top = Math.min(BELL_NOTES.length - 1, Math.floor(done * BELL_NOTES.length));
      mix.play('chantBell', { rate: BELL_NOTES[bowls++ % 2 ? Math.max(0, top - 2) : top], gain: 0.6 + 0.4 * done });
    },
    on: (e, g) => {
      if (e.type === 'bell') {
        mix.play('bell');
        answer(Math.max(0, Math.min(1, e.answer)));
      } else if (e.type === 'candles') desk.at(g, g.altar ?? g.p, e.on ? 'candleLit' : 'candleOut');
      else if (e.type === 'altar') mix.play('altar');
      else if (e.type === 'chant') {
        chanting = e.on;
        bowlT = 0.4;
        // whole: the seal itself is heard instead
        if (!e.on && progress(g) < 0.995 && g.anomaly.state !== 'sealed')
          mix.play('chantBreak', { gain: 0.5 + 0.5 * progress(g) });
      } else if (e.type === 'found') found(e);
      else if (e.type === 'solved') mix.play('solved', { when: 0.95 });
      else if (e.type === 'wrong') mix.play('wrong');
      else if (e.type === 'lamp') {
        const near = g.near?.kind === 'switch' ? g.near : g.p;
        desk.at(g, near, e.on ? 'lampOn' : 'lampOff');
      }
    },
    reset: () => {
      chanting = false;
      bowls = 0;
    },
  };
}
