// The infantry on screen: a CC0 rigged human (Quaternius) dressed in code, with the arms solved onto a rifle.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Build } from './geo.js';
import HUMAN from '../assets/human.b64.js';

const Y = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Quaternion(), r = new THREE.Quaternion();

export async function loadSoldiers(scene, mats, count) {
  const bin = Uint8Array.from(atob(HUMAN), x => x.charCodeAt(0)).buffer;
  const gltf = await new Promise((ok, no) => new GLTFLoader().parse(bin, '', ok, no));
  const clip = n => gltf.animations.find(x => x.name === n); let src; gltf.scene.traverse(o => { if (o.isSkinnedMesh) src = o; });
  src.geometry.computeBoundingBox(); const bb = src.geometry.boundingBox, H = bb.max.y - bb.min.y;
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.02, skinning: true });
  cloth.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <color_fragment>', `
      float hy=(vB.y-(${bb.min.y.toFixed(3)}))/${H.toFixed(3)},ax=abs(vB.x)/${H.toFixed(3)};
      vec3 k=vec3(.07,.066,.038); if(hy<.5)k=vec3(.05,.045,.03); if(hy<.1||(hy<.2&&hy>.17))k=vec3(.022,.018,.014); if(hy>.5&&hy<.535)k=vec3(.03,.022,.014);
      if(hy>.862||ax>.385)k=vec3(.36,.2,.125); if(ax>.17&&ax<.2&&hy>.7)k=vec3(.62,.2,.035);
      diffuseColor.rgb=k*(.8+.4*fract(sin(dot(floor(vB.xy*60./${H.toFixed(3)}),vec2(12.9,78.2)))*43758.5));`); };
  const gear = new Build(); // helmet, pack and rifle, in metres
  const parts = { helmet: new Build().add(new THREE.SphereGeometry(0.196, 16, 9, 0, 6.3, 0, 1.6), '#4b523b', 0, 0, 0).add(new THREE.CylinderGeometry(0.2, 0.236, 0.045, 16), '#40462f', 0, -0.005, 0).geos().solid,
    pack: new Build().box(0.34, 0.4, 0.17, '#5a5238', 0, 0, 0, { c: 0.05 }).cyl(0.075, 0.075, 0.4, '#6d6a4c', 0, 0.24, 0, { rz: Math.PI / 2, seg: 8 }).box(0.13, 0.17, 0.09, '#463f2b', -0.12, -0.07, 0.11, { c: 0.02 }).geos().solid,
    rifle: new Build().box(0.045, 0.07, 0.5, '#4a2f1d', 0, 0, 0.06, { c: 0.012 }).box(0.05, 0.13, 0.27, '#4a2f1d', 0, -0.035, 0.4, { c: 0.015 }).cyl(0.013, 0.013, 0.62, '#24282b', 0, 0.026, -0.42, { rx: Math.PI / 2, seg: 6 }).box(0.036, 0.05, 0.22, '#24282b', 0, 0.035, 0.12, { c: 0.008 }).geos().solid };
  void gear; const list = [];
  for (let i = 0; i < count; i++) {
    const o = SkeletonUtils.clone(gltf.scene), bones = {}; let mesh; o.traverse(n => { if (n.isBone) bones[n.name] = n; if (n.isSkinnedMesh) mesh = n; }); mesh.material = cloth; mesh.castShadow = true; mesh.frustumCulled = false;
    const root = new THREE.Group(); root.add(o); o.updateMatrixWorld(true); const box = new THREE.Box3(); const hd = bones.HeadTop_End || bones.Head; hd.getWorldPosition(a); const k = 1.86 / Math.max(0.01, a.y); o.scale.multiplyScalar(k); o.rotation.y = Math.PI; void box;
    const helm = new THREE.Mesh(parts.helmet, mats.kit), pack = new THREE.Mesh(parts.pack, mats.kit), rifle = new THREE.Mesh(parts.rifle, mats.kit); helm.castShadow = pack.castShadow = rifle.castShadow = true; root.add(helm, pack, rifle);
    const mixer = new THREE.AnimationMixer(o), act = {}; for (const n of ['Run', 'Walk', 'Idle', 'Death']) { act[n] = mixer.clipAction(clip(n)); act[n].play(); act[n].weight = 0; } act.Death.setLoop(THREE.LoopOnce); act.Death.clampWhenFinished = true; act.Run.time = i * 0.09; act.Idle.time = i;
    root.visible = false; scene.add(root); list.push({ root, o, bones, helm, pack, rifle, mixer, act, w: { Run: 0, Walk: 0, Idle: 1, Death: 0 }, cr: 0, dead: false, size: 0.96 + (i * 37 % 9) / 100 });
  }
  const aim = (bone, dir) => { bone.parent.getWorldQuaternion(p); q.setFromUnitVectors(Y, dir); bone.quaternion.copy(p.invert().multiply(q)); bone.updateMatrixWorld(true); };
  const ik = (up, lo, end, target, pole) => { up.getWorldPosition(a); lo.getWorldPosition(b); end.getWorldPosition(c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c); d.copy(target).sub(a); const L = Math.min(d.length(), (l1 + l2) * 0.985); d.normalize(); const x = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); e.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); b.copy(d).multiplyScalar(x).addScaledVector(e, h); c.copy(d).multiplyScalar(L).sub(b).normalize(); b.normalize(); aim(up, b.clone()); aim(lo, c.clone()); };
  const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), f = new THREE.Vector3(), rt = new THREE.Vector3(), pole = new THREE.Vector3();
  return { list, pose(s, man, dt) {
    const down = man.dead || man.lying, speed = down ? 0 : man.speed, tw = man.dead || man.lying ? { Death: 1 } : speed > 3.4 ? { Run: 1 } : speed > 0.35 ? { Walk: 1 } : { Idle: 1 };
    if (down && !s.dead) { s.act.Death.reset().play(); s.dead = true; } if (!down) s.dead = false;
    for (const n in s.w) { s.w[n] += ((tw[n] || 0) - s.w[n]) * Math.min(1, dt * 11); s.act[n].weight = s.w[n]; } s.act.Run.timeScale = Math.max(0.8, speed / 6.2) * 0.95; s.act.Walk.timeScale = Math.max(0.7, speed / 1.7); s.act.Death.timeScale = man.lying ? 30 : 2.1; s.mixer.update(dt);
    s.cr += ((down ? 0 : man.crouch) - s.cr) * Math.min(1, dt * 9); s.root.position.set(man.x, man.y, man.z); s.root.rotation.y = man.yaw; s.root.scale.setScalar(s.size); const B = s.bones, k = s.cr;
    if (!down) { // the crouch folds hips, knees and back
      s.o.position.y = -0.4 * k * (speed > 0.35 ? 0.62 : 1); B.Spine.rotation.x += 0.42 * k; B.Spine1.rotation.x += 0.2 * k; B.Neck.rotation.x -= 0.42 * k; const st = speed > 0.35 ? 0.55 : 1; B.LeftUpLeg.rotation.x -= 1.05 * k * st; B.RightUpLeg.rotation.x -= 0.75 * k * st; B.LeftLeg.rotation.x += 1.55 * k * st; B.RightLeg.rotation.x += 1.6 * k * st; B.LeftFoot.rotation.x -= 0.4 * k * st; } else s.o.position.y = 0;
    s.root.updateMatrixWorld(true); f.set(-Math.sin(man.yaw), 0, -Math.cos(man.yaw)); rt.set(-f.z, 0, f.x); B.Spine2.getWorldPosition(t1);
    s.rifle.visible = !man.lying && man.st !== 'fetch'; if (!down) {
      const up = man.aim ? 0.13 : -0.12; s.rifle.position.copy(t1).addScaledVector(f, 0.33).addScaledVector(rt, man.aim ? 0.1 : 0.03).y += up; r.setFromEuler(new THREE.Euler(man.aim ? man.pitch || 0 : -0.45, man.yaw + (man.aim ? 0 : 0.55), 0, 'YXZ')); s.rifle.quaternion.copy(r); s.root.worldToLocal(s.rifle.position); s.rifle.quaternion.premultiply(q.copy(s.root.quaternion).invert());
      s.rifle.updateMatrixWorld(true); t1.set(0, -0.05, 0.28).applyMatrix4(s.rifle.matrixWorld); t2.set(0, -0.02, -0.16).applyMatrix4(s.rifle.matrixWorld);
      pole.copy(rt).multiplyScalar(0.7).setY(-0.9); ik(B.RightArm, B.RightForeArm, B.RightHand, t1, pole); pole.copy(rt).multiplyScalar(-0.5).setY(-1); ik(B.LeftArm, B.LeftForeArm, B.LeftHand, t2, pole);
    } else { s.rifle.position.set(0.5, 0.05, -0.3); s.rifle.rotation.set(0, 0.7, 1.4); }
    B.Head.getWorldPosition(t1); B.Head.getWorldQuaternion(q); s.helm.position.copy(t1).add(t2.set(0, 0.19, 0.01).applyQuaternion(q)); s.root.worldToLocal(s.helm.position); s.helm.quaternion.copy(s.root.quaternion).invert().multiply(q);
    B.Spine2.getWorldPosition(t1); B.Spine2.getWorldQuaternion(q); s.pack.position.copy(t1).add(t2.set(0, 0.02, -0.2).applyQuaternion(q)); s.root.worldToLocal(s.pack.position); s.pack.quaternion.copy(s.root.quaternion).invert().multiply(q);
  } };
}
