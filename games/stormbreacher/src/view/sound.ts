// The sortie's sound: turns a frame's events (and the hostile bullets that appeared this frame) into the table's sounds,
// then plays them with the engine's synth. It only reads the game; the state in logic/ never knows a sound exists.
import { audioNow, noiseBurst, sweepTone } from '@engine/audio/index.ts';
import { createRng, type Rng } from '@engine/core/index.ts';
import { camera } from '@engine/render/index.ts';
import {
  SOUND_AMBIENT,
  SOUND_DISTANCE,
  SOUND_FRAME_LIMIT,
  SOUND_LAYERS,
  SOUND_PAN,
  SOUND_PITCH_JITTER,
  SOUND_PITCH_JITTER_NAMES,
  SOUND_TRIM,
  type SoundName,
} from '../data/sounds.ts';
import { HIT_FEEL_TUNE } from '../data/tune.ts';
import { WARDEN_INTRO } from '../data/warden.ts';
import { isHostileBullet, type Bullet, type GameEvent, type GameModel } from '../logic/game.ts';
import { screenXOf } from './camera.ts';
import { playerHits } from './hitFeel.ts';

// A place on the ground the sound comes from.
export interface SoundPoint {
  x: number;
  z: number;
}

// The target boxes the plan needs: a destroyed target's sound comes from its middle.
export interface SoundTarget {
  id: string;
  box: { minX: number; maxX: number; minZ: number; maxZ: number };
}

// What one frame says to the sound layer. `hostile` is the hostile bullets that were not in the last frame. `radio` is
// the line on screen now and `lastRadio` the one the last frame had (compared as objects, not by `time`), so the voice
// comes with the text.
export interface SoundInput {
  events: readonly GameEvent[];
  mech: SoundPoint;
  targets: readonly SoundTarget[];
  hostile: readonly SoundPoint[];
  radio?: { line: string; time: number } | null;
  lastRadio?: { line: string; time: number } | null;
  // Seconds since the last hit tick: a second tick waits HIT_FEEL_TUNE.tickGap (a hit every frame would turn the sound
  // into a buzz). Left out (a test's one frame) it is taken as no tick yet.
  tickGapLeft?: number;
  // Whether a cutscene plays: the mech then takes no harm, so a hostile bullet that stops at it is not a wound and makes no
  // metal sound.
  cutscene?: boolean;
  // The screen x of a place on the ground: -1 at the left edge, 1 at the right, null when it is behind the camera. The
  // view hands in the camera's step; without it (a plan test on its own) every sound stays in the middle.
  screenX?: (at: SoundPoint) => number | null;
}

// One sound to play, with the distance's effect already worked into gain and pitch, and its place left or right.
export interface SoundCue {
  name: SoundName;
  gain: number;
  pitch: number;
  pan?: number; // -1 (left) .. 1 (right); omitted is the middle
}

// How distance changes a sound: nearer than `near` is full and unmuffled, `far` and beyond is the quietest and lowest.
export function soundMix(distance: number): { gain: number; pitch: number } {
  const t = Math.min(1, Math.max(0, (distance - SOUND_DISTANCE.near) / (SOUND_DISTANCE.far - SOUND_DISTANCE.near)));
  return {
    gain: 1 + (SOUND_DISTANCE.minGain - 1) * t,
    pitch: 1 + (SOUND_DISTANCE.farPitch - 1) * t,
  };
}

const distanceOf = (a: SoundPoint, b: SoundPoint): number => Math.hypot(a.x - b.x, a.z - b.z);
const centreOf = (target: SoundTarget): SoundPoint => ({
  x: (target.box.minX + target.box.maxX) / 2,
  z: (target.box.minZ + target.box.maxZ) / 2,
});

