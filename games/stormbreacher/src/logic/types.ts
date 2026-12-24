// The state of a sortie. The rules change it, the view reads it.
import type { Mission } from '../data/areas.ts';
import type { MarchId } from '../data/routes.ts';
import type { EnemyKind } from '../data/tune.ts';

export type { Mission } from '../data/areas.ts';

export type Phase = 'play' | 'lost' | 'won';
export type LostWhy = 'mech' | 'squad' | 'wounded' | 'convoy';

// What the player asks for in one step. mx / mz: -1..1 to the right / forward of `yaw`.
export interface Controls {
  mx: number;
  mz: number;
  yaw: number;
  fire: boolean; // with the shield up: let the pressure go
  guard: boolean;
  dash: boolean;
  aim: Enemy | null; // the enemy right under the crosshair, if any
}

// a charge in progress
export interface Charge {
  pressure: number;
  crit: boolean;
  fx: number;
  fz: number;
  left: number; // metres still to go
  hit: Set<number>; // ids of the enemies already run down
  broke: number; // index of the wall it went through (-1: none)
}
export interface Mech {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  hurtT: number; // seconds since the last hit
  guard: number; // the shield: 0 down .. 1 up
  press: number; // 0..100
  took: number; // the pressure this one stand has taken
  over: number; // seconds at 100
  broken: number; // seconds until the burst shield works again
  dashT: number;
  dashWait: number;
  dashX: number;
  dashZ: number;
  push: number; // knocked back at this speed (m/s)
  charge: Charge | null;
  fireBuffer: number; // a press just before the shield is up still counts for this long
  fireWas: boolean;
  shell: boolean; // a great gun's shell is on the shield
}

export type ManTask =
  | 'follow' // behind the mech
  | 'assault' // running through a hole
  | 'plant' // setting charges
  | 'post' // at the sandbags
  | 'fetch' // out to bring a wounded man home
  | 'cheer'
  | 'watch'; // the drill: looks on
interface Person {
  id: number;
  name: string; // a name id (data/names.ts)
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  dead: boolean;
  deadT: number;
  fear: number; // 1 when hit, down to 0 in a second
}
export interface Man extends Person {
  task: ManTask;
  maxHp: number;
  vet: boolean; // came through the beach
  slot: number;
  speed: number;
  crouch: number; // 0 standing .. 1 down
  aiming: boolean;
  aimHold: number;
  cd: number; // seconds to the next shot
  gx: number; // where the task sends him
  gz: number;
  until: number; // assault: until this time
  rushUntil: number; // runs flat out until this time
  spot: number; // plant: which of the four places
  farT: number;
  load: Wounded | null; // fetch: whom
  hooked: boolean; // fetch: has hold of him
}
export interface Wounded extends Person {
  outside: boolean;
  by: number; // id of the man who is fetching him (0: nobody)
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  r: number;
  h: number;
  t: number;
  cd: number;
  flash: number;
  target: Mech | Person | Truck | null;
  doom: number; // the squad's charges end it at this time (0: no)
  // grunt
  gx: number;
  gz: number;
  hold: number;
  flank: number; // the side it likes to stand on (angle from straight ahead)
  siege: number; // -1 / 1: comes at the sappers from this side (0: no)
  shots: number; // left in this volley
  levelled: boolean;
  drop: Drop | null; // on its way down from the wall
  lift: number; // height above the ground while it comes down
  // nest
  offset: number; // where in its cycle it starts (s)
  range: number;
  cycleWas: number;
  warm: number; // 0..1, about to fire
  firing: boolean;
  // tank
  stop: number; // drives up to this z
  turret: number;
  lock: number; // seconds to the shot (0: not aiming)
  // ram
  overBags: boolean;
  near: number; // hound: distance to its victim
}
export interface Drop {
  t: number;
  sec: number;
  fromX: number;
  fromZ: number;
  height: number;
}

export interface Bullet {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ours: boolean;
  damage: number;
  pressure: number; // what the shield gets from it
  life: number;
  shell: boolean;
  passed: boolean; // went over a crouching man once
}
export interface MortarZone {
  x: number;
  z: number;
  r: number;
  t: number;
  sec: number;
}

export interface WallPart {
  x0: number;
  x1: number;
  cx: number;
  need: number;
  alive: boolean;
  fuse: number; // how far it is prepared, 0..1: the sappers' work
}
export interface Wall {
  id: number;
  z: number;
  height: number;
  opens: 'charge' | 'sappers' | 'shell';
  parts: WallPart[];
  gap: WallPart | null; // the part the squad goes through
}

