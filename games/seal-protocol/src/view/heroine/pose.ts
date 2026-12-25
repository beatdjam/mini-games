// What she does, from the state of the player: the back, the head, the rifle and both hands. `legs.ts` carries her,
// `springs.ts` lets the loose things trail. Everything is worked out in the figure's own space (rig.ts).
import * as THREE from 'three';
import type { Doing, Player } from '../../logic/types.ts';
import type { AmmoId } from '../../data/ids.ts';
import type { Clips } from './clips.ts';
import { bendTwoBones, clamp, ease, limbTurn, mix, plateau, smooth, turnOf, wrapAngle, type P3 } from './maths.ts';
import {
  ARM_REST,
  FINGERS,
  FOREARM,
  HAIR_AT,
  HAIR_JOINTS,
  HAIR_STEP,
  LOCK_AT,
  LOCK_STEP,
  SIDES,
  SIGN,
  SKIRT_COLUMNS,
  SKIRT_LEVELS,
  UPPER_ARM,
  columnAngle,
  type Joint,
  type Rig,
  type Side,
} from './rig.ts';
import { FALL_DRIFT, Lower } from './legs.ts';
import { BOLT_AT, FORE_AT, GRIP_AT, MAG_AT, SHIDE_AT, SIGHT_Y } from './rifle.ts';
import { Carry, Chain, Skirt } from './springs.ts';

type Curls = readonly [number, number, number, number]; // index, middle, the others, thumb; 0 straight .. 1 a fist
const FIST: Curls = [0.95, 1, 1, 0.8];
const FLAT: Curls = [0.06, 0.06, 0.08, 0.15];
const SWORD: Curls = [0.03, 0.03, 1.1, 1.1]; // two fingers straight: the sign that commands
const HOLD: Curls = [0.62, 0.68, 0.72, 0.45];

interface Hand {
  p: THREE.Vector3; // the wrist
  q: THREE.Quaternion;
  curls: [number, number, number, number];
}
const newHand = (): Hand => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), curls: [0, 0, 0, 0] });

type Act = Exclude<Doing, 'none'> | 'sprint' | 'bell' | 'dead';
const ACT_RATE: Record<Act, number> = {
  reload: 13,
  heal: 9,
  use: 7,
  chant: 9,
  stagger: 20,
  sprint: 8,
  bell: 17,
  dead: 7,
};
const PALM_AT = 0.062; // m from the wrist to the middle of the palm
const PALM_OFF = 0.02; // and in front of it
const EYE_Y = 1.495; // where the sights are when she aims: the head comes down to the stock
const NECK_Y = 1.365; // the height everything of the arms is measured from
const LAMP_AT: P3 = [0.09, 1.305, -0.175]; // the small lamp on her strap
const BELL_HIP: P3 = [-0.185, 0.93, -0.055];
const BELL_RING = 1.05; // s she shakes it
const CHARM_UP = 1.5; // s into the chant: the paper is up
const FALL_TIME = 2; // s
const BACK_Z = 0.186; // the hair lies on the carrier

const UP = new THREE.Vector3(0, 1, 0);
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const pole = new THREE.Vector3();
const upper = new THREE.Vector3();
const lower = new THREE.Vector3();
const drape = new THREE.Vector3();
const q = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const arc = new THREE.Quaternion();
const free = newHand();
const set = (v: THREE.Vector3, p: P3) => v.set(p[0], p[1], p[2]);

const bone = (j: Joint): THREE.Bone => j.bone;
// puts a joint where its parent carries it, both unturned in the rest pose
function hang(parent: Joint, child: Joint): void {
  child.bone.position
    .copy(child.restP)
    .sub(parent.restP)
    .applyQuaternion(parent.bone.quaternion)
    .add(parent.bone.position);
}
// a place on the body, given in the rest pose
function onBody(parent: Joint, p: P3, out: THREE.Vector3): THREE.Vector3 {
  return set(out, p).sub(parent.restP).applyQuaternion(parent.bone.quaternion).add(parent.bone.position);
}

// what the material shows
export interface Shown {
  ammo: AmmoId;
  blink: boolean;
  charm: number;
}

export class Body {
  readonly shown: Shown = { ammo: 'ball', blink: false, charm: 0 };
  readonly lower: Lower;
  private readonly w: Record<Act | 'aim' | 'raised', number> = {
    reload: 0,
    heal: 0,
    use: 0,
    chant: 0,
    stagger: 0,
    sprint: 0,
    bell: 0,
    dead: 0,
    aim: 0,
    raised: 0,
  };
  // how far into the last of each she was, so it can fade from there
  private readonly at: Record<Exclude<Doing, 'none'>, { t: number; of: number }> = {
    reload: { t: 0, of: 1.9 },
    heal: { t: 0, of: 2.5 },
    use: { t: 0, of: 1 },
    chant: { t: 0, of: 12 },
    stagger: { t: 0, of: 0.6 },
  };
  private readonly carry = new Carry();
  private readonly skirt = new Skirt();
  private readonly hair = new Chain(HAIR_JOINTS, HAIR_STEP, { stiff: k => 9 - k * 1.3, drag: 0.95, weight: 1 });
  private readonly locks = SIDES.map(() => new Chain(3, LOCK_STEP, { stiff: k => 16 - k * 3.5, drag: 3, weight: 0.8 }));
  private readonly wings = SIDES.map(() => new Chain(1, 0.1, { stiff: () => 24, drag: 5, weight: 0.05 }));
  private readonly tails = SIDES.map(() => new Chain(1, 0.2, { stiff: () => 5, drag: 2.5, weight: 0.8 }));
  private readonly cuffs = SIDES.map(() => new Chain(1, 0.17, { stiff: () => 9, drag: 3.5, weight: 0.8 }));
  private readonly slip = new Chain(1, 0.08, { stiff: () => 6, drag: 2.5, weight: 0.9 });
  private readonly hands: [Hand, Hand] = [newHand(), newHand()];
  private readonly gunP = new THREE.Vector3();
  private readonly gunQ = new THREE.Quaternion();
  private readonly look = new THREE.Quaternion(); // where she looks, up and down
  private readonly neckAt = new THREE.Vector3();
  private t = 0;
  private yaw = 0;
  private turnRate = 0;
  private crouch = 0;
  private pitch = 0;
  private kick = 0; // of the last shots, 0..1.4
  private kickSide = 0;
  private flinch = 0;
  private shotAgo = 9;
  private hurt = 9;
  private blinkIn = 2;
  private fallT = 0;
  private fallYaw = 0;

