// Puts the game together: the page, the loop, and the way from the title through a sortie to its result.
import { addSystem, defaultLang, el, lang, LANG, LOOP, setLang, startLoop, turnToward } from '@engine/core/index.ts';
import * as THREE from 'three';
import { underCrosshair } from '../logic/aim.ts';
import { MISSIONS, nextMission } from '../data/areas.ts';
import { allFallen, isOpenTo, rosterFor } from '../logic/save.ts';
import { alive } from '../logic/combat.ts';
import { newSortie, retrySortie, stepSortie } from '../logic/sortie.ts';
import type { Controls, Game, Mission } from '../logic/types.ts';
import type { Mode } from '../view/ctx.ts';
import { pickQuality } from '../view/quality.ts';
import { createView, type View } from '../view/view.ts';
import { createInput, type Input } from './input.ts';
import { hideEnd, hideLost, isOpen, showEnd, showLost, showPause } from './panels.ts';
import { changeSettings, initStorage, save, settings, settleClear } from './storage.ts';

const STEP = 1 / 90; // the rules run at a fixed rate, whatever the screen does (s)
const STEPS_MAX = 8; // in one frame; a slower computer gets a slower game instead of a jumpy one
const PILOT_TURN = 6; // rad/s
const LOST_AFTER = 1500; // ms from the defeat to its panel
const END_AFTER: Record<Mission, number> = {
  drill: 0.5,
  beach: 13.5,
  church: 13,
  bridge: 9,
  town: 9,
  station: 9,
  capital: 16.5,
}; // seconds before the result

