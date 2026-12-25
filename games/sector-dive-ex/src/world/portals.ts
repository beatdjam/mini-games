import * as THREE from 'three';
import { distXZ } from '@engine/core/index.ts';
import { textSprite } from '@engine/render/index.ts';
import { floorY } from '@engine/world/index.ts';
import { PORTAL } from '../data/level.ts';
import type { BossKind, PortalKind } from '../data/types.ts';
import { player } from '../actors/player.ts';
import { level } from './levelState.ts';
import { plainLooks } from './looks.ts';
import { TEX, grain, paint } from './looks/paint.ts';
import type { Paint } from './looks/paint.ts';
// ---- the gate's frame (with the looks on): two posts and a beam of dark steel, black and yellow at the posts' feet,
// a lamp on each post and a strip under the beam in the gate's colour, a steel plate on the ground ----
const GATE = { halfW: 1.78, post: 0.3, top: 1.9, beam: 0.3, plate: 2.15 }; // m, about the gate's middle (1.7 m up)
const GATE_LABEL_GAP = 0.75; // from the top of the beam to the middle of the gate's label (m)
const framePaint: Paint = (g, rand) => {
  const base = g.createLinearGradient(0, 0, TEX, 0);
  base.addColorStop(0, '#2c3035');
  base.addColorStop(0.5, '#454b52');
  base.addColorStop(1, '#262a2e');
  g.fillStyle = base;
  g.fillRect(0, 0, TEX, TEX);
  for (let n = 0; n < 80; n++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.14)';
    g.fillRect(rand() * TEX, rand() * TEX, 4 + rand() * 30, 6 + rand() * 40);
  }
  // the warning band at the foot
  g.save();
  g.beginPath();
  g.rect(0, TEX * 0.84, TEX, TEX * 0.16);
  g.clip();
  g.fillStyle = '#c7a132';
  g.fillRect(0, TEX * 0.84, TEX, TEX * 0.16);
  g.fillStyle = '#16140f';
  for (let x = -60; x < TEX; x += 64) {
    g.beginPath();
    g.moveTo(x, TEX);
    g.lineTo(x + 40, TEX * 0.84);
    g.lineTo(x + 72, TEX * 0.84);
    g.lineTo(x + 32, TEX);
    g.fill();
  }
  g.restore();
  grain(g, rand, 12);
};
let frameMat: THREE.Material | null = null,
  plateMat: THREE.Material | null = null;
function gateFrame(color: number): THREE.Group {
  frameMat ??= new THREE.MeshLambertMaterial({
    map: paint(5001, framePaint),
    emissive: 0xffffff,
    emissiveIntensity: 0.18,
  });
  plateMat ??= new THREE.MeshLambertMaterial({ color: 0x292d31 });
  const f = new THREE.Group(),
    glow = new THREE.MeshBasicMaterial({ color }),
    box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      f.add(m);
    },
    foot = -PORTAL.centerY, // the ground, seen from the gate's middle
    postH = GATE.top - foot;
  for (const side of [-1, 1]) {
    box(GATE.post, postH, GATE.post, frameMat, side * GATE.halfW, foot + postH / 2);
    box(GATE.post + 0.06, 0.16, GATE.post + 0.06, glow, side * GATE.halfW, GATE.top - 0.5); // the lamp round the post
  }
  box(GATE.halfW * 2 + GATE.post + 0.2, GATE.beam, GATE.post + 0.08, frameMat, 0, GATE.top + GATE.beam / 2);
  box(GATE.halfW * 2 - GATE.post, 0.05, 0.1, glow, 0, GATE.top - 0.03); // the strip under the beam
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(GATE.plate, GATE.plate, 0.06, 28), plateMat);
  plate.position.y = foot + 0.03;
  f.add(plate);
  return f;
}
// a gate: kind 'next' (on to the next area) or 'extract' (back to base), or a milestone's terminal (makeTerminal)
// t: seconds since it appeared; clear: the player has been away from it since then (both needed before it works)
export interface Portal {
  x: number;
  z: number;
  g: THREE.Group;
  ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  kind: PortalKind;
  boss?: BossKind; // kind 'room': the boss whose room this gate leads to
  color: number;
  t: number;
  clear: boolean;
}
export function makePortal(x: number, z: number, color: number, kind: PortalKind, label: string, boss?: BossKind) {
  const g = new THREE.Group();
  // with the looks on, the gate is a steel frame on a plate, its lamps and the light inside it in the gate's colour;
  // the ring and the disc (what shows whether it works yet: flow/update.ts) are the light inside the frame
  const framed = !plainLooks();
  if (framed) g.add(gateFrame(color));
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, framed ? 0.05 : 0.12, 8, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 }),
  );
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  const base = new THREE.Mesh(
    new THREE.RingGeometry(1.6, 1.9, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = -1.55;
  g.add(ring, disc);
  if (!framed) g.add(base);
  if (label) {
    const s = textSprite(label, '#' + color.toString(16).padStart(6, '0'));
    // (over the frame's beam, clear of it: at the plain gate's height the beam would stand in front of the words)
    s.position.y = framed ? GATE.top + GATE.beam + GATE_LABEL_GAP : 2.4;
    g.add(s);
  }
  g.position.set(x, floorY(x, z) + PORTAL.centerY, z);
  level.group!.add(g); // gates are made after the level is built
  const clear = !player || distXZ(player, { x, z }) >= PORTAL.clearR; // opened underfoot: wait until the player steps off
  level.portals.push({ x, z, g, ring, disc, kind, boss, color, t: 0, clear });
}
// ---- the milestone's terminal (screens/levelup.ts): a console on a ring on the floor. It is a gate of kind 'terminal'
// to flow/update.ts (stepping onto the ring opens it, and it opens again only once stepped off), but it is not a way
// out: the ring lies on the floor and turns there ----
const TERMINAL = { w: 0.9, h: 1.2, d: 0.5, ringR: 1.4 }; // the console (m) and the ring round it on the floor (m)
export function makeTerminal(x: number, z: number, color: number, label: string) {
  const g = new THREE.Group(),
    foot = -PORTAL.centerY; // the ground, seen from the group's middle
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(TERMINAL.w, TERMINAL.h, TERMINAL.d),
    new THREE.MeshLambertMaterial({ color: 0x2c3035 }),
  );
  body.position.y = foot + TERMINAL.h / 2;
  // the screen: what shows whether it works yet (flow/update.ts, as a gate's disc)
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 24),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  disc.position.set(0, foot + TERMINAL.h * 0.72, TERMINAL.d / 2 + 0.01);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(TERMINAL.ringR, 0.05, 6, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = foot + 0.05;
  g.add(body, disc, ring);
  const s = textSprite(label, '#' + color.toString(16).padStart(6, '0'));
  s.position.y = foot + TERMINAL.h + GATE_LABEL_GAP;
  g.add(s);
  g.position.set(x, floorY(x, z) + PORTAL.centerY, z);
  level.group!.add(g); // made after the level is built, as the gates
  const clear = !player || distXZ(player, { x, z }) >= PORTAL.clearR;
  level.portals.push({ x, z, g, ring, disc, kind: 'terminal', color, t: 0, clear });
}
