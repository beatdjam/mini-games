import { expect, test } from 'vitest';
import * as THREE from 'three';
import { MECH_TUNE } from '../../src/data/tune.ts';
import { mechSeeThrough } from '../../src/view/mechFade.ts';
import { buildProtoMech, setProtoOpacity } from '../../src/view/mechProtoModel.ts';

test('a camera nearer than fadeDist turns the mech see-through', () => {
  const mech = { x: 0, y: 0, z: 0 };
  const chestY = mech.y + MECH_TUNE.chestHeight;
  const open = new THREE.Vector3(mech.x, chestY, mech.z + MECH_TUNE.fadeDist + 1);
  expect(mechSeeThrough(open, mech)).toBe(false);

  const near = new THREE.Vector3(mech.x, chestY, mech.z + MECH_TUNE.fadeDist - 1);
  expect(mechSeeThrough(near, mech)).toBe(true);

  const model = buildProtoMech(MECH_TUNE.height);
  const opacityOf = (): number[] => {
    const list: number[] = [];
    model.traverse(object => {
      const mesh = object as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh === true) list.push((mesh.material as THREE.Material).opacity);
    });
    return list;
  };
  expect(opacityOf().every(opacity => opacity === 1)).toBe(true);
  setProtoOpacity(model, mechSeeThrough(near, mech) ? MECH_TUNE.fadeOpacity : 1);
  expect(opacityOf().every(opacity => opacity === MECH_TUNE.fadeOpacity)).toBe(true);
});
