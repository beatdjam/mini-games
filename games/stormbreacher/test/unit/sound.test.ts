// The sound layer decides what to play: a frame of events becomes a list of sounds, cut per kind, with the
// distance's gain and pitch and the place left or right already applied. Nothing here starts audio: the frame and the
// ambience run against a stand-in synth that only records what it was asked to play.
import { beforeEach, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import {
  SOUND_AMBIENT,
  SOUND_DISTANCE,
  SOUND_FRAME_LIMIT,
  SOUND_LAYERS,
  SOUND_PAN,
  SOUND_PITCH_JITTER,
  SOUND_PITCH_JITTER_NAMES,
  SOUND_TRIM,
} from '../../src/data/sounds.ts';
import type { SoundName } from '../../src/data/sounds.ts';
import type { Bullet, GameEvent, GameModel } from '../../src/logic/game.ts';
import { screenXOf } from '../../src/view/camera.ts';
import {
  planSounds,
  playSound,
  resetSound,
  soundFrame,
  soundMix,
  stepAmbient,
  type SoundTarget,
} from '../../src/view/sound.ts';

const synth = vi.hoisted(() => ({
  tones: [] as { type: string; f0: number; dur: number; vol: number }[],
  noises: [] as { f0: number; dur: number; vol: number }[],
}));

vi.mock('@engine/audio/index.ts', () => ({
  audioNow: () => 0,
  sweepTone: (_t: number, type: string, f0: number, _f1: number, dur: number, vol: number) => {
    synth.tones.push({ type, f0, dur, vol });
  },
  noiseBurst: (_t: number, dur: number, vol: number, _type: string, f0: number) => {
    synth.noises.push({ f0, dur, vol });
  },
}));

const MECH = { x: 0, z: 0 };

const shot = (weapon: 'autocannon' | 'heavyGun'): GameEvent => ({
  kind: 'shot',
  x: MECH.x,
  y: 0,
  z: MECH.z,
  dx: 0,
  dy: 0,
  dz: 1,
  weapon,
});

const hit = (target: string | null, mech = false): GameEvent => ({
  kind: 'hit',
  x: MECH.x,
  y: 0,
  z: MECH.z,
  weapon: 'autocannon',
  target,
  prop: null,
  enemy: null,
  mech,
  deflected: false,
});

const target = (id: string, x: number): SoundTarget => ({
  id,
  box: { minX: x, maxX: x, minZ: 0, maxZ: 0 },
});

test('a frame maps its events to the table’s sounds', () => {
  const events: GameEvent[] = [
    shot('autocannon'),
    shot('heavyGun'),
    hit('pillbox'),
    hit(null),
    hit(null, true),
    { kind: 'destroyed', id: 'pillbox' },
    { kind: 'enemyDown', id: 'e', x: 10, y: 0, z: 0 },
    { kind: 'mineBlast', x: 0, y: 0, z: 20, hit: false },
    { kind: 'shellWarn', x: 0, z: 30, radius: 4 },
    { kind: 'shellLand', x: 0, y: 0, z: 30, hit: false },
    { kind: 'damaged', amount: 10, fromX: 0, fromZ: 1 },
    { kind: 'downed' },
  ];
  const names = planSounds({ events, mech: MECH, targets: [target('pillbox', 40)], hostile: [{ x: 0, z: 50 }] }).map(
    cue => cue.name,
  );
  expect(names).toEqual([
    'autocannon',
    'heavyGun',
    'impactArmor',
    'impactDirt',
    'mechHit',
    'explosionLarge',
    'explosionSmall',
    'shellWarn',
    'shellLand',
    'downed',
    'enemyGun',
  ]);
  // the mid boss's blast at the end of its smoke is the big explosion (SB-1850)
  expect(
    planSounds({ events: [{ kind: 'wardenDown', id: 'w', x: 10, z: 0 }], mech: MECH, targets: [], hostile: [] }).map(
      cue => cue.name,
    ),
  ).toEqual(['explosionLarge']);
  // a mine blast is the big explosion too, and the per-frame limit leaves one big blast when two land together
  expect(
    planSounds({
      events: [{ kind: 'mineBlast', x: 0, y: 0, z: 20, hit: false }],
      mech: MECH,
      targets: [],
      hostile: [],
    }).map(cue => cue.name),
  ).toEqual(['explosionLarge']);
  // a machine gun's burst leaves no explosion; a mortar's round does
  const allyDown = (by: 'gun' | 'mortar') =>
    planSounds({
      events: [{ kind: 'allyDown', id: 'gunner', x: 0, z: 0, by }],
      mech: MECH,
      targets: [],
      hostile: [],
    }).map(cue => cue.name);
  expect(allyDown('gun')).toEqual(['impactArmor']);
  expect(allyDown('mortar')).toEqual(['explosionSmall']);
});

test('the radio speaks when the line on screen changes', () => {
  const radio = { line: 'm1.depot-hint', time: 4 };
  const names = (input: { radio: { line: string; time: number } | null; lastRadio: typeof radio | null }) =>
    planSounds({ events: [], mech: MECH, targets: [], hostile: [], ...input }).map(cue => cue.name);
  expect(names({ radio, lastRadio: radio })).toEqual([]);
  // `time` moving on (a cutscene keeps the line's age) is the same line
  radio.time += 1;
  expect(names({ radio, lastRadio: radio })).toEqual([]);
  expect(names({ radio, lastRadio: { line: radio.line, time: radio.time } })).toEqual(['radio']);
  expect(names({ radio, lastRadio: { line: 'm1.pillboxes-down', time: radio.time } })).toEqual(['radio']);
  expect(names({ radio, lastRadio: null })).toEqual(['radio']);
  // a line going away is not a voice
  expect(names({ radio: null, lastRadio: radio })).toEqual([]);
});

test('a planted charge rings and a blast is the big explosion', () => {
  const events: GameEvent[] = [
    { kind: 'planted', id: 'l1-b', x: 0, z: 20 },
    { kind: 'blast', id: 'l1-b', x: 0, z: 20, hit: true },
  ];
  expect(planSounds({ events, mech: MECH, targets: [], hostile: [] }).map(cue => cue.name)).toEqual([
    'charge',
    'explosionLarge',
  ]);
});

test('a hit on the mech plays the metal sound once, even with its damaged event', () => {
  const metal: GameEvent[] = [hit(null, true), { kind: 'damaged', amount: 10, fromX: 0, fromZ: 1 }];
  // The bullet's hit and the damage it does are the same blow; the per-frame limit leaves one metal sound.
  expect(planSounds({ events: metal, mech: MECH, targets: [], hostile: [] }).map(cue => cue.name)).toEqual(['mechHit']);
  // A mine or a mortar shell hurts the mech without a hit event, so the damaged event still plays it.
  expect(
    planSounds({
      events: [{ kind: 'damaged', amount: 10, fromX: 0, fromZ: 1 }],
      mech: MECH,
      targets: [],
      hostile: [],
    }).map(cue => cue.name),
  ).toEqual(['mechHit']);
});

test('a hit on the mech is silent while a cutscene plays', () => {
  // The mech takes no harm in a cutscene, so a shot that stops at it is not a wound and makes no metal sound.
  const events: GameEvent[] = [hit(null, true)];
  expect(planSounds({ events, mech: MECH, targets: [], hostile: [], cutscene: true }).map(cue => cue.name)).toEqual([]);
});

test('the same sound in one frame is cut to the table’s limit', () => {
  const events: GameEvent[] = [
    ...Array.from({ length: 5 }, () => shot('autocannon')),
    ...Array.from({ length: 5 }, () => hit(null)),
  ];
  const cues = planSounds({
    events,
    mech: MECH,
    targets: [],
    hostile: Array.from({ length: 5 }, (_, i) => ({ x: i, z: 0 })),
  });
  const count = (name: string): number => cues.filter(cue => cue.name === name).length;
  expect(count('autocannon')).toBe(SOUND_FRAME_LIMIT.autocannon);
  expect(count('impactDirt')).toBe(SOUND_FRAME_LIMIT.impactDirt);
  expect(count('enemyGun')).toBe(SOUND_FRAME_LIMIT.enemyGun);
  expect(cues).toHaveLength(SOUND_FRAME_LIMIT.autocannon + SOUND_FRAME_LIMIT.impactDirt + SOUND_FRAME_LIMIT.enemyGun);
});

test('the infantry’s support fire plays its own quiet rifle, cut to the frame limit', () => {
  const fire: GameEvent = { kind: 'supportFire', from: { x: 5, z: 10 }, to: { x: 0, y: 1, z: 0 } };
  const events = Array.from({ length: SOUND_FRAME_LIMIT.supportFire + 3 }, () => fire);
  const cues = planSounds({ events, mech: MECH, targets: [], hostile: [] });
  expect(cues.map(cue => cue.name)).toEqual(Array(SOUND_FRAME_LIMIT.supportFire).fill('supportFire'));
  // it is a small rifle: quieter than the enemy's gun, so a burst at the line does not stand out
  const loudest = (name: SoundName): number => Math.max(...SOUND_LAYERS[name].map(layer => layer.vol));
  expect(loudest('supportFire')).toBeLessThan(loudest('enemyGun'));
});

test('the farther a sound is, the lower its level', () => {
  expect(soundMix(SOUND_DISTANCE.near).gain).toBe(1);
  expect(soundMix(SOUND_DISTANCE.far).gain).toBeCloseTo(SOUND_DISTANCE.minGain);
  expect(soundMix(100).gain).toBeLessThan(soundMix(SOUND_DISTANCE.near).gain);
  expect(soundMix(100).gain).toBeGreaterThan(soundMix(SOUND_DISTANCE.far).gain);
});

test('the farther a sound is, the lower its pitch', () => {
  expect(soundMix(SOUND_DISTANCE.near).pitch).toBe(1);
  expect(soundMix(SOUND_DISTANCE.far).pitch).toBeCloseTo(SOUND_DISTANCE.farPitch);
  expect(soundMix(SOUND_DISTANCE.far).pitch).toBeLessThan(soundMix(SOUND_DISTANCE.near).pitch);
});

// A camera at the origin looking down -z: a world point to its left has a negative screen x and one to its right a
// positive one. A point far to the side is cut to the screen's edge.
const straightAhead = (): THREE.Camera => {
  const cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 1000);
  cam.position.set(0, 0, 0);
  cam.lookAt(0, 0, -1);
  cam.updateMatrixWorld();
  return cam;
};

