import { publicMetadata } from "@/lib/public-seo";
import Image from "next/image";
import { ActiveRuleSections } from "./active-rules";
import Link from "next/link";
import { PublicInfoPage } from "@/components/public-info-page";
import styles from "./rules.module.css";

export const metadata = publicMetadata("/rules",
  "How to play",
  "Learn how Reversky's decks, four Theories, and automatic battles work.",
);

export default function RulesPage() {
  return (
    <PublicInfoPage
      firstSectionId="match-at-a-glance"
      title="Build the plan. Watch it unfold."
      summary="Reversky is a digital horror card game. Build a deck, challenge another player, and let the server resolve the match."
    >
      <ActiveRuleSections />

      <section className={styles.section}>
        <h2 className="display-type">How combat resolves</h2>
        <p>Creatures clash together, and damage permanently reduces their DEF. A creature with DEF at zero or lower dies.</p>
        <div className={styles.combatGrid}>
          <article className={styles.combatCard}>
            <h3 className="display-type">One creature falls</h3>
            <p>The fallen creature’s owner loses one life point for each point of final DEF below zero. At −3 DEF, the owner loses 3 life points. At 0 DEF, the owner loses none.</p>
          </article>
          <article className={styles.combatCard}>
            <h3 className="display-type">Both creatures fall</h3>
            <p>Neither player takes damage from that clash.</p>
          </article>
          <article className={styles.combatCard}>
            <h3 className="display-type">Both survive</h3>
            <p>The clash continues into another round.</p>
          </article>
        </div>
      </section>

      <section className={`${styles.section} ${styles.collect}`}>
        <div className={styles.copy}>
          <h2 className="display-type">Collect cards</h2>
          <p>
            The shop lists each pack’s card count, guaranteed rarities, and possible bonuses. Buy packs with credits,
            open them in your inventory, and use cards from your collection to build decks.
          </p>
          <Link className="button" href="/register">Create your account <span aria-hidden="true">→</span></Link>
        </div>
        <div className={styles.packs} aria-hidden="true">
          {["mini", "standard", "premium"].map((pack) => (
            <div className={styles.pack} key={pack}>
              <Image src={`/images/home/sections/pack-${pack}.webp`} alt="" fill sizes="(max-width: 560px) 27vw, 150px" />
            </div>
          ))}
        </div>
      </section>
    </PublicInfoPage>
  );
}
