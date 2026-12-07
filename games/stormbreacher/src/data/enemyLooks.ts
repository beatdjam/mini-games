// The enemies' looks (SB-1480, rebuilt on the mech kit by SB-2083): which kit of data/mechProto.ts each role wears, and
// how far from the camera it keeps its full parts. The three views' machines give the roles their shape: the rifleman the
// small machine with the three eyes and the rifle, the gunner the one with a four-tube pod on each shoulder and the
// gatling, and the heavy the medium machine, wider in the chest and shoulders, with a six-tube pod and the rifle. It also
// holds how a soldier walks, kicks and falls (SB-2416), all provisional.
import type { SoldierKind } from './enemies.ts';
import type { ProtoEnemyKitId } from './mechProto.ts';

export const ENEMY_KITS: Record<SoldierKind, ProtoEnemyKitId> = {
  grunt: 'enemyRifle',
  assault: 'enemyGunner',
  heavy: 'enemyHeavy',
};

// The distance (m) from the camera past which a role is drawn from the simplified shape: the smaller machines lose their
// full parts sooner, the heavy, which is larger, keeps them longer (SB-2083).
export const ENEMY_DETAIL_DISTANCE: Record<SoldierKind, number> = {
  grunt: 45,
  assault: 40,
  heavy: 55,
};

// How low a fallen enemy sits: its height scale (SB-2416).
export const DOWN_SCALE_Y = 0.35;

// How a soldier walks (SB-2416): the body rises and falls by `bob` (m) and leans side to side by `sway` (rad) over one
// `stride` (m) of ground, and holds `lean` (rad) forward while it walks. The heavy steps slower and larger; the assault
// tips forward.
export interface EnemyGait {
  bob: number;
  sway: number;
  stride: number;
  lean: number;
}

export const ENEMY_GAIT: Record<SoldierKind, EnemyGait> = {
  grunt: { bob: 0.05, sway: 0.03, stride: 2.8, lean: 0 }, // 仮
  assault: { bob: 0.07, sway: 0.05, stride: 3.2, lean: 0.12 }, // 仮
  heavy: { bob: 0.11, sway: 0.04, stride: 4.6, lean: 0 }, // 仮
};

// The kick of a shot (SB-2416): for `sec` (s) after it fires, a soldier tips back by `pitch` (rad) and sinks by `drop` (a
// share of its height). The heavy kicks further and longer.
export interface EnemyRecoil {
  sec: number;
  pitch: number;
  drop: number;
}

export const ENEMY_RECOIL: Record<SoldierKind, EnemyRecoil> = {
  grunt: { sec: 0.15, pitch: 0.1, drop: 0.03 }, // 仮
  assault: { sec: 0.15, pitch: 0.12, drop: 0.04 }, // 仮
  heavy: { sec: 0.3, pitch: 0.22, drop: 0.07 }, // 仮
};

// The fall (SB-2416): over `sec` (s) a soldier tips away from the mech by up to `pitch` (rad) and sinks to
// `DOWN_SCALE_Y` times its height, slowly at first and faster at the end.
export const ENEMY_FALL = {
  sec: 0.45, // 仮
  pitch: 0.55, // 仮
} as const;
