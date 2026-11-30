// The blast points and the charges on them as the screen draws them (SB-1500): a ring on the ground for every point not
// yet blown and with no charge on it, a thin pillar of light and a floating diamond over that ring so the point shows
// from far off (SB-2017), a small blinking box for every charge planted and the ring of the blast it will make. One
// InstancedMesh each, so five draws in all; a frame makes no mesh, geometry or material. It reads GameModel and never
// writes it.
import * as THREE from 'three';
import { scene } from '@engine/render/index.ts';
import { CHARGE_TUNE } from '../data/charge.ts';
import { BLAST_POINT_COLOR, CHARGE_COLOR, SHELL_LAND_COLOR, SHELL_WARN_COLOR } from '../data/colors.ts';
import { MARKER_TUNE, markerMode } from '../data/marker.ts';
import type { MapDef } from '../data/types.ts';
import { blastMarks } from '../logic/blastMarks.ts';
import { blastHoldSec, targetStands } from '../logic/blasts.ts';
import type { GameModel } from '../logic/game.ts';

export const BLAST_POINT_MESH_NAME = 'sb-blast-points';
export const BLAST_PILLAR_MESH_NAME = 'sb-blast-pillars';
export const BLAST_DIAMOND_MESH_NAME = 'sb-blast-diamonds';
export const CHARGE_MESH_NAME = 'sb-charges';
export const CHARGE_WARN_MESH_NAME = 'sb-charge-warns';
export const MAX_BLAST_RINGS = 12; // the most points drawn at once: the lines' 6 and the pillboxes' 4, with room for 2 more

const MAX_CHARGES = 12; // the most charges drawn at once; the rest still count down unseen
const RING_INNER = 1.7; // the point's ring (m)
const RING_OUTER = 2.4;
const RING_SEGMENTS = 32;
const GROUND_LIFT = 0.07; // how far above the ground the ring sits, so it does not fight it (m)
// The pillar (SB-2017, toned down in SB-2022): its size comes from MARKER_TUNE, and its colour is the point's colour at
// MARKER_TUNE.brightness. The mech's nearness thins the light by shrinking it, down to nothing inside the use reach.
const PILLAR_OPACITY = 0.6; // the pillar is see-through so it marks the ground without hiding what stands behind it
const PILLAR_TOP_SHARE = 0.5; // its top radius as a share of its foot's (SB-2017: 0.22 of 0.45)
const PILLAR_SIDES = 6; // the pieces round its light: a narrow column reads as a beam, not a tree
const CHARGE_SIZE = 0.7; // the charge box's width and depth (m)
const CHARGE_HEIGHT = 0.5; // its height (m)
const CHARGE_LIFT = 0.05; // its bottom sits this far above the ground (m)
const CHARGE_BLINK_HZ = 9; // how fast the box's light goes up and down (1/s)
// The warning ring of a planted charge. It keeps the shell's warning look: the same thin red band on the ground, dark at
// the plant and bright at the blast, and its blink quickens as the fuse runs out.
const WARN_RING_INNER = 0.88; // the ring's inner radius as a share of the blast's (m)
const WARN_RING_SEGMENTS = 48;
const WARN_BLINK_HZ_MIN = 1.5; // the pulse at the plant (1/s)
const WARN_BLINK_HZ_MAX = 8; // the pulse just before the blast (1/s)
// The fortress's charge (SB-1860) hurts no one, so it gets no warning ring.
const FORT_BOMB_POINT = 'fort-bomb';

export interface BlastView {
  points: THREE.InstancedMesh;
  pillars: THREE.InstancedMesh;
  diamonds: THREE.InstancedMesh;
  charges: THREE.InstancedMesh;
  chargeWarns: THREE.InstancedMesh;
}

function instanced(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, max: number) {
  const mesh = new THREE.InstancedMesh(geometry, material, max);
  mesh.name = name;
  // the instances come and go, so the bounding sphere made at the start would cull them
  mesh.frustumCulled = false;
  // The colours are made before the first draw because three r128 creates the buffer inside setColorAt, and its length
  // comes from the mesh's count: count must still be the capacity here, so it is set to 0 after this loop.
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < max; i++) mesh.setColorAt(i, white);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

