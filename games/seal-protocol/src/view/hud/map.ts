// The floor plan in the notebook: drawn in pencil, room by room as they are walked through
import { t } from '@engine/core/index.ts';
import { PLACES } from '../../data/ids.ts';
import type { Level, School } from '../../data/school/types.ts';
import { roomOf } from '../../logic/space.ts';
import type { Game, Prop } from '../../logic/types.ts';
import { roomName } from './rooms.ts';
import { make } from './text.ts';

const NS = 'http://www.w3.org/2000/svg';
const MARKS = ['trace', 'paper', 'relic'];
const SIZE = 84; // percent of the page's width, so that both floors fit on it
const LETTER = 1.25; // m: the height of a letter on the plan
type Attrs = Record<string, string | number>;
function svg(tag: string, attrs: Attrs, text = ''): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  return e;
}
const NAMELESS = ['corridor', 'stairs', 'toilet'];

export interface MapView {
  visit: (g: Game) => void; // every frame
  draw: (g: Game) => HTMLElement;
  clear: () => void;
}
export function createMap(): MapView {
  const been = new Set<string>();
  function floor(g: Game, level: Level): HTMLElement {
    const { school, p } = g;
    // (the front yard is only the way in: left out, or it would make everything small)
    const inside = school.rooms.filter(r => r.id !== school.start.room);
    const rooms = inside.filter(r => r.level === level);
    // both floors on the same scale
    const box = bounds(rooms);
    const widest = Math.max(...([0, 1] as const).map(l => bounds(inside.filter(r => r.level === l)).w));
    const fig = make('figure');
    fig.append(make('figcaption', '', t(`book.floor${level}`)));
    const map = svg('svg', { viewBox: `${box.x} ${box.z} ${box.w} ${box.h}` });
    for (const r of rooms) {
      const seen = been.has(r.id);
      map.append(
        svg('rect', {
          x: r.x0,
          y: r.z0,
          width: r.x1 - r.x0,
          height: r.z1 - r.z0,
          class: `room ${r.kind}${seen ? ' seen' : ''}`,
        }),
      );
    }
    for (const d of school.doors) {
      if (d.level !== level) continue;
      const half = d.wide / 2;
      const [dx, dz] = d.along === 'x' ? [half, 0] : [0, half];
      map.append(svg('line', { x1: d.x - dx, y1: d.z - dz, x2: d.x + dx, y2: d.z + dz, class: 'door' }));
    }
    marks(g, level, map);
    for (const r of rooms) {
      if (NAMELESS.includes(r.kind)) continue;
      // (the name makes room for the ring of a place)
      const ringed = PLACES.some(id => school.places[id].room === r.id);
      const y = ringed ? r.z0 + LETTER * 1.4 : (r.z0 + r.z1) / 2 + LETTER / 3;
      const at = { x: (r.x0 + r.x1) / 2, y, class: been.has(r.id) ? 'seen' : '' };
      if (r.kind !== 'yard' || r.id === school.places.shrine.room) map.append(svg('text', at, roomName(r)));
    }
    if (level === (p.y > 1.8 ? 1 : 0))
      map.append(
        svg('path', {
          d: 'M0 -1.5L1 1.1L0 .5L-1 1.1Z',
          class: 'you',
          transform: `translate(${p.x} ${p.z}) rotate(${(-p.yaw * 180) / Math.PI})`,
        }),
      );
    map.style.width = `${(box.w / widest) * SIZE}%`;
    fig.append(map);
    return fig;
  }
  function marks(g: Game, level: Level, map: SVGElement): void {
    const { places, exits } = g.school;
    // the altar's place once it is known, and the ways out
    const [only] = g.left.place;
    const known = g.altar?.place ?? (g.left.place.length === 1 ? only : null);
    for (const id of PLACES) {
      const s = places[id];
      if (id === known && s.level === level) map.append(svg('circle', { cx: s.x, cy: s.z, r: 1.5, class: 'place' }));
    }
    for (const s of [exits.gate, exits.back])
      if (s.level === level) map.append(svg('path', { d: `M${s.x - 1.1} ${s.z - 1.1}h2.2v2.2h-2.2z`, class: 'exit' }));
    const onLevel = (q: Prop): boolean => (q.y > 1.8 ? 1 : 0) === level;
    for (const q of g.props)
      if (q.done && MARKS.includes(q.kind) && onLevel(q))
        map.append(svg('circle', { cx: q.x, cy: q.z, r: 0.6, class: `mark ${q.kind}` }));
  }
  return {
    visit(g) {
      const r = roomOf(g.school, g.p.x, g.p.z, g.p.y);
      if (r) been.add(r.id);
    },
    draw(g) {
      const page = make('div', 'plan');
      page.append(floor(g, 1), floor(g, 0));
      const key = make('p', 'legend');
      const legend = [
        ['you', 'book.you'],
        ['trace', 'book.markTrace'],
        ['paper', 'book.markPaper'],
        ['relic', 'book.markRelic'],
        ['place', 'book.markPlace'],
        ['exit', 'book.markExit'],
      ];
      for (const [name, label] of legend) key.append(make('span', name, t(label)));
      page.append(key);
      return page;
    },
    clear: () => been.clear(),
  };
}
function bounds(rooms: School['rooms']): { x: number; z: number; w: number; h: number } {
  const x = Math.min(...rooms.map(r => r.x0)) - 1;
  const z = Math.min(...rooms.map(r => r.z0)) - 1;
  return { x, z, w: Math.max(...rooms.map(r => r.x1)) + 1 - x, h: Math.max(...rooms.map(r => r.z1)) + 1 - z };
}
