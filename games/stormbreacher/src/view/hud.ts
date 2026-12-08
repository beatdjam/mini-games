// The HUD of the game's sortie (SB-160). The aim mark sits at the cursor (SB-2159): the sub ammo on its right arc, the
// armour as the bar above it and the boost as the bar below it. The objective is at the top left, the enemy's health at
// the top centre, the round radar at the top right, the mid boss's gauge above the enemy's health while it is out
// (SB-2342), the front gauge down the right edge (SB-2270), the last radio line at the bottom centre and a lock frame
// round the target the aim is pulled toward. It reads HudModel (logic/hud.ts) and draws it; it never writes the model.
// Heat is not drawn; the only warning is the shell's. The shades and the emphasis are 仮.
import { isTouch, t } from '@engine/core/index.ts';
import type { ScreenRect } from '@engine/render/index.ts';
import type { AllyKit } from '../data/allies.ts';
import { HUD_COLOR } from '../data/colors.ts';
import type { EnemyKind } from '../data/enemies.ts';
import { BOSS_BAR_TUNE, FEEDBACK_TUNE, GAUGE_TUNE, HUD_RING_TUNE } from '../data/tune.ts';
import type { TargetKind } from '../data/types.ts';
import type { HudModel } from '../logic/hud.ts';
import type { GaugeFill, Isolation } from '../logic/frontGauge.ts';
import { ndcToScreen } from './hudPlace.ts';
import { ammoBlink, ammoTier } from './hudRing.ts';
import {
  lockFrame,
  reticleMarks,
  ringRadius,
  roundRadar,
  type RadarFront,
  type RadarKey,
  type RadarMarkKind,
  type ReticleMarkSpec,
  type ReticleMarks,
} from './hudParts.ts';

// The fixed parts' placement and text sizes of the layout the sortie settled on. The values are for 1280x720; `--ring` is
// the aim circle's radius (px), set on the root. 仮: the shades and these sizes are not settled yet.
const GAUGE_TOP = 198; // px, the front gauge's top; the loss pop goes under its foot (SB-2272)
const INFANTRY_GAP_X = 8; // px between the gauge's left side and the infantry line's numbers (SB-2320)
const INFANTRY_LINE = 16; // px, the numbers' line at PLAY_HUD_TEXT.infantry.text; their foot sits on the gauge's foot
const PLAY_HUD_PLACES = {
  radar: { css: 'right:24px;top:48px;width:150px;height:150px' },
  objective: { css: 'left:24px;top:48px;width:340px' },
  optional: { css: 'left:24px;top:calc(48px + 96px);width:340px' },
  radio: { css: 'left:50%;transform:translateX(-50%);bottom:48px;width:560px;padding:2px 6px' },
  enemy: { css: 'left:50%;transform:translateX(-50%);top:48px;width:300px' },
  // the mid boss's gauge (SB-2342): a long bar at the top centre, above the enemy's bar, the name hanging to its left
  boss: {
    css: `left:50%;transform:translateX(-50%);top:${BOSS_BAR_TUNE.top}px;width:${BOSS_BAR_TUNE.width}px`,
  },
  headline: { css: 'left:50%;transform:translateX(-50%);top:24%;width:720px;text-align:center' },
  warning: { css: 'left:50%;transform:translateX(-50%);top:calc(50% - var(--ring) - 40px);text-align:center' },
  // the short order near the aim (SB-2028): above the shell warning (-40px) and the use prompt's spot, so none overlap
  callout: {
    css: 'left:50%;transform:translateX(-50%);top:calc(50% - var(--ring) - 120px);width:520px;text-align:center',
  },
  use: {
    css: 'left:50%;transform:translateX(-50%);top:calc(50% + var(--ring) + 72px);width:280px;text-align:center',
  },
  reticle: { css: 'inset:0;pointer-events:none' },
  // the front gauge (SB-2270): at the right edge, under the radar (24 + 150 + a little), the height from GAUGE_TUNE
  gauge: { css: `right:24px;top:${GAUGE_TOP}px;width:12px` },
  // the infantry line's numbers (SB-2320): beside the gauge's foot, to its left (24 + the gauge's 12 + a gap), so the
  // space under the foot stays the loss pop's and clear of the touch boost button; its top is set in layOut
  infantry: { css: `right:${24 + 12 + INFANTRY_GAP_X}px;text-align:right;white-space:nowrap` },
  // the infantry loss pop (SB-2272): just under the gauge's foot, right-aligned with it; its top is set in layOut
  pop: { css: 'right:24px;text-align:right' },
} as const;

// Which gauge goes where in the aim mark (SB-2159): the sub ammo on the right arc, the armour as the bar above and the
// boost as the bar below.
const HUD_RETICLE_MARK: ReticleMarkSpec = { right: 'sub', above: 'armor', below: ['boost'] };