// Builds the rings, pillars and charges into the scene, with nothing drawn yet. The map fixes how many points there can
// be, but the mesh keeps MAX_BLAST_RINGS so a map with every point still has room for all of them.
export function buildBlastView(_map: MapDef): BlastView {
  const ring = new THREE.RingGeometry(RING_INNER, RING_OUTER, RING_SEGMENTS).rotateX(-Math.PI / 2);
  // unit-sized: the instance's scale gives MARKER_TUNE's size, so the panel can change it while the game runs
  const pillar = new THREE.CylinderGeometry(PILLAR_TOP_SHARE, 1, 1, PILLAR_SIDES);
  const diamond = new THREE.OctahedronGeometry(1, 0);
  const box = new THREE.BoxGeometry(CHARGE_SIZE, CHARGE_HEIGHT, CHARGE_SIZE);
  // unit radius too: the instance's scale gives the charge's blastRadius, so the ring follows the panel while it runs
  const warn = new THREE.RingGeometry(WARN_RING_INNER, 1, WARN_RING_SEGMENTS).rotateX(-Math.PI / 2);
  return {
    points: instanced(
      BLAST_POINT_MESH_NAME,
      ring,
      new THREE.MeshBasicMaterial({ color: BLAST_POINT_COLOR, side: THREE.DoubleSide }),
      MAX_BLAST_RINGS,
    ),
    pillars: instanced(
      BLAST_PILLAR_MESH_NAME,
      pillar,
      new THREE.MeshBasicMaterial({
        color: 0xffffff, // the instance's colour carries the point's colour and brightness
        transparent: true,
        opacity: PILLAR_OPACITY,
        depthWrite: false,
        fog: false, // a guide mark stays its own colour past the fog's reach
        toneMapped: false,
      }),
      MAX_BLAST_RINGS,
    ),
    diamonds: instanced(
      BLAST_DIAMOND_MESH_NAME,
      diamond,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        fog: false,
        toneMapped: false,
      }),
      MAX_BLAST_RINGS,
    ),
    charges: instanced(CHARGE_MESH_NAME, box, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_CHARGES),
    chargeWarns: instanced(
      CHARGE_WARN_MESH_NAME,
      warn,
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
      MAX_CHARGES,
    ),
  };
}

const place = new THREE.Object3D();
const tint = new THREE.Color();
const warnColor = new THREE.Color(SHELL_WARN_COLOR);
const landColor = new THREE.Color(SHELL_LAND_COLOR);

