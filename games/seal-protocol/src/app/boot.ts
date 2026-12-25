// Puts the game together: the page, the loop, and the way from the title through a dive to its result.
import {
  addSystem,
  defaultLang,
  el,
  lang,
  LANG,
  LOOP,
  setLang,
  startLoop,
  t,
  track,
  turnToward,
} from '@engine/core/index.ts';
import { KUZE } from '../data/school/kuze.ts';
import type { Lesson } from '../data/ids.ts';
import { STEP } from '../data/tune.ts';
import { choose, newDive, step } from '../logic/dive.ts';
import type { Controls, Game } from '../logic/types.ts';
import type { Pick } from '../view/hud/notebook.ts';
import { createView, type View } from '../view/view.ts';
import { underCrosshair } from './aim.ts';
import { createInput, type Input } from './input.ts';
import { fillBrief, fillEnd, fillLessons, fillPause, type Panel, showPanel, surely } from './panels.ts';
import {
  changeSettings,
  countDive,
  chooseLesson,
  countSealed,
  initStorage,
  keepTaught,
  record,
  sealedCount,
  settings,
} from './storage.ts';

const STEPS_MAX = 6; // in one frame; a slower computer gets a slower game instead of a jumpy one
const DARK_DEAD = 1.5; // s from the fall to the result
const DARK_OUT = 0.9; // s from the gate to it
const PILOT_TURN = 7; // rad/s: the camera turns the way a hand would

export interface App {
  view: View;
  start: () => void; // a new dive, straight away
  // the dev hooks and the tests play through this: it stands in for the player's hands
  pilot: ((g: Game) => Controls) | null;
  next: { seed: number | null; make: ((seed: number, lesson: Lesson) => Game) | null }; // the dev hooks fix the next dive
}
const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);