test('a sound in the world sits left or right of the screen; the mech’s own stays in the middle', () => {
  const cam = straightAhead();
  const screenX = (at: { x: number; z: number }): number | null => screenXOf(at.x, 0, at.z, cam);
  const pans = (events: GameEvent[], hostile: { x: number; z: number }[] = []): (number | undefined)[] =>
    planSounds({ events, mech: MECH, targets: [], hostile, screenX }).map(cue => cue.pan);
  const left: GameEvent = { kind: 'enemyDown', id: 'l', x: -100, y: 0, z: -20 };
  const right: GameEvent = { kind: 'enemyDown', id: 'r', x: 100, y: 0, z: -20 };
  expect(pans([left])[0]).toBeLessThan(0);
  expect(pans([right])[0]).toBeGreaterThan(0);
  // the edge of the screen is SOUND_PAN.width of the way, not all of it
  expect(pans([left])[0]).toBeCloseTo(-SOUND_PAN.width);
  expect(pans([right])[0]).toBeCloseTo(SOUND_PAN.width);
  expect(pans([], [{ x: -100, z: -20 }])[0]).toBeCloseTo(-SOUND_PAN.width);
  // the mech's gun, its hits and the radio stay in the middle
  expect(pans([shot('autocannon')])[0]).toBe(0);
  expect(pans([hit(null, true)])[0]).toBe(0);
  const radio = { line: 'm1.depot-hint', time: 2 };
  expect(
    planSounds({ events: [], mech: MECH, targets: [], hostile: [], radio, lastRadio: null, screenX }).map(
      cue => cue.pan,
    ),
  ).toEqual([0]);
  // without a camera step every sound stays in the middle
  expect(planSounds({ events: [left], mech: MECH, targets: [], hostile: [] }).map(cue => cue.pan)).toEqual([0]);
});