// The sounds a frame asks for, in the order the events came, each kind cut to SOUND_FRAME_LIMIT. It reads the input
// only (the shot jitter comes from the sound's own generator), so the unit tests can count what a sequence of events
// plays without starting audio.
export function planSounds(input: SoundInput): SoundCue[] {
  const asked: { name: SoundName; at: SoundPoint; centred?: boolean }[] = [];
  const ask = (name: SoundName, at: SoundPoint, centred = false): void => {
    asked.push({ name, at, centred });
  };
  // The enemies the mech itself touched and brought down this frame (SB-2400): a killing hit gets the kill tick instead
  // of the hit tick, and only the mech's own kills tick at all.
  const player = playerHits(input.events);
  let tickAllowed = (input.tickGapLeft ?? Infinity) >= HIT_FEEL_TUNE.tickGap;
  for (const event of input.events) {
    switch (event.kind) {
      case 'shot':
        ask(event.weapon === 'heavyGun' ? 'heavyGun' : 'autocannon', event, true);
        break;
      case 'melee':
        ask(event.hit ? 'meleeHit' : 'meleeMiss', event, true);
        break;
      case 'hit':
        // A hit on the mech is the metal sound here as well as in `damaged`: the frame's one sound survives the limit. The
        // hit is reported even during a cutscene, when `damaged` is not, but the mech takes no harm then, so it is silent.
        if (event.mech) {
          if (!input.cutscene) ask('mechHit', input.mech, true);
        } else if (event.target !== null || event.enemy !== null) {
          ask('impactArmor', event);
          // a mech's shot that touches an enemy ticks; a killing touch waits for its kill tick at the fall
          if (event.enemy !== null && event.weapon !== null && !player.kills.has(event.enemy) && tickAllowed) {
            ask('hitTick', event);
            tickAllowed = false;
          }
        } else ask('impactDirt', event);
        break;
      case 'damaged':
        ask('mechHit', input.mech, true);
        break;
      case 'destroyed': {
        const target = input.targets.find(candidate => candidate.id === event.id);
        if (target) ask('explosionLarge', centreOf(target));
        else ask('explosionLarge', input.mech, true);
        break;
      }
      case 'enemyDown':
        ask('explosionSmall', event);
        if (player.kills.has(event.id)) ask('killTick', event);
        break;
      case 'propDestroyed':
        ask('explosionSmall', event);
        break;
      case 'allyDown':
        // A machine gun's burst leaves no blast: a metal impact reads as the burst that took the mech down; only a
        // mortar's round lifts the sand as an explosion.
        ask(event.by === 'gun' ? 'impactArmor' : 'explosionSmall', event);
        break;
      case 'assistFire':
        // the survivors' shot at an enemy of the yard: the machine gun's note, from the gate it came from
        ask('enemyGun', { x: event.fromX, z: event.fromZ });
        break;
      case 'allyTargeted':
        // an enemy shot at an ally (SB-2302): the same note, from where the shot left
        ask('enemyGun', event.from);
        break;
      case 'supportFire':
      case 'allyFire':
        // the infantry's support rifle (SB-2262), from the soldier that fired; an ally's shot (SB-2301) reuses the note, from
        // the mech. The frame's limit keeps a burst from piling up
        ask('supportFire', event.from);
        break;
      case 'wardenDown':
      // the mid boss's blast at the end of its smoke (SB-1850)
      case 'mineBlast':
        ask('explosionLarge', event);
        break;
      case 'planted':
        ask('charge', event);
        break;
      case 'blast':
        ask('explosionLarge', event);
        break;
      case 'payoff':
        // the milestone's knock adds a lower, heavier blast under the one its cause plays (SB-2010)
        ask('explosionHeavy', event);
        break;
      case 'shellWarn':
        ask('shellWarn', event);
        break;
      case 'shellLand':
        ask('shellLand', event);
        break;
      case 'downed':
        ask('downed', input.mech, true);
        break;
      default:
        break;
    }
  }
  // The voice is the line the screen put up, not the script's event: a queued line speaks when it comes up.
  // A new line is a new object (`stepRadio` makes one each time), so the voice goes by identity: `time` also moves on
  // every frame of a cutscene (the line on screen keeps its age), and a same-text line coming up again still speaks.
  if (input.radio && input.radio !== input.lastRadio) {
    ask('radio', input.mech, true);
  }
  for (const shot of input.hostile) ask('enemyGun', shot);

  const played: Record<string, number> = {};
  const cues: SoundCue[] = [];
  for (const { name, at, centred } of asked) {
    const count = (played[name] ?? 0) + 1;
    played[name] = count;
    if (count > SOUND_FRAME_LIMIT[name]) continue;
    const mix = soundMix(distanceOf(at, input.mech));
    const jitter = SOUND_PITCH_JITTER_NAMES.includes(name)
      ? pitchRng.rand(1 - SOUND_PITCH_JITTER, 1 + SOUND_PITCH_JITTER)
      : 1;
    // a sound from the mech, the radio or the UI stays in the middle; a sound in the world sits at its screen x
    const x = centred || !input.screenX ? 0 : (input.screenX(at) ?? 0);
    cues.push({ name, gain: mix.gain, pitch: mix.pitch * jitter, pan: x * SOUND_PAN.width });
  }
  return cues;
}

// Plays one sound from the table, with the distance's gain and the sound's trim on every layer's volume, the distance's
// pitch and the shot's jitter on every frequency, and the cue's place left or right.
export function playSound(cue: SoundCue): void {
  const layers = SOUND_LAYERS[cue.name];
  if (!layers) return;
  const vol = cue.gain * (SOUND_TRIM[cue.name] ?? 1);
  const pan = cue.pan ?? 0;
  const now = audioNow();
  for (const layer of layers) {
    const at = now + (layer.at ?? 0);
    if (layer.kind === 'tone') {
      sweepTone(at, layer.type, layer.f0 * cue.pitch, layer.f1 * cue.pitch, layer.dur, layer.vol * vol, layer.att, pan);
    } else {
      noiseBurst(at, layer.dur, layer.vol * vol, layer.type, layer.f0 * cue.pitch, layer.f1 * cue.pitch, layer.q, pan);
    }
  }
}

