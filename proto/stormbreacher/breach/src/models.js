// Every machine and person in the mission, built from parts. Models face -z (inland).
import * as THREE from 'three';
import { Build } from './geo.js';

const OL = '#5d6650', OLD = '#3d4437', DK = '#23272a', ST = '#6f7678', GUN = '#33383c', ORG = '#d8742a', CRE = '#c9c0a4';
const GR = '#4a4f57', GRD = '#2f3339', RED = '#7d2720', BRS = '#8c6b35';

// The player's and the allies' machine: hips, two IK legs, a turning torso, two weapon arms.
export function mech(mat, glow, o = {}) {
  const A = o.main || OL, B2 = o.dark || OLD, C = o.accent || ORG, eye = o.eye || '#7fe7ff';
  const root = new THREE.Group(), body = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group();
  root.add(body); body.add(hips, torso);
  hips.add(new Build().box(1.5, 0.55, 1.05, DK, 0, 0, 0).box(0.7, 0.75, 1.25, B2, 0, -0.08, 0).mirror(s => { }).cyl(0.34, 0.34, 1.9, GUN, 0, -0.05, 0, { rz: Math.PI / 2, seg: 12 }).mesh(mat, glow));
  const t = new Build();
  t.cyl(0.55, 0.62, 0.4, DK, 0, 0.1, 0, { seg: 14 })
    .box(2.1, 1.15, 1.55, A, 0, 0.85, 0.05, { taper: [1.12, 0.9], c: 0.16 })
    .box(1.5, 0.62, 0.5, B2, 0, 0.72, -0.86, { taper: [0.82, 0.7, 0.1], c: 0.1 })
    .box(1.15, 0.2, 0.3, DK, 0, 1.16, -0.82)
    .box(0.86, 0.09, 0.1, eye, 0, 1.17, -0.97, { glow: 5, c: 0.01 })
    .box(1.05, 0.34, 1.0, B2, 0, 1.55, -0.12, { taper: [0.8, 0.75], c: 0.08 })
    .box(0.22, 0.5, 0.95, C, 0, 1.6, 0.05, { taper: [0.7, 0.7], c: 0.05 })
    .box(1.7, 1.25, 0.6, DK, 0, 0.98, 1.0, { c: 0.1 });
  t.mirror(s => {
    t.box(0.5, 1.05, 0.62, GUN, s * 0.5, 1.0, 1.36, { c: 0.08 }).cyl(0.2, 0.3, 0.5, DK, s * 0.5, 0.42, 1.5, { rx: -0.45, seg: 12 });
    t.box(0.95, 0.72, 1.35, A, s * 1.52, 1.42, 0.02, { taper: [0.86, 0.84], c: 0.14 }).box(0.98, 0.13, 1.37, C, s * 1.52, 1.2, 0.02, { c: 0.02 });
    t.box(0.1, 0.7, 0.1, ST, s * 0.82, 1.95, 0.8, { c: 0.01 });
    for (let i = 0; i < 3; i++) t.box(0.3, 0.05, 0.1, '#ffb060', s * 0.5, 0.8 + i * 0.2, 1.68, { glow: 1.6, c: 0.01 });
  });
  if (o.pods !== false) t.mirror(s => { t.box(0.8, 0.62, 0.95, B2, s * 1.42, 2.08, 0.18, { c: 0.06 }); for (let i = 0; i < 4; i++) t.cyl(0.12, 0.12, 0.08, '#0e0f10', s * (1.42 + (i % 2 ? 0.17 : -0.17)), 2.08 + (i < 2 ? 0.14 : -0.14), -0.32, { rx: Math.PI / 2 }); });
  t.cyl(0.02, 0.03, 1.5, DK, 0.62, 2.6, 0.75, { seg: 5 }).box(0.09, 0.09, 0.09, '#ff5030', 0.62, 3.35, 0.75, { glow: 4 });
  torso.add(t.mesh(mat, glow));
  const flames = [];
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.7, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.7), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    f.position.set(s * 0.5, 0.0, 2.0); f.rotation.x = Math.PI * 0.68; torso.add(f); flames.push(f);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 1.55, 0.95, 0);
    const b = new Build().ball(0.34, GUN, 0, 0, 0).box(0.42, 0.85, 0.5, B2, s * 0.12, -0.42, 0.02).box(0.56, 0.6, 1.25, A, s * 0.14, -0.86, -0.42, { c: 0.1 });
    if (s > 0 || o.twin) {
      b.box(0.5, 0.5, 0.9, GUN, s * 0.14, -0.86, -1.25, { c: 0.06 }).cyl(0.24, 0.24, 0.16, ST, s * 0.14, -0.86, -2.62, { rx: Math.PI / 2, seg: 12 });
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; b.cyl(0.055, 0.055, 1.5, DK, s * 0.14 + Math.cos(a) * 0.14, -0.86 + Math.sin(a) * 0.14, -2.1, { rx: Math.PI / 2, seg: 6 }); }
      b.cyl(0.42, 0.42, 0.42, BRS, s * 0.5, -0.8, -0.55, { rz: Math.PI / 2, seg: 14 });
    } else if (o.bare) b.box(0.4, 0.4, 0.5, GUN, s * 0.14, -0.86, -1.2, { c: 0.06 });
    else { // the breaching ram: a wedge shield with a pile behind it
      b.box(1.25, 1.9, 0.26, A, s * 0.3, -0.62, -1.42, { c: 0.1 }).box(0.2, 1.7, 0.42, ST, s * 0.3, -0.62, -1.6, { c: 0.08 })
        .box(1.3, 0.2, 0.3, C, s * 0.3, -1.2, -1.45, { c: 0.03 }).box(1.3, 0.2, 0.3, C, s * 0.3, -0.05, -1.45, { c: 0.03 })
        .cyl(0.17, 0.17, 1.9, ST, s * 0.2, -0.86, -1.1, { rx: Math.PI / 2 }).add(new THREE.ConeGeometry(0.2, 0.7, 8), '#b9c0c4', s * 0.2, -0.86, -2.35, { rx: -Math.PI / 2 });
    }
    arm.add(b.mesh(mat, glow)); torso.add(arm); arms.push(arm);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(), knee = new THREE.Group(), foot = new THREE.Group();
    hip.position.set(s * 0.86, -0.02, 0); knee.position.y = -1.3; foot.position.y = -1.32; hip.add(knee); knee.add(foot);
    hip.add(new Build().ball(0.36, GUN, 0, 0, 0).box(0.56, 1.35, 0.72, A, s * 0.06, -0.62, 0, { c: 0.1 }).box(0.6, 0.55, 0.3, B2, s * 0.06, -0.5, -0.4, { c: 0.07 }).mesh(mat, glow));
    knee.add(new Build().cyl(0.3, 0.3, 0.72, GUN, 0, 0, 0, { rz: Math.PI / 2, seg: 12 }).box(0.66, 1.3, 0.76, B2, 0, -0.66, 0.04, { taper: [0.86, 0.8], c: 0.1 }).box(0.5, 0.75, 0.26, A, 0, -0.5, -0.42, { c: 0.08 }).box(0.52, 0.12, 0.28, C, 0, -0.82, -0.42, { c: 0.02 }).cyl(0.08, 0.08, 1.0, ST, s * 0.36, -0.5, 0.28, { seg: 6 }).mesh(mat, glow));
    foot.add(new Build().box(0.86, 0.3, 1.55, DK, 0, -0.08, -0.14, { c: 0.09 }).box(0.62, 0.32, 0.85, A, 0, 0.14, -0.05, { taper: [0.7, 0.6], c: 0.07 }).mesh(mat, glow));
    body.add(hip); legs.push({ hip, knee, foot, s });
  }
  return { root, body, hips, torso, arms, legs, flames, phase: 0, hipY: 2.68 };
}

