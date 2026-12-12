// Which sound each battle event plays. The event-to-name table is the game's one place for this choice; the page
// plays the cues through the engine's sfx. The recipes and their values live in src/data/sfx.ts.
import type { AttackKind, ClassKind, Element, Side } from '../data/types.ts';
import type { AccentKind, SfxName } from '../data/sfx.ts';
import { SFX_GAP } from '../data/sfx.ts';
import type { BattleEvent, BattleEventAction } from './battle.ts';
import { elementOfAction } from './elements.ts';

export type BattleSpeed = number | 'instant';

// What the page can tell about the character that acted: its plain attack and its class (the cleric's plain attack
// carries light). An enemy has no class.
export interface SfxActor {
  attack: AttackKind;
  classKind: ClassKind | null;
  side: Side;
}

export interface SfxCue {
  name: SfxName;
  gap: number;
  accent: AccentKind | null;
}

const ATTACK_SFX: Record<AttackKind, SfxName> = {
  melee: 'gl.hitSword',
  ranged: 'gl.hitArrow',
  magic: 'gl.hitMagic',
};

const ELEMENT_SFX: Record<Element, SfxName> = {
  fire: 'gl.hitFire',
  water: 'gl.hitWater',
  wind: 'gl.hitWind',
  earth: 'gl.hitEarth',
  light: 'gl.hitLight',
  dark: 'gl.hitMagic',
};

// The name each event kind plays. Every BattleEventAction has an entry; the actor's attack or the skill's attribute
// changes the plain hit and the elemental attacks below.
export const EVENT_SFX: Record<BattleEventAction, SfxName> = {
  attack: 'gl.hitSword',
  heavyBlow: 'gl.heavyBlow',
  trip: 'gl.trip',
  assault: 'gl.assault',
  taunt: 'gl.taunt',
  aimedShot: 'gl.aimedShot',
  doubleShot: 'gl.doubleShot',
  interruptShot: 'gl.interruptShot',
  slowArrow: 'gl.slowArrow',
  fireAttack: 'gl.hitFire',
  waterAttack: 'gl.hitWater',
  windAttack: 'gl.hitWind',
  earthAttack: 'gl.hitEarth',
  lightAttack: 'gl.hitLight',
  aoe: 'gl.aoe',
  mend: 'gl.heal',
  heal: 'gl.heal',
  prayer: 'gl.prayer',
  purify: 'gl.purify',
  guard: 'gl.guard',
  coverFront: 'gl.coverFront',
  moveFront: 'gl.step',
  moveBack: 'gl.step',
  enemyAttack: 'gl.hitSword',
  enemyArea: 'gl.aoe',
  casting: 'gl.cast',
  pushFront: 'gl.step',
  moveBlocked: 'gl.disabled',
};

// The actions that aim a hit. An event with no target, or with every target out of reach, is the air being cut.
const STRIKE_ACTIONS: ReadonlySet<BattleEventAction> = new Set([
  'attack',
  'heavyBlow',
  'trip',
  'assault',
  'aimedShot',
  'doubleShot',
  'interruptShot',
  'slowArrow',
  'fireAttack',
  'waterAttack',
  'windAttack',
  'earthAttack',
  'lightAttack',
  'aoe',
  'purify',
  'enemyAttack',
  'enemyArea',
]);

// A strike that found nothing, or only a target the blow could not reach.
function isMiss(event: BattleEvent): boolean {
  if (!STRIKE_ACTIONS.has(event.action)) return false;
  if (event.targets.length === 0) return true;
  return event.targets.every(target => target.effect === 'blocked');
}

// The one sound an event plays, before the weak-point and crit accents.
export function eventSfx(event: BattleEvent, actor: SfxActor | null): SfxName | null {
  if (isMiss(event)) return 'gl.miss';
  if (event.action === 'attack' || event.action === 'enemyAttack') {
    if (actor && actor.classKind === 'cleric') return 'gl.hitLight';
    if (actor) return ATTACK_SFX[actor.attack];
  }
  if (event.action === 'purify') return EVENT_SFX.purify;
  const element = elementOfAction(event.action);
  if (element) return ELEMENT_SFX[element];
  return EVENT_SFX[event.action];
}

// A weak-point hit or a crit adds one short accent on top of the hit's own voice.
export function eventAccent(event: BattleEvent): SfxName | null {
  if (!event.targets.some(target => target.damage > 0 || target.effect === 'strong' || target.crit)) return null;
  if (event.targets.some(target => target.crit)) return 'gl.crit';
  if (event.targets.some(target => target.effect === 'strong')) return 'gl.strong';
  return null;
}

// The skills worth keeping when the battle runs at 4x and ordinary hits are thinned out.
const HIGH_PRIORITY: ReadonlySet<SfxName> = new Set([
  'gl.heavyBlow',
  'gl.trip',
  'gl.assault',
  'gl.taunt',
  'gl.coverFront',
  'gl.aimedShot',
  'gl.doubleShot',
  'gl.interruptShot',
  'gl.slowArrow',
  'gl.aoe',
  'gl.guard',
  'gl.heal',
  'gl.prayer',
  'gl.purify',
  'gl.cast',
  'gl.win',
  'gl.lose',
  'gl.timeout',
]);

function cueOf(name: SfxName, accent: AccentKind | null = null): SfxCue {
  return { name, gap: SFX_GAP[name], accent };
}

// The cues one battle step plays. "instant" plays nothing at all (the result's own sound follows); 4x keeps the
// skills on every step and lets the plain hits through on every other one.
export function battleSfxCues(
  events: readonly BattleEvent[],
  actorOf: (id: string) => SfxActor | null,
  speed: BattleSpeed,
  step = 0,
): SfxCue[] {
  if (speed === 'instant') return [];
  const cues: SfxCue[] = [];
  for (const event of events) {
    const name = eventSfx(event, actorOf(event.actorId));
    const accent = eventAccent(event);
    const kind: AccentKind | null = accent === 'gl.crit' ? 'crit' : accent === 'gl.strong' ? 'strong' : null;
    if (name) cues.push(cueOf(name, kind));
    if (event.action === 'interruptShot' && event.interrupted) cues.push(cueOf('gl.castStop'));
  }
  if (typeof speed === 'number' && speed >= 4) {
    const even = step % 2 === 0;
    let plainPlayed = false;
    return cues.filter(cue => {
      if (HIGH_PRIORITY.has(cue.name)) return true;
      if (!even || plainPlayed) return false;
      plainPlayed = true;
      return true;
    });
  }
  return cues;
}

// Hands the cues to the player (the engine's sfx in the page, a counter in a test). Returns how many played.
export function playSfxCues(
  cues: readonly SfxCue[],
  play: (name: SfxName, gap: number, accent: AccentKind | null) => void,
): number {
  for (const cue of cues) play(cue.name, cue.gap, cue.accent);
  return cues.length;
}