export async function boot(): Promise<App> {
  initStorage();
  setLang(settings.lang ?? defaultLang());
  const canvas = el<HTMLCanvasElement>('#gl');
  const titleDive = (): Game => newDive(1, KUZE, () => {});
  showPanel('title');
  wireLang();
  const view = await createView(canvas, KUZE, titleDive(), {
    pick: (slot, value) => pick(slot, value),
    closeBook: () => openBook(false),
    taught: () => record.taught,
    learned: ids => keepTaught(ids),
    sealedBefore: () => sealedCount() > 0,
  });
  const { ctx, sound } = view;
  const app: App = { view, start, pilot: null, next: { seed: null, make: null } };
  let left = 0; // time the rules have not run yet
  let unread = false; // the first dive of all, and its notebook was not opened yet
  let lesson: Lesson = 1; // of the dive that runs
  let waiting: Game | null = null; // made for the request, which tells what is known
  let over = 0; // s since the dive ended
  const input: Input = createInput(canvas, {
    look: () => ctx.look,
    live: () => ctx.mode === 'play' && !ctx.book && !app.pilot,
    aiming: () => ctx.g.p.aim > 0.5,
    sens: () => settings.sens,
    pause() {
      if (ctx.book) openBook(false);
      else if (ctx.mode === 'pause') resume();
      else pause();
    },
    book: () => openBook(!ctx.book),
    // (the notebook lets go of the mouse itself)
    lost() {
      if (!ctx.book) pause();
    },
  });

  const pick: Pick = (slot, value) => {
    sound.screen('pick');
    // (the list the notebook offers for a slot holds only that slot's candidates)
    choose(ctx.g, slot, value as never);
  };
  function panel(which: Panel | null): void {
    (document.activeElement as HTMLElement | null)?.blur(); // so that a key does not press the button again
    showPanel(which);
  }
  const dark = (on: boolean): boolean => el('#dark').classList.toggle('on', on);

  function prepare(): Game {
    const seed = app.next.seed ?? newSeed();
    ({ lesson } = record);
    return app.next.make?.(seed, lesson) ?? newDive(seed, KUZE, view.emit, lesson);
  }
  function start(): void {
    sound.start();
    sound.setVolume(settings.volume);
    sound.hold(false);
    const g = waiting ?? prepare();
    waiting = null;
    left = 0;
    over = 0;
    input.fresh();
    view.begin(g, 'play');
    panel(null);
    dark(false);
    unread = record.dives === 0;
    countDive();
    track('dive_start', { dives: record.dives, lesson });
    if (!app.pilot) input.grab();
  }
  function brief(): void {
    sound.start();
    sound.setVolume(settings.volume);
    ctx.mode = 'brief';
    waiting = prepare();
    fillBrief(waiting, lesson);
    panel('brief');
  }
  function toTitle(): void {
    input.letGo();
    sound.hold(false);
    view.begin(titleDive(), 'title');
    panel('title');
    dark(false);
    waiting = null;
    drawTitle();
  }
  function openBook(on: boolean): void {
    if (ctx.mode !== 'play' || (on && ended(ctx.g))) return;
    ctx.book = on;
    ctx.calm = on && unread && !app.pilot;
    if (ctx.calm) unread = false;
    sound.screen(on ? 'bookOpen' : 'bookClose');
    if (on) input.letGo();
    else if (!app.pilot) input.grab();
  }
  function pause(): void {
    if (ctx.mode !== 'play' || ended(ctx.g) || app.pilot) return;
    ctx.book = false;
    ctx.calm = false;
    ctx.mode = 'pause';
    input.letGo();
    sound.hold(true);
    fillPause();
    panel('pause');
  }
  function resume(): void {
    if (ctx.mode !== 'pause') return;
    ctx.mode = 'play';
    sound.hold(false);
    panel(null);
    input.grab();
  }
  const ended = (g: Game): boolean => g.stage === 'dead' || g.stage === 'out';
  function finish(g: Game): void {
    const how = g.stage === 'dead' ? 'dead' : g.anomaly.state === 'sealed' ? 'sealed' : 'home';
    if (how === 'sealed') countSealed(g.truth.kind, lesson);
    track('dive_end', { how, sec: Math.round(g.t), kind: g.truth.kind });
    ctx.mode = 'end';
    fillEnd(g, lesson);
    panel('end');
  }

  const still: Controls = {
    mx: 0,
    mz: 0,
    yaw: 0,
    pitch: 0,
    fire: false,
    aim: false,
    sprint: false,
    crouch: false,
    use: false,
    reload: false,
    ammo: null,
    light: false,
    bell: false,
    heal: false,
  };
  function controls(dt: number): Controls {
    const { look, g } = ctx;
    if (app.pilot) {
      const c = app.pilot(g);
      look.yaw = turnToward(look.yaw, c.yaw, PILOT_TURN * dt);
      look.pitch = turnToward(look.pitch, c.pitch, PILOT_TURN * dt);
      return c;
    }
    const hands = input.read();
    // while the notebook is open the legs still walk, and nothing else
    if (ctx.book) return { ...still, mx: hands.mx, mz: hands.mz, crouch: hands.crouch, ...look };
    const up = hands.fire || hands.aim;
    return { ...hands, ...(up ? underCrosshair(g, view.stage.camera, look) : look) };
  }
  function runRules(dt: number): void {
    const { g, look } = ctx;
    left = Math.min(left + dt, STEP * STEPS_MAX);
    while (left >= STEP && !ended(g)) {
      left -= STEP;
      step(g, controls(STEP), STEP);
      input.used(); // one press, one answer
      if (!g.p.kick) continue;
      look.yaw += g.p.kick.side;
      look.pitch += g.p.kick.up;
    }
  }
  function runEnd(dt: number): void {
    const { g } = ctx;
    if (!ended(g) || ctx.mode !== 'play') return;
    if (over === 0) {
      ctx.book = false;
      input.letGo();
      dark(true);
    }
    over += dt;
    if (over > (g.stage === 'dead' ? DARK_DEAD : DARK_OUT)) finish(g);
  }

  addSystem({
    name: 'dive',
    update(dt) {
      if (ctx.mode === 'play') {
        input.tick(ctx.book ? 0 : dt);
        if (!ctx.calm) runRules(dt);
        runEnd(dt);
      }
      view.draw(dt);
    },
  });
  LOOP.render = () => {}; // the view draws its own frame, after its last pass
  wirePage();
  toTitle();
  startLoop();
  el('#loading').hidden = true;
  el<HTMLButtonElement>('#go').disabled = false;
  return app;

  function drawTitle(): void {
    fillLessons(record.lesson, pickLesson);
    drawCount();
  }
  function pickLesson(n: Lesson): void {
    chooseLesson(n);
    sound.screen('pick');
    drawTitle();
  }
  function drawCount(): void {
    const n = sealedCount();
    el('#title .count').textContent = n ? t('end.count', { n }) : '';
  }
  function wirePage(): void {
    const on = (id: string, run: () => void): void =>
      el(id).addEventListener('click', () => {
        sound.screen('press');
        run();
      });
    on('#go', brief);
    on('#enter', start);
    on('#again', start);
    on('#home', toTitle);
    on('#resume', resume);
    on('#over', start);
    on('#quit', () => {
      if (surely(el('#quit'))) toTitle();
    });
    const sens = el<HTMLInputElement>('#sens');
    sens.value = String(settings.sens);
    sens.addEventListener('input', () => changeSettings({ sens: Number(sens.value) }));
    const volume = el<HTMLInputElement>('#volume');
    volume.value = String(settings.volume);
    volume.addEventListener('input', () => {
      changeSettings({ volume: Number(volume.value) });
      sound.setVolume(settings.volume);
    });
    // Enter takes the first button of the panel that is up
    addEventListener('keydown', e => {
      if (e.code !== 'Enter' || e.repeat || document.activeElement instanceof HTMLButtonElement) return;
      const { panel: up } = document.body.dataset;
      if (up) el(`#${up} button`).click();
    });
    addEventListener('beforeunload', e => {
      if (ctx.mode === 'play' && !app.pilot && !import.meta.env.DEV) e.preventDefault();
    });
  }
  function wireLang(): void {
    const next = (): string => Object.keys(LANG).find(code => code !== lang) ?? lang;
    const language = el('#lang');
    language.textContent = LANG[next()].name;
    language.addEventListener('click', () => {
      setLang(next());
      changeSettings({ lang });
      language.textContent = LANG[next()].name;
      drawCount();
      fillLessons(record.lesson, pickLesson);
    });
  }
}
