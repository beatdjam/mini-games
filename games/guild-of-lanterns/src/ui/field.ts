// The battlefield: enemies above, allies below. Each side keeps a front row (toward the other side) and a back row.
// The allies sit on the six seats: 1-3 in the front row and 4-6 in the back row. It only reads the battle's state and
// events; the battle's clock stays in logic/battle.ts.
import { t } from '@engine/core/index.ts';
import { BACK_SEATS, FRONT_SEATS, seatRow } from '../data/roster.ts';
import { VIEW_TUNE } from '../data/view.ts';
import type { BattleEvent, BattleEventTarget, BattleRun, Combatant } from '../logic/battle.ts';
import { elementOfAction } from '../logic/elements.ts';
import { reachHolds } from '../logic/reach.ts';
import type { Element, Side } from '../data/types.ts';
import { elementColor, elementChip, weaknessNotes } from './elementHints.ts';

interface UnitView {
  root: HTMLElement;
  status: HTMLElement;
  traits: HTMLElement;
  hp: HTMLElement;
  mp: HTMLElement | null;
  gauge: HTMLElement;
  cast: HTMLElement | null;
  castBar: HTMLElement | null;
  castTarget: HTMLElement | null;
  interrupts: HTMLElement | null;
  rule: HTMLElement;
  place: string;
}

interface Point {
  x: number;
  y: number;
}

// The page owns the name of a character (it counts the two swordsmen); the field only draws it.
export type FieldLabel = (unit: Combatant, run: BattleRun) => string;

export class BattleField {
  private readonly root: HTMLElement;
  private readonly label: FieldLabel;
  private readonly places = new Map<string, HTMLElement>();
  private readonly units = new Map<string, UnitView>();
  private readonly combatants = new Map<string, Combatant>();
  private readonly castLines = new Map<string, HTMLElement>();
  private readonly tauntLines = new Map<string, HTMLElement>();
  private fx: HTMLElement | null = null;
  private selectedId: string | null = null;

  constructor(root: HTMLElement, label: FieldLabel) {
    this.root = root;
    this.label = label;
  }

  clear(): void {
    this.places.clear();
    this.units.clear();
    this.combatants.clear();
    this.castLines.clear();
    this.tauntLines.clear();
    this.fx = null;
    this.selectedId = null;
    this.root.replaceChildren();
  }

  render(run: BattleRun): void {
    this.clear();
    const head = document.createElement('div');
    head.className = 'field-head';
    head.append(sideHead('ally'), sideHead('enemy'));

    const ground = document.createElement('div');
    ground.className = 'field-ground';
    ground.append(this.enemyZone(), this.allyZone());

    const fx = document.createElement('div');
    fx.className = 'field-fx';
    this.fx = fx;

    this.root.append(head, ground, fx);
    for (const unit of [...run.allies, ...run.enemies]) {
      this.combatants.set(unit.id, unit);
      const view = this.createUnit(unit, run);
      this.units.set(unit.id, view);
      this.placeOf(unit).append(view.root);
    }
    this.update(run);
  }

  // The enemies stand above the allies: the back row outward, the front row toward the middle.
  private enemyZone(): HTMLElement {
    const zone = document.createElement('div');
    zone.className = 'field-enemy-zone';
    for (const row of ['back', 'front'] as const) {
      const line = document.createElement('div');
      line.className = `field-row enemy-${row}`;
      const label = document.createElement('div');
      label.className = 'field-row-label';
      label.textContent = t(`row.${row}`);
      const list = document.createElement('div');
      list.className = 'field-line';
      this.places.set(`enemy-${row}`, list);
      line.append(label, list);
      zone.append(line);
    }
    return zone;
  }

  // The allies sit on the six seats: 1-3 in the front row above and 4-6 in the back row below.
  private allyZone(): HTMLElement {
    const zone = document.createElement('div');
    zone.className = 'field-ally-zone';
    for (const row of ['front', 'back'] as const) {
      const line = document.createElement('div');
      line.className = `field-row ally-${row}`;
      const label = document.createElement('div');
      label.className = 'field-row-label';
      label.textContent = t(`row.${row}`);
      const seats = document.createElement('div');
      seats.className = 'field-seat-row';
      this.places.set(`ally-row-${row}`, seats);
      for (const seat of row === 'front' ? FRONT_SEATS : BACK_SEATS) {
        const cell = document.createElement('div');
        cell.className = `field-seat ally-seat-${seat}`;
        cell.dataset.seat = String(seat);
        const number = document.createElement('span');
        number.className = 'field-seat-number';
        number.textContent = String(seat);
        cell.append(number);
        this.places.set(`ally-seat-${seat}`, cell);
        seats.append(cell);
      }
      line.append(label, seats);
      zone.append(line);
    }
    return zone;
  }

