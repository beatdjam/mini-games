// The lower half: steps that match the ground she covers in any direction, feet that stay planted while she stands and
// step after her when she turns, the kneel, and the hips that follow from all that. In the figure's own space.
import * as THREE from 'three';
import type { Clips } from './clips.ts';
import { bendTwoBones, clamp, ease, limbTurn, mix, smooth, turnOf, wrapAngle } from './maths.ts';
import { ANKLE, HIP_AT, SHIN, SIDES, SIGN, THIGH, type Rig, type Side } from './rig.ts';
import type { Carry, LegLine } from './springs.ts';

export const HIPS_Y = 0.93;
export const FALL_DRIFT = 0.4; // of the way the rigged human throws himself
const WALK_FROM = 0.12; // m/s: slower than this she stands
const WALK_FULL = 0.9;
const RUN_FROM = 3.0;
const RUN_FULL = 4.3;
const STAND_YAW = -0.42; // she stands with her left foot forward
const TWIST = 0.85; // rad the hips may turn away from where she looks
const HOME = [
  { x: -0.085, z: -0.15, yaw: 0.2 },
  { x: 0.095, z: 0.12, yaw: -0.3 },
] as const; // where the feet stand, before the hips' turn
const STEP_TIME = 0.24; // s
const STEP_HIGH = 0.055; // m
const STEP_AT = 0.1; // m a foot may be off its place
const STEP_TURN = 0.42; // rad
const CROUCH_MOVE = 0.2; // m the hips go down on the move
const KNEEL = 0.405; // and on one knee
const LIMB = (THIGH + SHIN) * 0.985;
const LOW_KICK = 0.62;
const SOLE = { toe: 0.175, heel: 0.065 };

interface Foot {
  at: THREE.Vector3; // the ankle on the ground
  yaw: number;
  from: THREE.Vector3;
  fromYaw: number;
  t: number; // of a step, 1 when it stands
}
export interface Gait {
  speed: number;
  way: number; // where she goes against where she looks; 0 ahead, + to the left
  crouch: number;
}

