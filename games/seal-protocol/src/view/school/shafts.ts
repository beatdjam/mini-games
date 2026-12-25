// Moonlight in the dusty air: thin sheets that hang from every window on the north side along the way of the light.
import * as THREE from 'three';
import type { School } from '../../data/school/types.ts';
import { MOON_WAY } from '../stage.ts';
import { floorOf, roomAt } from './plan.ts';

const SHEET = 0.42; // m between the sheets

export function createShafts(school: School): THREE.Mesh {
  const position: number[] = [];
  const look: number[] = []; // along the light 0..1, across 0..1, strength
  for (const w of school.walls) {
    if (!w.window || w.z0 !== w.z1 || w.z0 > 1 || w.x1 - w.x0 < 2) continue;
    const inside = roomAt(school, w.level, (w.x0 + w.x1) / 2, w.z0 + 0.3);
    const room = school.rooms[inside];
    if (!room || room.kind === 'yard') continue;
    const y = floorOf(w.level);
    const [low, high] = [y + w.low + 0.05, y + w.high - 0.05];
    const floor = room.kind === 'stairs' ? 1.8 : y;
    const reach = Math.min((high - floor) / -MOON_WAY.y, room.kind === 'gym' ? 9 : 6);
    const count = Math.round((w.x1 - w.x0) / SHEET);
    for (let i = 0; i < count; i++) {
      const x = w.x0 + ((i + 0.5) / count) * (w.x1 - w.x0);
      const strength = 0.55 + 0.45 * Math.abs(Math.sin(x * 7.3 + w.z0));
      const put = (t: number, s: number): void => {
        const h = low + (high - low) * s;
        position.push(x + MOON_WAY.x * reach * t, h + MOON_WAY.y * reach * t, w.z0 + MOON_WAY.z * reach * t);
        look.push(t, s, strength);
      };
      for (const [t, s] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ])
        put(t, s);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('look', new THREE.Float32BufferAttribute(look, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 look; varying vec3 l,p;
void main(){ l=look; p=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 l,p;
void main(){
  float edge=smoothstep(0.,.16,l.y)*smoothstep(1.,.84,l.y);
  float near=smoothstep(.3,2.2,length(p-cameraPosition));
  float a=pow(max(1.-l.x,0.),1.3)*edge*near*l.z*.036*(1.-.75*smoothstep(5.,20.,length(p-cameraPosition)));
  gl_FragColor=vec4(vec3(.48,.66,1.)*a,1.);
}`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 15;
  mesh.frustumCulled = false;
  return mesh;
}