  constructor(
    private readonly rig: Rig,
    private readonly clips: Clips,
    private readonly torch: THREE.Object3D,
  ) {
    this.lower = new Lower(rig, clips);
  }

  shot(): void {
    this.kick = Math.min(1.4, this.kick + 0.75);
    this.kickSide = Math.sin(this.t * 91) * 0.5;
    this.shotAgo = 0;
  }

  // puts every joint where this moment has it
  move(p: Player, dt: number): void {
    this.settle(p, dt);
    const { w, lower: low } = this;
    const use = w.use * smooth(0, 0.3, this.at.use.t);
    const lean = 0.03 + 0.05 * w.aim + 0.16 * w.use + 0.06 * w.chant * (1 - w.chant);
    const cy = Math.cos(p.yaw);
    const sy = Math.sin(p.yaw);
    const ahead = -(p.vx * sy + p.vz * cy);
    const right = p.vx * cy - p.vz * sy;
    const speed = p.hp > 0 ? Math.hypot(p.vx, p.vz) : 0;
    const gait = { speed, way: Math.atan2(-right, ahead), crouch: this.crouch };
    const down = 0.24 * use * (1 - this.crouch * 0.8) + 0.05 * w.stagger;
    low.move(gait, this.carry, -this.carry.turned, down, lean, dt);
    this.spine(use);
    if (w.dead > 0.001) this.fall(dt);
    else this.fallT = 0;
    this.rifle();
    this.reach();
    for (const side of SIDES) this.arm(side, dt);
    this.things(p, dt);
    this.loose(dt);
  }

  private settle(p: Player, dt: number): void {
    const { w, at } = this;
    this.t += dt;
    this.carry.set(p.x, p.y, p.z, p.yaw);
    if (dt > 0) {
      const rate = this.carry.jumped ? 0 : wrapAngle(p.yaw - this.yaw) / dt;
      this.turnRate += (clamp(rate, -6, 6) - this.turnRate) * ease(10, dt);
    }
    this.yaw = p.yaw;
    const dead = p.hp <= 0;
    const goal = (act: Act, on: boolean) => (w[act] += ((on ? 1 : 0) - w[act]) * ease(ACT_RATE[act], dt));
    for (const act of ['reload', 'heal', 'use', 'chant', 'stagger'] as const) {
      const on = !dead && p.doing === act;
      if (on) {
        at[act].t = p.doT;
        at[act].of = Math.max(0.1, p.doFor);
      }
      goal(act, on);
      if (w[act] < 0.001) w[act] = 0;
    }
    const speed = Math.hypot(p.vx, p.vz);
    goal('sprint', !dead && p.sprinting && speed > 2.6 && p.doing === 'none');
    goal('bell', !dead && p.bellT < BELL_RING);
    goal('dead', dead);
    w.aim += (p.aim * (p.doing === 'none' ? 1 : 0) - w.aim) * ease(22, dt);
    this.shotAgo += dt;
    w.raised += ((this.shotAgo < 0.7 ? 1 : 0) - w.raised) * ease(this.shotAgo < 0.7 ? 30 : 5, dt);
    this.crouch += (p.crouch - this.crouch) * ease(14, dt);
    this.pitch += (clamp(p.pitch, -1.2, 1.2) - this.pitch) * ease(40, dt);
    turnOf(this.pitch, 0, 0, this.look);
    this.kick *= Math.exp(-15 * dt);
    if (p.hurtT < this.hurt) this.flinch = 1;
    this.hurt = p.hurtT;
    this.flinch *= Math.exp(-7 * dt);
    this.blinkIn -= dt;
    if (this.blinkIn < -0.12) this.blinkIn = 2.2 + ((this.t * 7.13) % 1) * 3.2;
    this.shown.blink = this.blinkIn < 0 || w.dead > 0.6 || this.flinch > 0.45;
  }

