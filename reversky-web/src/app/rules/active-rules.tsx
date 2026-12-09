"use client";

import { useEffect, useState } from "react";
import { gameFetch } from "@/lib/api/browser";
import type { DeckRules, FactionSummary } from "@/lib/api/contracts";
import { RulesSeal } from "./rules-seal";
import styles from "./rules.module.css";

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
      <section className={`${styles.section} ${styles.match}`} aria-labelledby="match-at-a-glance">
        <div className={styles.copy}>
          <h2 className="display-type" id="match-at-a-glance" tabIndex={-1}>A match at a glance</h2>
          <p>
            Both players build their decks before the match. Once a challenge is accepted, creatures clash
            automatically and card effects resolve as they trigger.
          </p>
          <dl className={styles.outcomes}>
            <div>
              <dt>When the match ends</dt>
              <dd>A player loses when they reach zero life points or run out of creatures first. If both players reach zero life points, the match is a draw.</dd>
            </div>
            <div>
              <dt>When life totals decide</dt>
              <dd>If both players run out of creatures or the match reaches its round limit, the player with more life points wins. Equal life points mean a draw.</dd>
            </div>
          </dl>
          <p className={styles.liveRule} role="status">{rules ? `Each player starts with ${rules.startingLifePoints} life points. A match lasts up to ${rules.maxRounds} rounds.` : status}</p>
        </div>
        <RulesSeal />
      </section>

      <section className={`${styles.section} ${styles.deck}`}>
        <div className={styles.deckArt} aria-hidden="true">
          <span /><span /><span />
        </div>
        <div className={styles.copy}>
          <h2 className="display-type">{rules ? `Build a ${rules.deckSize}-card deck` : "Build a deck"}</h2>
          <p>Each card type has its own required count.</p>
          {rules && <div className={styles.deckGrid}>
            {deckCounts.map(([field, label]) => (
              <div className={styles.deckItem} key={label}>
                <strong>{rules[field]}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className="display-type">Know your cards</h2>
        <div className={styles.typeGrid}>
          {cardTypes.map(([name, description]) => (
            <article className={styles.typeItem} key={name}>
              <h3 className="display-type">{name}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className="display-type">Faction matchups</h2>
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