const PLAY_HUD_TEXT = {
  objective: { label: 16, value: 16 }, // px
  optional: { label: 13, value: 13 }, // px
  radio: { label: 16, value: 16 }, // px
  enemy: { name: 14, bar: 10 }, // px
  boss: { name: 14 }, // px
  headline: { text: 34, sub: 16 }, // px
  warning: { text: 18 }, // px
  callout: { text: 26 }, // px
  use: { text: 13, bar: 6 }, // px; the charge's fuse uses the same sizes
  infantry: { text: 13 }, // px
  pop: { text: 16 }, // px
} as const;

// The target and enemy kinds become the radar's mark kinds: the bunkers, the guns and the magazine are objectives (an
// amber diamond), the depot is an amber square, an enemy is a red dot.
const RADAR_MARK: Record<TargetKind | EnemyKind, RadarMarkKind> = {
  pillbox: 'objective',
  depot: 'depot',
  gun: 'objective',
  magazine: 'objective',
  fortressGun: 'objective',
  grunt: 'enemy',
  assault: 'enemy',
  heavy: 'enemy',
  emplacement: 'enemy',
  warden: 'enemy',
};

// The radar's size (px).
const RADAR_SIZE = 150; // px

// The glow of a just-secured sector's band (SB-2310), drawn inside the band: the fills' box clips whatever is outside it.
const GAUGE_FLASH_GLOW_PX = 6;

// The fills and the mech's shades: the three fills read apart in brightness as well as hue (dark, amber, cyan), and the
// mech's mark turns amber at the warning gap and red when isolated, never blinking. The marks' px sizes come from
// GAUGE_TUNE (SB-2281), so they stay the same when a sector shrinks to a few px.
const GAUGE_FILL_COLOR: Record<GaugeFill, string> = {
  enemy: HUD_COLOR.gaugeEnemy,
  secured: HUD_COLOR.gaugeSecured,
  stable: HUD_COLOR.gaugeStable,
};

const GAUGE_MECH_COLOR: Record<Isolation, string> = {
  near: HUD_COLOR.text,
  warn: HUD_COLOR.amber,
  isolated: HUD_COLOR.warn,
};

interface RadarGauge {
  set(marks: readonly RadarKey[], front?: RadarFront | null): void;
}

// The front gauge's parts: the box, the sectors' fills, the boundaries between them, the front line and the mech's mark.
interface FrontGaugeView {
  box: HTMLElement;
  fills: HTMLElement;
  boundaries: HTMLElement;
  front: HTMLElement;
  mech: HTMLElement;
}

// The values written last, so a frame writes only what changed. null means "not written yet".
interface HudLast {
  objective: string | null;
  optional: string | null;
  radio: string | null;
  enemy: TargetKind | EnemyKind | null;
  enemyRatio: number | null;
  enemyHidden: boolean | null;
  bossShown: boolean | null; // whether the mid boss's gauge is up
  bossName: string | null; // the language key of the boss's name
  bossRatio: number | null; // the boss's health as a share (0-1)
  bossMarks: string | null; // the stage boundaries, as one key
  headline: string | null;
  headlineSub: string | null;
  callout: string | null;
  warning: HudModel['warning'] | undefined; // undefined means "not written yet" (null is a written "none")
  use: number | null; // the hold's progress (0-1), or null when the prompt is not up
  charge: string | null; // the fuse's text, or null when no charge is shown
  gaugeShown: boolean | null; // whether the front gauge is up
  gaugeFills: string | null; // the sectors' fills and boundaries, as one key
  gaugeFront: number | null; // the front line's place on the gauge (0-1)
  gaugeMech: number | null; // the mech's place on the gauge (0-1)
  gaugeIsolation: Isolation | null; // the mech's mark's shade
  infantry: string | null; // the infantry line's numbers, as one key
  pop: string | null; // the infantry loss pop's text, or '' when none
}

export interface FallPop {
  left: number; // seconds the pop still shows (s)
  count: number; // the losses counted in it
}

export interface AllyPop {
  left: number; // seconds the ally's pop still shows (s)
  kit: AllyKit | null; // the fallen ally's kit, or null when none
}

