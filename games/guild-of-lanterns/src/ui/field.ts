// The battle stage: one canvas draws the battlefield's background and the enemies as pixel-art pictures; a thin DOM
// layer carries the enemy hit areas; the shared overlay draws lines, damage numbers and effect words over the whole
// fight screen. It only reads the battle's state and events; the battle's clock stays in logic/battle.ts.
import { t } from '@engine/core/index.ts';
import {
  BATTLE_BACKDROPS,
  ELEMENT_VIEW,
  STAGE_VIEW,
  VIEW_TUNE,
  type BattleBackdrop,
  type BattleBackdropId,
} from '../data/view.ts';
import type { BattleEvent, BattleEventTarget, BattleRun, Combatant } from '../logic/battle.ts';
import { elementMatchups, elementOfAction } from '../logic/elements.ts';
import { reachHolds } from '../logic/reach.ts';
import type { Element, EnemyKind, Row } from '../data/types.ts';
import { drawMonster, drawSpark, foeImage, foeReady, MONSTER_SCALE } from './monsters.ts';
import bgYard from '../../assets/backdrops/bg-yard.png';
import bgForest from '../../assets/backdrops/bg-forest.png';
import bgHighland from '../../assets/backdrops/bg-highland.png';
import bgCrypt from '../../assets/backdrops/bg-crypt.png';
import bgStorm from '../../assets/backdrops/bg-storm.png';
import bgCave from '../../assets/backdrops/bg-cave.png';

// One pixel-art picture per battlefield, loaded through Vite. Everything here is provisional (仮).
const BACKDROP_SOURCES: Record<BattleBackdropId, string> = {
  yard: bgYard,
  forest: bgForest,
  highland: bgHighland,
  crypt: bgCrypt,
  storm: bgStorm,
  cave: bgCave,
};

export function backdropSourceUrl(id: BattleBackdropId): string {
  return BACKDROP_SOURCES[id];
}

// One picture per battlefield, made the first time the stage asks for it and then reused.
const backdropImages = new Map<BattleBackdropId, HTMLImageElement>();

export function backdropImage(id: BattleBackdropId): HTMLImageElement {
  let image = backdropImages.get(id);
  if (!image) {
    image = new Image();
    image.src = BACKDROP_SOURCES[id];
    backdropImages.set(id, image);
  }
  return image;
}

export function backdropReady(id: BattleBackdropId): boolean {
  const image = backdropImages.get(id);
  return !!image && image.complete && image.naturalWidth > 0;
}

interface EnemyView {
  root: HTMLElement;
  x: number;
  groundY: number;
  height: number;
  plateWidth: number;
  plateAbove: boolean; // the name plate sits above the picture so it clears a front enemy's head
  lift: number; // the height drawn now, eased between the air and the ground
  liftFrom: number;
  liftTarget: number; // where the lift is heading: the air lift while airborne, else 0
  liftAt: number; // when the last rise or fall started (ms)
  shownLift: number; // the rounded lift last written to the hit area for the test hooks
  row: Row;
  rule: number | null;
  flashUntil: number;
  downAt: number | null;
  wasAlive: boolean;
}

interface Spark {
  x: number;
  y: number;
  r: number;
  color: string;
  start: number;
}

interface Point {
  x: number;
  y: number;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

// The page owns the name of a character (it counts the two swordsmen); the field only draws it.
export type FieldLabel = (unit: Combatant, run: BattleRun) => string;

// The page draws the ally cards, so the field asks it where each ally is. The overlay spans the fight screen, so a line
// can run from a member card below the stage to an enemy in it.
export interface FieldHooks {
  overlay: HTMLElement;
  allyRoot: (id: string) => HTMLElement | null;
  backdrop?: () => BattleBackdropId;
}

export class BattleField {
  private readonly root: HTMLElement;
  private readonly label: FieldLabel;
  private readonly overlay: HTMLElement;
  private readonly allyRoot: (id: string) => HTMLElement | null;
  private readonly backdropChoice: () => BattleBackdropId;
  private readonly units = new Map<string, EnemyView>();
  private readonly combatants = new Map<string, Combatant>();
  private readonly castLines = new Map<string, HTMLElement>();
  private readonly tauntLines = new Map<string, HTMLElement>();
  private readonly sparks: Spark[] = [];
  private readonly watchedFoes = new Set<EnemyKind>();
  private readonly watchedBackdrops = new Set<BattleBackdropId>();
  private selectedId: string | null = null;
  private run: BattleRun | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private background: HTMLCanvasElement | null = null;
  private backgroundKey = '';
  private backdropId: BattleBackdropId = 'yard';
  private observer: ResizeObserver | null = null;
  private frame = 0;
  private shakeUntil = 0;
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;

  constructor(root: HTMLElement, label: FieldLabel, hooks: FieldHooks) {
    this.root = root;
    this.label = label;
    this.overlay = hooks.overlay;
    this.allyRoot = hooks.allyRoot;
    this.backdropChoice = hooks.backdrop ?? (() => 'yard');
  }

  clear(): void {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.observer?.disconnect();
    this.observer = null;
    this.units.clear();
    this.combatants.clear();
    this.castLines.clear();
    this.tauntLines.clear();
    this.sparks.length = 0;
    this.selectedId = null;
    this.run = null;
    this.canvas = null;
    this.ctx = null;
    this.background = null;
    this.backgroundKey = '';
    this.cssW = 0;
    this.cssH = 0;
    this.root.replaceChildren();
    this.overlay.replaceChildren();
  }

  render(run: BattleRun): void {
    this.clear();
    this.run = run;
    this.backdropId = this.backdropChoice();
    const canvas = document.createElement('canvas');
    canvas.className = 'stage-canvas';
    canvas.dataset.backdrop = this.backdropId;
    const layer = document.createElement('div');
    layer.className = 'stage-units';
    this.root.append(canvas, layer);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    for (const unit of run.enemies) {
      this.combatants.set(unit.id, unit);
      const node = document.createElement('div');
      node.className = 'field-unit enemy stage-enemy';
      node.dataset.id = unit.id;
      node.dataset.side = 'enemy';
      if (unit.enemyKind) node.dataset.kind = unit.enemyKind;
      node.addEventListener('click', () => this.toggleSelect(unit.id));
      layer.append(node);
      this.units.set(unit.id, {
        root: node,
        x: 0,
        groundY: 0,
        height: 0,
        plateWidth: STAGE_VIEW.plateMinWidth,
        plateAbove: false,
        lift: 0,
        liftFrom: 0,
        liftTarget: 0,
        liftAt: 0,
        shownLift: -1,
        row: unit.row,
        rule: null,
        flashUntil: 0,
        downAt: unit.alive ? null : performance.now(),
        wasAlive: unit.alive,
      });
    }
    for (const unit of run.allies) this.combatants.set(unit.id, unit);
    this.observe();
    this.resizeCanvas();
    this.layoutEnemies();
    this.update(run);
  }

