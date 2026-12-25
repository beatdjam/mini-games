// Hair, sleeves, sash and skirt: small masses on springs, stepped once a frame in the heroine's own space. When she
// moves or turns, the masses are first carried back to where they were in the world, so they trail behind.
import * as THREE from 'three';
import { clamp, ease, mix, wrapAngle } from './maths.ts';
import { ANKLE, HIP_AT, SIDES, SIGN, THIGH, SKIRT_COLUMNS, SKIRT_LEVELS, columnAngle, skirtPoint } from './rig.ts';

const GRAVITY = 9.8;
const FASTEST = 7; // m/s: nothing on her flies faster than this against her

// How the figure's own space moved since the last frame, applied to points that stay behind.
export class Carry {
  private c = 1;
  private s = 0;
  private x = 0;
  private z = 0;
  private y = 0;
  turned = 0; // rad: what was fixed in the world turns by this against her
  jumped = true; // put somewhere else: start the springs afresh
  private last: { x: number; y: number; z: number; yaw: number } | null = null;

  set(x: number, y: number, z: number, yaw: number): void {
    const was = this.last;
    this.last = { x, y, z, yaw };
    this.jumped = !was || Math.hypot(x - was.x, z - was.z) > 0.9 || Math.abs(y - was.y) > 0.9;
    if (!was || this.jumped) {
      this.c = 1;
      this.s = 0;
      this.turned = 0;
      this.x = 0;
      this.y = 0;
      this.z = 0;
      return;
    }
    const dx = was.x - x;
    const dz = was.z - z;
    const c1 = Math.cos(yaw);
    const s1 = Math.sin(yaw);
    this.x = dx * c1 - dz * s1;
    this.z = dx * s1 + dz * c1;
    this.y = was.y - y;
    this.turned = wrapAngle(was.yaw - yaw);
    this.c = Math.cos(this.turned);
    this.s = Math.sin(this.turned);
  }
  point(p: THREE.Vector3): void {
    const { x, z } = p;
    p.set(x * this.c + z * this.s + this.x, p.y + this.y, -x * this.s + z * this.c + this.z);
  }
  way(v: THREE.Vector3): void {
    const { x, z } = v;
    v.x = x * this.c + z * this.s;
    v.z = -x * this.s + z * this.c;
  }
}

const target = new THREE.Vector3();
const before = new THREE.Vector3();

export interface ChainFeel {
  stiff: (k: number) => number; // per second: how fast link k returns to its own way
  drag: number; // per second
  weight: number; // of gravity
}
// Links hanging from a point one after another.
export class Chain {
  readonly p: THREE.Vector3[];
  private readonly v: THREE.Vector3[];
  readonly way: THREE.Vector3[]; // the unit way of each link
  private fresh = true;

  constructor(
    readonly links: number,
    private readonly step: number,
    private readonly feel: ChainFeel,
  ) {
    this.p = Array.from({ length: links + 1 }, () => new THREE.Vector3());
    this.v = Array.from({ length: links + 1 }, () => new THREE.Vector3());
    this.way = Array.from({ length: links }, () => new THREE.Vector3(0, -1, 0));
  }

  // `rest(k, out)` is the way link k has when nothing moves; `push` moves a point out of the body.
  move(
    root: THREE.Vector3,
    carry: Carry,
    dt: number,
    rest: (k: number, out: THREE.Vector3) => void,
    push?: (p: THREE.Vector3, k: number) => void,
  ): void {
    const { p, v, step, feel } = this;
    p[0].copy(root);
    const fresh = this.fresh || carry.jumped;
    this.fresh = false;
    for (let k = 1; k <= this.links; k++) {
      rest(k - 1, target);
      target.multiplyScalar(step).add(p[k - 1]);
      if (fresh) {
        p[k].copy(target);
        v[k].set(0, 0, 0);
      } else {
        carry.point(p[k]);
        carry.way(v[k]);
        before.copy(p[k]);
        v[k].multiplyScalar(Math.exp(-feel.drag * dt));
        v[k].y -= GRAVITY * feel.weight * dt;
        p[k].addScaledVector(v[k], dt).lerp(target, ease(feel.stiff(k - 1), dt));
      }
      this.hold(k);
      if (push) {
        push(p[k], k);
        this.hold(k);
      }
      if (!fresh && dt > 0) v[k].copy(p[k]).sub(before).divideScalar(dt).clampLength(0, FASTEST);
      this.way[k - 1]
        .copy(p[k])
        .sub(p[k - 1])
        .normalize();
    }
  }
  private hold(k: number): void {
    const { p, step } = this;
    target.copy(p[k]).sub(p[k - 1]);
    const long = target.length();
    if (long < 1e-5) target.set(0, -1, 0);
    else target.divideScalar(long);
    p[k].copy(p[k - 1]).addScaledVector(target, step);
  }
}

