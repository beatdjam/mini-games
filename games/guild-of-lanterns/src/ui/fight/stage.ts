// The battle stage: one canvas draws the battlefield's background and the enemies as pixel-art pictures; a thin DOM
// layer carries the enemy hit areas; the shared overlay draws lines, damage numbers and effect words over the whole
// fight screen. It only reads the battle's state and events; the battle's clock stays in logic/battle.ts.
import { t } from '@engine/core/index.ts';
import { fitText } from '@engine/ui/index.ts';
import { isBossEnemy } from '../../data/bosses.ts';
import { ELEMENT_VIEW, PIXEL_FX_VIEW, STAGE_VIEW, VIEW_TUNE, type BattleBackdropId } from '../../data/view.ts';
import type { BattleEvent, BattleEventTarget, BattleRun, Combatant } from '../../logic/battle.ts';
import { elementMatchups, elementOfAction } from '../../logic/elements.ts';
import { reachHolds } from '../../logic/reach.ts';
import type { Element, EnemyKind, Row } from '../../data/types.ts';
import { drawMonster, drawSpark, foeImage, foeReady, MONSTER_SCALE } from '../monsters.ts';
import { backdropState, buildBackground, prepareBackdrop } from './backdrop.ts';
import { stageLayout, type StageUnit } from './layout.ts';
import { DESKTOP_STAGE, stageMetrics, type StageMetrics } from '../layout.ts';
import {
  bitmapNumberCanvas,
  pixelEffectsEnabled,
  pixelFxMode,
  PixelFxLayer,
  type PixelCastRing,
  type PixelFxMode,
  type PixelReachRing,
} from './pixelFx.ts';

interface EnemyView {
  root: HTMLElement;
  x: number;
  groundY: number;
  height: number;
  plateWidth: number;
  plateHeight: number;
  boss: boolean;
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
  private layer: HTMLElement | null = null;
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
  private metrics: StageMetrics = DESKTOP_STAGE;
  private readonly pixelMode: PixelFxMode | null;
  private readonly pixelFx: PixelFxLayer | null;
  private pxReach: PixelReachRing[] = [];
  private pxCast: PixelCastRing[] = [];

  constructor(root: HTMLElement, label: FieldLabel, hooks: FieldHooks) {
    this.root = root;
    this.label = label;
    this.overlay = hooks.overlay;
    this.allyRoot = hooks.allyRoot;
    this.backdropChoice = hooks.backdrop ?? (() => 'yard');
    this.pixelMode = pixelFxMode();
    this.pixelFx = pixelEffectsEnabled(this.pixelMode) ? new PixelFxLayer(hooks.overlay, this.pixelMode) : null;
  }

  clear(): void {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.pixelFx?.detach();
    this.pxReach = [];
    this.pxCast = [];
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
    this.layer = null;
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
    this.layer = layer;
    this.ctx = canvas.getContext('2d');

    for (const unit of run.enemies) this.addEnemyUnit(unit, layer);
    for (const unit of run.allies) this.combatants.set(unit.id, unit);
    this.observe();
    this.resizeCanvas();
    this.layoutEnemies();
    this.update(run);
  }

