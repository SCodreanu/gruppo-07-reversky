import { publicMetadata } from "@/lib/public-seo";
import Link from "next/link";
import { PublicHeader } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { WorldAtlas } from "./world-atlas";
import styles from "./world.module.css";

export const metadata = publicMetadata("/lore",
  "The world",
  "Discover the Reverse Rain, the Rifts, and the four competing Theories behind Reversky.",
);

export default function LorePage() {
  return (
    <div className={styles.page}>
      <PublicHeader active="none" />
      <main className={styles.main}>
        <h1 className={styles.visuallyHidden}>The world</h1>
        <WorldAtlas />
        <div className={styles.story}>
          <header className={styles.storyIntro}>
            <h2 className="display-type">The rain began to rise.</h2>
            <p>One ordinary afternoon, rain lifted from the ground into a cloudless sky. It lasted eleven minutes. Then the Rifts opened.</p>
          </header>
          <section aria-labelledby="ordinary-day">
            <h2 id="ordinary-day" className="display-type">An ordinary day, turned inside out</h2>
            <p>The world did not end with a war or an explosion. The rain simply began to fall upward.</p>
            <p>
              For eleven minutes, the drops climbed away from the streets and disappeared into a clear sky. When the rain
              stopped, Rifts had opened in the world. Something had crossed through them, and nothing looked quite ordinary again.
            </p>
          </section>
          <section aria-labelledby="crosses-over">
            <h2 id="crosses-over" className="display-type">What crosses over?</h2>
            <p>The things that emerge from the Rifts are not monsters in the usual sense. They are consequences.</p>
            <p>
              The Reverse Rain left the world with questions instead of answers. Every card, creature, and clash offers
              another glimpse of what waits on the other side.
            </p>
          </section>
          <div className={styles.cta}>
            <p>Choose a Theory. Build a deck. Find out what waits beyond the veil.</p>
            <Link className="button" href="/register">Enter Reversky <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
