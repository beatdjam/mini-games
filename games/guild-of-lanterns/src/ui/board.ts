// The build screen's board: two facing 2x3 grids, a picture on every occupied seat, and arrows from the picked member to
// the enemies their attack or rule reaches. It reads the page's model and never changes the battle's rules.
import { t } from '@engine/core/index.ts';
import { ENEMIES } from '../data/enemies.ts';
import { BOARD_VIEW, ELEMENT_VIEW, VIEW_TUNE } from '../data/view.ts';
import type { ClassKind, Element, EnemyKind, Row } from '../data/types.ts';
import { elementMatchups } from '../logic/elements.ts';
import type { ReachMark } from '../logic/reach.ts';
import { memberFaceUrl } from './members.ts';
import { drawEmblem, emblemFor, foeSourceUrl } from './monsters.ts';

const FONT = '"Hiragino Sans", system-ui, sans-serif';

export interface BoardAllyToken {
  index: number;
  memberId: string | null;
  seat: number;
  name: string;
  title: string;
  meta: string | null;
  classKind: ClassKind;
  elements: readonly Element[];
  weak: boolean;
  note: string | null;
}

export interface BoardEnemyToken {
  kind: EnemyKind;
  row: Row;
  count: number;
  slot: number; // 1-3, left to right inside its row
  reach: ReachMark | null;
  name: string; // the kind's name, with a number when the same kind stands more than once
  arrow: boolean; // the one enemy the picked rule's condition aims at
  title: string;
}

export interface BoardModel {
  allies: readonly BoardAllyToken[];
  enemies: readonly BoardEnemyToken[];
  allyLabel: string;
  enemyLabel: string;
  reachFromIndex: number | null;
  selectedEnemySeat: number | null;
  emptyTitle: string;
  moveTitle: string;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BoardLayout {
  cellW: number;
  cellH: number;
  ally: Map<number, Rect>;
  enemy: Map<number, Rect>;
  enemyLabelY: number;
  allyLabelY: number;
  dividerY: number;
}

// The six slots of a row, centred: one group in the middle, two at the ends, three across.
export function groupSlots(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [2];
  if (count === 2) return [1, 3];
  return [1, 2, 3];
}

// The enemy seat number for a group in a row: front row 1-3 (nearest the party), back row 4-6.
export function enemySeat(row: Row, slot: number): number {
  return row === 'front' ? slot : slot + 3;
}

export class BuildBoard {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly layer: HTMLElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly observer: ResizeObserver;
  private model: BoardModel | null = null;
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private readonly emblemUrls = new Map<ClassKind, string>();

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'board-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.layer = document.createElement('div');
    this.layer.className = 'board-layer';
    this.root.append(this.canvas, this.layer);
    this.ctx = this.canvas.getContext('2d');
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(this.root);
  }

