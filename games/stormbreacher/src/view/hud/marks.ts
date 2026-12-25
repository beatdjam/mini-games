// Marks on places of the field: the goal, the other choice, the enemy the squad aims at, and the men left outside.
import { el, t } from '@engine/core/index.ts';
import { HOME } from '../../data/field.ts';
import { RETURN } from '../../data/tune.ts';
import { angDiff, clamp } from '../../logic/math.ts';
import type { Game, Man, Objective, Wounded } from '../../logic/types.ts';
import type { Ctx } from '../ctx.ts';
import { pin, project, setClass, setStyle, setText, show } from './text.ts';

const LOCK_POP = 0.18; // the frame closes in on a new target for this long (s)
const OUTSIDE = 4;

// how high above the ground the goal's mark floats
function goalHeight(g: Game, o: Objective): number {
  if (o.key === 'walker' || o.key === 'walkerAim' || o.key === 'walkerBack') return 13;
  if (g.mission === 'church') return 3;
  if (g.mission === 'drill') return o.key === 'drillThrow' ? 3.4 : 6;
  if (o.key === 'tank') return 5;
  if (o.key === 'cannon' || o.key === 'cannonAim' || o.key === 'cannonBack') return o.y ?? 8;
  if (g.march) return 6;
  if (o.key === 'gate' || o.key === 'gateAim' || o.key === 'gateBack') return 11;
  return g.zone === 0 ? 3.4 : 6.4;
}
function goalWords(o: Objective, ready: boolean): string {
  if (o.fuse !== undefined) return t('mark.fuse', { n: Math.round(o.fuse * 100) });
  if (!ready) return '';
  return o.key === 'tank' ? t('mark.pierces') : t('mark.breaks');
}
function drawGoal(c: Ctx, on: boolean): void {
  const { g } = c;
  const o = g.objective;
  const mark = el('#mark');
  const other = el('#mark2');
  const camera = c.stage.camera;
  if (!on || !o) {
    show(mark, false);
    show(other, false);
    return;
  }
  const at = project(camera, o.x, goalHeight(g, o), o.z);
  const ready = !!o.need && o.need < 100 && g.mech.press >= o.need;
  show(mark, at.ahead);
  pin(mark, at);
  setClass(mark, ready ? 'ok' : '');
  setText(el('#mark span'), goalWords(o, ready));
  if (!o.alt) {
    show(other, false);
    return;
  }
  const ram = o.alt.key === 'ramReady' || o.alt.key === 'ramWait';
  const place = project(camera, o.alt.x, ram ? 4.6 : 7.6, o.alt.z);
  setStyle(other, 'opacity', place.ahead ? (ram ? 1 : 0.75) : 0);
  pin(other, place, { x: 4, top: 9, bottom: 70 });
  setClass(other, ram ? 'ram' : '');
  setText(el('#mark2 span'), t(`mark.${o.alt.key}`));
}

function lockWords(g: Game, ready: number): string {
  if (g.mech.guard > 0.5 && g.mech.took > RETURN.least) return t('lock.ready');
  return ready ? t('lock.fire', { n: ready }) : t('lock.none');
}
function drawLock(c: Ctx, on: boolean, screenHeight: number): void {
  const { g } = c;
  const frame = el('#tgt');
  const mark = g.mark;
  const full = g.mech.guard > 0.5 && g.mech.took > RETURN.least;
  // (in the drill the squad does not shoot, so the frame says only what the shield will do)
  if (!on || !mark || mark.e.hp <= 0 || (g.mission === 'drill' && !(full && g.lesson.n === 2))) {
    show(frame, false);
    return;
  }
  const { e } = mark;
  const camera = c.stage.camera;
  const y = e.y + e.h * 0.5 + e.lift;
  const at = project(camera, e.x, y, e.z);
  const eye = camera.position;
  const far = Math.hypot(e.x - eye.x, y - eye.y, e.z - eye.z);
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const closing = 1 + 0.5 * Math.max(0, 1 - (g.t - mark.at) / LOCK_POP);
  const most = Math.max(230, screenHeight * 0.32);
  const size = clamp(((e.h + 0.9) / far / half) * screenHeight * 0.5, 30, most) * closing;
  show(frame, at.ahead);
  setStyle(frame, 'left', `${at.x.toFixed(2)}%`);
  setStyle(frame, 'top', `${at.y.toFixed(2)}%`);
  setStyle(frame, 'width', `${size.toFixed(1)}px`);
  setStyle(frame, 'height', `${size.toFixed(1)}px`);
  const state = full ? 'wait' : mark.ready ? 'fire' : 'none';
  setClass(frame, state);
  setStyle(el('#tgt u i'), 'width', `${Math.max(0, (e.hp / e.maxHp) * 100).toFixed(1)}%`);
  setText(el('#tgt span'), lockWords(g, mark.ready));
}