test('a shot’s pitch wanders a little from round to round; other sounds keep theirs', () => {
  resetSound();
  const draw = (name: SoundName): number => {
    const base = { mech: MECH, targets: [], hostile: [] };
    if (name === 'enemyGun') return planSounds({ ...base, events: [], hostile: [{ x: 0, z: 5 }] })[0].pitch;
    if (name === 'supportFire') {
      const fire: GameEvent = { kind: 'supportFire', from: { x: 0, z: 5 }, to: { x: 0, y: 1, z: 0 } };
      return planSounds({ ...base, events: [fire] })[0].pitch;
    }
    return planSounds({ ...base, events: [shot(name === 'heavyGun' ? 'heavyGun' : 'autocannon')] })[0].pitch;
  };
  for (const name of SOUND_PITCH_JITTER_NAMES) {
    const pitches = Array.from({ length: 12 }, () => draw(name));
    for (const pitch of pitches) expect(Math.abs(pitch - 1)).toBeLessThanOrEqual(SOUND_PITCH_JITTER);
    expect(new Set(pitches).size, `${name} wanders from round to round`).toBeGreaterThan(1);
  }
  // a sound that is not a shot keeps the table's pitch
  expect(planSounds({ events: [hit(null)], mech: MECH, targets: [], hostile: [] })[0].pitch).toBe(1);
});