  render(model: BoardModel): void {
    this.model = model;
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    const w = Math.max(1, this.root.clientWidth);
    const h = Math.max(1, this.root.clientHeight);
    if (this.root.clientWidth <= 0 || this.root.clientHeight <= 0) return;
    if (w !== this.cssW || h !== this.cssH) {
      this.cssW = w;
      this.cssH = h;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.max(1, Math.round(w * this.dpr));
      this.canvas.height = Math.max(1, Math.round(h * this.dpr));
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const model = this.model;
    this.layer.replaceChildren();
    if (!model) return;
    const layout = this.layout(w, h);
    this.drawCells(ctx, layout, model);
    this.drawArrows(ctx, layout, model);
    this.updateDom(layout, model);
  }

  private layout(w: number, h: number): BoardLayout {
    const { pad, gutter, gapX, gapY, middleGap } = BOARD_VIEW;
    const cellW = Math.max(1, (w - pad * 2 - gutter - gapX * 2) / 3);
    const cellH = Math.max(1, (h - pad * 2 - gapY * 2 - middleGap) / 4);
    const x = pad + gutter;
    const rowY = [
      pad,
      pad + cellH + gapY,
      pad + 2 * cellH + 2 * gapY + middleGap,
      pad + 3 * cellH + 3 * gapY + middleGap,
    ];
    const ally = new Map<number, Rect>();
    const enemy = new Map<number, Rect>();
    for (let col = 0; col < 3; col++) {
      const cellX = x + col * (cellW + gapX);
      ally.set(col + 1, { x: cellX, y: rowY[2]!, w: cellW, h: cellH });
      ally.set(col + 4, { x: cellX, y: rowY[3]!, w: cellW, h: cellH });
      enemy.set(col + 1, { x: cellX, y: rowY[1]!, w: cellW, h: cellH });
      enemy.set(col + 4, { x: cellX, y: rowY[0]!, w: cellW, h: cellH });
    }
    return {
      cellW,
      cellH,
      ally,
      enemy,
      enemyLabelY: rowY[1]! + cellH / 2,
      allyLabelY: rowY[2]! + cellH / 2,
      dividerY: (rowY[1]! + cellH + rowY[2]!) / 2,
    };
  }

  private drawCells(ctx: CanvasRenderingContext2D, layout: BoardLayout, model: BoardModel): void {
    const allySeats = new Set(model.allies.map(token => token.seat));
    const enemySeats = new Set(model.enemies.map(token => enemySeat(token.row, token.slot)));
    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([BOARD_VIEW.emptyDash, BOARD_VIEW.emptyDash]);
    for (const [seat, rect] of layout.ally) {
      this.drawCell(ctx, rect, seat, allySeats.has(seat), false);
    }
    for (const [seat, rect] of layout.enemy) {
      this.drawCell(ctx, rect, seat, enemySeats.has(seat), true);
    }
    ctx.restore();

    ctx.strokeStyle = BOARD_VIEW.divider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(BOARD_VIEW.pad, layout.dividerY);
    ctx.lineTo(this.cssW - BOARD_VIEW.pad, layout.dividerY);
    ctx.stroke();

    ctx.fillStyle = BOARD_VIEW.sideInk;
    ctx.font = `700 ${BOARD_VIEW.sideSize}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(model.enemyLabel, BOARD_VIEW.pad, layout.enemyLabelY);
    ctx.fillText(model.allyLabel, BOARD_VIEW.pad, layout.allyLabelY);
    ctx.textBaseline = 'alphabetic';
  }

  private drawCell(
    ctx: CanvasRenderingContext2D,
    rect: Rect,
    seat: number,
    occupied: boolean,
    alwaysNumber: boolean,
  ): void {
    if (occupied) {
      ctx.fillStyle = BOARD_VIEW.cellFill;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    ctx.strokeStyle = BOARD_VIEW.cellLine;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    // An occupied party cell gets its number from the DOM badge (the button that moves the member), so the canvas draws
    // the number only on the empty party cells and on every opponent cell.
    if (occupied && !alwaysNumber) return;
    ctx.fillStyle = BOARD_VIEW.seatInk;
    ctx.font = `600 ${BOARD_VIEW.seatSize}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(seat), rect.x + 6, rect.y + BOARD_VIEW.seatSize + 2);
  }