  update(run: BattleRun): void {
    this.run = run;
    let relayout = false;
    for (const unit of run.enemies) {
      this.combatants.set(unit.id, unit);
      const view = this.units.get(unit.id);
      if (!view) continue;
      if (!unit.alive && view.wasAlive) view.downAt = performance.now();
      if (!unit.alive && view.downAt !== null) this.ensureAnimation();
      view.wasAlive = unit.alive;
      const air = unit.traits.includes('flying') && unit.airborne;
      const airText = air ? 'true' : 'false';
      if (view.root.dataset.airborne !== airText) view.root.dataset.airborne = airText;
      this.setLiftTarget(view, air);
      if (view.row !== unit.row) {
        view.row = unit.row;
        relayout = true;
      }
    }
    for (const unit of run.allies) this.combatants.set(unit.id, unit);
    if (relayout) this.layoutEnemies();
    this.updateCastLines(run);
    this.updateTauntLines(run);
    this.draw(performance.now());
  }

  // Show the events of one step. `animate` is false for the instant run and the hundred, which draw the final state
  // only; the rule number is still kept beside the character.
  play(run: BattleRun, animate: boolean): void {
    for (const event of run.events) {
      this.setRuleBadge(event.actorId, event.rule);
      if (!animate) continue;
      this.playEvent(event);
    }
    if (animate) this.ensureAnimation();
  }

  toggleSelect(id: string): void {
    this.selectedId = this.selectedId === id ? null : id;
    this.highlight();
  }

  isSelected(id: string): boolean {
    return this.selectedId === id;
  }

  private playEvent(event: BattleEvent): void {
    const actor = this.combatants.get(event.actorId);
    const actorView = this.units.get(event.actorId);
    const actorPoint = this.pointOf(event.actorId);
    if (!actorPoint) return;
    if (event.noMp) this.mark(actorPoint, t('battle.noMp'));
    if (event.action === 'pushFront') {
      if (actorView) this.mark(actorPoint, t('battle.pushMark'));
      else this.push(actorPoint);
      return;
    }
    if (event.action === 'trip') {
      this.pulse(event.actorId);
      const targetView = event.targets[0]?.id ?? null;
      if (targetView) {
        const point = this.pointOf(targetView);
        if (point) this.effectMark(point, t('battle.delayMark'), 'delay');
      }
      return;
    }
    if (
      event.action === 'guard' ||
      event.action === 'moveFront' ||
      event.action === 'moveBack' ||
      event.action === 'moveBlocked' ||
      event.action === 'coverFront' ||
      event.action === 'taunt' ||
      event.action === 'prayer' ||
      event.action === 'casting'
    ) {
      this.pulse(event.actorId);
      return;
    }
    if (!actor) return;
    const element = elementOfAction(event.action);
    const from = actorPoint;
    for (const target of event.targets) {
      const to = this.pointOf(target.id);
      if (!to) continue;
      if (event.action === 'heal' || event.action === 'mend') this.line('heal', from, to);
      else if (event.action === 'aoe' || event.action === 'enemyArea') this.shot('magic', from, to, element);
      else if (actor.attack === 'melee') {
        this.slash(from, to);
        if (actor.side === 'ally') this.lunge(this.allyRoot(actor.id), from, to);
      } else if (actor.attack === 'ranged') this.line('ranged', from, to);
      else this.shot('magic', from, to, element);
      this.floatNumber(target, to, element);
      if (target.damage > 0 && target.effect !== 'blocked') {
        this.hit(target.id, target.crit || target.effect === 'strong');
      }
      if (event.interrupted) {
        this.effectMark(to, t('battle.interruptMark'), 'interrupt');
        this.spark(target.id, VIEW_TUNE.interruptColor, 26);
      }
      if (event.aimMoved) this.effectMark(to, t('battle.aimMovedMark'), 'aim-moved');
    }
  }

  private observe(): void {
    if (typeof ResizeObserver === 'undefined') return;
    this.observer = new ResizeObserver(() => {
      this.resizeCanvas();
      this.layoutEnemies();
      this.draw(performance.now());
    });
    this.observer.observe(this.root);
  }

