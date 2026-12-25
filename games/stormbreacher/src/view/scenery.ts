// What goes on around the fight: the landing craft, signal flares, the ships, the fire of a war further off, and the
// small signs over the men.
import { CHURCH_Z, DRILL } from '../data/field.ts';
import { clamp, smooth } from '../logic/math.ts';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import { groundY } from '../logic/terrain.ts';
import { craft } from './craft.ts';
import { atLeast, type Ctx } from './ctx.ts';
import { mortarPit } from './foeModels.ts';

const HOVE_TO = -1.2; // y of the craft beside ours
export interface Scenery {
  draw: (c: Ctx, dt: number) => void;
  signal: (z: number) => void; // three green flares: the line is ours
  mourn: (at: { x: number; y: number; z: number }) => void; // a light goes up where a man fell
  sinkShip: () => void;
  loseCraft: () => void; // the one on our left is hit on the way in
  reset: (c: Ctx) => void;
}
interface Flare {
  x: number;
  y: number;
  z: number;
  vy: number;
  t: number;
}
export function createScenery(c: Ctx): Scenery {
  const { scene } = c.stage;
  const ours = craft(c.mats.steel, c.mats.glow);
  const left = craft(c.mats.steel, c.mats.glow);
  const right = craft(c.mats.steel, c.mats.glow);
  ours.root.position.set(0, -1.1, 12);
  left.root.position.set(-17, HOVE_TO, 15);
  left.root.rotation.y = 0.05;
  right.root.position.set(18, HOVE_TO, 11);
  right.root.rotation.y = -0.06;
  right.ramp.rotation.x = -1.72;
  scene.add(ours.root, left.root, right.root);
  for (const [x, z] of [
    [36, -100],
    [-36, -128],
  ]) {
    const pit = mortarPit(c.mats.steel, c.mats.glow);
    pit.position.set(x, groundY(x, z), z);
    scene.add(pit);
  }
  const flares: Flare[] = [];
  const souls: { x: number; y: number; z: number; t: number }[] = [];
  const farGuns: { x: number; y: number; z: number; lean: number; left: number }[] = [];
  let shipHit = 0; // seconds until the ship of the second wave blows up
  let sinking = 0;

  function drawFlares(ctx: Ctx, dt: number): void {
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i];
      f.t += dt;
      if (f.vy > -2) f.vy -= 24 * dt;
      f.y += Math.max(f.vy, -2) * dt;
      ctx.fx.fire(f.x, f.y, f.z, 0.8, { l: 0.3, sp: 0.1, vy: 0, c: [1, 7, 3] });
      if (lookRoll() < 0.5) ctx.fx.smoke(f.x, f.y, f.z, 0.3, { a: 0.25, l: 1.4 });
      if (f.t > 6) flares.splice(i, 1);
    }
    for (let i = souls.length - 1; i >= 0; i--) {
      const s = souls[i];
      s.t += dt;
      const fade = 1 - s.t;
      if (s.t > 0.95) souls.splice(i, 1);
      else ctx.fx.tracer(s.x, s.y + 3.4, s.z, 0, 3, 0, 0.35 * fade, [5 * fade, 0.7, 0.3]);
    }
  }
  // the sappers at work, those left outside, and whoever runs out for them
  function drawMen(ctx: Ctx): void {
    const { g, fx } = ctx;
    for (const m of g.men) {
      if (m.dead) continue;
      if (m.task === 'fetch' && lookRoll() < 0.3) fx.dust(m.x, m.z, 0.35);
      if (m.task !== 'plant' || !g.sappers) continue;
      fx.tracer(m.x, m.y + 2.75, m.z, 0, 0.42, 0, 0.42, [0.5, 3, 2.1]);
      if (m.speed >= 0.6 || lookRoll() >= 0.12) continue;
      const [vx, vy, vz] = [lookBetween(-2, 2), lookBetween(1, 4), lookBetween(0, 3)];
      fx.spark(m.x, m.y + 0.9, m.z - 0.8, vx, vy, vz, { w: 0.03, l: 0.3 });
    }
    for (const w of g.wounded) {
      if (!w.outside || w.dead || g.men.some(m => m.id === w.by && !m.dead && m.hooked)) continue;
      const x = w.x + 1.1;
      const z = w.z + 0.3;
      const y = groundY(x, z);
      if (lookRoll() < 0.75) fx.fire(x, y + 0.25, z, 0.42, { l: 0.18, sp: 0.2, vy: 0.6, c: [9, 1.2, 0.7] });
      if (lookRoll() < 0.2) fx.smoke(x, y + 0.6, z, 0.55, { a: 0.4, vy: 3.4, l: 2.6 });
      if (lookRoll() >= 0.25) continue;
      const [vx, vy, vz] = [lookBetween(-1.5, 1.5), lookBetween(1, 4), lookBetween(-1.5, 1.5)];
      fx.spark(x, y + 0.3, z, vx, vy, vz, { w: 0.03, l: 0.35, c: [9, 2, 1] });
    }
  }
  function drawShips(ctx: Ctx, dt: number): void {
    const { fx, world } = ctx;
    const lost = world.ships[1];
    if (shipHit > 0 && ctx.g.cut) {
      shipHit -= dt;
      if (shipHit <= 0) {
        for (let i = 0; i < 6; i++) {
          const x = lost.position.x + lookBetween(-9, 9);
          const z = lost.position.z + lookBetween(-18, 18);
          fx.boom(x, lookBetween(2, 14), z, lookBetween(6, 11), { air: true, chunks: 6, shake: 0.4 });
        }
        ctx.sound.boom(3, 0.8);
        ctx.feel.flash = 0.8;
      }
    }
    if (sinking > 0) {
      sinking += dt;
      lost.rotation.x = Math.min(0.5, Math.max(0, sinking - 1) * 0.13);
      lost.position.y = -1.8 - Math.min(9, Math.max(0, sinking - 1.4) * 1.5);
    }
    for (const s of world.ships.slice(0, 2)) {
      if (lookRoll() >= 0.06 || Math.abs(ctx.stage.camera.position.z - s.position.z) >= 260) continue;
      fx.smoke(s.position.x, 8, s.position.z, 8, { l: 5, a: 0.5, vy: 5, sp: 2 });
      fx.fire(s.position.x + lookBetween(-3, 3), 5, s.position.z, 5, { l: 0.7 });
    }
  }
  // shells landing beyond the field, and tracers climbing from guns nobody sees
  function drawFarWar(ctx: Ctx, dt: number): void {
    if (ctx.dawn < 0.3 && ctx.g.mission === 'beach' && lookRoll() < dt * 1.1) {
      const x = (lookRoll() < 0.5 ? 1 : -1) * lookBetween(30, 58);
      const z = ctx.g.mech.z - lookBetween(20, 100);
      ctx.fx.boom(x, groundY(x, z), z, lookBetween(1.2, 2.4), { chunks: 0, dust: true });
      ctx.sound.boom(1.4, 0.16, clamp(x / 40, -1, 1));
    }
    const far = { church: CHURCH_Z - 70, drill: DRILL.cannonZ - 60, beach: Math.min(-90, ctx.g.mech.z - 60) };
    const farZ = ctx.g.march ? ctx.g.mech.z - 130 : far[ctx.g.mission as keyof typeof far];
    for (let i = 0; i < 3; i++)
      if (ctx.dawn < 0.3 && lookRoll() < 0.05)
        farGuns.push({
          x: lookBetween(-46, 46),
          y: lookBetween(6, 22),
          z: farZ,
          lean: lookBetween(-0.5, 0.5),
          left: 8,
        });
    for (let i = farGuns.length - 1; i >= 0; i--) {
      const s = farGuns[i];
      if (lookRoll() < 0.35) {
        s.left--;
        const look = { g: 4, l: 1.5, w: 0.12, c: [5, 1.4, 0.5] as [number, number, number] };
        ctx.fx.spark(s.x, s.y, s.z, Math.sin(s.lean) * 60, lookBetween(18, 26), 60, look);
      }
      if (s.left <= 0) farGuns.splice(i, 1);
    }
  }
  return {
    draw(ctx, dt) {
      const beach = ctx.g.mission === 'beach';
      ctx.fx.rush.value = ctx.feel.rush;
      for (const boat of [ours, left, right]) boat.root.visible = beach;
      if (ctx.mode === 'intro') {
        ours.ramp.rotation.x = -1.72 * smooth(2.6, 3.6, ctx.introT);
        ours.root.position.y = -1.1 + Math.sin(ctx.t * 1.4) * 0.1;
        if (ctx.introT < 3) atLeast(ctx, 0.03);
      }
      drawFlares(ctx, dt);
      drawMen(ctx);
      if (beach) drawShips(ctx, dt);
      drawFarWar(ctx, dt);
    },
    signal(z) {
      for (let i = 0; i < 3; i++)
        flares.push({ x: lookBetween(-12, 12), y: 1, z: z + lookBetween(-4, 6), vy: lookBetween(34, 42), t: 0 });
    },
    mourn: at => void souls.push({ ...at, t: 0 }),
    sinkShip() {
      shipHit = 0.9;
      sinking = 0.01;
    },
    loseCraft() {
      left.root.rotation.z = 0.3;
      left.root.position.y = -2.4;
    },
    reset(ctx) {
      flares.length = 0;
      souls.length = 0;
      shipHit = 0;
      sinking = 0;
      ctx.world.ships[1].rotation.x = 0;
      ctx.world.ships[1].position.y = -1.8;
      ours.ramp.rotation.x = 0;
      left.root.rotation.z = 0;
      left.root.position.y = HOVE_TO;
    },
  };
}
