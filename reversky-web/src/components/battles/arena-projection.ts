
import { ATTACK_CONTACT, ATTACK_END, attackPose, createAnimationController, spring, type Channel } from "./arena-animation";
import type { ArenaAction, ArenaDeck, ArenaMotion } from "./arena-viewport";

type Vec3 = [number, number, number];
type Kind = "face" | "deck";
type Preset = [number, number, number, number, Kind, number];
type Seat = {
  el: HTMLElement; x: number; z: number; baseX: number; baseZ: number; width: number; height: number; kind: Kind; thickness: number;
  pitch: number; roll: number; lift: number; scale: number; opacity: number;
  moving: boolean; arriving: boolean; occupied: boolean; eliminated: boolean; show: boolean;
  pose: Record<"x" | "z" | "pitch" | "roll" | "lift", Channel>; stock: ArenaDeck;
  lastPose?: Pick<Seat, "x" | "z" | "pitch" | "roll" | "scale" | "lift">;
  queued?: boolean; turn?: number; hadGlare?: boolean;
};
type ActivePhase = {
  flights: Extract<ArenaAction, { type: "draw" }>[]; reveals: string[]; exits: string[];
  strike: Extract<ArenaAction, { type: "attack" }> | undefined;
  impact: ArenaMotion["impact"]; impactStrength: number; didImpact: boolean;
};
type Card = { seat: Seat; button: HTMLButtonElement };
type Hover = Card & { rect: DOMRect };
type Gesture = Card & { id: number; bounds: DOMRect; start: { x: number; z: number }; startX: number; startY: number; moving: boolean };

// Camera and seat coordinates from the approved Reversky preview.
export const WIDTH = 1600;
export const HEIGHT = 900;
export const CANVAS_WIDTH = 2400;
export const DECK_LAYERS = 26;
const FIELD: { eye: Vec3; target: Vec3; fov: number; shift: number } = { eye: [0, 14.95, 11.38], target: [0, 0, 0], fov: 31.3, shift: .062 };
const presets: Record<string, Preset> = {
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

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Vec3, b: Vec3) => a.map((v, i) => v - b[i]) as Vec3;
const scaled = (a: Vec3, n: number) => a.map(v => v * n) as Vec3;
const norm = (a: Vec3) => scaled(a, 1 / Math.hypot(...a));
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const forward = norm(minus(FIELD.target, FIELD.eye));
const right = norm(cross(forward, [0, 1, 0]));
const up = cross(right, forward);
const focal = HEIGHT / (2 * Math.tan(FIELD.fov * Math.PI / 360));
const centerY = HEIGHT * (.5 - FIELD.shift);
const DRAW_TIME = 760;
const MAX_TILT = Math.PI / 15;

function coordinates(a: Vec3, point: boolean): Vec3 {
  const d = point ? minus(a, FIELD.eye) : a;
  const z = dot(d, forward);
  return [WIDTH / 2 * z + focal * dot(d, right), centerY * z - focal * dot(d, up), z];
}

function pointerOnTable(clientX: number, clientY: number, rect: DOMRect) {
  const nx = ((clientX - rect.left) / rect.width * WIDTH - WIDTH / 2) / focal;
  const ny = (centerY - (clientY - rect.top) / rect.height * HEIGHT) / focal;
  const ray = forward.map((v, i) => v + right[i] * nx + up[i] * ny);
  const distance = -FIELD.eye[1] / ray[1];
  return { x: FIELD.eye[0] + distance * ray[0], z: FIELD.eye[2] + distance * ray[2] };
}