// The ambience's clock and the next time a wave or a distant shot is due (s since the sortie began).
let ambientTime = 0;
let nextWave = 0;
let nextBoom = 0;
// The hostile bullets already heard. A fresh shot is a new object, so a hit that removes an old one cannot hide a new
// one the way a count would.
let heardHostile = new WeakSet<Bullet>();
// The radio line the last frame had on screen; the voice plays when the line on screen is another object than this.
let lastRadio: { line: string; time: number } | null = null;
// The game time of the last hit tick, so the next one waits HIT_FEEL_TUNE.tickGap (s).
let lastHitTick = -Infinity;
// The warning over the land gate before the mid boss (SB-2318): the game time it ends, the next note's time and where the
// gate stands. Its siren is the closest sound the table has to an alarm, repeated for the warning's seconds.
let wardenWarnUntil = -1;
let wardenWarnNext = 0;
let wardenWarnAt: SoundPoint = { x: 0, z: 0 };
// The ambience draws from its own fixed-seed generator: it must not touch the game's stream, and a fixed seed keeps a
// sortie's beach the same every run.
let ambientRng: Rng = createRng(SOUND_AMBIENT.seed);
// The shots' pitch draws from another sound-only generator with the same fixed seed, so a burst wanders without
// touching the game's stream or the ambience's intervals.
let pitchRng: Rng = createRng(SOUND_AMBIENT.seed);

const randomBetween = (range: { min: number; max: number }): number => ambientRng.rand(range.min, range.max);

// Puts the ambience back to the start of a sortie and forgets the bullets of the last one. `radio` is the line the sortie
// already has on screen (a resume brings one back): the first frame must not speak it again, so it starts as the last one
// heard.
export function resetSound(radio: { line: string; time: number } | null = null): void {
  ambientTime = 0;
  nextWave = 0;
  nextBoom = SOUND_AMBIENT.firstBoom;
  ambientRng = createRng(SOUND_AMBIENT.seed);
  pitchRng = createRng(SOUND_AMBIENT.seed);
  heardHostile = new WeakSet();
  lastRadio = radio;
  lastHitTick = -Infinity;
  wardenWarnUntil = -1;
  wardenWarnNext = 0;
}

// The beach while the sortie runs. It is driven from update, so a pause, the result and the title stop it by not calling
// this; nothing is scheduled far ahead that would sound after the screen has gone. Exported for the unit test.
export function stepAmbient(dt: number): void {
  ambientTime += dt;
  if (ambientTime >= nextWave) {
    playSound({ name: 'wave', gain: SOUND_AMBIENT.waveGain, pitch: SOUND_AMBIENT.wavePitch });
    nextWave = ambientTime + randomBetween(SOUND_AMBIENT.waveEvery);
  }
  if (ambientTime >= nextBoom) {
    const mix = soundMix(randomBetween(SOUND_AMBIENT.boomDistance));
    playSound({ name: 'distantBoom', gain: mix.gain * SOUND_AMBIENT.boomGain, pitch: mix.pitch });
    nextBoom = ambientTime + randomBetween(SOUND_AMBIENT.boomEvery);
  }
}

// One frame of the sortie's sound: the frame's events, the enemy shots that appeared, and the ambience.
export function soundFrame(game: GameModel, dt: number): void {
  const hostile: SoundPoint[] = [];
  for (const bullet of game.bullets) {
    if (!isHostileBullet(bullet) || heardHostile.has(bullet)) continue;
    heardHostile.add(bullet);
    hostile.push({ x: bullet.x, z: bullet.z });
  }
  for (const event of game.events) {
    if (event.kind !== 'wardenWarn') continue;
    wardenWarnUntil = game.time + event.sec;
    wardenWarnNext = game.time;
    wardenWarnAt = { x: event.x, z: event.z };
  }
  // the game's own clock; a stand-in game in a unit test has none, so it starts from zero
  const now = Number.isFinite(game.time) ? game.time : 0;
  const cues = planSounds({
    events: game.events,
    mech: game.mech,
    targets: game.targets,
    hostile,
    radio: game.radio,
    lastRadio,
    tickGapLeft: now - lastHitTick,
    cutscene: game.script.cutscene !== null,
    screenX: at => screenXOf(at.x, 0, at.z, camera),
  });
  for (const cue of cues) {
    playSound(cue);
    if (cue.name === 'hitTick') lastHitTick = now;
  }
  lastRadio = game.radio;
  // the siren over the land gate, note by note, for the warning's seconds (SB-2318)
  if (game.time < wardenWarnUntil && game.time >= wardenWarnNext) {
    playSound({ name: 'shellWarn', ...soundMix(distanceOf(wardenWarnAt, game.mech)) });
    wardenWarnNext = game.time + WARDEN_INTRO.sirenEvery;
  }
  stepAmbient(dt);
}
