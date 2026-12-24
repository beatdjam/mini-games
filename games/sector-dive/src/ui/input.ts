import { clamp, el } from '@engine/core/index.ts';
import { INPUT, locked, tapBtn } from '@engine/ui/index.ts';
import { actionOf, defineActions, importBindings } from '@engine/ui/index.ts';
import { KEY_ACTIONS } from '../data/controls.ts';
import { save } from '../core/save.ts';
import { player } from '../actors/player.ts';
import { startReload } from '../actors/firing.ts';
import { equipNearby, selectSlot, stowNearby, swapWeapon, useKit } from '../actors/gear.ts';
import { controlState } from './controlState.ts';
import { toggleMap, updateHint } from './hud.ts';
import { state } from '../flow/state.ts';
import { closeBag, openBag } from '../screens/bag.ts';
import { pause } from '../screens/pause.ts';
// Controls: what the keys and touch buttons do in Sector Dive (the input itself is engine/src/ui/input.ts, the key
// bindings engine/src/ui/keymap.ts). The keys are looked up by action (KEY_ACTIONS in src/data/controls.ts), never by code.
defineActions(KEY_ACTIONS);
// reads the saved bindings into the engine (start-up, and after the save is replaced)
export const applyKeyBindings = () => importBindings(save.settings.keys);
Object.assign(INPUT, {
  active: () => state === 'play',
  look: (dx: number, dy: number) => {
    if (!player) return;
    player.yaw -= dx;
    player.pitch = clamp(player.pitch - dy, -1.25, 1.25);
  },
  sens: () => save.settings.sens,
  pause: () => pause(),
  lockChanged: () => updateHint(),
  key: (e: KeyboardEvent) => {
    const action = actionOf(e.code);
    if (e.code === 'Tab') e.preventDefault();
    // a held key acts once (it used up every med kit, or flicked the bag open and shut); only the dash repeats
    if (e.repeat && action !== 'dash') return;
    if (state === 'bag' && (action === 'bag' || e.code === 'Escape')) {
      closeBag();
      return;
    }
    if (state !== 'play') return;
    // Esc always pauses, whatever the bindings say (the key dialog cannot bind it, and it frees the mouse anyway)
    if (e.code === 'Escape') {
      pause();
      return;
    }
    switch (action) {
      case 'dash':
        controlState.dashReq = true;
        e.preventDefault();
        break;
      case 'swap':
        swapWeapon();
        break;
      case 'slot1':
        selectSlot(0);
        break;
      case 'slot2':
        selectSlot(1);
        break;
      case 'reload':
        startReload();
        break;
      case 'stow':
        stowNearby();
        break;
      case 'equip':
        equipNearby();
        break;
      case 'kit':
        useKit();
        break;
      case 'map':
        toggleMap();
        break;
      case 'bag':
        openBag();
        break;
      case 'pause':
        pause();
        break;
    }
  },
});
tapBtn(el('#btnDash'), () => {
  controlState.dashReq = true;
});
tapBtn(el('#btnReload'), () => {
  if (state === 'play') startReload();
});
tapBtn(el('#btnKit'), useKit);
tapBtn(el('#btnEquip'), equipNearby);
tapBtn(el('#btnStow'), stowNearby);
[0, 1].forEach(k => tapBtn(el('#w' + k), () => selectSlot(k)));
el('#btnPause').addEventListener('click', () => {
  if (state === 'play') pause();
});
el('#btnBag').addEventListener('click', () => {
  if (state === 'play') openBag();
});
el('#mini').addEventListener('click', () => toggleMap());
el('#bigmap').addEventListener('click', () => toggleMap());
window.addEventListener(
  'wheel',
  () => {
    if (state === 'play' && locked) swapWeapon();
  },
  { passive: true },
);
