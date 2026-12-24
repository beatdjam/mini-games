// The battlefield: wet ground, the sea, the sky, the walls and the fortress.
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import { makeChurch } from './world/church.ts';
import { makeDrillYard } from './world/drillYard.ts';
import { makeFarTown, makeFortress, makeGateGun } from './world/fortress.ts';
import { makeGround } from './world/ground.ts';
import { makeProps } from './world/props.ts';
import { makeRiver, makeSea, makeShips } from './world/sea.ts';
import { makeSky } from './world/sky.ts';
import type { World, WorldMaterials, WorldUniforms } from './world/types.ts';
import { makeDrillWall, makeGate, makeMarchWalls, makeWalls } from './world/walls.ts';
import { makeBridge } from './world/bridge.ts';
import { makeCapital } from './world/capital.ts';
import { makeStation } from './world/station.ts';
import { makeTown } from './world/town.ts';

export type {
  Door,
  DoorFly,
  SearchLight,
  World,
  WorldGun,
  WorldMaterials,
  WorldSolid,
  WorldUniforms,
  WorldWall,
  WorldWallPart,
} from './world/types.ts';

export const U: WorldUniforms = {
  time: { value: 0 },
  zones: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  beam: { value: new THREE.Vector4(0, 0, 0, 1) },
  beamP: { value: new THREE.Vector4(0, 0, 0, 0) },
  held: { value: 40 },
  dawn: { value: 0 },
  flash: { value: 0 },
};

export function makeWorld(scene: THREE.Scene, mats: WorldMaterials): World {
  const rng = createRng(5);
  const random = (): number => rng.next();
  makeGround(scene, U);
  const sea = makeSea(scene, U);
  const sky = makeSky(scene, U);
  const { solids, coneMat, search } = makeProps(scene, mats, random);
  const walls = makeWalls(scene, mats, random);
  makeFortress(scene, mats);
  const { doors, gateLine, gateCrack } = makeGate(scene, mats);
  walls.push(gateLine);
  walls.push(makeDrillWall(scene, mats));
  walls.push(...makeMarchWalls(scene, mats));
  const drill = makeDrillYard(scene, mats);
  makeRiver(scene, sea.material);
  makeBridge(scene, mats);
  makeTown(scene, mats);
  makeStation(scene, mats);
  makeCapital(scene, mats);
  const gun = makeGateGun(scene, mats);
  const far = makeFarTown(scene, mats);
  makeChurch(scene, mats, random);
  const ships = makeShips(scene, mats);
  const update = (_dt: number, t: number, fog: THREE.Color, dawn: number): void => {
    sea.material.uniforms.uFog.value.copy(fog);
    sky.material.uniforms.uFog.value.copy(fog);
    coneMat.uniforms.k.value = 1 - dawn;
    for (const light of search) {
      light.pv.rotation.set(
        -0.16 + Math.sin(t * 0.31 + light.ph) * 0.09,
        Math.PI + Math.sin(t * 0.23 + light.ph * 2) * 0.55,
        0,
        'YXZ',
      );
    }
    ships.forEach((ship, i) => {
      ship.position.y = -1.8 + Math.sin(t * 0.7 + i) * 0.7;
      ship.rotation.z = Math.sin(t * 0.5 + i * 2) * 0.05;
    });
  };
  return {
    drill,
    walls,
    solids,
    animated: [],
    mats,
    sea,
    sky,
    coneMat,
    search,
    doors,
    gateLine,
    gateCrack,
    gun,
    far,
    ships,
    sink: 0,
    update,
  };
}