export interface PlayHud {
  root: HTMLElement;
  height: number; // window.innerHeight the parts were laid out for (px)
  marks: ReticleMarks; // the aim mark at the cursor: the arc and bars
  cursor: { x: number; y: number } | null; // the last point the mark was put for
  objective: HTMLElement;
  objectiveValue: HTMLSpanElement;
  optional: HTMLElement;
  optionalValue: HTMLSpanElement;
  radio: HTMLElement;
  radioValue: HTMLSpanElement;
  lock: ReturnType<typeof lockFrame>;
  enemy: HTMLElement;
  enemyName: HTMLSpanElement;
  enemyFill: HTMLElement;
  boss: HTMLElement;
  bossName: HTMLSpanElement;
  bossFill: HTMLElement;
  bossMarks: HTMLElement;
  headline: HTMLElement;
  headlineText: HTMLSpanElement;
  headlineSub: HTMLSpanElement;
  warning: HTMLElement;
  warningText: HTMLSpanElement;
  callout: HTMLElement;
  calloutText: HTMLSpanElement;
  use: HTMLElement;
  useRow: HTMLElement;
  useText: HTMLSpanElement;
  useFill: HTMLElement;
  chargeRow: HTMLElement;
  chargeText: HTMLSpanElement;
  chargeFill: HTMLElement;
  radar: RadarGauge;
  gauge: FrontGaugeView;
  infantryBox: HTMLElement; // the living infantry and the reserve, under the gauge's foot (SB-2320)
  infantryAlive: HTMLSpanElement; // the living count, red while it is short of the front sector's need
  infantryReserve: HTMLSpanElement;
  infantryShort: HTMLSpanElement; // "N more to secure", or empty while the line has enough
  popBox: HTMLElement;
  popText: HTMLSpanElement;
  pop: FallPop; // the view's own state: the losses and how long the pop still shows (SB-2272)
  allyPop: AllyPop; // the view's own state: the fallen ally's kit and how long its pop still shows (SB-2323)
  last: HudLast;
}

function span(text: string, size: number, color: string = HUD_COLOR.text): HTMLSpanElement {
  const node = document.createElement('span');
  node.textContent = text;
  node.style.fontSize = `${size}px`;
  node.style.color = color;
  return node;
}

function place(parent: HTMLElement, css: string, id: string): HTMLElement {
  const node = document.createElement('div');
  node.dataset.hud = id;
  node.style.cssText = `position:absolute;box-sizing:border-box;${css}`;
  parent.appendChild(node);
  return node;
}

// The enemy's health: a panel whose fill is `ratio` (0-1) wide.
function healthBar(height: number = PLAY_HUD_TEXT.enemy.bar): { box: HTMLElement; fill: HTMLElement } {
  const box = document.createElement('div');
  box.style.cssText =
    `position:relative;background:${HUD_COLOR.panel};width:100%;` + `height:${height}px;margin-top:2px;`;
  const fill = document.createElement('div');
  fill.style.cssText = `position:absolute;left:0;top:0;bottom:0;width:100%;background:${HUD_COLOR.bar};`;
  box.appendChild(fill);
  return { box, fill };
}

// The bar under the use prompt and the charge's fuse: a thin fill on the panel.
function useBar(color: string): { box: HTMLElement; fill: HTMLElement } {
  const box = document.createElement('div');
  box.style.cssText = `position:relative;background:${HUD_COLOR.panel};width:100%;height:${PLAY_HUD_TEXT.use.bar}px;`;
  const fill = document.createElement('div');
  fill.style.cssText = `position:absolute;left:0;top:0;bottom:0;width:0%;background:${color};`;
  box.appendChild(fill);
  return { box, fill };
}

// Puts the aim mark at the cursor's normalized point (null at the centre).
export function placeReticle(hud: PlayHud, cursor: { x: number; y: number } | null): void {
  hud.cursor = cursor;
  positionMarks(hud);
}

function positionMarks(hud: PlayHud): void {
  hud.marks.setPosition(ndcToScreen(hud.cursor ?? { x: 0, y: 0 }, window.innerWidth, window.innerHeight));
}

function freshLast(): HudLast {
  return {
    objective: null,
    optional: null,
    radio: null,
    enemy: null,
    enemyRatio: null,
    enemyHidden: null,
    bossShown: null,
    bossName: null,
    bossRatio: null,
    bossMarks: null,
    headline: null,
    headlineSub: null,
    callout: null,
    warning: undefined,
    use: null,
    charge: null,
    gaugeShown: null,
    gaugeFills: null,
    gaugeFront: null,
    gaugeMech: null,
    gaugeIsolation: null,
    infantry: null,
    pop: null,
  };
}

// The front gauge's height (px) for a window of this height: written for baseHeight, scaled the way the aim circle's
// radius follows the window (hudParts.ringRadius).
function gaugeHeight(height: number): number {
  return Math.round((GAUGE_TUNE.height * height) / GAUGE_TUNE.baseHeight);
}

