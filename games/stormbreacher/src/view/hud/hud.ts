// The HUD: what to do, how the squad stands, and the ring of pressure around the crosshair.
import { el, t } from '@engine/core/index.ts';
import { PRESSURE, SALVO, SQUAD, WALKER } from '../../data/tune.ts';
import { alive } from '../../logic/combat.ts';
import type { Game, Objective } from '../../logic/types.ts';
import { angDiff } from '../../logic/math.ts';
import type { Ctx } from '../ctx.ts';
import { createMarks, type Marks } from './marks.ts';
import { createMessages, type Messages } from './messages.ts';
import { promptFor } from './prompt.ts';
import { setClass, setStyle, setText, show } from './text.ts';

const RING = 2 * Math.PI * 44; // the length of the ring (its r is in index.html)
const PANELS = ['#obj', '#men', '#cross', '#bot', '#prompt'];
const ARC_MS = 750;

export interface Hud {
  messages: Messages;
  marks: Marks;
  hurtFrom: (yaw: number, look: number) => void; // a red arc on the side the hit came from
  countReturn: () => void;
  draw: (c: Ctx, dt: number) => void;
  reset: () => void;
}

function goalNote(g: Game, o: Objective): string {
  if (o.hits !== undefined) return t('goal.hits', { n: o.hits, of: o.hitsOf ?? WALKER.hits });
  if (o.home) return t('goal.outside', { n: o.home.left });
  if (o.targets !== undefined)
    return o.key === 'snipers' ? t('goal.snipersLeft', { n: o.targets }) : t('goal.targets', { n: o.targets });
  if (o.key === 'drillWait') return '';
  if (o.dawn !== undefined) return '';
  if (o.fuse !== undefined) {
    const cx = g.sappers?.part.cx ?? 0;
    const z = g.sappers?.wall.z ?? 0;
    const men = g.men.filter(m => !m.dead && m.task === 'plant' && m.z < z + 3.4 && Math.abs(m.x - cx) < 5).length;
    return t('goal.fuse', { n: Math.round(o.fuse * 100), men });
  }
  const n = Math.max(0, Math.round(Math.hypot(o.x - g.mech.x, o.z - g.mech.z)));
  return o.need && o.need < 100 ? t('goal.metresNeed', { n, need: o.need }) : t('goal.metres', { n });
}
function drawGoal(g: Game, on: boolean): void {
  const o = g.objective;
  if (o) {
    setText(el('#obj b'), t(`goal.${o.key}`));
    setText(el('#obj span'), goalNote(g, o));
  }
  // the bar at the top: the charges, the night, or how many are back
  let bar: [words: string, part: number] | null = null;
  if (o?.fuse !== undefined) bar = [t('bar.fuse'), o.fuse];
  else if (o?.dawn !== undefined) bar = [o.key === 'holdOut' ? t('bar.holdOut') : t('bar.dawn'), o.dawn];
  else if (o?.home) bar = [t('bar.home', { ...o.home }), o.home.done / Math.max(1, o.home.all)];
  show(el('#sap'), on && !!bar);
  if (!bar) return;
  setText(el('#sap span'), bar[0]);
  setStyle(el('#sap i'), 'width', `${(bar[1] * 100).toFixed(1)}%`);
}
function drawSquad(g: Game): void {
  const live = alive(g);
  setText(el('#men i'), t('men.title'));
  setText(el('#men > span'), t('men.count', { n: live.length }));
  [...el('#men .dots').children].forEach((dot, i) => {
    const m = live[i];
    setClass(dot, !m ? 'x' : m.hp < SQUAD.hp * 0.55 ? 'h' : '');
  });
  const lying = g.wounded.filter(w => !w.dead);
  const out = lying.filter(w => w.outside).length;
  const words = out ? t('men.woundedOut', { n: lying.length, out }) : t('men.wounded', { n: lying.length });
  const trucks = g.march?.trucks ?? [];
  const driving = trucks.filter(o => !o.dead);
  const armour = Math.round((100 * driving.reduce((a, o) => a + o.hp / o.maxHp, 0)) / Math.max(1, driving.length));
  const convoy = trucks.length ? t('men.trucks', { n: driving.length, of: trucks.length, armour }) : '';
  setText(el('#wnd'), g.mission === 'church' ? words : convoy);
}
function pressureWords(g: Game, need: number): string {
  const m = g.mech;
  if (m.broken > 0) return t('gauge.broken', { n: m.broken.toFixed(1) });
  if (m.press >= 100) return t('gauge.crit');
  if (m.press <= 0.5 && m.guard <= 0.5) return '';
  const n = Math.floor(m.press);
  return need && need < 100 ? t('gauge.pressNeed', { n, need }) : t('gauge.press', { n });
}
// The ring fills with pressure. Behind it, the enemy's volley: green runs out while they reload, red while they fire.
function drawRing(c: Ctx, on: boolean, hot: boolean): void {
  const { g } = c;
  const m = g.mech;
  const { salvo } = g;
  const full = m.press >= 100 ? 1 - m.over / PRESSURE.critSec : m.press / 100;
  const need = Math.min(100, g.objective?.need ?? 0);
  setStyle(el('#cross .pr'), 'stroke-dasharray', `${(full * RING).toFixed(1)} 999`);
  setStyle(el('#cross .nd'), 'stroke-dasharray', need ? `0 ${((need / 100) * RING - 1).toFixed(1)} 2.5 999` : '0 999');
  const gap = on && salvo.st === 'rest' && salvo.t < SALVO.rest && salvo.line > 0;
  const rest = (1 - salvo.t / SALVO.rest) * RING;
  setStyle(el('#cross .bg'), 'stroke-dasharray', gap ? `${rest.toFixed(1)} 999` : 'none');
  const states: [string, boolean][] = [
    ['guard', m.guard > 0.5],
    ['crit', m.press >= 100],
    ['broken', m.broken > 0],
    ['hot', hot],
    ['gap', gap],
    ['sv', salvo.st !== 'rest'],
    ['off', m.press < 1 && m.guard < 0.5 && !salvo.line],
  ];
  const names = states.filter(([, yes]) => yes).map(([name]) => name);
  setClass(el('#cross'), names.join(' '));
  setText(el('#pv'), pressureWords(g, need));
}
function drawKeys(g: Game): void {
  const m = g.mech;
  const up = m.guard > 0.5;
  setStyle(el('#hp'), 'width', `${Math.max(0, m.hp).toFixed(1)}%`);
  setClass(el('#hp'), m.hp < 35 ? 'low' : '');
  setClass(el('#k1'), up ? 'on' : '');
  setClass(el('#k2'), up && m.press >= PRESSURE.minCharge ? 'on' : '');
  setText(el('#k2 kbd'), up ? t('do.click') : t('key.open'));
  setText(el('#k2 span'), up ? t('keys.charge') : t('keys.open'));
  el('[data-tap="charge"]').classList.toggle('ready', m.press >= PRESSURE.minCharge && m.broken <= 0);
  el('[data-tap="shield"]').classList.toggle('broken', m.broken > 0);
}
// (app/input.ts keeps body.touch: the keys are named by what the player uses now)
const handOf = (): 'do' | 'touch' => (document.body.classList.contains('touch') ? 'touch' : 'do');
function drawPrompt(g: Game, returns: number): void {
  const prompt = promptFor(g, returns);
  const key = el('#prompt kbd');
  key.hidden = !prompt?.keys;
  setText(key, prompt?.keys ? t(`${handOf()}.${prompt.keys}`) : '');
  setText(el('#prompt span'), prompt ? t(`ask.${prompt.ask}`) : '');
  setClass(el('#prompt'), prompt ? `has${prompt.now ? ' now' : ''}` : '');
}

