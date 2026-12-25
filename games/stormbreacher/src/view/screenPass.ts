// Draws a material over the whole of a target (null: the screen).
import * as THREE from 'three';

export type ScreenPass = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => void;
export function createScreenPass(renderer: THREE.WebGLRenderer): ScreenPass {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2));
  return (material, to) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(quad, camera);
  };
}
