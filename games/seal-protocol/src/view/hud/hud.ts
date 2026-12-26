// Everything written over the picture in a dive. Always there: the rounds, the health, the step of the taint, and one
// line of what to do. The rest comes when it is of use, and goes.
import { el, t } from '@engine/core/index.ts';
import type * as THREE from 'three';
import { AMMO } from '../../data/ids.ts';
import { words } from '../../i18n/words.ts';
import { altarPlace, altarUse } from '../../logic/dive.ts';
import type { Game, GameEvent, Prop } from '../../logic/types.ts';
import type { Ctx } from '../ctx.ts';
import { createCalls } from './calls.ts';
import { nameOf, propWords } from './clueText.ts';
import { goalNote, goalText } from './goal.ts';
import { createGuide } from './guide.ts';
import { createNotebook, type Pick } from './notebook.ts';
import { createRadio } from './radio.ts';
import { roomAhead, roomName } from './rooms.ts';
import { createSealPanel, verbNow } from './sealPanel.ts';
import { createSight } from './sight.ts';
import { createTeach } from './teach.ts';
import { project, replay, setClass, setStyle, setText, setWidth } from './text.ts';

const TAINT_STEPS = [0, 30, 65, 100];
const HP_LOW = 35;
const MAG_LOW = 8;
const FOUND = 'found'; // kept with the lessons: the first clue of all, up to which the way is shown
const KINDS_SEC = 2.4; // the row of rounds stays this long after a change
const NOTE_SEC = 4.5; // a note about a thing that was found
const NOTE_LETTER: Record<'paper' | 'other', number> = { paper: 0.075, other: 0.05 }; // s more for each letter
const ASK_EDGE = { x0: 14, x1: 86, y0: 16, y1: 74 }; // percent of the screen
const ASK_OVER_SEAL = 58; // the lower edge while the panel of the sealing is up

export interface HudHooks {
  pick: Pick;
  closeBook: () => void;
  taught: () => readonly string[];
  learned: (ids: string[]) => void;
  sealedBefore: () => boolean;
  denied: () => void; // a round did nothing to the anomaly
  spoke: () => void; // a line of the radio begins
}
export interface Hud {
  on: (e: GameEvent, g: Game) => void;
  hurtFrom: (yaw: number) => void;
  draw: (dt: number) => void;
  reset: () => void;
}
const VERBS: Partial<Record<Prop['kind'], string>> = {
  trace: 'do.trace',
  paper: 'do.paper',
  relic: 'do.relic',
  supply: 'do.supply',
  loot: 'do.loot',
  exit: 'do.exit',
};
function verbOf(g: Game, q: Prop): string {
  if (q.kind === 'exit' && g.stage === 'enter') return ''; // she has only just come in
  if (q.kind === 'switch') return t(g.lit[q.room] ? 'do.lampOff' : 'do.lampOn');
  const key = VERBS[q.kind];
  return key ? t(key) : '';
}