interface OutsideMark {
  root: HTMLElement;
  name: HTMLElement;
  note: HTMLElement;
}
function rescueWords(w: Wounded, by: Man | undefined, hit: boolean): string {
  if (hit) return t('left.hit');
  if (!by) return t('left.behind');
  if (!by.hooked) return t('left.go', { name: t(`name.${by.name}`) });
  return t('left.drag', { n: Math.max(0, Math.round(Math.hypot(w.x - HOME.x, w.z - (HOME.z - 3.2)))) });
}
function drawOutside(c: Ctx, on: boolean, marks: OutsideMark[]): void {
  const { g } = c;
  const outside = g.wounded.filter(w => w.outside && !w.dead);
  const used: { x: number; y: number }[] = [];
  marks.forEach(({ root, name, note }, i) => {
    const w = outside[i];
    if (!on || !w) {
      show(root, false);
      return;
    }
    const by = g.men.find(m => m.id === w.by && !m.dead);
    const hit = w.fear > 0.4 || (!!by && by.fear > 0.4);
    const at = project(c.stage.camera, w.x, w.y + 2.1, w.z);
    if (!at.ahead) Object.assign(at, { x: at.x > 50 ? 3 : 97, y: 60 });
    const edge = !at.ahead || at.x < 5 || at.x > 95;
    const x = clamp(at.x, 5, 95);
    let y = clamp(at.y, 14, 74);
    // steps up or down until it stands clear of the others
    for (let k = 0; k < OUTSIDE; k++) {
      const near = used.find(o => Math.abs(o.x - x) < 11 && Math.abs(o.y - y) < 8);
      if (!near) break;
      y = near.y + (near.y > 60 ? -8.2 : 8.2);
    }
    used.push({ x, y });
    setStyle(root, 'opacity', g.night.part === 2 ? 1 : 0.6);
    pin(root, { x, y, ahead: true }, { x: 0, top: 0, bottom: 100 });
    const state = by ? (by.hooked ? 'drag' : 'go') : '';
    setClass(root, `left ${state}${hit ? ' hit' : ''}${edge ? ' edge' : ''}`);
    setText(name, t(`name.${w.name}`));
    setText(note, rescueWords(w, by, hit));
  });
}

export interface Marks {
  draw: (c: Ctx, on: boolean, dt: number) => void;
  warnSide: (at: { x: number; z: number }) => void; // enemies come from there
}
export function createMarks(): Marks {
  const outside = Array.from({ length: OUTSIDE }, (): OutsideMark => {
    const root = document.createElement('div');
    const name = document.createElement('span');
    const note = document.createElement('em');
    root.className = 'left';
    root.append(document.createElement('b'), name, note);
    el('#hud').append(root);
    return { root, name, note };
  });
  // (asked for once: with styles just changed, asking makes the browser lay the page out on the spot)
  let screenHeight = innerHeight;
  addEventListener('resize', () => (screenHeight = innerHeight));
  let warnLeft = 0;
  let warnAt = { x: 0, z: 0 };
  return {
    warnSide(at) {
      warnLeft = 2.6;
      warnAt = at;
    },
    draw(c, on, dt) {
      drawGoal(c, on);
      drawLock(c, on, screenHeight);
      drawOutside(c, on, outside);
      warnLeft -= dt;
      const side = el('#side');
      setStyle(side, 'opacity', on ? Math.max(0, Math.min(1, warnLeft)).toFixed(2) : 0);
      if (!on || warnLeft <= 0) return;
      const m = c.g.mech;
      const a = angDiff(c.yaw, Math.atan2(-(warnAt.x - m.x), -(warnAt.z - m.z)));
      setClass(side, Math.abs(a) < 0.5 ? 'c' : a > 0 ? 'l' : 'r');
    },
  };
}