  update(run: BattleRun): void {
    for (const unit of [...run.allies, ...run.enemies]) {
      this.combatants.set(unit.id, unit);
      const view = this.units.get(unit.id);
      if (!view) continue;
      const place = this.placeKey(unit);
      if (view.place !== place) {
        this.placeOf(unit).append(view.root);
        view.place = place;
      }
      view.hp.style.width = `${Math.max(0, Math.min(1, unit.hp / unit.maxHp)) * 100}%`;
      if (view.mp) view.mp.style.width = `${Math.max(0, Math.min(1, unit.mp / unit.maxMp)) * 100}%`;
      view.gauge.style.width = `${Math.max(0, Math.min(1, unit.gauge / run.tune.gaugeMax)) * 100}%`;
      if (unit.slowTimer > 0) view.gauge.style.background = VIEW_TUNE.slowGaugeColor;
      else view.gauge.style.removeProperty('background');
      if (view.cast && view.castBar) {
        view.cast.hidden = !unit.casting;
        const left = unit.castTotal > 0 ? unit.castRemain / unit.castTotal : 0;
        view.castBar.style.width = `${Math.max(0, Math.min(1, 1 - left)) * 100}%`;
      }
      if (view.castTarget) {
        const target = unit.casting && unit.castTargetId ? (this.combatants.get(unit.castTargetId) ?? null) : null;
        view.castTarget.hidden = target === null;
        view.castTarget.textContent = target ? t('field.castTarget', { name: this.label(target, run) }) : '';
      }
      if (view.interrupts) {
        view.interrupts.textContent = unit.interrupts > 0 ? t('field.interrupts', { n: unit.interrupts }) : '';
        view.interrupts.hidden = unit.interrupts === 0;
      }
      view.root.classList.toggle('downed', !unit.alive);
      view.root.classList.toggle('airborne', unit.airborne);
      view.root.classList.toggle('casting', unit.casting);
      view.root.classList.toggle('slowed', unit.slowTimer > 0);
      view.status.replaceChildren(...statusMarks(unit));
      view.status.hidden = view.status.childElementCount === 0;
      view.traits.replaceChildren(...traitMarks(unit));
      view.root.title = this.label(unit, run);
    }
    this.updateCastLines(run);
    this.updateTauntLines(run);
    this.highlight();
  }

  // A casting enemy keeps a line to the ally it is aiming at; the line goes when the cast does.
  private updateCastLines(run: BattleRun): void {
    if (!this.fx) return;
    const live = new Set<string>();
    for (const enemy of run.enemies) {
      if (!enemy.alive || !enemy.casting || !enemy.castTargetId) continue;
      const fromView = this.units.get(enemy.id);
      const toView = this.units.get(enemy.castTargetId);
      if (!fromView || !toView) continue;
      live.add(enemy.id);
      let line = this.castLines.get(enemy.id);
      if (!line) {
        line = document.createElement('div');
        line.className = `fx-line cast-line ${enemy.castKind === 'charge' ? 'charge' : 'cast'}`;
        this.fx.append(line);
        this.castLines.set(enemy.id, line);
      }
      const from = this.center(fromView.root);
      const to = this.center(toView.root);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      line.style.left = `${from.x}px`;
      line.style.top = `${from.y}px`;
      line.style.width = `${Math.hypot(dx, dy)}px`;
      line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    }
    for (const [id, line] of this.castLines) {
      if (live.has(id)) continue;
      line.remove();
      this.castLines.delete(id);
    }
  }

