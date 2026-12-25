// The building at night: beds that follow the room, and things that happen now and then. As the taint rises they come
// closer together, lower, and some of them should not be there at all. Now and then everything stops.
import type { Game, Vec } from '../logic/types.ts';
import type { Desk, SoundPart } from './part.ts';
import { flat } from './part.ts';
import type { SoundName } from './names.ts';
import { echoLevel, echoOf, levelOf, roomAt } from './space.ts';
import type { Room } from '../data/school/types.ts';

interface Happening {
  name: SoundName;
  weight: readonly [number, number, number]; // by the taint's level
  far?: true; // beyond the walls: no place of its own
  wet?: true; // only with water near
  above?: true;
}
const HAPPENINGS: readonly Happening[] = [
  { name: 'beam', weight: [4, 4, 3] },
  { name: 'rattle', weight: [2, 2, 2] },
  { name: 'drip', weight: [5, 4, 3], wet: true },
  { name: 'dog', weight: [1.4, 0.7, 0], far: true },
  { name: 'crossing', weight: [1, 0.8, 0.7], far: true },
  { name: 'overhead', weight: [0, 1.6, 2.5], above: true },
  { name: 'gasp', weight: [0, 0.8, 2.4] },
  { name: 'chime', weight: [0, 0.25, 0.9], far: true },
];
const GAPS = [
  [7, 15],
  [5, 11],
  [3, 7.5],
] as const; // s between two of them, by the taint's level
const HUSH_EVERY = [45, 80] as const; // s
const HUSH_FOR = [6, 10] as const;
const DREAD_FROM = 14; // m: the building goes quiet as an anomaly comes nearer than this
const DEBRIS_GAP = [0.9, 2.6] as const;

export const taintLevel = (taint: number): 0 | 1 | 2 => (taint >= 65 ? 2 : taint >= 30 ? 1 : 0);

export function createAmbience(desk: Desk): SoundPart {
  const { mix, rng } = desk;
  const wind = mix.loop('wind');
  const still = mix.loop('still');
  const lamp = mix.loop('lampHum');
  const quake = mix.loop('quake');
  let nextT = 5;
  let hushIn = 50;
  let hushFor = 0;
  let debrisT = 1;
  let level = 0;

  const about = (g: Game, from: number, to: number, up = 0): Vec => {
    const turn = rng.rand(0, Math.PI * 2);
    const far = rng.rand(from, to);
    return { x: g.p.x + Math.cos(turn) * far, y: g.p.y + up, z: g.p.z + Math.sin(turn) * far };
  };
  const happen = (g: Game, room: Room | null, taint: 0 | 1 | 2): void => {
    const water = room?.kind === 'toilet' || room?.kind === 'science' || room?.kind === 'infirmary';
    const above = levelOf(g.p.y) === 0 && !!room && room.kind !== 'yard' && room.kind !== 'gym';
    const open = HAPPENINGS.filter(h => h.weight[taint] > 0 && (!h.wet || water) && (!h.above || above));
    let left = rng.next() * open.reduce((sum, h) => sum + h.weight[taint], 0);
    const chosen = open.find(h => (left -= h.weight[taint]) <= 0) ?? open[0];
    // the building sinks in pitch as it goes wrong
    const rate = rng.rand(0.94, 1.06) * [1, 0.93, 0.8][taint];
    if (chosen.far) mix.play(chosen.name, { rate, pan: rng.rand(-0.8, 0.8) });
    else {
      // walls are left out: these are the walls
      const at = chosen.above ? about(g, 0.5, 3, 2.6) : about(g, 3, 9);
      const h = desk.hear({ ...g, school: { ...g.school, walls: [] } }, at, chosen.name);
      mix.play(chosen.name, { rate, heard: h });
    }
  };

  return {
    update: (g, dt) => {
      const room = roomAt(g.school, g.p);
      const taint = taintLevel(g.taint);
      const outside = !room || room.kind === 'yard';
      mix.echo(echoOf(room), echoLevel(room));
      const a = g.anomaly;
      const close = a.state === 'roam' || a.state === 'hunt' || a.state === 'strike' ? flat(a, g.p) : Infinity;
      const dread = Math.max(0, Math.min(1, 1 - (close - 4) / (DREAD_FROM - 4)));

      hushIn -= dt;
      if (hushIn <= 0) {
        hushFor = rng.rand(HUSH_FOR[0], HUSH_FOR[1]);
        hushIn = hushFor + rng.rand(HUSH_EVERY[0], HUSH_EVERY[1]);
      }
      hushFor -= dt;
      const falling = g.stage === 'leave';
      const calm = (hushFor > 0 ? 0.12 : 1) * (1 - 0.85 * dread);
      wind.set((outside ? 1 : room.kind === 'gym' ? 0.4 : 0.28) * calm, { rate: [1, 0.92, 0.78][taint], tau: 1 });
      still.set((outside ? 0.3 : 1) * calm, { rate: [1, 0.94, 0.84][taint], tau: 0.8 });
      const lit = !!room && !!g.lit[room.id];
      lamp.set(lit ? 1 : 0, { rate: 1 - 0.06 * taint, tau: 0.06 });
      quake.set(falling ? 1 : 0, { tau: 1.5 });

      if (falling) {
        debrisT -= dt;
        if (debrisT <= 0) {
          debrisT = rng.rand(DEBRIS_GAP[0], DEBRIS_GAP[1]);
          desk.at(g, about(g, 4, 12), 'debris', { rate: rng.rand(0.8, 1.1), gain: rng.rand(0.5, 1) });
        }
        return;
      }
      if (hushFor > 0 || dread > 0.5) return;
      nextT -= dt;
      if (nextT > 0) return;
      nextT = rng.rand(GAPS[taint][0], GAPS[taint][1]);
      happen(g, room, taint);
    },
    on: e => {
      if (e.type === 'taint') {
        if (e.level > level) mix.play('groan', { gain: 0.6 + 0.2 * e.level });
        else if (e.level < level) mix.play('relief');
        level = e.level;
      } else if (e.type === 'stage' && (e.stage === 'enter' || e.stage === 'out')) mix.play('gate');
    },
    reset: () => {
      nextT = 5;
      hushIn = 50;
      hushFor = 0;
      debrisT = 1;
      level = 0;
    },
  };
}
