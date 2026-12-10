export type Spring = { value: number; target: number; velocity: number; stiffness: number; damping: number };
type VelocitySample = { value: number; time: number; velocity: number };

export function spring(value: number, stiffness: number, damping: number): Spring {
  return { value, target: value, velocity: 0, stiffness, damping };
}

export function stepSpring(state: Spring, elapsed: number) {
  let time = Math.min(elapsed, .05);
  while (time > 0) {
    const dt = Math.min(time, 1 / 120);
    state.velocity += ((state.target - state.value) * state.stiffness - state.velocity * state.damping) * dt;
    state.value += state.velocity * dt;
    time -= dt;
  }
  if (Math.abs(state.target - state.value) >= .001 || Math.abs(state.velocity) >= .005) return true;
  state.value = state.target;
  state.velocity = 0;
  return false;
}

export function sampleVelocity(previous: VelocitySample, value: number, time: number) {
  const duration = time - previous.time;
  if (duration <= 0) return previous.velocity;
  const speed = (value - previous.value) / (duration / 1000);
  return duration > 80 ? speed : previous.velocity * .35 + speed * .65;
}
