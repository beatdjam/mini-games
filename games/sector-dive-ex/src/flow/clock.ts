// seconds of play time (drives blinking and animations)
export let time = 0;
export function tickClock(dt: number) {
  time += dt;
}