function place(seat: Seat) {
  const { x, z, pitch, roll, scale, lift } = seat;
  const previous = seat.lastPose;
  if (previous && previous.x === x && previous.z === z && previous.pitch === pitch && previous.roll === roll && previous.scale === scale && previous.lift === lift) return;
  seat.lastPose = { x, z, pitch, roll, scale, lift };
  const a: Vec3 = [Math.cos(roll), Math.sin(roll), 0];
  const b: Vec3 = [Math.sin(roll) * Math.sin(pitch), -Math.cos(roll) * Math.sin(pitch), Math.cos(pitch)];
  const p = minus(minus([seat.x, seat.kind === "face" ? seat.thickness + seat.lift : 0, seat.z], scaled(a, seat.width / 200 * scale)), scaled(b, seat.height / 200 * scale));
  const [cx, cy, cw] = coordinates(p, true);
  const values = [a, b, cross(b, a)].flatMap(axis => {
    const [x, y, w] = coordinates(scaled(axis, .01 * scale), false);
    return [x / cw, y / cw, -w / cw, w / cw];
  });
  seat.el.style.setProperty("--seat-matrix", "matrix3d(" + [...values, cx / cw, cy / cw, 0, 1].join(",") + ")");
}

function makeChannel(): Channel {
  return { value: 0, target: 0, velocity: 0 };
}

