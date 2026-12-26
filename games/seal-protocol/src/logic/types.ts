// The state of a dive, and what the rules tell the picture and the sound. Everyone builds against this file: the rules
// write the state, the view only reads it. Metres, seconds, radians; y is up; yaw 0 looks to -z and grows to the left.
import type { Rng } from '@engine/core/index.ts';
import type { AmmoId, CalmId, FoeKind, KindId, PlaceId, RoomId, SealId } from '../data/ids.ts';
import type { School } from '../data/school/types.ts';

export interface Vec {
  x: number;
  y: number;
  z: number;
}
export interface Controls {
  mx: number; // -1..1, + to the right of where the player looks
  mz: number; // -1..1, + forward
  yaw: number;
  pitch: number; // + looks up
  fire: boolean; // held
  aim: boolean; // held
  sprint: boolean; // held
  crouch: boolean; // held or toggled by the app
  use: boolean; // held: search, set the altar, chant, leave
  reload: boolean; // pressed this step
  ammo: AmmoId | null; // asks to change to this kind this step
  light: boolean; // pressed: the torch on or off
  bell: boolean; // pressed: rings the kagura bell
  heal: boolean; // pressed: starts to bandage
}

export type Doing = 'none' | 'reload' | 'heal' | 'use' | 'chant' | 'stagger';
export interface Player extends Vec {
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  hp: number; // 0..100
  crouch: number; // 0 standing .. 1 down
  aim: number; // 0 hip .. 1 sights
  sprinting: boolean;
  torch: boolean;
  doing: Doing;
  doT: number; // s into it
  doFor: number; // s it takes
  ammo: AmmoId; // the kind in the gun
  mag: number;
  reserve: Record<AmmoId, number>; // rounds outside the gun
  nextAmmo: AmmoId; // what the reload puts in
  spread: number; // rad: how far a round can stray now
  bandages: number;
  bellT: number; // s since the bell was rung
  hurtT: number; // s since the last hit
  // rad: how far this step's round threw the view (0 without one). The app adds it to its own yaw and pitch after a step
  kick?: { up: number; side: number };
}

export type FoeState = 'rise' | 'walk' | 'wind' | 'strike' | 'reel' | 'dead';
export interface Foe extends Vec {
  id: number;
  kind: FoeKind;
  yaw: number;
  hp: number;
  maxHp: number;
  state: FoeState;
  stateT: number; // s in the state
  shroud: number; // the veil's cloth, 1 whole .. 0 torn
}

// hidden: nowhere. sign: heard, not seen. roam: seen, looking for the player. hunt: coming at them. reel: shot, slowed.
// bound: held by the binding. gone: taken itself away for a while. sealed: over.
export type AnomalyState = 'hidden' | 'sign' | 'roam' | 'hunt' | 'strike' | 'reel' | 'bound' | 'gone' | 'sealed';
export interface Anomaly extends Vec {
  kind: KindId;
  yaw: number;
  state: AnomalyState;
  stateT: number;
  bind: number; // 0..100
  wrath: number; // 0..1, from wrong protocols: faster and bigger
  // mikaeri: 1 while it is watched. yobigoe: how sure it is of the last sound. hikui: how much light it has eaten
  charge: number;
  // 0..1: how open it is to the binding: 1 while its own rule has caught it out, 0 else
  open: number;
  goal: Vec | null; // where it goes now
}

export interface Protocol {
  kind: KindId | null;
  bind: SealId | null;
  calm: CalmId | null;
  place: PlaceId | null;
}
export type Slot = keyof Protocol;
// where a clue for a slot that is still open can be found
export interface Lead {
  slot: Slot;
  room: RoomId;
}
export interface Candidates {
  kind: KindId[];
  bind: SealId[];
  calm: CalmId[];
  place: PlaceId[];
}

export type PropKind = 'trace' | 'pool' | 'paper' | 'relic' | 'supply' | 'loot' | 'switch' | 'exit';
export interface Prop extends Vec {
  id: string;
  kind: PropKind;
  room: RoomId;
  what: string; // which trace, paper, relic, supply or loot it is
  done: boolean; // searched, taken, washed away
  need: number; // s of `use`
}