  private spine(use: number): void {
    const { rig, w, lower: low } = this;
    const { hips, spine, waist, chest, neck, head } = rig;
    const breath = Math.sin(this.t * 1.7) * 0.008 + Math.sin(this.t * 0.61) * 0.004;
    const { walk, run } = low;
    const step = Math.sin(low.phase * Math.PI * 2);
    const armed = 1 - Math.max(w.chant, w.heal * 0.7, w.bell * 0.5);
    const staggerT = clamp(this.at.stagger.t / this.at.stagger.of);
    const reel = w.stagger * (1 - smooth(0.35, 1, staggerT));
    const lean =
      0.05 +
      0.1 * w.aim +
      0.13 * walk +
      0.13 * run +
      0.2 * this.crouch * (1 - low.kneel * 0.6) +
      0.42 * use +
      0.1 * w.heal -
      0.42 * reel -
      0.13 * this.flinch -
      0.05 * this.kick +
      breath;
    // the rifle's shoulder is held back; on the run the shoulders go against the hips
    const chestYaw =
      mix(-0.1, -0.4, armed) * (1 - 0.6 * w.sprint) +
      step * mix(0.03, 0.13, run) * walk +
      0.3 * use -
      0.3 * w.chant * smooth(CHARM_UP - 0.5, CHARM_UP, this.at.chant.t) * -1 +
      0.35 * reel;
    const roll = clamp(this.turnRate * 0.018 * (0.4 + walk), -0.1, 0.1) + 0.14 * reel - 0.03 * w.aim;
    hips.bone.position.copy(low.hips);
    hips.bone.quaternion.copy(low.hipTurn);
    turnOf(this.pitch * 0.42 - lean, chestYaw, roll, chest.bone.quaternion);
    spine.bone.quaternion.copy(hips.bone.quaternion).slerp(chest.bone.quaternion, 0.3);
    waist.bone.quaternion.copy(hips.bone.quaternion).slerp(chest.bone.quaternion, 0.68);
    const bow = 0.12 * w.reload + 0.3 * w.heal + 0.34 * use + 0.25 * this.flinch - 0.3 * reel;
    const nod = 0.11 * w.aim + bow;
    turnOf(this.pitch * 0.8 - nod - 0.02, -0.04 * w.aim + 0.2 * use, -0.15 * w.aim + 0.03, head.bone.quaternion);
    neck.bone.quaternion.copy(chest.bone.quaternion).slerp(head.bone.quaternion, 0.5);
    this.stack();
  }
  private stack(): void {
    const { hips, spine, waist, chest, neck, head } = this.rig;
    hang(hips, spine);
    hang(spine, waist);
    hang(waist, chest);
    hang(chest, neck);
    hang(neck, head);
    onBody(chest, [0, NECK_Y, 0.012], this.neckAt);
  }

  // she sinks down the way the rigged human falls
  private fall(dt: number): void {
    const { rig, clips, w } = this;
    if (this.fallT === 0) this.fallYaw = this.lower.hipYaw * 0.4;
    this.fallT += dt;
    const phase = clamp(this.fallT / FALL_TIME);
    const t = w.dead;
    const turn = turnOf(0, this.fallYaw, 0, q2);
    const { hips, spine, waist, chest, neck, head } = rig;
    clips.fall.point('Hips', phase, a);
    a.x *= FALL_DRIFT;
    a.z *= FALL_DRIFT;
    a.applyQuaternion(turn);
    a.y = Math.max(a.y + hips.restP.y, 0.17);
    hips.bone.position.lerp(a, t);
    hips.bone.quaternion.slerp(clips.fall.turn('Hips', phase, q).premultiply(turn), t);
    chest.bone.quaternion.slerp(clips.fall.turn('Spine2', phase, q).premultiply(turn), t);
    head.bone.quaternion.slerp(clips.fall.turn('Head', phase, q).premultiply(turn), t);
    spine.bone.quaternion.copy(hips.bone.quaternion).slerp(chest.bone.quaternion, 0.3);
    waist.bone.quaternion.copy(hips.bone.quaternion).slerp(chest.bone.quaternion, 0.68);
    neck.bone.quaternion.copy(chest.bone.quaternion).slerp(head.bone.quaternion, 0.5);
    this.lower.hips.copy(hips.bone.position);
    this.lower.hipTurn.copy(hips.bone.quaternion);
    this.lower.fall(phase, t, this.fallYaw);
    this.stack();
  }

  // blends the rifle towards a hold: a place from the neck, and its turn (up, left, over)
  private hold(t: number, at: P3, up: number, left: number, over: number, looks: number): void {
    if (t <= 0.001) return;
    turnOf(this.pitch * looks, 0, 0, q);
    set(a, at).applyQuaternion(q).add(this.neckAt);
    q.multiply(turnOf(up, left, over, q2));
    this.gunP.lerp(a, t);
    this.gunQ.slerp(q, t);
  }

