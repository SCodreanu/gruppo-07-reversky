import type { BattleDetail, BattleEvent } from "@/lib/api/contracts";
import type { Badge, Phase, Side } from "@/lib/battle/timeline";

export type EffectCue = { targetSeat: string; tone: Badge["tone"]; afterEntry?: boolean };
function sidePrefix(side: Side): string {
  return side === "me" ? "my" : "rival";
}

export function eventPrefix(event: BattleEvent, mySide: BattleDetail["mySide"]): "my" | "rival" | null {
  if (event.side !== "CHALLENGER" && event.side !== "OPPONENT") return null;
  return event.side === mySide ? "my" : "rival";
}

export function eventIsForSide(event: BattleEvent, side: Side, mySide: BattleDetail["mySide"]): boolean {
  if (event.side !== "CHALLENGER" && event.side !== "OPPONENT") return false;
  const eventSide = side === "me" ? mySide : mySide === "CHALLENGER" ? "OPPONENT" : "CHALLENGER";
  return event.side === eventSide;
}

export function shieldEffectTargets(event: BattleEvent, creatureName: string): boolean {
  if (event.type !== "EFFECT_TRIGGERED" && event.type !== "HIDDEN_TRIGGERED") return false;
  const data = event.data ?? {};
  const description = typeof data.description === "string" ? data.description
    : typeof data.effect === "string" ? data.effect : "";
  const explicitlyReducesDamage = /\bprevents\s+[1-9]\d*\b.*\bdamage\b|\btakes\s+[1-9]\d*\s+(?:(?:points?)\s+less\s+(?:damage|from)|less\s+damage)\b|\bhalves the damage from\b|\babsorbs?\s+[1-9]\d*\s+damage\b/i.test(description);
  if (!explicitlyReducesDamage) return false;
  if (data.card === creatureName) return true;
  if (event.type === "HIDDEN_TRIGGERED") {
    return description.match(/\bto\s+(.+)$/i)?.[1] === creatureName;
  }
  return false;
}

export function attackWasFullyBlocked(phase: Phase, side: Side, mySide: BattleDetail["mySide"], creatureName: string): boolean {
  return phase.events.some(event => event.type === "DAMAGE_DEALT" && event.data?.amount === 0 && event.data?.target === creatureName
    && !eventIsForSide(event, side, mySide)
    && phase.events.some(attack => attack.type === "ATTACK_COMPUTED" && attack.side === event.side
      && typeof attack.data?.total === "number" && attack.data.total > 0));
}

export function effectCuesForPhase(phase: Phase, mySide: BattleDetail["mySide"]): EffectCue[] {
  const creatures = (["me", "opponent"] as const).flatMap(side => {
    const creature = phase.board[side].creature;
    return creature ? [{ name: creature.name, side, seatId: sidePrefix(side) + "-creature" }] : [];
  });
  const cues: EffectCue[] = [];
  for (const event of phase.events) {
    if (!["EFFECT_TRIGGERED", "HIDDEN_TRIGGERED", "ITEM_CONSUMED", "SPELL_RESOLVED"].includes(event.type ?? "")) continue;
    const data = event.data ?? {};
    const description = typeof data.description === "string" ? data.description
      : typeof data.effect === "string" ? data.effect : "";
    const prefix = eventPrefix(event, mySide);
    if (!prefix) continue;
    const eventSide: Side = prefix === "my" ? "me" : "opponent";
    const damageTarget = description.match(/deals\s+\d+\s+damage to (.+?) \(DEF\s+-?\d+\)/i)?.[1];
    const explicitTarget = [data.target, data.creature].find(value => typeof value === "string") as string | undefined;
    const eventCard = typeof data.card === "string" ? data.card : undefined;
    let targetName = damageTarget ?? explicitTarget;
    if (!targetName && event.type === "HIDDEN_TRIGGERED") {
      targetName = creatures.find(creature => description.includes(creature.name))?.name;
    }
    if (!targetName && eventCard && creatures.some(creature => creature.name === eventCard)) targetName = eventCard;
    if (!targetName) continue;
    const target = creatures.find(creature => creature.name === targetName && creature.side === (damageTarget ? (eventSide === "me" ? "opponent" : "me") : eventSide))
      ?? creatures.find(creature => creature.name === targetName);
    if (!target) continue;

    const statSigns = [...description.matchAll(/([+−-])\d+\s+(?:ATK|DEF)/g)].map(match => match[1]);
    const tone: Badge["tone"] = /damage|to 0|prevents|reduces|less|stays at/i.test(description) || statSigns.some(sign => sign !== "+")
      ? (/prevents|reduces|less|stays at/i.test(description) ? "up" : "down")
      : statSigns.includes("+") ? "up" : "neutral";

    cues.push({ targetSeat: target.seatId, tone });
  }
  return cues;
}

export function arrivalSeatForEvent(event: BattleEvent, mySide: BattleDetail["mySide"]): string | null {
  if (event.side !== "CHALLENGER" && event.side !== "OPPONENT") return null;
  const prefix = event.side === mySide ? "my" : "rival";
  switch (event.type) {
    case "CARD_DRAWN":
      switch (event.data?.cardType) {
        case "SPELL": return prefix + "-spell";
        case "TERRAIN": return prefix + "-terrain";
        case "ITEM": return prefix + "-item";
        default: return null;
      }
    case "CREATURE_ENTERED": return prefix + "-creature";
    case "HIDDEN_SET": return prefix + "-hidden";
    default: return null;
  }
}

export function seatIsOccupied(phase: Phase, id: string): boolean {
  const separator = id.indexOf("-");
  const side = id.slice(0, separator) === "my" ? phase.board.me : phase.board.opponent;
  switch (id.slice(separator + 1)) {
    case "creature": return Boolean(side.creature && !side.creature.eliminated);
    case "hidden": return side.hidden > 0 || Boolean(side.revealedHidden);
    case "item": return Boolean(side.item);
    case "terrain": return Boolean(side.terrain);
    case "spell": return Boolean(side.spell);
    default: return false;
  }
}
