// The sound the game plays: synthesised effects, storm ambience and a score that follows the fight.

export interface AudioBed {
  filter: BiquadFilterNode;
  gain: GainNode;
}

export interface ToneOptions {
  at?: number;
  a?: number;
  bus?: AudioNode;
  rev?: boolean;
}

export interface NoiseOptions {
  at?: number;
  q?: number;
  a?: number;
  pan?: number;
  bus?: AudioNode;
  rev?: boolean;
}

export interface AudioGraph {
  context: AudioContext;
  output: GainNode;
  sfx: GainNode;
  music: GainNode;
  reverb: ConvolverNode;
  noise: AudioBuffer;
}

export interface SoundRuntime {
  graph: AudioGraph | undefined;
  last: Map<string, number>;
}

export interface Sound {
  on: boolean;
  vol: number;
  level: number;
  rainBed?: AudioBed;
  seaBed?: AudioBed;
  hum?: AudioBed;
  start(): void;
  hold(h: boolean): void;
  mute(m: boolean): void;
  enemyGun(v: number, pan?: number): void;
  rifle(pan?: number): void;
  clang(k: number): void;
  bigClang(): void;
  boom(s: number, v?: number, pan?: number): void;
  whistle(d: number, pan?: number): void;
  step(): void;
  dash(): void;
  shieldUp(): void;
  shieldDown(): void;
  crit(): void;
  breach(k: number): void;
  deny(): void;
  shatter(): void;
  man(): void;
  radio(): void;
  tick(): void;
  salvo(): void;
  volley(k: number): void;
  good(): void;
  thunder(v: number): void;
  charge(d: number): void;
  shout(): void;
}