// Two-bone legs that step under the body along the direction of travel.
export function poseMech(m, dt, vx, vz, hipYaw, torsoYaw, o = {}) {
  const sp = Math.hypot(vx, vz), stride = 0.95;
  m.phase += sp * dt / (stride * 2.1);
  const k = Math.min(1, sp / 5), bob = Math.abs(Math.sin(m.phase * Math.PI * 2)) * 0.16 * k;
  m.body.position.y = m.hipY - 0.12 - bob + (o.lift || 0) - (o.crouch || 0);
  m.hips.rotation.y = hipYaw; m.torso.rotation.y = torsoYaw; m.torso.position.y = 0.25;
  const fx = -Math.sin(hipYaw), fz = -Math.cos(hipYaw), fwd = sp > 0.3 ? Math.sign(vx * fx + vz * fz) || 1 : 1;
  for (const l of m.legs) {
    const c = (m.phase + (l.s > 0 ? 0.5 : 0)) % 1, swing = c < 0.5, u = swing ? c * 2 : (c - 0.5) * 2;
    const along = (swing ? -1 + 2 * u : 1 - 2 * u) * stride * k * fwd, up = swing ? Math.sin(u * Math.PI) * 0.62 * k : 0;
    const L1 = 1.3, L2 = 1.32, ty = -(m.body.position.y - 0.24) + up - (o.lift ? -(o.lift) * 0.55 : 0), tz = -along - (o.dash || 0) * 0.5;
    const dd = Math.min(Math.hypot(ty, tz), L1 + L2 - 0.02), a = Math.atan2(tz, -ty);
    const c1 = Math.acos((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd)), c2 = Math.acos((L1 * L1 + L2 * L2 - dd * dd) / (2 * L1 * L2));
    const cs = Math.cos(hipYaw), sn = Math.sin(hipYaw), hx = l.s * 0.86;
    l.hip.position.set(hx * cs, -0.02, -hx * sn); l.hip.rotation.set(0, hipYaw, 0, 'YXZ');
    l.hip.rotation.x = -(a) + c1; l.knee.rotation.x = -(Math.PI - c2); l.foot.rotation.x = -l.hip.rotation.x - l.knee.rotation.x + (swing ? -0.3 * Math.sin(u * Math.PI) * k : 0);
  }
  m.torso.rotation.x = (o.lean || 0) + 0.03 * Math.sin(m.phase * 12.566) * k; m.torso.rotation.z = (o.roll || 0);
  for (const f of m.flames) { const e = o.boost || 0; f.visible = e > 0.02; f.scale.set(0.8 + e * 0.5, (0.35 + e * 1.1) * (0.85 + Math.random() * 0.3), 0.8 + e * 0.5); }
}

