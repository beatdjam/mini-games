// What the rules say happened, as light, smoke, sound and words.
import { t } from '@engine/core/index.ts';
import { CHURCH_Z, DRILL, GATE_Z } from '../data/field.ts';
import type { EnemyKind } from '../data/tune.ts';
import { clamp } from '../logic/math.ts';
import { lookBetween, lookRoll } from '../logic/dice.ts';
import { groundY } from '../logic/terrain.ts';
import type { GameEvents, RadioLine } from '../logic/types.ts';
import type { BigGuns } from './bigGuns.ts';
import type { CameraView } from './camera.ts';
import { atLeast, type Ctx, panAt, volumeAt } from './ctx.ts';
import type { FoeView } from './foeView.ts';
import type { Hud } from './hud/hud.ts';
import type { Scenery } from './scenery.ts';
import { modelOf, standWalls } from './standWalls.ts';

export interface Parts {
  hud: Hud;
  foes: FoeView;
  guns: BigGuns;
  scenery: Scenery;
  camera: CameraView;
}
type Handlers = { [K in keyof GameEvents]?: (data: GameEvents[K], c: Ctx) => void };

const KILL_SIZE: Record<EnemyKind, number> = {
  grunt: 0.85,
  hound: 1.3,
  nest: 3,
  tank: 2.6,
  ram: 2.4,
  target: 0.7,
  sniper: 0.9,
  barge: 3,
};
const KILL_CHUNKS: Record<EnemyKind, number> = {
  grunt: 5,
  hound: 5,
  nest: 26,
  tank: 18,
  ram: 5,
  target: 6,
  sniper: 4,
  barge: 22,
};
const line = (who: RadioLine['who'], key: string, sec: number): RadioLine => ({ who, key, sec, now: false });
const around = (r: number): number => lookBetween(-r, r);