  private rifle(): void {
    const { w, gunP, gunQ, neckAt, rig, lower: low } = this;
    const step = Math.sin(low.phase * Math.PI * 2);
    const bob = Math.sin(low.phase * Math.PI * 4) * 0.006 * low.walk;
    const sway = Math.sin(this.t * 1.7) * 0.002;
    gunP.set(0, 0, 0);
    gunQ.identity();
    this.hold(1, [0.118 + step * 0.006 * low.walk, -0.125 + bob + sway, -0.225], 0, 0, -0.06, 1);
    this.hold(w.raised * (1 - w.aim), [0.1, -0.055, -0.235], 0, 0, -0.03, 1);
    // the sights come to the eye, wherever the back has gone
    set(a, [0.052, EYE_Y - SIGHT_Y, -0.262]);
    a.y -= 0.93 - low.hips.y + 0.02;
    a.y -= neckAt.y;
    a.x -= neckAt.x * 0.5;
    this.hold(w.aim, [a.x, a.y + 0.012 * this.pitch, a.z], 0, 0, -0.02, 1);
    const jog = step * 0.09 * low.run;
    this.hold(w.sprint, [0.055 + step * 0.025, -0.2 + bob * 2, -0.235], -0.62 + jog, 0.95 + jog, 0.35, 0.2);

    const r = clamp(this.at.reload.t / this.at.reload.of);
    const jolt = plateau(0.6, 0.64, 0.64, 0.74, r) + 0.6 * plateau(0.8, 0.83, 0.83, 0.9, r);
    this.hold(
      w.reload * plateau(0, 0.13, 0.86, 1, r),
      [0.085, -0.115 + jolt * 0.018, -0.2],
      0.36 + jolt * 0.06,
      0.22,
      -0.42 + 0.75 * plateau(0.66, 0.74, 0.86, 0.94, r),
      0.6,
    );
    this.hold(w.heal, [0.15, -0.36, -0.2], -1.12, 0.45, 0.2, 0);
    this.hold(w.use, [0.16, -0.2, -0.13], -0.42, 0.22, -0.2, 0.3);
    const reel = w.stagger * (1 - smooth(0.4, 1, clamp(this.at.stagger.t / this.at.stagger.of)));
    this.hold(reel, [0.17, -0.09, -0.2], 0.5, -0.5, -0.5, 0.3);

    // recoil: back into the shoulder and a little up
    const kick = this.kick * mix(1, 0.75, w.aim);
    a.set(this.kickSide * 0.002, 0.003, 0.02)
      .multiplyScalar(kick)
      .applyQuaternion(gunQ);
    gunP.add(a);
    gunQ.multiply(turnOf(0.022 * kick, this.kickSide * 0.008 * kick, 0, q));

    // to her back, around the right side
    const slung = this.slung();
    if (slung > 0.001) {
      const { chest } = rig;
      onBody(chest, [0.045, 1.215, 0.245], a);
      onBody(chest, [0.46, 1.2, 0.02], b);
      const s = slung;
      gunP
        .multiplyScalar((1 - s) * (1 - s))
        .addScaledVector(b, 2 * s * (1 - s))
        .addScaledVector(a, s * s);
      // butt over the right shoulder, muzzle to the left hip, lying on its side
      a.set(0.5, 0.86, 0.02).normalize();
      b.set(0, 0, 1);
      q.setFromRotationMatrix(MATRIX.makeBasis(c.copy(b).negate(), b.crossVectors(a, c), a));
      gunQ.slerp(q.premultiply(chest.bone.quaternion), smooth(0.1, 0.95, s));
    }
    if (w.dead > 0.001) {
      // it slips from her hands and lies beside her
      const t = smooth(0, 0.55, this.fallT);
      a.set(0.62, 0.03, -0.12);
      gunP.lerp(a, t);
      gunP.y = Math.max(0.03, gunP.y);
      gunQ.slerp(turnOf(0, 0.7, 1.52, q), t);
    }
    const { gun } = rig;
    gun.bone.position.copy(gunP);
    gun.bone.quaternion.copy(gunQ);
    this.lamp();
  }
  private slung(): number {
    return this.w.chant > 0 ? smooth(0, 1, this.w.chant * smooth(0.02, 0.42, this.at.chant.t)) : 0;
  }

  // The lamp shows what she looks at, however the rifle is held; with the rifle on her back the one on her strap does.
  private lamp(): void {
    const { torch, gunP, gunQ, w } = this;
    set(torch.position, TORCH);
    const slung = this.slung();
    if (slung > 0) {
      onBody(this.rig.chest, LAMP_AT, a).sub(gunP).applyQuaternion(q.copy(gunQ).invert());
      torch.position.lerp(a, slung > 0.3 ? 1 : 0);
    }
    torch.quaternion.copy(q.copy(gunQ).invert()).multiply(this.look);
    if (w.dead > 0) torch.quaternion.slerp(q.identity(), w.dead);
  }

  // a hand given by where its palm is, the way its fingers point and the way the palm looks
  private palm(
    out: Hand,
    side: Side,
    at: THREE.Vector3,
    dir: P3,
    face: P3,
    curls: Curls,
    turn?: THREE.Quaternion,
  ): void {
    const s = SIGN[side];
    set(upper, dir);
    set(lower, face);
    if (turn) {
      upper.applyQuaternion(turn);
      lower.applyQuaternion(turn);
    }
    upper.normalize();
    // the joint's x looks away from the palm on her right hand, and with it on her left
    lower.addScaledVector(upper, -lower.dot(upper)).normalize().multiplyScalar(-s);
    c.crossVectors(lower, b.copy(upper).negate());
    limbTurn(upper, c, out.q);
    out.p
      .set(-s * PALM_OFF, -PALM_AT, 0)
      .applyQuaternion(out.q)
      .negate()
      .add(at);
    for (let k = 0; k < 4; k++) out.curls[k] = curls[k];
  }
  // the same from the neck, blended into what the hand does
  private give(side: Side, t: number, at: P3, dir: P3, face: P3, curls: Curls): void {
    if (t <= 0.001) return;
    set(a, at).add(this.neckAt);
    this.palm(free, side, a, dir, face, curls);
    this.take(side, t);
  }
  private take(side: Side, t: number): void {
    const hand = this.hands[side];
    hand.p.lerp(free.p, t);
    hand.q.slerp(free.q, t);
    for (let k = 0; k < 4; k++) hand.curls[k] = mix(hand.curls[k], free.curls[k], t);
  }
  private onGun(p: P3, out: THREE.Vector3): THREE.Vector3 {
    return set(out, p).applyQuaternion(this.gunQ).add(this.gunP);
  }

