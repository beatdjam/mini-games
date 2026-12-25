// Flashes, tracers, marks, smoke, ash and paper. Everything comes out of pools that are made once.
// Events start things; what goes on for a while (an altar at work, a haunt that scatters) is read from the state.
import * as THREE from 'three';
import type { AmmoId } from '../data/ids.ts';
import type { Anomaly, Game, GameEvent, Prop, Vec } from '../logic/types.ts';
import type { FxView, Stage } from './contract.ts';
import { AIR, torchFrom } from './fx/air.ts';
import { createDust } from './fx/dust.ts';
import { createFlakes, type FlakeKind } from './fx/flakes.ts';
import { createMarks } from './fx/marks.ts';
import { createRings } from './fx/rings.ts';
import { createShells } from './fx/shells.ts';
import { createSprites, SMOKE, SOFT, STAR, HALO, type Rgb } from './fx/sprites.ts';
import { createStreaks } from './fx/streaks.ts';
import { floorBelow, surfaceAt, type Stuff } from './fx/surface.ts';
import { END } from './haunt/end.ts';
import { clamp01, ease, lerp, look, step01 } from './haunt/look.ts';

type Shot = Extract<GameEvent, { type: 'shot' }>;
const PAPER: Rgb = [0.62, 0.59, 0.52];
const ASH: Rgb = [0.05, 0.048, 0.05];
const SOOT: Rgb = [0.014, 0.013, 0.015];
const EMBER: Rgb = [3.2, 0.95, 0.2];
const SALT: Rgb = [0.75, 0.8, 0.85];
const CLOTH: Rgb = [0.09, 0.088, 0.095];
const HOLY: Rgb = [1.5, 1.25, 0.85];
const CHIP: Record<Stuff, Rgb> = {
  plaster: [0.34, 0.32, 0.28],
  wood: [0.24, 0.14, 0.07],
  glass: [0.32, 0.4, 0.46],
  metal: [0.2, 0.2, 0.21],
};
const WOOD_DUST: Rgb = [0.17, 0.15, 0.13];
const TRACER: Record<AmmoId, Rgb> = {
  ball: [3.2, 2.0, 0.85],
  salt: [2.3, 2.7, 3.1],
  iron: [3.6, 1.3, 0.35],
  paper: [2.8, 2.3, 1.5],
};
const CHANT_FOR = 12; // s of chanting that fill the light
const FLASH = 2.6;
// the rules tell how far the anomaly is off its guard, 0..1
const openOf = (g: Game): boolean => ((g.anomaly as Anomaly & { open?: number }).open ?? 0) > 0.1; // the light of a shot, at its brightest

