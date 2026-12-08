"use client";

import { PortalLoading } from "@/components/portal-loading";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Brand } from "@/components/brand-mark";
import { CardDetailDialog } from "@/components/cards/card-detail-dialog";
import { CardFace, cardFrameClass } from "@/components/cards/card-tile";
import { ProfileAvatar } from "@/components/home/profile-avatar";
import type { BattleDetail, BattleEvent, CatalogCard } from "@/lib/api/contracts";
import { shownLife, type Badge, type FieldCreature, type Phase, type Side, type Timeline } from "@/lib/battle/timeline";
import { DECK_LAYERS } from "./arena-projection";
import { ArenaViewport } from "./arena-viewport";
import { modeLabel, winnerLabel, type CardLookup } from "./use-battle";
import "./arena-table.css";

const PHASE_MS: Record<Phase["kind"], number> = { deploy: 1700, effects: 1500, battle: 1900, after: 1500, points: 1700, end: 1500 };
const BACK = "/images/arena/reversky-back.webp";
const SLOTS_KEY = "reversky:arena:empty-slots";
const ROTATE_QUERY = "(width < 600px) and (orientation: portrait)";
const ICONS = {
  previous: "m15 18-6-6 6-6", next: "m9 18 6-6-6-6",
  play: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
  pause: "M7 3h3v18H7z M14 3h3v18h-3z", skip: "m5 5 12 7-12 7z M20 5v14",
  log: "M3 5h.01 M3 12h.01 M3 19h.01 M8 5h13 M8 12h13 M8 19h13",
  close: "m18 6-12 12 M6 6l12 12", slots: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
  phone: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M12 18h.01",
};
type Player = { name: string; avatar: number; you: boolean };
type Inspected = { card: CatalogCard; creature?: FieldCreature; label?: string; seatId: string };
type EffectCue = { sourceSeat?: string; targetSeat: string; tone: Badge["tone"]; afterEntry?: boolean };
type PlayerOutcome = "winner" | "loser" | "draw";

function outcomeForSide(outcome: BattleDetail["outcome"], side: Side): PlayerOutcome | undefined {
  if (!outcome) return undefined;
  if (outcome === "DRAW") return "draw";
  return (side === "me") === (outcome === "WIN") ? "winner" : "loser";
}

function sidePrefix(side: Side): string {
  return side === "me" ? "my" : "rival";
}

function eventPrefix(event: BattleEvent, mySide: BattleDetail["mySide"]): string | null {
  if (event.side !== "CHALLENGER" && event.side !== "OPPONENT") return null;
  return event.side === mySide ? "my" : "rival";
}

function eventIsForSide(event: BattleEvent, side: Side, mySide: BattleDetail["mySide"]): boolean {
  if (event.side !== "CHALLENGER" && event.side !== "OPPONENT") return false;
  const eventSide = side === "me" ? mySide : mySide === "CHALLENGER" ? "OPPONENT" : "CHALLENGER";
  return event.side === eventSide;
}

function shieldEffectTargets(event: BattleEvent, creatureName: string): boolean {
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

function attackWasFullyBlocked(phase: Phase, side: Side, mySide: BattleDetail["mySide"], creatureName: string): boolean {
  return phase.events.some(event => event.type === "DAMAGE_DEALT" && event.data?.amount === 0 && event.data?.target === creatureName
    && !eventIsForSide(event, side, mySide)
    && phase.events.some(attack => attack.type === "ATTACK_COMPUTED" && attack.side === event.side
      && typeof attack.data?.total === "number" && attack.data.total > 0));
}

function effectCuesForPhase(phase: Phase, mySide: BattleDetail["mySide"]): EffectCue[] {
  const creatures = (["me", "opponent"] as const).flatMap(side => {
    const creature = phase.board[side].creature;
    return creature ? [{ name: creature.name, side, seatId: sidePrefix(side) + "-creature" }] : [];
  });
  const sources: { name: string; seatId: string }[] = [];
  const addSource = (name: unknown, seatId: string) => {
    if (typeof name === "string" && name.length) sources.push({ name, seatId });
  };

  for (const side of ["me", "opponent"] as const) {
    const state = phase.board[side];
    const prefix = sidePrefix(side);
    addSource(state.terrain, prefix + "-terrain");
    addSource(state.item, prefix + "-item");
    addSource(state.revealedHidden, prefix + "-hidden");
    addSource(state.spell, prefix + "-spell");
    if (state.creature) addSource(state.creature.name, prefix + "-creature");
  }
  for (const event of phase.events) {
    const prefix = eventPrefix(event, mySide);
    if (!prefix) continue;
    const card = event.data?.card;
    switch (event.type) {
      case "SPELL_RESOLVED": addSource(card, prefix + "-spell"); break;
      case "HIDDEN_TRIGGERED": addSource(card, prefix + "-hidden"); break;
      case "TERRAIN_PLACED": addSource(card, prefix + "-terrain"); break;
      case "ITEM_PLACED":
      case "ITEM_CONSUMED": addSource(card, prefix + "-item"); break;
    }
  }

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

    let sourceSeat: string | undefined;
    if (event.type === "HIDDEN_TRIGGERED" || event.type === "ITEM_CONSUMED" || event.type === "SPELL_RESOLVED") {
      const slot = event.type === "HIDDEN_TRIGGERED" ? "hidden" : event.type === "ITEM_CONSUMED" ? "item" : "spell";
      if (typeof data.card === "string") sourceSeat = prefix + "-" + slot;
    } else {
      const parenthetical = [...description.matchAll(/\(([^()]*)\)/g)].at(-1)?.[1] ?? "";
      const fromClause = description.match(/\bfrom\s+(.+)$/i)?.[1] ?? "";
      const candidate = sources.filter(source => source.name !== targetName && description.includes(source.name))
        .sort((a, b) => Number(parenthetical.includes(b.name)) - Number(parenthetical.includes(a.name))
          || Number(fromClause.includes(b.name)) - Number(fromClause.includes(a.name))
          || b.name.length - a.name.length)[0];
      sourceSeat = candidate?.seatId;
      if (!sourceSeat && damageTarget && eventCard) {
        sourceSeat = creatures.find(creature => creature.name === eventCard && creature.side === eventSide)?.seatId;
      }
    }
    cues.push({ sourceSeat: sourceSeat === target.seatId ? undefined : sourceSeat, targetSeat: target.seatId, tone });
  }
  return [...new Map(cues.map(cue => [`${cue.sourceSeat ?? ""}:${cue.targetSeat}:${cue.tone}`, cue])).values()];
}

