// The fight screen's log: one line for each event of a step. The weak point, the crit and the interrupt stay in their
// own colors, and a stopped cast reads as one plain line. The words of a line are a pure model; the draw function
// below makes the DOM from it.
import { t } from '@engine/core/index.ts';
import type { BattleEvent } from '../../logic/battle.ts';

export interface EventText {
  text: string;
  // The text keeps its own color in a span; '' keeps a span with no color, and left out, it is a plain text node.
  className?: string;
}

export interface EventLineModel {
  className: string;
  // A stopped cast reads as one plain line; the other lines keep their colored pieces apart.
  plain: string | null;
  segments: EventText[];
}

// The rule tag before an action: the numbered rule that held, or the fixed last row's word. An enemy's own action
// carries no tag.
function ruleTag(event: BattleEvent): string {
  if (event.fallback) return t('battle.ruleOther');
  return event.rule === null ? '' : t('battle.ruleTag', { n: event.rule + 1 });
}

// The words of a log line. The labels name the characters as the stage does; an unknown id stays as its own name.
export function eventLineModel(event: BattleEvent, labels: ReadonlyMap<string, string>): EventLineModel {
  const label = (id: string): string => labels.get(id) ?? id;
  if (event.interrupted && event.targets.length) {
    return { className: 'log-line log-interrupt', plain: formatEvent(event, labels), segments: [] };
  }
  const actor = label(event.actorId);
  const rule = ruleTag(event);
  const action = t(`action.${event.action}`);
  const segments: EventText[] = [{ text: `${actor} ${rule}${action} → ` }];
  if (!event.targets.length) {
    segments.push({ text: t('battle.noTarget') });
  } else {
    event.targets.forEach((target, index) => {
      if (index) segments.push({ text: t('list.sep') });
      const name = label(target.id);
      if (target.effect === 'blocked') {
        segments.push({ text: `${name} ${t('battle.blocked')}` });
      } else if (target.heal > 0) {
        segments.push({ text: t('battle.heal', { target: name, n: target.heal }) });
      } else if (target.damage > 0) {
        segments.push({ text: t('battle.damageBefore', { target: name }) });
        const className =
          target.effect === 'strong'
            ? 'log-weak'
            : target.effect === 'weak'
              ? 'log-faint'
              : target.crit
                ? 'log-crit'
                : '';
        segments.push({ text: t('battle.damageValue', { n: target.damage }), className });
        if (target.effect === 'strong') segments.push({ text: ` ${t('battle.strong')}`, className: 'log-weak' });
        if (target.crit) segments.push({ text: ` ${t('battle.crit')}`, className: 'log-crit' });
        if (target.effect === 'weak') segments.push({ text: ` ${t('battle.weak')}`, className: 'log-faint' });
      } else {
        segments.push({ text: name });
      }
    });
  }
  if (event.delayed) segments.push({ text: ` ${t('battle.delayed')}`, className: 'log-faint' });
  if (event.aimMoved) segments.push({ text: ` ${t('battle.aimMoved')}`, className: 'log-faint' });
  return { className: 'log-line', plain: null, segments };
}

// One line of the log, built from the model.
export function eventLine(event: BattleEvent, labels: ReadonlyMap<string, string>): HTMLElement {
  const model = eventLineModel(event, labels);
  const line = document.createElement('div');
  line.className = model.className;
  if (model.plain !== null) {
    line.textContent = model.plain;
    return line;
  }
  for (const segment of model.segments) {
    if (segment.className === undefined) {
      line.append(document.createTextNode(segment.text));
      continue;
    }
    const span = document.createElement('span');
    span.className = segment.className;
    span.textContent = segment.text;
    line.append(span);
  }
  return line;
}

// The whole line as one plain string, with the weak point, crit and interrupt kept only as words.
function formatEvent(event: BattleEvent, labels: ReadonlyMap<string, string>): string {
  const label = (id: string): string => labels.get(id) ?? id;
  const actor = label(event.actorId);
  const rule = ruleTag(event);
  const action = t(`action.${event.action}`);
  const targets = event.targets.length
    ? event.targets
        .map(target => {
          const name = label(target.id);
          if (target.effect === 'blocked') return `${name} ${t('battle.blocked')}`;
          if (target.heal > 0) return t('battle.heal', { target: name, n: target.heal });
          if (target.damage > 0) {
            const tags: string[] = [];
            if (target.effect === 'strong') tags.push(t('battle.strong'));
            if (target.effect === 'weak') tags.push(t('battle.weak'));
            if (target.crit) tags.push(t('battle.crit'));
            const damage = `${t('battle.damageBefore', { target: name })}${t('battle.damageValue', { n: target.damage })}`;
            return `${damage}${tags.map(tag => ` ${tag}`).join('')}`;
          }
          return name;
        })
        .join(t('list.sep'))
    : t('battle.noTarget');
  if (event.interrupted && event.targets.length) {
    const target = label(event.targets[0].id);
    const cast = t(`battle.cast.${event.interruptedCast ?? 'generic'}`);
    return t('battle.interruptLog', { actor, rule, action, target, cast });
  }
  const effects: string[] = [];
  if (event.delayed) effects.push(t('battle.delayed'));
  if (event.aimMoved) effects.push(t('battle.aimMoved'));
  return t('battle.event', { actor, rule, action, targets }) + effects.map(effect => ` ${effect}`).join('');
}
