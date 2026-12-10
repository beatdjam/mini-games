// A development sample: the six battlefield backgrounds side by side. Open it with ?dev=fields. Everything here is
// provisional (仮); the page and the top do not link to it.
import { BATTLE_BACKDROPS, type BattleBackdropId } from '../data/view.ts';
import { buildBackground } from './field.ts';

const FIELD_ORDER: readonly BattleBackdropId[] = ['yard', 'forest', 'highland', 'crypt', 'storm', 'cave'];
const SAMPLE_WIDTH = 480;
const SAMPLE_HEIGHT = 270;

export function startFieldSample(): void {
  const app = document.getElementById('glApp');
  if (!app) return;
  app.replaceChildren();

  const head = document.createElement('h1');
  head.className = 'title';
  head.textContent = 'Battlefield backgrounds';
  const grid = document.createElement('div');
  grid.className = 'field-sample-grid';
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
  grid.style.gap = '12px';

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const id of FIELD_ORDER) {
    const figure = document.createElement('figure');
    figure.className = 'field-sample';
    figure.dataset.field = id;
    figure.style.margin = '0';
    figure.style.border = '1px solid var(--gl-line-soft)';
    figure.style.borderRadius = 'var(--gl-radius)';
    figure.style.overflow = 'hidden';
    figure.style.background = 'var(--gl-sunk)';

    const canvas = buildBackground(id, SAMPLE_WIDTH, SAMPLE_HEIGHT, dpr);
    canvas.className = 'field-sample-canvas';
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = 'auto';

    const caption = document.createElement('figcaption');
    caption.className = 'field-sample-caption';
    caption.style.padding = '4px 8px';
    caption.style.fontSize = 'var(--gl-font-small)';
    caption.style.color = 'var(--gl-muted)';
    caption.textContent = `${id} / ${BATTLE_BACKDROPS[id].shape}`;

    figure.append(canvas, caption);
    grid.append(figure);
  }
  app.append(head, grid);
}
