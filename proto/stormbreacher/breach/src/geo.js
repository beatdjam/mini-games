// A parts builder: chamfered boxes and cylinders with vertex colours, merged into one solid and one glowing geometry.
import * as THREE from 'three';

export const NOISE_GLSL = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){return n3(p)*.55+n3(p*2.1+5.)*.3+n3(p*4.4+9.)*.15;}`;

function chamfer(w, h, d, c) {
  c = Math.min(c, w * 0.45, h * 0.45, d * 0.45);
  const V = (ax, sx, sy, sz) => ax === 0 ? [sx * w / 2, sy * (h / 2 - c), sz * (d / 2 - c)] : ax === 1 ? [sx * (w / 2 - c), sy * h / 2, sz * (d / 2 - c)] : [sx * (w / 2 - c), sy * (h / 2 - c), sz * d / 2];
  const out = [];
  const tri = (a, b, e) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = n[0] * (a[0] + b[0] + e[0]) + n[1] * (a[1] + b[1] + e[1]) + n[2] * (a[2] + b[2] + e[2]);
    if (m >= 0) out.push(...a, ...b, ...e); else out.push(...a, ...e, ...b);
  };
  const quad = (a, b, e, f) => { tri(a, b, e); tri(a, e, f); };
  for (const s of [-1, 1]) {
    quad(V(0, s, -1, -1), V(0, s, 1, -1), V(0, s, 1, 1), V(0, s, -1, 1));
    quad(V(1, -1, s, -1), V(1, 1, s, -1), V(1, 1, s, 1), V(1, -1, s, 1));
    quad(V(2, -1, -1, s), V(2, 1, -1, s), V(2, 1, 1, s), V(2, -1, 1, s));
    for (const t of [-1, 1]) {
      quad(V(0, s, t, -1), V(0, s, t, 1), V(1, s, t, 1), V(1, s, t, -1));
      quad(V(0, s, -1, t), V(0, s, 1, t), V(2, s, 1, t), V(2, s, -1, t));
      quad(V(1, -1, s, t), V(1, 1, s, t), V(2, 1, s, t), V(2, -1, s, t));
      for (const u of [-1, 1]) tri(V(0, s, t, u), V(1, s, t, u), V(2, s, t, u));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);

export class Build {
  constructor() { this.s = { p: [], c: [] }; this.g = { p: [], c: [] }; this.off = [0, 0, 0]; }
  at(x, y, z) { this.off = [x, y, z]; return this; }
  add(geo, color, x, y, z, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.taper) { // narrows towards +y: [scale x, scale z]
      g.computeBoundingBox(); const b = g.boundingBox, a = g.attributes.position;
      for (let i = 0; i < a.count; i++) { const t = (a.getY(i) - b.min.y) / (b.max.y - b.min.y); a.setX(i, a.getX(i) * (1 + (o.taper[0] - 1) * t)); a.setZ(i, a.getZ(i) * (1 + (o.taper[1] - 1) * t) + (o.taper[2] || 0) * t); }
    }
    E.set(o.rx || 0, o.ry || 0, o.rz || 0); Q.setFromEuler(E); P.set(x + this.off[0], y + this.off[1], z + this.off[2]);
    M.compose(P, Q, S); g.applyMatrix4(M);
    const col = new THREE.Color(color).convertSRGBToLinear(), k = o.glow || 1, t = o.glow ? this.g : this.s, a = g.attributes.position.array;
    for (let i = 0; i < a.length; i++) t.p.push(a[i]);
    for (let i = 0; i < a.length / 3; i++) t.c.push(col.r * k, col.g * k, col.b * k);
    return this;
  }
  box(w, h, d, color, x, y, z, o = {}) { return this.add(chamfer(w, h, d, o.c ?? Math.min(w, h, d) * 0.14), color, x, y, z, o); }
  cyl(r1, r2, h, color, x, y, z, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r2, h, o.seg || 10), color, x, y, z, o); }
  ball(r, color, x, y, z, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.det ?? 1), color, x, y, z, o); }
  mirror(fn) { fn(-1); fn(1); return this; }
  static geo(t) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(t.c, 3)); g.computeVertexNormals(); return g; }
  geos() { return { solid: this.s.p.length ? Build.geo(this.s) : null, glow: this.g.p.length ? Build.geo(this.g) : null }; }
  mesh(mat, glowMat, shadow = true) {
    const o = new THREE.Group(), g = this.geos();
    if (g.solid) { const m = new THREE.Mesh(g.solid, mat); m.castShadow = shadow; m.receiveShadow = true; o.add(m); }
    if (g.glow) o.add(new THREE.Mesh(g.glow, glowMat));
    return o;
  }
}

// Painted steel: chipped, streaked by rain and dirty near the ground. `flash` whitens it on a hit.
export function steel(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0.55, envMapIntensity: o.env ?? 1 });
  m.userData.flash = { value: 0 };
  m.onBeforeCompile = s => {
    s.uniforms.uFlash = m.userData.flash;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;uniform float uFlash;' + NOISE_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gr=f3(vOP*${(o.scale ?? 1.6).toFixed(2)}+2.); float st=n3(vec3(vOP.x*5.,vOP.y*.7,vOP.z*5.));
        float chip=smoothstep(.87,.9,n3(vOP*15.)*.72+n3(vOP*3.1+7.)*.36);
        diffuseColor.rgb*=mix(.55,1.18,gr)*mix(.8,1.05,st);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.1,.06),smoothstep(.62,.85,gr)*.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.35,.36),chip*${(o.chip ?? 0.6).toFixed(2)});`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(gr-.5)*.5-chip*.15,.12,1.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.85,.7)*uFlash;');
  };
  return m;
}