export function createHud(ctx: Ctx, camera: THREE.PerspectiveCamera, hooks: HudHooks): Hud {
  const root = el('#hud');
  const radio = createRadio(hooks.spoke);
  const calls = createCalls(radio, hooks.sealedBefore);
  const teach = createTeach(hooks.taught, hooks.learned);
  const sight = createSight(camera, hooks.denied);
  const seal = createSealPanel();
  const guide = createGuide();
  const book = createNotebook(guide, hooks.pick, hooks.closeBook);
  let noteT = 0;
  let kindsT = 0;
  let leaveAt = 0;
  let wasCalm = false;
  let wasKind = '';
  let room = ''; // the name that was shown last

  const bars = [...document.querySelectorAll<HTMLElement>('#body .taint u i')];
  const kinds = AMMO.map((id, n) => {
    const e = document.createElement('div');
    e.innerHTML = '<kbd></kbd><span></span><b></b>';
    e.children[0].textContent = String(n + 1);
    el('#gun .kinds').append(e);
    return { id, e };
  });

  function drawGoal(g: Game): void {
    const aim = guide.aim();
    setText(el('#goal span'), goalText(g, aim));
    setText(el('#goal b'), goalNote(g, leaveAt));
    const { done, of } = guide.progress(g);
    setText(el('#goal em'), g.stage === 'search' && done < of ? t('goal.progress', { done, of }) : '');
    const way = guide.way(g);
    setStyle(el('#goal u'), 'display', way ? '' : 'none');
    if (!way) return;
    setStyle(el('#goal svg'), 'transform', `rotate(${((-way.turn * 180) / Math.PI).toFixed(0)}deg)`);
    setText(el('#goal small'), `${Math.round(way.far)}m`);
  }
  function drawRoom(g: Game): void {
    const ahead = roomAhead(g.school, g.p);
    const name = ahead ? roomName(ahead) : room;
    if (name === room) return;
    room = name;
    el('#room').textContent = name;
    replay(el('#room'));
  }
  function drawBody(g: Game): void {
    const { p } = g;
    const step = g.taint >= TAINT_STEPS[2] ? 2 : g.taint >= TAINT_STEPS[1] ? 1 : 0;
    setClass(el('#body'), `t${step}${p.hp <= HP_LOW ? ' low' : ''}`);
    setText(el('#body .taint b'), t(`hud.taint${step}`));
    bars.forEach((bar, n) =>
      setStyle(
        bar,
        '--fill',
        Math.min(1, Math.max(0, (g.taint - TAINT_STEPS[n]) / (TAINT_STEPS[n + 1] - TAINT_STEPS[n]))).toFixed(2),
      ),
    );
    setWidth(el('#body .hp u i'), p.hp / 100);
    setText(el('#body .hp b'), String(Math.ceil(p.hp)));
    setText(el('#body .hp em'), p.hp < 100 && p.bandages ? `${t('hud.bandage')} ${p.bandages}` : '');
  }
  function drawGun(g: Game, dt: number): void {
    const { p } = g;
    const asked = p.doing === 'reload' ? p.nextAmmo : p.ammo;
    if (asked !== wasKind) {
      if (wasKind) kindsT = KINDS_SEC;
      wasKind = asked;
    }
    kindsT -= dt;
    setClass(el('#gun'), `${p.mag <= MAG_LOW ? 'few' : ''}${kindsT > 0 ? ' choose' : ''} ${p.ammo}`);
    setText(el('#gun .now span'), words().seal[p.ammo].name);
    setText(el('#gun .now b'), String(p.mag));
    setText(el('#gun .now i'), String(p.reserve[p.ammo]));
    const doing = p.doing === 'reload' || p.doing === 'heal';
    setStyle(el('#gun > u'), 'opacity', doing ? 1 : 0);
    if (doing) setWidth(el('#gun > u i'), p.doT / p.doFor);
    for (const { id, e } of kinds) {
      setClass(e, `${id === asked ? 'on' : ''}${p.reserve[id] === 0 && id !== p.ammo ? ' none' : ''}`);
      setText(e.children[1], words().seal[id].name);
      setText(e.children[2], String(p.reserve[id] + (id === p.ammo ? p.mag : 0)));
    }
  }
  // the key next to the thing it acts on
  function drawAsk(g: Game, on: boolean): void {
    const box = el('#ask');
    const { near, p } = g;
    const place = altarPlace(g); // the altar comes before whatever else is in reach
    // (the panel tells of the rounds itself)
    const work =
      place || (verbNow(g) === 'spare' && !hooks.sealedBefore()) || (near && near.kind !== 'switch') ? null : workAt(g);
    const chants = hooks.sealedBefore() && verbNow(g) === 'chantNow';
    const word = chants ? t('do.chant') : place ? t('do.altar') : work ? t(`do.${work}`) : near ? verbOf(g, near) : '';
    if (!on || !word || p.doing === 'chant') return setClass(box, '');
    const spot = place ? g.school.places[place] : ((work || chants) && g.altar) || near || p;
    const at = project(camera, spot.x, p.y + (place ? 0.5 : 0.95), spot.z);
    const inside = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
    setStyle(box, 'left', `${(at.ahead ? inside(at.x, ASK_EDGE.x0, ASK_EDGE.x1) : 50).toFixed(2)}%`);
    setStyle(
      box,
      'top',
      `${(at.ahead ? inside(at.y, ASK_EDGE.y0, g.altar ? ASK_OVER_SEAL : ASK_EDGE.y1) : 66).toFixed(2)}%`,
    );
    setClass(box, 'on');
    setText(el('#ask span'), word);
    const busy = p.doing === 'use';
    setStyle(el('#ask u'), 'opacity', busy ? 1 : 0);
    setWidth(el('#ask u i'), busy ? p.doT / p.doFor : 0);
  }
  function note(title: string, body: string, end: string, paper: boolean): void {
    const box = el('#note');
    el('#note b').textContent = title;
    el('#note p').textContent = body;
    el('#note small').textContent = end;
    box.dataset.look = paper ? 'paper' : 'plain';
    noteT = NOTE_SEC + body.length * NOTE_LETTER[paper ? 'paper' : 'other'];
    replay(box);
  }
  function found(e: Extract<GameEvent, { type: 'found' }>, g: Game): void {
    const { prop, clue } = e;
    const w = propWords(g, prop, clue);
    if (w) {
      const out = clue?.ruledOut ? t('hud.ruled', { name: nameOf(clue.slot, clue.ruledOut) }) : '';
      return note(w.title, w.body, out, prop.kind === 'paper');
    }
    if (prop.kind === 'relic') {
      const id = g.relics.find(r => r === prop.what);
      if (id) note(words().relic[id].name, words().relic[id].body, '', false);
    }
    const loot = prop.kind === 'loot' && words().loot[prop.what];
    if (loot) note(loot.name, loot.body, '', false);
    if (prop.kind === 'supply') {
      const round = AMMO.find(id => id === prop.what);
      note(t('hud.got', { name: round ? words().seal[round].name : t('hud.bandage') }), '', '', false);
    }
  }
  function big(text: string, sub: string, bad = false): void {
    el('#big b').textContent = text;
    el('#big span').textContent = sub;
    el('#big').dataset.tone = bad ? 'bad' : '';
    replay(el('#big'));
  }
  return {
    on(e, g) {
      if (e.type === 'hurt' && e.by === 'anomaly' && g.altar) {
        big(t('hud.blow'), g.anomaly.bind >= 1 ? t('hud.kept') : t('hud.again'), true);
      }
      calls.on(e, g);
      teach.on(e);
      if (e.type === 'shot') sight.shot(e, g);
      if (e.type === 'fed') seal.fed(g, e.gain);
      if (e.type === 'found') {
        found(e, g);
        if (e.clue && !hooks.taught().includes(FOUND)) hooks.learned([...hooks.taught(), FOUND]);
      }
      if (e.type === 'bell') {
        const clue = g.clues[g.clues.length - 1];
        if (clue?.slot === 'place' && clue.ruledOut && g.t - clue.t < 0.1)
          note(t('hud.ruled', { name: nameOf('place', clue.ruledOut) }), t('book.bellWhy'), '', false);
      }
      if (e.type === 'solved')
        big(t('hud.solved', { slot: t(`book.${e.slot}`), name: nameOf(e.slot, g.chosen[e.slot] ?? '') }), '');
      if (e.type === 'wrong')
        big(t('hud.wrong', { slot: t(`book.${e.slot}`) }), t('hud.wrongWas', { name: nameOf(e.slot, e.was) }), true);
      if (e.type === 'anomaly' && e.what === 'bound') big(t('hud.bound'), '');
      if (e.type === 'anomaly' && e.what === 'loose') big(t('hud.loose'), '', true);
      if (e.type === 'taint' && e.level > 0) replay(el('#body .taint'), 'up');
      if (e.type === 'anomaly' && e.what === 'sealed') big(t('hud.sealed'), t('hud.backOpen'));
      if (e.type === 'stage' && e.stage === 'leave') leaveAt = g.t;
    },
    hurtFrom: yaw => sight.hurtFrom(yaw),
    draw(dt) {
      const { g, mode } = ctx;
      const on = mode === 'play' && g.stage !== 'dead' && g.stage !== 'out';
      setClass(root, on ? (ctx.book ? 'on reading' : 'on') : '');
      book.draw(g, on && ctx.book, ctx.calm, dt);
      if (!on) return;
      guide.tick(g, ctx.look.yaw, !hooks.taught().includes(FOUND), dt);
      drawGoal(g);
      drawRoom(g);
      drawBody(g);
      drawGun(g, dt);
      drawAsk(g, !ctx.book);
      const bare = seal.draw(g, !ctx.book, hooks.sealedBefore(), dt);
      setClass(el('#goal'), bare ? 'bare' : '');
      sight.draw(g, !ctx.book);
      teach.tick(g, ctx.book, dt);
      if (ctx.calm && !wasCalm) calls.reading();
      wasCalm = ctx.calm;
      calls.tick(g, dt);
      radio.tick(dt);
      noteT -= dt;
      if (noteT <= 0) el('#note').classList.remove('on');
    },
    reset() {
      guide.reset(ctx.g);
      room = '';
      radio.clear();
      calls.reset();
      teach.reset();
      sight.clear();
      book.reset();
      for (const id of ['#note', '#big']) el(id).classList.remove('on');
      noteT = 0;
      kindsT = 0;
      wasKind = '';
    },
  };
}
// (only hikui is drawn by the candles)
function workAt(g: Game): 'spare' | 'candles' | null {
  const work = altarUse(g);
  return work === 'candles' && g.chosen.kind !== 'hikui' ? null : work;
}
