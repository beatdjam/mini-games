// How sharp the picture is, from how fast the frames come. It goes down a step at a time while they are too slow. When
// even the lowest step has not made them faster, the pixels were not what took the time (a phone that saves its battery
// shows 30 frames whatever it draws), so the picture is sharp again and stays so.
const STEP = 0.85;
const LEAST = 0.5; // no more steps from here
const FRAMES = 45; // looked at together, so that a hitch alone changes nothing
const HELPED = 0.9; // the frames must have become this much shorter

export interface Resolution {
  scale: () => number; // of the full resolution, 0..1
  watch: (frameSec: number) => boolean; // true: the scale has changed
}
export function createResolution(slowFrame: number): Resolution {
  let scale = 1;
  let frames = 0;
  let sum = 0; // how long they took together (s)
  let atFull = 0; // a frame's time before the first step (s)
  let decided = false;
  return {
    scale: () => scale,
    watch(frameSec) {
      if (decided) return false;
      sum += frameSec;
      if (++frames < FRAMES) return false;
      const average = sum / frames;
      frames = 0;
      sum = 0;
      if (scale > LEAST) {
        if (average <= slowFrame) return false;
        atFull ||= average;
        scale *= STEP;
        return true;
      }
      decided = true;
      if (average <= atFull * HELPED) return false;
      scale = 1;
      return true;
    },
  };
}
