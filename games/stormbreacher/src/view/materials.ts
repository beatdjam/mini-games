// The few materials everything is painted with. Colours are in the vertices.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { steel, type SteelMaterial } from './geo.ts';

export interface Materials {
  steel: SteelMaterial; // craft, mortars, the fortress
  hero: SteelMaterial; // the player's mech
  shield: SteelMaterial;
  foe: SteelMaterial;
  concrete: THREE.MeshStandardMaterial;
  rubble: THREE.MeshStandardMaterial;
  kit: THREE.MeshStandardMaterial; // the men's gear
  glow: THREE.MeshBasicMaterial;
}
function concrete(): THREE.MeshStandardMaterial {
  // painted steel's dirt and rain streaks, without its chips
  const worn = steel({ scale: 0.5, chip: 0 });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (shader, renderer) => worn.onBeforeCompile(shader, renderer);
  return mat;
}
export const createMaterials = (): Materials => ({
  steel: steel(),
  hero: steel({ rough: 0.46 }),
  shield: steel({ rough: 0.42, metal: 0.7 }),
  foe: steel({ rough: 0.42, metal: 0.65 }),
  concrete: concrete(),
  rubble: new THREE.MeshStandardMaterial({
    color: COLOR.soot,
    roughness: 0.95,
    flatShading: true,
    envMapIntensity: 0.5,
  }),
  kit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
});
