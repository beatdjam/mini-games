// The remnants. Each is heard walking, so that its place is known in the dark; the wind-up is the sign to step aside.
import type { FoeKind } from '../data/ids.ts';
import type { FoeState, GameEvent } from '../logic/types.ts';
import type { Desk, SoundPart } from './part.ts';
import type { SoundName } from './names.ts';

type FoeWhat = Extract<GameEvent, { type: 'foe' }>['what'];
const FOE: Record<FoeKind, Record<FoeWhat | 'move', SoundName>> = {
  shade: {
    rise: 'shadeRise',
    wind: 'shadeWind',
    strike: 'shadeStrike',
    reel: 'shadeReel',
    dead: 'shadeDead',
    move: 'shadeMove',
  },
  crawler: {
    rise: 'crawlerRise',
    wind: 'crawlerWind',
    strike: 'crawlerStrike',
    reel: 'crawlerReel',
    dead: 'crawlerDead',
    move: 'crawlerMove',
  },
  veil: {
    rise: 'veilRise',
    wind: 'veilWind',
    strike: 'veilStrike',
    reel: 'veilReel',
    dead: 'veilDead',
    move: 'veilMove',
  },
};
const STRIDE: Record<FoeKind, number> = { shade: 0.62, crawler: 0.42, veil: 1.05 }; // s between two steps
const FAR = 20; // m: past this nobody hears it walk

export function createFoes(desk: Desk): SoundPart {
  const { mix, rng } = desk;
  const nextStep = new Map<number, number>(); // by the foe's id: the time of its next step
  const kinds = new Map<number, FoeKind>(); // the kind, kept for an event that comes after the foe is gone
  const walking: FoeState = 'walk';
  return {
    update: g => {
      for (const f of g.foes) {
        kinds.set(f.id, f.kind);
        if (f.state !== walking) continue;
        const due = nextStep.get(f.id) ?? 0;
        if (g.t < due) continue;
        nextStep.set(f.id, g.t + STRIDE[f.kind] * rng.rand(0.9, 1.12));
        const name = FOE[f.kind].move;
        const h = desk.hear(g, f, name);
        if (h.far < FAR) mix.play(name, { heard: h, rate: rng.rand(0.92, 1.08) });
      }
    },
    on: (e, g) => {
      if (e.type !== 'foe') return;
      const kind = g.foes.find(f => f.id === e.id)?.kind ?? kinds.get(e.id) ?? 'shade';
      desk.at(g, e.at, FOE[kind][e.what], { rate: e.what === 'wind' ? 1 : rng.rand(0.94, 1.06) });
      if (e.what === 'dead') {
        kinds.delete(e.id);
        nextStep.delete(e.id);
      }
    },
    reset: () => {
      nextStep.clear();
      kinds.clear();
    },
  };
}