// Lays the HUD's parts out for the window's size and returns what drawHud writes into. Called again when the window's
// height changes; the root stays and the cursor's point is put back after the rebuild.
function layOut(root: HTMLElement, cursor: { x: number; y: number } | null = null): PlayHud {
  root.replaceChildren();
  root.style.setProperty('--ring', `${ringRadius(window.innerHeight)}px`);
  const spec = PLAY_HUD_PLACES;

  const marks = reticleMarks(HUD_RING_TUNE.reticle, HUD_RETICLE_MARK);
  marks.sub.dataset.hud = 'sub';

  const objective = place(root, spec.objective.css, 'objective');
  const objectiveValue = span('', PLAY_HUD_TEXT.objective.value);
  objective.append(span(t('hud.objective'), PLAY_HUD_TEXT.objective.label, HUD_COLOR.amber), objectiveValue);
  objective.hidden = true;

  const optional = place(root, spec.optional.css, 'optional');
  const optionalValue = span('', PLAY_HUD_TEXT.optional.value);
  optional.append(span(t('hud.optional'), PLAY_HUD_TEXT.optional.label, HUD_COLOR.amber), optionalValue);
  optional.hidden = true;

  const radio = place(root, spec.radio.css, 'radio');
  radio.style.background = HUD_COLOR.panel;
  const radioValue = span('', PLAY_HUD_TEXT.radio.value);
  radio.append(span(t('hud.radio'), PLAY_HUD_TEXT.radio.label), radioValue);
  radio.hidden = true;

  const enemy = place(root, spec.enemy.css, 'enemy');
  const enemyName = span('', PLAY_HUD_TEXT.enemy.name);
  const enemyBar = healthBar();
  enemy.append(enemyName, enemyBar.box);
  enemy.hidden = true;

  // The mid boss's gauge (SB-2342): a long bar at the top centre with the name on its left and a line at each stage's
  // place. The name hangs outside the bar's own width, so the bar stays the width BOSS_BAR_TUNE gives it.
  const boss = place(root, spec.boss.css, 'boss');
  boss.style.height = `${BOSS_BAR_TUNE.height}px`;
  const bossName = span('', PLAY_HUD_TEXT.boss.name);
  bossName.style.cssText =
    `position:absolute;right:calc(100% + ${BOSS_BAR_TUNE.nameGap}px);top:50%;` +
    `transform:translateY(-50%);white-space:nowrap;`;
  const bossBar = healthBar(BOSS_BAR_TUNE.height);
  bossBar.box.style.marginTop = '0';
  bossBar.fill.style.background = HUD_COLOR.warn;
  const bossMarks = document.createElement('div');
  bossMarks.dataset.hud = 'bossMarks';
  bossMarks.style.cssText = 'position:absolute;inset:0';
  bossBar.box.appendChild(bossMarks);
  boss.append(bossName, bossBar.box);
  boss.hidden = true;

  // The short heading a milestone puts up for a moment (SB-2010), above the aim circle and below the enemy's health. A
  // secured sector adds a small second line under it with the time the push took (SB-2310).
  const headline = place(root, spec.headline.css, 'headline');
  const headlineText = span('', PLAY_HUD_TEXT.headline.text, HUD_COLOR.amber);
  const headlineSub = span('', PLAY_HUD_TEXT.headline.sub, HUD_COLOR.text);
  headlineSub.style.display = 'none';
  headline.append(headlineText, headlineSub);
  headline.hidden = true;

  const warning = place(root, spec.warning.css, 'warning');
  const warningText = span('', PLAY_HUD_TEXT.warning.text, HUD_COLOR.warn);
  warning.appendChild(warningText);
  warning.hidden = true;

  const callout = place(root, spec.callout.css, 'callout');
  const calloutText = span('', PLAY_HUD_TEXT.callout.text, HUD_COLOR.amber);
  callout.appendChild(calloutText);
  callout.hidden = true;

  // One place below the aim circle: the use prompt with the hold's progress, or the planted charge's fuse. Both rows sit
  // in the same element and only one shows. On a keyboard the prompt says how to plant (SB-2017); on touch there is no F
  // key, so it keeps the button's name and the button itself lights up (app/play.ts).
  const use = place(root, spec.use.css, 'use');
  const useRow = document.createElement('div');
  const useText = span(t(isTouch ? 'hud.use' : 'hud.plant'), PLAY_HUD_TEXT.use.text, HUD_COLOR.amber);
  const useMeter = useBar(HUD_COLOR.bar);
  useRow.append(useText, useMeter.box);
  const chargeRow = document.createElement('div');
  chargeRow.hidden = true;
  const chargeText = span('', PLAY_HUD_TEXT.use.text, HUD_COLOR.warn);
  const chargeMeter = useBar(HUD_COLOR.warn);
  chargeRow.append(chargeText, chargeMeter.box);
  use.append(useRow, chargeRow);
  use.hidden = true;

  const radarNode = place(root, spec.radar.css, 'radar');
  const radar = roundRadar(RADAR_SIZE, RADAR_SIZE);
  radarNode.appendChild(radar.root);

  // The front gauge (SB-2270, SB-2281): a vertical line at the right edge, the sea at its foot and the magazine at its
  // head.
  // Its height follows the window's, as the aim circle's radius does; `layOut` runs again when the height changes.
  const gaugeBox = place(root, spec.gauge.css, 'gauge');
  gaugeBox.style.height = `${gaugeHeight(window.innerHeight)}px`;
  gaugeBox.style.background = HUD_COLOR.panel;
  gaugeBox.style.boxShadow = `0 0 0 1px ${HUD_COLOR.markShadow}`;
  gaugeBox.hidden = true;
  const gaugeFills = document.createElement('div');
  gaugeFills.style.cssText = 'position:absolute;inset:0;overflow:hidden';
  const gaugeBoundaries = document.createElement('div');
  gaugeBoundaries.style.cssText = 'position:absolute;inset:0';
  const gaugeFront = document.createElement('div');
  gaugeFront.style.cssText =
    `position:absolute;left:${-GAUGE_TUNE.edgeOverhang}px;right:${-GAUGE_TUNE.edgeOverhang}px;` +
    `height:${GAUGE_TUNE.frontThickness}px;` +
    `background:${HUD_COLOR.bar};box-shadow:0 0 0 1px ${HUD_COLOR.markShadow};`;
  const gaugeMech = document.createElement('div');
  gaugeMech.style.cssText =
    `position:absolute;left:50%;width:${GAUGE_TUNE.mechSize}px;height:${GAUGE_TUNE.mechSize}px;` +
    `margin-left:${-GAUGE_TUNE.mechSize / 2}px;` +
    `transform:rotate(45deg);background:${HUD_COLOR.text};box-shadow:0 0 0 1px ${HUD_COLOR.markShadow};`;
  gaugeBox.append(gaugeFills, gaugeBoundaries, gaugeFront, gaugeMech);

  // The living infantry and the reserve (SB-2320): beside the gauge's foot, on its left, the line's foot on the gauge's
  // foot. The living count turns red while the front sector is short of its need.
  const gaugeFoot = GAUGE_TOP + gaugeHeight(window.innerHeight);
  const infantryBox = place(root, spec.infantry.css, 'infantry');
  infantryBox.style.top = `${gaugeFoot - INFANTRY_LINE}px`;
  const infantryAlive = span('', PLAY_HUD_TEXT.infantry.text);
  const infantryReserve = span('', PLAY_HUD_TEXT.infantry.text);
  const infantryShort = span('', PLAY_HUD_TEXT.infantry.text, HUD_COLOR.warn);
  infantryBox.append(
    span(`${t('hud.infantry')} `, PLAY_HUD_TEXT.infantry.text),
    infantryAlive,
    span(` / ${t('hud.reserve')} `, PLAY_HUD_TEXT.infantry.text),
    infantryReserve,
    infantryShort,
  );
  infantryBox.hidden = true;

  // The infantry loss pop (SB-2272): under the gauge's foot, at the right edge, right-aligned with the gauge.
  const popBox = place(root, spec.pop.css, 'pop');
  popBox.style.top = `${gaugeFoot + FEEDBACK_TUNE.popGap}px`;
  const popText = span('', PLAY_HUD_TEXT.pop.text, HUD_COLOR.amber);
  popBox.appendChild(popText);
  popBox.hidden = true;

  const reticleBox = place(root, spec.reticle.css, 'reticle');
  reticleBox.appendChild(marks.root);

  const lock = lockFrame();
  root.appendChild(lock.root);

  return {
    root,
    height: window.innerHeight,
    marks,
    cursor,
    objective,
    objectiveValue,
    optional,
    optionalValue,
    radio,
    radioValue,
    lock,
    enemy,
    enemyName,
    enemyFill: enemyBar.fill,
    boss,
    bossName,
    bossFill: bossBar.fill,
    bossMarks,
    headline,
    headlineText,
    headlineSub,
    warning,
    warningText,
    callout,
    calloutText,
    use,
    useRow,
    useText,
    useFill: useMeter.fill,
    chargeRow,
    chargeText,
    chargeFill: chargeMeter.fill,
    radar,
    gauge: { box: gaugeBox, fills: gaugeFills, boundaries: gaugeBoundaries, front: gaugeFront, mech: gaugeMech },
    infantryBox,
    infantryAlive,
    infantryReserve,
    infantryShort,
    popBox,
    popText,
    pop: { left: 0, count: 0 },
    allyPop: { left: 0, kit: null },
    last: freshLast(),
  };
}