  // A taunting swordsman pulls a faint line from every living enemy while the taunt lasts.
  private updateTauntLines(run: BattleRun): void {
    if (!this.fx) return;
    const live = new Set<string>();
    for (const ally of run.allies) {
      if (!ally.alive || !ally.taunting) continue;
      const toView = this.units.get(ally.id);
      if (!toView) continue;
      for (const enemy of run.enemies) {
        if (!enemy.alive) continue;
        const fromView = this.units.get(enemy.id);
        if (!fromView) continue;
        const key = `${enemy.id}>${ally.id}`;
        live.add(key);
        let line = this.tauntLines.get(key);
        if (!line) {
          line = document.createElement('div');
          line.className = 'fx-line taunt';
          line.style.background = VIEW_TUNE.tauntLineColor;
          line.style.opacity = String(VIEW_TUNE.tauntLineOpacity);
          this.fx.append(line);
          this.tauntLines.set(key, line);
        }
        const from = this.center(fromView.root);
        const to = this.center(toView.root);
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        line.style.left = `${from.x}px`;
        line.style.top = `${from.y}px`;
        line.style.width = `${Math.hypot(dx, dy)}px`;
        line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      }
    }
    for (const [key, line] of this.tauntLines) {
      if (live.has(key)) continue;
      line.remove();
      this.tauntLines.delete(key);
    }
  }

  // Show the events of one step. `animate` is false for the instant run and the hundred, which draw the final state
  // only; the rule number is still kept beside the character.
  play(run: BattleRun, animate: boolean): void {
    for (const event of run.events) {
      const actor = this.units.get(event.actorId);
      if (actor) {
        if (event.rule === null) {
          actor.rule.hidden = true;
        } else {
          actor.rule.hidden = false;
          actor.rule.textContent = t('battle.ruleTag', { n: event.rule + 1 }).trim();
        }
      }
      if (!animate) continue;
      this.playEvent(event);
    }
  }

  private playEvent(event: BattleEvent): void {
    const actorView = this.units.get(event.actorId);
    const actor = this.combatants.get(event.actorId);
    if (!actorView || !actor) return;
    if (event.noMp) this.mark(this.center(actorView.root), t('battle.noMp'));
    if (event.action === 'pushFront') {
      this.push(actorView.root, actor.side);
      return;
    }
    if (event.action === 'trip') {
      this.pulse(actorView.root);
      const targetView = event.targets[0] ? this.units.get(event.targets[0].id) : null;
      if (targetView) this.effectMark(targetView.root, t('battle.delayMark'), 'delay');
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
      this.pulse(actorView.root);
      return;
    }
    const element = elementOfAction(event.action);
    const from = this.center(actorView.root);
    for (const target of event.targets) {
      const targetView = this.units.get(target.id);
      if (!targetView) continue;
      const to = this.center(targetView.root);
      if (event.action === 'heal' || event.action === 'mend') this.line('heal', from, to);
      else if (event.action === 'aoe' || event.action === 'enemyArea') this.shot('magic', from, to);
      else if (actor.attack === 'melee') this.lunge(actorView.root, from, to);
      else if (actor.attack === 'ranged') this.line('ranged', from, to);
      else this.shot('magic', from, to, element);
      this.floatNumber(target, targetView.root, element);
      if (event.interrupted) this.effectMark(targetView.root, t('battle.interruptMark'), 'interrupt');
      if (event.aimMoved) this.effectMark(targetView.root, t('battle.aimMovedMark'), 'aim-moved');
    }
  }

  private createUnit(unit: Combatant, run: BattleRun): UnitView {
    const root = document.createElement('div');
    root.className = `field-unit ${unit.side}`;
    root.dataset.id = unit.id;
    root.dataset.side = unit.side;
    root.addEventListener('click', () => {
      this.selectedId = this.selectedId === unit.id ? null : unit.id;
      this.highlight();
    });

    const status = document.createElement('div');
    status.className = 'unit-status';
    status.style.color = VIEW_TUNE.statusMarkColor;
    status.hidden = true;
    const traits = document.createElement('div');
    traits.className = 'unit-traits';
    const shape = document.createElement('div');
    shape.className = 'unit-shape';
    shape.textContent = mark(unit);
    const name = document.createElement('div');
    name.className = 'unit-name';
    name.textContent = this.label(unit, run);
    const hp = bar('hp');
    const mp = unit.maxMp > 0 ? bar('mp') : null;
    const gauge = bar('gauge');
    const cast = unit.side === 'enemy' ? bar('cast') : null;
    if (cast) cast.bar.hidden = true;
    const castTarget = cast ? document.createElement('span') : null;
    if (castTarget) {
      castTarget.className = 'cast-target';
      castTarget.hidden = true;
    }
    const interrupts = unit.classKind === 'archer' ? document.createElement('span') : null;
    if (interrupts) {
      interrupts.className = 'interrupt-mark';
      interrupts.hidden = true;
    }
    const rule = document.createElement('span');
    rule.className = 'rule-badge';
    rule.hidden = true;

    root.append(rule, status, traits, shape, name, hp.bar);
    if (mp) root.append(mp.bar);
    root.append(gauge.bar);
    if (cast) root.append(cast.bar);
    if (castTarget) root.append(castTarget);
    if (interrupts) root.append(interrupts);
    return {
      root,
      status,
      traits,
      hp: hp.fill,
      mp: mp?.fill ?? null,
      gauge: gauge.fill,
      cast: cast?.bar ?? null,
      castBar: cast?.fill ?? null,
      castTarget,
      interrupts,
      rule,
      place: this.placeKey(unit),
    };
  }

