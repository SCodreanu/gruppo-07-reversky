"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CardDetailDialog } from "@/components/cards/card-detail-dialog";
import { CardFilters, EMPTY_FILTERS, Pager, useReferenceData, type CardFilterValues } from "@/components/cards/card-filters";
import { CARD_TYPES, rarityTone, typeLabel } from "@/components/cards/card-meta";
import { CardTile } from "@/components/cards/card-tile";
import { usePaged } from "@/components/cards/use-paged";
import { PortalIcon } from "@/components/portal-icon";
import { gameFetch, problemMessage, queryString } from "@/lib/api/browser";
import type {
  CardType,
  CatalogCard,
  CollectionEntry,
  Deck,
  DeckCardRequest,
  DeckRequest,
  DeckRules,
  DeckValidationResponse,
  DeckViolation,
  Rarity,
} from "@/lib/api/contracts";
import cardStyles from "@/components/cards/cards.module.css";
import styles from "./decks.module.css";

const PAGE_SIZE = 18;

type DeckEntry = { card: CatalogCard; quantity: number };
type Loaded = { rules: DeckRules; deck: Deck | null };
type Validation = { key: string } & (
  { result: DeckValidationResponse; error?: never } | { error: string; result?: never }
);

function DeckCounter({ label, count, required }: { label: string; count: number; required: number }) {
  const complete = count === required;
  return (
    <li className={complete ? styles.counterOk : undefined}>
      <span>{label}</span>
      <strong>{count}/{required}</strong>
      {complete && <PortalIcon name="check" />}
    </li>
  );
}

function QuantityStepper({ card, quantity, canAdd, busy, onChange }: {
  card: CatalogCard;
  quantity: number;
  canAdd: boolean;
  busy: boolean;
  onChange: (card: CatalogCard, delta: number) => void;
}) {
  return (
    <div className={styles.stepper} role="group" aria-label={`Copies of ${card.name}`}>
      <button type="button" aria-label={`Remove one ${card.name}`} disabled={busy || quantity === 0} onClick={() => onChange(card, -1)}>
        <PortalIcon name="remove" />
      </button>
      <span>{quantity}</span>
      <button type="button" aria-label={`Add one ${card.name}`} disabled={busy || !canAdd} onClick={() => onChange(card, 1)}>
        <PortalIcon name="add" />
      </button>
    </div>
  );
}

function requiredByType(rules: DeckRules): Record<CardType, number> {
  return {
    CREATURE: rules.deckCreatures,
    SPELL: rules.deckSpells,
    HIDDEN: rules.deckHidden,
    ITEM: rules.deckItems,
    TERRAIN: rules.deckTerrains,
  };
}

/** Copies allowed by the rarity and the card's own limit; the server also checks variants and balance limits. */
function copyLimit(card: CatalogCard, rarities: Rarity[]): number {
  const rarityLimit = rarities.find((rarity) => rarity.id === card.rarity.id)?.deckLimit ?? Number.POSITIVE_INFINITY;
  return Math.min(rarityLimit, card.copyLimit ?? Number.POSITIVE_INFINITY);
}

