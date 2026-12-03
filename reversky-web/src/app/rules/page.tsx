import type { Metadata } from "next";
import { ActiveRuleSections } from "./active-rules";
import Link from "next/link";
import { PublicInfoPage } from "@/components/public-info-page";
import styles from "@/components/public-info-page.module.css";

export const metadata: Metadata = {
  title: "How to play",
  description: "Learn how Reversky's decks, four Theories, and automatic battles work.",
};

export default function RulesPage() {
  return (
    <PublicInfoPage
      eyebrow="The game · Rules"
      title="Build the plan. Watch it unfold."
      summary="Reversky is a digital horror card game. Build a deck, challenge another player, and let the server resolve the match."
    >
      <ActiveRuleSections />

      <section className={styles.section}>
        <h2>How combat resolves</h2>
        <p>Creatures clash together, and damage permanently reduces their DEF. A creature with DEF at zero or lower dies.</p>
        <div className={styles.combatGrid}>
          <article className={styles.combatCard}>
            <span>One creature falls</span>
            <p>The fallen creature’s owner loses one life point for each point of final DEF below zero. At −3 DEF, the owner loses 3 life points. At 0 DEF, the owner loses none.</p>
          </article>
          <article className={styles.combatCard}>
            <span>Both creatures fall</span>
            <p>Neither player takes damage from that clash.</p>
          </article>
          <article className={styles.combatCard}>
            <span>Both survive</span>
            <p>The clash continues into another round.</p>
          </article>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Collect cards</h2>
        <p>
          The shop lists each pack’s card count, guaranteed rarities, and possible bonuses. Buy packs with credits,
          open them in your inventory, and use cards from your collection to build decks.
        </p>
      </section>

      <div className={styles.cta}>
        <p>Ready to build a deck and step into the Reverse Rain?</p>
        <Link className="button" href="/register">Create your account <span aria-hidden="true">→</span></Link>
      </div>
    </PublicInfoPage>
  );
}
