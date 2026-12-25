// The sound's own page (games/seal-protocol/src/dev/sound.html): every sound on a button, the game's situations, and
// the measurements (`soundCheck` on window).
import { KINDS } from '../data/ids.ts';
import type { AnomalyState } from '../logic/types.ts';
import { BUSES, createBank } from '../sound/bank.ts';
import { createRig } from '../sound/index.ts';
import type { SoundRig } from '../sound/index.ts';
import { createMixer } from '../sound/mixer.ts';
import type { Loop, Mixer } from '../sound/mixer.ts';
import { SOUND_NAMES, SOUNDS } from '../sound/names.ts';
import type { SoundName } from '../sound/names.ts';
import { openOf } from '../sound/soon.ts';
import type { SoundEvent } from '../sound/soon.ts';
import { heard } from '../sound/space.ts';
import * as check from './soundCheck.ts';
import { createFoe, createStage, ROOMS, standIn } from './soundStage.ts';

declare global {
  interface Window {
    soundCheck: typeof check;
  }
}
window.soundCheck = check;

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T; // written in sound.html
const g = createStage('mikaeri');
const bank = createBank(SOUNDS, 44100);
let mix: Mixer | null = null;
let rig: SoundRig | null = null;
const at = { x: 3, z: -3 }; // from the player
let live = false; // the rig runs: beds, themes and music
let moving = true;
const loops = new Map<SoundName, Loop>();
const looping = new Set<SoundName>();

function wake(): Mixer {
  if (!mix) {
    const ac = new AudioContext();
    mix = createMixer(ac, bank);
    rig = createRig(mix);
  }
  return mix;
}
const place = () => ({ x: g.p.x + at.x, y: 0, z: g.p.z + at.z });
const send = (e: SoundEvent): void => {
  wake();
  rig?.on(e, g);
};

const lists = el('lists');
function group(title: string): HTMLElement {
  const h = document.createElement('h2');
  h.textContent = title;
  const box = document.createElement('div');
  lists.append(h, box);
  return box;
}
function button(box: HTMLElement, text: string, press: (b: HTMLButtonElement) => void): void {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => press(b);
  box.append(b);
}

const scenes = group('場面（ゲームと同じ通り道で鳴らす）');
button(scenes, '環境・気配・音楽を動かす', b => {
  live = !live;
  wake();
  b.classList.toggle('on', live);
  if (!live) mix?.hush();
});
for (const state of ['hidden', 'sign', 'roam', 'hunt', 'reel', 'bound', 'gone'] as AnomalyState[])
  button(scenes, `怪異: ${state}`, () => {
    g.anomaly.state = state;
    g.anomaly.bind = 100;
  });
button(scenes, '怪異を見る / 気づかせる / 食わせる', b => {
  g.anomaly.charge = g.anomaly.charge > 0.5 ? 0 : 1;
  b.classList.toggle('on', g.anomaly.charge > 0.5);
});
button(scenes, '怪異が動く / 止まる', b => {
  moving = !moving;
  b.classList.toggle('on', !moving);
});
button(scenes, '隙を開く / 閉じる', b => {
  const open = openOf(g.anomaly) > 0 ? 0 : 1;
  Object.assign(g.anomaly, { open });
  b.classList.toggle('on', open > 0);
  send({ type: 'anomaly', what: open ? 'open' : 'shut' });
});
button(scenes, '燭台を灯す', () => send({ type: 'candle', on: true }));
button(scenes, '燭台が消える', () => send({ type: 'candle', on: false }));
button(scenes, '残滓3体を置く / 消す', () => {
  g.foes = g.foes.length
    ? []
    : [createFoe(1, 'shade', -4, 0), createFoe(2, 'crawler', 5, 1), createFoe(3, 'veil', 0, -6)];
  for (const f of g.foes) {
    f.x += g.p.x;
    f.z += g.p.z;
  }
});
button(scenes, '唱える / やめる', b => {
  const on = g.p.doing !== 'chant';
  g.altar ??= { x: g.p.x, y: 0, z: g.p.z, place: 'stage', chant: 0 };
  if (g.altar.chant >= 12) g.altar.chant = 0;
  g.p.doing = on ? 'chant' : 'none';
  b.classList.toggle('on', on);
  send({ type: 'chant', on });
});
button(scenes, '祭壇を消す', () => (g.altar = null));
button(scenes, '部屋の明かり', () => {
  const id = el<HTMLSelectElement>('room').value;
  g.lit[id] = !g.lit[id];
  send({ type: 'lamp', room: id, on: !!g.lit[id] });
});
button(scenes, '封じて脱出へ', () => {
  send({ type: 'anomaly', what: 'sealed' });
  g.anomaly.state = 'sealed';
  g.stage = 'leave';
});
button(scenes, '帰還', () => {
  g.stage = 'out';
  send({ type: 'stage', stage: 'out' });
});
button(scenes, '倒れる', () => {
  g.stage = 'dead';
  send({ type: 'stage', stage: 'dead' });
});
button(scenes, '調査に戻す', () => {
  g.stage = 'search';
  g.anomaly.state = 'hidden';
  g.altar = null;
  g.p.doing = 'none';
});
button(scenes, '体力 10 / 100', () => (g.p.hp = g.p.hp > 50 ? 10 : 100));

const acts = group('動き');
for (const ammo of ['ball', 'salt', 'iron', 'paper'] as const)
  button(acts, `連射: ${ammo}`, () => {
    wake();
    for (let i = 0; i < 12; i++)
      setTimeout(
        () => send({ type: 'shot', ammo, from: g.p, to: place(), hit: i % 4 === 3 ? 'head' : 'foe' }),
        i * 100,
      );
  });
