"use client";

import { PortalLoading } from "@/components/portal-loading";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Brand } from "@/components/brand-mark";
import { CardDetailDialog } from "@/components/cards/card-detail-dialog";
import { CardFace, cardFrameClass } from "@/components/cards/card-tile";
import { ProfileAvatar } from "@/components/home/profile-avatar";
import type { BattleDetail, CatalogCard } from "@/lib/api/contracts";
import { shownLife, type FieldCreature, type Phase, type Side, type Timeline } from "@/lib/battle/timeline";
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
type Inspected = { card: CatalogCard; creature?: FieldCreature; label?: string };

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

function PlayerChip({ player, life, maximum }: { player: Player; life: number; maximum: number }) {
  return <div className={`hud-player hud-scrim ${player.you ? "hud-self" : "hud-rival"}`} data-hud>
    <span className="hud-avatar"><ProfileAvatar index={player.avatar} className="arena-avatar" /></span>
    <div className="hud-player-data"><div className="hud-player-line"><strong className="hud-player-name">{player.name}</strong><span className="hud-player-role">{player.you ? "You" : "Opponent"}</span></div>
      <div className="hud-life"><span aria-hidden="true">{shownLife(life)} / {maximum} HP</span><meter min={0} max={maximum} value={Math.min(maximum, shownLife(life))} aria-label={`${player.name}, ${shownLife(life)} of ${maximum} hit points`} /></div>
    </div>
  </div>;
}

function Seat({ id, label, name, card, creature, hidden, showEmpty, inspect, spell }: {
  id: string; label?: string; name?: string | null; card?: CatalogCard; creature?: FieldCreature;
  hidden?: boolean; showEmpty?: boolean; inspect: (detail: Inspected) => void; spell?: boolean;
}) {
  const filled = Boolean(name || hidden);
  const terrain = id.endsWith("terrain");
  return <figure className={`arena-seat${terrain ? " arena-terrain" : ""}${spell ? " arena-spell" : ""}`} data-seat={id} data-occupied={filled} data-eliminated={creature?.eliminated || undefined}>
    {card ? <button key={spell ? name : undefined} className={cardFrameClass(card, "arena-face")} type="button" onClick={() => inspect({ card, creature, label })} aria-label={`${card.name}${creature ? `, ATK ${Math.max(0, creature.atk)}, DEF ${Math.max(0, creature.def)}` : ""}: show the card details`}>
      <CardFace card={card} sizes="220px" priority stats={creature ? { atk: Math.max(0, creature.atk), def: Math.max(0, creature.def) } : undefined} />
    </button> : hidden ? <Image className="arena-back" src={BACK} width={460} height={644} alt="Face-down hidden card" unoptimized />
      : name ? <div className="arena-etched">{name}</div> : showEmpty && label ? <div className="arena-etched">{label}</div> : null}
    {filled && label && <figcaption>{label}</figcaption>}
    {creature?.eliminated && <span className="arena-eliminated">Eliminated</span>}
  </figure>;
}

function Deck({ id }: { id: string }) {
  return <figure className="arena-seat arena-deck" data-seat={id} data-occupied="true">
    <Image className="arena-deck-fallback" src={BACK} width={460} height={644} alt="" unoptimized />
    <figcaption>Deck</figcaption>
  </figure>;
}

