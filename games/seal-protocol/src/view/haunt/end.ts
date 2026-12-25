// The times of the last scene, shared by the figure, the ropes and the papers in the air. Seconds since the sealing.
export const END = {
  still: 1.4, // the last of the struggle
  white: [0.9, 3.0], // it turns to paper
  scatter: [3.1, 5.6], // and goes, from the head down
  person: [4.3, 5.6, 8.0, 9.6], // comes, is there, begins to go, gone
  over: 10,
} as const;
