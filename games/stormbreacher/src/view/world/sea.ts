// The sea and the ships burning off the shore.
import * as THREE from 'three';
import { BRIDGE } from '../../data/routes.ts';
import { Build, NOISE_GLSL } from '../geo.ts';
import { LAST } from './ground.ts';
import { put } from './put.ts';
import type { WorldMaterials, WorldUniforms } from './types.ts';

const SEA_VERTEX_SHADER = `
uniform float uT;
varying vec3 vW;
varying float vH;
void main() {
  vec3 p=position;
  float a=smoothstep(4.,60.,p.z);
  float h=sin(p.x*.09+uT*1.1)*.5+sin(p.z*.13-uT*1.6+p.x*.05)*.8+sin(p.x*.23+p.z*.19-uT*2.1)*.35;
  p.y=-1.25+h*(.22+a*1.1);
  vH=h;
  vW=p;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const SURF = 'smoothstep(17.,5.,vW.z+n*7.+sin(uT*.8)*2.)'; // foam along the beach
const SEA_FRAGMENT_SHADER = `
uniform float uT,uDawn,uFl;
uniform vec3 uFog;
varying vec3 vW;
varying float vH;
${NOISE_GLSL}
void main() {
  float n=f3(vec3(vW.x*.5,uT*.4,vW.z*.5));
  float foam=smoothstep(.95,1.5,vH+n*.7)*.5+${SURF}*smoothstep(.42,.62,n);
  vec3 c=mix(vec3(.012,.022,.03),vec3(.05,.08,.1),n*.8+vH*.2);
  c+=vec3(.5,.28,.1)*uDawn*pow(n,3.)*1.6;
  c=mix(c,vec3(.32,.37,.4)*(.6+uDawn),clamp(foam,0.,1.));
  c+=uFl*.08;
  float d=length(vW-cameraPosition);
  c=mix(c,uFog,1.-exp(-d*d*.00009));
  gl_FragColor=vec4(c,1.);
}`;

const SHIPS: [number, number, number][] = [
  [-34, 74, 1.1],
  [27, 62, 1.15],
  [96, 78, 1.2],
  [-110, 130, 2],
];

export function makeSea(
  scene: THREE.Scene,
  uniforms: WorldUniforms,
): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.PlaneGeometry(420, 260, 130, 90);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, 134);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uT: uniforms.time,
      uFog: { value: new THREE.Color() },
      uDawn: uniforms.dawn,
      uFl: uniforms.flash,
    },
    transparent: false,
    vertexShader: SEA_VERTEX_SHADER,
    fragmentShader: SEA_FRAGMENT_SHADER,
  });
  const sea = new THREE.Mesh(geometry, material);
  sea.renderOrder = LAST;
  scene.add(sea);
  return sea;
}

// The river under the bridge: the sea's water without its surf.
export function makeRiver(scene: THREE.Scene, sea: THREE.ShaderMaterial): void {
  const { nearZ, farZ, waterY } = BRIDGE;
  const geometry = new THREE.PlaneGeometry(320, nearZ - farZ + 16, 80, 40);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, (nearZ + farZ) / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: sea.uniforms, // shared, so the fog and the morning reach it too
    vertexShader: SEA_VERTEX_SHADER.replace('p.y=-1.25', `p.y=${waterY.toFixed(2)}`),
    fragmentShader: SEA_FRAGMENT_SHADER.replace(SURF, '0.'),
  });
  const river = new THREE.Mesh(geometry, material);
  river.renderOrder = LAST;
  scene.add(river);
}

function makeShip(steelMat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build();
  build.box(9, 5, 40, '#30373d', 0, 1, 0, { c: 1 });
  build.box(6, 6, 9, '#3a4249', 0, 6, 6, { c: 0.3 });
  build.cyl(1.2, 1.3, 5, '#252a2e', 0, 9, 1);
  build.box(0.4, 12, 0.4, '#252a2e', 0, 12, 5);
  return build.mesh(steelMat, glow);
}

export function makeShips(scene: THREE.Scene, mats: WorldMaterials): THREE.Group[] {
  const ships: THREE.Group[] = [];
  for (const [x, z, scale] of SHIPS) {
    const ship = put(scene, makeShip(mats.steelMat, mats.glow), x, z, -1.5, 0.4);
    ship.scale.setScalar(scale);
    ships.push(ship);
  }
  return ships;
}