  // One enemy's hit area. A boss can call more enemies mid-battle, so the update adds any unit it has not seen yet.
  private addEnemyUnit(unit: Combatant, layer: HTMLElement): void {
    if (this.units.has(unit.id)) return;
    const node = document.createElement('div');
    node.className = 'field-unit enemy stage-enemy';
    node.dataset.id = unit.id;
    node.dataset.side = 'enemy';
    if (unit.enemyKind) node.dataset.kind = unit.enemyKind;
    const boss = unit.enemyKind ? isBossEnemy(unit.enemyKind) : false;
    if (boss) node.classList.add('boss');
    node.dataset.boss = boss ? 'true' : 'false';
    node.addEventListener('click', () => this.toggleSelect(unit.id));
    layer.append(node);
    this.units.set(unit.id, {
      root: node,
      x: 0,
      groundY: 0,
      height: 0,
      plateWidth: this.metrics.plateMinWidth,
      plateHeight: this.metrics.plateHeight,
      boss,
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

  update(run: BattleRun): void {
    this.run = run;
    let relayout = false;
    for (const unit of run.enemies) {
      this.combatants.set(unit.id, unit);
      let view = this.units.get(unit.id);
      if (!view) {
        if (this.layer) this.addEnemyUnit(unit, this.layer);
        view = this.units.get(unit.id);
        relayout = true;
      }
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
    this.metrics = stageMetrics(window.innerWidth, window.innerHeight);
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
    const units: StageUnit[] = [];
    for (const unit of run.enemies) {
      const view = this.units.get(unit.id);
      if (!view) continue;
      units.push({
        id: unit.id,
        row: unit.row,
        scale: unit.enemyKind ? MONSTER_SCALE[unit.enemyKind] : null,
        alive: unit.alive,
        flying: unit.traits.includes('flying'),
        airborne: unit.airborne,
        first: view.height === 0,
        lift: view.lift,
        boss: view.boss,
      });
    }
    const placements = stageLayout(this.cssW, this.cssH, units, this.metrics);
    for (const unit of run.enemies) {
      const view = this.units.get(unit.id);
      const kind = unit.enemyKind;
      const place = placements.get(unit.id);
      if (!view || !kind || !place) continue;
      const air = unit.traits.includes('flying') && unit.airborne;
      const first = view.height === 0;
      view.x = place.x;
      view.groundY = place.groundY;
      view.height = place.height;
      view.plateWidth = place.plateWidth;
      view.plateHeight = place.plateHeight;
      this.setLiftTarget(view, air, first);
      this.watchFoe(kind);
      view.root.dataset.airborne = air ? 'true' : 'false';
      view.root.dataset.row = unit.row;
      view.root.dataset.artLeft = String(place.x - place.height / 2);
      view.root.dataset.artTop = String(place.groundY - place.height);
      view.root.dataset.artWidth = String(place.height);
      view.root.dataset.artHeight = String(place.height);
      view.root.style.left = `${place.x - place.plateWidth / 2}px`;
      view.root.style.width = `${place.plateWidth}px`;
      view.plateAbove = place.plateAbove;
      view.root.dataset.plateLeft = String(place.plateLeft);
      view.root.dataset.plateTop = String(place.plateTop);
      view.root.dataset.plateWidth = String(place.plateWidth);
      view.root.dataset.plateHeight = String(place.plateHeight);
      view.root.dataset.plateAbove = place.plateAbove ? 'true' : 'false';
      view.root.style.top = `${place.hitTop}px`;
      view.root.style.height = `${place.hitHeight}px`;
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
      const amp = this.metrics.shakeAmp * Math.max(0, left);
      dx = Math.sin(now * 0.09) * amp;
      dy = Math.cos(now * 0.13) * amp * 0.6;
    }
    ctx.translate(dx, dy);
    this.pxReach = [];
    this.pxCast = [];
    this.drawBackground(ctx, w, h);
    this.drawEnemies(ctx, run, now);
    this.drawCasting(ctx, run);
    this.drawPlates(ctx, run);
    this.drawSparks(ctx, now);
    if (this.pixelFx) {
      const base = this.overlay.getBoundingClientRect();
      const stage = this.root.getBoundingClientRect();
      this.pixelFx.setStageEffects(
        this.pxCast,
        this.pxReach,
        this.sparks,
        { x: stage.left - base.left, y: stage.top - base.top },
        now,
      );
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const state = backdropState(this.backdropId);
    const key = `${this.backdropId}:${w}x${h}:${this.dpr}:${state}`;
    if (!this.background || this.backgroundKey !== key) {
      this.background = buildBackground(this.backdropId, w, h, this.dpr);
      this.backgroundKey = key;
    }
    // While the picture loads the canvas stays clear, showing the stage's dark ground. Draw once more when it settles.
    if (state === 'loading') this.watchBackdrop(this.backdropId);
    if (this.background) ctx.drawImage(this.background, 0, 0, w, h);
  }

  private watchBackdrop(id: BattleBackdropId): void {
    if (this.watchedBackdrops.has(id)) return;
    this.watchedBackdrops.add(id);
    void prepareBackdrop(id).then(() => {
      if (this.backdropId !== id) return;
      this.background = null;
      this.backgroundKey = '';
      this.draw(performance.now());
    });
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
        const y = view.groundY - view.lift + (unit.alive ? 0 : sink * this.metrics.sinkDrop);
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
    if (this.pixelFx) {
      this.pxReach.push({
        x: view.x,
        y: view.groundY,
        rx: view.height * 0.5,
        ry: view.height * 0.16,
        color: selected ? VIEW_TUNE.statusMarkColor : VIEW_TUNE.reachColor,
        alpha: selected ? 0.85 : 0.6,
      });
      return;
    }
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
      if (this.pixelFx) {
        this.pxCast.push({
          x: view.x,
          y: cy,
          r: view.height * 0.62,
          color: unit.castKind === 'charge' ? STAGE_VIEW.chargeRing : STAGE_VIEW.castRing,
        });
        continue;
      }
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
    const ph = view.plateHeight;
    const boss = view.boss;
    const nameBase = boss ? 16 : 14;
    const hpTop = boss ? 23 : 20;
    const hpTextY = boss ? 41 : 37;
    const gaugeTop = boss ? 45 : 40;
    const py = view.plateAbove
      ? view.groundY - view.lift - view.height - this.metrics.plateAboveGap - ph
      : view.groundY + this.metrics.plateGap;
    const selected = this.selectedId === unit.id;
    const reachable = this.isReachable(unit.id);
    const border = selected
      ? STAGE_VIEW.plateTarget
      : reachable
        ? STAGE_VIEW.plateReach
        : boss
          ? STAGE_VIEW.plateBossBorder
          : STAGE_VIEW.plateBorder;
    ctx.save();
    ctx.fillStyle = downed ? STAGE_VIEW.downedPlate : STAGE_VIEW.plateFill;
    ctx.strokeStyle = border;
    ctx.lineWidth = selected || reachable || boss ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, boss ? STAGE_VIEW.plateBossRadius : 4);
    ctx.fill();
    ctx.stroke();

    const name = this.label(unit, run);
    const nameColor = downed ? STAGE_VIEW.plateDownedName : STAGE_VIEW.plateName;
    const nameSize = boss ? this.metrics.plateNameSize + 1 : this.metrics.plateNameSize;
    ctx.font = `800 ${nameSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
    const nameW = Math.min(pw * 0.52, ctx.measureText(name).width);
    ctx.fillStyle = nameColor;
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, name, pw * 0.52), px + this.metrics.platePad, py + nameBase);
    if (downed) {
      ctx.strokeStyle = nameColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + this.metrics.platePad, py + nameBase - 4);
      ctx.lineTo(px + this.metrics.platePad + nameW, py + nameBase - 4);
      ctx.stroke();
    }

    if (!downed) {
      const tags: { text: string; color: string }[] = [];
      for (const trait of unit.traits) tags.push({ text: t(`trait.short.${trait}`), color: STAGE_VIEW.plateTag });
      if (unit.element) tags.push({ text: t(`element.${unit.element}`), color: ELEMENT_VIEW.colors[unit.element] });
      const weak = unit.element ? elementMatchups(unit.element).strong : [];
      const first = weak[0];
      if (first) tags.push({ text: t('field.weakMark'), color: ELEMENT_VIEW.colors[first] });
      let tx = px + pw - this.metrics.platePad;
      ctx.textAlign = 'right';
      ctx.font = `800 ${this.metrics.plateTagSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
      for (let i = tags.length - 1; i >= 0; i--) {
        const tag = tags[i];
        if (!tag) continue;
        const tw = ctx.measureText(tag.text).width + 8;
        if (tx - tw < px + this.metrics.platePad + nameW + 6) break;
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
    ctx.fillRect(px + this.metrics.platePad, py + hpTop, pw - this.metrics.platePad * 2, this.metrics.plateHpHeight);
    ctx.fillStyle = downed ? STAGE_VIEW.plateDownedBar : hpRatio < 0.3 ? STAGE_VIEW.hpLow : STAGE_VIEW.hpFill;
    ctx.fillRect(
      px + this.metrics.platePad,
      py + hpTop,
      (pw - this.metrics.platePad * 2) * hpRatio,
      this.metrics.plateHpHeight,
    );
    // The HP numbers sit under the band: the label dim, the numbers bright, so a hit reads at a glance.
    const hpText = `${unit.hp} / ${unit.maxHp}`;
    ctx.textAlign = 'right';
    ctx.font = `800 ${this.metrics.plateHpSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
    const hpWidth = ctx.measureText(hpText).width;
    ctx.fillStyle = downed ? STAGE_VIEW.plateDownedName : STAGE_VIEW.plateTag;
    ctx.fillText(t('battle.hpLabel'), px + pw - this.metrics.platePad - hpWidth - 4, py + hpTextY);
    ctx.fillStyle = downed ? STAGE_VIEW.plateDownedName : STAGE_VIEW.plateName;
    ctx.fillText(hpText, px + pw - this.metrics.platePad, py + hpTextY);
    ctx.fillStyle = STAGE_VIEW.hpTrack;
    ctx.fillRect(
      px + this.metrics.platePad,
      py + gaugeTop,
      pw - this.metrics.platePad * 2,
      this.metrics.plateGaugeHeight,
    );
    ctx.fillStyle = unit.slowTimer > 0 ? VIEW_TUNE.slowGaugeColor : STAGE_VIEW.gaugeFill;
    ctx.fillRect(
      px + this.metrics.platePad,
      py + gaugeTop,
      (pw - this.metrics.platePad * 2) * gaugeRatio,
      this.metrics.plateGaugeHeight,
    );

    if (view.rule !== null) {
      const rule = t('battle.ruleTag', { n: view.rule + 1 }).trim();
      ctx.font = `800 ${this.metrics.plateTagSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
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
      ctx.font = `800 ${this.metrics.plateTagSize}px system-ui, -apple-system, "Hiragino Sans", sans-serif`;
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
      if (this.pixelFx) continue;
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
    const pixelLines: { from: Point; to: Point; color: string }[] = [];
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
        if (this.pixelFx) line.style.visibility = 'hidden';
        this.overlay.append(line);
        this.castLines.set(enemy.id, line);
      }
      this.placeLine(line, from, to);
      if (this.pixelFx) {
        pixelLines.push({
          from,
          to,
          color: enemy.castKind === 'charge' ? PIXEL_FX_VIEW.charge : PIXEL_FX_VIEW.cast,
        });
      }
    }
    for (const [id, line] of this.castLines) {
      if (live.has(id)) continue;
      line.remove();
      this.castLines.delete(id);
    }
    this.pixelFx?.setCastLines(pixelLines);
  }

  private updateTauntLines(run: BattleRun): void {
    const live = new Set<string>();
    const pixelLines: { from: Point; to: Point; color: string; alpha: number }[] = [];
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
          if (this.pixelFx) line.style.visibility = 'hidden';
          this.overlay.append(line);
          this.tauntLines.set(key, line);
        }
        this.placeLine(line, from, to);
        if (this.pixelFx) {
          pixelLines.push({
            from,
            to,
            color: PIXEL_FX_VIEW.taunt,
            alpha: VIEW_TUNE.tauntLineOpacity,
          });
        }
      }
    }
    for (const [key, line] of this.tauntLines) {
      if (live.has(key)) continue;
      line.remove();
      this.tauntLines.delete(key);
    }
    this.pixelFx?.setTauntLines(pixelLines);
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
    if (this.pixelFx) {
      node.style.visibility = 'hidden';
      const color = element
        ? ELEMENT_VIEW.colors[element]
        : kind === 'magic'
          ? PIXEL_FX_VIEW.magic
          : PIXEL_FX_VIEW.ranged;
      this.pixelFx.addShot(from, to, color, VIEW_TUNE.attackSec * 1000);
    }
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
    if (this.pixelFx) {
      node.style.visibility = 'hidden';
      const color = kind === 'heal' ? PIXEL_FX_VIEW.heal : PIXEL_FX_VIEW.ranged;
      this.pixelFx.addLine(from, to, color, VIEW_TUNE.attackSec * 1000);
    }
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
    const start = { x: to.x - Math.cos(angle) * length, y: to.y - Math.sin(angle) * length };
    node.style.left = `${start.x}px`;
    node.style.top = `${start.y}px`;
    node.style.width = `${length}px`;
    node.style.transform = `rotate(${angle}rad)`;
    if (this.pixelFx) {
      node.style.visibility = 'hidden';
      this.pixelFx.addSlash(start, to, PIXEL_FX_VIEW.slash, VIEW_TUNE.attackSec * 1000);
    }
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
      if (this.pixelMode) {
        const value = document.createElement('span');
        value.className = 'float-num-value';
        value.append(bitmapNumberCanvas(`+${target.heal}`, PIXEL_FX_VIEW.damage, PIXEL_FX_VIEW.glyphScales.normal));
        node.append(value);
      } else {
        node.textContent = `+${target.heal}`;
      }
    } else {
      const value = document.createElement('span');
      value.className = 'float-num-value';
      if (this.pixelMode) {
        let color: string = PIXEL_FX_VIEW.damage;
        let scale: number = PIXEL_FX_VIEW.glyphScales.normal;
        if (target.crit) {
          color = PIXEL_FX_VIEW.crit;
          scale = PIXEL_FX_VIEW.glyphScales.crit;
        } else if (target.effect === 'strong') {
          color = attackElement ? ELEMENT_VIEW.colors[attackElement] : PIXEL_FX_VIEW.damage;
          scale = PIXEL_FX_VIEW.glyphScales.strong;
        } else if (target.effect === 'weak') {
          color = PIXEL_FX_VIEW.weak;
          scale = PIXEL_FX_VIEW.glyphScales.weak;
        }
        value.append(bitmapNumberCanvas(`-${target.damage}`, color, scale));
      } else {
        value.textContent = `-${target.damage}`;
      }
      node.append(value);
      if (!this.pixelMode) {
        if (target.crit) value.style.color = VIEW_TUNE.critColor;
        else if (target.effect === 'strong' && attackElement) value.style.color = ELEMENT_VIEW.colors[attackElement];
      }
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