test('a destroyed target far from the mech plays quieter than one at the mech', () => {
  const event: GameEvent = { kind: 'destroyed', id: 'far' };
  const near = planSounds({ events: [event], mech: MECH, targets: [target('far', MECH.x)], hostile: [] });
  const far = planSounds({ events: [event], mech: MECH, targets: [target('far', SOUND_DISTANCE.far)], hostile: [] });
  expect(far[0].gain).toBeLessThan(near[0].gain);
  expect(far[0].pitch).toBeLessThan(near[0].pitch);
});

// Every layer playSound sends to the synth must carry the layer's own `vol` from the table, times the cue's gain and the
// sound's trim. Reading it back layer by layer also guards the table values themselves: a layer that stops being played,
// or a volume that stops coming from the table, changes these lengths or levels.
const expectLayersFromTable = (name: SoundName, gain: number): void => {
  const trim = SOUND_TRIM[name] ?? 1;
  let toneIndex = 0;
  let noiseIndex = 0;
  for (const layer of SOUND_LAYERS[name]) {
    if (layer.kind === 'tone') {
      expect(synth.tones[toneIndex].type).toBe(layer.type);
      expect(synth.tones[toneIndex].f0).toBe(layer.f0);
      expect(synth.tones[toneIndex].dur).toBe(layer.dur);
      expect(synth.tones[toneIndex].vol).toBeCloseTo(layer.vol * gain * trim);
      toneIndex += 1;
    } else {
      expect(synth.noises[noiseIndex].f0).toBe(layer.f0);
      expect(synth.noises[noiseIndex].dur).toBe(layer.dur);
      expect(synth.noises[noiseIndex].vol).toBeCloseTo(layer.vol * gain * trim);
      noiseIndex += 1;
    }
  }
  expect(synth.tones).toHaveLength(toneIndex);
  expect(synth.noises).toHaveLength(noiseIndex);
};

test('a trimmed sound plays each layer at the table’s level times the trim', () => {
  playSound({ name: 'downed', gain: 1, pitch: 1 });
  expectLayersFromTable('downed', 1);
});

test('a sound the trim table does not list plays at the distance gain alone', () => {
  expect(SOUND_TRIM.autocannon).toBeUndefined();
  playSound({ name: 'autocannon', gain: 0.5, pitch: 1 });
  expectLayersFromTable('autocannon', 0.5);
});

beforeEach(() => {
  synth.tones.length = 0;
  synth.noises.length = 0;
  resetSound();
});

const enemyBullet = (): Bullet => ({ x: 6, y: 1, z: 4, dx: 0, dy: 0, dz: 1, left: 10, enemy: 'grunt' });
// Only the fields soundFrame reads: the frame's events, the bullets, the mech, the targets, the radio and the cutscene.
const fakeGame = (bullets: Bullet[]): GameModel =>
  ({ bullets, events: [], mech: MECH, targets: [], radio: null, script: { cutscene: null } }) as unknown as GameModel;

test('one enemy bullet is heard once, however many frames it lives', () => {
  const game = fakeGame([enemyBullet()]);
  soundFrame(game, 0);
  soundFrame(game, 0);
  // the enemy gun is the only sound with a tone here; the ambience's wave is noise only and its far gun is not due yet
  expect(synth.tones).toHaveLength(1);
  expect(synth.tones[0].type).toBe('sine');
});

// The opening band of the radio's noise burst. The wave is low-pass noise with other bands, so this counts the radio
// alone without tying the test to a tone type; the line on screen still decides when it plays.
const RADIO_OPENING_HZ = (() => {
  const opening = SOUND_LAYERS.radio.find(layer => layer.kind === 'noise');
  if (opening?.kind !== 'noise') throw new Error('the radio needs a noise layer');
  return opening.f0;
})();
const radioVoices = (): number => synth.noises.filter(noise => noise.f0 === RADIO_OPENING_HZ).length;

