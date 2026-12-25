// Gives each man on the field one of the figures, for as long as he is there.
import * as THREE from 'three';
import { everyone } from '../logic/combat.ts';
import type { Ctx } from './ctx.ts';
import { upload } from './fx/quads.ts';
import { loadSoldiers } from './soldiers.ts';

const FIGURES = 24;
export interface SquadView {
  draw: (c: Ctx, dt: number) => void;
}
// One piece of the men's gear, drawn for all of them at once in the place of each man's own.
function createGear(scene: THREE.Scene, own: THREE.Mesh[]) {
  const mesh = new THREE.InstancedMesh(own[0].geometry, own[0].material, own.length);
  mesh.frustumCulled = false;
  mesh.castShadow = own[0].castShadow;
  mesh.receiveShadow = own[0].receiveShadow;
  scene.add(mesh);
  return {
    // (after the pose: it decides whether the piece is seen)
    take(i: number): void {
      if (own[i].visible) mesh.setMatrixAt(mesh.count++, own[i].matrixWorld);
      own[i].visible = false;
    },
    begin(): void {
      mesh.count = 0;
      for (const o of own) o.visible = true;
    },
    end(): void {
      mesh.visible = mesh.count > 0;
      upload(mesh.count, mesh.instanceMatrix);
    },
  };
}
export async function createSquadView(c: Ctx): Promise<SquadView> {
  const { scene } = c.stage;
  const squad = await loadSoldiers(scene, c.mats, FIGURES);
  // The pose works out where every bone of a figure is, and a figure nobody wears is not seen. So the scene leaves
  // them alone: their bones are most of the objects in it.
  const figures = new THREE.Group();
  figures.updateMatrixWorld = () => {};
  figures.add(...squad.list.map(figure => figure.root));
  scene.add(figures);
  const gear = (['helm', 'pack', 'rifle'] as const).map(piece =>
    createGear(
      scene,
      squad.list.map(figure => figure[piece]),
    ),
  );
  const wornBy = squad.list.map(() => 0); // the id of the man each figure stands for (0: free)
  return {
    draw(ctx, dt) {
      const people = new Map(everyone(ctx.g).map(p => [p.id, p]));
      wornBy.forEach((id, i) => {
        if (!people.has(id)) wornBy[i] = 0;
      });
      for (const id of people.keys()) {
        if (wornBy.includes(id)) continue;
        const free = wornBy.indexOf(0);
        if (free < 0) break;
        wornBy[free] = id;
        squad.list[free].dead = false;
      }
      for (const piece of gear) piece.begin();
      squad.list.forEach((figure, i) => {
        const person = people.get(wornBy[i]);
        figure.root.visible = !!person;
        if (!person) return;
        squad.pose(figure, person, dt);
        for (const piece of gear) piece.take(i);
      });
      for (const piece of gear) piece.end();
      squad.finish();
    },
  };
}