// the lower levels of the skirt: how strongly they keep their shape (1/s2), and how thick a leg is there (m)
const HOLD = [0, 170, 80, 46];
const DAMP = 9; // 1/s
const LEG_ROOM = [0, 0.105, 0.092, 0.088];
const REACH = [0, 0.16, 0.3, 0.42]; // m a leg may push the cloth out before it slips from under the hem
const STRETCH = 1.45; // the pleats open this far
const STRETCH_ON_LEGS = 3.2; // and this far where the legs part it
const GATHER = 0.35;

export interface LegLine {
  hip: THREE.Vector3;
  knee: THREE.Vector3;
  ankle: THREE.Vector3;
  toe: THREE.Vector3;
  thighTurn: THREE.Quaternion; // from the rest pose
  shinTurn: THREE.Quaternion;
}
const HIP_REST = HIP_AT[1];
const KNEE_REST = HIP_AT[1] - THIGH;
const cling3 = new THREE.Vector3();
const legPoint = new THREE.Vector3();
const column = new THREE.Vector3();
const outward = new THREE.Vector3();
const near = new THREE.Vector3();

export class Skirt {
  readonly p: THREE.Vector3[][]; // [column][level]; level 0 hangs on the hips
  private readonly v: THREE.Vector3[][];
  private readonly old: THREE.Vector3[][];
  private readonly rest: THREE.Vector3[][];
  private readonly gap: number[]; // between neighbours at each level, in the rest pose
  private readonly long: number[]; // from each level to the next

  constructor() {
    const make = () => Array.from({ length: SKIRT_COLUMNS }, () => SKIRT_LEVELS.map(() => new THREE.Vector3()));
    this.p = make();
    this.v = make();
    this.old = make();
    this.rest = make();
    this.rest.forEach((levels, c) => levels.forEach((q, l) => skirtPoint(c, SKIRT_LEVELS[l], q)));
    this.gap = SKIRT_LEVELS.map((_, l) => this.rest[3][l].distanceTo(this.rest[4][l]));
    this.long = SKIRT_LEVELS.map((_, l) => (l ? this.rest[0][l].distanceTo(this.rest[0][l - 1]) : 0));
  }

  // `hipTurn` turns the anchors, `yaw` the way the hanging cloth faces
  move(
    hipAt: THREE.Vector3,
    hipRest: THREE.Vector3,
    hipTurn: THREE.Quaternion,
    hang: THREE.Quaternion,
    legs: readonly LegLine[],
    cling: number,
    floor: number,
    carry: Carry,
    dt: number,
  ): void {
    const { p, v, old, rest } = this;
    const levels = SKIRT_LEVELS.length;
    for (let c = 0; c < SKIRT_COLUMNS; c++) {
      p[c][0].copy(rest[c][0]).sub(hipRest).applyQuaternion(hipTurn).add(hipAt);
      for (let l = 1; l < levels; l++) {
        target.copy(rest[c][l]).sub(hipRest).applyQuaternion(hang).add(hipAt);
        if (cling > 0) target.lerp(this.onLegs(c, l, legs), cling);
        if (carry.jumped) {
          p[c][l].copy(target);
          v[c][l].set(0, 0, 0);
          continue;
        }
        carry.point(p[c][l]);
        carry.way(v[c][l]);
        const speed = v[c][l];
        // springs, solved for the end of the step so a long frame cannot blow them up
        const k = HOLD[l] * (1 + 3 * cling);
        speed.addScaledVector(target.sub(p[c][l]), k * dt).multiplyScalar(1 / (1 + DAMP * dt + k * dt * dt));
        speed.clampLength(0, FASTEST);
        old[c][l].copy(p[c][l]);
        p[c][l].addScaledVector(speed, dt);
      }
    }
    for (let turn = 0; turn < 2; turn++) {
      for (let l = 1; l < levels; l++) {
        for (let c = 0; c < SKIRT_COLUMNS; c++) this.pushOut(c, l, legs, hipAt, hang, floor, 1 - cling);
        for (let c = 0; c < SKIRT_COLUMNS; c++)
          this.pair(p[c][l], p[(c + 1) % SKIRT_COLUMNS][l], this.gap[l], mix(STRETCH, STRETCH_ON_LEGS, cling));
        for (let c = 0; c < SKIRT_COLUMNS; c++) {
          near.copy(p[c][l]).sub(p[c][l - 1]);
          p[c][l].copy(p[c][l - 1]).addScaledVector(near.normalize(), this.long[l]);
          if (p[c][l].y < floor) p[c][l].y = floor;
        }
      }
    }
    if (carry.jumped || dt <= 0) return;
    for (let c = 0; c < SKIRT_COLUMNS; c++)
      for (let l = 1; l < levels; l++) v[c][l].copy(p[c][l]).sub(old[c][l]).divideScalar(dt).clampLength(0, FASTEST);
  }

