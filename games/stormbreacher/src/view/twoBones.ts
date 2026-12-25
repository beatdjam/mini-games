// An arm or a leg reaching for a point: which way its two bones have to point.
import * as THREE from 'three';

const MOST = 0.985; // of the full length; a limb never locks straight
const LEAST = 0.25; // and never folds closer than this
const toTarget = new THREE.Vector3();
const pole = new THREE.Vector3();

// `bend` is roughly the way the elbow or the knee goes. The directions come out as unit vectors.
export function bendTwoBones(
  from: THREE.Vector3,
  target: THREE.Vector3,
  upperLength: number,
  lowerLength: number,
  bend: THREE.Vector3,
  upperOut: THREE.Vector3,
  lowerOut: THREE.Vector3,
): void {
  const full = upperLength + lowerLength;
  toTarget.copy(target).sub(from);
  const reach = Math.max(full * LEAST, Math.min(full * MOST, toTarget.length()));
  toTarget.normalize();
  const along = (upperLength * upperLength + reach * reach - lowerLength * lowerLength) / (2 * reach);
  const aside = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
  pole.copy(bend).addScaledVector(toTarget, -bend.dot(toTarget)).normalize();
  upperOut.copy(toTarget).multiplyScalar(along).addScaledVector(pole, aside);
  lowerOut.copy(toTarget).multiplyScalar(reach).sub(upperOut).normalize();
  upperOut.normalize();
}