export const parts = {
  // The empire's walking infantry: a hunched iron body, one red eye.
  gruntBody: () => { const b = new Build().box(1.15, 0.95, 0.95, GR, 0, 1.75, 0.02, { taper: [0.8, 0.85], c: 0.13 }).box(0.72, 0.36, 0.5, GRD, 0, 2.2, -0.28, { c: 0.08 }).box(0.46, 0.09, 0.08, '#ff3a1e', 0, 2.2, -0.55, { glow: 6, c: 0.01 }).box(0.8, 0.6, 0.42, GRD, 0, 1.75, 0.6, { c: 0.07 }).cyl(0.09, 0.12, 0.5, DK, -0.25, 2.25, 0.62, { seg: 7 }).box(0.75, 0.3, 0.6, DK, 0, 1.2, 0, { c: 0.05 }).box(0.24, 0.26, 1.7, DK, 0.62, 1.62, -0.6, { c: 0.04 }).box(0.3, 0.42, 0.55, GRD, 0.62, 1.6, -0.1, { c: 0.05 }).box(0.3, 0.7, 0.36, GR, -0.7, 1.6, -0.1, { c: 0.07 }).box(1.18, 0.1, 0.98, RED, 0, 1.96, 0.02, { c: 0.01 }); return b.geos(); },
  gruntLeg: () => new Build().box(0.26, 0.72, 0.34, GRD, 0, -0.32, 0.04, { c: 0.05 }).box(0.24, 0.62, 0.28, GR, 0, -0.86, 0.02, { c: 0.05 }).box(0.36, 0.15, 0.6, DK, 0, -1.17, -0.1, { c: 0.04 }).geos(),
  // A walking bomb on four short legs.
  houndBody: () => new Build().box(0.85, 0.62, 1.5, GRD, 0, 0.92, 0, { taper: [0.75, 0.85], c: 0.12 }).cyl(0.36, 0.36, 0.95, RED, 0, 1.25, 0.12, { rx: Math.PI / 2, seg: 12 }).ball(0.2, '#ff2a10', 0, 1.0, -0.8, { glow: 6 }).box(0.9, 0.12, 0.3, '#c9a227', 0, 1.05, 0.5, { c: 0.02 }).geos(),
  houndLeg: () => new Build().box(0.17, 0.85, 0.22, DK, 0, -0.38, 0, { c: 0.04 }).geos(),
  // A soldier of the coalition.
  manBody: () => new Build().box(0.5, 0.62, 0.32, '#6a6b4c', 0, 1.18, 0, { c: 0.07 }).ball(0.17, '#b98a68', 0, 1.62, -0.02).add(new THREE.SphereGeometry(0.22, 10, 6, 0, 6.3, 0, 1.75), '#4d533c', 0, 1.64, 0).box(0.36, 0.42, 0.22, '#4a4632', 0, 1.22, 0.24, { c: 0.05 }).box(0.09, 0.1, 1.0, '#2c241c', 0.2, 1.26, -0.38, { c: 0.02 }).box(0.13, 0.13, 0.5, '#6a6b4c', 0.24, 1.3, -0.18, { c: 0.03 }).box(0.13, 0.13, 0.46, '#6a6b4c', -0.14, 1.24, -0.26, { ry: -0.6, c: 0.03 }).box(0.52, 0.09, 0.34, '#d8742a', 0, 1.42, 0, { c: 0.01 }).geos(),
  manLeg: () => new Build().box(0.18, 0.8, 0.2, '#55543d', 0, -0.4, 0, { c: 0.04 }).box(0.19, 0.14, 0.32, '#241f1a', 0, -0.82, -0.05, { c: 0.03 }).geos(),
  // The empire's own shield: a riveted plate on wheels with a charge lashed behind it.
  ramBody: () => { const b = new Build().box(4.3, 3.1, 0.34, GR, 0, 1.95, -0.7, { c: 0.1 }).box(4.5, 0.34, 0.5, GRD, 0, 0.62, -0.72, { c: 0.05 }).box(4.5, 0.3, 0.46, GRD, 0, 3.38, -0.72, { c: 0.05 }).box(1.5, 0.2, 0.12, '#ff3a1e', 0, 2.75, -0.92, { glow: 5, c: 0.02 }).box(0.9, 0.9, 1.1, RED, 0, 1.35, 0.25, { c: 0.1 }).box(3.4, 0.24, 1.7, DK, 0, 0.72, 0.3, { c: 0.05 }); b.mirror(s => { b.box(0.3, 2.9, 0.5, GRD, s * 1.55, 1.95, -0.78, { c: 0.05 }).cyl(0.55, 0.55, 0.3, DK, s * 1.75, 0.55, 0.35, { rz: Math.PI / 2, seg: 14 }).box(0.16, 0.16, 2.2, DK, s * 1.2, 1.9, 0.3, { rx: -0.75, c: 0.03 }); for (let i = 0; i < 4; i++) b.box(0.62, 0.16, 0.08, i % 2 ? '#c9a227' : DK, s * 0.9, 1.05 + i * 0.3, -0.9, { rz: s * 0.5, c: 0.01 }); }); return b.geos(); },
  tankHull: () => { const b = new Build().box(3.6, 0.85, 5.6, GR, 0, 1.15, 0, { c: 0.18 }).box(3.4, 0.6, 1.3, GRD, 0, 1.3, -2.6, { rx: -0.5, c: 0.1 }).box(2.4, 0.4, 1.2, DK, 0, 1.6, 2.2, { c: 0.08 }); b.mirror(s => { b.box(0.85, 1.15, 6.1, DK, s * 1.95, 0.66, 0, { c: 0.28 }).box(1.0, 0.14, 6.0, GR, s * 1.95, 1.35, 0, { c: 0.04 }); for (let i = 0; i < 5; i++) b.cyl(0.42, 0.42, 0.9, GRD, s * 1.98, 0.55, -2.2 + i * 1.1, { rz: Math.PI / 2, seg: 12 }); b.box(0.2, 0.2, 0.1, '#ff5a30', s * 1.2, 1.5, -2.95, { glow: 4 }); b.box(0.34, 0.3, 0.12, '#ff8a3a', s * 0.6, 1.35, 2.85, { glow: 2.5 }); }); return b.geos(); },
  tankTurret: () => new Build().box(2.3, 0.9, 2.7, GR, 0, 0.45, 0.1, { taper: [0.78, 0.8], c: 0.2 }).box(0.8, 0.6, 0.6, GRD, 0, 0.45, -1.45, { c: 0.1 }).cyl(0.15, 0.19, 3.6, DK, 0, 0.48, -3.2, { rx: Math.PI / 2, seg: 10 }).cyl(0.25, 0.25, 0.5, DK, 0, 0.48, -4.9, { rx: Math.PI / 2, seg: 10 }).cyl(0.42, 0.45, 0.35, GRD, 0.5, 1.0, 0.4, { seg: 12 }).box(2.32, 0.12, 0.5, RED, 0, 0.6, 0.7, { c: 0.01 }).geos(),
};