  private resizeCanvas(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const rect = this.root.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (w === this.cssW && h === this.cssH && canvas.width > 0) return;
    this.cssW = w;
    this.cssH = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(w * this.dpr));
    canvas.height = Math.max(1, Math.round(h * this.dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    this.background = null;
    this.backgroundKey = '';
  }

  private layoutEnemies(): void {
    const run = this.run;
    if (!run) return;
    const rows: Record<Row, Combatant[]> = { front: [], back: [] };
    for (const unit of run.enemies) rows[unit.row].push(unit);
    const frontFrame = this.rowFrame(rows.front.length, STAGE_VIEW.frontMargin, STAGE_VIEW.frontHeight);
    const backFrame = this.rowFrame(rows.back.length, STAGE_VIEW.backMargin, STAGE_VIEW.backHeight);
    const frontXs = this.rowCenters(rows.front.length, STAGE_VIEW.frontMargin, frontFrame.spacing);
    const backXs = this.backCenters(frontXs, frontFrame.spacing, rows.back.length);
    this.layoutRow(rows.front, STAGE_VIEW.frontY, frontFrame.spacing, frontFrame.base, frontXs);
    this.layoutRow(rows.back, STAGE_VIEW.backY, backFrame.spacing, backFrame.base, backXs);
    this.placePlates();
  }

  private rowFrame(count: number, margin: number, baseHeight: number): { spacing: number; base: number } {
    const usable = Math.max(1, this.cssW - margin * 2);
    const spacing = usable / Math.max(1, count);
    return { spacing, base: Math.min(baseHeight, spacing * STAGE_VIEW.spacingFill) };
  }

  private rowCenters(count: number, margin: number, spacing: number): number[] {
    return Array.from({ length: count }, (_, index) => margin + spacing * (index + 0.5));
  }

  // The back row takes the gaps of the front row: every slot sits half a front cell past a front body, so no back
  // enemy stands straight above one. Each back enemy snaps to the nearest free slot; a crowd larger than the gaps
  // falls back to its own even spacing, and the plates below take care of the rest.
  private backCenters(frontXs: readonly number[], frontSpacing: number, count: number): number[] {
    if (count === 0) return [];
    const usable = Math.max(1, this.cssW - STAGE_VIEW.backMargin * 2);
    const own = this.rowCenters(count, STAGE_VIEW.backMargin, usable / count);
    if (!frontXs.length) return own;
    const half = frontSpacing * STAGE_VIEW.backShift;
    const slots = [frontXs[0]! - half, ...frontXs.map(x => x + half)];
    const inset = STAGE_VIEW.plateMaxWidth / 2;
    if (count > slots.length) {
      // Too many for the front gaps: keep the row's own spacing. An odd count has one enemy at the row's middle,
      // so the whole row stops half a back cell past it; an even count holds no middle slot already.
      const shift = count % 2 === 1 ? (usable / count) * STAGE_VIEW.backShift : 0;
      return own.map(x => Math.min(this.cssW - inset, Math.max(inset, x + shift)));
    }
    const taken = new Set<number>();
    return own.map(x => {
      let best = 0;
      let bestDistance = Infinity;
      slots.forEach((slot, index) => {
        if (taken.has(index)) return;
        const distance = Math.abs(slot - x);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      });
      taken.add(best);
      return Math.min(this.cssW - inset, Math.max(inset, slots[best]!));
    });
  }

  private layoutRow(
    list: readonly Combatant[],
    yRatio: number,
    spacing: number,
    base: number,
    xs: readonly number[],
  ): void {
    if (!list.length) return;
    // Keep two plates of one row apart: the widest a plate may grow is the nearest gap between the row's bodies.
    const pitch = xs.length > 1 ? Math.min(...xs.slice(1).map((next, i) => next - (xs[i] ?? 0))) : spacing;
    list.forEach((unit, index) => {
      const view = this.units.get(unit.id);
      const kind = unit.enemyKind;
      if (!view || !kind) return;
      const x = xs[index] ?? 0;
      const groundY = this.cssH * yRatio;
      const height = base * MONSTER_SCALE[kind];
      const naturalWidth = Math.min(STAGE_VIEW.plateMaxWidth, height * 1.5);
      const plateWidth = Math.max(STAGE_VIEW.plateMinWidth, Math.min(naturalWidth, pitch - STAGE_VIEW.plateSideGap));
      const first = view.height === 0;
      view.x = x;
      view.groundY = groundY;
      view.height = height;
      view.plateWidth = plateWidth;
      this.setLiftTarget(view, unit.traits.includes('flying') && unit.airborne, first);
      this.watchFoe(kind);
      view.root.dataset.airborne = unit.traits.includes('flying') && unit.airborne ? 'true' : 'false';
      view.root.dataset.row = unit.row;
      view.root.dataset.artLeft = String(x - height / 2);
      view.root.dataset.artTop = String(groundY - height);
      view.root.dataset.artWidth = String(height);
      view.root.dataset.artHeight = String(height);
      view.root.style.left = `${x - plateWidth / 2}px`;
      view.root.style.width = `${plateWidth}px`;
    });
  }

  // A back plate that would cover a front enemy's head (the top half of its picture) moves above its own picture,
  // so the front face stays clear. Every plate also writes its rectangle for the tests, and its hit area grows to
  // reach a lifted plate.
  private placePlates(): void {
    const run = this.run;
    if (!run) return;
    const heads: Rect[] = [];
    for (const unit of run.enemies) {
      if (unit.row !== 'front' || !unit.alive) continue;
      const view = this.units.get(unit.id);
      if (!view) continue;
      const top = view.groundY - view.lift - view.height;
      heads.push({
        left: view.x - view.height / 2,
        top,
        right: view.x + view.height / 2,
        bottom: top + view.height * STAGE_VIEW.plateArtHeadRatio,
      });
    }
    const plateHeight = STAGE_VIEW.plateHeight;
    for (const unit of run.enemies) {
      const view = this.units.get(unit.id);
      if (!view) continue;
      const plateLeft = view.x - view.plateWidth / 2;
      const belowTop = view.groundY + STAGE_VIEW.plateGap;
      const aboveTop = view.groundY - view.lift - view.height - STAGE_VIEW.plateAboveGap - plateHeight;
      const art: Rect = {
        left: view.x - view.height / 2,
        top: view.groundY - view.lift - view.height,
        right: view.x + view.height / 2,
        bottom: view.groundY - view.lift,
      };
      const below: Rect = {
        left: plateLeft,
        top: belowTop,
        right: plateLeft + view.plateWidth,
        bottom: belowTop + plateHeight,
      };
      const above = unit.row === 'back' && heads.some(head => overlaps(below, head) || overlaps(art, head));
      view.plateAbove = above;
      const top = above ? aboveTop : belowTop;
      view.root.dataset.plateLeft = String(plateLeft);
      view.root.dataset.plateTop = String(top);
      view.root.dataset.plateWidth = String(view.plateWidth);
      view.root.dataset.plateHeight = String(plateHeight);
      view.root.dataset.plateAbove = above ? 'true' : 'false';
      // The hit area always reaches up to the air position, and to a lifted plate, so a click still lands.
      const maxLift = unit.traits.includes('flying') ? view.height * STAGE_VIEW.flyLift : 0;
      const lifted = above ? plateHeight + STAGE_VIEW.plateAboveGap : 0;
      view.root.style.top = `${view.groundY - view.height - maxLift - 6 - lifted}px`;
      view.root.style.height = `${view.height + maxLift + plateHeight + 12 + lifted}px`;
    }
  }

  // The pictures load after the stage appears; draw once more when one arrives. Each kind is watched only once.
  private watchFoe(kind: EnemyKind): void {
    const image = foeImage(kind);
    if (this.watchedFoes.has(kind)) return;
    this.watchedFoes.add(kind);
    image.addEventListener('load', () => this.draw(performance.now()), { once: true });
  }

  private draw(now: number): void {
    const ctx = this.ctx;
    const run = this.run;
    if (!ctx || !run || !this.canvas || this.cssW <= 0 || this.cssH <= 0) return;
    const w = this.cssW;
    const h = this.cssH;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let dx = 0;
    let dy = 0;
    if (now < this.shakeUntil) {
      const left = (this.shakeUntil - now) / (STAGE_VIEW.shakeSec * 1000);
      const amp = STAGE_VIEW.shakeAmp * Math.max(0, left);
      dx = Math.sin(now * 0.09) * amp;
      dy = Math.cos(now * 0.13) * amp * 0.6;
    }
    ctx.translate(dx, dy);
    this.drawBackground(ctx, w, h);
    this.drawEnemies(ctx, run, now);
    this.drawCasting(ctx, run);
    this.drawPlates(ctx, run);
    this.drawSparks(ctx, now);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const ready = backdropReady(this.backdropId);
    const key = `${this.backdropId}:${w}x${h}:${this.dpr}:${ready ? 'art' : 'code'}`;
    if (!this.background || this.backgroundKey !== key) {
      this.background = buildBackground(this.backdropId, w, h, this.dpr);
      this.backgroundKey = key;
    }
    // The picture loads after the stage appears; draw once more when it arrives. Each battlefield is watched once.
    if (!ready) this.watchBackdrop(this.backdropId);
    if (this.background) ctx.drawImage(this.background, 0, 0, w, h);
  }

  private watchBackdrop(id: BattleBackdropId): void {
    if (this.watchedBackdrops.has(id)) return;
    this.watchedBackdrops.add(id);
    backdropImage(id).addEventListener(
      'load',
      () => {
        this.background = null;
        this.backgroundKey = '';
        this.draw(performance.now());
      },
      { once: true },
    );
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, run: BattleRun, now: number): void {
    for (const row of ['back', 'front'] as const) {
      for (const unit of run.enemies) {
        if (unit.row !== row) continue;
        const view = this.units.get(unit.id);
        const kind = unit.enemyKind;
        if (!view || !kind) continue;
        this.advanceLift(view, now);
        const liftNow = Math.round(view.lift);
        if (view.shownLift !== liftNow) {
          view.shownLift = liftNow;
          view.root.dataset.lift = String(liftNow);
        }
        // Draw only with the picture in hand; until it loads the enemy is left out.
        if (!foeReady(kind)) {
          this.watchFoe(kind);
          continue;
        }
        const sink = view.downAt === null ? 0 : Math.min(1, (now - view.downAt) / (STAGE_VIEW.sinkSec * 1000));
        if (!unit.alive && sink >= 1) continue;
        const y = view.groundY - view.lift + (unit.alive ? 0 : sink * STAGE_VIEW.sinkDrop);
        // A flying enemy keeps its shadow on the ground while the body is up.
        if (unit.alive && unit.traits.includes('flying')) this.drawGroundShadow(ctx, view, row === 'back' ? 0.8 : 1);
        ctx.save();
        ctx.globalAlpha = (row === 'back' ? 0.9 : 1) * (unit.alive ? 1 : 1 - sink);
        ctx.translate(view.x, y);
        drawMonster(ctx, kind, view.height, now < view.flashUntil);
        ctx.restore();
        if (this.selectedId !== null || this.isReachable(unit.id)) this.drawReachRing(ctx, view, unit);
      }
    }
  }

  private drawGroundShadow(ctx: CanvasRenderingContext2D, view: EnemyView, alpha: number): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = STAGE_VIEW.flyShadow;
    ctx.beginPath();
    ctx.ellipse(
      view.x,
      view.groundY,
      view.height * STAGE_VIEW.flyShadowWidth * 0.5,
      view.height * STAGE_VIEW.flyShadowHeight * 0.5,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  // The air lift is the target while a flying enemy is up; on the first layout it snaps so the enemy starts in place.
  private setLiftTarget(view: EnemyView, air: boolean, snap = false): void {
    const target = air ? view.height * STAGE_VIEW.flyLift : 0;
    if (snap) {
      view.lift = target;
      view.liftFrom = target;
      view.liftTarget = target;
      view.liftAt = 0;
      return;
    }
    if (target === view.liftTarget) return;
    view.liftFrom = view.lift;
    view.liftTarget = target;
    view.liftAt = performance.now();
    this.ensureAnimation();
  }

  private advanceLift(view: EnemyView, now: number): void {
    if (view.lift === view.liftTarget) return;
    const p = view.liftAt === 0 ? 1 : Math.min(1, (now - view.liftAt) / (STAGE_VIEW.flyMoveSec * 1000));
    view.lift = p >= 1 ? view.liftTarget : view.liftFrom + (view.liftTarget - view.liftFrom) * p;
  }

  private drawReachRing(ctx: CanvasRenderingContext2D, view: EnemyView, unit: Combatant): void {
    const selected = this.selectedId === unit.id;
    const reachable = this.isReachable(unit.id);
    if (!selected && !reachable) return;
    ctx.save();
    ctx.strokeStyle = selected ? VIEW_TUNE.statusMarkColor : VIEW_TUNE.reachColor;
    ctx.lineWidth = 2;
    ctx.globalAlpha = selected ? 0.85 : 0.6;
    ctx.beginPath();
    ctx.ellipse(view.x, view.groundY, view.height * 0.5, view.height * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawCasting(ctx: CanvasRenderingContext2D, run: BattleRun): void {
    for (const unit of run.enemies) {
      if (!unit.alive || !unit.casting) continue;
      const view = this.units.get(unit.id);
      if (!view) continue;
      const cy = view.groundY - view.lift - view.height * 0.58;
      ctx.save();
      ctx.strokeStyle = unit.castKind === 'charge' ? STAGE_VIEW.chargeRing : STAGE_VIEW.castRing;
      ctx.globalAlpha = 0.85;
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(view.x, cy, view.height * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlates(ctx: CanvasRenderingContext2D, run: BattleRun): void {
    for (const row of ['back', 'front'] as const) {
      for (const unit of run.enemies) {
        if (unit.row !== row) continue;
        const view = this.units.get(unit.id);
        if (!view) continue;
        this.drawPlate(ctx, unit, view, run, !unit.alive);
      }
    }
  }

  private drawPlate(
    ctx: CanvasRenderingContext2D,
    unit: Combatant,
    view: EnemyView,
    run: BattleRun,
    downed: boolean,
  ): void {
    const pw = view.plateWidth;
    const px = view.x - pw / 2;
    const ph = STAGE_VIEW.plateHeight;
    const py = view.plateAbove
      ? view.groundY - view.lift - view.height - STAGE_VIEW.plateAboveGap - ph
      : view.groundY + STAGE_VIEW.plateGap;
    const selected = this.selectedId === unit.id;
    const reachable = this.isReachable(unit.id);
    const border = selected ? STAGE_VIEW.plateTarget : reachable ? STAGE_VIEW.plateReach : STAGE_VIEW.plateBorder;
    ctx.save();
    ctx.fillStyle = downed ? STAGE_VIEW.downedPlate : STAGE_VIEW.plateFill;
    ctx.strokeStyle = border;
    ctx.lineWidth = selected || reachable ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 4);
    ctx.fill();
    ctx.stroke();

    const name = this.label(unit, run);
    const nameColor = downed ? '#8c857a' : STAGE_VIEW.plateName;
    ctx.font = `800 ${STAGE_VIEW.plateNameSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
    const nameW = Math.min(pw * 0.52, ctx.measureText(name).width);
    ctx.fillStyle = nameColor;
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, name, pw * 0.52), px + STAGE_VIEW.platePad, py + 14);
    if (downed) {
      ctx.strokeStyle = nameColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + STAGE_VIEW.platePad, py + 10);
      ctx.lineTo(px + STAGE_VIEW.platePad + nameW, py + 10);
      ctx.stroke();
    }

    if (!downed) {
      const tags: { text: string; color: string }[] = [];
      for (const trait of unit.traits) tags.push({ text: t(`trait.short.${trait}`), color: STAGE_VIEW.plateTag });
      if (unit.element) tags.push({ text: t(`element.${unit.element}`), color: ELEMENT_VIEW.colors[unit.element] });
      const weak = unit.element ? elementMatchups(unit.element).strong : [];
      const first = weak[0];
      if (first) tags.push({ text: t('field.weakMark'), color: ELEMENT_VIEW.colors[first] });
      let tx = px + pw - STAGE_VIEW.platePad;
      ctx.textAlign = 'right';
      ctx.font = `800 ${STAGE_VIEW.plateTagSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
      for (let i = tags.length - 1; i >= 0; i--) {
        const tag = tags[i];
        if (!tag) continue;
        const tw = ctx.measureText(tag.text).width + 8;
        if (tx - tw < px + STAGE_VIEW.platePad + nameW + 6) break;
        ctx.fillStyle = tag.color;
        ctx.fillRect(tx - tw, py + 4, tw, 12);
        ctx.fillStyle = STAGE_VIEW.plateInk;
        ctx.fillText(tag.text, tx - 4, py + 13);
        tx -= tw + 3;
      }
    }

    const hpRatio = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
    const gaugeRatio = Math.max(0, Math.min(1, unit.gauge / run.tune.gaugeMax));
    ctx.fillStyle = STAGE_VIEW.hpTrack;
    ctx.fillRect(px + STAGE_VIEW.platePad, py + 20, pw - STAGE_VIEW.platePad * 2, STAGE_VIEW.plateHpHeight);
    ctx.fillStyle = downed ? '#6a6258' : hpRatio < 0.3 ? STAGE_VIEW.hpLow : STAGE_VIEW.hpFill;
    ctx.fillRect(px + STAGE_VIEW.platePad, py + 20, (pw - STAGE_VIEW.platePad * 2) * hpRatio, STAGE_VIEW.plateHpHeight);
    // The HP numbers sit under the band: the label dim, the numbers bright, so a hit reads at a glance.
    const hpText = `${unit.hp} / ${unit.maxHp}`;
    ctx.textAlign = 'right';
    ctx.font = `800 ${STAGE_VIEW.plateHpSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
    const hpWidth = ctx.measureText(hpText).width;
    ctx.fillStyle = downed ? '#8c857a' : STAGE_VIEW.plateTag;
    ctx.fillText(t('battle.hpLabel'), px + pw - STAGE_VIEW.platePad - hpWidth - 4, py + 37);
    ctx.fillStyle = downed ? '#8c857a' : STAGE_VIEW.plateName;
    ctx.fillText(hpText, px + pw - STAGE_VIEW.platePad, py + 37);
    ctx.fillStyle = STAGE_VIEW.hpTrack;
    ctx.fillRect(px + STAGE_VIEW.platePad, py + 40, pw - STAGE_VIEW.platePad * 2, STAGE_VIEW.plateGaugeHeight);
    ctx.fillStyle = unit.slowTimer > 0 ? VIEW_TUNE.slowGaugeColor : STAGE_VIEW.gaugeFill;
    ctx.fillRect(
      px + STAGE_VIEW.platePad,
      py + 40,
      (pw - STAGE_VIEW.platePad * 2) * gaugeRatio,
      STAGE_VIEW.plateGaugeHeight,
    );

    if (view.rule !== null) {
      const rule = t('battle.ruleTag', { n: view.rule + 1 }).trim();
      ctx.font = `800 ${STAGE_VIEW.plateTagSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
      const tw = ctx.measureText(rule).width + 6;
      ctx.fillStyle = VIEW_TUNE.statusMarkColor;
      ctx.beginPath();
      ctx.roundRect(px + 3, py - 12, tw, 12, 2);
      ctx.fill();
      ctx.fillStyle = STAGE_VIEW.plateInk;
      ctx.textAlign = 'left';
      ctx.fillText(rule, px + 6, py - 3);
    }
    // A flying enemy on the ground carries a small tag, so a swordsman knows a melee can reach it now.
    if (!downed && unit.traits.includes('flying') && !unit.airborne) {
      const tag = t('battle.landed');
      ctx.font = `800 ${STAGE_VIEW.plateTagSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
      const tw = ctx.measureText(tag).width + 8;
      const tx = px + pw - tw - 3;
      ctx.fillStyle = STAGE_VIEW.plateReach;
      ctx.beginPath();
      ctx.roundRect(tx, py - 12, tw, 12, 2);
      ctx.fill();
      ctx.fillStyle = STAGE_VIEW.plateInk;
      ctx.textAlign = 'left';
      ctx.fillText(tag, tx + 4, py - 3);
    }
    ctx.restore();
  }

  private drawSparks(ctx: CanvasRenderingContext2D, now: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      if (!spark) continue;
      const p = (now - spark.start) / (STAGE_VIEW.sparkSec * 1000);
      if (p >= 1) {
        this.sparks.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - p;
      drawSpark(ctx, spark.x, spark.y, spark.r * (0.6 + p * 0.8), spark.color);
      ctx.restore();
    }
  }

  private ensureAnimation(): void {
    if (this.frame) return;
    const step = (now: number): void => {
      this.frame = 0;
      this.draw(now);
      if (this.hasActive(now)) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private hasActive(now: number): boolean {
    if (now < this.shakeUntil) return true;
    if (this.sparks.length) return true;
    for (const view of this.units.values()) {
      if (view.lift !== view.liftTarget) return true;
      if (view.downAt !== null && now - view.downAt < STAGE_VIEW.sinkSec * 1000) return true;
    }
    return false;
  }

  private updateCastLines(run: BattleRun): void {
    const live = new Set<string>();
    for (const enemy of run.enemies) {
      if (!enemy.alive || !enemy.casting || !enemy.castTargetId) continue;
      const from = this.pointOf(enemy.id);
      const to = this.pointOf(enemy.castTargetId);
      if (!from || !to) continue;
      live.add(enemy.id);
      let line = this.castLines.get(enemy.id);
      if (!line) {
        line = document.createElement('div');
        line.className = `fx-line cast-line ${enemy.castKind === 'charge' ? 'charge' : 'cast'}`;
        this.overlay.append(line);
        this.castLines.set(enemy.id, line);
      }
      this.placeLine(line, from, to);
    }
    for (const [id, line] of this.castLines) {
      if (live.has(id)) continue;
      line.remove();
      this.castLines.delete(id);
    }
  }

  private updateTauntLines(run: BattleRun): void {
    const live = new Set<string>();
    for (const ally of run.allies) {
      if (!ally.alive || !ally.taunting) continue;
      const to = this.pointOf(ally.id);
      if (!to) continue;
      for (const enemy of run.enemies) {
        if (!enemy.alive) continue;
        if (enemy.id !== ally.tauntTargetId) continue;
        const from = this.pointOf(enemy.id);
        if (!from) continue;
        const key = `${enemy.id}>${ally.id}`;
        live.add(key);
        let line = this.tauntLines.get(key);
        if (!line) {
          line = document.createElement('div');
          line.className = 'fx-line taunt';
          line.style.background = VIEW_TUNE.tauntLineColor;
          line.style.opacity = String(VIEW_TUNE.tauntLineOpacity);
          this.overlay.append(line);
          this.tauntLines.set(key, line);
        }
        this.placeLine(line, from, to);
      }
    }
    for (const [key, line] of this.tauntLines) {
      if (live.has(key)) continue;
      line.remove();
      this.tauntLines.delete(key);
    }
  }

  private placeLine(line: HTMLElement, from: Point, to: Point): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    line.style.left = `${from.x}px`;
    line.style.top = `${from.y}px`;
    line.style.width = `${Math.hypot(dx, dy)}px`;
    line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  }

  private setRuleBadge(id: string, rule: number | null): void {
    const view = this.units.get(id);
    if (view) {
      view.rule = rule;
      return;
    }
    const root = this.allyRoot(id);
    const badge = root?.querySelector<HTMLElement>('.rule-badge');
    if (!badge) return;
    badge.hidden = rule === null;
    if (rule !== null) badge.textContent = t('battle.ruleTag', { n: rule + 1 }).trim();
  }

  private isReachable(id: string): boolean {
    const selected = this.selectedId === null ? null : (this.combatants.get(this.selectedId) ?? null);
    const unit = this.combatants.get(id);
    return !!selected && !!unit && selected.side !== unit.side && reachHolds(selected, unit);
  }

  private highlight(): void {
    for (const [id, view] of this.units) {
      view.root.classList.toggle('selected', this.selectedId === id);
      view.root.classList.toggle('reachable', this.isReachable(id));
    }
    for (const ally of this.combatants.values()) {
      if (ally.side !== 'ally') continue;
      this.allyRoot(ally.id)?.classList.toggle('selected', this.selectedId === ally.id);
    }
    this.draw(performance.now());
  }

  // The overlay spans the whole fight screen, so an ally card below the stage is measured in the same space.
  private center(element: HTMLElement): Point {
    const base = this.overlay.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return { x: box.left - base.left + box.width / 2, y: box.top - base.top + box.height / 2 };
  }

  private pointOf(id: string): Point | null {
    const view = this.units.get(id);
    if (view) {
      const base = this.overlay.getBoundingClientRect();
      const box = this.root.getBoundingClientRect();
      return {
        x: box.left - base.left + view.x,
        y: box.top - base.top + view.groundY - view.lift - view.height * 0.55,
      };
    }
    const element = this.allyRoot(id);
    return element ? this.center(element) : null;
  }

  private hit(id: string, heavy: boolean): void {
    const view = this.units.get(id);
    if (view) {
      view.flashUntil = performance.now() + VIEW_TUNE.attackSec * 1000;
      this.spark(id, STAGE_VIEW.hpFill, 22);
    }
    if (heavy) this.shakeUntil = performance.now() + STAGE_VIEW.shakeSec * 1000;
    this.ensureAnimation();
  }

  private spark(id: string, color: string, r: number): void {
    const view = this.units.get(id);
    if (!view) return;
    this.sparks.push({
      x: view.x,
      y: view.groundY - view.lift - view.height * 0.55,
      r,
      color,
      start: performance.now(),
    });
  }

  private shot(kind: 'magic' | 'ranged', from: Point, to: Point, element: Element | null = null): void {
    const node = document.createElement('div');
    node.className = `fx-shot ${kind}${element ? ` element-${element}` : ''}`;
    if (element) {
      node.dataset.element = element;
      node.style.background = ELEMENT_VIEW.colors[element];
      node.style.boxShadow = `0 0 12px ${ELEMENT_VIEW.colors[element]}`;
    }
    node.style.left = `${from.x}px`;
    node.style.top = `${from.y}px`;
    this.overlay.append(node);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.7)', opacity: 1 },
        { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(1)`, opacity: 1 },
      ],
      { duration: VIEW_TUNE.attackSec * 1000, easing: 'ease-in' },
    );
    anim.onfinish = () => node.remove();
  }

  private line(kind: 'heal' | 'ranged', from: Point, to: Point): void {
    const node = document.createElement('div');
    node.className = `fx-line ${kind}`;
    this.placeLine(node, from, to);
    this.overlay.append(node);
    const anim = node.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: VIEW_TUNE.attackSec * 1000,
      easing: 'ease-out',
    });
    anim.onfinish = () => node.remove();
  }

  // A short, sharp melee line from the actor to the target.
  private slash(from: Point, to: Point): void {
    const node = document.createElement('div');
    node.className = 'fx-line slash';
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.min(Math.hypot(dx, dy) * 0.45, 96);
    const angle = Math.atan2(dy, dx);
    node.style.left = `${to.x - Math.cos(angle) * length}px`;
    node.style.top = `${to.y - Math.sin(angle) * length}px`;
    node.style.width = `${length}px`;
    node.style.transform = `rotate(${angle}rad)`;
    this.overlay.append(node);
    const anim = node.animate(
      [
        { opacity: 1, transform: `rotate(${angle}rad) scaleX(0.6)` },
        { opacity: 0, transform: `rotate(${angle}rad) scaleX(1)` },
      ],
      {
        duration: VIEW_TUNE.attackSec * 1000,
        easing: 'ease-out',
      },
    );
    anim.onfinish = () => node.remove();
  }

  private lunge(element: HTMLElement | null, from: Point, to: Point): void {
    if (!element) return;
    const dx = (to.x - from.x) * 0.28;
    const dy = (to.y - from.y) * 0.28;
    const anim = element.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: 'translate(0, 0)' },
      ],
      { duration: VIEW_TUNE.attackSec * 1000, easing: 'ease-out' },
    );
    anim.onfinish = () => element.removeAttribute('style');
  }