  private reach(): void {
    const { w, hands, gunQ } = this;
    const slung = this.slung();
    const trigger = this.shotAgo < 0.12 ? 0.85 : 0.5;
    this.palm(
      hands[1],
      1,
      this.onGun([GRIP_AT[0] + 0.006, GRIP_AT[1], GRIP_AT[2]], a),
      [-0.1, -0.36, -0.93],
      [-1, 0, 0.05],
      [trigger, 1, 1, 0.55],
      gunQ,
    );
    this.palm(
      hands[0],
      0,
      this.onGun([FORE_AT[0] - 0.004, FORE_AT[1] - 0.012, FORE_AT[2]], a),
      [0.5, 0.22, -0.84],
      [0.42, 0.9, 0.1],
      HOLD,
      gunQ,
    );
    this.reloading();
    this.healing();

    if (w.use > 0) {
      const t = this.at.use.t;
      const feel = Math.sin(t * 5.2);
      this.give(
        0,
        w.use,
        [-0.03 + feel * 0.035, -0.47 + Math.sin(t * 3.7) * 0.02, -0.5],
        [0.1, -0.5, -0.86],
        [0.25, -0.8, 0.5],
        [0.3 + 0.2 * feel, 0.35 - 0.15 * feel, 0.4, 0.3],
      );
    }
    if (w.stagger > 0) {
      const reel = w.stagger * (1 - smooth(0.4, 1, clamp(this.at.stagger.t / this.at.stagger.of)));
      this.give(0, reel, [-0.38, -0.02, -0.24], [-0.6, 0.35, -0.7], [0.3, -0.5, -0.8], FLAT);
    }
    if (w.bell > 0)
      this.give(0, w.bell, [-0.13, 0.03 + this.shake() * 0.02, -0.39], [0.25, 0.05, -0.96], [0.97, 0, 0.2], FIST);
    if (w.chant > 0) this.chanting(slung);
    if (w.dead > 0.001) this.limp();
  }
  private shake(): number {
    return Math.sin(this.t * 27) * w01(this.w.bell);
  }

  private reloading(): void {
    const { w, at, gunQ } = this;
    if (w.reload <= 0) return;
    const r = clamp(at.reload.t / at.reload.of);
    // to the magazine, down to the pouch on her left hip, back up, home, and the bolt
    const grab: P3 = [MAG_AT[0], MAG_AT[1] - 0.105, MAG_AT[2] - 0.005];
    const below: P3 = [-0.02, MAG_AT[1] - 0.27, MAG_AT[2] + 0.03];
    this.palm(free, 0, this.onGun(FORE_AT, a), [0.5, 0.22, -0.84], [0.42, 0.9, 0.1], HOLD, gunQ);
    const to = (t: number, p: THREE.Vector3, dir: P3, face: P3, curls: Curls, turn?: THREE.Quaternion) => {
      if (t <= 0) return;
      keep.p.copy(free.p);
      keep.q.copy(free.q);
      this.palm(free, 0, p, dir, face, curls, turn);
      free.p.lerp(keep.p, 1 - t);
      free.q.slerp(keep.q, 1 - t);
    };
    const pouch = onBody(this.rig.hips, [-0.215, 0.99, -0.1], POUCH);
    to(smooth(0, 0.13, r), this.onGun(grab, a), [0.35, 0.62, -0.7], [0.95, 0, 0.3], HOLD, gunQ);
    to(smooth(0.16, 0.25, r), this.onGun(below, a), [0.35, 0.62, -0.7], [0.95, 0, 0.3], HOLD, gunQ);
    to(smooth(0.23, 0.36, r), pouch, [0.15, -0.75, -0.4], [0.9, 0, -0.3], HOLD);
    to(smooth(0.4, 0.55, r), this.onGun(below, a), [0.35, 0.62, -0.7], [0.95, 0, 0.3], HOLD, gunQ);
    to(smooth(0.54, 0.63, r), this.onGun(grab, a), [0.35, 0.62, -0.7], [0.95, 0, 0.3], HOLD, gunQ);
    const pull = 0.05 * plateau(0.8, 0.84, 0.845, 0.87, r);
    to(
      smooth(0.68, 0.79, r),
      this.onGun([BOLT_AT[0] - 0.02, BOLT_AT[1] + 0.012, BOLT_AT[2] + 0.01 + pull], a),
      [0.75, 0.1, -0.55],
      [0.4, -0.75, 0.5],
      FIST,
      gunQ,
    );
    to(smooth(0.87, 0.99, r), this.onGun(FORE_AT, a), [0.5, 0.22, -0.84], [0.42, 0.9, 0.1], HOLD, gunQ);
    this.take(0, w.reload);
  }

  private healing(): void {
    const { w, at } = this;
    if (w.heal <= 0) return;
    const { t, of } = at.heal;
    const round = t * 7.2;
    const busy = plateau(0.12, 0.3, 0.86, 0.98, t / of);
    // her left forearm across, the right hand winding the bandage around it
    this.give(0, w.heal, [0.05, -0.205, -0.315], [0.93, 0.28, -0.22], [0.1, -0.75, 0.65], FIST);
    this.give(
      1,
      w.heal,
      [
        mix(0.13, -0.045 + 0.02 * Math.sin(t * 2.1), busy),
        -0.225 + Math.sin(round) * 0.075 * busy,
        -0.33 - Math.cos(round) * 0.075 * busy,
      ],
      [-0.75, 0.2 * Math.sin(round), -0.6],
      [-0.5, -0.6 + 0.3 * Math.cos(round), 0.6],
      HOLD,
    );
  }

