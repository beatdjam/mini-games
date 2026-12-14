// The watch screen's small battle stage: the same backdrop, foes and floor lines the fight screen draws, sized down into
// one party's card. The card's own HP bands and its mark come from screens/watch.ts.
import type { DungeonId, EnemyKind } from '../../data/types.ts';
import { BATTLE_DUNGEON_BACKDROPS, type BattleBackdropId } from '../../data/view.ts';
import type { BattleRun } from '../../logic/battle.ts';
import { DESKTOP_STAGE, type StageMetrics } from '../layout.ts';
import { drawMonster, foeImage, foeReady, MONSTER_SCALE } from '../monsters.ts';
import { backdropImage, backdropReady, buildBackground } from './backdrop.ts';
import { stageLayout } from './layout.ts';

// The height at which the desktop's enemies fill the stage exactly; a shorter card shrinks them to fit. Everything here
// is provisional (仮).
const FULL_HEIGHT = 360;

export class MiniStage {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private background: HTMLCanvasElement | null = null;
  private backgroundKey = '';
  private lastRun: BattleRun | null = null;
  private lastDungeon: DungeonId = 'forest';
  private readonly watchedFoes = new Set<EnemyKind>();
  private readonly watchedBackdrops = new Set<BattleBackdropId>();

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'watch-stage-canvas';
    this.ctx = this.canvas.getContext('2d');
    root.append(this.canvas);
  }

  clear(): void {
    this.canvas.remove();
    this.background = null;
    this.backgroundKey = '';
    this.lastRun = null;
  }

  draw(run: BattleRun, dungeon: DungeonId): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.lastRun = run;
    this.lastDungeon = dungeon;
    const rect = this.root.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
      this.background = null;
      this.backgroundKey = '';
    }
    const backdrop = BATTLE_DUNGEON_BACKDROPS[dungeon];
    const key = `${backdrop}:${w}x${h}:${dpr}:${backdropReady(backdrop) ? 'art' : 'code'}`;
    if (!this.background || this.backgroundKey !== key) {
      this.background = buildBackground(backdrop, w, h, dpr);
      this.backgroundKey = key;
    }
    if (!backdropReady(backdrop)) this.watchBackdrop(backdrop);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.background, 0, 0, w, h);
    const placements = stageLayout(
      w,
      h,
      run.enemies.map(unit => ({
        id: unit.id,
        row: unit.row,
        scale: unit.enemyKind ? MONSTER_SCALE[unit.enemyKind] : null,
        alive: unit.alive,
        flying: unit.traits.includes('flying'),
        airborne: unit.airborne,
        first: false,
        lift: 0,
      })),
      miniMetrics(h),
    );
    for (const unit of run.enemies) {
      const kind = unit.enemyKind;
      const place = placements.get(unit.id);
      if (!kind || !place) continue;
      if (!foeReady(kind)) {
        this.watchFoe(kind);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = unit.alive ? (unit.row === 'back' ? 0.9 : 1) : 0.25;
      ctx.translate(place.x, place.groundY);
      drawMonster(ctx, kind, place.height);
      ctx.restore();
    }
  }

  private watchFoe(kind: EnemyKind): void {
    if (this.watchedFoes.has(kind)) return;
    this.watchedFoes.add(kind);
    foeImage(kind).addEventListener(
      'load',
      () => {
        if (this.lastRun) this.draw(this.lastRun, this.lastDungeon);
      },
      { once: true },
    );
  }

  private watchBackdrop(id: BattleBackdropId): void {
    if (this.watchedBackdrops.has(id)) return;
    this.watchedBackdrops.add(id);
    backdropImage(id).addEventListener(
      'load',
      () => {
        this.background = null;
        this.backgroundKey = '';
        if (this.lastRun) this.draw(this.lastRun, this.lastDungeon);
      },
      { once: true },
    );
  }
}

// The fight screen's own placement at a card's height: the same rows and gaps, shrunk with the card so the whole body of
// a foe stays inside it.
function miniMetrics(height: number): StageMetrics {
  const scale = Math.min(1, height / FULL_HEIGHT);
  return {
    ...DESKTOP_STAGE,
    frontMargin: DESKTOP_STAGE.frontMargin * scale,
    backMargin: DESKTOP_STAGE.backMargin * scale,
    frontHeight: DESKTOP_STAGE.frontHeight * scale,
    backHeight: DESKTOP_STAGE.backHeight * scale,
    plateGap: DESKTOP_STAGE.plateGap * scale,
    plateAboveGap: DESKTOP_STAGE.plateAboveGap * scale,
    plateHeight: DESKTOP_STAGE.plateHeight * scale,
    plateMinWidth: DESKTOP_STAGE.plateMinWidth * scale,
    plateMaxWidth: DESKTOP_STAGE.plateMaxWidth * scale,
  };
}