  private pulse(id: string): void {
    const view = this.units.get(id);
    if (view) {
      view.flashUntil = performance.now() + VIEW_TUNE.attackSec * 1000;
      this.ensureAnimation();
      return;
    }
    const element = this.allyRoot(id);
    if (!element) return;
    const anim = element.animate(
      [{ filter: 'brightness(1)' }, { filter: 'brightness(1.5)' }, { filter: 'brightness(1)' }],
      { duration: VIEW_TUNE.attackSec * 1000, easing: 'ease-out' },
    );
    anim.onfinish = () => element.removeAttribute('style');
  }

  private push(point: Point): void {
    this.mark(point, t('battle.pushMark'));
  }

  private mark(point: Point, text: string): void {
    const node = document.createElement('div');
    node.className = 'push-mark';
    node.textContent = text;
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y - 18}px`;
    this.overlay.append(node);
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%) translateY(0)', opacity: 1 },
        { transform: 'translate(-50%, -50%) translateY(-18px)', opacity: 0 },
      ],
      { duration: VIEW_TUNE.pushMarkSec * 1000, easing: 'ease-out' },
    );
    anim.onfinish = () => node.remove();
  }

  // A short word for a skill that just took hold: it floats up and fades, like a damage number.
  private effectMark(point: Point, text: string, kind: string): void {
    const node = document.createElement('div');
    node.className = `effect-mark ${kind}`;
    node.textContent = text;
    node.style.color = kind === 'interrupt' ? VIEW_TUNE.interruptColor : VIEW_TUNE.statusMarkColor;
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y - 22}px`;
    this.overlay.append(node);
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%) translateY(0) scale(0.8)', opacity: 1 },
        { transform: 'translate(-50%, -50%) translateY(-26px) scale(1.1)', opacity: 0 },
      ],
      { duration: VIEW_TUNE.effectMarkSec * 1000, easing: 'ease-out' },
    );
    anim.onfinish = () => node.remove();
  }

  private floatNumber(target: BattleEventTarget, point: Point, attackElement: Element | null = null): void {
    if (target.effect !== 'blocked' && target.damage <= 0 && target.heal <= 0) return;
    const node = document.createElement('div');
    node.className = `float-num ${target.effect}${target.crit ? ' crit' : ''}`;
    if (target.effect === 'blocked') {
      const unit = this.combatants.get(target.id);
      node.textContent = unit?.airborne ? t('battle.blockedAir') : t('battle.blocked');
    } else if (target.heal > 0) {
      node.textContent = `+${target.heal}`;
    } else {
      const value = document.createElement('span');
      value.className = 'float-num-value';
      value.textContent = `-${target.damage}`;
      node.append(value);
      if (target.crit) value.style.color = VIEW_TUNE.critColor;
      else if (target.effect === 'strong' && attackElement) value.style.color = ELEMENT_VIEW.colors[attackElement];
      if (target.effect === 'strong') {
        appendFloatTag(node, `${t('battle.strong')}！`, attackElement ? ELEMENT_VIEW.colors[attackElement] : null);
      }
      if (target.crit) appendFloatTag(node, t('battle.crit'), VIEW_TUNE.critColor);
      if (target.effect === 'weak') appendFloatTag(node, t('battle.weak'), VIEW_TUNE.weakColor);
    }
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y - 16}px`;
    this.overlay.append(node);
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 1 },
        { transform: 'translate(-50%, -50%) scale(1.08)', opacity: 1, offset: 0.22 },
        { transform: 'translate(-50%, -50%) translateY(-26px) scale(1)', opacity: 0 },
      ],
      { duration: VIEW_TUNE.floatSec * 1000, easing: 'ease-out' },
    );
    anim.onfinish = () => node.remove();
  }
}

function appendFloatTag(node: HTMLElement, text: string, color: string | null): void {
  const label = document.createElement('span');
  label.className = 'float-tag';
  label.textContent = text;
  if (color) label.style.color = color;
  node.append(label);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}${ellipsis}`).width > maxWidth) out = out.slice(0, -1);
  return `${out}${ellipsis}`;
}