function arrivalSeatForEvent(event: BattleEvent, mySide: BattleDetail["mySide"]): string | null {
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
    case "HIDDEN_TRIGGERED": return prefix + "-hidden";
    case "SPELL_RESOLVED": return prefix + "-spell";
    case "TERRAIN_PLACED": return prefix + "-terrain";
    case "ITEM_PLACED": return prefix + "-item";
    default: return null;
  }
}

function seatIsOccupied(phase: Phase, id: string): boolean {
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

function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg className="hud-icon" aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill={name === "play" || name === "pause" ? "currentColor" : "none"}><path d={ICONS[name]} /></svg>;
}

export function ArenaHeader({ mode, title }: { mode: string; title: ReactNode }) {
  return <header className="arena-topbar" data-hud>
    <div className="arena-brand"><Brand wordmark href="/home" /><span>{mode}</span></div>
    <h1 className="display-type">{title}</h1>
    <Link href="/battles" aria-label="Back to Arena"><Icon name="previous" /><span>Back to Arena</span></Link>
  </header>;
}

function subscribeToRotation(update: () => void) {
  const media = window.matchMedia(ROTATE_QUERY);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
const needsRotation = () => window.matchMedia(ROTATE_QUERY).matches;
const noRotation = () => false;

export function BattleRotationNotice() {
  const portrait = useSyncExternalStore(subscribeToRotation, needsRotation, noRotation);
  const [unavailable, setUnavailable] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const orientation = portrait ? window.screen.orientation as ScreenOrientation & { lock?: (orientation: "landscape") => Promise<void> } : undefined;
  const canRotate = orientation?.lock && document.fullscreenEnabled && !unavailable;
  async function rotate() {
    let entered = false;
    try {
      if (!document.fullscreenElement) { await document.documentElement.requestFullscreen(); entered = true; }
      await orientation?.lock?.("landscape");
    } catch {
      if (entered && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setUnavailable(true);
      title.current?.focus();
    }
  }
  return <section className="arena-rotate" aria-labelledby="turn-title">
    <header><Brand wordmark href="/home" /><Link href="/battles" aria-label="Back to Arena"><Icon name="previous" />Back</Link></header>
    <div className="arena-rotate-content"><span className="arena-phone"><Icon name="phone" /></span>
      <h1 className="display-type" id="turn-title" ref={title} tabIndex={-1}>Rotate your device</h1>
      <p>Turn your phone to landscape.</p>
      {canRotate && <button className="button button--quiet" type="button" onClick={() => void rotate()}>Rotate for me</button>}
    </div>
  </section>;
}

function useSlotPreference() {
  const [override, setOverride] = useState<boolean>();
  const initial = useSyncExternalStore(() => () => {}, () => {
    try { return localStorage.getItem(SLOTS_KEY) !== "hidden"; } catch { return true; }
  }, () => true);
  const visible = override ?? initial;
  function toggle() {
    const next = !visible;
    setOverride(next);
    try { localStorage.setItem(SLOTS_KEY, next ? "shown" : "hidden"); } catch { /* The preference still applies to this visit. */ }
  }
  return [visible, toggle] as const;
}

function PlayerChip({ player, life, previousLife, maximum, badges, phaseIndex, animateLife, outcome }: { player: Player; life: number; previousLife?: number; maximum: number; badges: Badge[]; phaseIndex: number; animateLife: boolean; outcome?: PlayerOutcome }) {
  const hit = badges.some(badge => badge.target === "player" && badge.tone === "down" && badge.text.includes("PV"));
  const currentLife = shownLife(life);
  const lifeFrom = previousLife === undefined ? currentLife : shownLife(previousLife);
  const countLife = animateLife && previousLife !== undefined && lifeFrom > currentLife;
  const lifeStyle = countLife ? { "--arena-life-from": String(lifeFrom), "--arena-life-to": String(currentLife) } as CSSProperties : undefined;
  return <div className={`hud-player hud-scrim ${player.you ? "hud-self" : "hud-rival"}`} data-hud data-badge={badges.length ? "true" : undefined} data-hit={hit ? "true" : undefined} data-outcome={outcome}>
    <span className="hud-avatar" key={hit ? `hit-${phaseIndex}` : "avatar"}><ProfileAvatar index={player.avatar} className="arena-avatar" /></span>
    <div className="hud-player-data"><div className="hud-player-line"><strong className="hud-player-name">{player.name}</strong><span className="hud-player-role">{player.you ? "You" : "Opponent"}</span></div>
      <div className="hud-life"><span aria-hidden="true"><span className="arena-life-count" data-life-counting={countLife ? "true" : undefined} style={lifeStyle} key={phaseIndex}><span className="arena-life-count-value">{currentLife}</span></span> / {maximum} HP</span><meter min={0} max={maximum} value={Math.min(maximum, currentLife)} aria-label={`${player.name}, ${currentLife} of ${maximum} hit points`} /></div>
    </div>
    {badges.length > 0 && <span className="arena-player-badges" aria-hidden="true">{badges.map((badge, badgeIndex) => <span className={`arena-player-badge is-${badge.tone}`} key={`${phaseIndex}-${badgeIndex}`}>{badge.text}</span>)}</span>}
  </div>;
}

function Seat({ id, label, name, card, exitCard, exitKind, creature, hidden, showEmpty, inspect, spell, inspecting = false, effectTone, effectAfterEntry = false, shielded = false, outcome, eliminatedEvent = false, arriving = false, arrivalStep = 0, badges = [], badgeStep = 0, atkFrom, defFrom, woundLevel, afterEntry = false }: {
  id: string; label?: string; name?: string | null; card?: CatalogCard; creature?: FieldCreature;
  exitCard?: CatalogCard; exitKind?: "consume" | "replace";
  hidden?: boolean; showEmpty?: boolean; inspect: (detail: Inspected, source: HTMLButtonElement) => void; spell?: boolean; inspecting?: boolean;
  effectTone?: Badge["tone"]; effectAfterEntry?: boolean; shielded?: boolean;
  outcome?: PlayerOutcome; eliminatedEvent?: boolean;
  arriving?: boolean; arrivalStep?: number;
  badges?: Badge[]; badgeStep?: number;
  atkFrom?: number; defFrom?: number;
  woundLevel?: "worn" | "critical";
  afterEntry?: boolean;
}) {
  const filled = Boolean(name || hidden || card || exitCard);
  const terrain = id.endsWith("terrain");
  const damaged = badges.some(badge => badge.tone === "down" && badge.target === "creature" && badge.text.includes("DEF"));
  return <figure className={`arena-seat${terrain ? " arena-terrain" : ""}${spell ? " arena-spell" : ""}`} data-seat={id} data-occupied={filled} data-eliminated={creature?.eliminated || undefined} data-death-event={eliminatedEvent ? "true" : undefined} data-badge={badges.length ? "true" : undefined} data-damaged={damaged || undefined} data-wounded={woundLevel} data-effect-aura={effectTone} data-aura-after-entry={effectAfterEntry ? "true" : undefined} data-shielded={shielded ? "true" : undefined} data-outcome={outcome}>
    <div className="arena-card-motion" data-card-inspecting={inspecting ? "true" : undefined} data-exiting={!card && exitCard ? "true" : undefined} data-exit-kind={!card && exitCard ? exitKind : undefined} data-revealing={id.endsWith("-hidden") && arriving && card ? "true" : undefined} data-arriving={arriving ? "true" : undefined} data-arrival-step={arriving ? arrivalStep % 2 : undefined} data-flip={arriving && card ? "true" : undefined}>
      {card ? <button key={spell ? name : undefined} className={cardFrameClass(card, "arena-face")} type="button" onClick={event => inspect({ card, creature, label, seatId: id }, event.currentTarget)} aria-label={card.name + (creature ? ", ATK " + Math.max(0, creature.atk) + ", DEF " + Math.max(0, creature.def) : "") + ": show the card details"}>
        <CardFace card={card} sizes="220px" priority stats={creature ? { atk: Math.max(0, creature.atk), def: Math.max(0, creature.def), atkFrom, atkKey: badgeStep, atkAfterEntry: afterEntry, defFrom, defKey: badgeStep, defAfterEntry: afterEntry } : undefined} />
        {woundLevel && <span className="arena-wound-overlay" data-severity={woundLevel} aria-hidden="true" />}
      </button> : exitCard ? <div className={cardFrameClass(exitCard, "arena-face")} aria-hidden="true"><CardFace card={exitCard} sizes="220px" /></div>
        : hidden ? <Image className="arena-back" src={BACK} width={460} height={644} alt="Face-down hidden card" unoptimized />
        : name ? <div className="arena-etched">{name}</div> : showEmpty && label ? <div className="arena-etched">{label}</div> : null}
    </div>
    {card && exitCard && <div className="arena-card-motion arena-card-exit" data-exiting="true" data-exit-kind={exitKind} aria-hidden="true"><div className={cardFrameClass(exitCard, "arena-face")}><CardFace card={exitCard} sizes="220px" /></div></div>}
    {shielded && <span key={badgeStep} className="arena-shield-ring" data-after-entry={effectAfterEntry ? "true" : undefined} aria-hidden="true" />}
    {badges.map((badge, badgeIndex) => <span className={`arena-combat-badge is-${badge.tone}`} data-after-entry={afterEntry ? "true" : undefined} key={`${badgeStep}-${badgeIndex}`} aria-hidden="true">{badge.text}</span>)}
    {filled && label && <figcaption>{label}</figcaption>}
    {eliminatedEvent && <span key={badgeStep} className="arena-eliminated">Eliminated</span>}
  </figure>;
}

function Deck({ id, drawn, total, outcome }: { id: string; drawn: number; total: number; outcome?: PlayerOutcome }) {
  const visibleLayers = Math.max(1, DECK_LAYERS - drawn);
  const empty = total > 0 && drawn >= total;
  return <figure className="arena-seat arena-deck" data-seat={id} data-occupied="true" data-empty={empty ? "true" : undefined} data-outcome={outcome} style={{ "--deck-scale": String(visibleLayers / DECK_LAYERS) } as CSSProperties}>
    <Image className="arena-deck-fallback" src={BACK} width={460} height={644} alt="" unoptimized />
    {empty && <span className="arena-deck-empty" aria-hidden="true" />}
    <figcaption>Deck</figcaption>
  </figure>;
}

function SideSeats({ side, mySide, phase, previousPhase, animateStats, cards, showEmpty, inspect, inspectionSeat, arrivals, arrivalStep, drawn, deckTotal, badgeStep, effectCues, resultOutcome }: {
  side: Side; mySide: BattleDetail["mySide"]; phase: Phase; cards: CardLookup; showEmpty: boolean; inspect: (detail: Inspected, source: HTMLButtonElement) => void; inspectionSeat?: string;
  arrivals: string[]; arrivalStep: number; drawn: number; deckTotal: number; badgeStep: number;
  effectCues: EffectCue[]; resultOutcome?: PlayerOutcome;
  previousPhase?: Phase; animateStats: boolean;
}) {
  const state = phase.board[side];
  const prefix = side === "me" ? "my" : "rival";
  const find = (name: string | null | undefined) => name ? cards[side].get(name) ?? cards.any.get(name) : undefined;
  const arriving = (slot: string) => arrivals.includes(prefix + "-" + slot);
  const itemWasConsumed = phase.events.some(event => event.type === "ITEM_CONSUMED" && eventIsForSide(event, side, mySide));
  const consumedItem = itemWasConsumed && previousPhase?.board[side].item !== state.item ? previousPhase?.board[side].item : null;
  const replacedTerrain = phase.events
    .filter(event => event.type === "TERRAIN_PLACED" && typeof event.data?.replaced === "string")
    .map(event => String(event.data?.replaced))
    .find(name => previousPhase?.board[side].terrain === name && state.terrain !== name);
  const exitingTerrain = replacedTerrain ? find(replacedTerrain) : undefined;
  const creature = state.creature ?? undefined;
  const eliminatedEvent = phase.events.some(event => event.type === "CREATURE_DIED" && eventIsForSide(event, side, mySide));
  const badges = phase.badges.filter(badge => badge.side === side && badge.target === "creature");
  const effectCue = effectCues.findLast(cue => cue.targetSeat === prefix + "-creature");
  const creatureName = creature?.name;
  const shielded = creatureName !== undefined && phase.events.some(event => eventIsForSide(event, side, mySide) && shieldEffectTargets(event, creatureName));
  const fullyBlockedAttack = creatureName !== undefined && attackWasFullyBlocked(phase, side, mySide, creatureName);
  const afterEntry = arrivals.some(id => id.endsWith("-creature")) && badges.length > 0;
  const creatureEffectAfterEntry = effectCue?.afterEntry ?? (afterEntry || (arriving("creature") && shielded));
  const previousCreature = previousPhase?.board[side].creature;
  const previousAtk = previousCreature && creature && previousCreature.name === creature.name ? Math.max(0, previousCreature.atk) : undefined;
  const currentAtk = creature ? Math.max(0, creature.atk) : undefined;
  const atkFrom = animateStats && previousAtk !== undefined && currentAtk !== undefined && previousAtk !== currentAtk ? previousAtk : undefined;
  const previousDef = previousCreature && creature && previousCreature.name === creature.name ? Math.max(0, previousCreature.def) : undefined;
  const currentDef = creature ? Math.max(0, creature.def) : undefined;
  const defFrom = animateStats && badges.some(badge => badge.tone === "down" && badge.text.includes("DEF"))
    && previousDef !== undefined && currentDef !== undefined && previousDef > currentDef ? previousDef : undefined;
  const lowDefThreshold = creature ? Math.max(1, Math.min(3, Math.round(creature.baseDef * 0.25))) : 0;
  const woundLevel = creature && currentDef !== undefined && currentDef < creature.baseDef && currentDef <= lowDefThreshold
    ? currentDef <= 1 ? "critical" as const : "worn" as const : undefined;
  return <>
    <Seat id={prefix + "-creature"} name={creature?.name} card={find(creature?.name)} creature={creature} inspect={inspect} inspecting={inspectionSeat === prefix + "-creature"} effectTone={effectCue?.tone ?? badges.at(-1)?.tone} effectAfterEntry={creatureEffectAfterEntry} shielded={shielded || fullyBlockedAttack} outcome={resultOutcome} eliminatedEvent={eliminatedEvent} arriving={arriving("creature")} arrivalStep={arrivalStep} badges={badges} badgeStep={badgeStep} atkFrom={atkFrom} defFrom={defFrom} woundLevel={woundLevel} afterEntry={afterEntry && badges.length > 0} />
    <Seat id={prefix + "-hidden"} label={state.revealedHidden ? "Hidden revealed" : "Hidden"} name={state.revealedHidden} card={find(state.revealedHidden)} hidden={!state.revealedHidden && state.hidden > 0} showEmpty={showEmpty} inspect={inspect} inspecting={inspectionSeat === prefix + "-hidden"} outcome={resultOutcome} arriving={arriving("hidden")} arrivalStep={arrivalStep} />
    <Seat id={prefix + "-item"} label="Item" name={state.item} card={find(state.item)} exitCard={consumedItem ? find(consumedItem) : undefined} exitKind="consume" showEmpty={showEmpty} inspect={inspect} inspecting={inspectionSeat === prefix + "-item"} outcome={resultOutcome} arriving={arriving("item")} arrivalStep={arrivalStep} />
    <Seat id={prefix + "-terrain"} label="Terrain" name={state.terrain} card={find(state.terrain)} exitCard={exitingTerrain} exitKind="replace" showEmpty={showEmpty} inspect={inspect} inspecting={inspectionSeat === prefix + "-terrain"} outcome={resultOutcome} arriving={arriving("terrain")} arrivalStep={arrivalStep} />
    <Deck id={prefix + "-deck"} drawn={drawn} total={deckTotal} outcome={resultOutcome} />
    <Seat id={prefix + "-spell"} label="Spell" name={state.spell} card={find(state.spell)} inspect={inspect} inspecting={inspectionSeat === prefix + "-spell"} outcome={resultOutcome} spell arriving={arriving("spell")} arrivalStep={arrivalStep} />
  </>;
}

function Log({ timeline, index, close, jump }: { timeline: Timeline; index: number; close: () => void; jump: (tick: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<HTMLElement>(null);
  const logged = timeline.phases.map((phase, tick) => ({ phase, tick })).filter(({ phase, tick }) => tick <= index && phase.events.some(event => event.message));
  const current = logged.at(-1)?.tick;
  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest" }); }, [index]);
  return <dialog data-hud className="hud-dialog" aria-labelledby="battle-log-title" ref={dialog} onCancel={event => { event.preventDefault(); close(); }}>
    <header className="hud-dialog-heading"><h2 id="battle-log-title">Battle log</h2><button className="hud-button" type="button" onClick={close} aria-label="Close the log"><Icon name="close" /></button></header>
    <div className="hud-log-history" tabIndex={0} aria-label="Round history">
      {logged.map(({ phase, tick }) => <section key={tick} className="hud-log-round" aria-current={tick === current ? "step" : undefined} ref={tick === current ? active : undefined}>
        <h3><button className="hud-log-jump" type="button" onClick={() => jump(tick)} title="Go to this moment">Round {phase.round} / {phase.label}</button></h3><ul>{phase.events.filter(event => event.message).map((event, i) => <li key={i}>{event.message}</li>)}</ul>
      </section>)}
      {logged.length === 0 && <p className="hud-log-empty">Nothing has happened yet.</p>}
    </div>
  </dialog>;
}

function ResultDialog({ battle, dismiss }: { battle: BattleDetail; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);
  return <dialog data-hud className="arena-end" aria-labelledby="arena-end-title" ref={dialog} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <p>Match over</p>
    <h2 className="display-type" id="arena-end-title">{winnerLabel(battle)}</h2>
    <Link className="button" href={`/battles/${battle.id}`}>See the result</Link>
    <button className="hud-end-review" type="button" onClick={dismiss}>Review the battle</button>
  </dialog>;
}

export function BattleTable({ battle, timeline, cards, replay, players }: { battle: BattleDetail; timeline: Timeline; cards: CardLookup; replay: boolean; players: Record<Side, Player> }) {
  const [sceneReady, setSceneReady] = useState(false);
  const showScene = useCallback(() => setSceneReady(true), []);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const [inspectionMotion, setInspectionMotion] = useState<{ seatId: string; x: number; y: number; scale: number; returning?: boolean } | null>(null);
  const inspectionTimer = useRef<number | null>(null);
  const inspectionReturnTimer = useRef<number | null>(null);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [showEmpty, toggleEmpty] = useSlotPreference();
  const [manualIndex, setManualIndex] = useState(-1);
  const [resultDismissed, setResultDismissed] = useState(false);
  const portrait = useSyncExternalStore(subscribeToRotation, needsRotation, noRotation);
  const last = timeline.phases.length - 1;
  const phase = timeline.phases[index];
  const atEnd = index >= last;
  const atCompletedEnd = phase.kind === "end" && battle.completed;
  const meOutcome = atCompletedEnd ? outcomeForSide(battle.outcome, "me") : undefined;
  const opponentOutcome = atCompletedEnd ? outcomeForSide(battle.outcome, "opponent") : undefined;
  const lowLife = [phase.board.me.life, phase.board.opponent.life].some(life => life > 0 && life <= timeline.startingLife / 3);
  const overlay = !sceneReady || logOpen || inspected !== null || inspectionMotion !== null || portrait || (atEnd && !resultDismissed);
  const inspectCard = useCallback((detail: Inspected, source: HTMLButtonElement) => {
    window.clearTimeout(inspectionTimer.current ?? undefined);
    window.clearTimeout(inspectionReturnTimer.current ?? undefined);
    const world = source.closest<HTMLElement>(".arena-world");
    const rect = source.getBoundingClientRect();
    const worldScale = world ? world.getBoundingClientRect().width / 1600 : 1;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setInspected(detail);
      return;
    }
    const targetWidth = Math.min(300, window.innerWidth * 0.42);
    setInspectionMotion({
      seatId: detail.seatId,
      x: (window.innerWidth / 2 - (rect.left + rect.width / 2)) / Math.max(worldScale, 0.01),
      y: (window.innerHeight / 2 - (rect.top + rect.height / 2)) / Math.max(worldScale, 0.01),
      scale: Math.max(1, Math.min(2.8, targetWidth / Math.max(rect.width, 1))),
    });
    inspectionTimer.current = window.setTimeout(() => setInspected(detail), 340);
  }, []);
  const closeInspection = useCallback(() => {
    window.clearTimeout(inspectionTimer.current ?? undefined);
    setInspected(null);
    setInspectionMotion(current => current ? { ...current, returning: true } : null);
    window.clearTimeout(inspectionReturnTimer.current ?? undefined);
    inspectionReturnTimer.current = window.setTimeout(() => setInspectionMotion(null), 300);
  }, []);
  useEffect(() => () => {
    window.clearTimeout(inspectionTimer.current ?? undefined);
    window.clearTimeout(inspectionReturnTimer.current ?? undefined);
  }, []);
  useEffect(() => {
    if (!playing || atEnd || overlay) return;
    const timer = window.setTimeout(() => setIndex(value => Math.min(last, value + 1)), PHASE_MS[phase.kind] / speed);
    return () => window.clearTimeout(timer);
  }, [playing, atEnd, overlay, index, last, phase.kind, speed]);

  const round = Math.max(0, timeline.roundStarts.findLastIndex(start => start.index <= index));
  const total = timeline.roundStarts.length;
  const jump = useCallback((target: number) => { setManualIndex(target); setIndex(target); setResultDismissed(false); }, []);
  const previous = useCallback(() => {
    const start = timeline.roundStarts[round].index;
    jump(index > start ? start : timeline.roundStarts[Math.max(0, round - 1)].index);
  }, [index, jump, round, timeline.roundStarts]);
  const next = useCallback(() => jump(timeline.roundStarts[round + 1]?.index ?? last), [jump, last, round, timeline.roundStarts]);
  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if (overlay || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        if (event.key === "ArrowLeft") previous();
        else next();
      } else if (event.key === " " && !atEnd && !(event.target instanceof HTMLElement && event.target.closest("button, a"))) {
        event.preventDefault();
        setPlaying(value => !value);
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [atEnd, next, overlay, previous]);

  const drawCounts = useMemo(() => {
    const counts = { my: 0, rival: 0 };
    for (let phaseIndex = 0; phaseIndex <= index; phaseIndex++) {
      for (const event of timeline.phases[phaseIndex]?.events ?? []) {
        if (event.type !== "CARD_DRAWN" && event.type !== "CREATURE_ENTERED" && event.type !== "HIDDEN_SET") continue;
        if (event.side === "CHALLENGER" || event.side === "OPPONENT") {
          counts[event.side === battle.mySide ? "my" : "rival"] += 1;
        }
      }
    }
    return counts;
  }, [battle.mySide, index, timeline.phases]);
  const animation = useMemo(() => {
    const arrivals = !sceneReady || index === manualIndex ? [] : [...new Set(
      phase.events.map(event => arrivalSeatForEvent(event, battle.mySide)).filter((id): id is string => id !== null),
    )].filter(id => seatIsOccupied(phase, id));
    const impactDamage = phase.events.reduce((highest, event) => {
      const amount = event.data?.amount;
      return event.type === "DAMAGE_DEALT" && typeof amount === "number" && Number.isFinite(amount) ? Math.max(highest, amount) : highest;
    }, 0);
    return {
      clash: sceneReady && index !== manualIndex && phase.clash,
      impact: impactDamage >= 10 ? "crushing" as const : impactDamage >= 5 ? "heavy" as const : "light" as const,
      impactStrength: impactDamage >= 10 ? 1.8 : impactDamage >= 5 ? 1.3 : impactDamage > 0 ? 0.8 : 0.45,
      arrivals,
      duration: speed === 2 ? 470 : 760,
      drawn: drawCounts,
    };
  }, [battle.mySide, drawCounts, index, manualIndex, phase, sceneReady, speed]);
  const effectCues = useMemo(() => effectCuesForPhase(phase, battle.mySide), [battle.mySide, phase]);
  const activeEffectCues = useMemo(() => effectCues.map(cue => ({
    ...cue,
    afterEntry: animation.arrivals.includes(cue.targetSeat) || Boolean(cue.sourceSeat && animation.arrivals.includes(cue.sourceSeat)),
  })), [animation.arrivals, effectCues]);
  const effectLinks = useMemo(() => activeEffectCues.filter(cue => cue.sourceSeat && cue.sourceSeat !== cue.targetSeat), [activeEffectCues]);
  const roundLabel = `Round ${round + 1} of ${total}`;
  const lastMessage = phase.events.findLast(event => event.message)?.message;
  const history = inspected ? timeline.phases.slice(0, index + 1).flatMap(entry => entry.events.filter(event => event.message?.includes(inspected.card.name)).map(event => ({ round: entry.round, message: event.message }))).slice(-8) : [];
  const previousPhase = timeline.phases[index - 1];

  return <>
    <BattleRotationNotice />
    <div className="replay-arena" data-starting={!sceneReady} data-battle-phase={phase.kind} data-battle-round={phase.round} data-playing={playing && !overlay} style={{"--arena-phase-ms": PHASE_MS[phase.kind] / speed + "ms", "--arena-arrival-ms": animation.duration + "ms", "--arena-exit-ms": animation.duration + "ms", "--arena-impact-ms": animation.duration / 2 + "ms", "--arena-badge-ms": animation.duration + "ms", "--arena-death-ms": animation.duration + "ms", "--arena-def-ms": animation.duration + "ms", "--arena-player-hit-ms": animation.duration * .68 + "ms", "--arena-effect-delay-ms": animation.duration + 50 + "ms", "--arena-effect-tail-ms": Math.max(0, PHASE_MS[phase.kind] / speed - animation.duration - 50) + "ms"} as CSSProperties}>
      <ArenaHeader mode={(replay ? "Replay · " : "") + modeLabel(battle.mode)} title={<><span className="arena-round-number" key={phase.round}>Round {phase.round}</span><small key={`${phase.round}:${phase.kind}`}>{phase.label}</small></>} />

      {!sceneReady && !portrait && <div className="arena-startup"><PortalLoading label="Preparing the table…" fullscreen /></div>}
      <main className="arena-main" aria-label="Battlefield" inert={!sceneReady}>
        {!portrait && <ArenaViewport animation={animation} onReady={showScene} inspection={inspectionMotion} effectLinks={effectLinks} effectDuration={animation.duration}>
          <SideSeats side="opponent" mySide={battle.mySide} phase={phase} previousPhase={previousPhase} animateStats={index !== manualIndex} cards={cards} showEmpty={showEmpty} inspect={inspectCard} inspectionSeat={inspectionMotion?.seatId} arrivals={animation.arrivals} arrivalStep={index % 2} drawn={drawCounts.rival} deckTotal={battle.opponent.deck.length} badgeStep={index} effectCues={activeEffectCues} resultOutcome={opponentOutcome} />
          <SideSeats side="me" mySide={battle.mySide} phase={phase} previousPhase={previousPhase} animateStats={index !== manualIndex} cards={cards} showEmpty={showEmpty} inspect={inspectCard} inspectionSeat={inspectionMotion?.seatId} arrivals={animation.arrivals} arrivalStep={index % 2} drawn={drawCounts.my} deckTotal={battle.me.deck.length} badgeStep={index} effectCues={activeEffectCues} resultOutcome={meOutcome} />
        </ArenaViewport>}
        <div className="arena-life-vignette" data-active={lowLife ? "true" : undefined} aria-hidden="true" />
        <PlayerChip player={players.opponent} life={phase.board.opponent.life} previousLife={previousPhase?.board.opponent.life} maximum={timeline.startingLife} badges={phase.badges.filter(badge => badge.side === "opponent" && badge.target === "player")} phaseIndex={index} animateLife={index !== manualIndex} outcome={opponentOutcome} />
        <PlayerChip player={players.me} life={phase.board.me.life} previousLife={previousPhase?.board.me.life} maximum={timeline.startingLife} badges={phase.badges.filter(badge => badge.side === "me" && badge.target === "player")} phaseIndex={index} animateLife={index !== manualIndex} outcome={meOutcome} />
        {atEnd && resultDismissed && <div className="arena-result" role="status" data-hud><span>{winnerLabel(battle)}</span><Link href={`/battles/${battle.id}`}>See the result</Link></div>}
      </main>

      <footer className="hud-footer" data-hud inert={!sceneReady}>
        <section className="hud-log hud-scrim" aria-label="Battle log">
          <button className="hud-button hud-open-log" type="button" onClick={() => setLogOpen(true)} aria-label="Log" aria-haspopup="dialog" aria-expanded={logOpen}><Icon name="log" /><span>Log</span></button>
          <p className="hud-last-event" aria-live="polite" aria-atomic="true">{lastMessage && <span key={index} className="hud-new-event">{lastMessage}</span>}</p>
        </section>
        <section className="hud-replay" aria-label="Replay controls">
          <div className="hud-progress-row"><span className="hud-round-full">{roundLabel}</span><span className="hud-round-short" aria-hidden="true">{round + 1}/{total}</span><input className="hud-progress hud-scrub" type="range" min={0} max={Math.max(0, total - 1)} step={1} value={round} onChange={event => jump(timeline.roundStarts[Number(event.target.value)]?.index ?? 0)} aria-label="Go to round" aria-valuetext={roundLabel} /></div>
          <div className="hud-actions">
            <div className="hud-speed" role="group" aria-label="Playback speed">{([1, 2] as const).map(value => <button key={value} className="hud-button" type="button" onClick={() => setSpeed(value)} aria-label={`${value}× playback speed`} aria-pressed={value === speed}>{value}×</button>)}</div>
            <div className="hud-main-actions" role="group" aria-label="Playback">
              <button className="hud-button hud-step" type="button" onClick={previous} disabled={index === 0} aria-label="Previous round" title="Previous round"><Icon name="previous" /></button>
              <button className="hud-button hud-play" type="button" onClick={() => setPlaying(value => !value)} disabled={atEnd} aria-label={playing && !atEnd ? "Pause" : "Play"} title={playing && !atEnd ? "Pause" : "Play"}><Icon key={playing && !atEnd ? "pause" : "play"} name={playing && !atEnd ? "pause" : "play"} /></button>
              <button className="hud-button hud-step" type="button" onClick={next} disabled={atEnd} aria-label="Next round" title="Next round"><Icon name="next" /></button>
            </div>
            <div className="hud-secondary">
              <button className="hud-button hud-speed-toggle" type="button" onClick={() => setSpeed(speed === 1 ? 2 : 1)} aria-pressed={speed === 2} aria-label={`Playback speed: ${speed}×`}>{speed}×</button>
              <button className="hud-button hud-slots" type="button" onClick={toggleEmpty} aria-label="Slots" aria-pressed={showEmpty} title="Show empty slots"><Icon name="slots" /></button>
              <button className="hud-button hud-skip" type="button" onClick={() => { setPlaying(false); jump(last); }} disabled={atEnd} aria-label="Skip to the end" title="Skip to the end"><Icon name="skip" /></button>
            </div>
          </div>
        </section>
      </footer>

      {logOpen && !portrait && <Log timeline={timeline} index={index} close={() => setLogOpen(false)} jump={jump} />}
      {sceneReady && atEnd && !resultDismissed && !portrait && !logOpen && !inspected && <ResultDialog battle={battle} dismiss={() => setResultDismissed(true)} />}
      {inspected && !portrait && <CardDetailDialog card={inspected.card} onClose={closeInspection}>
        {inspected.creature && <p>On the table now: ATK {Math.max(0, inspected.creature.atk)} · DEF {Math.max(0, inspected.creature.def)}</p>}
        {!inspected.creature && inspected.label && <p>On the table as: {inspected.label}</p>}
        {history.length > 0 && <div className="arena-card-history"><p className="eyebrow">In this battle so far</p><ol>{history.map((line, i) => <li key={i}>Round {line.round} · {line.message}</li>)}</ol></div>}
        <p>The battle is paused while you read.</p>
      </CardDetailDialog>}
    </div>
  </>;
}