function SideSeats({ side, phase, cards, showEmpty, inspect }: { side: Side; phase: Phase; cards: CardLookup; showEmpty: boolean; inspect: (detail: Inspected) => void }) {
  const state = phase.board[side];
  const prefix = side === "me" ? "my" : "rival";
  const find = (name: string | null | undefined) => name ? cards[side].get(name) ?? cards.any.get(name) : undefined;
  const creature = state.creature ?? undefined;
  return <>
    <Seat id={`${prefix}-creature`} name={creature?.name} card={find(creature?.name)} creature={creature} inspect={inspect} />
    <Seat id={`${prefix}-hidden`} label={state.revealedHidden ? "Hidden revealed" : "Hidden"} name={state.revealedHidden} card={find(state.revealedHidden)} hidden={!state.revealedHidden && state.hidden > 0} showEmpty={showEmpty} inspect={inspect} />
    <Seat id={`${prefix}-item`} label="Item" name={state.item} card={find(state.item)} showEmpty={showEmpty} inspect={inspect} />
    <Seat id={`${prefix}-terrain`} label="Terrain" name={state.terrain} card={find(state.terrain)} showEmpty={showEmpty} inspect={inspect} />
    <Deck id={`${prefix}-deck`} />
    <Seat id={`${prefix}-spell`} label="Spell" name={state.spell} card={find(state.spell)} inspect={inspect} spell />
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
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [showEmpty, toggleEmpty] = useSlotPreference();
  const [manualIndex, setManualIndex] = useState(-1);
  const [resultDismissed, setResultDismissed] = useState(false);
  const portrait = useSyncExternalStore(subscribeToRotation, needsRotation, noRotation);
  const last = timeline.phases.length - 1;
  const phase = timeline.phases[index];
  const atEnd = index >= last;
  const overlay = !sceneReady || logOpen || inspected !== null || portrait || (atEnd && !resultDismissed);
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

  const animation = useMemo(() => ({
    clash: sceneReady && index !== manualIndex && phase.clash,
    arrivals: !sceneReady || index === manualIndex ? [] : [...new Set(phase.events.filter(event => event.type === "CREATURE_ENTERED" && (event.side === "CHALLENGER" || event.side === "OPPONENT")).map(event => `${event.side === battle.mySide ? "my" : "rival"}-creature`))],
    duration: speed === 2 ? 470 : 760,
  }), [battle.mySide, index, manualIndex, phase, sceneReady, speed]);
  const roundLabel = `Round ${round + 1} of ${total}`;
  const lastMessage = phase.events.findLast(event => event.message)?.message;
  const history = inspected ? timeline.phases.slice(0, index + 1).flatMap(entry => entry.events.filter(event => event.message?.includes(inspected.card.name)).map(event => ({ round: entry.round, message: event.message }))).slice(-8) : [];

  return <>
    <BattleRotationNotice />
    <div className="replay-arena" data-starting={!sceneReady} data-battle-phase={phase.kind} data-battle-round={phase.round} data-playing={playing && !overlay} style={{"--arena-phase-ms": `${PHASE_MS[phase.kind] / speed}ms`} as CSSProperties}>
      <ArenaHeader mode={(replay ? "Replay · " : "") + modeLabel(battle.mode)} title={<>Round {phase.round} <small>{phase.label}</small></>} />

      {!sceneReady && !portrait && <div className="arena-startup"><PortalLoading label="Preparing the table…" fullscreen /></div>}
      <main className="arena-main" aria-label="Battlefield" inert={!sceneReady}>
        {!portrait && <ArenaViewport animation={animation} onReady={showScene}>
          <SideSeats side="opponent" phase={phase} cards={cards} showEmpty={showEmpty} inspect={setInspected} />
          <SideSeats side="me" phase={phase} cards={cards} showEmpty={showEmpty} inspect={setInspected} />
        </ArenaViewport>}
        <PlayerChip player={players.opponent} life={phase.board.opponent.life} maximum={timeline.startingLife} />
        <PlayerChip player={players.me} life={phase.board.me.life} maximum={timeline.startingLife} />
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
              <button className="hud-button hud-play" type="button" onClick={() => setPlaying(value => !value)} disabled={atEnd} aria-label={playing && !atEnd ? "Pause" : "Play"} title={playing && !atEnd ? "Pause" : "Play"}><Icon name={playing && !atEnd ? "pause" : "play"} /></button>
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
      {inspected && !portrait && <CardDetailDialog card={inspected.card} onClose={() => setInspected(null)}>
        {inspected.creature && <p>On the table now: ATK {Math.max(0, inspected.creature.atk)} · DEF {Math.max(0, inspected.creature.def)}</p>}
        {!inspected.creature && inspected.label && <p>On the table as: {inspected.label}</p>}
        {history.length > 0 && <div className="arena-card-history"><p className="eyebrow">In this battle so far</p><ol>{history.map((line, i) => <li key={i}>Round {line.round} · {line.message}</li>)}</ol></div>}
        <p>The battle is paused while you read.</p>
      </CardDetailDialog>}
    </div>
  </>;
}