// The background is drawn once per size and battlefield. Once the picture has loaded it is used; until then, and if it
// cannot be read, the code-drawn sky, silhouettes and ground stand in.
export function buildBackground(id: BattleBackdropId, w: number, h: number, dpr: number): HTMLCanvasElement {
  const backdrop = BATTLE_BACKDROPS[id];
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * dpr));
  canvas.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const image = backdropImage(id);
  if (image.complete && image.naturalWidth > 0) drawBackdropArt(ctx, image, w, h);
  else drawCodeBackdrop(ctx, backdrop, w, h);
  return canvas;
}

// Scale the picture to cover the stage edge to edge without smoothing, then crop what overflows. A wider stage loses
// the picture's sides; a taller one loses its top, so the ground stays at the stage's bottom.
function drawBackdropArt(ctx: CanvasRenderingContext2D, image: HTMLImageElement, w: number, h: number): void {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const sourceWidth = Math.min(image.naturalWidth, w / scale);
  const sourceHeight = Math.min(image.naturalHeight, h / scale);
  const sourceX = (image.naturalWidth - sourceWidth) / 2;
  const sourceY = image.naturalHeight - sourceHeight;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, w, h);
  ctx.fillStyle = STAGE_VIEW.backdropFilm;
  ctx.fillRect(0, 0, w, h);
}