export function createEvents({ hud, foes, guns, scenery, camera }: Parts) {
  const { messages: say, marks } = hud;
  // a word or a sound a moment later, unless another sortie has started by then
  let sortie = 0;
  const later = (ms: number, run: () => void): void => {
    const mine = sortie;
    setTimeout(() => {
      if (mine === sortie) run();
    }, ms);
  };

  const shots: Handlers = {
    rifle(m, c) {
      const flash = { l: 0.06, sp: 0, vy: 0 };
      c.fx.fire(m.x - Math.sin(m.yaw), m.y + 1.3, m.z - Math.cos(m.yaw), 0.22, flash);
      c.sound.rifle(panAt(c, m.x));
    },
    nestGun(e, c) {
      c.fx.fire(e.x + around(0.1), e.y + 3.35, e.z + 4.2, 0.85, { l: 0.06, sp: 0, vy: 0, c: [9, 4, 1.4] });
      c.sound.enemyGun(volumeAt(c, e.x, e.z), panAt(c, e.x));
    },
    gruntGun(e, c) {
      const s = Math.sin(e.yaw);
      const co = Math.cos(e.yaw);
      const flash = { l: 0.06, sp: 0, vy: 0 };
      c.fx.fire(e.x - s * 1.5 + co * 0.6, e.y + 1.65, e.z - co * 1.5 - s * 0.6, 0.45, flash);
      c.sound.enemyGun(volumeAt(c, e.x, e.z) * 0.6, panAt(c, e.x));
    },
    aimFlash: (e, c) => c.fx.fire(e.x, e.y + 2.2, e.z + 0.6, 0.5, { l: 0.3, sp: 0, vy: 0, c: [6, 0.5, 0.2] }),
    tankAim: (_e, c) => c.sound.whistle(1.2, 0),
    tankGun(d, c) {
      c.fx.boom(d.x, d.y - 1, d.z, 0.9, { air: true, chunks: 0 });
      c.sound.boom(1.2, 0.8, panAt(c, d.x));
    },
    mortar: (_d, c) => c.sound.whistle(1.5, 0),
    salvo: (_d, c) => c.sound.salvo(),
    dirt(d, c) {
      if (!d.ours || lookRoll() < 0.4) c.fx.dust(d.x, d.z, 0.35, { vy: 2.6 });
    },
    spat(d, c) {
      c.fx.dust(d.x, d.z, 0.3, { l: 0.5 });
      for (let i = 0; i < 2; i++)
        c.fx.spark(d.x, d.y, d.z + 0.3, around(3), lookBetween(0, 4), lookBetween(2, 6), { w: 0.03, l: 0.2 });
    },
    hit(d, c) {
      const look = { w: 0.045, l: 0.25, c: [6, 4, 2] as [number, number, number] };
      for (let i = 0; i < 2; i++) c.fx.spark(d.x, d.y, d.z, around(5), lookBetween(1, 7), lookBetween(1, 8), look);
    },
    boom(d, c) {
      const m = c.g.mech;
      const near = clamp(1.3 - Math.hypot(d.x - m.x, d.z - m.z) / 22, 0.05, 1);
      c.fx.boom(d.x, groundY(d.x, d.z), d.z, d.s, { shake: near * 0.3 * d.s, dust: d.mortar, chunks: 9 });
      c.sound.boom(d.s * 0.8, volumeAt(c, d.x, d.z), panAt(c, d.x));
    },
    kill({ e, src }, c) {
      const size = KILL_SIZE[e.kind];
      c.fx.boom(e.x, e.y + e.h * 0.35 + e.lift, e.z, size, {
        metal: true,
        chunks: KILL_CHUNKS[e.kind],
        shake: size > 2 ? 0.7 : 0.08,
        air: e.lift > 1,
        dust: e.kind === 'nest',
      });
      c.sound.boom(size * 0.7, volumeAt(c, e.x, e.z), panAt(c, e.x));
      if (e.kind === 'ram') say.pop(t('pop.ram'), 'good');
      if (e.kind === 'sniper') say.pop(t('pop.sniper'), 'good');
      if (e.kind === 'barge') say.pop(t('pop.barge'), 'good');
      if (e.kind !== 'tank' && e.kind !== 'nest') return;
      foes.wrecks.push({ x: e.x, y: e.y, z: e.z, t: 0 });
      // (a tank the mech runs through has a banner of its own: `pierced`)
      const runThrough = e.kind === 'tank' && src === 'charge' && !!c.g.mech.charge;
      if (src !== 'men' && !runThrough) say.pop(e.kind === 'tank' ? t('pop.tank') : t('pop.nest'), 'good');
    },
    doomed() {
      say.pop(t('pop.doomed'), 'good');
    },
    land: (e, c) => c.fx.dust(e.x, e.z, 0.7),
    order: (_e, c) => c.sound.tick(),
  };

  const shield: Handlers = {
    guard: (d, c) => (d.up ? c.sound.shieldUp() : c.sound.shieldDown()),
    block(d, c) {
      const { fx, feel, g } = c;
      const ahead = { x: -Math.sin(g.mech.yaw), z: -Math.cos(g.mech.yaw) };
      feel.block = Math.min(1, feel.block + (d.shell ? 1 : 0.28));
      fx.fire(d.x, d.y, d.z, d.shell ? 2.4 : 0.42, { l: 0.12, sp: 0.2, vy: 0, c: [9, 6, 3] });
      for (let i = 0; i < (d.shell ? 34 : 7); i++) {
        const a = lookBetween(0, 6.28);
        const out = lookBetween(4, d.shell ? 22 : 13);
        const vx = ahead.x * lookBetween(1, 9) - Math.cos(a) * out * ahead.z;
        const vz = ahead.z * lookBetween(1, 9) + Math.cos(a) * out * ahead.x;
        const look = { w: d.shell ? 0.1 : 0.05, l: lookBetween(0.15, 0.45) };
        fx.spark(d.x, d.y, d.z, vx, Math.sin(a) * out * 0.8 + 3, vz, look);
      }
      if (!d.shell) {
        c.sound.clang(d.k);
        atLeast(c, 0.1);
        if (lookRoll() < 0.3) fx.light(d.x, d.y, d.z, 2.4, 0.12);
        return;
      }
      c.sound.bigClang();
      atLeast(c, 0.55);
      fx.light(d.x, d.y, d.z, 9, 0.35);
      feel.kick = 1;
      say.pop(t('pop.press', { n: Math.round(d.pressure) }), 'press');
    },
    returnFire(d, c) {
      const m = c.g.mech;
      const [x, z] = [m.x - Math.sin(m.yaw) * 2.4, m.z - Math.cos(m.yaw) * 2.4];
      hud.countReturn();
      c.sound.volley(d.k);
      say.pop(d.k > 0.75 ? t('pop.backFull') : t('pop.back'), 'press');
      for (let i = 0; i < 5; i++) {
        const [px, py] = [x + around(2) * Math.cos(m.yaw), m.y + lookBetween(1, 4)];
        c.fx.fire(px, py, z, 0.9 + d.k, { l: 0.12, sp: 0.4, vy: 0, c: [9, 6, 3] });
      }
      c.fx.light(x, m.y + 3, z, 3 + 5 * d.k, 0.2);
      c.feel.kick = Math.max(c.feel.kick, 0.5 + d.k);
      atLeast(c, 0.15 + 0.3 * d.k);
    },
    crit: (_d, c) => c.sound.crit(),
    deny: d => say.pop(t('pop.deny', { n: d.need }), 'bad'),
    salvage(d, c) {
      say.pop(t('pop.salvage', { n: d.n }), 'press');
      c.sound.clang(0.8);
      c.feel.block = 0.8;
    },
    shatter(_d, c) {
      const m = c.g.mech;
      const s = Math.sin(m.yaw);
      const co = Math.cos(m.yaw);
      c.sound.shatter();
      c.fx.shake = 0.8;
      say.big(t('big.shatter'), t('big.shatterSub'));
      for (let i = 0; i < 50; i++) {
        const [vx, vy, vz] = [around(12), lookBetween(0, 14), lookBetween(-12, 4)];
        c.fx.spark(m.x + around(2), lookBetween(1, 5), m.z - 2, vx, vy, vz, { w: 0.09 });
      }
      for (let i = 0; i < 9; i++) {
        const [vx, vy, vz] = [around(9), lookBetween(4, 11), lookBetween(-9, 6)];
        const x = m.x - s * 2 + around(2) * co;
        c.fx.chunk(x, m.y + lookBetween(1, 4.5), m.z - co * 2, lookBetween(0.5, 1), vx, vy, vz);
      }
    },
    charge(d, c) {
      const m = c.g.mech;
      c.sound.breach(d.k);
      c.feel.rush = 1;
      c.feel.kick = 1.6;
      c.fx.shake = 0.6 + d.k * 0.5;
      c.fx.ring(m.x, m.z, 1.2);
      c.fx.light(m.x, 4, m.z, 4, 0.4, 0xffc080);
      if (d.crit) say.big(t('big.crit'));
    },
    chargeTick(d, c) {
      const m = c.g.mech;
      for (let i = 0; i < 2; i++) {
        const look = { l: 0.24, c: [3.2, 1.3, 0.4] as [number, number, number], a: 0.5 };
        c.fx.fire(m.x + around(2), m.y + lookBetween(0.5, 4), m.z + lookBetween(-1, 2), 0.8 + d.k * 0.6, look);
        c.fx.dust(m.x + around(2), m.z + 2, 1.5);
      }
      c.feel.rush = Math.max(c.feel.rush, 0.8);
      atLeast(c, 0.4);
    },
    chargeEnd(d, c) {
      const size = 1.5 + d.k * 1.7;
      c.fx.boom(d.x, groundY(d.x, d.z), d.z, size, { shake: 0.8 + d.k * 0.5, chunks: 14, dust: true });
      c.fx.ring(d.x, d.z, 1.2 + d.k * 1.3);
      c.sound.boom(1.4 + d.k, 1);
    },
    bounce(_d, c) {
      c.sound.deny();
      c.fx.shake = 0.7;
      const shut = c.g.march && c.g.walls.find(w => !w.gap);
      const why =
        shut?.opens === 'shell' || c.g.zone === 3
          ? t('big.bounceGate')
          : shut?.opens === 'sappers' || (c.g.zone > 0 && c.g.zone < 3)
            ? t('big.bounceWall')
            : c.g.march && !shut
              ? t('big.bounceSide')
              : t('big.bounceWire');
      say.big(t('big.bounce'), why);
    },
    pierced(_e, c) {
      say.big(t('big.pierced'));
      c.fx.shake = 1;
      c.sound.bigClang();
    },
    dash(_d, c) {
      c.sound.dash();
      c.feel.rush = Math.max(c.feel.rush, 0.35);
      c.fx.dust(c.g.mech.x, c.g.mech.z, 1.4);
    },
    hurt(d, c) {
      c.feel.hurt = Math.min(1, c.feel.hurt + 0.12 + d.damage / 40);
      atLeast(c, 0.12 + d.damage / 40);
      hud.hurtFrom(d.yaw, c.yaw);
      if (d.damage > 8) c.sound.boom(0.7, 0.6);
    },
    mechHit(b, c) {
      for (let i = 0; i < 6; i++)
        c.fx.spark(b.x, b.y, b.z, around(7), lookBetween(1, 9), lookBetween(-2, 9), { w: 0.05 });
      c.sound.clang(0.05);
    },
  };

  const men: Handlers = {
    radio: d => say.radio(d),
    manHit: (b, c) => c.fx.dust(b.x, b.z, 0.35),
    manDown(m, c) {
      say.pop(t('pop.manDown', { name: t(`name.${m.name}`) }), 'bad');
      c.sound.man();
      scenery.mourn(m);
    },
    reinforce: d => later(1400, () => say.pop(t('pop.reinforce', { n: d.n }), 'good')),
    fetch(_d, c) {
      c.sound.shout();
      const n = c.g.wounded.filter(w => w.outside && !w.dead).length;
      say.big(t('big.outside', { n }), t('big.outsideSub'));
    },
    fetchGo: (_d, c) => c.sound.shout(),
    hook: (_w, c) => c.sound.tick(),
    home(w, c) {
      say.pop(t('pop.home', { name: t(`name.${w.name}`) }), 'good');
      c.sound.good();
    },
  };

  const beach: Handlers = {
    wall({ wall, part }, c) {
      for (let k = 0; k < 4; k++) {
        const at: [number, number, number] = [
          part.cx + (k - 1.5) * 2.8,
          lookBetween(0, wall.height * 0.6),
          wall.z - lookBetween(0, 2),
        ];
        const look = { chunks: wall.id ? 20 : 8, dust: true, shake: 1.1, dim: 0.3 };
        c.fx.boom(...at, lookBetween(1.1, 1.8), look);
      }
      for (let i = 0; i < 46; i++) {
        const [vx, vy, vz] = [around(7), lookBetween(2, 12), lookBetween(-26, -6)];
        const y = lookBetween(0.5, wall.height);
        c.fx.chunk(part.cx + around(4.5), y, wall.z, lookBetween(0.3, wall.id ? 1.25 : 0.4), vx, vy, vz);
      }
      c.sound.boom(2.6, 1);
      c.feel.flash = 0.2;
      const mesh = modelOf(c.world.walls, wall, part)?.mesh;
      if (mesh) mesh.visible = false;
    },
    secure({ wall }, c) {
      const onMarch = wall.opens === 'charge' ? t('big.fence') : t('big.opened');
      const words = c.g.march ? onMarch : [t('big.wire'), t('big.seaWall'), t('big.innerWall')][wall.id];
      c.sound.good();
      c.sound.shout();
      if (wall.id) camera.widen(2.4);
      if (words) later(wall.id ? 650 : 0, () => say.big(words));
      scenery.signal(wall.z);
    },
    sapStart(_d, c) {
      say.big(t('big.sapStart'), t('big.sapStartSub'));
      c.sound.shout();
    },
    sapDone(_d, c) {
      c.sound.good();
      say.big(t('big.fuse'));
    },
    siege(d, c) {
      marks.warnSide(d);
      c.sound.whistle(0.5, d.side * 0.7);
    },
    blastTaken(d, c) {
      c.feel.block = 1;
      c.feel.kick = 2;
      c.fx.shake = 1.2;
      c.sound.bigClang();
      say.pop(t('pop.blast', { n: d.n }), 'press');
      c.fx.ring(c.g.mech.x, c.g.mech.z, 1.8);
    },
    cut: () => scenery.sinkShip(),
    gunAim(_d, c) {
      c.sound.charge(5.4);
      if (c.g.mission === 'beach') say.big(t('big.gunAim'));
    },
    gunFire(d, c) {
      guns.shootGate(c, d.x, d.z);
      c.sound.boom(3, 1);
    },
    caught(_d, c) {
      c.sound.bigClang();
      later(130, () => c.sound.bigClang());
      c.sound.boom(3, 1);
      c.fx.shake = 1.6;
      c.feel.kick = 3;
      c.feel.flash = 0.9;
      c.fx.ring(c.g.mech.x, c.g.mech.z, 2.4);
    },
    holdReady: (_d, c) => c.sound.crit(),
    finalCharge(_d, c) {
      c.sound.breach(1);
      c.sound.shout();
      c.feel.rush = 1.4;
      c.fx.shake = 1.4;
      say.radio({ ...line('sergeant', 'gateOpen', 3), now: true });
      c.fx.ring(c.g.mech.x, c.g.mech.z, 2.4);
    },
    gate(_d, c) {
      say.big(t('big.gateDown'));
      guns.openGate(c);
      for (let k = 0; k < 9; k++) {
        const at: [number, number, number] = [around(8), lookBetween(0, 11), GATE_Z + around(2)];
        c.fx.boom(...at, lookBetween(2, 3.6), { chunks: 20, shake: 1.8 });
      }
      for (let i = 0; i < 80; i++) {
        const [vx, vy, vz] = [around(9), lookBetween(2, 14), lookBetween(-32, -8)];
        c.fx.chunk(around(8), lookBetween(1, 13), GATE_Z, lookBetween(0.4, 1.5), vx, vy, vz);
      }
      c.sound.boom(3.4, 1);
      c.sound.boom(1, 1);
      c.feel.flash = 1;
    },
    wonStop(_d, c) {
      c.sound.good();
      c.sound.shout();
      c.fx.boom(c.g.mech.x, 0, c.g.mech.z, 2.4, { shake: 0.9, dust: true });
      later(4600, () => say.radio(line('hq', 'morning', 4)));
      later(9000, () => say.radio(line('sergeant', c.g.lostMen ? 'beachNotebook' : 'beachNobody', 4)));
    },
  };

  const church: Handlers = {
    ram: (_d, c) => c.sound.thunder(0.5),
    ramSpat(e, c) {
      if (lookRoll() < 0.5) c.sound.clang(0.35 * volumeAt(c, e.x, e.z));
    },
    ramOver(e, c) {
      c.fx.dust(e.x, e.z, 2.4);
      c.sound.boom(1.2, 0.6);
    },
    ramBlow(d, c) {
      c.fx.boom(d.x, 1.5, d.z, 3.6, { chunks: 24, shake: 1.2, metal: true });
      c.sound.boom(3, 1);
      c.feel.flash = 0.4;
      say.big(c.g.march ? t('big.ramBlowRoad') : t('big.ramBlow'), t('big.ramBlowSub'));
    },
    dark(_d, c) {
      c.sound.shatter();
      c.sound.boom(2, 0.8);
      for (const x of [-6, 6]) c.fx.boom(x, 2, CHURCH_Z + 7, 1.6, { air: true, shake: 0.5 });
      say.big(t('big.dark'), t('big.darkSub'));
    },
    walker(_d, c) {
      say.big(t('big.walker'), t('big.walkerSub'));
      c.sound.thunder(1);
      c.fx.shake = 0.5;
    },
    walkAim: (_d, c) => c.sound.charge(3.4),
    walkFire(d, c) {
      guns.shootWalker(c, d.x, d.z);
      c.sound.boom(2.6, 1);
    },
    walkCaught(_d, c) {
      c.sound.bigClang();
      c.sound.boom(2, 0.8);
      c.fx.shake = 1.2;
      c.feel.kick = 2.4;
      c.feel.flash = 0.5;
      c.fx.ring(c.g.mech.x, c.g.mech.z, 2);
    },
    walkHit(d, c) {
      guns.burstWalker(c);
      c.sound.boom(3, 1);
      c.sound.bigClang();
      c.feel.flash = 0.7;
      say.big(d.n < 3 ? t('big.hit') : t('big.walkerDown'));
      if (d.n < 3) later(500, () => say.radio(line('sergeant', d.n === 1 ? 'walkerHit1' : 'walkerHit2', 2.6)));
    },
    walkFall: (_d, c) => c.sound.boom(3.4, 1),
    dawn(_d, c) {
      c.sound.good();
      c.sound.shout();
      later(1200, () => say.radio(line('hq', 'relief', 4)));
      later(6000, () => say.radio(line('sergeant', 'rollCall', 4)));
    },
  };

  const drill: Handlers = {
    lesson({ n }, c) {
      if (n > 1) c.sound.good();
      const words = ['', t('big.lesson1'), t('big.lesson2'), t('big.lesson3'), t('big.lesson4')][n];
      if (words) later(n > 1 ? 500 : 0, () => say.big(words));
    },
    drillHit(_d, c) {
      for (let i = 0; i < 4; i++)
        c.fx.boom(around(2), lookBetween(0.5, 3), DRILL.cannonZ + around(2), lookBetween(1.4, 2.4), {
          metal: true,
          chunks: 14,
          shake: 0.7,
        });
      c.sound.boom(2.6, 1);
      c.feel.flash = 0.4;
    },
  };

  const march: Handlers = {
    part: (_d, c) => c.sound.good(),
    truckHit(d, c) {
      c.fx.spark(d.x, d.y, d.z, around(4), lookBetween(1, 5), around(4), { w: 0.04, l: 0.25 });
      if (lookRoll() < 0.3) c.sound.clang(0.05);
    },
    truckLost(d, c) {
      c.fx.boom(d.x, d.y + 1, d.z, 3, { chunks: 24, shake: 1, metal: true });
      c.sound.boom(2.6, 1);
      foes.wrecks.push({ x: d.x, y: d.y, z: d.z, t: 0 });
      say.pop(t('pop.truckLost'), 'bad');
    },
    sniperAim: (e, c) => c.sound.whistle(0.9, panAt(c, e.x)),
    snipe(e, c) {
      c.fx.fire(e.x, e.y + e.lift + 1.4, e.z, 0.7, { l: 0.08, sp: 0, vy: 0 });
      c.sound.boom(0.5, 0.7 * volumeAt(c, e.x, e.z), panAt(c, e.x));
    },
    bargeGun(e, c) {
      const flash = { l: 0.06, sp: 0, vy: 0, c: [9, 4, 1.4] as [number, number, number] };
      c.fx.fire(e.x - Math.sin(e.yaw) * 1.6, e.y + e.lift + 2.3, e.z - Math.cos(e.yaw) * 1.6, 0.8, flash);
      c.sound.enemyGun(volumeAt(c, e.x, e.z), panAt(c, e.x));
    },
    cannonAim: (_d, c) => c.sound.charge(3.4),
    cannonFire(d, c) {
      guns.shootCannon(c, d.c, d.x, d.z);
      c.sound.boom(2.4, 1);
    },
    cannonCaught(_d, c) {
      c.sound.bigClang();
      c.sound.boom(2, 0.8);
      c.fx.shake = 1.1;
      c.feel.kick = 2.4;
      c.feel.flash = 0.45;
      c.fx.ring(c.g.mech.x, c.g.mech.z, 2);
    },
    cannonHit(d, c) {
      guns.burstCannon(c, d, 3);
      c.sound.boom(2.6, 1);
      c.sound.bigClang();
      say.big(t('big.hit'));
    },
    cannonDead(d, c) {
      guns.burstCannon(c, d, 7);
      c.sound.boom(3.2, 1);
      c.feel.flash = 0.6;
      say.big({ boat: t('big.boatDown'), car: t('big.carDown'), palace: t('big.palaceDown') }[d.kind]);
    },
    arrived(_d, c) {
      const key = c.g.mission;
      c.sound.good();
      c.sound.shout();
      later(700, () => say.radio(line('sergeant', `${key}Won`, 4.5)));
      later(5400, () => say.radio(line('hq', `${key}Next`, 5)));
    },
  };

  const common: Handlers = {
    shellBack(d, c) {
      c.sound.breach(1);
      c.fx.shake = 1;
      c.feel.rush = 0.8;
      guns.sendBack(c, d);
      c.fx.ring(c.g.mech.x, c.g.mech.z, 2.2);
      if (!d.ok) say.big(t('big.missed'), t('big.missedSub'));
    },
    retry: (_d, c) => standWalls(c.world.walls, c.g.walls),
    lost(_d, c) {
      c.sound.boom(3, 1);
      c.fx.boom(c.g.mech.x, 1, c.g.mech.z, 3, { shake: 1.2, metal: true, chunks: 26 });
    },
  };
  const handlers: Handlers = { ...shots, ...shield, ...men, ...beach, ...church, ...drill, ...march, ...common };
  return {
    handle<K extends keyof GameEvents>(type: K, data: GameEvents[K], c: Ctx): void {
      handlers[type]?.(data, c);
    },
    newSortie(): void {
      sortie++;
      foes.wrecks.length = 0;
    },
  };
}