button(acts, '込め直す', () => {
  wake();
  live = true;
  Object.assign(g.p, { doing: 'reload', doT: 0, doFor: 1.9 });
  send({ type: 'reload', phase: 'start', ammo: 'ball' });
});
button(acts, '怪異を撃つ（隙と普段で変わる）', () => {
  wake();
  for (let i = 0; i < 8; i++)
    setTimeout(() => {
      g.anomaly.bind = i * 12;
      send({ type: 'shot', ammo: 'salt', from: g.p, to: place(), hit: 'anomaly' });
    }, i * 140);
});
for (const [text, sprinting, crouch, gap] of [
  ['歩く', false, 0, 520],
  ['走る', true, 0, 330],
  ['しゃがむ', false, 1, 800],
] as const)
  button(acts, text, () => {
    Object.assign(g.p, { sprinting, crouch });
    for (let i = 0; i < 6; i++) setTimeout(() => send({ type: 'step', at: { ...g.p }, loud: 5 }), i * gap);
  });
for (const answer of [0, 0.25, 0.5, 0.75, 1]) button(acts, `鈴 ${answer}`, () => send({ type: 'bell', answer }));
button(acts, '残滓に殴られる', () => send({ type: 'hurt', by: 'shade', damage: 15, from: place() }));
button(acts, '怪異に触れられる', () => send({ type: 'hurt', by: 'anomaly', damage: 40, from: place() }));

for (const bus of BUSES) {
  const box = group(`単独の音: ${bus}`);
  for (const name of SOUND_NAMES.filter(n => SOUNDS[n].bus === bus))
    button(box, SOUNDS[name].loop ? `${name}（続く）` : name, b => {
      const m = wake();
      const { reach, loop } = SOUNDS[name];
      if (!loop) {
        m.play(name, { heard: reach ? heard(g.school, g.p, place(), reach) : undefined });
        return;
      }
      if (!loops.has(name)) loops.set(name, m.loop(name));
      if (!looping.delete(name)) looping.add(name);
      b.classList.toggle('on', looping.has(name));
    });
}

const roomSelect = el<HTMLSelectElement>('room');
for (const r of ROOMS) roomSelect.add(new Option(r.id));
roomSelect.onchange = () => standIn(g, roomSelect.value);
standIn(g, 'corridor');
const kindSelect = el<HTMLSelectElement>('kind');
for (const k of KINDS) kindSelect.add(new Option(k));
kindSelect.onchange = () => {
  mix?.hush();
  g.anomaly.kind = KINDS[kindSelect.selectedIndex];
};
el<HTMLInputElement>('volume').oninput = e => mix?.volume(Number((e.target as HTMLInputElement).value)); // the slider itself
el<HTMLInputElement>('taint').oninput = e => (g.taint = Number((e.target as HTMLInputElement).value));

const map = el<HTMLCanvasElement>('map');
const PX = 13; // px for a metre
const move = (e: PointerEvent): void => {
  if (!e.buttons) return;
  at.x = (e.offsetX - 130) / PX;
  at.z = (e.offsetY - 130) / PX;
};
map.onpointerdown = move;
map.onpointermove = move;

let was = performance.now();
let cost = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - was) / 1000);
  was = now;
  g.t += dt;
  const wobble = moving ? Math.sin(g.t * 5) * 0.6 : 0;
  Object.assign(g.anomaly, { x: g.p.x + at.x + wobble, z: g.p.z + at.z });
  if (g.anomaly.state === 'bound') g.anomaly.bind = Math.max(0, g.anomaly.bind - dt * 12);
  if (g.p.doing === 'reload' && (g.p.doT += dt) > g.p.doFor) g.p.doing = 'none';
  if (g.p.doing === 'chant' && g.altar) g.altar.chant = Math.min(12, g.altar.chant + dt);
  const from = performance.now();
  if (live) rig?.update(g, dt);
  cost += (performance.now() - from - cost) * 0.05;
  for (const [name, l] of loops) l.set(looping.has(name) ? 1 : 0);
  el('meter').textContent = `声 ${mix?.voices() ?? 0} / 1コマ ${cost.toFixed(3)} ms`;
  const c = map.getContext('2d');
  if (c) {
    c.fillStyle = '#0c1118';
    c.fillRect(0, 0, 260, 260);
    c.fillStyle = '#e8e4da';
    c.fillRect(127, 127, 6, 6);
    c.fillStyle = '#d8584a';
    c.fillRect(130 + at.x * PX - 3, 130 + at.z * PX - 3, 6, 6);
    c.fillStyle = '#7f8ea3';
    for (const f of g.foes) c.fillRect(130 + (f.x - g.p.x) * PX - 2, 130 + (f.z - g.p.z) * PX - 2, 4, 4);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

el('measure').onclick = async () => {
  const out = el('report');
  out.textContent = '測っている';
  const lines: string[] = [];
  for (const name of Object.keys(check.SCENES)) {
    const r = await check.runScene(name);
    lines.push(`${name}: ピーク ${r.peak} dB / 最大 ${r.loud} dB / 声 ${r.voices} / 1コマ ${r.cpu} ms`);
    out.textContent = lines.join('\n');
  }
  for (const s of await check.eachSound())
    lines.push(`${s.name}: ピーク ${s.peak} / 最大 ${s.loud} dB / ${s.long} 秒 / 中心 ${s.middle} Hz`);
  out.textContent = lines.join('\n');
};