const q = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const pole = new THREE.Vector3();
const upper = new THREE.Vector3();
const lower = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Lower {
  phase = 0;
  walk = 0; // 0 standing .. 1 on the move
  run = 0;
  kneel = 0;
  hipYaw = STAND_YAW;
  readonly hips = new THREE.Vector3(0, HIPS_Y, 0);
  readonly hipTurn = new THREE.Quaternion();
  readonly lines: [LegLine, LegLine];
  private back = false;
  private drop = 0;
  private legYaw = 0;
  private readonly feet: [Foot, Foot];
  private readonly ankle = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly sole = [new THREE.Quaternion(), new THREE.Quaternion()];

  constructor(
    private readonly rig: Rig,
    private readonly clips: Clips,
  ) {
    const line = (): LegLine => ({
      hip: new THREE.Vector3(),
      knee: new THREE.Vector3(),
      ankle: new THREE.Vector3(),
      toe: new THREE.Vector3(),
      thighTurn: new THREE.Quaternion(),
      shinTurn: new THREE.Quaternion(),
    });
    const foot = (): Foot => ({ at: new THREE.Vector3(), yaw: 0, from: new THREE.Vector3(), fromYaw: 0, t: 1 });
    this.lines = [line(), line()];
    this.feet = [foot(), foot()];
  }

  private home(side: Side, out: THREE.Vector3): number {
    const h = HOME[side];
    out.set(h.x, ANKLE, h.z).applyAxisAngle(UP, this.hipYaw);
    return this.hipYaw + h.yaw;
  }

  // `low` is how far something she does brings her down beyond the crouch, `lean` tips the hips forward (rad)
  move(g: Gait, carry: Carry, yawTurn: number, low: number, lean: number, dt: number): void {
    const { clips } = this;
    this.walk += (smooth(WALK_FROM, WALK_FULL, g.speed) - this.walk) * ease(9, dt);
    this.run += (smooth(RUN_FROM, RUN_FULL, g.speed) - this.run) * ease(7, dt);
    // backwards is the same walk the other way round
    if (g.speed > WALK_FROM) {
      const off = Math.abs(g.way);
      if (off > 1.95) this.back = true;
      else if (off < 1.75) this.back = false;
      const legs = this.back ? wrapAngle(g.way + Math.PI) : g.way;
      this.legYaw += wrapAngle(legs - this.legYaw) * ease(12, dt);
    }
    const goal = mix(STAND_YAW, clamp(this.legYaw * 0.75, -TWIST, TWIST), this.walk);
    // the planted hips stay behind a turn, then come after it
    this.hipYaw = clamp(this.hipYaw - yawTurn * (1 - this.walk), goal - 0.9, goal + 0.9);
    this.hipYaw += (goal - this.hipYaw) * ease(mix(4.5, 11, this.walk), dt);

    const reach = clamp(Math.sqrt(g.speed / Math.max(0.5, clips.walk.stride / clips.walk.seconds)), 0.62, 1.12);
    const walkReach = reach * (1 - 0.1 * g.crouch);
    const runReach = clamp(Math.sqrt((g.speed * clips.run.seconds) / clips.run.stride), 0.7, 1.1);
    const stride = mix(clips.walk.stride * walkReach, clips.run.stride * runReach, this.run);
    this.phase += ((g.speed * dt) / stride) * (this.back ? -1 : 1);
    this.phase -= Math.floor(this.phase);

    const kneelGoal = smooth(0.35, 0.95, g.crouch) * (1 - this.walk);
    this.kneel += (kneelGoal - this.kneel) * ease(8, dt);
    const { phase, walk, run, kneel } = this;

    // hips
    clips.walk
      .point('Hips', phase, a)
      .lerp(clips.run.point('Hips', phase, b), run)
      .multiplyScalar(walk);
    const drop = mix(0.018, CROUCH_MOVE * g.crouch + 0.012 + 0.03 * run, walk);
    this.hips.set(0, HIPS_Y - mix(drop, KNEEL, kneel) - low, 0);
    this.hips.y += clamp(a.y, -0.09, 0.05) * (1 - 0.5 * g.crouch);
    b.set(clamp(a.x, -0.03, 0.03), 0, clamp(a.z, -0.04, 0.04) - lean * 0.08).applyAxisAngle(UP, this.hipYaw);
    this.hips.add(b);
    turnOf(-lean - 0.07 * run - 0.1 * g.crouch * walk, this.hipYaw, 0, this.hipTurn);
    clips.walk.turn('Hips', phase, q).slerp(clips.run.turn('Hips', phase, q2), run);
    q2.identity().slerp(q, walk * 0.8);
    this.hipTurn.multiply(q2);

    this.steps(carry, dt);
    const reachDrop = { v: 0 };
    for (const side of SIDES) this.aimFoot(side, walkReach, runReach, reachDrop);
    this.drop += (reachDrop.v - this.drop) * (reachDrop.v > this.drop ? 1 : ease(10, dt));
    this.hips.y -= this.drop;
    for (const side of SIDES) this.solve(side);
  }

  // the planted feet: carried with the ground, and one at a time put back under her
  private steps(carry: Carry, dt: number): void {
    const { feet } = this;
    for (const side of SIDES) {
      const foot = feet[side];
      const yaw = this.home(side, a);
      if (carry.jumped) {
        foot.at.copy(a);
        foot.yaw = yaw;
        foot.t = 1;
        continue;
      }
      carry.point(foot.at);
      carry.point(foot.from);
      foot.yaw += carry.turned;
      foot.fromYaw += carry.turned;
      if (this.walk > 0.6) {
        foot.at.copy(this.ankle[side]).setY(ANKLE);
        foot.yaw = this.hipYaw;
        foot.t = 1;
        continue;
      }
      if (foot.t < 1) {
        foot.t = Math.min(1, foot.t + dt / STEP_TIME);
        const t = smooth(0, 1, foot.t);
        foot.at.lerpVectors(foot.from, a, t);
        foot.at.y = ANKLE + STEP_HIGH * Math.sin(foot.t * Math.PI);
        foot.yaw = foot.fromYaw + wrapAngle(yaw - foot.fromYaw) * t;
        continue;
      }
      const other = feet[1 - side];
      const off = Math.hypot(foot.at.x - a.x, foot.at.z - a.z);
      const turned = Math.abs(wrapAngle(foot.yaw - yaw));
      const otherOff = Math.hypot(other.at.x, other.at.z);
      const mine = off > STEP_AT || turned > STEP_TURN;
      if (mine && (other.t >= 1 || off > otherOff + 0.35)) {
        foot.from.copy(foot.at);
        foot.fromYaw = foot.yaw;
        foot.t = 0;
      }
    }
  }

  private aimFoot(side: Side, walkReach: number, runReach: number, reachDrop: { v: number }): void {
    const { clips, phase, walk, run, kneel, hipYaw } = this;
    const s = SIGN[side];
    const ankle = this.ankle[side];
    const sole = this.sole[side];
    const name = side ? 'RightFoot' : 'LeftFoot';
    // in the cycle
    clips.walk.point(name, phase, a);
    a.z *= walkReach;
    clips.run.point(name, phase, b);
    b.z *= runReach;
    b.y = ANKLE + (b.y - ANKLE) * LOW_KICK; // the hakama keeps the heels down
    a.lerp(b, run);
    const wide = s * Math.max(0.045, Math.abs(a.x) * 0.62);
    const legs = this.legYaw;
    const cx = Math.cos(hipYaw) * wide + Math.sin(legs) * a.z;
    const cz = -Math.sin(hipYaw) * wide + Math.cos(legs) * a.z;
    clips.walk.turn(name, phase, q).slerp(clips.run.turn(name, phase, q2), run);
    turnOf(0, mix(hipYaw, legs, 0.5), 0, q2);
    q2.multiply(q);
    const foot = this.feet[side];
    ankle.set(mix(foot.at.x, cx, walk), mix(foot.at.y, Math.max(ANKLE, a.y), walk), mix(foot.at.z, cz, walk));
    turnOf(0, foot.yaw, 0, sole).slerp(q2, walk);
    if (kneel > 0.001) {
      // the left foot forward and flat, the right one behind on its toes with the knee down
      if (side === 0) {
        a.set(-0.1, ANKLE, -0.33).applyAxisAngle(UP, hipYaw);
        turnOf(0, hipYaw + 0.1, 0, q2);
      } else {
        a.set(0.1, 0.145, 0.39).applyAxisAngle(UP, hipYaw);
        turnOf(-1.05, hipYaw - 0.1, 0, q2);
      }
      ankle.lerp(a, kneel);
      sole.slerp(q2, kneel);
    }
    // no part of the sole goes under the ground
    a.set(0, 0, -1).applyQuaternion(sole);
    b.set(0, 1, 0).applyQuaternion(sole);
    const down = ANKLE * b.y + Math.max(-a.y * SOLE.toe, a.y * SOLE.heel);
    ankle.y = Math.max(ankle.y, mix(down, 0.13, kneel * side));
    this.hipPoint(side, a);
    const flat = Math.hypot(a.x - ankle.x, a.z - ankle.z);
    const highest = ankle.y + Math.sqrt(Math.max(0.01, LIMB * LIMB - flat * flat));
    reachDrop.v = Math.max(reachDrop.v, a.y - highest);
  }

  private hipPoint(side: Side, out: THREE.Vector3): void {
    out
      .set(SIGN[side] * HIP_AT[0], HIP_AT[1] - HIPS_Y, HIP_AT[2])
      .applyQuaternion(this.hipTurn)
      .add(this.hips);
  }

  private solve(side: Side): void {
    const { rig, kneel } = this;
    const { thigh, shin, foot, toe } = rig.legs[side];
    const line = this.lines[side];
    this.hipPoint(side, line.hip);
    pole.set(SIGN[side] * 0.16, 0, -1).applyAxisAngle(UP, mix(this.hipYaw, this.legYaw, 0.4 * this.walk));
    if (side === 1 && kneel > 0) pole.y -= kneel * 1.2;
    bendTwoBones(line.hip, this.ankle[side], THIGH, SHIN, pole, upper, lower);
    line.knee.copy(line.hip).addScaledVector(upper, THIGH);
    line.ankle.copy(line.knee).addScaledVector(lower, SHIN);
    pole.negate();
    thigh.bone.position.copy(line.hip);
    limbTurn(upper, pole, thigh.bone.quaternion);
    shin.bone.position.copy(line.knee);
    limbTurn(lower, pole, shin.bone.quaternion);
    line.thighTurn.copy(thigh.bone.quaternion);
    line.shinTurn.copy(shin.bone.quaternion);
    foot.bone.position.copy(line.ankle);
    foot.bone.quaternion.copy(this.sole[side]);
    // the toes stay flat when the heel comes up
    a.copy(toe.restP).sub(foot.restP).applyQuaternion(foot.bone.quaternion).add(line.ankle);
    toe.bone.position.copy(a);
    line.toe.copy(a);
    b.set(0, 0, -1).applyQuaternion(foot.bone.quaternion);
    const pitch = Math.asin(clamp(b.y, -1, 1));
    const flat = clamp(1 - (a.y - 0.035) / 0.06) * clamp(-pitch, 0, 0.9);
    toe.bone.quaternion.copy(foot.bone.quaternion).multiply(turnOf(flat, 0, 0, q));
  }

  // lies the legs where a fall puts them: `t` of the way from where they were
  fall(phase: number, t: number, turn: number): void {
    for (const side of SIDES) {
      const name = side ? 'RightFoot' : 'LeftFoot';
      this.clips.fall.point('Hips', phase, b).multiplyScalar(FALL_DRIFT - 1);
      this.clips.fall.point(name, phase, a);
      a.x += b.x;
      a.z += b.z;
      a.applyAxisAngle(UP, turn);
      this.ankle[side].lerp(a, t);
      this.clips.fall.turn(name, phase, q).premultiply(turnOf(0, turn, 0, q2));
      this.sole[side].slerp(q, t);
      this.ankle[side].y = Math.max(0.06, this.ankle[side].y);
      this.solve(side);
    }
  }
}