export function mountProjection(root: HTMLElement, signal: AbortSignal) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(height < 480px) and (orientation: landscape)");
  const tablet = matchMedia("(width >= 600px) and (orientation: portrait)");
  const world = root.querySelector<HTMLElement>(".arena-world")!;
  const seats: Record<string, Seat> = Object.fromEntries(Object.entries(presets).map(([id, [px, py, width, height, kind, thickness]]) => {
    const el = root.querySelector<HTMLElement>('[data-seat="' + id + '"]')!;
    const x = px / 100 - 7.25, z = py / 100 - 3.7;
    const pose = { x: makeChannel(), z: makeChannel(), pitch: makeChannel(), roll: makeChannel(), lift: makeChannel() };
    const seat: Seat = { el, x, z, baseX: x, baseZ: z, width, height, kind, thickness, pitch: 0, roll: 0, lift: 0, scale: 1, opacity: 1, moving: false, arriving: false, occupied: false, eliminated: false, show: kind === "deck", pose, stock: { total: null, drawn: 0 } };
    el.style.setProperty("--w", width + "px");
    el.style.setProperty("--h", height + "px");
    // Labels are fixed to the slot, independently of the card’s moving pose.
    const [labelX, labelY, labelDepth] = coordinates([x, thickness, z + height / 200], true);
    el.style.setProperty("--seat-caption-x", labelX / labelDepth + "px");
    el.style.setProperty("--seat-caption-y", labelY / labelDepth + "px");
    const [badgeX, badgeY, badgeDepth] = coordinates([x, thickness, z - height / 200], true);
    el.style.setProperty("--seat-badge-x", badgeX / badgeDepth + "px");
    el.style.setProperty("--seat-badge-y", badgeY / badgeDepth + "px");
    place(seat);
    return [id, seat] as const;
  }));
  const interacting = new Set<Seat>();
  let activePhase: ActivePhase | null = null;
  let hover: Hover | null = null;
  let gesture: Gesture | null = null;
  let suppressClick: Element | null = null;
  let phaseStarted = false;
  let wasVisual = false;
  let locked = false;
  let paused = true;
  let speed = 1;

  function resize() {
    if (!root.clientWidth || !root.clientHeight) return;
    root.style.setProperty("--arena-scale", Math.min(root.clientWidth / (tablet.matches ? 1260 : WIDTH), root.clientHeight / (compact.matches ? 705 : HEIGHT)) as unknown as string);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  compact.addEventListener("change", resize, { signal });
  tablet.addEventListener("change", resize, { signal });
  resize();

  function render(time: number, delta: number) {
    if (!activePhase) return false;
    const { flights, reveals, exits, strike, impact, impactStrength } = activePhase;
    const reduced = reduce.matches;
    const drawActive = !reduced && time < DRAW_TIME && (flights.length > 0 || reveals.length > 0 || exits.length > 0);
    const striking = !reduced && Boolean(strike) && time < ATTACK_END;
    const visual = drawActive || striking;
    if (locked !== visual) {
      locked = visual;
      root.toggleAttribute("data-motion-locked", locked);
    }
    const contactTime = time - ATTACK_CONTACT;
    if (strike && striking && contactTime >= 0 && !activePhase.didImpact) {
      activePhase.didImpact = true;
      delete world.dataset.impactPending;
      world.dataset.impact = impact;
      for (const id of strike.targets) seats[id].el.dataset.hitTarget = "true";
      root.dispatchEvent(new CustomEvent("arena:impact", { detail: { strength: impactStrength } }));
    }
    if (reduced || (!striking && strike)) delete world.dataset.impactPending;
    if (world.dataset.impact && (!striking || contactTime > 210)) {
      delete world.dataset.impact;
      for (const id of strike?.targets ?? []) delete seats[id].el.dataset.hitTarget;
    }
    if (!visual && !wasVisual && !phaseStarted && !interacting.size) return false;
    phaseStarted = false;
    wasVisual = visual;

    if (strike) {
      const sway = striking && contactTime >= 0
        ? Math.sin(contactTime * .117) * Math.exp(-contactTime / 52) * (impact === "crushing" ? 4 : impact === "heavy" ? 3 : 2)
        : 0;
      world.style.setProperty("--arena-shake-x", sway + "px");
      world.style.setProperty("--arena-shake-y", (-sway * .35) + "px");
    }
    const t = drawActive ? time / DRAW_TIME : 1;
    const positions = striking ? attackPose(time) : null;
    let springActive = false;
    for (const [id, seat] of Object.entries(seats)) {
      if (seat.kind === "deck") {
        const prefix = id.startsWith("my-") ? "my" : "rival";
        const drawing = drawActive && flights.find(({ seatId, start, end }) => seatId.startsWith(prefix + "-") && t >= start && t <= start + (end - start) * .32);
        seat.lift = drawing ? .045 * Math.sin((t - drawing.start) / ((drawing.end - drawing.start) * .32) * Math.PI) : 0;
        continue;
      }

      let settling = false;
      if (interacting.has(seat)) {
        for (const channel of Object.values(seat.pose)) {
          if (reduced) channel.value = channel.velocity = channel.target = 0;
          else if (spring(channel, delta, gesture?.moving && gesture.seat === seat ? 33 : 22)) settling = true;
        }
        if (!settling) interacting.delete(seat);
      }
      springActive ||= settling;
      seat.x = seat.baseX + seat.pose.x.value;
      seat.z = seat.baseZ + seat.pose.z.value;
      seat.pitch = seat.pose.pitch.value;
      seat.roll = seat.pose.roll.value;
      seat.lift = seat.pose.lift.value;
      seat.scale = 1;
      seat.opacity = 1;
      seat.moving = settling;
      seat.arriving = false;
      let turn = 0;
      const reveal = drawActive && reveals.includes(id);
      if (reveal) turn = 180 * (1 - t) ** 2.4;
      const departure = drawActive && exits.includes(id) && seat.occupied && seat.eliminated;
      seat.show = seat.occupied && (!seat.eliminated || departure);
      if (departure) {
        const drift = t * t * (3 - 2 * t);
        seat.z -= Math.sign(seat.baseZ) * Math.min(Math.abs(seat.baseZ) * .62, 1.35) * drift;
        seat.lift = .11 * Math.sin(t * Math.PI);
        seat.scale = 1 - .27 * drift;
        seat.opacity = 1 - clamp((t - .23) / .77, 0, 1) ** 1.5;
        seat.moving = true;
        seat.el.style.setProperty("--seat-visibility", String(seat.opacity));
        seat.el.dataset.departing = "true";
      } else {
        if (seat.el.dataset.departing) delete seat.el.dataset.departing;
        const arrival = drawActive && flights.find(entry => entry.seatId === id);
        if (seat.show && arrival && t < arrival.end) {
          seat.arriving = seat.moving = true;
          const local = Math.max(0, (t - arrival.start) / (arrival.end - arrival.start));
          const from = id.startsWith("rival") ? seats["rival-deck"] : seats["my-deck"];
          const travel = (1 - local) ** 2.4;
          seat.x += (from.baseX - seat.baseX) * travel;
          seat.z += (from.baseZ - seat.baseZ) * travel;
          seat.lift = .28 * Math.sin(local * Math.PI);
          seat.scale = 1 - .28 * travel;
          if (!id.endsWith("-hidden")) turn = 175 * (1 - clamp((local - .08) / .86, 0, 1)) ** 1.65;
        } else if (seat.show && positions && strike!.attackers.includes(id)) {
          seat.moving = true;
          const target = id.startsWith("my-") ? seats["rival-creature"] : seats["my-creature"];
          const gap = Math.max(.18, Math.abs(seat.baseZ - target.baseZ) - (seat.height + target.height) / 200);
          seat.z += Math.sign(target.baseZ - seat.baseZ) * (gap / strike!.attackers.length + .015) * positions.reach;
          seat.lift = positions.lift;
          seat.pitch = -.14 * positions.reach * Math.sign(seat.baseZ);
        }
      }
      const queued = seat.arriving && flights.some(arrival => arrival.seatId === id && t <= arrival.start);
      if (seat.queued !== queued) {
        seat.queued = queued;
        seat.el.toggleAttribute("data-queued-card", queued);
      }
      if (seat.turn !== turn) {
        seat.turn = turn;
        seat.el.toggleAttribute("data-turning-card", turn > 0);
        seat.el.style.setProperty("--card-turn", turn + "deg");
      }
      if (interacting.has(seat) || settling || seat.hadGlare || hover?.seat === seat || gesture?.seat === seat) {
        const intensity = !visual && !reduced ? clamp(seat.pose.lift.value * .46, 0, .23) : 0;
        seat.el.style.setProperty("--card-glare-opacity", String(intensity));
        seat.el.style.setProperty("--card-glare-x", (seat.roll * 130) + "%");
        seat.el.style.setProperty("--card-glare-y", (-seat.pitch * 130) + "%");
        seat.hadGlare = intensity > 0;
      }
      place(seat);
    }
    root.dispatchEvent(new Event("arena:pose"));
    return springActive;
  }

  const clock = createAnimationController({ render, signal });
  function dropHover() {
    if (!hover) return;
    const { seat } = hover;
    seat.pose.pitch.target = seat.pose.roll.target = seat.pose.lift.target = 0;
    interacting.add(seat);
    delete seat.el.dataset.hoverCard;
    hover = null;
    clock.request();
  }
  function finishGesture() {
    if (!gesture) return;
    const { button, seat, id, moving } = gesture;
    gesture = null;
    if (moving) {
      suppressClick = button;
      delete seat.el.dataset.dragCard;
      for (const channel of Object.values(seat.pose)) channel.target = 0;
      interacting.add(seat);
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
      clock.request();
    }
  }
  function hitCard(target: EventTarget | null): Card | null {
    const button = target instanceof Element ? target.closest<HTMLButtonElement>("button.arena-face") : null;
    const id = button?.closest<HTMLElement>("[data-seat]")?.dataset.seat;
    const seat = id ? seats[id] : undefined;
    return seat?.show && !seat.eliminated && button ? { seat, button } : null;
  }
  function tilt(event: PointerEvent, seat: Seat, rect: DOMRect) {
    seat.pose.roll.target = clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1) * MAX_TILT;
    seat.pose.pitch.target = clamp(1 - (event.clientY - rect.top) / rect.height * 2, -1, 1) * MAX_TILT;
    seat.pose.lift.target = .32;
  }

  root.addEventListener("pointermove", event => {
    if (locked || reduce.matches || root.hasAttribute("data-overlay-open")) return;
    if (gesture?.id === event.pointerId) {
      const dx = event.clientX - gesture.startX, dy = event.clientY - gesture.startY;
      if (!gesture.moving && Math.hypot(dx, dy) >= 6) {
        dropHover();
        gesture.moving = true;
        gesture.seat.el.dataset.dragCard = "true";
        gesture.button.setPointerCapture(event.pointerId);
        interacting.add(gesture.seat);
      }
      if (gesture.moving) {
        const position = pointerOnTable(event.clientX, event.clientY, gesture.bounds);
        const { pose } = gesture.seat;
        pose.x.target = clamp(position.x - gesture.start.x, -3.2, 3.2);
        pose.z.target = clamp(position.z - gesture.start.z, -1.35, 1.35);
        pose.roll.target = clamp((pose.x.target - pose.x.value) * .38, -MAX_TILT, MAX_TILT);
        pose.pitch.target = clamp((pose.z.value - pose.z.target) * .5, -MAX_TILT, MAX_TILT);
        pose.lift.target = .52;
        interacting.add(gesture.seat);
        clock.request();
      }
      return;
    }
    if (event.pointerType === "touch") return;
    const card = hitCard(event.target);
    if (hover?.seat !== card?.seat) {
      dropHover();
      if (card) {
        hover = { ...card, rect: card.button.getBoundingClientRect() };
        card.seat.el.dataset.hoverCard = "true";
        interacting.add(card.seat);
      }
    }
    if (hover) {
      tilt(event, hover.seat, hover.rect);
      interacting.add(hover.seat);
      clock.request();
    }
  }, { signal });
  root.addEventListener("pointerleave", dropHover, { signal });
  root.addEventListener("pointerdown", event => {
    suppressClick = null;
    if (event.button !== 0 || !event.isPrimary || locked || reduce.matches || root.hasAttribute("data-overlay-open")) return;
    const card = hitCard(event.target);
    if (!card) return;
    const bounds = world.getBoundingClientRect();
    gesture = { ...card, id: event.pointerId, bounds, start: pointerOnTable(event.clientX, event.clientY, bounds), startX: event.clientX, startY: event.clientY, moving: false };
  }, { signal });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    window.addEventListener(type, event => {
      if (gesture?.id === event.pointerId) finishGesture();
    }, { signal });
  }
  root.addEventListener("dragstart", event => { if (hitCard(event.target)) event.preventDefault(); }, { signal });
  root.addEventListener("click", event => {
    const button = event.target instanceof Element ? event.target.closest("button.arena-face") : null;
    if (button && (locked || button === suppressClick && event.detail > 0)) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick = null;
    }
    if (button) dropHover();
  }, { capture: true, signal });

  function playback() {
    root.toggleAttribute("data-motion-paused", paused || document.hidden);
    clock.setPlayback(paused, speed);
  }
  document.addEventListener("visibilitychange", playback, { signal });
  reduce.addEventListener("change", () => { dropHover(); finishGesture(); phaseStarted = true; clock.request(); }, { signal });
  signal.addEventListener("abort", () => { finishGesture(); observer.disconnect(); }, { once: true });

  return {
    FIELD, seats,
    setPlayback(nextPaused: boolean, nextSpeed: number, overlay: boolean) {
      paused = nextPaused;
      speed = nextSpeed;
      root.toggleAttribute("data-overlay-open", overlay);
      if (overlay) {
        dropHover();
        finishGesture();
      }
      playback();
    },
    play({ actions, impact, impactStrength, phaseDuration, decks }: ArenaMotion) {
      dropHover();
      finishGesture();
      for (const seat of interacting) {
        for (const channel of Object.values(seat.pose)) channel.value = channel.velocity = channel.target = 0;
      }
      interacting.clear();
      for (const [id, seat] of Object.entries(seats)) {
        if (seat.kind === "deck") seat.stock = decks[id.startsWith("my-") ? "my" : "rival"];
        else {
          seat.occupied = seat.el.dataset.occupied === "true";
          seat.eliminated = seat.el.dataset.eliminated === "true";
          delete seat.el.dataset.hitTarget;
        }
      }
      delete world.dataset.impact;
      world.style.removeProperty("--arena-shake-x");
      world.style.removeProperty("--arena-shake-y");
      const strike = actions.find(action => action.type === "attack");
      activePhase = {
        flights: actions.filter(action => action.type === "draw"),
        reveals: actions.filter(action => action.type === "reveal").map(action => (action as { seatId: string }).seatId),
        exits: actions.filter(action => action.type === "destroy").map(action => (action as { seatId: string }).seatId),
        strike, impact, impactStrength, didImpact: false,
      };
      world.toggleAttribute("data-impact-pending", Boolean(strike) && !reduce.matches);
      phaseStarted = true;
      return clock.play(phaseDuration);
    },
  };
}
