// What hangs in the air: motes of dust, and the beam of the torch that makes them shine.
import * as THREE from 'three';

const BOX = 11; // m across the box of motes around the camera
const BEAM = 11; // m long

export interface Air {
  update: (camera: THREE.Camera, torch: THREE.SpotLight, on: number, t: number) => void; // on: 0..1
}
export function createAir(scene: THREE.Scene, motes: number): Air {
  const shared = {
    t: { value: 0 },
    eye: { value: new THREE.Vector3() },
    from: { value: new THREE.Vector3() },
    along: { value: new THREE.Vector3(0, 0, -1) },
    on: { value: 0 },
    px: { value: 1 },
  };
  const places = new Float32Array(motes * 3);
  const kinds = new Float32Array(motes);
  for (let i = 0; i < places.length; i++) places[i] = Math.random() * BOX;
  for (let i = 0; i < motes; i++) kinds[i] = Math.random();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
  geometry.setAttribute('kind', new THREE.BufferAttribute(kinds, 1));
  const dust = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: shared,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute float kind;
uniform vec3 eye,from,along;
uniform float t,on,px;
varying float a;
void main(){
  vec3 drift=vec3(sin(t*.13+kind*40.),-.35*t*(.04+kind*.05),cos(t*.11+kind*31.))*vec3(.35,1.,.35);
  vec3 p=mod(position+drift-eye,${BOX.toFixed(1)})+eye-${(BOX / 2).toFixed(1)};
  vec3 d=p-from; float l=max(length(d),.01);
  float beam=smoothstep(.86,.97,dot(d/l,along))*on*4.5/(1.+l*l*.16);
  vec4 view=viewMatrix*vec4(p,1.);
  float near=smoothstep(.35,1.1,-view.z)*(1.-smoothstep(4.,5.4,length(p-eye)));
  a=near*(.028+beam*.26)*(.4+.6*kind);
  gl_Position=projectionMatrix*view;
  gl_PointSize=min(px*(.0026+.0036*kind*kind)/max(-view.z,.4),3.6);
}`,
      fragmentShader: `varying float a;
void main(){
  float r=length(gl_PointCoord-.5);
  gl_FragColor=vec4(vec3(.8,.9,1.)*a*smoothstep(.5,.1,r),1.);
}`,
    }),
  );
  dust.frustumCulled = false;
  dust.renderOrder = 20;

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, BEAM * 0.36, BEAM, 28, 1, true).translate(0, -BEAM / 2, 0).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { on: shared.on },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 n,e; varying float l;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  l=-position.z/${BEAM.toFixed(1)};
  n=normalMatrix*normal; e=-p.xyz;
  gl_Position=projectionMatrix*p;
}`,
      fragmentShader: `uniform float on; varying vec3 n,e; varying float l;
void main(){
  float f=pow(abs(dot(normalize(n),normalize(e))),2.2);
  float near=smoothstep(.25,1.6,length(e));
  gl_FragColor=vec4(vec3(.9,.94,1.)*f*near*pow(max(1.-l,0.),2.4)*smoothstep(0.,.03,l)*.07*on,1.);
}`,
    }),
  );
  beam.frustumCulled = false;
  beam.renderOrder = 19;
  scene.add(dust, beam);
  const ahead = new THREE.Vector3();
  return {
    update(camera, torch, on, t) {
      shared.t.value = t % 4000;
      shared.on.value = on;
      shared.eye.value.setFromMatrixPosition(camera.matrixWorld);
      shared.from.value.copy(torch.position);
      ahead.copy(torch.target.position).sub(torch.position).normalize();
      shared.along.value.copy(ahead);
      shared.px.value = innerHeight * Math.min(devicePixelRatio || 1, 2);
      beam.visible = on > 0.01;
      beam.position.copy(torch.position);
      beam.lookAt(torch.position.x - ahead.x, torch.position.y - ahead.y, torch.position.z - ahead.z);
    },
  };
}
