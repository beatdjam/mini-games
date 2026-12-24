// The clock of the play time: the base's backdrop and the player system move it on, drawing code reads it.

// seconds of play time (drives blinking and animations)
export let time = 0;
export function tickClock(dt: number) {
  time += dt;
}