  // The rifle goes to her back, the hands make three signs before her breast, then the right one raises the paper.
  private chanting(slung: number): void {
    const { w, at } = this;
    const { t } = at.chant;
    // the right hand lets go of the rifle at her side
    const letGo = w.chant * smooth(0.3, 0.5, t) * smooth(0.45, 0.8, slung);
    const both = w.chant * smooth(0.08, 0.34, t);
    const beat = (from: number) => Math.exp(-(((t - from) / 0.06) ** 2)) * 0.02;
    const push = beat(0.72) + beat(1.0) + beat(1.26);
    const y = -0.075 + push * 0.6;
    const z = -0.3 - push;
    // palm to palm
    this.give(1, letGo, [0.013, y, z], [-0.12, 0.93, -0.34], [-1, 0, 0], FLAT);
    this.give(0, both, [-0.013, y, z], [0.12, 0.93, -0.34], [1, 0, 0], FLAT);
    // two fingers of the right hand held in the left fist
    const second = smooth(0.8, 0.95, t);
    this.give(1, letGo * second, [0.01, y + 0.045, z], [-0.1, 0.97, -0.2], [-0.6, 0, 0.8], SWORD);
    this.give(0, both * second, [-0.012, y - 0.045, z - 0.005], [0.8, 0.45, -0.35], [0.3, 0.1, 0.95], FIST);
    // crossed at the wrists
    const third = smooth(1.08, 1.2, t);
    this.give(1, letGo * third, [-0.03, y + 0.05, z], [-0.45, 0.88, -0.1], [0.1, 0.1, -1], SWORD);
    this.give(0, both * third, [0.03, y + 0.045, z - 0.055], [0.45, 0.88, -0.1], [-0.1, 0.1, -1], SWORD);
    // the paper, and the sign of command before her lips
    const up = smooth(CHARM_UP - 0.18, CHARM_UP + 0.16, t);
    const breath = Math.sin(t * 2.1);
    this.give(
      1,
      letGo * up,
      [0.1, 0.1 + breath * 0.007, -0.5],
      [-0.12, 0.8, -0.58],
      [-0.35, 0.4, -0.85],
      [0.12, 0.14, 1.05, 0.75],
    );
    this.give(0, both * up, [-0.035, 0.005 + breath * 0.005, -0.235], [0.22, 0.96, -0.12], [0.96, -0.2, 0.15], SWORD);
  }

  // the arms of the fall, loose
  private limp(): void {
    const { clips, w, hands } = this;
    const phase = clamp(this.fallT / FALL_TIME);
    for (const side of SIDES) {
      const s = SIGN[side];
      const names = side ? (['RightArm', 'RightForeArm'] as const) : (['LeftArm', 'LeftForeArm'] as const);
      // the rigged human rests with its arms stretched out to the sides
      const along = (name: (typeof names)[number], out: THREE.Vector3) =>
        out
          .set(s, 0, 0)
          .applyQuaternion(clips.fall.turn(name, phase, q))
          .applyAxisAngle(UP, this.fallYaw);
      this.shoulder(side, a);
      along(names[0], b);
      a.addScaledVector(b, UPPER_ARM);
      along(names[1], b);
      a.addScaledVector(b, FOREARM);
      a.y = Math.max(0.06, mix(a.y, 0.07, smooth(0.55, 1, phase)));
      limbTurn(b, c.set(0, 1, 0), q);
      hands[side].p.lerp(a, w.dead);
      hands[side].q.slerp(q, w.dead);
      for (let k = 0; k < 4; k++) hands[side].curls[k] = mix(hands[side].curls[k], 0.4, w.dead);
    }
  }

  private shoulder(side: Side, out: THREE.Vector3): void {
    const { chest, arms } = this.rig;
    out.copy(arms[side].upper.restP).sub(chest.restP).applyQuaternion(chest.bone.quaternion).add(chest.bone.position);
  }

  private arm(side: Side, dt: number): void {
    const { rig, w } = this;
    const arm = rig.arms[side];
    const hand = this.hands[side];
    const s = SIGN[side];
    const chestQ = rig.chest.bone.quaternion;
    this.shoulder(side, a);
    // the shoulder goes along with a far reach
    c.copy(hand.p).sub(a);
    const far = c.length() - (UPPER_ARM + FOREARM) * 0.9;
    a.addScaledVector(c.normalize(), clamp(far, 0, 0.05));
    const up = a.y;
    arm.upper.bone.position.copy(a);
    arm.cap.bone.position.copy(a);
    // clavicle
    hang(rig.chest, arm.clav);
    b.copy(arm.upper.restP).sub(arm.clav.restP).normalize().applyQuaternion(chestQ);
    c.copy(a).sub(arm.clav.bone.position).normalize();
    arm.clav.bone.quaternion.setFromUnitVectors(b, c).multiply(chestQ);
    // elbows hang down and out; they rise with a hand that is above the shoulder
    if (side) pole.set(0.62 + 0.2 * w.sprint, -1, 0.42);
    else pole.set(-0.42 - 0.45 * w.heal, -1, 0.2);
    if (w.dead > 0.5) pole.set(s, 0.35, 0.2);
    else pole.x += s * clamp((hand.p.y - up) * 1.5, 0, 0.4);
    b.copy(hand.p);
    bendTwoBones(a, b, UPPER_ARM, FOREARM, pole, upper, lower);
    limbTurn(upper, pole, arm.upper.bone.quaternion);
    limbTurn(lower, pole, arm.fore.bone.quaternion);
    arm.fore.bone.position.copy(a).addScaledVector(upper, UPPER_ARM);
    arm.hand.bone.position.copy(arm.fore.bone.position).addScaledVector(lower, FOREARM);
    arm.hand.bone.quaternion.copy(hand.q);
    // the shoulder of the sleeve swings without twisting
    b.set(s * Math.sin(ARM_REST), -Math.cos(ARM_REST), 0).applyQuaternion(chestQ);
    arm.cap.bone.quaternion.setFromUnitVectors(b, upper).multiply(chestQ).multiply(arm.cap.restQ);
    this.fingers(side, hand);

    // the hanging cloth
    const chain = this.cuffs[side];
    b.copy(arm.hand.bone.position).addScaledVector(lower, -0.05);
    chain.move(b, this.carry, dt, (_, out) => out.set(0, -1, 0));
    drape.copy(chain.way[0]).addScaledVector(pole.normalize(), 0.3);
    arm.drapeB.bone.position.copy(arm.hand.bone.position);
    this.drapeTurn(side, lower, arm.drapeB.bone.quaternion);
    arm.drapeA.bone.position.copy(arm.fore.bone.position);
    c.copy(upper).add(lower).normalize();
    drape.addScaledVector(pole, 0.25);
    this.drapeTurn(side, c, arm.drapeA.bone.quaternion);
  }
  // turns a sleeve joint along `way` with its hanging side towards `drape`
  private drapeTurn(side: Side, way: THREE.Vector3, out: THREE.Quaternion): void {
    a.copy(drape).addScaledVector(way, -drape.dot(way)).normalize().multiplyScalar(-SIGN[side]);
    b.copy(way).negate();
    limbTurn(way, a.cross(b), out);
  }