export function DeckBuilder({ deckId }: { deckId: number | null }) {
  const router = useRouter();
  const loginNext = deckId === null ? "/decks/new" : `/decks/${deckId}`;
  const { rarities, factions } = useReferenceData();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [entries, setEntries] = useState<Record<number, DeckEntry>>({});
  const [validation, setValidation] = useState<Validation | null>(null);
  const [validationAttempt, setValidationAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveViolations, setSaveViolations] = useState<DeckViolation[]>([]);
  const [savedMessage, setSavedMessage] = useState("");
  const [filters, setFilters] = useState<CardFilterValues>(EMPTY_FILTERS);
  const [pageIndex, setPageIndex] = useState(0);
  const [selected, setSelected] = useState<CatalogCard | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      gameFetch<DeckRules>("decks/rules"),
      deckId === null ? Promise.resolve(null) : gameFetch<Deck>(`decks/${deckId}`),
    ]).then(([rulesResult, deckResult]) => {
      if (!active) return;
      if ((!rulesResult.ok && rulesResult.status === 401) || (deckResult && !deckResult.ok && deckResult.status === 401)) {
        router.replace(`/login?next=${encodeURIComponent(loginNext)}`);
        return;
      }
      if (!rulesResult.ok) {
        setLoadError(problemMessage(rulesResult.problem));
        return;
      }
      if (deckResult && !deckResult.ok) {
        setLoadError(deckResult.status === 404 ? "This deck doesn’t exist or isn’t yours." : problemMessage(deckResult.problem));
        return;
      }
      const deck = deckResult?.data ?? null;
      setLoaded({ rules: rulesResult.data, deck });
      if (deck) {
        setName(deck.name);
        setEntries(Object.fromEntries(deck.cards.map((row) => [row.card.id, { card: row.card, quantity: row.quantity }])));
      }
    });
    return () => {
      active = false;
    };
  }, [deckId, loginNext, router]);

  const deckCards: DeckCardRequest[] = useMemo(
    () => Object.values(entries).map((entry) => ({ cardId: entry.card.id, quantity: entry.quantity })),
    [entries],
  );
  const validationKey = JSON.stringify(deckCards);

  // Live validation against the server rules (ownership, copies, balance), debounced while editing.
  useEffect(() => {
    if (!loaded) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void gameFetch<DeckValidationResponse>("decks/validate", { method: "POST", body: { cards: deckCards } }).then((result) => {
        if (active) {
          setValidation(result.ok
            ? { key: validationKey, result: result.data }
            : { key: validationKey, error: problemMessage(result.problem) });
        }
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loaded, deckCards, validationKey, validationAttempt]);

  const query = queryString({
    name: filters.name.trim(),
    type: filters.type,
    rarityId: filters.rarityId,
    factionId: filters.factionId,
    sort: "type,asc",
    page: pageIndex,
    size: PAGE_SIZE,
  });
  const collection = usePaged<CollectionEntry>("collection", query, loginNext);

  function changeQuantity(card: CatalogCard, delta: number) {
    setSavedMessage("");
    setSaveError("");
    setSaveViolations([]);
    setEntries((current) => {
      const quantity = (current[card.id]?.quantity ?? 0) + delta;
      const next = { ...current };
      if (quantity <= 0) delete next[card.id];
      else next[card.id] = { card, quantity };
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setSaveError("");
    setSaveViolations([]);
    setSavedMessage("");
    const body: DeckRequest = { name: name.trim(), cards: deckCards };
    const result = deckId === null
      ? await gameFetch<Deck>("decks", { method: "POST", body })
      : await gameFetch<Deck>(`decks/${deckId}`, { method: "PUT", body });
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.problem.errors?.[0]?.message ?? problemMessage(result.problem));
      setSaveViolations(result.problem.violations ?? []);
      return;
    }
    setSavedMessage("Deck saved.");
    if (deckId === null) router.replace(`/decks/${result.data.id}`);
  }

  if (loadError) {
    return (
      <div className={cardStyles.state} role="alert">
        <p>{loadError}</p>
        <Link className="button button--quiet" href="/decks">Back to your decks</Link>
      </div>
    );
  }
  if (!loaded) return <div className={cardStyles.state} aria-live="polite"><p>Opening the deck builder…</p></div>;

  const { rules } = loaded;
  const required = requiredByType(rules);
  const list = Object.values(entries).sort((a, b) =>
    CARD_TYPES.indexOf(a.card.type) - CARD_TYPES.indexOf(b.card.type) || a.card.name.localeCompare(b.card.name));
  const countByType = Object.fromEntries(CARD_TYPES.map((type) => [
    type,
    list.filter((entry) => entry.card.type === type).reduce((total, entry) => total + entry.quantity, 0),
  ])) as Record<CardType, number>;
  const total = list.reduce((sum, entry) => sum + entry.quantity, 0);
  const currentCheck = validation?.key === validationKey ? validation : null;
  const currentValidation = currentCheck?.result;
  const violations = saveViolations.length ? saveViolations : currentValidation?.violations ?? [];
  const canSave = name.trim().length > 0 && currentValidation?.valid === true && !saving;

  return (
    <>
      <div className={styles.builderNav}>
        <Link className="text-link" href="/decks">← Back to decks</Link>
        <a className="button button--quiet" href="#deck-title"><PortalIcon name="decks" /> Your deck · {total}/{rules.deckSize}</a>
      </div>
      <div className={styles.builder}>
        <section className={styles.picker} aria-labelledby="picker-title">
          <div className={styles.pickerHeading}>
            <h2 id="picker-title" className="display-type" tabIndex={-1}>Your collection</h2>
            <p>Use + and − to change copies. Select a card to inspect it.</p>
          </div>
          <CardFilters
            values={filters}
            onChange={(values) => {
              setFilters(values);
              setPageIndex(0);
            }}
            rarities={rarities}
            factions={factions}
            resultLabel={collection.page ? `${collection.page.totalElements} cards${collection.loading ? " · updating…" : ""}` : "Loading…"}
          />
          {collection.error && <p className="input-error" role="alert">{collection.error}</p>}
          {collection.page && (
            <div className={`${cardStyles.grid} ${styles.pickerGrid}`} aria-busy={collection.loading}>
              {collection.page.content.map((entry) => {
                const inDeck = entries[entry.card.id]?.quantity ?? 0;
                const available = entry.quantity - entry.reservedQuantity;
                const max = Math.min(available, copyLimit(entry.card, rarities));
                return (
                  <CardTile
                    key={entry.card.id}
                    card={entry.card}
                    badge={inDeck ? `${inDeck}/${entry.quantity}` : `×${entry.quantity}`}
                    dimmed={!entry.card.active}
                    appearance="artwork"
                    onSelect={setSelected}
                    footer={(
                      <QuantityStepper card={entry.card} quantity={inDeck} canAdd={entry.card.active && inDeck < max}
                        busy={saving} onChange={changeQuantity} />
                    )}
                  />
                );
              })}
            </div>
          )}
          {collection.page && <Pager page={collection.page.page} totalPages={collection.page.totalPages} onPage={setPageIndex} />}
        </section>

        <aside className={styles.panel} aria-labelledby="deck-title">
          <h2 id="deck-title" className="display-type" tabIndex={-1}><PortalIcon name="decks" /> Your deck</h2>
          <label className="form-field">
            <span className="field-label">Deck name</span>
            <input className="text-input" maxLength={50} value={name} disabled={saving} onChange={(event) => {
              setName(event.target.value);
              setSavedMessage("");
              setSaveError("");
            }} placeholder="Name your deck" />
          </label>

          <ul className={styles.counters}>
            <DeckCounter label="Total" count={total} required={rules.deckSize} />
            {CARD_TYPES.map((type) => (
              <DeckCounter key={type} label={typeLabel(type)} count={countByType[type]} required={required[type]} />
            ))}
          </ul>

          <div className={styles.saveArea}>
            <div className={styles.status} role="status">
              {currentCheck?.error ? (
                <span className={styles.invalid}><PortalIcon name="warning" /> {currentCheck.error}</span>
              ) : !currentValidation ? (
                <span className={styles.muted}>Checking the rules…</span>
              ) : currentValidation.valid && !violations.length ? (
                <span className={styles.valid}><PortalIcon name="check" /> The deck follows every rule.</span>
              ) : (
                <span className={styles.invalid}><PortalIcon name="warning" /> {violations.length} {violations.length === 1 ? "rule" : "rules"} to fix</span>
              )}
            </div>
            {currentCheck?.error && (
              <button type="button" className="button button--quiet" onClick={() => {
                setValidation(null);
                setValidationAttempt((attempt) => attempt + 1);
              }}>Retry rule check</button>
            )}
            {saveError && <p className="input-error" role="alert">{saveError}</p>}
            {savedMessage && <p className={styles.valid} role="status">{savedMessage}</p>}
            <button className="button" type="button" disabled={!canSave} onClick={() => void save()}>
              <PortalIcon name="save" /> {saving ? "Saving…" : "Save deck"}
            </button>
          </div>

          <a className={styles.browseCards} href="#picker-title">Browse your collection <PortalIcon name="chevron" /></a>
          <div className={styles.panelBody} role="region" aria-label="Deck cards and rule details" tabIndex={0}>
            {violations.length > 0 && (
              <ul className={styles.violations}>
                {violations.map((violation, index) => (
                  <li key={`${violation.code}-${violation.cardId ?? index}`}>
                    <PortalIcon name="cross" />
                    <span>{violation.message}</span>
                  </li>
                ))}
              </ul>
            )}

            {list.length > 0 ? (
              <ul className={styles.deckCards}>
                {list.map((entry) => (
                  <li key={entry.card.id} className={cardStyles[`tone-${rarityTone(entry.card.rarity.name)}`]}>
                    <span className={styles.deckCardName}>
                      <span className={styles.toneDot} aria-hidden="true" />
                      <span>{entry.card.name}<small>{typeLabel(entry.card.type)}</small></span>
                    </span>
                    <QuantityStepper card={entry.card} quantity={entry.quantity}
                      canAdd={entry.card.active && entry.quantity < copyLimit(entry.card, rarities)}
                      busy={saving} onChange={changeQuantity} />
                  </li>
                ))}
              </ul>
            ) : <p className={styles.muted}>No cards added yet.</p>}
          </div>
        </aside>

        {selected && <CardDetailDialog card={selected} onClose={() => setSelected(null)} />}
      </div>
    </>
  );
}
