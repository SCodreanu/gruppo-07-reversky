"use client";

import { useEffect, useState } from "react";
import { gameFetch } from "@/lib/api/browser";
import type { DeckRules, FactionSummary } from "@/lib/api/contracts";
import styles from "@/components/public-info-page.module.css";

type ActiveRules = Omit<DeckRules, "rarities"> & {
  startingLifePoints: number;
  maxRounds: number;
  factionBonuses: { originFactionId: number; targetFactionId: number; atkBonus: number; defBonus: number }[];
};

const deckCounts = [
  ["deckCreatures", "Creatures"],
  ["deckSpells", "Spells"],
  ["deckHidden", "Hidden cards"],
  ["deckItems", "Items"],
  ["deckTerrains", "Terrain cards"],
] as const;

const cardTypes = [
  ["Creature", "Fights with ATK and DEF."],
  ["Spell", "Resolves an immediate effect."],
  ["Hidden", "Waits for a condition, then triggers its effect."],
  ["Item", "Waits for its trigger, activates once, and is then consumed."],
  ["Terrain", "Affects the field while in play. Another Terrain can replace it, and a card effect can remove it."],
];

function signed(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

export function ActiveRuleSections() {
  const [rules, setRules] = useState<ActiveRules | null>();
  const [factions, setFactions] = useState<FactionSummary[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void gameFetch<ActiveRules>("rules", { signal }).then(result => {
      if (!signal.aborted) setRules(result.ok ? result.data : null);
    });
    void gameFetch<FactionSummary[]>("factions", { signal }).then(result => {
      if (!signal.aborted && result.ok && Array.isArray(result.data)) setFactions(result.data);
    });
    return () => controller.abort();
  }, []);

  function factionName(id: number) {
    return factions.find(faction => faction.id === id)?.name ?? `Faction ${id}`;
  }

  const status = rules === null ? "Active rule values are temporarily unavailable." : "Loading active rules…";
  return (
    <>
      <section className={styles.section}>
        <h2>A match at a glance</h2>
        <p>
          Two players bring decks they built in advance. There is no hand to play from: after a challenge is accepted,
          the match is simulated automatically. Creatures enter the clash and card effects shape what happens next.
          A player loses if their life points reach zero or if they alone run out of creatures to field.
          If both players run out of creatures or the match reaches the round limit, the player with more life points wins.
          If their life points are equal in either case, the match ends in a draw.
        </p>
        <p role="status">{rules ? `Each player starts with ${rules.startingLifePoints} life points. A match lasts up to ${rules.maxRounds} rounds.` : status}</p>
      </section>

      <section className={styles.section}>
        <h2>{rules ? `Build a ${rules.deckSize}-card deck` : "Build a deck"}</h2>
        <p>Each card type has its own required count.</p>
        <div className={styles.deckGrid}>
          {rules && deckCounts.map(([field, label]) => (
            <div className={styles.deckItem} key={label}>
              <strong>{rules[field]}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Know your cards</h2>
        <div className={styles.typeGrid}>
          {cardTypes.map(([name, description]) => (
            <article className={styles.typeItem} key={name}>
              <h3>{name}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Faction matchups</h2>
        <p>Find your creature’s faction first, then its opponent’s. The modifiers apply to your creature.</p>
        {rules?.factionBonuses.length === 0 && <p>No faction bonuses are active.</p>}
        <div className={styles.theoryList}>
          {rules?.factionBonuses.map(({ originFactionId, targetFactionId, atkBonus, defBonus }) => (
            <div className={styles.theoryRow} key={`${originFactionId}-${targetFactionId}`}>
              <strong>{factionName(originFactionId)} against {factionName(targetFactionId)}</strong>
              <span className={styles.theoryBonus}>{signed(atkBonus)} ATK / {signed(defBonus)} DEF</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
