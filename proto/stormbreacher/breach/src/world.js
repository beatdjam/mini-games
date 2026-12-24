// The battlefield: wet ground that also carries every warning mark, the sea, the sky, the walls and the fortress.
import * as THREE from 'three';
import { Build, NOISE_GLSL } from './geo.js';
import { boss as gunBattery } from './models.js';
import { clamp, fbm, lerp, noise, rng, smooth } from './util.js';

export const HALF = 25, GATE_Z = -236;
const seed = rng(11), craters = [];
const craters2 = []; { const s2 = rng(31); for (let i = 0; i < 26; i++) { const a = (s2() - 0.5) * 2.6, d = 17 + s2() * 34; craters2.push([Math.sin(a) * d, -Math.cos(a) * d, 1.8 + s2() * 3, 0.3 + s2() * 0.5]); } }
for (let i = 0; i < 46; i++) craters.push([(seed() - 0.5) * 60, -8 - seed() * 220, 2 + seed() * 3.4, 0.35 + seed() * 0.6]);

export function groundY(x, z) {
  if (z < -450) { const zz = z + 620; let y = (fbm(x * 0.06 + 40, zz * 0.06) - 0.5) * 1.5 * smooth(9, 20, Math.hypot(x, zz)) + (fbm(x * 0.33, zz * 0.33) - 0.5) * 0.2; for (const c of craters2) { const d = Math.hypot(x - c[0], zz - c[1]) / c[2]; if (d < 1.4) y += d < 1 ? -c[3] * (1 - d * d) : c[3] * 0.3 * Math.sin((d - 1) * 7.85); } const e = Math.max(Math.abs(x) - 36, -zz - 58, zz - 24); if (e > 0) y += Math.min(e * 0.35, 6) * (0.6 + noise(x * 0.1, zz * 0.1)); return y; }
  let y = z > -14 ? lerp(0, -2.6, smooth(-14, 22, z)) : 0;
  y += (fbm(x * 0.07 + 9, z * 0.07) - 0.5) * 1.1 + (fbm(x * 0.35, z * 0.35) - 0.5) * 0.22;
  for (const c of craters) { const dx = x - c[0], dz = z - c[1], d = Math.sqrt(dx * dx + dz * dz) / c[2]; if (d < 1.5) y += d < 1 ? -c[3] * (1 - d * d) : c[3] * 0.32 * Math.sin((d - 1) * 6.283); }
  const e = Math.abs(x) - HALF - 3; if (e > 0) y += Math.min(e * 0.55, 9) * (0.7 + noise(x * 0.2, z * 0.12) * 0.7);
  return y;
}

// Where feet stand: the landing craft's deck and ramp carry them down to the sand.
export function footY(x, z) { const g = groundY(x, z); return Math.abs(x) < 4 && z > -0.8 ? Math.max(g, z > 4.6 ? -0.42 : lerp(groundY(x, -0.8), -0.42, (z + 0.8) / 5.4)) : g; }

export const U = { time: { value: 0 }, zones: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0)) }, beam: { value: new THREE.Vector4(0, 0, 0, 1) }, beamP: { value: new THREE.Vector4(0, 0, 0, 0) }, held: { value: 40 }, dawn: { value: 0 }, flash: { value: 0 } };