function drawCodeBackdrop(ctx: CanvasRenderingContext2D, backdrop: BattleBackdrop, w: number, h: number): void {
  const horizon = h * STAGE_VIEW.horizonY;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, backdrop.skyTop);
  sky.addColorStop(1, backdrop.skyMid);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  drawFarShapes(ctx, backdrop, w, horizon);
  ctx.fillStyle = backdrop.ground;
  ctx.fillRect(0, horizon, w, h - horizon);
  drawGroundDetail(ctx, backdrop, w, h, horizon);

  const floor = ctx.createLinearGradient(0, horizon, 0, h);
  floor.addColorStop(0, 'rgba(0,0,0,0.35)');
  floor.addColorStop(0.4, 'rgba(0,0,0,0)');
  floor.addColorStop(1, 'rgba(255,180,100,0.08)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, w, h - horizon);

  // The party's lanterns make a warm pool low in the middle.
  const pool = ctx.createRadialGradient(w / 2, h * 1.05, 30, w / 2, h * 1.05, w * 0.72);
  pool.addColorStop(0, backdrop.light);
  pool.addColorStop(0.5, 'rgba(255,140,60,0.12)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = backdrop.lightOpacity;
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  const fog = ctx.createLinearGradient(0, horizon - h * 0.14, 0, horizon + h * 0.1);
  fog.addColorStop(0, 'rgba(120,130,160,0)');
  fog.addColorStop(0.5, backdrop.fog);
  fog.addColorStop(1, 'rgba(120,130,160,0)');
  ctx.globalAlpha = backdrop.fogOpacity;
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.76);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

// The far shapes stay low-contrast: a wall, a forest, clouds and cliffs, a crypt, lightning or a cave.
function drawFarShapes(ctx: CanvasRenderingContext2D, backdrop: BattleBackdrop, w: number, horizon: number): void {
  ctx.save();
  ctx.fillStyle = backdrop.far;
  ctx.globalAlpha = backdrop.farOpacity;
  if (backdrop.shape === 'wall') {
    for (let i = 0; i < 9; i++) {
      const x = (i * w) / 9;
      const width = w / 9 - 6;
      const height = 80 + ((i * 53) % 70);
      ctx.fillRect(x + 3, horizon - height, width, height);
      // Crenellations on the top.
      for (let j = 0; j < 3; j++) ctx.fillRect(x + 8 + j * (width / 3), horizon - height - 10, width / 5, 10);
    }
  } else if (backdrop.shape === 'forest') {
    for (let i = 0; i < 14; i++) {
      const x = (i * 97 + 40) % w;
      const height = 150 + ((i * 53) % 90);
      tree(ctx, x, horizon, height, w * 0.03);
    }
  } else if (backdrop.shape === 'highland') {
    ctx.restore();
    ctx.save();
    ctx.fillStyle = backdrop.detail;
    ctx.globalAlpha = backdrop.detailOpacity;
    for (let i = 0; i < 7; i++) {
      const x = (i * 151 + 60) % w;
      const y = horizon * (0.16 + ((i * 37) % 42) / 100);
      const rw = w * 0.08 + ((i * 29) % 34);
      const rh = rw * 0.34;
      ctx.beginPath();
      ctx.ellipse(x, y, rw, rh, 0, 0, Math.PI * 2);
      ctx.ellipse(x - rw * 0.5, y + rh * 0.18, rw * 0.62, rh * 0.8, 0, 0, Math.PI * 2);
      ctx.ellipse(x + rw * 0.45, y + rh * 0.22, rw * 0.56, rh * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = backdrop.far;
    ctx.globalAlpha = backdrop.farOpacity;
    for (let i = 0; i < 5; i++) {
      const x = (i * w) / 4 - w * 0.05;
      const height = 80 + ((i * 61) % 100);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.13, horizon);
      ctx.lineTo(x, horizon - height);
      ctx.lineTo(x + w * 0.13, horizon);
      ctx.closePath();
      ctx.fill();
    }
  } else if (backdrop.shape === 'crypt') {
    for (let i = 0; i < 12; i++) {
      const x = (i * 101 + 50) % w;
      tree(ctx, x, horizon, 130 + ((i * 47) % 80), w * 0.026);
    }
    for (let i = 0; i < 7; i++) {
      const x = (i * 173 + 90) % w;
      ctx.fillRect(x, horizon - 42, 18, 42);
      ctx.beginPath();
      ctx.arc(x + 9, horizon - 42, 9, Math.PI, Math.PI * 2);
      ctx.fill();
      // A candle flame on the tomb.
      ctx.save();
      ctx.fillStyle = backdrop.light;
      ctx.beginPath();
      ctx.arc(x + 9, horizon - 48, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (backdrop.shape === 'storm') {
    for (let i = 0; i < 6; i++) {
      const x = (i * w) / 5;
      const height = 50 + ((i * 43) % 60);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.12, horizon);
      ctx.lineTo(x, horizon - height);
      ctx.lineTo(x + w * 0.12, horizon);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = backdrop.detail;
    ctx.globalAlpha = backdrop.detailOpacity;
    ctx.lineWidth = Math.max(2, w * 0.004);
    for (let i = 0; i < 3; i++) {
      let x = (i * w) / 3 + w * 0.12;
      let y = horizon * 0.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 5; j++) {
        y += (horizon * 0.74) / 5;
        x += (j % 2 === 0 ? 1 : -1) * w * 0.035;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // A cave: jagged spires from the ground and teeth from the ceiling.
    for (let i = 0; i < 12; i++) {
      const x = (i * 113 + 30) % w;
      const height = 110 + ((i * 61) % 110);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.03, horizon);
      ctx.lineTo(x, horizon - height);
      ctx.lineTo(x + w * 0.03, horizon);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 10; i++) {
      const x = (i * 131 + 20) % w;
      const height = 40 + ((i * 37) % 70);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.02, 0);
      ctx.lineTo(x, height);
      ctx.lineTo(x + w * 0.02, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// The ground's own detail: the cave's underground lake catches the blue-green light.
function drawGroundDetail(
  ctx: CanvasRenderingContext2D,
  backdrop: BattleBackdrop,
  w: number,
  h: number,
  horizon: number,
): void {
  if (backdrop.shape !== 'cave') return;
  ctx.save();
  ctx.fillStyle = backdrop.detail;
  ctx.globalAlpha = backdrop.detailOpacity;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, horizon + (h - horizon) * 0.5, w * 0.42, (h - horizon) * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function tree(ctx: CanvasRenderingContext2D, x: number, ground: number, height: number, halfWidth: number): void {
  ctx.fillRect(x - halfWidth * 0.18, ground - height * 0.55, halfWidth * 0.36, height * 0.55);
  ctx.beginPath();
  ctx.moveTo(x - halfWidth, ground - height * 0.35);
  ctx.lineTo(x, ground - height);
  ctx.lineTo(x + halfWidth, ground - height * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - halfWidth * 0.8, ground - height * 0.1);
  ctx.lineTo(x, ground - height * 0.7);
  ctx.lineTo(x + halfWidth * 0.8, ground - height * 0.1);
  ctx.closePath();
  ctx.fill();
}
