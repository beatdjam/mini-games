// The middle of the screen: the crosshair, what a round did, and the side a blow came from
import { el, t } from '@engine/core/index.ts';
import type * as THREE from 'three';
import type { Game, GameEvent } from '../../logic/types.ts';
import { isOpen, opening } from './opening.ts';
import { replay, setClass, setStyle } from './text.ts';

const GAP_MIN = 5; // px from the middle to the lines of the crosshair
const ARC_MS = 1300;

export interface Sight {
  draw: (g: Game, on: boolean) => void;
  shot: (e: Extract<GameEvent, { type: 'shot' }>, g: Game) => void;
  hurtFrom: (yaw: number) => void; // rad from the way the player looks, + to the left
  clear: () => void;
}
export function createSight(camera: THREE.PerspectiveCamera): Sight {
  const cross = el('#cross');
  const hit = el('#hit');
  const word = el('#hit span');
  const arcs = el('#arcs');
  return {
    draw(g, on) {
      const { p } = g;
      const busy = p.doing === 'heal' || p.doing === 'chant' || p.doing === 'use';
      setStyle(cross, 'opacity', on && !busy ? (0.5 + p.aim * 0.5).toFixed(2) : 0);
      setClass(cross, on && isOpen(g) && !!g.altar ? 'open' : '');
      // the lines stand where the round may stray to
      const gap = (Math.tan(p.spread) / Math.tan((camera.fov * Math.PI) / 360)) * (innerHeight / 2);
      setStyle(cross, '--gap', `${Math.max(GAP_MIN, gap).toFixed(1)}px`);
    },
    shot(e, g) {
      const { hit: what, ammo } = e;
      if (what === 'none' || what === 'wall' || what === 'pool') return;
      const useless = what === 'anomaly' && (ammo === 'ball' || (!!g.altar && ammo !== g.chosen.bind));
      const binds = what === 'anomaly' && !useless && !!g.altar;
      const shallow = binds && opening(g) !== null && !isOpen(g);
      const kind = useless
        ? 'none'
        : shallow
          ? 'shallow'
          : binds
            ? 'bind'
            : what === 'shroud'
              ? 'cloth'
              : what === 'head'
                ? 'head'
                : 'hit';
      hit.dataset.kind = kind;
      word.textContent =
        kind === 'none'
          ? t('hud.noEffect')
          : kind === 'cloth'
            ? t('hud.shroud')
            : kind === 'shallow'
              ? t('hud.shallow')
              : '';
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
