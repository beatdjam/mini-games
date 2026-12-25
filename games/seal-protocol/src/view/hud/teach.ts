// The first dive teaches the hands one thing at a time, at the moment it is of use. A lesson that was done is never
// shown again, in this dive or a later one.
import { el, t } from '@engine/core/index.ts';
import type { Game, GameEvent } from '../../logic/types.ts';
import { setText } from './text.ts';

interface Lesson {
  id: string; // learn.<id>
  keys: string[]; // key.<…>
  when: (g: Game, seen: Seen) => boolean;
  done: (g: Game, seen: Seen) => boolean;
}
interface Seen {
  walked: number; // m
  ran: number;
  book: boolean;
  shroud: boolean; // a round was stopped by a veil's cloth
  events: Set<string>;
}
const foeNear = (g: Game): boolean =>
  g.foes.some(f => f.state !== 'dead' && f.state !== 'rise' && Math.hypot(f.x - g.p.x, f.z - g.p.z) < 14);
// the first one that fits is shown, so what cannot wait comes first
const LESSONS: Lesson[] = [
  { id: 'move', keys: ['move'], when: () => true, done: (_, s) => s.walked > 3 },
  {
    id: 'veil',
    keys: ['iron'],
    when: (g, s) => s.shroud && g.foes.some(f => f.kind === 'veil' && f.state !== 'dead' && f.shroud > 0.3),
    done: (g, s) => s.shroud && (g.p.ammo === 'iron' || g.p.nextAmmo === 'iron'),
  },
  { id: 'aim', keys: ['aim'], when: foeNear, done: g => g.p.aim > 0.8 },
  { id: 'fire', keys: ['fire'], when: g => foeNear(g) && g.p.aim > 0.4, done: (_, s) => s.events.has('shot') },
  {
    id: 'reload',
    keys: ['reload'],
    when: g => g.p.mag <= 8 && g.p.doing === 'none' && g.p.reserve[g.p.ammo] > 0,
    done: (_, s) => s.events.has('reload'),
  },
  {
    id: 'heal',
    keys: ['heal'],
    when: g => g.p.hp <= 55 && g.p.bandages > 0 && !foeNear(g),
    done: (_, s) => s.events.has('healed'),
  },
  {
    id: 'crouch',
    keys: ['crouch'],
    when: g => ['roam', 'hunt'].includes(g.anomaly.state) && g.anomaly.kind === 'yobigoe',
    done: g => g.p.crouch > 0.8,
  },
  {
    id: 'use',
    keys: ['useHold'],
    when: g => !!g.near && g.near.kind !== 'exit' && g.near.kind !== 'switch',
    done: (_, s) => s.events.has('found'),
  },
  { id: 'book', keys: ['book'], when: g => g.clues.length > 0, done: (_, s) => s.book },
  {
    id: 'ammo',
    keys: ['ammo'],
    when: g => g.props.some(q => q.kind === 'pool' && !q.done && Math.hypot(q.x - g.p.x, q.y - g.p.y, q.z - g.p.z) < 6),
    done: g => g.p.ammo !== 'ball' || g.p.nextAmmo !== 'ball',
  },
  { id: 'torch', keys: ['torch'], when: g => g.stage === 'search', done: (_, s) => s.events.has('torch') },
  { id: 'run', keys: ['run'], when: g => g.stage === 'search' && g.t > 25, done: (_, s) => s.ran > 3 },
  { id: 'bell', keys: ['bell'], when: g => g.stage === 'search' && g.t > 70, done: (_, s) => s.events.has('bell') },
];
const HOLD_SEC = 0.6; // a lesson that was done stays this long, ticked

export interface Teach {
  on: (e: GameEvent) => void;
  tick: (g: Game, book: boolean, dt: number) => void;
  reset: () => void;
}
export function createTeach(known: () => readonly string[], learned: (ids: string[]) => void): Teach {
  const box = el('#learn');
  const seen: Seen = { walked: 0, ran: 0, book: false, shroud: false, events: new Set() };
  let now: Lesson | null = null;
  let hold = 0;
  return {
    on(e) {
      seen.events.add(e.type);
      if (e.type === 'shot' && e.hit === 'shroud') seen.shroud = true;
    },
    tick(g, book, dt) {
      const speed = Math.hypot(g.p.vx, g.p.vz) * dt;
      seen.walked += speed;
      if (g.p.sprinting) seen.ran += speed;
      seen.book ||= book;
      if (hold > 0) {
        hold -= dt;
        if (hold > 0) return;
      }
      const have = known();
      // whatever was done by itself needs no lesson
      const fresh = LESSONS.filter(l => !have.includes(l.id) && l.done(g, seen)).map(l => l.id);
      if (fresh.length) learned([...have, ...fresh]);
      if (now && fresh.includes(now.id)) {
        box.className = 'on done';
        hold = HOLD_SEC;
        now = null;
        return;
      }
      const busy = book || g.stage === 'dead' || g.stage === 'out' || g.stage === 'seal';
      now = busy ? null : (LESSONS.find(l => !have.includes(l.id) && !fresh.includes(l.id) && l.when(g, seen)) ?? null);
      box.className = now ? 'on' : '';
      if (!now) return;
      setText(el('#learn kbd'), now.keys.map(k => t(`key.${k}`)).join(' '));
      setText(el('#learn span'), t(`learn.${now.id}`));
    },
    reset() {
      seen.walked = 0;
      seen.ran = 0;
      seen.book = false;
      seen.shroud = false;
      seen.events.clear();
      now = null;
      hold = 0;
      box.className = '';
    },
  };
}
