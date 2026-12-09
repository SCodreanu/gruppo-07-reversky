"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CreditMark } from "@/components/credit-mark";
import { PackArt, PackCarousel } from "@/components/packs/pack-carousel";
import { PackDialog } from "@/components/packs/pack-dialog";
import ui from "@/components/packs/pack-ui.module.css";
import { PackFoil } from "@/components/packs/pack-foil";
import { SpringCardReveal } from "@/components/packs/spring-card-reveal";
import { PortalLoading } from "@/components/portal-loading";
import { gameFetch, needsLogin, problemMessage } from "@/lib/api/browser";
import type { Inventory, InventoryPack, OpenPackResponse } from "@/lib/api/contracts";
import { PackRecap } from "./pack-recap";
import styles from "./inventory.module.css";

type LoadState = { inventory: Inventory } | { error: string };
type PackCards = OpenPackResponse["cards"];
type Opening = {
  pack: InventoryPack;
  phase: "confirm" | "tear" | "opening" | "emerging" | "cards" | "summary" | "error";
  total: number;
  round: number;
  cards: PackCards;
  revealed: PackCards;
  index: number;
  error?: string;
  summaryOrigin?: DOMRect;
};

const creditsFormat = new Intl.NumberFormat("en-US");

function InventoryShopLink({ empty = false }: { empty?: boolean }) {
  const button = empty ? `${ui.primary} ${styles.emptyShopLink}` : ui.secondary;
  return (
    <Link className={`${button} ${styles.buyLink}`} href="/shop">
      <svg aria-hidden="true" fill="none" height="19" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" width="19">
        <path d="M2 3h3l2.4 11h11.3l2-7.5H6m2 8-1 2.5h12M9 21h.1m8.8 0h.1" strokeWidth="1.6" />
      </svg>
      {empty ? "Shop for packs" : "Buy a new pack"}
    </Link>
  );
}