export type ObjectiveKey =
  | 'wire'
  | 'toCrack'
  | 'sappers'
  | 'blast'
  | 'sweep'
  | 'tank'
  | 'toThin'
  | 'toThick'
  | 'stand'
  | 'gate'
  | 'gateAim'
  | 'gateBack'
  | 'church'
  | 'front'
  | 'left'
  | 'rescue'
  | 'dark'
  | 'rumble'
  | 'walker'
  | 'walkerAim'
  | 'walkerBack'
  | 'drillWait'
  | 'drillTake'
  | 'drillThrow'
  | 'drillCharge'
  | 'drillThrough'
  | 'drillShell'
  | 'drillBack'
  | 'march' // go on
  | 'escort'
  | 'barricade'
  | 'snipers'
  | 'holdOut'
  | 'cannon'
  | 'cannonAim'
  | 'cannonBack'
  | 'engine'
  | 'palace';
export type AltKey = 'crack' | 'thin' | 'thick' | 'ramReady' | 'ramWait';
export interface Objective {
  key: ObjectiveKey;
  x: number;
  z: number;
  need?: number; // the pressure that does it
  fuse?: number; // sappers: how far along
  dawn?: number; // 0..1 of the night
  home?: { done: number; all: number; left: number }; // rescue
  hits?: number; // walker, great guns
  y?: number; // how high it stands (great guns)
  hitsOf?: number; // how many it takes in all (default: the walker's three)
  targets?: number; // drill: boards still standing
  alt?: { key: AltKey; x: number; z: number }; // a second mark
}

export interface Salvo {
  st: 'rest' | 'aim' | 'fire';
  t: number;
  line: number; // enemies in it
}
export interface SapperJob {
  wall: Wall;
  part: WallPart;
  nextWave: number;
  side: number;
  waves: number;
}
export interface Blowing {
  wall: Wall;
  part: WallPart;
  t: number;
  lit: boolean; // the fuse burns; then the hole is open and has to be swept
}
export interface GateGun {
  // aims, is caught, waits on the shield, flies back (broken: the drill's gun after that); the gate is open, the mech
  // runs in
  st: 'idle' | 'aim' | 'catch' | 'hold' | 'back' | 'broken' | 'open' | 'fly' | 'done';
  t: number;
  x: number;
  z: number;
  fx: number;
  fz: number;
  left: number;
}
export interface Walker {
  x: number;
  z: number;
  st: 'walk' | 'aim' | 'fall';
  t: number;
  hits: number;
  shots: number;
  tx: number;
  tz: number;
  fall: number;
}
// a lorry of the convoy
export interface Truck {
  id: number;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  speed: number;
}
// a great gun of the marches: the gunboat's, the train's, the palace's
export interface Cannon {
  kind: 'boat' | 'car' | 'palace';
  x: number;
  y: number; // of the muzzle
  z: number;
  st: 'wait' | 'aim' | 'dead';
  t: number;
  tx: number; // what it aims at
  tz: number;
  hits: number;
  need: number; // hits that silence it
}
export interface MarchCheckpoint {
  part: number;
  x: number;
  z: number;
  men: { name: string; vet: boolean }[];
  trucks: Truck[];
  cannons: Cannon[]; // the wrecks of the parts before
  walls: { open: boolean; alive: boolean[] }[];
  fallen: string[];
  lost: number;
}
export interface March {
  id: MarchId;
  part: number;
  t: number; // seconds into the part
  flags: Record<string, boolean>;
  trickle: number; // seconds to the next small wave
  quiet: number; // seconds without a gun that fills the shield
  gunSide: number; // where the next gunner sits (-1 left, 1 right)
  trucks: Truck[];
  cannons: Cannon[];
  thrownAt: Cannon | null; // the gun a caught shell was sent back to
  checkpoint: MarchCheckpoint;
}
export interface Checkpoint {
  x: number;
  z: number;
  zone: number;
  men: number;
  flags: Record<string, boolean>;
}
export interface NightCheckpoint {
  part: number;
  men: { name: string; vet: boolean }[];
  wounded: Wounded[];
  fallen: string[];
  lost: number;
}
export interface Night {
  part: number;
  t: number; // seconds into the part
  flags: Record<string, boolean>;
  beat: number;
  toFetch: number;
  fetched: number;
  dark: number;
  walker: Walker | null;
  ramSeen: boolean;
  checkpoint: NightCheckpoint;
}

export type Speaker = 'sergeant' | 'hq' | 'man';
export interface RadioLine {
  name?: string; // of the man who speaks (his name id)
  who: Speaker;
  key: string; // radio.<key> in the language files
  sec: number;
  now: boolean; // cuts into what is being said
}