  // where the cloth would be as the leg of a pair of trousers: with bent knees it lies over them
  private onLegs(c: number, l: number, legs: readonly LegLine[]): THREE.Vector3 {
    const at = this.rest[c][l];
    const right = clamp(0.5 + (at.x / HIP_AT[0]) * 0.5);
    cling3.set(0, 0, 0);
    for (const side of SIDES) {
      const share = side ? right : 1 - right;
      const line = legs[side];
      const shin = at.y < KNEE_REST;
      legPoint
        .set(at.x - SIGN[side] * HIP_AT[0], at.y - (shin ? KNEE_REST : HIP_REST), at.z - HIP_AT[2])
        .applyQuaternion(shin ? line.shinTurn : line.thighTurn)
        .add(shin ? line.knee : line.hip);
      cling3.addScaledVector(legPoint, share);
    }
    return cling3;
  }

  private pair(a: THREE.Vector3, b: THREE.Vector3, gap: number, stretch: number): void {
    near.copy(b).sub(a);
    const long = near.length();
    if (long < 1e-5) return;
    const want = clamp(long, gap * GATHER, gap * stretch);
    if (want === long) return;
    near.multiplyScalar(((long - want) / long) * 0.5);
    a.add(near);
    b.sub(near);
  }

  private pushOut(
    c: number,
    l: number,
    legs: readonly LegLine[],
    hipAt: THREE.Vector3,
    hang: THREE.Quaternion,
    floor: number,
    much: number,
  ): void {
    const p = this.p[c][l];
    const a = columnAngle(c);
    outward.set(Math.sin(a), 0, -Math.cos(a)).applyQuaternion(hang);
    column.copy(p).sub(hipAt);
    const out = column.x * outward.x + column.z * outward.z;
    let need = -1;
    for (const { hip, knee, ankle, toe } of legs) {
      need = Math.max(
        need,
        this.leg(hip, knee, p.y, hipAt, LEG_ROOM[l]),
        this.leg(knee, ankle, p.y, hipAt, LEG_ROOM[l]),
        this.leg(ankle, toe, p.y, hipAt, 0.07),
      );
    }
    const resting = Math.hypot(this.rest[c][l].x, this.rest[c][l].z);
    need = Math.min(need, resting + REACH[l]);
    if (need > out) p.addScaledVector(outward, (need - out) * much);
    if (p.y < floor) p.y = floor;
  }

  // how far a bone of a leg reaches along `outward` around the height y; it matters less, the further it is from there
  private leg(from: THREE.Vector3, to: THREE.Vector3, y: number, hipAt: THREE.Vector3, room: number): number {
    const fall = from.y - to.y;
    const t = Math.abs(fall) < 0.02 ? 0.5 : clamp((from.y - y) / fall);
    near.copy(from).lerp(to, t);
    const off = Math.abs(near.y - y);
    const share = 1 - clamp((off - 0.03) / (ANKLE + 0.09));
    if (share <= 0) return -1;
    return ((near.x - hipAt.x) * outward.x + (near.z - hipAt.z) * outward.z + room) * share;
  }
}