test('the radio sounds once, on the frame the line on screen changes', () => {
  const withRadio = (radio: { line: string; time: number } | null): GameModel =>
    ({ ...fakeGame([]), radio }) as unknown as GameModel;

  const first = { line: 'm1.depot-hint', time: 2 };
  soundFrame(withRadio(first), 0);
  expect(radioVoices()).toBe(1);
  soundFrame(withRadio(first), 0); // the same line on screen: nothing new
  expect(radioVoices()).toBe(1);
  const second = { line: 'm1.pillboxes-down', time: 5 };
  soundFrame(withRadio(second), 0);
  expect(radioVoices()).toBe(2);
  soundFrame(withRadio(null), 0); // the band empties: no voice
  expect(radioVoices()).toBe(2);
});

test('a cutscene moving the line on screen on every frame does not make the radio noise', () => {
  const line = { line: 'm1.pillboxes-down', time: 5 };
  const game = { ...fakeGame([]), radio: line } as unknown as GameModel;
  soundFrame(game, 0);
  for (let frame = 0; frame < 5; frame += 1) {
    line.time += 1 / 60; // what `stepRadio` does while a cutscene plays
    soundFrame(game, 0);
  }
  expect(radioVoices()).toBe(1);
});

test('a line with the same text coming up again speaks again', () => {
  const game = (time: number): GameModel =>
    ({ ...fakeGame([]), radio: { line: 'm1.depot-hint', time } }) as unknown as GameModel;
  soundFrame(game(2), 0);
  soundFrame(game(5), 0); // a new object with the same text and a later time
  expect(radioVoices()).toBe(2);
  soundFrame(game(5), 0); // another new object, even with the same time
  expect(radioVoices()).toBe(3);
});

test('a resume does not speak the line that was already on screen', () => {
  const game = { ...fakeGame([]), radio: { line: 'm1.depot-hint', time: 2 } } as unknown as GameModel;
  // beginPlay calls this with the resumed game's line, so lastRadio starts where the screen already is
  resetSound(game.radio);
  soundFrame(game, 0);
  expect(radioVoices()).toBe(0);
});

test('the ambience keeps its interval and starts again from its seed', () => {
  const dt = 1 / 60;
  const run = () => {
    resetSound();
    synth.tones.length = 0;
    synth.noises.length = 0;
    const waves: number[] = [];
    const booms: number[] = [];
    let now = 0;
    const step = (span: number): void => {
      const tonesBefore = synth.tones.length;
      const noisesBefore = synth.noises.length;
      stepAmbient(span);
      now += span;
      // the wave is five low-pass noise layers; the far gun is one tone and two longer noise layers
      const added = synth.noises.slice(noisesBefore);
      if (added.length === 5 && added.every(call => call.dur === 0.9)) waves.push(now);
      if (synth.tones.length > tonesBefore) booms.push(now);
    };
    step(0);
    for (let i = 0; i < 600; i++) step(dt);
    return { waves, booms };
  };

  const first = run();
  // the first wave comes at once, then at the generator's first wave interval from SOUND_AMBIENT.seed
  expect(first.waves[0]).toBe(0);
  const firstGap = createRng(SOUND_AMBIENT.seed).rand(SOUND_AMBIENT.waveEvery.min, SOUND_AMBIENT.waveEvery.max);
  // the clock moves in whole frames, so the wave comes at the first frame at or after the drawn interval
  expect(Math.abs(first.waves[1] - first.waves[0] - firstGap)).toBeLessThanOrEqual(dt);
  for (let i = 1; i < first.waves.length; i++) {
    const gap = first.waves[i] - first.waves[i - 1];
    expect(gap).toBeGreaterThanOrEqual(SOUND_AMBIENT.waveEvery.min - dt);
    expect(gap).toBeLessThanOrEqual(SOUND_AMBIENT.waveEvery.max + dt);
  }
  // the first distant shot is due firstBoom after the sortie starts (again, at the first frame at or after it)
  expect(Math.abs(first.booms[0] - SOUND_AMBIENT.firstBoom)).toBeLessThanOrEqual(dt);
  // resetSound puts the clock and the generator back, so a second run sounds the same
  expect(run()).toEqual(first);
});