export interface Altar extends Vec {
  place: PlaceId;
  chant: number; // s chanted so far
  caseShut?: number; // s until the case opens again, after a wrong protocol; 0 or none: it is open
  candles: boolean; // lit: they draw hikui, which eats them; `use` lights them again
}

export type Stage = 'enter' | 'search' | 'seal' | 'leave' | 'out' | 'dead';
export interface Game {
  seed: number;
  rng: Rng;
  t: number;
  stage: Stage;
  school: School;
  p: Player;
  foes: Foe[];
  anomaly: Anomaly;
  taint: number; // 0..100
  truth: { kind: KindId; bind: SealId; calm: CalmId; place: PlaceId };
  left: Candidates; // what the clues have not ruled out
  chosen: Protocol; // what the player has picked in the notebook
  clues: Clue[]; // in the order they were found
  props: Prop[];
  lit: Partial<Record<RoomId, boolean>>; // rooms whose lamps are on
  relics: CalmId[]; // carried
  loot: string[]; // carried
  altar: Altar | null;
  near: Prop | null; // what `use` would act on now
  kills: number;
  emit: (event: GameEvent) => void;
}
export interface Clue {
  slot: Slot;
  what: string; // the prop's `what`
  ruledOut: string | null; // the candidate it crossed off
  t: number;
}

export type BindFault = 'ammo' | 'far' | 'closed';
// the one thing to do next at the altar: change the rounds, bring it near, shoot it, step to the altar, turn to it, chant
export type SealStep = 'ammo' | 'lure' | 'bind' | 'near' | 'face' | 'chant';
export type GameEvent =
  | {
      type: 'shot';
      ammo: AmmoId;
      from: Vec;
      to: Vec;
      hit: 'none' | 'wall' | 'foe' | 'head' | 'shroud' | 'anomaly' | 'pool';
      // a hit on the anomaly while the altar stands that did not bind in full: another kind of round than the chosen one,
      // the anomaly too far from the altar, or not open (it binds a little)
      why?: BindFault;
    }
  | { type: 'dry' } // the trigger, and no round
  | { type: 'reload'; phase: 'start' | 'end'; ammo: AmmoId }
  | { type: 'step'; at: Vec; loud: number } // loud: how far it carries (m)
  | { type: 'noise'; at: Vec; loud: number; what: 'shot' | 'bell' | 'glass' | 'step' | 'break' }
  | { type: 'bell'; answer: number } // 0..1: how near the true place is
  | { type: 'torch'; on: boolean }
  | { type: 'lamp'; room: RoomId; on: boolean }
  | { type: 'eaten'; at: Vec; room: RoomId | null } // a light the anomaly ate
  | { type: 'foe'; what: 'rise' | 'wind' | 'strike' | 'reel' | 'dead'; id: number; at: Vec }
  | {
      type: 'anomaly';
      what:
        | 'sign'
        | 'appear'
        | 'hunt'
        | 'strike'
        | 'reel'
        | 'bound'
        | 'loose'
        | 'gone'
        | 'rage'
        | 'sealed'
        | 'open'
        | 'shut';
    }
  | { type: 'blink' } // the player's eyes close for a moment (mikaeri)
  | { type: 'hurt'; by: FoeKind | 'anomaly'; damage: number; from: Vec }
  | { type: 'healed' }
  | { type: 'found'; prop: Prop; clue: Clue | null }
  | { type: 'solved'; slot: Slot } // one candidate is left
  | { type: 'altar'; place: PlaceId }
  | { type: 'fed'; by: number; gain: number } // a shade fell while the binding held: it holds longer
  | { type: 'candles'; on: boolean }
  // a shade was put down at the sealing: what it gave to the binding (0..100)
  | { type: 'fed'; by: number; gain: number }
  | { type: 'spare'; ammo: SealId; rounds: number } // taken from the altar's case
  | { type: 'chant'; on: boolean }
  | { type: 'wrong'; slot: Slot; was: string }
  | { type: 'taint'; level: 0 | 1 | 2 }
  | { type: 'stage'; stage: Stage };