  private allyAnchor(rect: Rect): { x: number; y: number } {
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h * BOARD_VIEW.allyFaceCenterRatio };
  }

  private allyRadius(rect: Rect): number {
    return Math.min(BOARD_VIEW.allyFaceRadius, rect.w / 2 - 4, rect.h * 0.4);
  }

  private enemyAnchor(rect: Rect): { x: number; y: number } {
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h * BOARD_VIEW.enemyArtCenterRatio };
  }

  private enemyRadius(rect: Rect): number {
    return Math.min(rect.h * BOARD_VIEW.enemyArtRadiusRatio, rect.w / 2 - 4);
  }

  private drawArrows(ctx: CanvasRenderingContext2D, layout: BoardLayout, model: BoardModel): void {
    const from = model.allies.find(token => token.index === model.reachFromIndex);
    if (!from) return;
    const fromRect = layout.ally.get(from.seat);
    if (!fromRect) return;
    const start = this.allyAnchor(fromRect);
    const fromR = this.allyRadius(fromRect);
    for (const token of model.enemies) {
      if (!token.arrow) continue;
      const rect = layout.enemy.get(enemySeat(token.row, token.slot));
      if (!rect) continue;
      const end = this.enemyAnchor(rect);
      const endR = this.enemyRadius(rect);
      this.drawArrow(ctx, start, fromR, end, endR);
    }
  }

  private drawArrow(
    ctx: CanvasRenderingContext2D,
    from: { x: number; y: number },
    fromR: number,
    to: { x: number; y: number },
    toR: number,
  ): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    const ux = dx / length;
    const uy = dy / length;
    const startX = from.x + ux * (fromR + BOARD_VIEW.arrowGap);
    const startY = from.y + uy * (fromR + BOARD_VIEW.arrowGap);
    const endX = to.x - ux * (toR + BOARD_VIEW.arrowGap);
    const endY = to.y - uy * (toR + BOARD_VIEW.arrowGap);
    ctx.save();
    ctx.strokeStyle = BOARD_VIEW.arrowInk;
    ctx.fillStyle = BOARD_VIEW.arrowInk;
    ctx.lineWidth = BOARD_VIEW.arrowWidth;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    const angle = Math.atan2(endY - startY, endX - startX);
    const head = BOARD_VIEW.arrowHead;
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX - head * Math.cos(angle - 0.42), endY - head * Math.sin(angle - 0.42));
    ctx.lineTo(endX - head * Math.cos(angle + 0.42), endY - head * Math.sin(angle + 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private updateDom(layout: BoardLayout, model: BoardModel): void {
    for (const token of model.allies) {
      const rect = layout.ally.get(token.seat);
      if (!rect) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'board-token ally';
      button.dataset.memberIndex = String(token.index);
      button.dataset.seat = String(token.seat);
      if (token.memberId) button.dataset.member = token.memberId;
      if (token.elements.length) {
        button.dataset.elements = token.elements.join(' ');
        for (const element of token.elements) {
          const mark = document.createElement('span');
          mark.className = `board-mark element-mark ${element}`;
          mark.textContent = t(`element.${element}`);
          button.append(mark);
        }
      }
      if (token.weak) {
        const mark = document.createElement('span');
        mark.className = 'board-mark board-weak';
        mark.textContent = '◎';
        button.append(mark);
      }
      button.append(this.allyCard(token));
      if (token.index === model.reachFromIndex) button.classList.add('selected');
      button.title = token.title;
      this.place(button, rect);
      this.layer.append(button);
    }

    for (const token of model.enemies) {
      const rect = layout.enemy.get(enemySeat(token.row, token.slot));
      if (!rect) continue;
      const node = document.createElement('div');
      node.className = 'board-token enemy';
      node.dataset.seat = String(enemySeat(token.row, token.slot));
      node.dataset.enemyKind = token.kind;
      node.dataset.enemyRow = token.row;
      node.dataset.enemySlot = String(token.slot);
      node.dataset.enemyName = token.name;
      node.dataset.reach = token.reach ?? '';
      node.dataset.count = String(token.count);
      if (token.arrow) node.dataset.arrow = 'true';
      if (enemySeat(token.row, token.slot) === model.selectedEnemySeat) node.classList.add('selected');
      if (token.reach) {
        const className = token.reach === 'reach' ? 'in-reach' : token.reach === 'out' ? 'out-reach' : 'air-reach';
        node.classList.add(className);
        node.append(this.hiddenMark(`reach-mark ${token.reach}`, t(`builder.reach.${token.reach}`)));
      }
      const def = ENEMIES[token.kind];
      if (def.element) {
        const element = def.element;
        node.append(this.hiddenMark(`enemy-element ${element}`, t(`element.${element}`)));
        const match = elementMatchups(element);
        if (match.strong.length) {
          const names = match.strong.map(item => t(`element.${item}`)).join(t('list.sep'));
          node.append(this.hiddenMark('element-note weak-to', t('enemy.weakTo', { elements: names })));
        }
        if (match.weak.length) {
          const names = match.weak.map(item => t(`element.${item}`)).join(t('list.sep'));
          node.append(this.hiddenMark('element-note resists', t('enemy.resists', { elements: names })));
        }
      }
      for (const trait of def.traits) {
        node.append(this.hiddenMark(`trait ${trait}`, t(`trait.${trait}`)));
      }
      node.append(this.enemyCard(token));
      node.title =
        token.reach === 'air' ? `${token.title}${t('list.sep')}${t('builder.reach.airReason')}` : token.title;
      this.place(node, rect);
      this.layer.append(node);
    }

    for (const [seat, rect] of layout.ally) {
      const occupied = model.allies.some(token => token.seat === seat);
      const target = document.createElement('button');
      target.type = 'button';
      target.className = occupied ? 'board-seat-number' : 'board-cell empty';
      target.dataset.formSeat = String(seat);
      target.dataset.seat = String(seat);
      target.title = occupied ? model.moveTitle : model.emptyTitle;
      if (occupied) {
        target.textContent = String(seat);
        target.style.left = `${rect.x + 4}px`;
        target.style.top = `${rect.y + 2}px`;
        target.style.width = `${BOARD_VIEW.seatSize * 2 + 8}px`;
        target.style.height = `${BOARD_VIEW.seatSize + 6}px`;
      } else {
        target.textContent = model.emptyTitle;
        this.place(target, rect);
      }
      this.layer.append(target);
    }
  }

  private allyCard(token: BoardAllyToken): HTMLElement {
    const card = document.createElement('span');
    card.className = 'board-card';
    const face = document.createElement('img');
    face.className = 'board-face';
    face.src = (token.memberId ? memberFaceUrl(token.memberId) : null) ?? this.emblemUrl(token.classKind);
    face.alt = '';
    face.draggable = false;
    face.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'board-name';
    name.textContent = token.name;
    card.append(face, name);
    if (token.meta) {
      const meta = document.createElement('span');
      meta.className = 'board-meta';
      meta.textContent = token.meta;
      card.append(meta);
    }
    return card;
  }

  private enemyCard(token: BoardEnemyToken): HTMLElement {
    const card = document.createElement('span');
    card.className = 'board-card enemy-card';
    const art = document.createElement('img');
    art.className = 'board-enemy-art';
    art.src = foeSourceUrl(token.kind);
    art.alt = '';
    art.draggable = false;
    art.setAttribute('aria-hidden', 'true');
    const plate = document.createElement('span');
    plate.className = 'board-enemy-plate';
    const name = document.createElement('span');
    name.className = 'board-enemy-name';
    name.textContent = token.name;
    plate.append(name);
    const element = ENEMIES[token.kind].element;
    if (element) {
      const tag = document.createElement('span');
      tag.className = `board-enemy-tag ${element}`;
      tag.textContent = t(`element.${element}`);
      tag.style.color = ELEMENT_VIEW.colors[element];
      plate.append(tag);
    }
    if (token.count > 1) {
      const count = document.createElement('span');
      count.className = 'board-enemy-count';
      count.textContent = t('board.count', { n: token.count });
      plate.append(count);
    }
    const seat = document.createElement('span');
    seat.className = 'board-enemy-seat';
    seat.textContent = String(enemySeat(token.row, token.slot));
    card.append(art, plate, seat);
    return card;
  }

  // A class emblem for a seat with no named member, such as the trial's fixed party.
  private emblemUrl(classKind: ClassKind): string {
    const cached = this.emblemUrls.get(classKind);
    if (cached) return cached;
    const size = BOARD_VIEW.allyFacePx;
    const canvas = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(size * dpr));
    canvas.height = Math.max(1, Math.round(size * dpr));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = BOARD_VIEW.allyFill;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.fill();
      drawEmblem(ctx, emblemFor(classKind), size / 2, size / 2, size * 0.56, VIEW_TUNE.memberEmblemColor);
    }
    const url = canvas.toDataURL();
    this.emblemUrls.set(classKind, url);
    return url;
  }

  private hiddenMark(className: string, text: string): HTMLElement {
    const mark = document.createElement('span');
    mark.className = `board-mark ${className}`;
    mark.textContent = text;
    return mark;
  }

  private place(node: HTMLElement, rect: Rect): void {
    node.style.left = `${rect.x}px`;
    node.style.top = `${rect.y}px`;
    node.style.width = `${rect.w}px`;
    node.style.height = `${rect.h}px`;
  }
}
