// The build screen's opponent cards: one for each kind in the match, the encounter or the viewed dungeon floor.
import { enemyStats } from '../../logic/growth.ts';
import { el, t } from '@engine/core/index.ts';
import { ENEMIES } from '../../data/enemies.ts';
import type { EnemyKind, EnemySpawn } from '../../data/types.ts';
import { enemyPlacements, type EnemyPlacement } from '../build/model.ts';
import { elementChip, elementNames } from '../elementHints.ts';
import { foeSourceUrl } from '../monsters.ts';
import { elementMatchups } from '../../logic/elements.ts';
import { pageMode } from './state.ts';
import { isArenaMode, isDungeonMode, currentOpponents, currentEnemyLevel } from './mode.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// One foe card in the top group: its face, name, HP, element and one-line traits.
function foeCard(placement: EnemyPlacement): HTMLElement {
  const def = ENEMIES[placement.kind];
  const card = document.createElement('article');
  card.className = 'arena-enemy foe-card';
  card.dataset.enemyKind = placement.kind;
  const face = document.createElement('img');
  face.className = 'foe-face';
  face.src = foeSourceUrl(placement.kind);
  face.alt = '';
  face.draggable = false;
  face.setAttribute('aria-hidden', 'true');
  const body = document.createElement('div');
  body.className = 'foe-body';
  const head = document.createElement('div');
  head.className = 'foe-head';
  const name = document.createElement('span');
  name.className = 'arena-enemy-name foe-name';
  name.textContent = placement.name;
  head.append(name);
  if (placement.count > 1) {
    const count = document.createElement('span');
    count.className = 'arena-enemy-count foe-count';
    count.textContent = t('board.count', { n: placement.count });
    head.append(count);
  }
  if (def.element) head.append(elementChip(def.element, 'foe-element'));
  const hp = document.createElement('span');
  hp.className = 'foe-hp';
  hp.textContent = `${t('battle.hpLabel')} ${enemyStats(def, currentEnemyLevel()).hp}`;
  head.append(hp);
  body.append(head);
  const feature = document.createElement('p');
  feature.className = 'foe-feature';
  feature.textContent = foeFeatureText(placement.kind);
  body.append(feature);
  card.append(face, body);
  return card;
}

function foeFeatureText(kind: EnemyKind): string {
  const def = ENEMIES[kind];
  const traits = def.traits.map(trait => t(`trait.${trait}`)).join(t('list.sep'));
  const core =
    traits ||
    (kind === 'brute' || kind === 'storm' || kind === 'forestLord'
      ? t(`builder.foeMove.${kind}`)
      : t('enemy.noTraits'));
  if (!def.element) return core;
  const strong = elementMatchups(def.element).strong;
  if (!strong.length) return core;
  return `${core} ${t('enemy.weakTo', { elements: elementNames(strong) })}`;
}

// The opponents in the first group: the arena's match, the trial's encounter or the selected dungeon floor.
export function renderFoeSummary(): void {
  const foes = currentOpponents();
  const showArena = (isArenaMode() || pageMode() === 'trial') && foes.length > 0;
  const showDive = isDungeonMode() && foes.length > 0;
  renderFoeList($('glArenaEnemies'), showArena ? foes : [], showArena);
  renderFoeList($('glDiveFoes'), showDive ? foes : [], showDive);
}

function renderFoeList(box: HTMLElement, opponents: readonly EnemySpawn[], show: boolean): void {
  box.replaceChildren();
  box.hidden = !show;
  if (!show) return;
  for (const placement of enemyPlacements(opponents)) box.append(foeCard(placement));
}
