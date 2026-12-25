// What stands and rolls in the marches: the great guns, the lorries, and the armoured train they belong to.
import * as THREE from 'three';
import { BRIDGE } from '../data/routes.ts';
import { CANNON } from '../data/tune.ts';
import { angDiff, damp } from '../logic/math.ts';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import type { Cannon } from '../logic/types.ts';
import { type Ctx, heatMuzzle } from './ctx.ts';
import { gunboat } from './march/boats.ts';
import type { GunModel } from './march/gun.ts';
import { lorry } from './march/lorry.ts';
import { palaceGun } from './march/palaceGun.ts';
import { trainCar } from './march/train.ts';

export interface MarchGuns {
  draw: (c: Ctx, dt: number) => void;
  muzzleOf: (c: Cannon, out: THREE.Vector3) => void;
}
const GROUND: Record<Cannon['kind'], number> = { boat: BRIDGE.waterY, car: 0, palace: 0 };
const LORRIES = 3;

export function createMarchGuns(c: Ctx): MarchGuns {
  const { scene } = c.stage;
  const { foe, glow, hero } = c.mats;
  const pool: Record<Cannon['kind'], GunModel[]> = {
    boat: [gunboat(foe, glow)],
    car: [0, 1, 2].map(() => trainCar(foe, glow)),
    palace: [0, 1].map(() => palaceGun(foe, glow)),
  };
  const lorries = Array.from({ length: LORRIES }, () => lorry(hero, glow));
  for (const m of [...pool.boat, ...pool.car, ...pool.palace]) scene.add(m.root);
  for (const m of lorries) scene.add(m);
  const modelOf = (g: Ctx['g'], gun: Cannon): GunModel | undefined =>
    pool[gun.kind][g.march?.cannons.filter(o => o.kind === gun.kind).indexOf(gun) ?? 0];
  const plays = new Map<GunModel, Cannon>(); // the gun each model showed last
  let game = c.g;

  function drawGun(ctx: Ctx, gun: Cannon, dt: number): void {
    const model = modelOf(ctx.g, gun);
    if (!model) return;
    const dead = gun.st === 'dead';
    const { root, turret, barrel, maw } = model;
    root.visible = true;
    if (plays.get(model) !== gun) {
      // another gun: nothing is left of the one before
      plays.set(model, gun);
      root.position.y = GROUND[gun.kind];
      root.rotation.z = 0;
      turret.rotation.y = 0;
      barrel.rotation.x = 0;
    }
    const bob = gun.kind === 'boat' ? Math.sin(ctx.t * 0.9) * 0.18 - (dead ? 1.6 : 0) : 0;
    root.position.set(gun.x, damp(root.position.y, GROUND[gun.kind] + bob, 2, dt), gun.z);
    root.rotation.z = damp(root.rotation.z, dead && gun.kind === 'boat' ? 0.22 : 0, 1, dt);
    const at = gun.st === 'aim' ? { x: gun.tx, z: gun.tz } : ctx.g.mech;
    if (!dead) {
      const want = Math.atan2(at.x - gun.x, at.z - gun.z);
      turret.rotation.y += angDiff(turret.rotation.y, want) * Math.min(1, dt * 4);
    }
    barrel.rotation.x = damp(barrel.rotation.x, dead ? 0.35 : gun.st === 'aim' ? 0.1 : -0.05, 3, dt);
    heatMuzzle(maw.material, gun.st === 'aim' ? Math.min(1, gun.t / CANNON.aimSec) : 0);
    if (!dead || lookRoll() >= 0.35) return;
    const [x, z] = [gun.x + lookBetween(-1.5, 1.5), gun.z + lookBetween(-1.5, 1.5)];
    ctx.fx.smoke(x, gun.y, z, 2, { l: 3.4, a: 0.5, vy: 4 });
    if (lookRoll() < 0.5) ctx.fx.fire(x, gun.y - 1, z, 1.4, { l: 0.5 });
  }
  return {
    muzzleOf(gun, out) {
      const model = modelOf(game, gun);
      if (model) model.maw.getWorldPosition(out);
      else out.set(gun.x, gun.y, gun.z);
    },
    draw(ctx, dt) {
      game = ctx.g;
      for (const m of [...pool.boat, ...pool.car, ...pool.palace]) m.root.visible = false;
      for (const gun of ctx.g.march?.cannons ?? []) drawGun(ctx, gun, dt);
      lorries.forEach((m, i) => {
        const truck = ctx.g.march?.trucks[i];
        m.visible = !!truck;
        if (!truck) return;
        m.position.set(truck.x, truck.y + Math.sin(ctx.t * 13 + i) * 0.015 * truck.speed, truck.z);
        m.rotation.z = truck.dead ? 0.12 : 0;
        if (truck.speed > 1 && lookRoll() < 0.15) ctx.fx.dust(truck.x + lookBetween(-1, 1), truck.z + 3, 0.6);
        if (truck.hp < truck.maxHp * 0.5 && !truck.dead && lookRoll() < 0.12)
          ctx.fx.smoke(truck.x, truck.y + 1.8, truck.z - 2.4, 0.6, { a: 0.4, vy: 2 });
      });
    },
  };
}
