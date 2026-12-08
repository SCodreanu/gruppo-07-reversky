"use client";

import { PortalLoading } from "@/components/portal-loading";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CreditMark } from "@/components/credit-mark";
import { PackCarousel } from "@/components/packs/pack-carousel";
import { PackDialog } from "@/components/packs/pack-dialog";
import { PurchaseFeedback, type PackReceipt } from "@/components/packs/purchase-feedback";
import ui from "@/components/packs/pack-ui.module.css";
import { rarityTone } from "@/components/cards/card-meta";
import cardStyles from "@/components/cards/cards.module.css";
import { gameFetch, needsLogin, problemMessage, type GameResult } from "@/lib/api/browser";
import type { Inventory, Pack, PackPurchaseRequest } from "@/lib/api/contracts";
import styles from "./shop-experience.module.css";

const MAX_PURCHASE_QUANTITY = 10;
const MIN_PURCHASE_FEEDBACK_MS = 700;
const creditsFormat = new Intl.NumberFormat("en-US");
const percentFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const eventPack = { id: "event", name: "Event pack", event: true } as const;

const rarityGlyphs: Record<ReturnType<typeof rarityTone>, string> = {
  common: "M10 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z",
  uncommon: "m10 3 6 7-6 7-6-7 6-7ZM10 7v6",
  rare: "M5 5.5h10l3 4L10 17 2 9.5l3-4Zm-3 4h16m-11 0 3 7.5 3-7.5M7 9.5l1-4m5 4-1-4",
  mythic: "M11 2.5c1.7 4.1-.2 5.1 1.7 7.2.7-.5 1.1-1.3 1.3-2.2 1.7 1.2 2.6 2.9 2.6 4.8a6.6 5.4 0 0 1-13.2 0c0-2.3 1.2-4.1 3.3-5.3-.1 1.6.1 2.5.8 3.1C7.2 6.5 10 6 11 2.5Z",
  legendary: "m3 6 3.5 3L10 4l3.5 5L17 6l-1.5 8h-11L3 6Zm2 11h10",
  mutant: "M5 3c0 3.8 2.5 5.2 5 7s5 3.2 5 7m0-14c0 3.8-2.5 5.2-5 7s-5 3.2-5 7M7 6h6m-6 8h6",
};

function RarityRow({ name, value }: { name: string; value: string | number }) {
  const tone = rarityTone(name);
  return (
    <li className={cardStyles[`tone-${tone}`]}>
      <svg aria-hidden="true" className={styles.rarityGlyph} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 20 20">
        <path d={rarityGlyphs[tone]} />
      </svg>
      <span>{name}</span>
      <strong>{value}</strong>
    </li>
  );
}

function formatCredits(value: number): string {
  return creditsFormat.format(value);
}

function ownedCounts(inventory: Inventory): Record<number, number> {
  return Object.fromEntries(inventory.packs.map((row) => [row.packId, row.quantity]));
}

type ShopLoad = [GameResult<Pack[]>, GameResult<Inventory>];

function fetchShop(signal?: AbortSignal): Promise<ShopLoad> {
  return Promise.all([gameFetch<Pack[]>("packs", { signal }), gameFetch<Inventory>("inventory", { signal })]);
}

function isInventory(value: Inventory | null | undefined): value is Inventory {
  return !!value && Number.isFinite(value.credits) && Array.isArray(value.packs);
}

function announceCredits(credits: number) {
  window.dispatchEvent(new CustomEvent("reversky:credits-updated", { detail: credits }));
}

