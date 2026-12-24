// The light over the field: storm, lightning, the church without lamps, and the morning.
import { damp, lerp, smooth } from '../logic/math.ts';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import type { MarchId } from '../data/routes.ts';
import type { Game } from '../logic/types.ts';
import type { Ctx } from './ctx.ts';
import { U } from './world.ts';

export interface SkyView {
  draw: (c: Ctx, dt: number) => void;
}
// How light it is: [on the way, at the end]. The capital gets lighter with every part, up to the morning of the last day.
const LIGHT: Record<MarchId, [number, number]> = {
  bridge: [0.3, 0.6],
  town: [0.12, 0.3],
  station: [0, 0.2],
  capital: [0.02, 1],
};
function marchLight(g: Game): number {
  if (!g.march) return 0;
  const [way, end] = LIGHT[g.march.id];
  if (g.phase === 'won') return lerp(way, end, smooth(0.5, 8, g.gun.t));
  return g.march.id === 'capital' ? way + g.march.part * 0.09 : way;
}
export function createSkyView(): SkyView {
  let nextLightning = 6;

  function lightning(c: Ctx, dt: number): number {
    const { feel } = c;
    nextLightning -= dt;
    if (nextLightning < 0 && c.dawn < 0.2) {
      nextLightning = lookBetween(7, 17);
      feel.flash = Math.max(feel.flash, lookBetween(0.6, 1));
      setTimeout(() => c.sound.thunder(lookBetween(0.4, 0.9)), lookBetween(400, 2000));
    }
    feel.flash = damp(feel.flash, 0, feel.flash > 0.3 ? 5 : 9, dt);
    return feel.flash * (lookRoll() < 0.8 ? 1 : 0.4);
  }
  function light(c: Ctx, flash: number): void {
    const { dawn, dark } = c;
    const { sky, key, fill } = c.stage.lights;
    const { fog } = c.stage;
    fog.color.setRGB(
      lerp(0.03, 0.5, dawn) + flash * 0.03,
      lerp(0.045, 0.31, dawn) + flash * 0.04,
      lerp(0.06, 0.2, dawn) + flash * 0.052,
    );
    fog.density = c.g.cut ? 0.0042 : lerp(0.0095, 0.0045, dawn);
    fog.color.multiplyScalar(1 - dark * 0.7);
    c.fx.fog.copy(fog.color);
    sky.color.setRGB(lerp(0.36, 1, dawn), lerp(0.46, 0.72, dawn), lerp(0.56, 0.5, dawn));
    key.color.setRGB(lerp(0.6, 1, dawn), lerp(0.75, 0.6, dawn), lerp(0.9, 0.3, dawn));
    sky.intensity = (lerp(0.7, 1.25, dawn) + flash * 0.8) * (1 - dark * 0.86);
    key.intensity = (lerp(1.5, 3.6, dawn) + flash * 1.4) * (1 - dark * 0.9);
    fill.intensity = 0.45 * (1 - dark * 0.86);
    c.stage.setExposure(lerp(1.38, 1.12, dawn), dawn);
    // the shadows are drawn around the mech only
    const at = c.mode === 'title' ? { x: 0, z: -4 } : c.g.mech;
    key.target.position.set(at.x, 0, at.z - 12);
    key.position.set(at.x + 26, lerp(50, 20, dawn), at.z - 64 * U.sun.value);
    fill.target.position.set(at.x, 0, at.z);
    fill.position.set(at.x - 22, 26, at.z + 40);
  }
  return {
    draw(c, dt) {
      const { g } = c;
      const morning = g.march
        ? marchLight(g)
        : g.mission !== 'drill' && g.phase === 'won' && g.gun.st === 'done'
          ? smooth(0.5, 9, g.gun.t)
          : 0;
      c.dawn = damp(c.dawn, morning, 2, dt);
      c.dark = g.mission === 'church' ? damp(c.dark, g.night.dark, 2, dt) : 0;
      U.sun.value = g.march?.id === 'capital' ? -1 : 1; // it lights the palace, and the way they came
      const flash = lightning(c, dt);
      U.dawn.value = c.dawn;
      U.flash.value = flash * 0.5;
      U.held.value = g.held;
      U.zones.value.forEach((v, i) => {
        const z = g.zones[i];
        if (z && z.t > 0) v.set(z.x, z.z, z.r, z.t / z.sec);
        else v.z = 0;
      });
      c.fx.rain.value = 1 - c.dawn;
      light(c, flash);
      c.world.update(dt, c.t, c.stage.fog.color, c.dawn);
      const eye = c.stage.camera.position;
      c.world.sky.position.set(eye.x, 0, eye.z);
    },
  };
}