  private fingers(side: Side, hand: Hand): void {
    const arm = this.rig.arms[side];
    const s = SIGN[side];
    for (let k = 0; k < FINGERS.length; k++) {
      const [first, second] = arm.fingers[FINGERS[k]];
      const thumb = k === 3;
      const curl = hand.curls[k];
      const spread = q.copy(arm.hand.restQ).invert().multiply(first.restQ);
      a.copy(first.restP).sub(arm.hand.restP).applyQuaternion(q2.copy(arm.hand.restQ).invert());
      first.bone.position.copy(a.applyQuaternion(hand.q).add(arm.hand.bone.position));
      const bend = -s * curl * (thumb ? 0.75 : 1.45);
      first.bone.quaternion
        .copy(hand.q)
        .multiply(turnOf(0, 0, bend, arc))
        .multiply(spread);
      b.set(0, -first.restP.distanceTo(second.restP), 0).applyQuaternion(first.bone.quaternion);
      second.bone.position.copy(first.bone.position).add(b);
      second.bone.quaternion.copy(first.bone.quaternion).multiply(turnOf(0, 0, bend * (thumb ? 0.8 : 1.12), arc));
    }
  }

  // what is in her hands or hangs at her hip
  private things(p: Player, dt: number): void {
    const { rig, w, at, shown, gunP, gunQ } = this;
    const { mag, bell, charm, roll } = rig;
    const left = rig.arms[0].hand.bone;
    const right = rig.arms[1].hand.bone;
    const inHand = (side: Side, off: P3, out: THREE.Vector3) =>
      set(out, off).applyQuaternion(rig.arms[side].hand.bone.quaternion).add(rig.arms[side].hand.bone.position);

    // the magazine: in the rifle, or in the left hand
    const r = clamp(at.reload.t / at.reload.of);
    const out = w.reload > 0.05 && r > 0.15 && r < 0.625;
    shown.ammo = p.doing === 'reload' && r > 0.38 ? p.nextAmmo : p.ammo;
    mag.bone.position.copy(this.onGun(MAG_AT, a));
    mag.bone.quaternion.copy(gunQ);
    if (out) {
      // from the hand's grip on it back to its top
      this.palm(keep, 0, a.set(0, -0.105, -0.005), [0.35, 0.62, -0.7], [0.95, 0, 0.3], HOLD);
      q.copy(left.quaternion).multiply(q2.copy(keep.q).invert());
      const held = smooth(0.15, 0.17, r) * (1 - smooth(0.6, 0.625, r));
      b.copy(keep.p).negate().applyQuaternion(q).add(left.position);
      mag.bone.position.lerp(b, held);
      mag.bone.quaternion.slerp(q, held);
      // it is put away and another one taken: out of sight inside the pouch
      const hidden = plateau(0.35, 0.37, 0.39, 0.41, r);
      mag.bone.scale.setScalar(1 - hidden * 0.95);
    } else mag.bone.scale.setScalar(1);

    // the bell
    onBody(rig.hips, BELL_HIP, bell.bone.position);
    bell.bone.quaternion.copy(rig.hips.bone.quaternion).multiply(turnOf(Math.PI - 0.15, 0, 0.22, q));
    if (w.bell > 0.001) {
      const t = smooth(0.25, 0.7, w.bell);
      inHand(0, [PALM_OFF, -PALM_AT, 0], a);
      q.copy(left.quaternion).multiply(turnOf(-Math.PI / 2 + this.shake() * 0.42, 0, 0, q2));
      bell.bone.position.lerp(a, t);
      bell.bone.quaternion.slerp(q, t);
    }

    // the paper between two fingers
    const raised = w.chant * smooth(CHARM_UP - 0.22, CHARM_UP - 0.02, at.chant.t);
    charm.bone.scale.setScalar(Math.max(0.0001, smooth(0.3, 0.8, raised)));
    inHand(1, [-0.027, -0.178, -0.012], charm.bone.position);
    charm.bone.quaternion.copy(q.identity().slerp(right.quaternion, 0.06));
    charm.bone.quaternion.multiply(
      turnOf(-0.12 + Math.sin(this.t * 3.1) * 0.035, 0.1 + Math.sin(this.t * 2.3) * 0.05, -0.05, q),
    );
    shown.charm = raised * (0.75 + 0.25 * Math.sin(this.t * 4.2)) * smooth(CHARM_UP, CHARM_UP + 0.7, at.chant.t);

    // the bandage
    roll.bone.scale.setScalar(Math.max(0.0001, smooth(0.35, 0.7, w.heal * smooth(0.05, 0.14, at.heal.t / at.heal.of))));
    inHand(1, [-0.03, -0.085, 0], roll.bone.position);
    roll.bone.quaternion.copy(right.quaternion).multiply(turnOf(Math.PI / 2, 0, 0, q));

    // the folded paper on the rifle
    this.slip.move(this.onGun(SHIDE_AT, a), this.carry, dt, (_, o) => o.set(0, -1, 0));
    rig.shide.bone.position.copy(gunP).add(a.copy(this.slip.p[0]).sub(gunP));
    limbTurn(this.slip.way[0], c.set(0, 0, 1).applyQuaternion(gunQ), rig.shide.bone.quaternion);
  }