const buttonOf = (id: Mission): string => `#go${id[0].toUpperCase()}${id.slice(1)}`;
export interface App {
  view: View;
  ready: Promise<void>; // the figures are loaded, a sortie can start
  start: (mission: Mission) => void;
  retry: () => void;
  // the dev hooks and the tests play through this: it stands in for the player's hands
  pilot: ((g: Game) => Controls) | null;
}
export function boot(): App {
  initStorage();
  setLang(settings.lang ?? defaultLang());
  const canvas = el<HTMLCanvasElement>('#gl');
  const quality = pickQuality();
  // the title shows the beach
  const view = createView(
    canvas,
    newSortie('beach', () => {}),
    quality,
  );
  const { ctx } = view;
  let left = 0; // time the rules have not run yet
  let endT = 0;
  let pausedFrom: Mode = 'play';
  let settled = false;

  const loaded = view.load();
  const app: App = { view, ready: loaded, start, retry, pilot: null };
  const input: Input = createInput(canvas, {
    look: () => ctx,
    turning: () => ctx.mode === 'play' || ctx.mode === 'intro',
    guarding: () => ctx.g.mech.guard > 0.5,
    sens: () => settings.sens,
    press() {
      view.skipIntro();
      if (inSortie() && !document.pointerLockElement && ctx.g.phase === 'play') input.grab();
    },
    pause: () => (ctx.mode === 'pause' ? resume() : pause()),
    // a phone may have stopped the sound while the page was away; only a touch may bring it back
    tapped() {
      if (ctx.mode !== 'pause') ctx.sound.hold(false);
    },
    lost: failed => pause(failed),
  });
  const inSortie = (): boolean => ctx.mode === 'play' || ctx.mode === 'intro';

  function start(mission: Mission): void {
    (document.activeElement as HTMLElement | null)?.blur(); // so Space does not press the button again
    showPause(false);
    hideLost();
    hideEnd();
    el('#title').classList.add('gone');
    ctx.sound.start();
    ctx.sound.hold(false);
    ctx.sound.mute(settings.mute);
    settled = false;
    left = 0;
    endT = 0;
    view.begin(newSortie(mission, view.emit, rosterFor(save, mission), allFallen(save, mission)));
    if (!app.pilot) input.grab();
  }
  function retry(): void {
    hideLost();
    retrySortie(ctx.g);
    ctx.yaw = 0;
    ctx.mode = 'play';
    if (!app.pilot) input.grab();
  }
  function pause(lockFailed = false): void {
    if (!inSortie() || ctx.g.phase !== 'play' || app.pilot) return;
    pausedFrom = ctx.mode;
    ctx.mode = 'pause';
    showPause(true, lockFailed);
    input.letGo();
    ctx.sound.hold(true);
  }
  function resume(): void {
    if (ctx.mode !== 'pause') return;
    ctx.mode = pausedFrom;
    showPause(false);
    ctx.sound.hold(false);
    input.grab();
  }
  function toTitle(): void {
    showPause(false);
    hideEnd();
    input.letGo();
    ctx.sound.hold(false);
    view.begin(newSortie('beach', () => {}));
    ctx.mode = 'title';
    el('#title').classList.remove('gone');
    offerDrill();
  }

  const forward = new THREE.Vector3();
  function controls(): Controls {
    if (app.pilot) return app.pilot(ctx.g);
    const { camera } = view.ctx.stage;
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    return { ...input.read(), yaw: ctx.yaw, aim: underCrosshair(ctx.g, camera.position, forward) };
  }
  function runRules(dt: number): void {
    const { g } = ctx;
    const was = g.phase;
    const c = controls();
    if (app.pilot) ctx.yaw = turnToward(ctx.yaw, c.yaw, PILOT_TURN * dt); // the camera turns the way a hand would
    left = Math.min(left + dt, STEP * STEPS_MAX);
    while (left >= STEP) {
      left -= STEP;
      stepSortie(g, c, STEP);
      c.dash = false; // one press, one dash
      input.dashDone();
    }
    if (was === 'play' && g.phase === 'lost') setTimeout(() => onLost(g), LOST_AFTER);
    if (g.phase !== 'won' || g.gun.st !== 'done') return;
    endT += dt;
    if (endT > END_AFTER[g.mission]) onWon(g);
  }
  function onLost(g: Game): void {
    if (ctx.g !== g || g.phase !== 'lost') return; // another sortie has begun
    input.letGo();
    showLost(g);
  }
  function onWon(g: Game): void {
    if (settled) return;
    settled = true;
    const sec = Math.round(g.clock);
    settleClear({ mission: g.mission, sec, men: alive(g).map(m => m.name), fallen: g.fallen });
    input.letGo();
    showEnd(g, sec, allFallen(save));
  }

  addSystem({
    name: 'sortie',
    update(dt) {
      if (ctx.mode === 'pause') return;
      if (ctx.mode === 'play') {
        input.turnByKeys(dt);
        runRules(dt);
        view.ctx.stage.watchLoad(dt);
      }
      view.draw(dt);
    },
  });
  LOOP.maxFps = quality.maxFps;
  LOOP.render = () => view.render();
  startLoop();
  wirePage();
  loaded.then(ready, () => {
    el('#loading').dataset.i18n = 'app.failed';
    setLang(lang);
  });
  return app;

  // whoever has not finished anything yet is shown to the drill first; it can be passed over
  function offerDrill(): void {
    const { drill, beach } = save.records;
    const first = !drill.clears && !beach.clears;
    // the furthest one that is open stands out; a new player's is the drill
    const open = MISSIONS.filter(id => isOpenTo(save, id));
    const lit = first ? 'drill' : open[open.length - 1];
    for (const id of MISSIONS) {
      const button = el<HTMLButtonElement>(buttonOf(id));
      button.disabled = !open.includes(id);
      button.classList.toggle('alt', id !== lit);
    }
  }
  function ready(): void {
    el('#loading').hidden = true;
    offerDrill();
  }
  function wirePage(): void {
    const on = (id: string, run: () => void): void => el(id).addEventListener('click', run);
    for (const id of MISSIONS) on(buttonOf(id), () => start(id));
    on('#next', () => start(nextMission(ctx.g.mission) ?? ctx.g.mission));
    on('#replay', () => start(ctx.g.mission));
    on('#again', () => start(ctx.g.mission));
    on('#resume', resume);
    on('#retry', retry);
    on('#quit', toTitle);
    on('#endQuit', toTitle);
    const sens = el<HTMLInputElement>('#sens');
    sens.value = String(settings.sens);
    sens.addEventListener('input', () => changeSettings({ sens: Number(sens.value) }));
    const mute = el<HTMLInputElement>('#mute');
    mute.checked = settings.mute;
    mute.addEventListener('change', () => {
      changeSettings({ mute: mute.checked });
      ctx.sound.mute(mute.checked);
    });
    const next = (): string => Object.keys(LANG).find(code => code !== lang) ?? lang;
    const language = el('#lang');
    language.textContent = LANG[next()].name;
    language.addEventListener('click', () => {
      setLang(next());
      changeSettings({ lang });
      language.textContent = LANG[next()].name;
    });
    addEventListener('keydown', e => {
      if (e.code === 'Enter' && isOpen('#lost') && !e.repeat) retry();
    });
  }
}