export function createFx(stage: Stage): FxView {
  const { scene } = stage;
  const fog = scene.fog instanceof THREE.FogExp2 ? scene.fog : null;
  const sprites = createSprites(fog);
  const flakes = createFlakes(fog);
  const streaks = createStreaks();
  const marks = createMarks();
  const shells = createShells();
  const rings = createRings();
  const flash = new THREE.PointLight(0xffc98a, 0, 13, 2);
  const flame = new THREE.PointLight(0xffc987, 0, 9, 2);
  scene.add(
    sprites.mesh,
    flakes.mesh,
    streaks.mesh,
    marks.mesh,
    shells.mesh,
    rings.mesh,
    createDust(fog),
    flash,
    flame,
  );

  let t = 0;
  let glow = 0; // of the last shot
  let chant = 0; // 0..1, how much of the altar's light is up
  let pulse = 0;
  let ended = -1;
  let drip = 0;
  let fresh = true;
  const washed = new Set<string>();
  // places that go on giving off ash for a moment
  const falls = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, high: 1.6, left: 0 }));
  let fallNext = 0;

  const spray = (
    kind: FlakeKind,
    n: number,
    at: Vec,
    nx: number,
    ny: number,
    nz: number,
    speed: number,
    size: number,
    color: Rgb,
    life = 2.4,
  ): void => {
    const floor = floorBelow(at.y);
    for (let i = 0; i < n; i++) {
      const f = flakes.add(kind, at.x, at.y, at.z, life * look.rand(0.6, 1.2), size * look.rand(0.5, 1.2));
      const k = speed * look.rand(0.35, 1.1);
      f.vx = nx * k + look.rand(-1, 1) * speed * 0.55;
      f.vy = ny * k + look.rand(-0.4, 1) * speed * 0.55;
      f.vz = nz * k + look.rand(-1, 1) * speed * 0.55;
      f.color = color;
      f.floor = floor;
    }
  };
  const smoke = (
    at: Vec,
    nx: number,
    ny: number,
    nz: number,
    speed: number,
    from: number,
    to: number,
    color: Rgb,
    alpha: number,
    life: number,
  ): void => {
    const s = sprites.add(SMOKE, at.x, at.y, at.z, life * look.rand(0.8, 1.2));
    s.vx = nx * speed + look.rand(-0.2, 0.2);
    s.vy = ny * speed + look.rand(-0.05, 0.25);
    s.vz = nz * speed + look.rand(-0.2, 0.2);
    s.from = from;
    s.to = to;
    s.color = color;
    s.alpha = alpha;
    s.cover = 1;
    s.lit = 1;
    s.spin = look.rand(-0.8, 0.8);
  };
  const shine = (tile: number, at: Vec, size: number, color: Rgb, life: number, grow = 1.5): void => {
    const s = sprites.add(tile, at.x, at.y, at.z, life);
    s.from = size;
    s.to = size * grow;
    s.color = color;
  };
  const sparks = (
    n: number,
    at: Vec,
    nx: number,
    ny: number,
    nz: number,
    speed: number,
    color: Rgb,
    life = 0.5,
  ): void => {
    const floor = floorBelow(at.y);
    for (let i = 0; i < n; i++) {
      const s = streaks.add(at.x, at.y, at.z, life * look.rand(0.4, 1.2));
      const k = speed * look.rand(0.4, 1.1);
      s.vx = nx * k + look.rand(-1, 1) * speed * 0.6;
      s.vy = ny * k + look.rand(-0.3, 1) * speed * 0.6;
      s.vz = nz * k + look.rand(-1, 1) * speed * 0.6;
      s.color = color;
      s.wide = 0.007;
      s.tail = 0.035;
      s.pull = 9;
      s.floor = floor;
    }
  };
  // what is the same for every kind of round wherever it lands
  const load = (ammo: AmmoId, at: Vec, nx: number, ny: number, nz: number): void => {
    if (ammo === 'salt') {
      shine(STAR, at, 0.34, [1.1, 1.25, 1.4], 0.09);
      spray('salt', 16, at, nx, ny, nz, 3.4, 0.014, SALT, 1.1);
      smoke(at, nx, ny, nz, 0.9, 0.1, 0.62, [0.7, 0.75, 0.8], 0.5, 0.55);
    } else if (ammo === 'iron') {
      shine(STAR, at, 0.26, [3.4, 1.5, 0.45], 0.07);
      sparks(11, at, nx, ny, nz, 5, EMBER, 0.55);
    } else if (ammo === 'paper') {
      shine(SOFT, at, 0.3, [1.2, 0.8, 0.35], 0.12);
      for (let i = 0; i < 5; i++) {
        spray('paper', 1, at, nx, ny, nz, 1.9, 0.055, PAPER, 1.6);
      }
      const f = flakes.add('paper', at.x + nx * 0.03, at.y + ny * 0.03, at.z + nz * 0.03, 1.4, 0.07);
      Object.assign(f, { vx: nx * 0.8, vy: 0.6, vz: nz * 0.8, color: PAPER, burn: 0.9, floor: floorBelow(at.y) });
    } else shine(STAR, at, 0.2, [2.6, 1.7, 0.8], 0.05);
  };
  // On its guard: the round breaks on a hard black skin and flies off.
  const glance = (at: Vec, back: [number, number, number]): void => {
    spray('chip', 7, at, back[0], back[1] + 0.35, back[2], 3.4, 0.03, SOOT, 1.1);
    smoke(at, back[0], back[1], back[2], 0.7, 0.07, 0.34, SOOT, 0.8, 0.4);
    const w = look.rand(-1, 1);
    sparks(
      2,
      at,
      back[0] * 0.3 + back[2] * w,
      look.rand(0.2, 1),
      back[2] * 0.3 - back[0] * w,
      8,
      [0.9, 0.42, 0.2],
      0.16,
    );
  };
  // Off its guard: papers and straw rush in from all sides and sink into the opening.
  const bite = (e: Shot, back: [number, number, number]): void => {
    const { to } = e;
    shine(STAR, to, 0.6, [1.9, 1.75, 1.45], 0.07);
    shine(HALO, to, 0.85, [0.42, 0.37, 0.28], 0.13, 0.08);
    for (let i = 0; i < 13; i++) {
      const w = look.rand(0, 6.28);
      const u = look.rand(-0.6, 1);
      const s = Math.sqrt(1 - Math.min(1, u * u));
      const far = look.rand(0.55, 1.15);
      const life = look.rand(0.13, 0.24);
      const [x, y, z] = [Math.cos(w) * s + back[0] * 0.6, u, Math.sin(w) * s + back[2] * 0.6];
      if (i < 7) {
        const f = flakes.add('paper', to.x + x * far, to.y + y * far, to.z + z * far, life, 0.085);
        // the air slows a paper, so it starts faster than the way asks for
        Object.assign(f, {
          vx: (-x * far * 1.25) / life,
          vy: (-y * far * 1.25) / life,
          vz: (-z * far * 1.25) / life,
          color: PAPER,
          glow: 0.8,
          wide: 0.045,
          long: 0.14,
        });
      } else {
        const r = streaks.add(to.x + x * far, to.y + y * far, to.z + z * far, life * 1.4);
        Object.assign(r, {
          vx: (-x * far) / life,
          vy: (-y * far) / life,
          vz: (-z * far) / life,
          far,
          wide: 0.016,
          tail: 0.07,
          color: [1.5, 1.05, 0.5],
        });
      }
    }
    spray('paper', 5, to, back[0], 0.4, back[2], 1.8, 0.05, PAPER, 1.8);
  };
  const strike = (e: Shot, g: Game): void => {
    const { to, from } = e;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    const back: [number, number, number] = [-dx / l, -dy / l, -dz / l];
    if (e.hit === 'wall') {
      const s = surfaceAt(g.school, from, to);
      load(e.ammo, to, s.nx, s.ny, s.nz);
      marks.add(s.stuff, to, s.nx, s.ny, s.nz, s.stuff === 'glass' ? 0.42 : s.stuff === 'wood' ? 0.26 : 0.24);
      if (e.ammo === 'salt') marks.add('salt', to, s.nx, s.ny, s.nz, 0.4);
      if (e.ammo === 'paper') marks.add('charm', to, s.nx, s.ny, s.nz, 0.26);
      const chip = s.stuff === 'glass' ? 'glass' : 'chip';
      spray(
        chip,
        s.stuff === 'glass' ? 16 : 9,
        to,
        s.nx,
        s.ny,
        s.nz,
        2.6,
        s.stuff === 'glass' ? 0.034 : 0.022,
        CHIP[s.stuff],
      );
      if (s.stuff === 'metal') sparks(7, to, s.nx, s.ny, s.nz, 4.5, EMBER, 0.4);
      if (s.stuff !== 'glass')
        for (let i = 0; i < 3; i++)
          smoke(
            to,
            s.nx,
            s.ny,
            s.nz,
            0.7 + i * 0.5,
            0.08,
            0.5 + i * 0.14,
            s.stuff === 'wood' ? WOOD_DUST : CHIP[s.stuff],
            0.5,
            0.9,
          );
      return;
    }
    if (e.hit === 'none') return;
    if (e.hit !== 'anomaly' || openOf(g) || g.anomaly.state === 'bound') load(e.ammo, to, ...back);
    if (e.hit === 'pool') {
      spray('ash', 9, to, 0, 1, 0, 1.9, 0.035, SOOT, 0.7);
      smoke(to, 0, 1, 0, 0.5, 0.15, 0.7, SOOT, 0.7, 0.8);
      return;
    }
    if (e.hit === 'shroud') {
      spray('cloth', 5, to, ...back, 1.4, 0.075, CLOTH, 2.2);
      return;
    }
    if (e.hit === 'anomaly') {
      if (openOf(g) || g.anomaly.state === 'bound') bite(e, back);
      else glance(to, back);
      return;
    }
    // a body: ash is knocked out of the far side, and a little comes back
    const strong = e.hit === 'head' ? 2 : 1;
    spray('ash', 9 * strong, to, -back[0], -back[1] + 0.3, -back[2], 2.6, 0.04, ASH, 1.4);
    spray('ash', 4 * strong, to, ...back, 1.3, 0.03, ASH, 1.2);
    for (let i = 0; i < 2 * strong; i++) smoke(to, -back[0], -back[1], -back[2], 1.4, 0.16, 0.75, ASH, 0.75, 0.6);
    if (e.hit === 'head') {
      shine(HALO, to, 0.22, [0.5, 0.45, 0.38], 0.1, 2.6);
      shine(STAR, to, 0.6, [2.3, 1.9, 1.3], 0.08);
      sparks(6, to, -back[0], 0.4, -back[2], 4, [2, 1.6, 1.1], 0.35);
    }
  };
  const shot = (e: Shot, g: Game): void => {
    const { from, to } = e;
    glow = 1;
    AIR.uFlash.value.set(from.x, from.y, from.z, 1);
    flash.position.set(from.x, from.y, from.z);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    const dir = { x: dx / l, y: dy / l, z: dz / l };
    const color = TRACER[e.ammo];
    shine(
      STAR,
      { x: from.x + dir.x * 0.08, y: from.y + dir.y * 0.08, z: from.z + dir.z * 0.08 },
      look.rand(0.34, 0.5),
      [color[0], color[1], color[2]],
      0.045,
      1.2,
    );
    shine(SOFT, from, 0.7, [0.9, 0.55, 0.25], 0.05);
    shine(
      STAR,
      { x: from.x + dir.x * 0.24, y: from.y + dir.y * 0.24, z: from.z + dir.z * 0.24 },
      0.2,
      [2, 1.4, 0.8],
      0.035,
    );
    smoke(from, dir.x, dir.y, dir.z, 1.6, 0.05, 0.42, [0.5, 0.5, 0.52], 0.16, 0.75);
    const s = streaks.add(from.x, from.y, from.z, 0.6);
    const speed = 170;
    Object.assign(s, {
      vx: dir.x * speed,
      vy: dir.y * speed,
      vz: dir.z * speed,
      far: l,
      tail: 0.02,
      wide: 0.02,
      color,
    });
    shells.add(from.x - dir.x * 0.45, from.y + 0.02, from.z - dir.z * 0.45, g.p.yaw);
    strike(e, g);
  };
  const burst = (at: Vec, dark: boolean): void => {
    const floor = floorBelow(at.y);
    rings.add(at.x, floor + 0.05, at.z, 6.5, 0.7, dark ? [1.1, 0.1, 0.05] : [0.7, 0.7, 0.75], 0, 0.7);
    for (let i = 0; i < 16; i++) {
      const w = (i / 16) * Math.PI * 2;
      smoke(
        { x: at.x, y: floor + 0.15, z: at.z },
        Math.cos(w),
        0.08,
        Math.sin(w),
        4.2,
        0.35,
        1.5,
        dark ? SOOT : CHIP.plaster,
        0.55,
        1.1,
      );
    }
    const middle = { x: at.x, y: at.y + 1.2, z: at.z };
    if (dark) {
      sparks(26, middle, 0, 0.6, 0, 5, EMBER, 0.9);
      spray('ash', 26, middle, 0, 0.4, 0, 4, 0.05, SOOT, 2.2);
    }
  };
  // black water that has been answered with the right round: it boils up white and is gone
  const wash = (p: Prop): void => {
    marks.add('wet', { x: p.x, y: p.y + 0.004, z: p.z }, 0, 1, 0, 1.35);
    rings.add(p.x, p.y + 0.03, p.z, 2.2, 0.8, [0.5, 0.55, 0.62], 0, 0.8);
    shine(SOFT, { x: p.x, y: p.y + 0.25, z: p.z }, 0.9, [0.45, 0.5, 0.58], 0.4, 1.5);
    for (let i = 0; i < 26; i++) {
      const w = look.rand(0, 6.28);
      const r = look.rand(0, 0.6);
      const at = { x: p.x + Math.cos(w) * r, y: p.y + 0.05, z: p.z + Math.sin(w) * r };
      if (i < 9) smoke(at, 0, 1, 0, look.rand(0.7, 1.7), 0.18, 0.8, i % 3 ? SOOT : [0.6, 0.64, 0.7], 0.65, 1.4);
      const f = flakes.add('ash', at.x, at.y, at.z, look.rand(1, 2.2), look.rand(0.02, 0.05));
      Object.assign(f, { vy: look.rand(0.6, 1.9), color: i % 2 ? SOOT : SALT, glow: i % 2 ? 0 : 0.5, floor: p.y });
    }
  };
  const chanting = (g: Game, dt: number): void => {
    const a = g.altar;
    const on = a !== null && g.p.doing === 'chant';
    chant = lerp(chant, on ? 1 : 0, ease(on ? 2.5 : 3.5, dt));
    if (!a) {
      flame.intensity = 0;
      AIR.uFlame.value.w = 0;
      return;
    }
    const done = clamp01(a.chant / CHANT_FOR);
    const flick = 0.9 + 0.1 * Math.sin(t * 11 + Math.sin(t * 5) * 2);
    const power =
      (0.18 + chant * (0.5 + done * 1.3)) *
      flick *
      (ended >= 0 ? 1 - step01(ended, END.scatter[0] - 0.4, END.scatter[0] + 1) : 1);
    flame.position.set(a.x, a.y + 1.05, a.z);
    flame.intensity = power;
    AIR.uFlame.value.set(a.x, a.y + 1.05, a.z, power * 1.5);
    if (chant < 0.05) return;
    pulse -= dt;
    if (pulse <= 0) {
      pulse = lerp(1.5, 0.55, done);
      rings.add(a.x, a.y + 0.04, a.z, 2.6 + done * 3, 1.5, [0.5 * chant, 0.42 * chant, 0.27 * chant], 0, 0.8);
    }
    // papers wind up out of the altar, faster and higher the nearer the end
    drip += dt * (9 + done * 34) * chant;
    while (drip > 1) {
      drip -= 1;
      const w = look.rand(0, 6.28);
      const r = look.rand(0.35, 0.95);
      const f = flakes.add(
        'paper',
        a.x + Math.cos(w) * r,
        a.y + look.rand(0.05, 0.5),
        a.z + Math.sin(w) * r,
        look.rand(1.4, 2.4),
        look.rand(0.03, 0.065),
      );
      const round = 1.7 + done * 1.6;
      Object.assign(f, {
        vx: -Math.sin(w) * round,
        vz: Math.cos(w) * round,
        vy: 0.5,
        lift: 3.1 + done * 2.2,
        color: PAPER,
        glow: 0.12 + done * 0.35,
        floor: a.y,
      });
      if (look.next() < 0.45) {
        const s = sprites.add(SOFT, a.x + Math.cos(w) * r * 0.6, a.y + 0.3, a.z + Math.sin(w) * r * 0.6, 1.3);
        Object.assign(s, { vy: look.rand(0.6, 1.5), from: 0.035, to: 0.01, color: HOLY, drag: 0.4 });
      }
    }
  };
  const sealing = (g: Game, dt: number): void => {
    const a = g.anomaly;
    if (a.state !== 'sealed') {
      ended = -1;
      return;
    }
    const was = ended;
    ended = Math.max(0, ended) + dt;
    const crossed = (at: number): boolean => was < at && ended >= at;
    if (crossed(END.scatter[0])) {
      rings.add(a.x, a.y + 0.05, a.z, 7, 2.6, [0.16, 0.15, 0.13], 0, 0.6);
      shine(SOFT, { x: a.x, y: a.y + 1.3, z: a.z }, 1.5, [0.22, 0.21, 0.18], 1.2, 1.6);
    }
    if (ended > END.scatter[0] && ended < END.scatter[1]) {
      // from the head down, as the figure goes
      const u = (ended - END.scatter[0]) / (END.scatter[1] - END.scatter[0]);
      const y = a.y + lerp(2.0, 0.15, u);
      drip += dt * 105;
      while (drip > 1) {
        drip -= 1;
        const w = look.rand(0, 6.28);
        const r = look.rand(0.05, 0.32);
        const f = flakes.add(
          'paper',
          a.x + Math.cos(w) * r,
          y + look.rand(-0.15, 0.15),
          a.z + Math.sin(w) * r,
          look.rand(3, 6),
          look.rand(0.03, 0.075),
        );
        Object.assign(f, {
          vx: Math.cos(w) * 0.9 - Math.sin(w) * 0.8,
          vz: Math.sin(w) * 0.9 + Math.cos(w) * 0.8,
          vy: look.rand(0.6, 2.2),
          lift: 1.1,
          color: PAPER,
          glow: 0.34,
          floor: a.y,
        });
      }
    }
    // and one last paper, when nobody is there any more
    if (crossed(END.person[2] + 0.5)) {
      const f = flakes.add('paper', a.x, a.y + 1.5, a.z, 9, 0.12);
      Object.assign(f, { wide: 0.07, long: 0.15, color: PAPER, glow: 0.12, floor: a.y, spin: 1.2 });
    }
  };

  return {
    update(g, dt) {
      t += dt;
      AIR.uTime.value = t;
      torchFrom(g.p);
      // the flash holds for a frame or two and drops at once, or it would read as a lamp
      glow *= Math.exp(-34 * dt);
      if (glow < 0.004) glow = 0;
      flash.intensity = glow * FLASH;
      AIR.uFlash.value.w = glow;
      for (const p of g.props) {
        if (p.kind !== 'pool' || !p.done || washed.has(p.id)) continue;
        washed.add(p.id);
        if (!fresh) wash(p);
      }
      fresh = false;
      for (const f of falls) {
        if (f.left <= 0) continue;
        f.left -= dt;
        const n = look.next() < dt * 70 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const y = f.y + look.rand(0.05, 1) * f.high * clamp01(f.left * 1.1);
          const a = flakes.add(
            'ash',
            f.x + look.rand(-0.28, 0.28),
            y,
            f.z + look.rand(-0.28, 0.28),
            look.rand(1.2, 2.6),
            look.rand(0.018, 0.05),
          );
          Object.assign(a, {
            vx: look.rand(-0.4, 0.4),
            vy: look.rand(0.1, 0.9),
            vz: look.rand(-0.4, 0.4),
            color: ASH,
            floor: f.y,
          });
          if (look.next() < 0.22) {
            const s = sprites.add(SOFT, a.x, a.y, a.z, look.rand(0.5, 1.1));
            Object.assign(s, {
              vy: look.rand(0.4, 1.3),
              vx: look.rand(-0.3, 0.3),
              from: 0.03,
              to: 0.008,
              color: EMBER,
            });
          }
        }
        if (look.next() < dt * 16) smoke({ x: f.x, y: f.y + 0.3, z: f.z }, 0, 1, 0, 0.6, 0.35, 1.0, ASH, 0.5, 1.1);
      }
      chanting(g, dt);
      sealing(g, dt);
      sprites.update(dt);
      flakes.update(dt);
      streaks.update(dt);
      shells.update(dt);
      rings.update(dt);
    },
    on(e, g) {
      const a = g.anomaly;
      switch (e.type) {
        case 'shot':
          shot(e, g);
          break;
        case 'foe':
          if (e.what === 'dead') {
            const f = falls[fallNext];
            fallNext = (fallNext + 1) % falls.length;
            const kind = g.foes.find(q => q.id === e.id)?.kind;
            Object.assign(f, {
              x: e.at.x,
              y: floorBelow(e.at.y),
              z: e.at.z,
              high: kind === 'crawler' ? 0.6 : 1.6,
              left: 1.15,
            });
            smoke({ x: e.at.x, y: f.y + 0.9, z: e.at.z }, 0, 0.3, 0, 1, 0.5, 1.5, ASH, 0.6, 1);
          } else if (e.what === 'rise') {
            const y = floorBelow(e.at.y);
            for (let i = 0; i < 9; i++)
              smoke(
                { x: e.at.x + look.rand(-0.3, 0.3), y: y + 0.1, z: e.at.z + look.rand(-0.3, 0.3) },
                0,
                1,
                0,
                0.8,
                0.3,
                1.1,
                SOOT,
                0.7,
                1.3,
              );
            rings.add(e.at.x, y + 0.03, e.at.z, 1.1, 1.1, [0.16, 0.05, 0.03]);
          }
          break;
        case 'anomaly': {
          const what: string = e.what;
          if (what === 'open') {
            const m = { x: a.x - Math.sin(a.yaw) * 0.3, y: a.y + 1.2, z: a.z - Math.cos(a.yaw) * 0.3 };
            shine(SOFT, m, 1.1, [0.9, 0.82, 0.66], 0.3, 1.6);
            spray('paper', 14, m, -Math.sin(a.yaw), 0.4, -Math.cos(a.yaw), 1.7, 0.05, PAPER, 2.4);
          } else if (what === 'shut') {
            for (let i = 0; i < 6; i++)
              smoke({ x: a.x, y: a.y + 0.7 + i * 0.15, z: a.z }, 0, 0.1, 0, 0.8, 0.2, 0.8, SOOT, 0.7, 0.6);
          }
          if (e.what === 'loose' || e.what === 'rage') burst(a, e.what === 'rage');
          else if (e.what === 'appear' || e.what === 'gone') {
            for (let i = 0; i < 12; i++)
              smoke(
                { x: a.x + look.rand(-0.3, 0.3), y: a.y + look.rand(0.1, 1.9), z: a.z + look.rand(-0.3, 0.3) },
                0,
                e.what === 'gone' ? 1 : -0.3,
                0,
                0.6,
                0.3,
                1.2,
                SOOT,
                0.6,
                1.2,
              );
          } else if (e.what === 'bound') {
            rings.add(a.x, a.y + 0.05, a.z, 3.2, 0.6, [1.3, 1.15, 0.85], 0.1, 0.7);
            spray('paper', 18, { x: a.x, y: a.y + 1.3, z: a.z }, 0, 0.3, 0, 3.2, 0.06, PAPER, 2.6);
          }
          break;
        }
        case 'bell': {
          // the nearer the true place, the more rings, the farther and the brighter
          const n = 1 + Math.round(e.answer * 4);
          const k = 0.1 + e.answer * 0.42;
          for (let i = 0; i < n; i++)
            rings.add(
              g.p.x,
              g.p.y + 0.06,
              g.p.z,
              2.4 + e.answer * 8,
              1.1 + e.answer * 1.1,
              [k * 0.9, k * 0.95, k],
              i * 0.2,
              1,
            );
          const at = { x: g.p.x - Math.sin(g.p.yaw) * 0.35, y: g.p.y + 1.2, z: g.p.z - Math.cos(g.p.yaw) * 0.35 };
          shine(HALO, at, 0.12, [k, k, k * 0.9], 0.5, 6);
          break;
        }
        case 'eaten': {
          const dx = a.x - e.at.x;
          const dy = a.y + 1.1 - e.at.y;
          const dz = a.z - e.at.z;
          for (let i = 0; i < 26; i++) {
            const life = look.rand(0.5, 1.2);
            const s = sprites.add(
              SOFT,
              e.at.x + look.rand(-0.15, 0.15),
              e.at.y + look.rand(-0.15, 0.15),
              e.at.z + look.rand(-0.15, 0.15),
              life,
            );
            Object.assign(s, {
              vx: dx / life,
              vy: dy / life,
              vz: dz / life,
              drag: 0,
              from: look.rand(0.05, 0.14),
              to: 0.03,
              color: [2.4, 1.3, 0.45],
            });
          }
          shine(SOFT, e.at, 0.9, [1.6, 1, 0.45], 0.25, 0.2);
          break;
        }
        case 'altar': {
          const b = g.altar;
          if (!b) break;
          rings.add(b.x, b.y + 0.04, b.z, 2.4, 1.1, [0.8, 0.7, 0.5]);
          spray('paper', 22, { x: b.x, y: b.y + 0.7, z: b.z }, 0, 1, 0, 1.9, 0.055, PAPER, 3);
          break;
        }
        case 'wrong': {
          const b = g.altar ?? a;
          for (let i = 0; i < 8; i++)
            smoke(
              { x: b.x + look.rand(-0.3, 0.3), y: b.y + 0.6, z: b.z + look.rand(-0.3, 0.3) },
              0,
              1,
              0,
              1.3,
              0.3,
              1.2,
              SOOT,
              0.8,
              1.5,
            );
          sparks(18, { x: b.x, y: b.y + 0.7, z: b.z }, 0, 1, 0, 3, EMBER, 0.9);
          break;
        }
        case 'noise':
          if (e.what === 'glass') spray('glass', 34, e.at, 0, 0.3, 0, 2.6, 0.045, CHIP.glass, 5);
          break;
        case 'step':
          if (e.loud > 10)
            smoke({ x: e.at.x, y: e.at.y + 0.04, z: e.at.z }, 0, 0.2, 0, 0.5, 0.1, 0.5, CHIP.plaster, 0.12, 0.7);
          break;
        case 'found':
          for (let i = 0; i < 8; i++) {
            const s = sprites.add(
              SOFT,
              e.prop.x + look.rand(-0.15, 0.15),
              e.prop.y + look.rand(0, 0.2),
              e.prop.z + look.rand(-0.15, 0.15),
              look.rand(0.6, 1.2),
            );
            Object.assign(s, { vy: look.rand(0.15, 0.5), from: 0.03, to: 0.008, color: [0.9, 0.95, 1.05] });
          }
          break;
      }
    },
  };
}