export function makeWorld(scene, mats) {
  const W = { walls: [], solids: [], animated: [], mats };
  // ground
  const g = new THREE.PlaneGeometry(150, 310, 150, 310); g.rotateX(-Math.PI / 2); g.translate(0, 0, -120);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, envMapIntensity: 0.55 });
  gm.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uT: U.time, uZ: U.zones, uB: U.beam, uBP: U.beamP, uHeld: U.held });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uT,uHeld;uniform vec4 uZ[10];uniform vec4 uB,uBP;' + NOISE_GLSL)
      .replace('#include <color_fragment>', `
        float a1=f3(vW*vec3(.16,.1,.16)),a2=f3(vW*vec3(1.1,.4,1.1)+4.),inland=smoothstep(-50.,-100.,vW.z);
        vec3 sand=mix(vec3(.052,.043,.031),vec3(.115,.095,.066),a2),mud=mix(vec3(.026,.021,.016),vec3(.07,.057,.043),a2);
        vec3 gc=mix(sand,mud,clamp(inland+(a1-.5)*1.5,0.,1.)); gc=mix(gc,vec3(.085,.085,.082)*(.7+a2*.6),smoothstep(-205.,-216.,vW.z)*step(-450.,vW.z)*.85);
        float wet=smoothstep(.5,.6,a1+(.5-a2)*.16)*(1.-smoothstep(.6,2.5,vW.y)); wet=max(wet,smoothstep(-.35,-.9,vW.y));
        gc*=mix(1.,.5,wet); diffuseColor.rgb=gc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.82+a2*.15,.13,wet);')
      .replace('#include <normal_fragment_maps>', `
        vec3 q=vW*vec3(1.7,1.7,1.7);float n0=f3(q);float nx=f3(q+vec3(.12,0,0)),nz=f3(q+vec3(0,0,.12));
        float rip=(n3(vec3(vW.xz*5.,uT*5.))-.5)*.12*wet;
        vec3 bn=vec3((n0-nx)*3.2*(1.-wet)+rip,1.,(n0-nz)*3.2*(1.-wet)+rip);
        normal=normalize(normal+(viewMatrix*vec4(bn.x,0.,bn.z,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        for(int i=0;i<10;i++){ vec4 z=uZ[i]; if(z.z>0.){ float d=length(vW.xz-z.xy)/z.z; if(d<1.03){ float ring=smoothstep(.9,.97,d)*(1.-smoothstep(.99,1.03,d)); float fill=step(d,z.w);
          float hatch=step(.5,fract((vW.x+vW.z)*.55)); totalEmissiveRadiance+=vec3(1.5,.22,.05)*(ring*2.4+fill*(.22+.2*hatch)+.06); } } }
        if(uBP.x>0.){ vec2 r=vW.xz-uB.xy; float al=dot(r,uB.zw),ac=abs(dot(r,vec2(-uB.w,uB.z))); if(al>0.&&ac<uBP.y){ float e=smoothstep(uBP.y*.86,uBP.y,ac); totalEmissiveRadiance+=vec3(2.,.16,.05)*(e*1.6+.12+.5*step(ac,uBP.y*uBP.z))*(.7+.3*sin(uT*30.)); } }
        float hl=abs(vW.z-uHeld); if(abs(vW.x)<${HALF}.){ totalEmissiveRadiance+=vec3(.12,.5,.42)*smoothstep(.22,.0,hl)*step(.35,fract(vW.x*.25))*1.6; }`);
  };
  const ground = new THREE.Mesh(g, gm); ground.receiveShadow = true; scene.add(ground);
  const g2 = new THREE.PlaneGeometry(190, 170, 160, 144); g2.rotateX(-Math.PI / 2); g2.translate(0, 0, -640); { const q = g2.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, groundY(q.getX(i), q.getZ(i))); g2.computeVertexNormals(); } const ground2 = new THREE.Mesh(g2, gm); ground2.receiveShadow = true; scene.add(ground2);

  // sea
  const sg = new THREE.PlaneGeometry(420, 260, 130, 90); sg.rotateX(-Math.PI / 2); sg.translate(0, 0, 134);
  const sea = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: { uT: U.time, uFog: { value: new THREE.Color() }, uDawn: U.dawn, uFl: U.flash }, transparent: false,
    vertexShader: `uniform float uT;varying vec3 vW;varying float vH;void main(){vec3 p=position;float a=smoothstep(4.,60.,p.z);float h=sin(p.x*.09+uT*1.1)*.5+sin(p.z*.13-uT*1.6+p.x*.05)*.8+sin(p.x*.23+p.z*.19-uT*2.1)*.35;p.y=-1.25+h*(.22+a*1.1);vH=h;vW=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float uT,uDawn,uFl;uniform vec3 uFog;varying vec3 vW;varying float vH;${NOISE_GLSL}
      void main(){float n=f3(vec3(vW.x*.5,uT*.4,vW.z*.5));float foam=smoothstep(.95,1.5,vH+n*.7)*.5+smoothstep(17.,5.,vW.z+n*7.+sin(uT*.8)*2.)*smoothstep(.42,.62,n);
      vec3 c=mix(vec3(.012,.022,.03),vec3(.05,.08,.1),n*.8+vH*.2);c+=vec3(.5,.28,.1)*uDawn*pow(n,3.)*1.6;c=mix(c,vec3(.32,.37,.4)*(.6+uDawn),clamp(foam,0.,1.));c+=uFl*.08;
      float d=length(vW-cameraPosition);c=mix(c,uFog,1.-exp(-d*d*.00009));gl_FragColor=vec4(c,1.);}` }));
  scene.add(sea); W.sea = sea;

  // sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: U.time, uDawn: U.dawn, uFl: U.flash, uFog: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uT,uDawn,uFl;uniform vec3 uFog;varying vec3 vD;${NOISE_GLSL}
      void main(){vec3 d=normalize(vD);float h=max(d.y,0.);vec2 q=d.xz/(h+.16);float c=f3(vec3(q*.9+vec2(uT*.03,uT*.012),uT*.02));float c2=f3(vec3(q*2.4-vec2(uT*.05,0.),3.));
      vec3 hi=mix(vec3(.018,.026,.04),vec3(.12,.2,.34),uDawn),lo=uFog;vec3 s=mix(lo,hi,smoothstep(0.,.5,h));
      float cl=smoothstep(.38,.72,c*.75+c2*.35)*(1.-uDawn*.55);vec3 cc=mix(vec3(.035,.043,.055),vec3(.1,.115,.135),c2);cc=mix(cc,vec3(.95,.5,.24)*(.4+c2),uDawn*(1.-h)*.9);s=mix(s,cc,cl*smoothstep(.0,.12,h));
      s+=uFl*vec3(.55,.65,.85)*(cl*.7+.12);
      float sun=max(dot(d,normalize(vec3(.12,.085,-1.))),0.);s+=uDawn*(vec3(1.4,.62,.2)*pow(sun,9.)*.42+vec3(3.,1.7,.8)*pow(sun,900.)*2.4);
      gl_FragColor=vec4(s,1.);}` }));
  sky.renderOrder = -10; scene.add(sky); W.sky = sky;

  const { steelMat: st, conc, glow } = mats;
  const put = (mesh, x, z, y = groundY(x, z), ry = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; scene.add(mesh); return mesh; };
  const r = rng(5);

  // beach obstacles: iron hedgehogs, posts, boat wrecks
  const hh = new Build(); for (const [a, b] of [[0.6, 0.8], [-0.7, 2.3], [0.75, 4.1]]) hh.box(0.34, 4.4, 0.34, '#4b3a30', 0, 1.1, 0, { rx: a, ry: b, c: 0.03 });
  const hg = hh.geos().solid, hedge = new THREE.InstancedMesh(hg, st, 40); hedge.castShadow = hedge.receiveShadow = true; let n = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * 48, z = i < 26 ? -10 - r() * 62 : -176 - r() * 40; if (Math.abs(x) < 5 && z > -20) continue; m4.compose(new THREE.Vector3(x, groundY(x, z) - 0.15, z), q.setFromAxisAngle(up, r() * 6), new THREE.Vector3(1, 1, 1)); hedge.setMatrixAt(n++, m4); W.solids.push({ x, z, r: 1.1, h: 2 }); }
  hedge.count = n; scene.add(hedge);
  const post = new Build().box(0.4, 4, 0.4, '#3c2f25', 0, 1.6, 0, { rx: 0.16, c: 0.04 }).geos().solid, posts = new THREE.InstancedMesh(post, st, 46); posts.castShadow = true;
  for (let i = 0; i < 46; i++) { const x = -44 + (i % 23) * 4 + r(), z = 1 - Math.floor(i / 23) * 5 + r() * 2; m4.compose(new THREE.Vector3(x, groundY(x, z) - (Math.abs(x) < 5 ? 9 : 0), z), q.setFromAxisAngle(up, r() - 0.5), new THREE.Vector3(1, 1, 1)); posts.setMatrixAt(i, m4); } scene.add(posts);

  // ruins and crates between the lines
  const ruin = (x, z, ry, k) => { const b = new Build(), c = '#6b6258', c2 = '#574f47'; b.box(7, 3.4 + k, 0.7, c, 0, 1.6 + k / 2, 0, { c: 0.05 }).box(0.7, 2.4, 5, c2, -3.2, 1.1, 2.5, { c: 0.05 }).box(2.2, 1.6, 0.72, c2, 2, 4.0 + k, 0, { c: 0.05 }).box(1.4, 1.2, 0.12, '#0b0c0d', -1.2, 2.3, 0.33).box(1.4, 1.2, 0.12, '#0b0c0d', 1.4, 2.3, 0.33); for (let i = 0; i < 9; i++) b.box(0.5 + r() * 0.9, 0.4 + r() * 0.5, 0.5 + r() * 0.8, c2, -3 + r() * 7, 0.2, 1 + r() * 2.6, { ry: r() * 3, rz: r() * 0.5 }); put(b.mesh(conc, glow), x, z, groundY(x, z) - 0.2, ry); W.solids.push({ x, z, r: 2.6, h: 4 }); };
  ruin(-21, -104, 0.5, 1); ruin(20, -112, -0.4, 0); ruin(-22, -130, 0.3, -0.6); ruin(22, -142, 0.9, 1);
  const bag = (x, z, ry, len) => { const b = new Build(); for (let row = 0; row < 3; row++) for (let i = 0; i < len - row % 2; i++) b.box(0.95, 0.36, 0.55, ['#6f6248', '#7b6d50', '#665a43'][(i + row) % 3], (i - (len - row % 2 - 1) / 2) * 0.93, 0.18 + row * 0.32, 0, { c: 0.13, ry: (r() - 0.5) * 0.12 }); put(b.mesh(conc, glow), x, z, groundY(x, z) - 0.05, ry); };
  for (const [x, z, a, l] of [[-9, -94, 0.1, 6], [8, -97, -0.15, 7], [-16, -118, 0.2, 5], [4, -120, 0, 6], [14, -132, -0.2, 6], [-4, -146, 0.1, 7], [-12, -186, 0.1, 6], [11, -190, -0.1, 6], [0, -208, 0, 8]]) bag(x, z, a, l);
  // lamps with a real cone of light in the rain
  const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 1 }, c: { value: new THREE.Color(0.75, 0.82, 0.9) } }, vertexShader: 'varying float vY;varying vec3 vN,vV;void main(){vY=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform float k;uniform vec3 c;varying float vY;varying vec3 vN,vV;void main(){float a=pow(abs(dot(vN,vV)),2.2)*pow(max(vY,0.),1.6);gl_FragColor=vec4(c*a*.34*k,1.);}' });
  W.coneMat = coneMat; W.search = [];
  for (const [x, z, y] of [[-21, -240, 27], [21, -240, 27], [-34, -168, 13], [34, -168, 13]]) { const L = 120, c = new THREE.Mesh(new THREE.ConeGeometry(7.5, L, 28, 1, true), coneMat); c.geometry.translate(0, -L / 2, 0); c.geometry.rotateX(Math.PI / 2); const pv = new THREE.Group(); pv.position.set(x, y, z); pv.add(c); scene.add(pv); W.search.push({ pv, ph: r() * 6 }); }

  // walls across the front. Only the marked parts can be broken, each by enough pressure.
  const wall = (id, z, h, th, segs) => {
    const line = { id, z, h, gap: null, parts: [] };
    for (const s of segs) {
      const w = s.x1 - s.x0, cx = (s.x0 + s.x1) / 2; let b = new Build();
      if (id === 0) { for (let i = 0; i <= w / 1.7; i++) b.box(0.26, 2.7, 0.26, '#47382b', -w / 2 + i * 1.7, 1.0, 0, { rz: (r() - 0.5) * 0.3, rx: (r() - 0.5) * 0.4, c: 0.03 }); for (let i = 0; i < 5; i++) b.cyl(0.035, 0.035, w, '#6a6f72', 0, 0.5 + i * 0.42, (i % 2 - 0.5) * 0.4, { rz: Math.PI / 2 + (r() - 0.5) * 0.05, seg: 4 }); for (let i = 0; i < w / 0.9; i++) b.add(new THREE.TorusGeometry(0.55, 0.035, 4, 9), '#5f6467', -w / 2 + i * 0.9, 0.8, 0, { ry: 1.2 + r() * 0.5 }); }
      else { b.box(w, h, th, s.need ? '#8a7f6e' : '#64645f', 0, h / 2 - 0.4, 0, { c: 0.12 }); if (!s.need || id < 3) b.box(w + 0.2, 0.7, th + 0.8, '#50504c', 0, h - 0.35, 0, { c: 0.1 }); for (let i = 0; i < w / 5; i++) b.box(0.7, h * 0.94, 0.5, '#55554f', -w / 2 + 2.5 + i * 5, h / 2 - 0.4, th / 2 + 0.1, { c: 0.06 });
        if (s.need && id < 3) { for (let i = 0; i < 6; i++) b.box(0.14, 1.2 + r() * 1.8, 0.1, '#141312', -w / 2 + 1 + r() * (w - 2), 1 + r() * (h - 2), th / 2 + 0.03, { rz: (r() - 0.5) * 1.8, c: 0.01 }); const crack = (x, y, a, n) => { for (let i = 0; i < n; i++) { const L = 0.5 + r() * 0.8; a += (r() - 0.5) * 1.1; b.box(0.09, L, 0.05, '#ff7a22', x + Math.sin(a) * L / 2, y + Math.cos(a) * L / 2, th / 2 + 0.07, { rz: -a, glow: 2.1, c: 0.005 }); x += Math.sin(a) * L; y += Math.cos(a) * L; if (y > h - 1 || Math.abs(x) > w / 2 - 0.4) return; if (r() < 0.45 && n > 3) crack(x, y, a + (r() < 0.5 ? 0.9 : -0.9), n - 3); } }; crack(-w * 0.2, 0.3, 0.3, 8); crack(w * 0.18, 0.5, -0.3, 8); crack(0, 1.6, 0.1, 6); for (let i = 0; i < 7; i++) b.box(1, 0.5, 0.12, i % 2 ? '#c9952a' : '#1c1a17', -w / 2 + 0.9 + i * (w - 1.8) / 6, 0.45, th / 2 + 0.4, { c: 0.01 }); } }
      const m = put(b.mesh(id === 0 ? st : conc, glow), cx, z, id === 0 ? groundY(cx, z) : -0.3);
      line.parts.push({ line, x0: s.x0, x1: s.x1, cx, z, h: id === 0 ? 1.4 : h, need: s.need || 0, mesh: m, alive: true });
    }
    W.walls.push(line); return line;
  };
  const strip = (from, to, holes) => { const out = []; let x = from; for (const o of holes) { if (o.x0 > x) out.push({ x0: x, x1: o.x0 }); out.push(o); x = o.x1; } if (x < to) out.push({ x0: x, x1: to }); return out; };
  wall(0, -38, 2.2, 0.4, [-25, -15, -5, 5, 15].map(x => ({ x0: x, x1: x + 10, need: 25 })));
  wall(1, -82, 5.6, 2.6, strip(-60, 60, [{ x0: -15, x1: -5, need: 60 }, { x0: 6, x1: 16, need: 60 }]));
  wall(2, -165, 7, 3.4, strip(-60, 60, [{ x0: -19, x1: -9, need: 45 }, { x0: 8, x1: 18, need: 85 }]));
  // the fortress
  const f = new Build(), C1 = '#55564f', C2 = '#44453f', C3 = '#33342f';
  f.mirror(s => {
    f.box(26, 19, 14, C1, s * 21.5, 9, -7, { taper: [0.94, 0.86], c: 0.6 }).box(15, 30, 13, C2, s * 25, 15, -14, { taper: [0.86, 0.86], c: 0.6 }).box(17, 2, 15, C3, s * 25, 30, -14, { c: 0.3 }).box(40, 14, 12, C1, s * 56, 6, -9, { c: 0.6 });
    for (let i = 0; i < 4; i++) f.box(4, 0.9, 0.5, '#08090a', s * (13.5 + i * 5.2), 8.2, 0.05).box(4.4, 0.4, 1.2, C3, s * (13.5 + i * 5.2), 8.9, 0.2);
    f.box(1.6, 1.1, 0.4, '#ffb45a', s * 22, 22, -7.1, { glow: 1.6 }).box(1.6, 1.1, 0.4, '#ffb45a', s * 27, 25, -7.1, { glow: 1.6 }).box(1.0, 19, 1.6, C3, s * 9.2, 9.2, 0.4, { c: 0.1 }).box(5, 9, 0.12, '#6d211b', s * 17.5, 13.5, 0.55, { c: 0.01 });
  });
  f.box(19, 6, 14, C2, 0, 17, -7, { c: 0.5 }).box(20, 1.2, 15, C3, 0, 20.2, -7, { c: 0.3 });
  put(f.mesh(conc, glow), 0, GATE_Z, -0.4);
  const gate = new THREE.Group(); const doors = [];
  for (const s of [-1, 1]) { const d = new Build().box(8.8, 14.2, 1.6, '#3c4146', 0, 7, 0, { c: 0.2 }); for (let i = 0; i < 4; i++) d.box(8.2, 0.7, 0.5, '#2a2e32', 0, 2 + i * 3.4, 0.95, { c: 0.08 }); for (let i = 0; i < 3; i++) d.box(0.7, 13.4, 0.5, '#2a2e32', -3 + i * 3, 7, 1, { c: 0.08 }); const m = d.mesh(st, glow); m.position.set(s * 4.45, -0.4, 0); gate.add(m); doors.push({ m, s }); }
  gate.position.set(0, 0, GATE_Z + 0.6); scene.add(gate); W.doors = doors; W.gateLine = { id: 3, z: GATE_Z, h: 15, gap: null, parts: [{ x0: -9, x1: 9, cx: 0, z: GATE_Z, h: 15, need: 999, alive: true, mesh: gate }, { x0: -80, x1: -9, z: GATE_Z, h: 15, need: 0, alive: true }, { x0: 9, x1: 80, z: GATE_Z, h: 15, need: 0, alive: true }] }; W.gateLine.parts.forEach(p => p.line = W.gateLine); W.walls.push(W.gateLine);
  // the great gun over the gate
  const bg = gunBattery(st, glow); const gun = bg.turret; gun.parent.remove(gun); gun.position.set(0, 20.6, GATE_Z - 5); gun.scale.setScalar(1.25); gun.rotation.y = Math.PI; bg.gun.rotation.x = 0; scene.add(gun); W.gun = { turret: gun, barrel: bg.gun, maw: bg.maw };

  // the country behind the gate: a town and hills the men have never seen
  { const far = new Build(), fr = rng(21); for (let i = 0; i < 46; i++) { const x = (fr() - 0.5) * 260, h = 4 + fr() * 9, z = -fr() * 40; far.box(5 + fr() * 8, h, 6, '#2b2a2c', x, h / 2, z, { c: 0.05 }).box(4 + fr() * 6, 2.6, 5, '#262527', x, h + 1, z, { taper: [0.15, 1], c: 0.02 }); } far.box(5, 26, 5, '#29282a', -26, 13, 4, { c: 0.05 }).box(5.4, 14, 5.4, '#242325', -26, 32, 4, { taper: [0.03, 0.03], c: 0.02 }); const m = far.mesh(conc, glow, false); m.position.set(0, -1, -395); scene.add(m); W.far = m; const pl = new THREE.Mesh(new THREE.PlaneGeometry(700, 320).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1b1a14, roughness: 1, envMapIntensity: 0.4 })); pl.position.set(0, -0.9, -425); scene.add(pl); }

  // the church of the second mission: broken walls round the wounded, sandbags, dead trees, a village on fire
  { const b = new Build(), S = '#7b7264', S2 = '#5f574c', Z = -620, gy = (x, z) => groundY(x, Z + z); const pier = (x, z, h, ry) => b.box(1.3, h, 1.1, S, x, gy(x, z) + h / 2 - 0.3, Z + z, { ry, c: 0.08 }).box(1.6, 0.5, 1.4, S2, x, gy(x, z) + 0.2, Z + z, { ry, c: 0.06 }).box(1.0, 0.6, 0.8, S2, x + (r() - 0.5) * 0.3, gy(x, z) + h - 0.2, Z + z, { ry: ry + 0.2, rz: 0.14, c: 0.05 });
    for (let i = 0; i < 9; i++) { const a = -1.75 + i * 0.4375, x = Math.sin(a) * 9.5, z = 9 + Math.cos(a) * 7.5, h = [3.4, 5.2, 7.8, 9.6, 10.4, 9.2, 6.6, 4.2, 2.6][i]; pier(x, z, h, a); if (i < 8 && i > 0) { const a2 = a + 0.219, x2 = Math.sin(a2) * 9.5, z2 = 9 + Math.cos(a2) * 7.5; b.box(3.1, 1.5, 0.7, S, x2, gy(x2, z2) + 0.5, Z + z2, { ry: a2, c: 0.05 }); if (i > 1 && i < 6) for (const s of [-1, 1]) b.box(0.35, 2.9, 0.4, S2, x2 + Math.cos(a2) * s * 0.62, gy(x2, z2) + h * 0.62, Z + z2 - Math.sin(a2) * s * 0.62, { ry: a2, rz: -s * 0.42, c: 0.04 }); } }
    b.box(0.35, 4.2, 0.35, '#3b2c20', 0, gy(0, 14) + 3.2, Z + 14.6, { c: 0.03 }).box(2.1, 0.32, 0.32, '#3b2c20', 0, gy(0, 14) + 4.3, Z + 14.6, { c: 0.03 });
    for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 24, z = 3 + r() * 13; if (Math.abs(x) < 6.5 && z < 12) continue; b.box(0.5 + r(), 0.4 + r() * 0.6, 0.5 + r(), S2, x, gy(x, z) + 0.15, Z + z, { ry: r() * 3, rz: r() * 0.5, c: 0.06 }); }
    for (let i = 0; i < 8; i++) { const x = -4.4 + (i % 4) * 2.4 + 0.8, z = 9 + (i % 2) * 1.6 + (i > 3 ? 3 : 0); b.box(0.75, 0.1, 2.0, '#8a8468', x - 0.8, gy(x, z) + 0.1, Z + z, { c: 0.03 }); }
    for (const [x, z] of [[-6.2, 7.5], [6.2, 7.5], [0, 13]]) b.cyl(0.05, 0.05, 2.1, '#2b2622', x, gy(x, z) + 1, Z + z, { seg: 5 }).box(0.3, 0.4, 0.3, '#ffb45c', x, gy(x, z) + 2.2, Z + z, { glow: 3.2, c: 0.04 }).box(0.42, 0.08, 0.42, '#2b2622', x, gy(x, z) + 2.46, Z + z, { c: 0.01 });
    for (let i = 0; i < 15; i++) { const a = -1.3 + i * 0.186, x = Math.sin(a) * 10.6, z = 4.6 - Math.cos(a) * 8.8; for (let k = 0; k < 2; k++) for (const s of [-0.48, 0.48]) b.box(0.95, 0.36, 0.55, ['#6f6248', '#7b6d50', '#665a43'][(i + k) % 3], x + Math.cos(a) * s, gy(x, z) + 0.16 + k * 0.32, Z + z + Math.sin(a) * s, { ry: -a, c: 0.13 }); }
    for (let i = 0; i < 24; i++) { const a = (r() - 0.5) * 3, d = 21 + r() * 34, x = Math.sin(a) * d, z = -Math.cos(a) * d; const h = 2.5 + r() * 4; b.cyl(0.1, 0.26, h, '#2c241d', x, gy(x, z) + h / 2 - 0.2, Z + z, { rx: (r() - 0.5) * 0.3, rz: (r() - 0.5) * 0.4, seg: 6 }).cyl(0.04, 0.1, 1.5, '#2c241d', x + 0.5, gy(x, z) + h * 0.7, Z + z, { rz: -0.9, seg: 5 }); }
    put(b.mesh(conc, glow), 0, 0, 0); const v = new Build(); for (let i = 0; i < 26; i++) { const x = -95 + i * 7.6 + r() * 3, h = 4 + r() * 7, z = -78 - r() * 24; v.box(5 + r() * 4, h, 6, '#1d1b1c', x, h / 2, Z + z, { c: 0.05 }); if (r() < 0.6) v.box(4 + r() * 3, 2.4, 5, '#191718', x, h + 0.9, Z + z, { taper: [0.1, 1], c: 0.02 }); if (r() < 0.4) v.box(1, 1.3, 0.2, '#ff7a30', x, h * 0.55, Z + z + 3.05, { glow: 2.2, c: 0.01 }); } put(v.mesh(conc, glow, false), 0, 0, 0);
    const pl2 = new THREE.Mesh(new THREE.PlaneGeometry(900, 420).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x14120e, roughness: 1, envMapIntensity: 0.3 })); pl2.position.set(0, -1.4, -800); scene.add(pl2); }

  // ships burning off the shore
  W.ships = [];
  for (const [x, z, s] of [[-34, 74, 1.1], [27, 62, 1.15], [96, 78, 1.2], [-110, 130, 2]]) { const b = new Build().box(9, 5, 40, '#30373d', 0, 1, 0, { c: 1 }).box(6, 6, 9, '#3a4249', 0, 6, 6, { c: 0.3 }).cyl(1.2, 1.3, 5, '#252a2e', 0, 9, 1).box(0.4, 12, 0.4, '#252a2e', 0, 12, 5); const m = put(b.mesh(st, glow), x, z, -1.5, 0.4); m.scale.setScalar(s); W.ships.push(m); }

  W.update = (dt, t, fog, dawn) => {
    sea.material.uniforms.uFog.value.copy(fog); sky.material.uniforms.uFog.value.copy(fog); coneMat.uniforms.k.value = 1 - dawn;
    for (const s of W.search) { s.pv.rotation.set(-0.16 + Math.sin(t * 0.31 + s.ph) * 0.09, Math.PI + Math.sin(t * 0.23 + s.ph * 2) * 0.55, 0, 'YXZ'); }
    W.ships.forEach((m, i) => { m.position.y = -1.8 + Math.sin(t * 0.7 + i) * 0.7; m.rotation.z = Math.sin(t * 0.5 + i * 2) * 0.05; });
  };
  return W;
}
