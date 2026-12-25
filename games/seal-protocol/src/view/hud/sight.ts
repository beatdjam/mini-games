// The middle of the screen: the crosshair, what a round did, and the side a blow came from
import { el, t } from '@engine/core/index.ts';
import type * as THREE from 'three';
import { words } from '../../i18n/words.ts';
import type { Game, GameEvent } from '../../logic/types.ts';
import { replay, setClass, setStyle } from './text.ts';

const GAP_MIN = 5; // px from the middle to the lines of the crosshair
const ARC_MS = 1300;
const DENY_MS = 350; // between two sounds of a round that does nothing

type Shot = Extract<GameEvent, { type: 'shot' }>;
function wordFor(kind: string, { ammo, why }: Shot, g: Game): string {
  if (kind === 'cloth') return t('hud.shroud');
  if (kind === 'shallow') return t('hud.shallow');
  if (kind !== 'none') return '';
  if (why === 'far') return t('hud.far');
  return g.altar ? t('hud.cannotBind', { name: words().seal[ammo].name }) : t('hud.noEffect');
}

export interface Sight {
  draw: (g: Game, on: boolean) => void;
  shot: (e: Shot, g: Game) => void;
  hurtFrom: (yaw: number) => void; // rad from the way the player looks, + to the left
  clear: () => void;
}
export function createSight(camera: THREE.PerspectiveCamera, denied: () => void): Sight {
  const cross = el('#cross');
  const hit = el('#hit');
  const word = el('#hit span');
  const arcs = el('#arcs');
  let deniedAt = 0;
  function deny(): void {
    const now = performance.now();
    if (now - deniedAt < DENY_MS) return;
    deniedAt = now;
    denied();
  }
  return {
    draw(g, on) {
      const { p } = g;
      const busy = p.doing === 'heal' || p.doing === 'chant' || p.doing === 'use';
      setStyle(cross, 'opacity', on && !busy ? (0.5 + p.aim * 0.5).toFixed(2) : 0);
      setClass(cross, on && g.anomaly.open > 0 && !!g.altar ? 'open' : '');
      // the lines stand where the round may stray to
      const gap = (Math.tan(p.spread) / Math.tan((camera.fov * Math.PI) / 360)) * (innerHeight / 2);
      setStyle(cross, '--gap', `${Math.max(GAP_MIN, gap).toFixed(1)}px`);
    },
    shot(e, g) {
      const { hit: what, ammo, why } = e;
      if (what === 'none' || what === 'wall' || what === 'pool') return;
      const useless = what === 'anomaly' && (why === 'ammo' || why === 'far' || ammo === 'ball' || !g.altar);
      const kind =
        what === 'head'
          ? 'head'
          : what === 'shroud'
            ? 'cloth'
            : what !== 'anomaly'
              ? 'hit'
              : useless
                ? 'none'
                : why === 'closed'
                  ? 'shallow'
                  : 'bind';
      hit.dataset.kind = kind;
      word.textContent = wordFor(kind, e, g);
      if ((useless && g.altar) || kind === 'cloth') deny();
      replay(hit);
    },
    hurtFrom(yaw) {
      const arc = document.createElement('i');
      arc.style.transform = `rotate(${((-yaw * 180) / Math.PI).toFixed(0)}deg)`;
      arcs.append(arc);
      setTimeout(() => arc.remove(), ARC_MS);
    },
    clear() {
      hit.classList.remove('on');
      arcs.replaceChildren();
    },
  };
}
