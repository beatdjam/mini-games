// A dark corridor and a classroom to look at the haunts in, with a stage of its own. Only for the dev server.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { createRng } from '@engine/core/index.ts';
import type { School } from '../data/school/types.ts';
import type { Stage } from '../view/contract.ts';
import type { Player } from '../logic/types.ts';

export interface Room {
  stage: Stage;
  renderer: THREE.WebGLRenderer;
  school: School;
  light: (p: Player) => void; // the torch follows the player
  moon: THREE.DirectionalLight;
}
const dice = createRng(7);

function paper(size: number, draw: (c: CanvasRenderingContext2D) => void, rx: number, ry: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no 2D canvas');
  draw(c);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  t.encoding = THREE.sRGBEncoding;
  return t;
}
const stains = (c: CanvasRenderingContext2D, n: number, dark: string): void => {
  for (let i = 0; i < n; i++) {
    const x = dice.rand(0, 512);
    const y = dice.rand(0, 512);
    const r = dice.rand(10, 90);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, dark);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
};
const boards = (c: CanvasRenderingContext2D): void => {
  for (let i = 0; i < 8; i++) {
    const l = dice.rand(20, 30);
    c.fillStyle = `hsl(26,34%,${l}%)`;
    c.fillRect(i * 64, 0, 64, 512);
    for (let k = 0; k < 60; k++) {
      c.fillStyle = `rgba(20,10,4,${dice.rand(0.05, 0.22)})`;
      c.fillRect(i * 64 + dice.rand(0, 62), dice.rand(0, 512), 1, dice.rand(40, 260));
    }
    c.fillStyle = 'rgba(0,0,0,.75)';
    c.fillRect(i * 64, 0, 2, 512);
    c.fillRect(i * 64, dice.rand(0, 512), 64, 2);
  }
  stains(c, 26, 'rgba(8,6,4,.35)');
};
const plaster = (c: CanvasRenderingContext2D): void => {
  c.fillStyle = '#77756a';
  c.fillRect(0, 0, 512, 512);
  stains(c, 60, 'rgba(30,26,18,.18)');
  c.strokeStyle = 'rgba(20,18,14,.5)';
  for (let i = 0; i < 7; i++) {
    let x = dice.rand(0, 512);
    let y = dice.rand(0, 512);
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 12; k++) {
      x += dice.rand(-22, 22);
      y += dice.rand(4, 26);
      c.lineTo(x, y);
    }
    c.stroke();
  }
};

export const HALL = { x0: -1.7, x1: 1.7, z0: -26, z1: 8, high: 3.1 };