export function ShopExperience() {
  const router = useRouter();
  const [packs, setPacks] = useState<Pack[]>([]);
  const [selectedId, setSelectedId] = useState<number | typeof eventPack.id | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [ownedPacks, setOwnedPacks] = useState<Record<number, number>>({});
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [pending, setPending] = useState(false);
  const [purchaseUncertain, setPurchaseUncertain] = useState(false);
  const [purchaseReviewed, setPurchaseReviewed] = useState(false);
  const [purchased, setPurchased] = useState<PackReceipt | null>(null);
  const [error, setError] = useState("");
  const formHeadingRef = useRef<HTMLHeadingElement>(null);
  const purchaseInFlight = useRef(false);
  const purchaseRevision = useRef(0);

  const selectedPack = useMemo(
    () => packs.find((pack) => pack.id === selectedId) ?? packs[0],
    [packs, selectedId],
  );
  const maxQuantity = Math.min(MAX_PURCHASE_QUANTITY, selectedPack?.remainingPurchases ?? MAX_PURCHASE_QUANTITY);
  const totalCost = (selectedPack?.cost ?? 0) * quantity;
  const insufficientCredits = credits !== null && totalCost > credits;
  const exceedsLimit = quantity > maxQuantity;

  const goToLogin = useCallback(() => {
    router.replace(`/login?next=${encodeURIComponent("/shop")}`);
  }, [router]);

  const applyShop = useCallback(([packResult, inventoryResult]: ShopLoad) => {
    setLoading(false);
    if (needsLogin(inventoryResult)) {
      goToLogin();
      return;
    }
    if (!packResult.ok || !inventoryResult.ok) {
      const problem = !packResult.ok ? packResult.problem : !inventoryResult.ok ? inventoryResult.problem : {};
      setLoadError(problemMessage(problem, "We can’t reach the shop right now."));
      return;
    }
    if (!Array.isArray(packResult.data) || !isInventory(inventoryResult.data)) {
      setLoadError("We can’t reach the shop right now.");
      return;
    }
    setLoadError("");
    // Keep live offers in price order and feature Standard on first load.
    const sorted = [...packResult.data].sort((a, b) => a.cost - b.cost || a.id - b.id);
    setPacks(sorted);
    setSelectedId((current) =>
      current === eventPack.id || sorted.some((pack) => pack.id === current)
        ? current
        : (sorted.find((pack) => pack.name.trim().toLowerCase() === "standard") ?? sorted[0])?.id ?? null,
    );
    setCredits(inventoryResult.data.credits);
    setOwnedPacks(ownedCounts(inventoryResult.data));
  }, [goToLogin]);

  const loadShop = useCallback(() => fetchShop().then(applyShop), [applyShop]);

  const closeDialog = useCallback(() => {
    if (purchaseInFlight.current) return;
    setDialogOpen(false);
    setPurchased(null);
  }, []);

  useEffect(() => {
    const request = new AbortController();
    void fetchShop(request.signal).then((result) => {
      if (!request.signal.aborted) applyShop(result);
    });
    return () => request.abort();
  }, [applyShop]);

  useEffect(() => {
    if (dialogOpen && !pending && !purchased) formHeadingRef.current?.focus({ preventScroll: true });
  }, [dialogOpen, pending, purchased]);

  async function confirmPurchase() {
    if (!selectedPack || selectedId === eventPack.id || purchaseInFlight.current || purchaseUncertain || insufficientCredits || exceedsLimit) return;
    purchaseInFlight.current = true;
    const revision = ++purchaseRevision.current;
    setPending(true);
    setError("");
    setPurchased(null);
    setPurchaseReviewed(false);
    const body: PackPurchaseRequest = { quantity };
    const [result] = await Promise.all([
      gameFetch<Inventory>(`packs/${selectedPack.id}/purchase`, { method: "POST", body }),
      new Promise<void>((resolve) => window.setTimeout(resolve, MIN_PURCHASE_FEEDBACK_MS)),
    ]);
    purchaseInFlight.current = false;
    setPending(false);
    if (needsLogin(result)) {
      goToLogin();
      return;
    }
    if (!result.ok || !isInventory(result.data)) {
      if (result.ok || result.status === 0 || result.status >= 500) {
        setPurchaseUncertain(true);
        setError("We couldn’t confirm the purchase. Refresh your balance and inventory before trying again.");
      } else {
        setError(problemMessage(result.problem));
      }
      return;
    }

    setCredits(result.data.credits);
    setOwnedPacks(ownedCounts(result.data));
    announceCredits(result.data.credits);
    setPurchased({ quantity, packName: selectedPack.name, packId: selectedPack.id, credits: result.data.credits });
    setQuantity(1);
    if (selectedPack.remainingPurchases !== null) {
      const packId = selectedPack.id;
      const remaining = Math.max(0, selectedPack.remainingPurchases - quantity);
      const updateLimit = (remainingPurchases: number | null) => {
        setPacks((current) => current.map((pack) => pack.id === packId ? { ...pack, remainingPurchases } : pack));
      };
      updateLimit(remaining);
      // Refresh only the limit. The purchase response already holds the latest balance and owned packs.
      void gameFetch<Pack[]>("packs").then((result) => {
        if (revision !== purchaseRevision.current || !result.ok || !Array.isArray(result.data)) return;
        const updated = result.data.find((pack) => pack.id === packId);
        if (updated) updateLimit(updated.remainingPurchases);
      });
    }
  }

  async function reconcilePurchase() {
    if (purchaseInFlight.current) return;
    purchaseInFlight.current = true;
    purchaseRevision.current++;
    setPending(true);
    const [packs, inventory] = await fetchShop();
    purchaseInFlight.current = false;
    setPending(false);
    if (needsLogin(inventory)) {
      goToLogin();
      return;
    }
    if (!packs.ok || !inventory.ok || !Array.isArray(packs.data) || !isInventory(inventory.data)) {
      setError("Couldn’t refresh your balance and inventory. Try refreshing again.");
      return;
    }

    applyShop([packs, inventory]);
    announceCredits(inventory.data.credits);
    setPurchaseUncertain(false);
    setPurchaseReviewed(true);
    setError("");
  }

  const heading = (
    <header className={styles.heading}>
      <div>
        <h1 className="display-type">Choose a story to uncover.</h1>
        <p>Spend the credits you earn in the arena on sealed Reversky packs.</p>
      </div>
      <aside aria-label="Credit balance" className={styles.wallet}>
        <Image className={styles.walletCoins} src="/images/shop/credit-stack.webp" alt="" width={100} height={80} unoptimized />
        <div className={styles.walletBalance}>
          <span>Your credits</span>
          <strong>{credits === null ? (loading ? "Loading…" : "Unavailable") : formatCredits(credits)}</strong>
        </div>
        <Link aria-label="How to earn credits" className={styles.walletHelp} href="/guide" title="How to earn credits">
          <span aria-hidden="true">?</span>
        </Link>
      </aside>
    </header>
  );

  if (loadError || !selectedPack) {
    return (
      <div className={styles.shop}>
        {heading}
        {loading ? (
          <PortalLoading label="Loading the shop…" />
        ) : (
          <div className={styles.emptyState} role={loadError ? "alert" : "status"}>
            <p>{loadError || "There are no packs on sale right now."}</p>
            <button className={ui.secondary} onClick={() => {
              setLoading(true);
              void loadShop();
            }} type="button">Try again</button>
          </div>
        )}
      </div>
    );
  }

  const selectedPackCount = ownedPacks[selectedPack.id] ?? 0;
  const bonuses = selectedPack.bonuses.filter((bonus) => bonus.percentage > 0);
  const showingEvent = selectedId === eventPack.id;

  return (
    <div className={styles.shop}>
      {heading}

      <PackCarousel
        label="Available packs"
        packs={[...packs, eventPack]}
        selectedId={showingEvent ? eventPack.id : selectedPack.id}
        onSelect={(pack) => {
          setSelectedId(pack.id);
          if (!purchaseUncertain) setError("");
        }}
      />

      {showingEvent ? (
        <section className={styles.details} aria-labelledby="event-pack-title">
          <h2 className={styles.visuallyHidden} id="event-pack-title">Event pack</h2>
          <button className={`${ui.primary} ${styles.buyButton}`} disabled type="button">Coming soon</button>
          <div className={styles.contents}>
            <div><h3>In this pack</h3><span className={styles.cardCount}>?</span><p>?</p></div>
            <div><h3>Bonus chances</h3><p>?</p></div>
          </div>
        </section>
      ) : <section className={styles.details} aria-labelledby="selected-pack-title">
        <h2 aria-live="polite" className={styles.visuallyHidden} id="selected-pack-title">{selectedPack.name} pack details</h2>
        <button
          aria-describedby={purchaseUncertain ? undefined : "shop-pack-price"}
          aria-haspopup="dialog"
          className={`${ui.primary} ${styles.buyButton}`}
          disabled={pending || (!purchaseUncertain && selectedPack.remainingPurchases === 0)}
          onClick={() => {
            if (!purchaseUncertain) setError("");
            setPurchased(null);
            setQuantity(1);
            setDialogOpen(true);
          }}
          type="button"
        >
          {purchaseUncertain ? "Review previous purchase" : `Buy ${selectedPack.name}`}
        </button>
        <p className={styles.buyPrice} id="shop-pack-price">
          <CreditMark size={17} /> <strong>{formatCredits(selectedPack.cost)}</strong> credits
        </p>
        <div className={styles.contents}>
          <div>
            <h3><span aria-hidden="true" className={styles.cardsIcon} /> In this pack</h3>
            <span className={styles.cardCount}>{selectedPack.cardCount} {selectedPack.cardCount === 1 ? "card" : "cards"}</span>
            <ul>
              {selectedPack.slots.map(({ rarity, quantity }, index) => (
                <RarityRow key={index} name={rarity.name} value={quantity} />
              ))}
            </ul>
          </div>
          <div>
            <h3><span aria-hidden="true" className={styles.bonusIcon} /> Bonus chances</h3>
            {bonuses.length > 0
              ? <ul>{bonuses.map(({ rarity, percentage }, index) => (
                  <RarityRow key={index} name={rarity.name} value={`${percentFormat.format(percentage)}%`} />
                ))}</ul>
              : <p>No bonus cards configured.</p>}
          </div>
        </div>
        {selectedPack.remainingPurchases !== null && (
          <p className={styles.packNotes}>
            {selectedPack.remainingPurchases} {selectedPack.remainingPurchases === 1 ? "purchase" : "purchases"} remaining
          </p>
        )}
        {!dialogOpen && error && <p className={styles.errorNote} role="alert">{error}</p>}
      </section>}

      {!showingEvent && selectedPackCount > 0 && (
        <p className={styles.ownedNote}>
          {selectedPackCount === 1 ? "You already have this pack in " : `You already have ${selectedPackCount} of these packs in `}
          <Link href={`/inventory?pack=${selectedPack.id}`}>Inventory</Link>.
        </p>
      )}

      {dialogOpen && !showingEvent && (
        <PackDialog labelledBy="purchase-title" onClose={closeDialog} purchase>
          {pending || purchased ? (
            <PurchaseFeedback onClose={closeDialog} receipt={purchased} refreshing={purchaseUncertain} />
          ) : <>
            <h2 className={styles.formHeading} id="purchase-title" ref={formHeadingRef} tabIndex={-1}>Confirm your purchase</h2>
            <p className={styles.dialogSummary}>{selectedPack.name}</p>
            <div className={styles.quantityRow}>
              <span>Quantity</span>
              <div className={styles.quantityControl}>
                <button aria-label="Remove one pack" className={`${ui.secondary} ${ui.icon}`} disabled={quantity <= 1} onClick={() => setQuantity((current) => Math.max(1, current - 1))} type="button">−</button>
                <strong>{quantity}</strong>
                <button aria-label="Add one pack" className={`${ui.secondary} ${ui.icon}`} disabled={quantity >= maxQuantity} onClick={() => setQuantity((current) => Math.min(maxQuantity, current + 1))} type="button">+</button>
              </div>
            </div>
            <div className={styles.totalRow}><span>Total</span><strong><CreditMark size={20} />{formatCredits(totalCost)} <small>credits</small></strong></div>
            {credits !== null && !insufficientCredits && <p className={styles.balanceAfter}>Balance after purchase <span>{formatCredits(credits - totalCost)} credits</span></p>}
            {insufficientCredits && <p className={styles.errorNote} role="alert">You need {formatCredits(totalCost - (credits ?? 0))} more credits for this purchase.</p>}
            {!purchaseUncertain && exceedsLimit && <p className={styles.errorNote} role="alert">The purchase limit for this pack has been reached.</p>}
            {error && <p className={styles.errorNote} role="alert">{error}</p>}
            {purchaseReviewed && (
              <p className={styles.dialogSummary} role="status">
                Balance and inventory refreshed. <Link className="text-link" href="/inventory">Check your sealed packs</Link> before placing another order.
              </p>
            )}
            <div className={`${ui.actions} ${styles.purchaseActions}`}>
              <button className={ui.secondary} onClick={closeDialog} type="button">Cancel</button>
              {purchaseUncertain ? (
                <button className={ui.primary} onClick={() => void reconcilePurchase()} type="button">Refresh balance</button>
              ) : (
                <button className={ui.primary} disabled={insufficientCredits || exceedsLimit} onClick={() => void confirmPurchase()} type="button">
                  Confirm
                </button>
              )}
            </div>
          </>}
        </PackDialog>
      )}

    </div>
  );
}
