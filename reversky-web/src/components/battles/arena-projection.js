// Camera and seat coordinates from the approved Reversky preview.
export const WIDTH = 1600;
export const HEIGHT = 900;
export const CANVAS_WIDTH = 2400;
export const DECK_LAYERS = 26;
const FIELD = { eye: [0, 14.95, 11.38], target: [0, 0, 0], fov: 31.3, shift: .062 };
const presets = {
  "rival-creature": [725, 157, 208, 291.2, "face", .044],
  "my-creature": [725, 583, 208, 291.2, "face", .044],
  "rival-item": [382, 100, 84, 117.6, "face", .036],
  "rival-hidden": [382, 258, 84, 117.6, "face", .036],
  "my-hidden": [1068, 482, 84, 117.6, "face", .036],
  "my-item": [1068, 640, 84, 117.6, "face", .036],
  "rival-terrain": [1050, 157, 168, 120, "face", .039],
  "my-terrain": [400, 583, 168, 120, "face", .039],
  "rival-deck": [205, 85, 102, 144, "deck", 0],
  "my-deck": [1245, 655, 102, 144, "deck", 0],
  "rival-spell": [909, 116, 72, 100.8, "face", .030],
  "my-spell": [540, 621, 72, 100.8, "face", .030],
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => a.map((v, i) => v - b[i]);
const scaled = (a, n) => a.map(v => v * n);
const norm = a => scaled(a, 1 / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const forward = norm(minus(FIELD.target, FIELD.eye));
const right = norm(cross(forward, [0, 1, 0]));
const up = cross(right, forward);
const focal = HEIGHT / (2 * Math.tan(FIELD.fov * Math.PI / 360));

function coordinates(a, point) {
  const d = point ? minus(a, FIELD.eye) : a;
  const z = dot(d, forward);
  return [WIDTH / 2 * z + focal * dot(d, right), HEIGHT * (.5 - FIELD.shift) * z - focal * dot(d, up), z];
}
const faceY = seat => seat.thickness - .007 + seat.level * .102 + seat.lift;
const facePitch = seat => -.047 * seat.level;

function place(seat) {
  const pitch = facePitch(seat);
  const a = [1, 0, 0], b = [0, -Math.sin(pitch), Math.cos(pitch)];
  const p0 = minus(minus([seat.x, seat.kind === "face" ? faceY(seat) : 0, seat.z], scaled(a, seat.width / 200)), scaled(b, seat.height / 200));
  const [cx, cy, cw] = coordinates(p0, true);
  const [ax, ay, aw] = coordinates(scaled(a, .01), false);
  const [bx, by, bw] = coordinates(scaled(b, .01), false);
  seat.el.style.setProperty("--seat-matrix", `matrix3d(${[ax / cw, ay / cw, 0, aw / cw, bx / cw, by / cw, 0, bw / cw, 0, 0, 1, 0, cx / cw, cy / cw, 0, 1].join(",")})`);
}

export function mountProjection(root, signal) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(height < 480px) and (orientation: landscape)");
  const tablet = matchMedia("(width >= 600px) and (orientation: portrait)");
  const seats = Object.fromEntries(Object.entries(presets).map(([id, [px, py, width, height, kind, thickness]]) => {
    const el = root.querySelector(`[data-seat="${id}"]`);
    const x = px / 100 - 7.25, z = py / 100 - 3.7;
    const seat = { el, x, z, baseX: x, baseZ: z, width, height, kind, thickness, level: 0, lift: 0, moving: false, mouse: false, key: false, show: kind === "deck", drawn: 0 };
    el.style.setProperty("--w", `${width}px`);
    el.style.setProperty("--h", `${height}px`);
    place(seat);
    return [id, seat];
  }));
  let poseFrame = 0;
  let pulseTime = 0;
  let animation = null;

  function resize() {
    if (!root.clientWidth || !root.clientHeight) return;
    // On short landscape displays only the blank margins are cropped. The seat lattice never changes.
    root.style.setProperty("--arena-scale", Math.min(root.clientWidth / (tablet.matches ? 1260 : WIDTH), root.clientHeight / (compact.matches ? 705 : HEIGHT)));
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  compact.addEventListener("change", resize, { signal });
  tablet.addEventListener("change", resize, { signal });
  resize();

  function syncCards(drawn = { my: 0, rival: 0 }) {
    for (const [id, seat] of Object.entries(seats)) {
      if (seat.kind === "deck") {
        seat.drawn = drawn[id.startsWith("my-") ? "my" : "rival"] ?? 0;
        continue;
      }
      seat.show = seat.el.dataset.occupied === "true";
    }
    root.dispatchEvent(new Event("arena:pose"));
  }

  function step(now) {
    poseFrame = 0;
    const mix = pulseTime ? Math.min((now - pulseTime) / 54, .58) : .24;
    pulseTime = now;
    const reduced = motion.matches;
    const t = !reduced && animation && !document.hidden ? Math.min(1, (now - animation.start) / animation.duration) : 1;
    let running = t < 1;
    for (const [id, seat] of Object.entries(seats)) {
      if (seat.kind === "deck") {
        const prefix = id.startsWith("my-") ? "my" : "rival";
        const drawing = animation?.arrivals.some(arrival => arrival.startsWith(prefix + "-"));
        seat.lift = !reduced && t < 1 && drawing ? .045 * Math.sin(t * Math.PI) : 0;
        continue;
      }
      if (seat.kind !== "face") continue;
      const target = !reduced && root.dataset.table3d === "ready" && seat.show && (seat.mouse || seat.key) ? 1 : 0;
      const difference = target - seat.level;
      seat.level += Math.abs(difference) <= .028 || reduced ? difference : difference * mix;
      if (seat.level !== target) running = true;
      seat.x = seat.baseX;
      seat.z = seat.baseZ;
      seat.lift = 0;
      seat.moving = false;
      if (t < 1 && animation) {
        if (animation.arrivals.includes(id)) {
          seat.moving = true;
          const from = id.startsWith("rival") ? seats["rival-deck"] : seats["my-deck"];
          const travel = (1 - t) ** 3;
          seat.x += (from.baseX - seat.baseX) * travel;
          seat.z += (from.baseZ - seat.baseZ) * travel;
          seat.lift = .25 * Math.sin(t * Math.PI);
        } else if (animation.clash && id.endsWith("creature")) {
          seat.moving = true;
          const strike = Math.sin(t * Math.PI) ** 2;
          seat.z -= Math.sign(seat.baseZ) * .53 * strike;
          seat.lift = .10 * strike;
        }
      }
      place(seat);
    }
    root.dispatchEvent(new Event("arena:pose"));
    if (running) poseFrame = requestAnimationFrame(step);
    else { pulseTime = 0; animation = null; }
  }
  const request = () => { if (!poseFrame) poseFrame = requestAnimationFrame(step); };
  function seatFor(element) {
    const el = element instanceof Element && element.closest("[data-seat]");
    return el ? seats[el.dataset.seat] : undefined;
  }
  for (const [type, on] of [["pointerover", true], ["pointerout", false]]) {
    root.addEventListener(type, event => {
      if (event.pointerType === "touch") return;
      const seat = seatFor(event.target);
      if (seat && !seat.el.contains(event.relatedTarget)) { seat.mouse = on; request(); }
    }, { signal });
  }
  for (const [type, on] of [["focusin", true], ["focusout", false]]) {
    root.addEventListener(type, event => {
      const seat = seatFor(event.target);
      if (seat) { seat.key = on && event.target.matches(":focus-visible"); request(); }
    }, { signal });
  }
  motion.addEventListener("change", request, { signal });
  document.addEventListener("visibilitychange", request, { signal });
  signal.addEventListener("abort", () => { observer.disconnect(); cancelAnimationFrame(poseFrame); }, { once: true });

  return {
    FIELD, seats, faceY, facePitch, syncCards,
    play(clash, arrivals, duration, impactStrength = 1) {
      for (const seat of Object.values(seats)) seat.moving = false;
      if (motion.matches || document.hidden || (!clash && !arrivals.length)) {
        animation = null;
        request();
        return;
      }
      animation = { start: performance.now(), duration, clash, arrivals };
      for (const id of arrivals) if (seats[id]) seats[id].moving = true;
      root.dispatchEvent(new Event("arena:pose"));
      if (clash) root.dispatchEvent(new CustomEvent("arena:impact", { detail: { strength: impactStrength } }));
      request();
    },
  };
}