  // An ally keeps its seat while it stands in that seat's row; a member pushed to the other row joins that row's line.
  private placeKey(unit: Combatant): string {
    if (unit.side === 'enemy') return `enemy-${unit.row}`;
    const seat = unit.seat;
    if (seat !== null && seatRow(seat) === unit.row) return `ally-seat-${seat}`;
    return `ally-row-${unit.row}`;
  }

  private placeOf(unit: Combatant): HTMLElement {
    const place = this.places.get(this.placeKey(unit));
    return place ?? this.root;
  }

  private center(element: HTMLElement): Point {
    const base = this.root.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return { x: box.left - base.left + box.width / 2, y: box.top - base.top + box.height / 2 };
  }

  private shot(kind: 'magic' | 'ranged', from: Point, to: Point, element: Element | null = null): void {
    if (!this.fx) return;
    const node = document.createElement('div');
    node.className = `fx-shot ${kind}${element ? ` element-${element}` : ''}`;
    if (element) {
      node.dataset.element = element;
      node.style.background = elementColor(element);
      node.style.boxShadow = `0 0 10px ${elementColor(element)}`;
    }
    node.style.left = `${from.x}px`;
    node.style.top = `${from.y}px`;
    this.fx.append(node);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%)', opacity: 1 },
        { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px)`, opacity: 1 },
      ],
      { duration: VIEW_TUNE.attackSec * 1000, easing: 'ease-in' },
    );
    anim.onfinish = () => node.remove();
  }

  private line(kind: 'heal' | 'ranged', from: Point, to: Point): void {
    if (!this.fx) return;
    const node = document.createElement('div');
    node.className = `fx-line ${kind}`;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    node.style.left = `${from.x}px`;
    node.style.top = `${from.y}px`;
    node.style.width = `${Math.hypot(dx, dy)}px`;
    node.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    this.fx.append(node);
    const anim = node.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: VIEW_TUNE.attackSec * 1000,
      easing: 'ease-out',
    });
    anim.onfinish = () => node.remove();
  }

  private lunge(element: HTMLElement, from: Point, to: Point): void {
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

  private pulse(element: HTMLElement): void {
    const anim = element.animate(
      [{ filter: 'brightness(1)' }, { filter: 'brightness(1.5)' }, { filter: 'brightness(1)' }],
      {
        duration: VIEW_TUNE.attackSec * 1000,
        easing: 'ease-out',
      },
    );
    anim.onfinish = () => element.removeAttribute('style');
  }

  // The clicked character shows the opponents inside its reach with a faint mark.
  private highlight(): void {
    const selected = this.selectedId === null ? null : (this.combatants.get(this.selectedId) ?? null);
    for (const [id, view] of this.units) {
      const unit = this.combatants.get(id);
      const reachable = !!selected && !!unit && selected.side !== unit.side && reachHolds(selected, unit);
      view.root.classList.toggle('selected', selected !== null && selected.id === id);
      view.root.classList.toggle('reachable', reachable);
    }
  }

  // A pushed character slides from its old column into the front and carries a short mark.
  private push(element: HTMLElement, side: Side): void {
    const from = side === 'ally' ? -VIEW_TUNE.pushDist : VIEW_TUNE.pushDist;
    const anim = element.animate([{ transform: `translateX(${from}px)` }, { transform: 'translateX(0)' }], {
      duration: VIEW_TUNE.pushSec * 1000,
      easing: 'ease-out',
    });
    anim.onfinish = () => element.removeAttribute('style');
    this.mark(this.center(element), t('battle.pushMark'));
  }

  private mark(point: Point, text: string): void {
    if (!this.fx) return;
    const node = document.createElement('div');
    node.className = 'push-mark';
    node.textContent = text;
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y - 18}px`;
    this.fx.append(node);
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
  private effectMark(element: HTMLElement, text: string, kind: string): void {
    if (!this.fx) return;
    const point = this.center(element);
    const node = document.createElement('div');
    node.className = `effect-mark ${kind}`;
    node.textContent = text;
    node.style.color = VIEW_TUNE.statusMarkColor;
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y - 22}px`;
    this.fx.append(node);
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%) translateY(0)', opacity: 1 },
        { transform: 'translate(-50%, -50%) translateY(-26px)', opacity: 0 },
      ],
      { duration: VIEW_TUNE.effectMarkSec * 1000, easing: 'ease-out' },
    );
    anim.onfinish = () => node.remove();
  }

  private floatNumber(target: BattleEventTarget, element: HTMLElement, attackElement: Element | null = null): void {
    if (!this.fx) return;
    if (target.effect !== 'blocked' && target.damage <= 0 && target.heal <= 0) return;
    const point = this.center(element);
    const node = document.createElement('div');
    node.className = `float-num ${target.effect}${target.crit ? ' crit' : ''}`;
    const critTag = target.crit ? ` ${t('battle.crit')}` : '';
    if (target.effect === 'blocked') node.textContent = t('battle.blocked');
    else if (target.heal > 0) node.textContent = `+${target.heal}`;
    else if (target.effect === 'strong') node.textContent = `${t('battle.strong')}${critTag} -${target.damage}`;
    else if (target.effect === 'weak') node.textContent = `${t('battle.weak')}${critTag} -${target.damage}`;
    else node.textContent = target.crit ? `${t('battle.crit')} -${target.damage}` : `-${target.damage}`;
    if (target.effect === 'strong' && attackElement) node.style.color = elementColor(attackElement);
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y - 16}px`;
    this.fx.append(node);
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%) translateY(0)', opacity: 1 },
        { transform: 'translate(-50%, -50%) translateY(-26px)', opacity: 0 },
      ],
      { duration: VIEW_TUNE.floatSec * 1000, easing: 'ease-out' },
    );
    anim.onfinish = () => node.remove();
  }
}

