import type { Metadata } from "next";
import Link from "next/link";
import { PublicInfoPage } from "@/components/public-info-page";
import styles from "@/components/public-info-page.module.css";

export const metadata: Metadata = {
  title: "About",
  description: "Meet the team behind Reversky and discover how its digital horror card game took shape.",
};

export default function AboutPage() {
  return (
    <PublicInfoPage
      eyebrow="Information"
      title="About Reversky"
      summary="Reversky is a digital collectible card game where you build a deck and watch it battle in a world changed by the Reverse Rain."
    >
      <section className={styles.section}>
        <h2>Strategy starts with your deck</h2>
        <p>
          Collect cards and build a deck for a challenge. Both players choose their decks before the match.
          Once the challenge is accepted, the game shuffles the decks and resolves the battle automatically, so you
          can see how your choices play out round by round.
        </p>
        <p><Link href="/rules">Read the Rules</Link> for deck building and combat.</p>
      </section>

      <section className={styles.section}>
        <h2>The world after the Reverse Rain</h2>
        <p>
          Reversky draws on online horror and folklore, from the Backrooms and SCP to Appalachian legends and
          Japanese yōkai. Those influences come together in a world where rain rises into the sky and opens Rifts
          in familiar places. Four rival Theories try to explain what happened.
        </p>
        <p><Link href="/lore">Explore the Lore</Link> to read about the Reverse Rain and the four Theories.</p>
      </section>

      <section className={styles.section}>
        <h2>Who made Reversky</h2>
        <p>
          Reversky began as a Laboratorio Integrato project. Nine students in digital strategy, web development,
          and software development formed Downfall Digital Game Studio and created the setting, cards, visual
          identity, and web portal together.
        </p>
      </section>
    </PublicInfoPage>
  );
}