export function InventoryView({ initialPackId = null }: { initialPackId?: number | null }) {
  const router = useRouter();
  const [state, setState] = useState<LoadState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(initialPackId);
  const [quantity, setQuantity] = useState(1);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [requestPending, setRequestPending] = useState(false);
  const inFlight = useRef(false);
  const stageRef = useRef<HTMLElement>(null);
  const phase = opening?.phase;
  const round = opening?.round;

  const goToLogin = useCallback(() => {
    router.replace(`/login?next=${encodeURIComponent(`/inventory${window.location.search}`)}`);
  }, [router]);

  useEffect(() => {
    const request = new AbortController();
    void gameFetch<Inventory>("inventory", { signal: request.signal }).then((result) => {
      if (request.signal.aborted) return;
      if (needsLogin(result)) {
        goToLogin();
        return;
      }
      setState(result.ok ? { inventory: result.data } : { error: problemMessage(result.problem) });
    });
    return () => request.abort();
  }, [attempt, goToLogin]);

  useEffect(() => {
    if (phase === "tear") {
      stageRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [phase, round]);

  function reloadInventory() {
    setOpening(null);
    setState(null);
    setAttempt((current) => current + 1);
  }

  function startOpening(pack: InventoryPack, total: number) {
    setOpening({ pack, total, round: 1, cards: [], revealed: [], index: 0, phase: "confirm" });
  }

  function cancelConfirmation() {
    setOpening(null);
  }

  function confirmOpening(current: Opening) {
    if (current.phase !== "confirm") return;
    setOpening({ ...current, phase: "tear" });
  }

  async function openPack(current: Opening) {
    if (inFlight.current || current.pack.quantity < 1) return;
    inFlight.current = true;
    setRequestPending(true);
    setOpening({ ...current, phase: "opening" });

    const result = await gameFetch<OpenPackResponse>(`inventory/packs/${current.pack.packId}/open`, { method: "POST" });

    inFlight.current = false;
    setRequestPending(false);
    if (needsLogin(result)) {
      goToLogin();
      return;
    }

    if (!result.ok || !result.data) {
      const uncertain = result.ok || result.status === 0 || result.status >= 500;
      setOpening({
        ...current,
        phase: "error",
        error: uncertain
          ? "We couldn’t confirm this opening. Refresh your inventory and check your collection before trying again."
          : problemMessage(result.problem),
      });
      return;
    }

    const { cards, remainingPacks } = result.data;
    setState((previous) => previous && "inventory" in previous ? {
      inventory: {
        ...previous.inventory,
        packs: previous.inventory.packs
          .map((pack) => pack.packId === current.pack.packId ? { ...pack, quantity: remainingPacks } : pack)
          .filter((pack) => pack.quantity > 0),
      },
    } : previous);
    setOpening((previous) => previous?.phase === "opening" ? ({
      ...previous,
      pack: { ...previous.pack, quantity: remainingPacks },
      phase: "emerging",
      cards,
      revealed: [...previous.revealed, ...cards],
      index: 0,
    }) : previous);
  }

  function advance(origin?: DOMRect) {
    if (opening?.phase !== "cards" || inFlight.current) return;
    if (opening.index + 1 < opening.cards.length) {
      setOpening({ ...opening, index: opening.index + 1 });
    } else if (opening.round < opening.total && opening.pack.quantity > 0) {
      setOpening({ ...opening, phase: "tear", round: opening.round + 1, index: 0, cards: [] });
    } else {
      setOpening({ ...opening, phase: "summary", summaryOrigin: origin });
    }
  }

  const inventory = state && "inventory" in state ? state.inventory : null;
  const sealed = inventory?.packs.reduce((total, pack) => total + pack.quantity, 0) ?? 0;
  const heading = (
    <header className={styles.heading}>
      <div>
        <h1 className="display-type">Break the seal.</h1>
        <p>The packs you bought wait here, sealed. Open one to reveal its cards and add them to your collection.</p>
      </div>
      <div className={styles.headingAside}>
        {sealed > 0 && <InventoryShopLink />}
        {inventory && (
          <div className={styles.balance}>
            <span><strong>{sealed}</strong> sealed {sealed === 1 ? "pack" : "packs"}</span>
            <span><CreditMark size={17} /> <strong>{creditsFormat.format(inventory.credits)}</strong> credits</span>
          </div>
        )}
      </div>
    </header>
  );

  if (!state) return <div className={styles.inventory}>{heading}<PortalLoading label="Loading your inventory…" /></div>;
  if ("error" in state) {
    return (
      <div className={styles.inventory}>
        {heading}
        <div className={styles.empty} role="alert">
          <p>{state.error}</p>
          <button className={ui.secondary} onClick={reloadInventory} type="button">Try again</button>
        </div>
      </div>
    );
  }

  const { packs } = state.inventory;
  const selected = packs.find((pack) => pack.packId === selectedId) ?? packs[0];
  const count = selected ? Math.min(quantity, selected.quantity) : 1;
  const currentCard = opening?.cards[opening.index];
  const nextPack = packs.find((pack) => pack.packId === opening?.pack.packId) ?? packs[0];
  const hasQueuedPack = !!opening && opening.round < opening.total && opening.pack.quantity > 0;
  const browsing = !opening || opening.phase === "confirm";
  const unfolding = phase === "tear" || phase === "opening" || phase === "emerging" || phase === "cards";

  function returnToPacks() {
    setOpening(null);
    setQuantity(1);
  }

  return (
    <div className={styles.inventory}>
      {heading}

      <section aria-label="Pack opening" className={styles.stage} ref={stageRef}>
        {browsing && selected && (
          <>
            <PackCarousel
              label="Your sealed packs"
              inventory
              packs={packs.map((pack) => ({ ...pack, id: pack.packId }))}
              selectedId={selected.packId}
              onSelect={(pack) => {
                if (pack.packId === selected.packId) return;
                setSelectedId(pack.packId);
                setQuantity(1);
              }}
            />
            <div className={styles.controls}>
              <div aria-live="polite" className={styles.packLabel}>
                <h2 className="display-type">{selected.name}</h2>
                <span className={styles.packCount}>
                  <span aria-hidden="true">{selected.quantity}×</span>
                  <span className={ui.srOnly}>{selected.quantity} sealed {selected.quantity === 1 ? "pack" : "packs"}</span>
                </span>
              </div>
              {selected.quantity > 1 && (
                <div className={styles.quantity} role="group" aria-label="Packs to open">
                  <span>Packs to open</span>
                  <div className={styles.stepper}>
                    <button aria-label="Open one fewer pack" disabled={count <= 1} onClick={() => setQuantity((previous) => Math.max(1, Math.min(previous, selected.quantity) - 1))} type="button">−</button>
                    <output aria-live="polite">{count}</output>
                    <button aria-label="Open one more pack" disabled={count >= selected.quantity} onClick={() => setQuantity((previous) => Math.min(previous + 1, selected.quantity))} type="button">+</button>
                  </div>
                </div>
              )}
              <button className={`${ui.primary} ${styles.openButton}`} disabled={count < 1} onClick={() => startOpening(selected, count)} type="button">
                {count > 1 ? `Open ${count} packs` : "Open pack"}
              </button>
            </div>
          </>
        )}

        {browsing && !selected && (
          <div className={styles.emptyState}>
            <Image alt="" className={styles.emptyMascot} height={960} src="/images/inventory/mascot-sad.webp" unoptimized width={640} />
            <p>You have no sealed packs.</p>
            <InventoryShopLink empty />
          </div>
        )}

        {opening && opening.phase !== "confirm" && (
          <>
            {opening.total > 1 && <p className={styles.openingPosition}>Pack {opening.round} of {opening.total}</p>}
            {unfolding && (
              <div className={styles.openingScene}>
                <PackCarousel
                  label="Selected pack"
                  inventory
                  packs={[{ id: opening.pack.packId, name: opening.pack.name }]}
                  selectedId={opening.pack.packId}
                  onSelect={() => {}}
                  activeContent={opening.phase === "cards" ? (
                    currentCard ? (
                      <SpringCardReveal
                        row={currentCard}
                        position={opening.index}
                        count={opening.cards.length}
                        showSummary={!hasQueuedPack && opening.index === opening.cards.length - 1}
                        onNext={advance}
                      />
                    ) : <button className={ui.primary} onClick={() => advance()} type="button">Finish this pack</button>
                  ) : (
                    <PackFoil
                      automatic={opening.round > 1}
                      cardsCount={opening.phase === "emerging" ? opening.cards.length : null}
                      key={opening.round}
                      name={opening.pack.name}
                      onCards={() => setOpening((current) => current?.phase === "emerging" ? { ...current, phase: "cards" } : current)}
                      onCommit={() => void openPack(opening)}
                      opening={opening.phase !== "tear"}
                    />
                  )}
                />
              </div>
            )}

            {(opening.phase === "summary" || opening.phase === "error") && (
              <PackRecap
                cards={opening.revealed}
                error={opening.phase === "error" ? { message: opening.error, pending: requestPending, onRefresh: reloadInventory } : undefined}
                onBack={returnToPacks}
                onOpenAnother={nextPack ? () => startOpening(nextPack, 1) : undefined}
                origin={opening.summaryOrigin}
              />
            )}
          </>
        )}
      </section>
      {opening?.phase === "confirm" && (
        <PackDialog className={styles.confirmDialog} describedBy="open-pack-warning" labelledBy="open-pack-title open-pack-name" onClose={cancelConfirmation} subtle>
          <div className={styles.confirmHeader}>
            <div className={`${ui.previewPack} ${styles.confirmArt}`}><PackArt name={opening.pack.name} /></div>
            <div className={styles.confirmCopy}>
              <h2 id="open-pack-title">{opening.total === 1 ? "Open this pack?" : "Open these packs?"}</h2>
              <p className={styles.confirmName} id="open-pack-name">{opening.pack.name}{opening.total > 1 && ` ×${opening.total}`}</p>
              <p className={styles.confirmWarning} id="open-pack-warning">Once opened, the cards go straight to your collection.</p>
            </div>
          </div>
          <div className={styles.confirmActions}>
            <button className={ui.secondary} onClick={cancelConfirmation} type="button">Not yet</button>
            <button className={ui.primary} onClick={() => confirmOpening(opening)} type="button">Open</button>
          </div>
        </PackDialog>
      )}
    </div>
  );
}