export function createRoom(canvas: HTMLCanvasElement): Room {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x04060a);
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05080d, 0.034);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 120);

  const wood = new THREE.MeshStandardMaterial({ map: paper(512, boards, 2.6, 17), roughness: 0.42 });
  const wall = new THREE.MeshStandardMaterial({ map: paper(512, plaster, 1, 1), roughness: 0.94 });
  const trim = new THREE.MeshStandardMaterial({ map: paper(512, boards, 1, 1), roughness: 0.6, color: 0x8a7a66 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x3a4a60,
    roughness: 0.2,
    transparent: true,
    opacity: 0.16,
    emissive: 0x0b1424,
  });
  const put = (m: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.castShadow = m !== glass;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const school: School = {
    rooms: [
      { id: 'hall', kind: 'corridor', level: 0, lamps: true, start: false, ...HALL },
      { id: 'class', kind: 'class', level: 0, high: 3.1, lamps: true, start: false, x0: 1.7, x1: 9.5, z0: -20, z1: -8 },
    ],
    walls: [],
    doors: [],
    stairs: [],
    blocks: [],
    places: {} as School['places'], // the dev page never asks for the places
    spots: {} as School['spots'],
    start: { x: 0, z: 0, level: 0, yaw: 0, room: 'hall' },
    exits: {} as School['exits'],
  };
  const solid = (x0: number, z0: number, x1: number, z1: number, low = 0, high = 3.1, window = false): void => {
    school.walls.push({ x0, z0, x1, z1, level: 0, low, high, window });
    const e = 0.08;
    put(
      window ? glass : wall,
      Math.min(x0, x1) - (window ? 0.01 : e),
      low,
      Math.min(z0, z1) - (x0 === x1 ? 0 : e),
      Math.max(x0, x1) + (window ? 0.01 : e),
      high,
      Math.max(z0, z1) + (x0 === x1 ? 0 : e),
    );
  };
  put(wood, HALL.x0, -0.1, HALL.z0, HALL.x1, 0, HALL.z1);
  put(wood, 1.7, -0.1, -20, 9.5, 0, -8);
  put(wall, HALL.x0 - 0.1, 3.1, HALL.z0, 9.5, 3.2, HALL.z1);
  // the window side
  for (let z = HALL.z0; z < HALL.z1; z += 3.4) {
    solid(HALL.x0, z, HALL.x0, z + 0.9);
    solid(HALL.x0, z + 0.9, HALL.x0, z + 3.4, 0, 0.95);
    solid(HALL.x0, z + 0.9, HALL.x0, z + 3.4, 2.5, 3.1);
    solid(HALL.x0, z + 0.9, HALL.x0, z + 3.4, 0.95, 2.5, true);
    for (const y of [0.95, 1.72, 2.46]) put(trim, HALL.x0 - 0.05, y, z + 0.9, HALL.x0 + 0.06, y + 0.05, z + 3.4);
    for (const d of [0.9, 1.72, 2.54, 3.36]) put(trim, HALL.x0 - 0.05, 0.95, z + d, HALL.x0 + 0.06, 2.5, z + d + 0.045);
  }
  // the class side, with one open door at each end of the class
  solid(1.7, HALL.z0, 1.7, -19);
  solid(1.7, -17.2, 1.7, -11);
  solid(1.7, -9.2, 1.7, HALL.z1);
  solid(1.7, -19, 1.7, -17.2, 2.2);
  solid(1.7, -11, 1.7, -9.2, 2.2);
  solid(HALL.x0, HALL.z0, 1.7, HALL.z0);
  solid(HALL.x0, HALL.z1, 1.7, HALL.z1);
  solid(1.7, -20, 9.5, -20);
  solid(1.7, -8, 9.5, -8);
  solid(9.5, -20, 9.5, -8);
  for (const x of [1.6, -1.62]) put(trim, x, 0, HALL.z0, x + 0.03, 0.16, HALL.z1);
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 4; k++) {
      const x = 3.2 + i * 1.6;
      const z = -18 + k * 1.9 + dice.rand(-0.15, 0.15);
      put(trim, x - 0.32, 0.66, z - 0.22, x + 0.32, 0.72, z + 0.22);
      for (const [a, c] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        put(trim, x + a * 0.28 - 0.015, 0, z + c * 0.18 - 0.015, x + a * 0.28 + 0.015, 0.66, z + c * 0.18 + 0.015);
      school.blocks.push({
        x0: x - 0.32,
        x1: x + 0.32,
        z0: z - 0.22,
        z1: z + 0.22,
        level: 0,
        top: 0.72,
        look: 'desk',
        yaw: 0,
      });
    }
  }

  scene.add(new THREE.HemisphereLight(0x3a4c6c, 0x14100c, 0.16));
  const moon = new THREE.DirectionalLight(0x8fb2e6, 0.6);
  moon.position.set(-16, 15, -2);
  moon.target.position.set(0, 0, -9);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.bias = -0.0008;
  moon.shadow.normalBias = 0.02;
  Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 14, bottom: -14, near: 1, far: 50 });
  const torch = new THREE.SpotLight(0xffe9c8, 2.6, 30, 0.42, 0.65, 2);
  torch.castShadow = true;
  torch.shadow.mapSize.set(1024, 1024);
  torch.shadow.bias = -0.0008;
  torch.shadow.normalBias = 0.012;
  torch.shadow.camera.near = 0.2;
  scene.add(moon, moon.target, torch, torch.target);

  const target = new THREE.WebGLMultisampleRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat });
  const composer = new EffectComposer(renderer, target);
  const last = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, t: { value: 0 }, dread: { value: 0 }, blink: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float t,dread,blink; varying vec2 v;
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 c=v-.5; float r=length(c);
  vec2 split=c*r*(.004+dread*.02);
  vec3 k=vec3(texture2D(tDiffuse,v+split).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-split).b);
  k=pow(film(k*1.25),vec3(1./2.2));
  k*=1.-smoothstep(.35,.85,r)*.6;
  k+=(hash(v*900.+t)-.5)*(.03+dread*.05);
  k*=1.-smoothstep(1.-blink*1.1,1.-blink*1.1+.08,abs(c.y)*2.);
  gl_FragColor=vec4(k,1.);
}`,
  });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.6, 0.9));
  composer.addPass(last);
  const resize = (): void => {
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();
  const feel = { hurt: 0, dread: 0, blink: 0 };
  return {
    renderer,
    school,
    moon,
    stage: {
      scene,
      camera,
      feel,
      render(dt) {
        last.uniforms.t.value = (last.uniforms.t.value + dt) % 10;
        last.uniforms.dread.value = feel.dread;
        last.uniforms.blink.value = feel.blink;
        renderer.info.reset();
        composer.render(dt);
      },
    },
    light(p) {
      const c = Math.cos(p.pitch);
      const dir = new THREE.Vector3(-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c);
      torch.position
        .set(p.x + Math.cos(p.yaw) * 0.18, p.y + 1.38, p.z - Math.sin(p.yaw) * 0.18)
        .addScaledVector(dir, 0.45);
      torch.target.position.copy(torch.position).addScaledVector(dir, 5);
      torch.intensity = p.torch ? 2.6 : 0;
    },
  };
}
