// The floor plan in the notebook: drawn in pencil, room by room as they are walked through
import { t } from '@engine/core/index.ts';
import { PLACES } from '../../data/ids.ts';
import type { Level, School } from '../../data/school/types.ts';
import { leads } from '../../logic/dive.ts';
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
  // `aim`: the room to go to now; `only`: leave the other rooms with clues unmarked
  draw: (g: Game, aim: string | null, only: boolean) => HTMLElement;
  clear: () => void;
}
export function createMap(): MapView {
  const been = new Set<string>();
  function floor(g: Game, level: Level, aim: string | null, only: boolean): HTMLElement {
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
    const hot = new Set(only ? [] : leads(g).map(l => l.room));
    for (const r of rooms) {
      const seen = been.has(r.id);
      map.append(
        svg('rect', {
          x: r.x0,
          y: r.z0,
          width: r.x1 - r.x0,
          height: r.z1 - r.z0,
          class: `room ${r.kind}${seen ? ' seen' : ''}${hot.has(r.id) ? ' lead' : ''}${r.id === aim ? ' aim' : ''}`,
        }),
      );
    }
    for (const d of school.doors) {
      if (d.level !== level) continue;
      const half = d.wide / 2;
      const [dx, dz] = d.along === 'x' ? [half, 0] : [0, half];
      map.append(svg('line', { x1: d.x - dx, y1: d.z - dz, x2: d.x + dx, y2: d.z + dz, class: 'door' }));
    }
    marks(g, level, map, only);
    for (const r of rooms) {
      if (NAMELESS.includes(r.kind)) continue;
      // (the name makes room for the ring of a place)
      const ringed = PLACES.some(id => school.places[id].room === r.id && g.left.place.includes(id));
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
  function marks(g: Game, level: Level, map: SVGElement, only: boolean): void {
    const { places } = g.school;
    for (const id of only ? [] : PLACES) {
      const s = places[id];
      if (s.level !== level) continue;
      const left = g.left.place.includes(id);
      const chosen = g.chosen.place === id;
      map.append(
        svg('circle', { cx: s.x, cy: s.z, r: 1.5, class: `place${left ? '' : ' out'}${chosen ? ' on' : ''}` }),
      );
    }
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
    draw(g, aim, only) {
      const page = make('div', 'plan');
      page.append(floor(g, 1, aim, only), floor(g, 0, aim, only));
      const key = make('p', 'legend');
      const legend = [
        ['you', 'book.you'],
        ['aim', 'book.markAim'],
        ['lead', 'book.markLead'],
        ['trace', 'book.markTrace'],
        ['paper', 'book.markPaper'],
        ['relic', 'book.markRelic'],
        ['place', 'book.markPlace'],
      ];
      for (const [name, label] of legend.slice(0, only ? 2 : legend.length)) key.append(make('span', name, t(label)));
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