export function craft(mat, glow) { // a landing craft; the ramp is a separate group
  const b = new Build(); const H = '#4c555c', H2 = '#39414a';
  b.box(8.4, 0.5, 15, H2, 0, 0.4, 0, { c: 0.1 }).box(8.4, 3.0, 0.5, H, 0, 1.9, 7.4, { c: 0.1 }).box(3.2, 2.6, 2.6, H, 0, 4.0, 6.2, { c: 0.15 }).box(2.6, 0.5, 0.1, '#ffce80', 0, 4.4, 4.86, { glow: 1.6 });
  b.mirror(s => { b.box(0.55, 3.0, 15, H, s * 4.2, 1.9, 0, { c: 0.1 }).box(0.8, 0.3, 15, H2, s * 4.2, 3.4, 0, { c: 0.05 }); for (let i = 0; i < 6; i++) b.box(0.2, 2.6, 0.3, H2, s * 4.5, 1.9, -6 + i * 2.4, { c: 0.03 }); });
  const g = b.mesh(mat, glow), ramp = new THREE.Group(); ramp.position.set(0, 0.55, -7.4);
  ramp.add(new Build().box(8, 5.2, 0.35, H, 0, 2.6, 0, { c: 0.08 }).box(7.4, 0.25, 0.5, H2, 0, 1.2, 0).box(7.4, 0.25, 0.5, H2, 0, 2.6, 0).box(7.4, 0.25, 0.5, H2, 0, 4.0, 0).mesh(mat, glow));
  g.add(ramp); g.userData.ramp = ramp; return g;
}