// Builds the sortie's HUD into `parent` (the page's body) and returns it. The root's id is #sbPlayHud.
export function buildPlayHud(parent: HTMLElement): PlayHud {
  const root = document.createElement('div');
  root.id = 'sbPlayHud';
  root.style.cssText =
    'position:fixed;inset:0;pointer-events:none;z-index:5;line-height:1.2;box-sizing:border-box;' +
    'white-space:nowrap;text-shadow:0 1px 4px rgba(0,0,0,.8)';
  parent.appendChild(root);
  const hud = layOut(root);
  positionMarks(hud);
  return hud;
}

// " 1/2" for a counted objective, with its label before the numbers when it has one, and nothing for one that is not
// counted.
function countText(count: { done: number; total: number; label?: string } | null): string {
  if (count === null) return '';
  const label = count.label === undefined ? '' : ` ${t(count.label)}`;
  return `${label} ${count.done}/${count.total}`;
}

// Counts this frame's losses into the pop under the front gauge and runs its seconds down (SB-2272). A new loss resets
// the seconds and adds to the count, so a burst of deaths reads as one longer "x N"; the count goes to 0 only after the
// pop has gone. An ally's loss takes the place over the infantry's for its own seconds (SB-2323): the infantry's losses
// are counted in the meantime but stay back until it has gone, so the two never share the spot. `hidden` (a cutscene, or
// a ground with no front) clears them, so nothing is left for later.
export function stepFallPop(
  hud: PlayHud,
  fells: number,
  dt: number,
  hidden = false,
  ally: AllyKit | null = null,
): void {
  if (hidden) {
    hud.pop.left = 0;
    hud.pop.count = 0;
    hud.allyPop.left = 0;
    hud.allyPop.kit = null;
    return;
  }
  if (fells > 0) hud.pop.count += fells;

  if (ally !== null) {
    hud.allyPop.kit = ally;
    hud.allyPop.left = FEEDBACK_TUNE.allyPopSec;
  }
  if (hud.allyPop.left > 0) {
    hud.allyPop.left = Math.max(0, hud.allyPop.left - Math.max(0, dt));
    if (hud.allyPop.left > 0) return;
    hud.allyPop.kit = null;
    // the ally's pop has gone: the losses it held back come up for their own seconds
    if (hud.pop.count > 0) hud.pop.left = FEEDBACK_TUNE.popSec;
    return;
  }

  if (fells > 0) {
    hud.pop.left = FEEDBACK_TUNE.popSec;
    return;
  }
  if (hud.pop.left <= 0) return;
  hud.pop.left = Math.max(0, hud.pop.left - Math.max(0, dt));
  if (hud.pop.left <= 0) hud.pop.count = 0;
}

