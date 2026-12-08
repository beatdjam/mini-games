// The overview camera's pose, as pure functions: a target's feet and the tune go in, a place and a look point come out.
// Nothing here reads the scene or the camera. The game writes the camera itself, so this file can be tried without a
// page.
import * as THREE from 'three';

// The values the overview camera reads. A game fills the table in; none of the values live here.
export interface QuarterTune {
  azimuth: number; // the direction the top of the screen points (rad)
  height: number; // the camera's height above the look point (m)
  back: number; // the camera's horizontal distance behind the look point, toward the bottom of the screen (m)
  lead: number; // how far the look point moves from the target toward the top of the screen (m)
  lookHeight: number; // the look point's height above the target's feet (m)
  fov: number; // the vertical field of view (deg)
  lag: number; // the time constant for the camera to reach its target pose (s); 0 means no lag
  zoomScale: number; // the ratio `height` and `back` grow to while a large enemy is near; 1 leaves the pose as it is
  zoomRange: number; // how near a large enemy must be to the target to pull the camera back (m)
  zoomLag: number; // the time constant for pulling back and coming in (s); 0 means no lag
}

export interface QuarterPose {
  pos: THREE.Vector3; // where the camera goes
  look: THREE.Vector3; // the point it looks at
}

// The pose the tune asks for: the look point leads the target toward the screen's top, and the camera sits `back` toward
// the screen's bottom and `height` above it. yaw 0 faces -z, and `azimuth` follows the same convention (0 looks -z and
// grows turning left).
export function quarterPose(target: { x: number; y: number; z: number }, tune: QuarterTune): QuarterPose {
  const upX = -Math.sin(tune.azimuth);
  const upZ = -Math.cos(tune.azimuth);
  const look = new THREE.Vector3(target.x + upX * tune.lead, target.y + tune.lookHeight, target.z + upZ * tune.lead);
  const pos = new THREE.Vector3(look.x - upX * tune.back, look.y + tune.height, look.z - upZ * tune.back);
  return { pos, look };
}

// `prev` moved toward `pose` with the time constant `tune.lag` (s), so the speed does not change with the frame rate.
// `prev` null or lag 0 gives a copy of `pose`. The returned vectors are new, so a pose kept between frames is not
// changed by the next one.
export function followQuarter(prev: QuarterPose | null, pose: QuarterPose, dt: number, tune: QuarterTune): QuarterPose {
  if (prev === null || tune.lag <= 0) return { pos: pose.pos.clone(), look: pose.look.clone() };
  const amount = 1 - Math.exp(-dt / tune.lag);
  return {
    pos: prev.pos.clone().lerp(pose.pos, amount),
    look: prev.look.clone().lerp(pose.look, amount),
  };
}

// The pose a cutscene showed, as the quarter camera's follow start: the same place and look, in new vectors so the
// follow cannot change the cutscene's own values.
export function quarterPoseFromCutscene(shown: {
  pos: readonly [number, number, number];
  look: readonly [number, number, number];
}): QuarterPose {
  return {
    pos: new THREE.Vector3(shown.pos[0], shown.pos[1], shown.pos[2]),
    look: new THREE.Vector3(shown.look[0], shown.look[1], shown.look[2]),
  };
}

// The point on the horizontal plane at height `y` where the screen's point (`ndc`, -1 to 1 with + up) looks: the camera
// at `pose.pos`, through `pose.look`, with the vertical field of view `fov` (deg) and the screen's `aspect`. Null when the
// line does not come down to the plane (the sky is above the horizon). The camera's matrices are not used, so a stale
// one cannot spoil the point.
export function groundPoint(
  pose: QuarterPose,
  fov: number,
  aspect: number,
  ndc: { x: number; y: number },
  y: number,
): { x: number; z: number } | null {
  // forward: from the camera to the look point
  let fx = pose.look.x - pose.pos.x;
  let fy = pose.look.y - pose.pos.y;
  let fz = pose.look.z - pose.pos.z;
  const flen = Math.hypot(fx, fy, fz);
  if (flen < 1e-9) return null;
  fx /= flen;
  fy /= flen;
  fz /= flen;
  // right: cross(forward, world up), flat on the ground
  let rx = -fz;
  let rz = fx;
  const rlen = Math.hypot(rx, rz);
  if (rlen < 1e-9) return null;
  rx /= rlen;
  rz /= rlen;
  // up: cross(right, forward), already unit because the other two are
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const tan = Math.tan((fov * Math.PI) / 360);
  const dx = fx + ndc.x * aspect * tan * rx + ndc.y * tan * ux;
  const dy = fy + ndc.y * tan * uy;
  const dz = fz + ndc.x * aspect * tan * rz + ndc.y * tan * uz;
  if (dy >= -1e-9) return null;
  const t = (y - pose.pos.y) / dy;
  if (!(t > 0)) return null;
  return { x: pose.pos.x + dx * t, z: pose.pos.z + dz * t };
}

// `base` with the values the URL asks for: `?q.height=30` sets `height`. Numbers that cannot be read, values outside
// their range (the fov must stay in view, the height, back, lag, zoom range and zoom lag cannot be negative, and the
// zoom scale stays at 1 or more) and names that are not in the tune are ignored, so a plain start keeps the table's
// values and a typo changes nothing.
export function quarterTuneFrom(params: URLSearchParams, base: QuarterTune): QuarterTune {
  const tune: QuarterTune = { ...base };
  for (const key of Object.keys(base) as (keyof QuarterTune)[]) {
    const raw = params.get(`q.${key}`);
    if (raw === null || raw.trim() === '') continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    if (key === 'fov' && (value < 1 || value > 179)) continue;
    if (key === 'zoomScale' && value < 1) continue;
    if ((key === 'height' || key === 'back' || key === 'lag' || key === 'zoomRange' || key === 'zoomLag') && value < 0)
      continue;
    tune[key] = value;
  }
  return tune;
}
