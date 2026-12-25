import { clamp, el } from '@engine/core/index.ts';
import { INPUT, locked, tapBtn } from '@engine/ui/index.ts';
import { actionOf, defineActions, importBindings } from '@engine/ui/index.ts';
import { KEY_ACTIONS } from '../data/controls.ts';
import { save } from '../core/save.ts';
import { player } from '../actors/player.ts';
import { startReload } from '../actors/firing.ts';
import { cycleMap, map3dWanted, toggleMap, toggleMap3D, updateHint } from './hud.ts';
import { state } from '../flow/state.ts';
import { closeBag, openBag } from '../screens/bag.ts';
import { pause } from '../screens/pause.ts';
import { selectSlot, swapWeapon, useKit, equipNearby, stowNearby } from '../actors/carried.ts';
// Controls: what the keys and touch buttons do in Sector Dive Extended (the input itself is engine/src/ui/input.ts, the key
// bindings engine/src/ui/keymap.ts). The keys are looked up by action (KEY_ACTIONS in src/data/controls.ts), never by code.
defineActions(KEY_ACTIONS);
// reads the saved bindings into the engine (start-up, and after the save is replaced)
export const applyKeyBindings = () => importBindings(save.settings.keys);
// dash request, the dash button held (touch) and for how long, the run kept on after letting it go (touch), and the
// full-stick dash timer
export const controlState = { dashReq: false, dashHeld: false, heldT: 0, runLatch: false, stickT: 0, stickArmed: true };
// dev: the bot is playing: a lost mouse lock or a hidden page does not pause (its buttons still do)
let autoPause = true;
export function setAutoPause(on: boolean) {
  autoPause = on;
}
Object.assign(INPUT, {
  active: () => state === 'play',
  look: (dx: number, dy: number) => {
    if (!player) return;
    player.yaw -= dx;
    player.pitch = clamp(player.pitch - dy, -1.25, 1.25);
  },
  sens: () => save.settings.sens,
  // the mouse lock was lost: pause, unless the game let it go itself for the 3D map (it is dragged with the mouse)
  pause: () => {
    if (autoPause && !map3dWanted()) pause();
  },
  lockChanged: () => updateHint(),
  key: (e: KeyboardEvent) => {
    const action = actionOf(e.code);
    if (e.code === 'Tab') e.preventDefault();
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
      case 'map3d':
        toggleMap3D();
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
// held on after the dash, the button keeps the player running (flow/update.ts)
el('#btnDash').addEventListener('pointerdown', e => {
  controlState.dashHeld = true;
  try {
    el('#btnDash').setPointerCapture(e.pointerId);
  } catch (err) {}
});
const letGoOfDash = () => {
  controlState.dashHeld = false;
};
for (const type of ['pointerup', 'pointercancel']) el('#btnDash').addEventListener(type, letGoOfDash);
// (the engine lets go of its own keys and buttons at the same times)
window.addEventListener('blur', letGoOfDash);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) letGoOfDash();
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
el('#mini').addEventListener('click', () => cycleMap());
el('#bigmap').addEventListener('click', () => cycleMap());
window.addEventListener(
  'wheel',
  () => {
    if (state === 'play' && locked) swapWeapon();
  },
  { passive: true },
);