  private loose(dt: number): void {
    const { rig, carry } = this;
    const { hips, chest, head } = rig;
    const chestQ = chest.bone.quaternion;
    const headQ = head.bone.quaternion;

    // the tail springs from the tie, then hangs; it lies on her back and never goes through it
    onBody(head, HAIR_AT, a);
    const slung = this.slung();
    arc.copy(chestQ).invert();
    const push = (v: THREE.Vector3) => {
      a.copy(v).sub(chest.bone.position).applyQuaternion(arc).add(chest.restP);
      const over = smooth(1.5, 1.38, a.y);
      const wall = mix(0.1, a.y < 1.02 ? 0.235 : BACK_Z + 0.075 * slung, over);
      if (a.y > 0.8 && a.z < wall && Math.abs(a.x) < 0.2) {
        a.z = wall;
        v.copy(a.sub(chest.restP).applyQuaternion(chestQ).add(chest.bone.position));
      }
      if (v.y < 0.03) v.y = 0.03;
    };
    this.hair.move(
      a.clone(),
      carry,
      dt,
      (k, out) =>
        out
          .set(0, k === 0 ? -0.35 : -1, k === 0 ? 0.9 : 0.12)
          .normalize()
          .applyQuaternion(k < 2 ? headQ : chestQ),
      push,
    );
    this.hang(rig.hair, this.hair, headQ);

    for (const side of SIDES) {
      const s = SIGN[side];
      const chain = this.locks[side];
      onBody(head, [s * LOCK_AT[0], LOCK_AT[1], LOCK_AT[2]], a);
      const shoulders = (v: THREE.Vector3) => {
        b.copy(v).sub(chest.bone.position).applyQuaternion(arc).add(chest.restP);
        // in front of the collar and the straps
        const wall = -mix(0.055, 0.125, smooth(1.42, 1.33, b.y));
        if (b.y < 1.43 && b.z > wall) {
          b.z = mix(b.z, wall, 0.8);
          v.copy(b.sub(chest.restP).applyQuaternion(chestQ).add(chest.bone.position));
        }
      };
      chain.move(a.clone(), carry, dt, (_, out) => out.set(s * 0.04, -1, -0.05).normalize(), shoulders);
      this.hang(rig.locks[side], chain, headQ);

      const wing = rig.wings[side];
      const stiff = this.wings[side];
      onBody(head, [s * 0.012, HAIR_AT[1], HAIR_AT[2] + 0.008], a);
      b.set(s, 0.25, 0.1).normalize().applyQuaternion(headQ);
      const way = b.clone();
      stiff.move(a.clone(), carry, dt, (_, out) => out.copy(way));
      wing.bone.position.copy(stiff.p[0]);
      wing.bone.quaternion.setFromUnitVectors(way, stiff.way[0]).multiply(headQ);

      const tail = rig.tails[side];
      const sash = this.tails[side];
      onBody(hips, [s * 0.05, 1.03, 0.135], a);
      sash.move(a.clone(), carry, dt, (_, out) =>
        out
          .set(s * 0.12, -1, 0.42)
          .normalize()
          .applyQuaternion(hips.bone.quaternion),
      );
      tail.bone.position.copy(sash.p[0]);
      limbTurn(sash.way[0], c.set(0, 0, 1).applyQuaternion(hips.bone.quaternion), tail.bone.quaternion);
    }

    // the skirt
    const { lower: low, skirt } = this;
    turnOf(0, low.hipYaw, 0, q2);
    if (this.w.dead > 0.001) q2.slerp(hips.bone.quaternion, this.w.dead);
    skirt.move(hips.bone.position, hips.restP, hips.bone.quaternion, q2, low.lines, this.cling(), 0.03, carry, dt);
    for (let n = 0; n < SKIRT_COLUMNS; n++) {
      const angle = columnAngle(n);
      const line = skirt.p[n];
      for (let l = 0; l < SKIRT_LEVELS.length - 1; l++) {
        const joint = bone(rig.skirt[n][l]);
        joint.position.copy(line[l]);
        a.copy(line[l + 1])
          .sub(line[l])
          .normalize();
        b.set(-Math.sin(angle), 0, Math.cos(angle)).applyQuaternion(q2);
        limbTurn(a, b, joint.quaternion);
      }
    }
  }

  // how much the hakama lies on the legs instead of hanging around them
  private cling(): number {
    const { lower: low, crouch, w } = this;
    return Math.max(low.kneel, crouch * 0.65, w.use * 0.7, w.dead * 0.9, low.run * low.walk * 0.45, low.walk * 0.15);
  }

  // lays joints along a chain; each turns the shortest way from hanging straight down off the head
  private hang(joints: Joint[], chain: Chain, base: THREE.Quaternion): void {
    b.set(0, -1, 0).applyQuaternion(base);
    joints.forEach((joint, k) => {
      joint.bone.position.copy(chain.p[k]);
      joint.bone.quaternion.setFromUnitVectors(b, chain.way[k]).multiply(base);
    });
  }
}
const MATRIX = new THREE.Matrix4();
const POUCH = new THREE.Vector3();
const TORCH: P3 = [0, 0.002, -0.435];
const keep = newHand();
const w01 = (v: number): number => clamp(v * v);