export function pillbox(mat, glow) {
  const g = new Build().box(9, 5.2, 6, '#75756e', 0, 2.6, 0, { taper: [0.9, 0.86], c: 0.35 }).box(9.6, 0.9, 6.6, '#5e5e58', 0, 5.4, 0, { c: 0.2 }).box(5.4, 0.8, 0.8, '#0c0d0e', 0, 3.3, 2.65, { c: 0.02 }).box(5.8, 0.24, 1.1, '#5e5e58', 0, 3.86, 2.9, { c: 0.05 }).mirror(() => { }).mesh(mat, glow);
  const gun = new THREE.Group(); gun.position.set(0, 3.3, 2.9);
  gun.add(new Build().cyl(0.12, 0.14, 2.4, DK, 0, 0, 1.2, { rx: Math.PI / 2, seg: 8 }).box(0.6, 0.6, 0.9, GRD, 0, 0, 0, { c: 0.06 }).box(0.5, 0.12, 0.1, '#ff4422', 0, 0.36, 0.45, { glow: 5 }).mesh(mat, glow));
  g.add(gun); g.userData.gun = gun; return g;
}

export function mortarPit(mat, glow) {
  const b = new Build(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.box(1.5, 0.55, 0.75, i % 2 ? '#7a6d50' : '#6d6147', Math.cos(a) * 3.7, 0.3, Math.sin(a) * 3.7, { ry: -a + Math.PI / 2, c: 0.2 }); if (i % 2) b.box(1.4, 0.5, 0.7, '#74684c', Math.cos(a) * 3.6, 0.8, Math.sin(a) * 3.6, { ry: -a + Math.PI / 2, c: 0.2 }); }
  for (const x of [-1.5, 0, 1.5]) b.cyl(0.32, 0.36, 2.6, GUN, x, 1.3, 0, { rx: 0.4, seg: 10 }).box(1.0, 0.25, 1.0, DK, x, 0.15, 0.3);
  b.box(1.4, 1.0, 1.0, RED, 1.2, 0.5, -2, { c: 0.08 }).box(1.42, 0.16, 1.02, '#c9a227', 1.2, 0.6, -2, { c: 0.01 }).box(0.2, 0.2, 0.2, '#ff4422', 0, 2.9, -2.6, { glow: 5 }).cyl(0.05, 0.05, 2.8, DK, 0, 1.4, -2.6, { seg: 5 });
  return b.mesh(mat, glow);
}

