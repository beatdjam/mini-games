// Whoever has not sealed anything yet hears each step of the sealing from Seo, one at a time, as it comes up
import type { Game } from '../../logic/types.ts';
import { nameOf } from './clueText.ts';
import { type Verb, verbNow } from './sealPanel.ts';

const SETTLE = 0.6; // s a step must stand before he speaks
const SAID_AS: Partial<Record<Verb, string>> = {
  clear: 'seal-clear',
  swap: 'seal-swap',
  wait: 'seal-wait',
  reels: 'seal-reels',
  spare: 'seal-spare',
  restock: 'seal-spare',
  shoot: 'seal-shoot',
  rebind: 'seal-rebind',
  closer: 'seal-closer',
  chantNow: 'seal-chant',
};
export interface SealCalls {
  tick: (g: Game, dt: number) => void;
  reset: () => void;
}
export function createSealCalls(once: (key: string, values: Record<string, string>) => void): SealCalls {
  let verb: Verb | null = null;
  let stood = 0;
  return {
    tick(g, dt) {
      const now = verbNow(g);
      stood = now === verb ? stood + dt : 0;
      verb = now;
      const { kind, bind } = g.chosen;
      if (!now || stood < SETTLE || !kind || !bind) return;
      const key = now === 'lure' ? `seal-lure-${kind}` : SAID_AS[now];
      if (key) once(key, { seal: nameOf('bind', bind) });
    },
    reset() {
      verb = null;
      stood = 0;
    },
  };
}