// Writes one frame of the HUD. Only the values that changed are written; the radar's marks and the lock frame are put
// down every frame. `lock` is the lock target's rectangle on the screen (engine render/camera.ts screenRect), null for none.
// `glow` is the aim mark's armour flash after a hit (0-1) and `time` the game's clock, which drives an empty gauge's
// blink.
export function drawHud(hud: PlayHud, model: HudModel, lock: ScreenRect | null, glow = 0, time = 0): void {
  // the aim mark sits on the window's size, so a new height lays the parts out again
  if (window.innerHeight !== hud.height) {
    const pop = hud.pop;
    const allyPop = hud.allyPop;
    Object.assign(hud, layOut(hud.root, hud.cursor));
    hud.pop = pop;
    hud.allyPop = allyPop;
  }
  positionMarks(hud);
  const last = hud.last;

  const reticle = HUD_RING_TUNE.reticle;
  hud.marks.set({
    armor: model.armor,
    boost: model.boost,
    sub: model.sub.ammo,
    subMax: model.sub.max,
    subTier: ammoTier(model.sub.ammo, model.sub.max, reticle.ammo.warnShare),
    locked: lock !== null,
    glow,
    blink: ammoBlink(time, reticle.ammo.blinkHz, reticle.ammo.blinkMin),
  });

  const objective =
    model.objective === null
      ? ''
      : ` ${t(model.objective.key, model.objective.time === undefined ? undefined : { time: model.objective.time })}${countText(model.objective.count)}`;
  if (last.objective !== objective) {
    hud.objective.hidden = model.objective === null;
    hud.objectiveValue.textContent = objective;
    last.objective = objective;
  }

  const optional = model.optional === null ? '' : ` ${t(model.optional.key)} ${Math.round(model.optional.distance)}m`;
  if (last.optional !== optional) {
    hud.optional.hidden = model.optional === null;
    hud.optionalValue.textContent = optional;
    last.optional = optional;
  }

  const radio =
    model.radio === null
      ? ''
      : ` ${t(model.radio, model.radioSector === null ? undefined : { sector: t(`sector.${model.radioSector}`) })}`;
  if (last.radio !== radio) {
    hud.radio.hidden = model.radio === null;
    hud.radioValue.textContent = radio;
    last.radio = radio;
  }

  // The mid boss's own gauge carries its health, so the small enemy bar does not show the same bar twice (SB-2342).
  const enemy = model.boss !== null && model.enemy?.kind === 'warden' ? null : model.enemy;
  if (!enemy) {
    if (last.enemyHidden !== true) {
      hud.enemy.hidden = true;
      last.enemyHidden = true;
    }
  } else {
    if (last.enemyHidden !== false) {
      hud.enemy.hidden = false;
      last.enemyHidden = false;
    }
    if (last.enemy !== enemy.kind) {
      hud.enemyName.textContent = t(`target.${enemy.kind}`);
      last.enemy = enemy.kind;
    }
    if (last.enemyRatio !== enemy.ratio) {
      hud.enemyFill.style.width = `${Math.max(0, Math.min(1, enemy.ratio)) * 100}%`;
      last.enemyRatio = enemy.ratio;
    }
  }

  drawBoss(hud, model.boss);

  const headline =
    model.headline === null
      ? ''
      : t(model.headline, model.headlineSector === null ? undefined : { sector: t(`sector.${model.headlineSector}`) });
  if (last.headline !== headline) {
    hud.headline.hidden = model.headline === null;
    hud.headlineText.textContent = headline;
    last.headline = headline;
  }
  const headlineSub = model.headlineSub ?? '';
  if (last.headlineSub !== headlineSub) {
    hud.headlineSub.textContent = headlineSub;
    hud.headlineSub.style.display = headlineSub === '' ? 'none' : 'block';
    last.headlineSub = headlineSub;
  }

  if (last.callout !== model.callout) {
    hud.callout.hidden = model.callout === null;
    if (model.callout !== null) hud.calloutText.textContent = t(model.callout);
    last.callout = model.callout;
  }

  if (last.warning !== model.warning) {
    hud.warning.hidden = model.warning === null;
    if (model.warning !== null) hud.warningText.textContent = t(`hud.warn.${model.warning}`);
    last.warning = model.warning;
  }

  const useProgress = model.use === null ? null : Math.max(0, Math.min(1, model.use.progress));
  if (last.use !== useProgress) {
    if (useProgress !== null) hud.useFill.style.width = `${useProgress * 100}%`;
    last.use = useProgress;
  }
  const charge = model.charge;
  const chargeText = charge === null ? null : `${t('hud.charge')} ${String(Math.max(0, charge.left).toFixed(1))}`;
  if (last.charge !== chargeText) {
    if (charge !== null && chargeText !== null) {
      hud.chargeText.textContent = chargeText;
      hud.chargeFill.style.width = `${Math.max(0, Math.min(1, charge.total > 0 ? charge.left / charge.total : 0)) * 100}%`;
    }
    last.charge = chargeText;
  }
  // one row at a time: a burning charge takes the place over the use prompt
  const showCharge = chargeText !== null;
  const showUse = !showCharge && useProgress !== null;
  if (hud.useRow.hidden === showUse) hud.useRow.hidden = !showUse;
  if (hud.chargeRow.hidden === showCharge) hud.chargeRow.hidden = !showCharge;
  const useVisible = showUse || showCharge;
  if (hud.use.hidden === useVisible) hud.use.hidden = !useVisible;

  drawFrontGauge(hud, model.gauge);
  drawInfantry(hud, model.infantry);

  const allyPop = hud.allyPop.left > 0 && hud.allyPop.kit !== null ? t(`hud.allyDown.${hud.allyPop.kit}`) : '';
  const pop =
    allyPop !== ''
      ? allyPop
      : hud.pop.left > 0
        ? `${t('hud.infantryFall')}${hud.pop.count > 1 ? ` ×${hud.pop.count}` : ''}`
        : '';
  if (last.pop !== pop) {
    hud.popBox.hidden = pop === '';
    if (pop !== '') {
      hud.popText.textContent = pop;
      hud.popText.style.color = allyPop !== '' ? HUD_COLOR.warn : HUD_COLOR.amber;
    }
    last.pop = pop;
  }

  hud.lock.set(lock);
  hud.radar.set(
    model.radar.map(mark => ({
      kind: mark.kind === 'blast' ? 'blast' : RADAR_MARK[mark.kind],
      angle: mark.angle,
      dist: mark.dist,
    })),
    model.front,
  );
}

