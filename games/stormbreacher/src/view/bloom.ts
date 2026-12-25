// The glow around bright things. three's own pass, except that it leaves the glow in a texture for the last pass to add,
// instead of drawing the whole screen into the antialiased buffer once more.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ScreenPass } from './screenPass.ts';

const LOOK = { strength: 0.62, radius: 0.55, threshold: 0.95 };

export interface Bloom {
  glow: THREE.Texture;
  setSize: (width: number, height: number) => void;
  render: (draw: ScreenPass, picture: THREE.Texture) => void;
}
export function createBloom(): Bloom {
  const { strength, radius, threshold } = LOOK;
  const pass = new UnrealBloomPass(new THREE.Vector2(4, 4), strength, radius, threshold);
  const [across, down] = [new THREE.Vector2(1, 0), new THREE.Vector2(0, 1)];
  const result = pass.renderTargetsHorizontal[0];
  pass.compositeMaterial.uniforms.bloomRadius.value = radius;
  return {
    glow: result.texture,
    setSize: (width, height) => pass.setSize(width, height),
    render(draw, picture) {
      const bright = pass.materialHighPassFilter;
      bright.uniforms.tDiffuse.value = picture;
      draw(bright, pass.renderTargetBright);
      let from = pass.renderTargetBright;
      pass.separableBlurMaterials.forEach((blur, i) => {
        blur.uniforms.colorTexture.value = from.texture;
        blur.uniforms.direction.value = across;
        draw(blur, pass.renderTargetsHorizontal[i]);
        blur.uniforms.colorTexture.value = pass.renderTargetsHorizontal[i].texture;
        blur.uniforms.direction.value = down;
        draw(blur, pass.renderTargetsVertical[i]);
        from = pass.renderTargetsVertical[i];
      });
      draw(pass.compositeMaterial, result);
    },
  };
}
