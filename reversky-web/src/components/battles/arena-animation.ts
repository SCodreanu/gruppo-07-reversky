export type Channel = { value: number; target: number; velocity: number };
type Phase = { time: number; duration: number; resolve: (completed: boolean) => void };
type ControllerOptions = { render: (time: number, delta: number) => boolean; signal: AbortSignal };

// The replay clock owns presentation time. It never writes to the battle state.
export function createAnimationController({ render, signal }: ControllerOptions) {
  let phase: Phase | null = null;
  let frame = 0;
  let lastFrame = 0;
  let speed = 1;
  let paused = true;
  let enabled = !document.hidden;

  function request() {
    if (!frame && enabled && !signal.aborted) frame = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frame = 0;
    const delta = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 1 / 60;
    const elapsed = lastFrame ? Math.max(0, now - lastFrame) : 0;
    lastFrame = now;
    if (phase && !paused) phase.time = Math.min(phase.duration, phase.time + elapsed * speed);
    const moving = render(phase?.time ?? Infinity, delta);
    if (phase && phase.time === phase.duration) finish(true);
    if ((phase && !paused) || moving) request();
    else lastFrame = 0;
  }

  function finish(completed: boolean) {
    const current = phase;
    phase = null;
    current?.resolve(completed);
  }

  function visibility() {
    enabled = !document.hidden;
    if (enabled) request();
    else {
      cancelAnimationFrame(frame);
      frame = lastFrame = 0;
    }
  }

  document.addEventListener("visibilitychange", visibility, { signal });
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    finish(false);
  }, { once: true });

  return {
    request,
    play(duration: number) {
      finish(false);
      lastFrame = 0;
      const done = new Promise<boolean>(resolve => { phase = { time: 0, duration, resolve }; });
      render(0, 0);
      if (!paused) request();
      return done;
    },
    setPlayback(nextPaused: boolean, nextSpeed: number) {
      if (paused !== nextPaused || speed !== nextSpeed) {
        paused = nextPaused;
        speed = nextSpeed;
        lastFrame = 0;
        request();
      }
    },
  };
}

export const ATTACK_CONTACT = 160;
export const ATTACK_END = 425;
const anticipationEnd = 90;
const release = ATTACK_CONTACT + 35;

export function attackPose(time: number) {
  if (time < anticipationEnd) {
    const pull = Math.sin(time / anticipationEnd * Math.PI / 2);
    return { reach: -0.29 * pull, lift: .24 * pull };
  }
  if (time < ATTACK_CONTACT) {
    const t = (time - anticipationEnd) / (ATTACK_CONTACT - anticipationEnd);
    const thrust = t * t * (2 - t);
    return { reach: -.29 + 1.29 * thrust, lift: .24 - .08 * thrust };
  }
  if (time <= release) return { reach: 1, lift: .16 };
  if (time >= ATTACK_END) return { reach: 0, lift: 0 };

  // Closed-form spring from a resting position. Normalise the tail to meet the slot exactly.
  const t = (time - release) / (ATTACK_END - release) * 8;
  const tail = 9 * Math.exp(-8);
  const settle = ((1 + t) * Math.exp(-t) - tail) / (1 - tail);
  return { reach: settle, lift: .16 * settle };
}

export function spring(channel: Channel, delta: number, frequency = 21) {
  if (Math.abs(channel.value - channel.target) < .001 && Math.abs(channel.velocity) < .014) {
    channel.value = channel.target;
    channel.velocity = 0;
    return false;
  }
  const offset = channel.value - channel.target;
  const impulse = channel.velocity + frequency * offset;
  const decay = Math.exp(-frequency * delta);
  channel.value = channel.target + (offset + impulse * delta) * decay;
  channel.velocity = (channel.velocity - frequency * impulse * delta) * decay;
  return true;
}