// The coastal siege walker: a gun battery on four legs. Its heat vents are the way in.
export function boss(mat, glow) {
  const root = new THREE.Group(), body = new THREE.Group(), turret = new THREE.Group(), legs = [];
  root.add(body); body.position.y = 7.2; body.add(turret); turret.position.y = 1.6;
  const h = new Build().box(8.5, 2.6, 9.5, GR, 0, 0, 0, { taper: [0.86, 0.88], c: 0.4 }).box(6.6, 1.3, 2.0, GRD, 0, -0.5, -4.8, { rx: 0.35, c: 0.2 }).cyl(2.9, 3.2, 0.7, DK, 0, 1.4, 0, { seg: 20 }).box(5, 1.6, 5, DK, 0, -1.7, 0, { c: 0.3 });
  h.mirror(s => { h.box(0.5, 1.6, 7.5, RED, s * 4.2, 0.1, 0, { c: 0.1 }); for (let i = 0; i < 4; i++) h.box(0.3, 0.3, 0.14, '#ffb060', s * (0.9 + i * 0.6), -0.1, -5.8, { glow: 2.5 }); h.cyl(0.6, 0.6, 1.8, GUN, s * 3.2, 2.2, 3.8, { seg: 12 }).cyl(0.45, 0.6, 1.2, DK, s * 3.2, 3.5, 3.8, { seg: 12 }); });
  body.add(h.mesh(mat, glow));
  const t = new Build().box(5.4, 2.4, 6.2, GR, 0, 1.0, 0.2, { taper: [0.75, 0.8], c: 0.4 }).box(2.4, 1.7, 1.6, GRD, 0, 1.0, -3.3, { c: 0.2 }).box(2.0, 0.24, 0.2, '#ff2a12', 0, 1.95, -2.75, { glow: 7 }).box(1.6, 0.9, 1.8, GRD, 0, 2.5, 0.4, { taper: [0.8, 0.8], c: 0.15 }).cyl(0.05, 0.08, 4, DK, 1.6, 4, 1.4, { seg: 5 });
  t.mirror(s => t.box(1.1, 1.3, 2.4, GRD, s * 3.1, 1.1, 0.2, { c: 0.15 }).cyl(0.16, 0.16, 2.2, DK, s * 3.1, 1.1, -1.9, { rx: Math.PI / 2 }).cyl(0.16, 0.16, 2.2, DK, s * 3.4, 1.1, -1.9, { rx: Math.PI / 2 }));
  turret.add(t.mesh(mat, glow));
  const gun = new THREE.Group(); gun.position.set(0, 1.0, -3.6); turret.add(gun);
  const gb = new Build().cyl(0.62, 0.85, 9, GUN, 0, 0, -4.4, { rx: Math.PI / 2, seg: 16 }).cyl(0.95, 0.95, 1.4, DK, 0, 0, -8.7, { rx: Math.PI / 2, seg: 16 }); for (let i = 0; i < 4; i++) gb.cyl(0.95, 0.95, 0.3, GRD, 0, 0, -1.6 - i * 0.9, { rx: Math.PI / 2, seg: 16 });
  gun.add(gb.mesh(mat, glow));
  const maw = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000 })); maw.position.z = -9.2; gun.add(maw);
  const vents = [];
  for (const s of [-1, 1]) {
    const v = new THREE.Group(); v.position.set(s * 2.45, 2.0, 0.9); v.rotation.z = -s * 0.32;
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 2.6), new THREE.MeshBasicMaterial({ color: 0x100804 })); v.add(core);
    const flap = new THREE.Group(); flap.position.set(s * 0.3, 0.75, 0); flap.add(new Build().box(0.24, 1.5, 3.0, GRD, 0, -0.75, 0, { c: 0.07 }).mesh(mat, glow)); v.add(flap);
    turret.add(v); vents.push({ core, flap, s });
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(sx * 3.9, -0.4, sz * 3.2); hip.rotation.order = 'YXZ';
    const L1 = 5.2, L2 = 7.8; knee.position.x = L1;
    hip.add(new Build().ball(1.15, GUN, 0, 0, 0, { det: 2 }).box(L1, 1.35, 1.5, GR, L1 / 2, 0.1, 0, { c: 0.25 }).box(L1 * 0.6, 0.35, 1.7, RED, L1 / 2, 0.75, 0, { c: 0.08 }).cyl(0.2, 0.2, L1 * 0.8, ST, L1 / 2, -0.75, 0, { rz: Math.PI / 2 }).mesh(mat, glow));
    knee.add(new Build().cyl(0.95, 0.95, 1.7, GUN, 0, 0, 0, { rx: Math.PI / 2, seg: 14 }).box(L2, 1.1, 1.25, GRD, L2 / 2, 0, 0, { c: 0.2 }).box(L2 * 0.5, 1.4, 1.5, GR, L2 * 0.42, 0.1, 0, { c: 0.2 }).ball(0.9, DK, L2 - 0.1, 0, 0).mesh(mat, glow));
    const foot = new THREE.Group(); foot.add(new Build().cyl(1.5, 2.0, 0.8, DK, 0, 0.4, 0, { seg: 8 }).cyl(0.7, 1.2, 1.0, GRD, 0, 1.1, 0, { seg: 8 }).mesh(mat, glow));
    hip.add(knee); body.add(hip); root.add(foot);
    legs.push({ hip, knee, foot, sx, sz, L1, L2, fx: 0, fz: 0, tx: 0, tz: 0, t: 1, lift: 0 });
  }
  return { root, body, turret, gun, maw, vents, legs };
}