// What the rules tell the screen and the speakers.
export interface GameEvents {
  radio: RadioLine;
  guard: { up: boolean };
  returnFire: { k: number };
  crit: { k: number };
  shatter: null;
  charge: { k: number; crit: boolean };
  chargeTick: { k: number };
  chargeEnd: { x: number; z: number; r: number; k: number; crit: boolean };
  bounce: { need: number; fuse: number };
  deny: { need: number };
  dash: null;
  hurt: { damage: number; yaw: number };
  mechHit: Bullet;
  block: { x: number; y: number; z: number; pressure: number; shell: boolean; k: number };
  manHit: Bullet;
  manDown: Person;
  hit: { x: number; y: number; z: number; e: Enemy; ours: boolean };
  spat: { x: number; y: number; z: number; ours: boolean };
  dirt: { x: number; y: number; z: number; ours: boolean };
  boom: { x: number; z: number; s: number; mortar: boolean };
  kill: { e: Enemy; src: DamageSource };
  salvage: { n: number };
  pierced: Enemy;
  nestGun: Enemy;
  gruntGun: Enemy;
  aimFlash: Enemy;
  land: Enemy;
  tankAim: Enemy;
  tankGun: { x: number; y: number; z: number };
  doomed: Enemy;
  order: Enemy;
  rifle: Man;
  mortar: null;
  salvo: { n: number };
  wall: { wall: Wall; part: WallPart };
  secure: { wall: Wall; part: WallPart };
  reinforce: { n: number };
  sapStart: { wall: Wall; part: WallPart };
  sapDone: { wall: Wall; part: WallPart };
  siege: { side: number; x: number; z: number };
  blastTaken: { n: number };
  cut: null;
  gunAim: null;
  gunFire: { x: number; z: number };
  caught: null;
  holdReady: null;
  finalCharge: null;
  gate: null;
  wonStop: null;
  lost: { why: LostWhy };
  retry: null;
  ram: null;
  ramSpat: Enemy;
  ramOver: Enemy;
  ramBlow: { x: number; z: number };
  fetch: null;
  fetchGo: { man: Man; wounded: Wounded };
  hook: Wounded;
  home: Wounded;
  dark: null;
  walker: null;
  walkAim: null;
  walkFire: { ok: boolean; x: number; z: number };
  walkCaught: null;
  walkHit: { n: number };
  walkFall: null;
  shellBack: { ok: boolean; fx: number; fz: number; d: number };
  dawn: null;
  lesson: { n: number };
  drillHit: null;
  part: { n: number };
  truckHit: { x: number; y: number; z: number };
  truckLost: Truck;
  snipe: Enemy;
  sniperAim: Enemy;
  bargeGun: Enemy;
  cannonAim: Cannon;
  cannonFire: { c: Cannon; ok: boolean; x: number; z: number };
  cannonCaught: null;
  cannonHit: Cannon;
  cannonDead: Cannon;
  arrived: null;
}
export type DamageSource = 'men' | 'charge' | 'blast';
export type Emit = <K extends keyof GameEvents>(type: K, data: GameEvents[K]) => void;

export interface Game {
  emit: Emit;
  mission: Mission;
  phase: Phase;
  why: LostWhy | null;
  t: number;
  clock: number; // the time on the result (cutscenes left out)
  slow: number; // time runs at this rate...
  slowT: number; // ...for this long
  cut: { t: number } | null; // the cutscene of the sinking second wave
  cutSeen: boolean;
  zone: number; // beach: the line in front (0..3), 4 past the gate; church: CHURCH_ZONE
  zoneWas: number;
  zoneT: number; // seconds in the zone
  trickle: number | null; // seconds to the next small wave
  flags: Record<string, boolean>;
  kills: number;
  lostMen: number;
  deaths: number;
  fallen: string[];
  gone: readonly string[]; // fell in the missions before this one
  mech: Mech;
  men: Man[];
  wounded: Wounded[];
  enemies: Enemy[];
  bullets: Bullet[];
  zones: MortarZone[];
  walls: Wall[];
  held: number; // the ground is ours up to this z (it glides there)
  mortar: { on: boolean; t: number; every: number };
  gun: GateGun;
  thrown: number | null; // seconds until the shell thrown back lands
  mark: { e: Enemy; ready: number; at: number } | null; // whom the squad shoots at
  salvo: Salvo;
  sappers: SapperJob | null;
  blowing: Blowing | null;
  pick: { zone: number; part: WallPart } | null; // the crack the objective points at
  dry: number; // seconds with nothing to fill the shield
  checkpoint: Checkpoint;
  night: Night;
  march: March | null; // the four marches
  lesson: { n: number; t: number }; // the drill: which one, and seconds into it
  focus: { x: number; z: number } | null; // the enemies gather around this (null: the mech)
  objective: Objective | null;
}
