"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PortalIcon } from "@/components/portal-icon";
import { gameFetch, problemMessage } from "@/lib/api/browser";
import type { DeckSummary } from "@/lib/api/contracts";
import cardStyles from "@/components/cards/cards.module.css";
import styles from "./decks.module.css";

type ListState = { decks?: DeckSummary[]; error?: string };

export function DeckList() {
  const router = useRouter();
  const [state, setState] = useState<ListState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let active = true;
    void gameFetch<DeckSummary[]>("decks").then((result) => {
      if (!active) return;
      if (!result.ok && result.status === 401) {
        router.replace(`/login?next=${encodeURIComponent("/decks")}`);
        return;
      }
      setState(result.ok ? { decks: result.data } : { error: problemMessage(result.problem) });
    });
    return () => {
      active = false;
    };
  }, [attempt, router]);

  async function deleteDeck(deck: DeckSummary) {
    setDeletingId(deck.id);
    setActionError("");
    const result = await gameFetch<null>(`decks/${deck.id}`, { method: "DELETE" });
    setDeletingId(null);
    setConfirmingId(null);
    if (!result.ok) {
      setActionError(problemMessage(result.problem));
      return;
    }
    setState((current) => ({ decks: current?.decks?.filter((item) => item.id !== deck.id) ?? [] }));
  }

  if (!state) return <PortalLoading label="Loading your decks…" />;
  if (state.error) {
    return (
      <div className={cardStyles.state} role="alert">
        <p>{state.error}</p>
        <button className="button button--quiet" type="button" onClick={() => {
          setState(null);
          setAttempt((value) => value + 1);
        }}>Try again</button>
      </div>
    );
  }

  const decks = state.decks ?? [];
  return (
    <>
      <div className={styles.listHeading}>
        <span className={styles.muted}>{decks.length} {decks.length === 1 ? "deck" : "decks"}</span>
        <Link className="button" href="/decks/new"><PortalIcon name="add" /> New deck</Link>
      </div>
      {actionError && <p className="input-error" role="alert">{actionError}</p>}
      {decks.length === 0 ? (
        <div className={cardStyles.state}><p>You have no decks yet. Build one from your collection.</p></div>
      ) : (
        <ul className={styles.deckGrid} aria-label="Saved decks">
          {decks.map((deck) => (
            <li className={styles.deckCard} key={deck.id}>
              <div className={styles.deckVisual} aria-hidden="true">
                <span className={styles.deckBack} />
              </div>
              <div className={styles.deckInfo}>
                <strong className="display-type">{deck.name}</strong>
                <div className={styles.deckMeta}>
                  <span className={styles.muted}>{deck.cardCount} cards</span>
                  <span className={deck.valid ? styles.valid : styles.invalid}>
                    <PortalIcon name={deck.valid ? "check" : "help"} />
                    {deck.valid ? "Ready to play" : "Needs changes"}
                  </span>
                </div>
              </div>
              <div className={styles.deckActions}>
                <Link className="button button--quiet" href={`/decks/${deck.id}`} aria-label={`Edit ${deck.name}`}>
                  <PortalIcon name="edit" /> Edit
                </Link>
                {confirmingId === deck.id ? (
                  <span className={styles.confirm}>
                    <button type="button" className={styles.dangerLink} disabled={deletingId === deck.id} onClick={() => void deleteDeck(deck)}>
                      {deletingId === deck.id ? "Deleting…" : "Confirm delete"}
                    </button>
                    <button type="button" className={styles.plainLink} disabled={deletingId === deck.id} onClick={() => setConfirmingId(null)}>Cancel</button>
                  </span>
                ) : (
                  <button type="button" className={styles.plainLink} aria-label={`Delete ${deck.name}`} disabled={deletingId !== null} onClick={() => setConfirmingId(deck.id)}>Delete</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