// The breaching shield: three heavy plates that unfold, a ram spine, and slits on the inside that show the pressure.
export function shield(mat, glow) {
  const root = new THREE.Group(), heat = { value: 0 }, wings = [], slits = [];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, 64, 64); cx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { const x = 12 + Math.random() * 40, y = 12 + Math.random() * 40, r = 6 + Math.random() * 14, g = cx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(120,120,120,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = g; cx.fillRect(0, 0, 64, 64); }
  const hm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const plate = (w, h, x) => { const b = new Build().box(w, h, 0.3, OL, x, 0, 0, { c: 0.12 }).box(w * 0.86, 0.2, 0.16, ORG, x, h * 0.36, -0.19, { c: 0.02 }).box(w * 0.86, 0.2, 0.16, ORG, x, -h * 0.36, -0.19, { c: 0.02 }).box(w * 0.7, h * 0.5, 0.14, OLD, x, 0, -0.2, { c: 0.05 }).box(w * 0.8, h * 0.8, 0.12, DK, x, 0, 0.2, { c: 0.04 }); const g = b.mesh(mat, glow); const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.96), hm); face.position.set(x, 0, -0.3); face.rotation.y = Math.PI; g.add(face); return g; };
  const c = plate(1.9, 4.5, 0); c.add(new Build().box(0.42, 4.7, 0.5, ST, 0, 0, -0.28, { c: 0.14 }).box(0.8, 0.9, 0.7, GUN, 0, 0.1, 0.45, { c: 0.1 }).mesh(mat, glow)); root.add(c);
  const sm = []; for (let i = 0; i < 10; i++) { const m = new THREE.MeshBasicMaterial({ color: 0x0a0806 }); sm.push(m); const s = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.2, 0.05), m); s.position.set(0, -1.75 + i * 0.39, 0.29); c.add(s); slits.push(s); }
  for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.95, 0, 0); w.add(plate(1.95, 4.0, s * 0.98)); for (let i = 0; i < 10; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.05), sm[i]); k.position.set(s * 1.8, -1.6 + i * 0.355, 0.29); w.add(k); } root.add(w); wings.push({ w, s }); }
  return { root, wings, hm, sm, heat };
}
