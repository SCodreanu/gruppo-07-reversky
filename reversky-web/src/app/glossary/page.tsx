import { publicMetadata } from "@/lib/public-seo";
import Link from "next/link";
import { PublicInfoPage } from "@/components/public-info-page";
import styles from "@/components/public-info-page.module.css";

export const metadata = publicMetadata("/glossary",
  "Glossary",
  "Look up Reversky card types, combat terms, and the world of the Reverse Rain.",
);

const cardTerms = [
  ["Booster", "A pack you open to add cards to your collection. The number of cards depends on the pack."],
  ["Creature", "A card that fights in a clash using its ATK and DEF."],
  ["Deck", "The set of cards a player brings to a match. The active rules define its size and composition."],
  ["Hidden", "A card placed face down when drawn. It activates automatically when its condition is met."],
  ["Item", "A card whose effect triggers once when its condition is met."],
  ["Rarity", "A card’s tier, from Common to Mutant."],
  ["Spell", "A card that resolves automatically when drawn. Some effects wait for a creature to enter play."],
  ["Terrain", "A card that affects the shared battlefield while it stays in play. Only one Terrain can be active at a time."],
];

const combatTerms = [
  ["ATK (Attack)", "A creature’s attack stat. Theory matchups and card effects can modify the damage it deals."],
  ["Clash", "A matchup between two creatures that can last several rounds."],
  ["DEF (Defense)", "A creature’s defense stat. Damage reduces DEF, and the creature is defeated at zero or below."],
  ["Life points", "A player’s health in a match. Reaching zero life points means defeat."],
  ["Match", "An automatically simulated battle between two players, started through a friendly challenge or ranked matchmaking."],
  ["Round", "One exchange of attacks between two creatures. Both attack at the same time."],
];

const worldTerms = [
  ["The Reverse", "The name for what may lie beyond the Rifts. The Theories disagree about its nature."],
  ["Reverse Rain", "The eleven-minute event when rain rose from the ground into a clear sky."],
  ["Rifts", "Openings in reality that appeared when the Reverse Rain ended."],
  ["Theory", "One of four explanations for the Reverse Rain and a faction in combat. The four are the Wound, the Invitation, the Archive, and the Dream."],
];

const sections = [
  { title: "Cards and decks", terms: cardTerms },
  { title: "Combat", terms: combatTerms },
  { title: "The world", terms: worldTerms },
];

export default function GlossaryPage() {
  return (
    <PublicInfoPage
      eyebrow="Information"
      title="Glossary"
      summary="Quick definitions for Reversky’s cards, battles, and world."
    >
      {sections.map(({ title, terms }) => (
        <section className={styles.section} key={title}>
          <h2>{title}</h2>
          <div className={styles.typeGrid}>
            {terms.map(([term, definition]) => (
              <article className={styles.typeItem} key={term}>
                <h3>{term}</h3>
                <p>{definition}</p>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className={styles.section}>
        <h2>Learn more</h2>
        <p>See the <Link href="/rules">Rules</Link> for how battles work and the <Link href="/lore">Lore</Link> for the story behind the Rifts.</p>
      </section>
    </PublicInfoPage>
  );
}