// Writes the mid boss's gauge (SB-2342): shown once it is out through its fall, hidden after it blows. The bar follows
// its health, and the stage boundaries are rebuilt only when their places change.
function drawBoss(hud: PlayHud, boss: HudModel['boss']): void {
  const last = hud.last;
  const shown = boss !== null;
  if (last.bossShown !== shown) {
    hud.boss.hidden = !shown;
    last.bossShown = shown;
  }
  if (boss === null) return;
  if (last.bossName !== boss.name) {
    hud.bossName.textContent = t(boss.name);
    last.bossName = boss.name;
  }
  if (last.bossRatio !== boss.ratio) {
    hud.bossFill.style.width = `${Math.max(0, Math.min(1, boss.ratio)) * 100}%`;
    last.bossRatio = boss.ratio;
  }
  const marks = boss.marks.map(mark => mark.toFixed(4)).join('|');
  if (last.bossMarks !== marks) {
    last.bossMarks = marks;
    hud.bossMarks.replaceChildren();
    for (const at of boss.marks) {
      const node = document.createElement('div');
      node.dataset.bossMark = '';
      node.style.cssText =
        `position:absolute;top:0;bottom:0;left:calc(${at * 100}% - ${BOSS_BAR_TUNE.markWidth / 2}px);` +
        `width:${BOSS_BAR_TUNE.markWidth}px;background:${HUD_COLOR.text};` +
        `box-shadow:0 0 0 1px ${HUD_COLOR.markShadow};`;
      hud.bossMarks.appendChild(node);
    }
  }
}

