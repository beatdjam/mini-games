// Light, smoke, sparks, debris and rain. Everything is instanced; nothing here changes the rules of the fight.
import * as THREE from 'three';
import { groundY } from './world.js';
import { R, clamp, rr } from './util.js';

const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const im = x.createImageData(128, 128); const blobs = Array.from({ length: 16 }, () => [64 + (R() - 0.5) * 56, 64 + (R() - 0.5) * 56, 14 + R() * 22]);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { let v = 0; for (const b of blobs) { const d = Math.hypot(i - b[0], j - b[1]) / b[2]; if (d < 1) v += (1 - d) * (1 - d) * 0.7; } const e = clamp(1 - Math.hypot(i - 64, j - 64) / 62, 0, 1); const a = clamp(v, 0, 1) * Math.min(1, e * 2.4), k = (j * 128 + i) * 4, l = 150 + 105 * clamp(v * 0.8 + (64 - j) / 160, 0, 1); im.data[k] = im.data[k + 1] = im.data[k + 2] = l; im.data[k + 3] = a * 255; }
  x.putImageData(im, 0, 0); return new THREE.CanvasTexture(c); })();

function quads(cap, additive) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.attributes.position = b.attributes.position; g.attributes.uv = b.attributes.uv;
  const A = new Float32Array(cap * 4), C = new Float32Array(cap * 4), D = new Float32Array(cap); const a = new THREE.InstancedBufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage), c = new THREE.InstancedBufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage), d = new THREE.InstancedBufferAttribute(D, 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA', a); g.setAttribute('iC', c); g.setAttribute('iR', d); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: puffTex }, fog: { value: new THREE.Color() } },
    vertexShader: 'attribute vec4 iA,iC;attribute float iR;varying vec2 vU;varying vec4 vC;varying float vD;void main(){vU=uv;vC=iC;vec4 m=modelViewMatrix*vec4(iA.xyz,1.);float s=sin(iR),c=cos(iR);m.xy+=mat2(c,s,-s,c)*position.xy*iA.w;vD=-m.z;gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform sampler2D t;uniform vec3 fog;varying vec2 vU;varying vec4 vC;varying float vD;void main(){vec4 k=texture2D(t,vU);float a=k.a*vC.a*smoothstep(.6,4.,vD);if(a<.004)discard;vec3 c=vC.rgb*k.rgb;${additive ? 'gl_FragColor=vec4(c*a,1.);' : 'c=mix(c,fog,1.-exp(-vD*vD*.00009));gl_FragColor=vec4(c,a);'}}` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = additive ? 6 : 5; return { mesh, A, C, D, a, c, d, cap, list: [] };
}
function streaks(cap) { // camera-facing ribbons for tracers and sparks
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.attributes.position = b.attributes.position; g.attributes.uv = b.attributes.uv;
  const A = new Float32Array(cap * 4), B = new Float32Array(cap * 3), C = new Float32Array(cap * 3); const a = new THREE.InstancedBufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage), bb = new THREE.InstancedBufferAttribute(B, 3).setUsage(THREE.DynamicDrawUsage), c = new THREE.InstancedBufferAttribute(C, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA', a); g.setAttribute('iB', bb); g.setAttribute('iC', c); g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'attribute vec4 iA;attribute vec3 iB,iC;varying vec2 vU;varying vec3 vC;void main(){vU=uv;vC=iC;vec4 h=modelViewMatrix*vec4(iA.xyz,1.),t=modelViewMatrix*vec4(iA.xyz-iB,1.);vec4 p=mix(t,h,uv.y);vec3 ax=normalize(h.xyz-t.xyz+vec3(0,0,1e-4));vec3 sd=normalize(cross(ax,normalize(p.xyz)));p.xyz+=sd*position.x*iA.w;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 vU;varying vec3 vC;void main(){float e=1.-abs(vU.x*2.-1.);gl_FragColor=vec4(vC*e*e*vU.y,1.);}' }));
  mesh.frustumCulled = false; mesh.renderOrder = 7; return { mesh, A, B, C, a, b: bb, c, n: 0, cap };
}

export function makeFx(scene, mats, quality = 1) {
  const F = { shake: 0, kick: 0, wind: 2.2, fog: new THREE.Color() };
  const add = quads(700, true), smo = quads(900, false), str = streaks(1100); scene.add(add.mesh, smo.mesh, str.mesh);
  const sparks = [], debris = [];
  const dm = new THREE.InstancedMesh((() => { const g = new THREE.IcosahedronGeometry(0.6, 0), a = g.attributes.position, m = new Map(); for (let i = 0; i < a.count; i++) { const k = [a.getX(i), a.getY(i), a.getZ(i)].map(v => v.toFixed(2)).join(); if (!m.has(k)) m.set(k, rr(0.55, 1.35)); const s = m.get(k); a.setXYZ(i, a.getX(i) * s * 1.25, a.getY(i) * s * 0.65, a.getZ(i) * s); } g.computeVertexNormals(); return g; })(), mats.conc2, 260); dm.count = 0; dm.castShadow = true; dm.frustumCulled = false; scene.add(dm);
  const lights = Array.from({ length: 5 }, () => { const l = new THREE.PointLight(0xffa050, 0, 38, 2); scene.add(l); return { l, t: 0, d: 1, i: 0 }; });
  const scorch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: puffTex, color: 0x050505, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 70); scorch.count = 0; scorch.frustumCulled = false; scene.add(scorch); let sc = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  const P = (sys, o) => { if (sys.list.length >= sys.cap) sys.list.shift(); sys.list.push(o); };
  F.fire = (x, y, z, s, o = {}) => P(add, { x, y, z, vx: rr(-1, 1) * s * (o.sp ?? 1), vy: (o.vy ?? 1.6) * rr(0.4, 1.2) * s, vz: rr(-1, 1) * s * (o.sp ?? 1), s0: s * 0.7, s1: s * 1.9, r: R() * 6, vr: rr(-1, 1), t: 0, l: o.l ?? rr(0.28, 0.6), c: o.c || [5, 2.1, 0.55], a: o.a ?? 0.8, drag: 2.5 });
  F.smoke = (x, y, z, s, o = {}) => P(smo, { x, y, z, vx: rr(-1, 1) * (o.sp ?? 1.4) + (o.vx || 0), vy: (o.vy ?? 1.8) * rr(0.5, 1.2), vz: rr(-1, 1) * (o.sp ?? 1.4) + (o.vz || 0), s0: s, s1: s * (o.g ?? 3), r: R() * 6, vr: rr(-0.5, 0.5), t: 0, l: o.l ?? rr(1.6, 3.4), c: o.c || [0.055, 0.056, 0.06], a: o.a ?? 0.6, drag: 1.1, wind: 1 });
  F.spark = (x, y, z, vx, vy, vz, o = {}) => { if (sparks.length > 520) sparks.shift(); sparks.push({ x, y, z, vx, vy, vz, t: 0, l: o.l ?? rr(0.25, 0.7), w: o.w ?? 0.06, c: o.c || [6, 3, 0.9], g: o.g ?? 16 }); };
  F.light = (x, y, z, i, d = 0.25, c = 0xffa050) => { const l = lights.reduce((a, b) => (a.i * (1 - a.t / a.d) < b.i * (1 - b.t / b.d) ? a : b)); l.l.position.set(x, y, z); l.l.color.set(c); l.i = i; l.d = d; l.t = 0; };
  F.chunk = (x, y, z, s, vx, vy, vz, c = 0) => { if (debris.length > 255) debris.shift(); debris.push({ x, y, z, vx, vy, vz, s, rx: R() * 6, ry: R() * 6, w: rr(-9, 9), t: 0, l: rr(5, 9), c }); };
  F.scorch = (x, z, s) => { const i = sc++ % 70; m4.compose(v.set(x, groundY(x, z) + 0.07, z), q.setFromEuler(e.set(0, R() * 6, 0)), s3.set(s, 1, s)); scorch.setMatrixAt(i, m4); scorch.count = Math.min(70, sc); scorch.instanceMatrix.needsUpdate = true; };
  F.boom = (x, y, z, s, o = {}) => {
    const n = quality; F.light(x, y + 1.4 * s, z, 7 * s * (o.dim || 1), 0.32 + s * 0.1);
    P(add, { x, y: y + s * 0.5, z, vx: 0, vy: 0, vz: 0, s0: s * 3.4, s1: s * 5.4, r: R() * 6, vr: 0, t: 0, l: 0.11, c: [9, 6, 3], a: o.dim || 1, drag: 0 });
    for (let i = 0; i < 9 * n; i++) F.fire(x + rr(-0.5, 0.5) * s, y + rr(0, 0.8) * s, z + rr(-0.5, 0.5) * s, s * rr(0.7, 1.3), { sp: 3, vy: 3.2 });
    for (let i = 0; i < 9 * n; i++) F.smoke(x + rr(-0.8, 0.8) * s, y + rr(0.2, 1.4) * s, z + rr(-0.8, 0.8) * s, s * rr(0.9, 1.5), { sp: 2.6 * s, vy: 3 * s, l: rr(1.4, 3.2), c: o.dust ? [0.13, 0.115, 0.095] : [0.05, 0.05, 0.054] });
    for (let i = 0; i < 22 * n; i++) { const a = R() * 6.28, u = rr(6, 22) * Math.sqrt(s); F.spark(x, y + 0.4, z, Math.cos(a) * u, rr(3, 18) * Math.sqrt(s), Math.sin(a) * u, { w: 0.08 }); }
    for (let i = 0; i < (o.chunks ?? 6) * n; i++) { const a = R() * 6.28, u = rr(3, 11) * Math.sqrt(s); F.chunk(x, y + 0.5, z, rr(0.12, 0.42) * Math.sqrt(s), Math.cos(a) * u, rr(5, 13), Math.sin(a) * u, o.metal ? 1 : 0); }
    if (!o.air) F.scorch(x, z, s * 4.2); F.shake = Math.max(F.shake, o.shake ?? 0);
  };
  F.dust = (x, z, s, o = {}) => F.smoke(x, groundY(x, z) + 0.3, z, s, { c: [0.12, 0.105, 0.085], a: 0.34, l: rr(0.6, 1.3), vy: 0.8, g: 3.4, ...o });
  F.ring = (x, z, s, c = [0.14, 0.12, 0.1]) => { for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, u = s * rr(5, 8); F.smoke(x + Math.cos(a), groundY(x, z) + 0.4, z + Math.sin(a), s * 0.9, { vx: Math.cos(a) * u, vz: Math.sin(a) * u, sp: 0.4, vy: 0.6, l: rr(0.6, 1.2), c, a: 0.42 }); } };

  // rain follows the camera; the drops live entirely in the vertex shader
  const rn = Math.floor(1500 * quality), rg = new THREE.InstancedBufferGeometry(), rb = new THREE.PlaneGeometry(1, 1); rg.index = rb.index; rg.attributes.position = rb.attributes.position; rg.attributes.uv = rb.attributes.uv; const ra = new Float32Array(rn * 3); for (let i = 0; i < rn * 3; i++) ra[i] = R(); rg.setAttribute('iS', new THREE.InstancedBufferAttribute(ra, 3)); rg.instanceCount = rn;
  const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uK: { value: 1 } }, vertexShader: 'attribute vec3 iS;uniform float uT;uniform vec3 uC;varying float vA;varying vec2 vU;void main(){vU=uv;vec3 b=vec3(46.,26.,46.);vec3 p=iS*b;p.y-=uT*(26.+iS.x*10.);p.x+=uT*5.;p=mod(p-uC,b)-b*.5+uC;vec4 h=modelViewMatrix*vec4(p,1.),t=modelViewMatrix*vec4(p+vec3(-.16,.95,0.),1.);vec4 m=mix(h,t,uv.y);m.x+=position.x*.018;vA=smoothstep(1.5,6.,-m.z);gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform float uK;varying float vA;varying vec2 vU;void main(){gl_FragColor=vec4(vec3(.34,.4,.46)*.42*vA*uK*sin(vU.y*3.14),1.);}' });
  const rain = new THREE.Mesh(rg, rm); rain.frustumCulled = false; rain.renderOrder = 8; scene.add(rain); F.rain = rm.uniforms.uK;

  F.tracer = (x, y, z, dx, dy, dz, w, c) => { if (str.n >= str.cap) return; const i = str.n++; str.A.set([x, y, z, w], i * 4); str.B.set([dx, dy, dz], i * 3); str.C.set(c, i * 3); };
  const flow = (sys, dt) => { const L = sys.list; let n = 0; for (let i = 0; i < L.length; i++) { const p = L[i]; p.t += dt; if (p.t >= p.l) continue; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; if (p.wind) p.x += F.wind * dt * Math.min(1, p.t); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt; const u = p.t / p.l, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u)), a = p.a * (sys === add ? (1 - u) * (1 - u) : Math.min(1, u * 7) * (1 - u)); sys.A.set([p.x, p.y, p.z, s], n * 4); const f = sys === add ? 1 - u * 0.75 : 1; sys.C.set([p.c[0], p.c[1] * f, p.c[2] * f, a], n * 4); sys.D[n] = p.r; L[n++] = p; } L.length = n; sys.mesh.geometry.instanceCount = n; sys.a.needsUpdate = sys.c.needsUpdate = sys.d.needsUpdate = true; };
  F.update = (dt, t, cam) => {
    smo.mesh.material.uniforms.fog.value.copy(F.fog); flow(add, dt); flow(smo, dt);
    let n = 0; for (const p of sparks) { p.t += dt; if (p.t > p.l) continue; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const gy = groundY(p.x, p.z); if (p.y < gy) { p.y = gy; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; } const k = 1 - p.t / p.l; F.tracer(p.x, p.y, p.z, p.vx * 0.035, p.vy * 0.035, p.vz * 0.035, p.w, [p.c[0] * k, p.c[1] * k, p.c[2] * k]); sparks[n++] = p; } sparks.length = n;
    n = 0; for (const p of debris) { p.t += dt; if (p.t > p.l) continue; p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const gy = groundY(p.x, p.z) + p.s * 0.3; if (p.y < gy) { p.y = gy; p.vy = p.vy < -3 ? -p.vy * 0.3 : 0; p.vx *= 0.6; p.vz *= 0.6; p.w *= 0.5; } p.rx += p.w * dt; const k = p.s * Math.min(1, (p.l - p.t) * 1.5); m4.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rx, p.ry, p.rx * 0.6)), s3.set(k * (0.7 + p.ry * 0.1), k * (1.2 - p.ry * 0.08), k)); dm.setMatrixAt(n, m4); debris[n++] = p; } debris.length = n; dm.count = n; dm.instanceMatrix.needsUpdate = true;
    for (const l of lights) { l.t += dt; l.l.intensity = l.t < l.d ? l.i * (1 - l.t / l.d) : 0; }
    rm.uniforms.uT.value = t; rm.uniforms.uC.value.copy(cam.position); F.shake *= Math.exp(-5.5 * dt); F.kick *= Math.exp(-12 * dt);
  };
  F.flush = () => { str.mesh.geometry.instanceCount = str.n; str.a.needsUpdate = str.b.needsUpdate = str.c.needsUpdate = true; str.n = 0; };
  return F;
}
