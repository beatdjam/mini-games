// What a phone's picture gives up to come in time. A computer draws everything.
export interface Quality {
  bakedNoise: boolean; // the fine grain of the ground is read from a texture instead of worked out at every pixel
  samples: number; // for each pixel, against jagged edges
  slowFrame: number; // frames that take longer than this on average are too slow (s)
  maxFps: number; // 0: as many as the screen shows
}
const COMPUTER: Quality = { bakedNoise: false, samples: 4, slowFrame: 0.0215, maxFps: 0 };
const PHONE: Quality = { bakedNoise: true, samples: 2, slowFrame: 0.0185, maxFps: 60 };

// (the baked noise needs WebGL 2)
export function pickQuality(): Quality {
  return matchMedia('(pointer: coarse)').matches && 'WebGL2RenderingContext' in window ? PHONE : COMPUTER;
}