function sideHead(side: Side): HTMLElement {
  const head = document.createElement('div');
  head.className = `field-side ${side}`;
  head.textContent = side === 'ally' ? t('battle.allies') : t('battle.enemies');
  return head;
}

function bar(kind: 'hp' | 'mp' | 'gauge' | 'cast'): { bar: HTMLElement; fill: HTMLElement } {
  const root = document.createElement('div');
  root.className = `bar ${kind}`;
  const fill = document.createElement('span');
  root.append(fill);
  return { bar: root, fill };
}

function mark(unit: Combatant): string {
  if (unit.classKind) return t(`field.mark.${unit.classKind}`);
  if (unit.enemyKind) return t(`field.mark.${unit.enemyKind}`);
  return '';
}

// The states that last a while: a taunt, a guard, a cover, or a slowed gauge.
function statusMarks(unit: Combatant): HTMLElement[] {
  const marks: HTMLElement[] = [];
  const add = (text: string): void => {
    const node = document.createElement('span');
    node.className = 'status-mark';
    node.textContent = text;
    marks.push(node);
  };
  if (unit.taunting) add(t('field.taunt'));
  if (unit.guarding) add(t('field.guard'));
  if (unit.covering) add(t('field.cover'));
  if (unit.slowTimer > 0) add(t('field.slow'));
  if (unit.wardTimer > 0) add(t('field.ward'));
  return marks;
}

function traitMarks(unit: Combatant): HTMLElement[] {
  const marks: HTMLElement[] = [];
  if (unit.element) {
    marks.push(elementChip(unit.element, 'element-mark'));
    if (unit.side === 'enemy') marks.push(...weaknessNotes(unit.element));
  }
  for (const trait of unit.traits) {
    const mark = document.createElement('span');
    mark.className = 'trait-mark';
    mark.textContent = t(`trait.mark.${trait}`);
    marks.push(mark);
  }
  return marks;
}