// Writes the infantry line's numbers (SB-2320): "Infantry 12 / Reserve 18" under the gauge, the living count red and "N
// more to secure" added while the front sector is short of its need. With no sectors (the plaza) it is hidden.
function drawInfantry(hud: PlayHud, infantry: HudModel['infantry']): void {
  const last = hud.last;
  const key = infantry === null ? null : `${infantry.alive}|${infantry.reserve}|${infantry.short}`;
  if (last.infantry === key) return;
  last.infantry = key;
  hud.infantryBox.hidden = infantry === null;
  if (infantry === null) return;
  hud.infantryAlive.textContent = String(infantry.alive);
  hud.infantryReserve.textContent = String(infantry.reserve);
  const short = infantry.short;
  hud.infantryAlive.style.color = short > 0 ? HUD_COLOR.warn : HUD_COLOR.text;
  hud.infantryShort.textContent = short > 0 ? ` ${t('hud.needShort', { count: short })}` : '';
}

// Writes the front gauge (SB-2270). A null gauge (the plaza, where the sectors do not run) hides it. The sectors' fills
// and the boundaries are rebuilt only when a sector's state changes; the two marks move by their place on the gauge, and
// the mech's shade changes only when it crosses a gap.
function drawFrontGauge(hud: PlayHud, gauge: HudModel['gauge']): void {
  const last = hud.last;
  const shown = gauge !== null;
  if (last.gaugeShown !== shown) {
    hud.gauge.box.hidden = !shown;
    last.gaugeShown = shown;
  }
  if (gauge === null) return;

  const fillsKey = gauge.fills
    .map(fill => `${fill.from.toFixed(4)}:${fill.to.toFixed(4)}:${fill.fill}:${fill.flash ? 1 : 0}`)
    .join('|');
  if (last.gaugeFills !== fillsKey) {
    last.gaugeFills = fillsKey;
    hud.gauge.fills.replaceChildren();
    for (const fill of gauge.fills) {
      const node = document.createElement('div');
      node.style.cssText =
        `position:absolute;left:0;right:0;bottom:${fill.from * 100}%;` +
        `height:${(fill.to - fill.from) * 100}%;background:${GAUGE_FILL_COLOR[fill.fill]};` +
        (fill.flash ? `box-shadow:inset 0 0 ${GAUGE_FLASH_GLOW_PX}px ${HUD_COLOR.text};` : '');
      hud.gauge.fills.appendChild(node);
    }
    hud.gauge.boundaries.replaceChildren();
    for (const at of gauge.marks) {
      const node = document.createElement('div');
      node.style.cssText =
        `position:absolute;left:${-GAUGE_TUNE.edgeOverhang}px;right:${-GAUGE_TUNE.edgeOverhang}px;` +
        `bottom:calc(${at * 100}% - ${GAUGE_TUNE.boundaryThickness / 2}px);` +
        `height:${GAUGE_TUNE.boundaryThickness}px;background:${HUD_COLOR.gaugeBoundary};`;
      hud.gauge.boundaries.appendChild(node);
    }
  }

  if (last.gaugeFront !== gauge.front) {
    last.gaugeFront = gauge.front;
    hud.gauge.front.style.bottom = `calc(${gauge.front * 100}% - ${GAUGE_TUNE.frontThickness / 2}px)`;
  }
  if (last.gaugeMech !== gauge.mech) {
    last.gaugeMech = gauge.mech;
    hud.gauge.mech.style.bottom = `calc(${gauge.mech * 100}% - ${GAUGE_TUNE.mechSize / 2}px)`;
  }
  if (last.gaugeIsolation !== gauge.isolation) {
    last.gaugeIsolation = gauge.isolation;
    hud.gauge.mech.style.background = GAUGE_MECH_COLOR[gauge.isolation];
    // isolated: a bright rim, so the red reads over the dark red of the enemy's land
    hud.gauge.mech.style.boxShadow =
      gauge.isolation === 'isolated'
        ? `0 0 0 1px ${HUD_COLOR.text}, 0 0 0 2px ${HUD_COLOR.markShadow}`
        : `0 0 0 1px ${HUD_COLOR.markShadow}`;
  }
}

// Takes the HUD out of the page.
export function removeHud(hud: PlayHud): void {
  hud.root.remove();
}