// Writes a ring for every point that has no charge, a pillar and a diamond (thinner as the mech nears) for every point `blastMarks` lights, a
// blinking box for every charge and the warning ring of the blast it will make, and sets how many are drawn. A point that
// names a target is drawn only while that target stands: a pillbox the guns already broke has nothing to plant on. A
// cutscene draws no ring, pillar or diamond.
export function drawBlasts(view: BlastView, game: GameModel): void {
  const quiet = game.script.cutscene !== null;
  let rings = 0;
  for (const blast of quiet ? [] : game.blasts) {
    if (rings === MAX_BLAST_RINGS) break;
    if (blast.blasted) continue;
    if (game.charges.some(charge => charge.blast === blast.id)) continue;
    if (!targetStands(blast, game)) continue;
    // A hold on the point shows on its ring: the ring starts small and grows with the use, and stays at its progress
    // while the mech is away from a point that keeps it (SB-2306).
    const held =
      game.plant !== null && game.plant.blast === blast.id ? game.plant.hold : (game.plantHolds[blast.id] ?? 0);
    const progress = Math.min(1, held / blastHoldSec(blast));
    const ringScale = progress > 0 ? 0.55 + 0.45 * progress : 1;
    place.position.set(blast.x, GROUND_LIFT, blast.z);
    place.rotation.set(0, 0, 0);
    place.scale.set(ringScale, 1, ringScale);
    place.updateMatrix();
    view.points.setMatrixAt(rings, place.matrix);
    rings++;
  }
  view.points.count = rings;
  view.points.instanceMatrix.needsUpdate = true;

  // the lights: a pillar on the ground and a diamond above it, one pair for each lit point
  let lights = 0;
  for (const mark of blastMarks(game, markerMode())) {
    if (lights === MAX_BLAST_RINGS) break;
    const blast = game.blasts.find(entry => entry.id === mark.id);
    if (!blast || mark.alpha <= 0) continue;
    const power = MARKER_TUNE.brightness;
    const thin = mark.alpha; // 1 far off, 0 inside the use reach
    place.rotation.set(0, 0, 0);
    place.position.set(blast.x, GROUND_LIFT + (MARKER_TUNE.pillarHeight * thin) / 2, blast.z);
    place.scale.set(
      MARKER_TUNE.pillarBaseRadius * thin,
      MARKER_TUNE.pillarHeight * thin,
      MARKER_TUNE.pillarBaseRadius * thin,
    );
    place.updateMatrix();
    view.pillars.setMatrixAt(lights, place.matrix);
    view.pillars.setColorAt(lights, tint.setHex(BLAST_POINT_COLOR).multiplyScalar(power));
    // the diamond keeps the point readable at the distances the pillars thin out to
    place.position.set(blast.x, MARKER_TUNE.diamondLift, blast.z);
    place.scale.set(MARKER_TUNE.diamondSize * thin, MARKER_TUNE.diamondSize * thin, MARKER_TUNE.diamondSize * thin);
    place.updateMatrix();
    view.diamonds.setMatrixAt(lights, place.matrix);
    view.diamonds.setColorAt(lights, tint.setHex(BLAST_POINT_COLOR).multiplyScalar(power));
    lights++;
  }
  view.pillars.count = lights;
  view.pillars.instanceMatrix.needsUpdate = true;
  if (view.pillars.instanceColor) view.pillars.instanceColor.needsUpdate = true;
  view.diamonds.count = lights;
  view.diamonds.instanceMatrix.needsUpdate = true;
  if (view.diamonds.instanceColor) view.diamonds.instanceColor.needsUpdate = true;

  let drawn = 0;
  for (const charge of game.charges) {
    if (drawn === MAX_CHARGES) break;
    const blast = game.blasts.find(point => point.id === charge.blast);
    if (!blast) continue;
    place.position.set(blast.x, CHARGE_LIFT + CHARGE_HEIGHT / 2, blast.z);
    place.rotation.set(0, 0, 0);
    place.scale.set(1, 1, 1);
    place.updateMatrix();
    view.charges.setMatrixAt(drawn, place.matrix);
    // the light goes down and up as the fuse burns; its pace does not change, so the box reads as alive
    const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(game.time * CHARGE_BLINK_HZ + drawn));
    view.charges.setColorAt(drawn, tint.setHex(CHARGE_COLOR).multiplyScalar(pulse));
    drawn++;
  }
  view.charges.count = drawn;
  view.charges.instanceMatrix.needsUpdate = true;
  if (view.charges.instanceColor) view.charges.instanceColor.needsUpdate = true;

  // The blast each charge will make: a ring on the ground of its hurt radius, so the danger is seen while the fuse burns.
  // The fortress's charge hurts no one and gets none. The burnt share of the fuse brightens the ring and quickens its blink.
  let warned = 0;
  for (const charge of game.charges) {
    if (warned === MAX_CHARGES) break;
    if (charge.blast === FORT_BOMB_POINT) continue;
    const blast = game.blasts.find(point => point.id === charge.blast);
    if (!blast) continue;
    place.position.set(blast.x, GROUND_LIFT, blast.z);
    place.rotation.set(0, 0, 0);
    place.scale.set(CHARGE_TUNE.blastRadius, 1, CHARGE_TUNE.blastRadius);
    place.updateMatrix();
    view.chargeWarns.setMatrixAt(warned, place.matrix);
    const total = Math.max(charge.total, 1e-6);
    const elapsed = Math.max(0, Math.min(total, total - charge.left));
    const burnt = elapsed / total;
    // The blink's phase is the integral of its rate over the burnt fuse: the rate rises with the fuse, so the blink speeds
    // up smoothly (a rate times the game time would jump in phase every time the rate changed).
    const cycles = WARN_BLINK_HZ_MIN * elapsed + ((WARN_BLINK_HZ_MAX - WARN_BLINK_HZ_MIN) * elapsed * burnt) / 2;
    const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(cycles * Math.PI * 2));
    view.chargeWarns.setColorAt(warned, tint.copy(warnColor).lerp(landColor, burnt).multiplyScalar(pulse));
    warned++;
  }
  view.chargeWarns.count = warned;
  view.chargeWarns.instanceMatrix.needsUpdate = true;
  if (view.chargeWarns.instanceColor) view.chargeWarns.instanceColor.needsUpdate = true;
}

// Takes the five meshes out of the scene and frees them.
export function removeBlastView(view: BlastView): void {
  for (const mesh of [view.points, view.pillars, view.diamonds, view.charges, view.chargeWarns]) {
    scene.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose(); // built above as a single material
    mesh.dispose();
  }
}
