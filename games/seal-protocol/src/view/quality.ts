// What a phone's picture gives up to come in time. A computer draws everything.
export interface Quality {
  samples: number; // for each pixel, against jagged edges
  moonMap: number; // px across the shadow map of the moon
  torchMap: number; // the same for the torch
  streetMap: number; // the same for the still light in the south windows
  texture: number; // px across a surface's texture
  mirror: boolean; // windows and lamps shine back from the floors
  dust: number; // motes in the air
  pixelRatio: number; // at most
  slowFrame: number; // frames that take longer than this on average are too slow (s)
}
const COMPUTER: Quality = {
  samples: 4,
  moonMap: 2048,
  torchMap: 1024,
  streetMap: 4096,
  texture: 1024,
  mirror: true,
  dust: 700,
  pixelRatio: 1.5,
  slowFrame: 0.0185,
};
const PHONE: Quality = {
  samples: 2,
  moonMap: 1024,
  torchMap: 512,
  streetMap: 2048,
  texture: 512,
  mirror: false,
  dust: 200,
  pixelRatio: 1.25,
  slowFrame: 0.0185,
};

export function pickQuality(): Quality {
  return matchMedia('(pointer: coarse)').matches ? PHONE : COMPUTER;
}
export const phoneQuality = (): Quality => ({ ...PHONE });