export function createHud(): Hud {
  const messages = createMessages();
  const marks = createMarks();
  let returns = 0;
  el('#men .dots').replaceChildren(...Array.from({ length: SQUAD.max }, () => document.createElement('u')));
  return {
    messages,
    marks,
    countReturn: () => void returns++,
    hurtFrom(yaw, look) {
      const arc = document.createElement('i');
      arc.style.transform = `rotate(${angDiff(yaw, look)}rad)`;
      el('#arcs').append(arc);
      arc.animate([{ opacity: 0.95 }, { opacity: 0 }], ARC_MS).onfinish = () => arc.remove();
    },
    draw(c, dt) {
      const { g, mode } = c;
      const on = mode === 'play' && !g.cut && g.phase === 'play';
      const film = mode === 'intro' || !!g.cut || (mode === 'play' && g.phase === 'won');
      el('#hud').classList.toggle('off', mode === 'title');
      el('#bars').classList.toggle('on', film);
      el('#hud').classList.toggle('film', film);
      for (const id of PANELS) show(el(id), on);
      if (mode !== 'title') messages.tick(dt, () => c.sound.radio());
      drawGoal(g, on);
      drawSquad(g);
      drawRing(c, on, !!g.mark);
      drawKeys(g);
      drawPrompt(g, returns);
      marks.draw(c, on, dt);
    },
    reset() {
      returns = 0;
      messages.clear();
    },
  };
}
