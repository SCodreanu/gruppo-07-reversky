import Image from "next/image";
import Link from "next/link";
import { PublicHeader } from "@/components/brand";
import { PublicHero } from "@/components/public-hero";
import { ReverskySeal } from "@/components/reversky-seal";
import { SiteFooter } from "@/components/site-footer";
import { StructuredData } from "@/components/structured-data";
import { publicMetadata, publicOrigin, publicPageUrl, siteName } from "@/lib/public-seo";
import { LandingMascot } from "./landing-mascot";
import styles from "./page.module.css";

export const metadata = publicMetadata("/", "Reversky | The veil is lifting",
  "Enter the world of Reversky: collect cards, build your deck, and face what waits beyond the veil.",
);

const theories = [
  { id: "wound", name: "Theory of the Wound", description: "Something beyond the world has scratched it open. The Reverse Rain may be the way it bleeds." },
  { id: "invitation", name: "Theory of the Invitation", description: "Someone once asked for something to come. Now, at last, something has answered." },
  { id: "archive", name: "Theory of the Archive", description: "The Reverse is the world’s memory. The Rifts are memories demanding to be lived again." },
  { id: "dream", name: "Theory of the Dream", description: "Perhaps we are the Reverse, and the ordinary world is only a dream beyond the rain." },
] as const;

const composition = [
  [20, "Creatures"],
  [6, "Spells"],
  [2, "Hidden cards"],
  [1, "Item"],
  [1, "Terrain"],
] as const;

export default function PublicEntryPage() {
  const origin = publicOrigin();
  return (
    <div className={styles.page}>
      {origin && <StructuredData data={{
        "@type": "WebSite",
        name: siteName,
        url: publicPageUrl("/", origin),
        publisher: { "@id": `${publicPageUrl("/about", origin)}#organization` },
        inLanguage: "en",
      }} />}
      <PublicHeader active="register" />
      <main>
        <PublicHero titleId="landing-title" firstSectionId="game" side={<LandingMascot />}>
          <h1 id="landing-title" className={`display-type ${styles.title}`}>
            <span>The darkest</span>{" "}
            <span>stories deserve</span>{" "}
            <span>to be <em>played.</em></span>
          </h1>
          <p className={styles.intro}>
            Step through the veil, collect cards, and discover the four Theories that shape Reversky.
            Every encounter can change the story.
          </p>
          <Link className="button" href="/register">Create your account <span aria-hidden="true">→</span></Link>
        </PublicHero>

        <div className={styles.content}>
          <section className={`${styles.section} ${styles.game}`} aria-labelledby="game">
            <div className={styles.copy}>
              <h2 id="game" className="display-type" tabIndex={-1}>Build your deck. Let the clash unfold.</h2>
              <p>Every deck brings a precise mix of creatures and support cards into the match. Find the cards you want to build around, then choose how they’ll work together.</p>
              <dl className={styles.deckCounts} aria-label="30-card deck composition">
                {composition.map(([value, name]) => (
                  <div key={name}><dt>{name}</dt><dd className="display-type">{value}</dd></div>
                ))}
              </dl>
              <Link className="text-link" href="/rules">Learn how to play<span aria-hidden="true">→</span></Link>
            </div>
            <div className={styles.fan} aria-hidden="true">
              {["archive", "wound", "invitation"].map((id) => (
                <div className={styles.fanCard} key={id}>
                  <Image src={`/images/world/${id}-card.webp`} alt="" fill sizes="(max-width: 760px) 28vw, 190px" />
                </div>
              ))}
            </div>
          </section>

          <section className={styles.battle} aria-labelledby="battle-title">
            <Image className={styles.battleImage} src="/images/arena/duel-entrance.webp" alt="" fill sizes="(max-width: 1400px) 96vw, 1320px" />
            <div className={styles.copy}>
              <h2 id="battle-title" className="display-type">The match plays itself.</h2>
              <p>Once a challenge is accepted, the match resolves automatically. Creatures clash while spells, hidden cards, items, and terrain can change the outcome.</p>
              <Link className="text-link" href="/rules#match-at-a-glance">See how a match unfolds<span aria-hidden="true">→</span></Link>
            </div>
            <div className={styles.seal}><ReverskySeal /></div>
          </section>

          <section className={`${styles.section} ${styles.lore}`} id="lore" aria-labelledby="lore-title">
            <div className={styles.copy}>
              <h2 id="lore-title" className="display-type">The rain began to rise.</h2>
              <p>One ordinary afternoon, rain began to lift from the ground into a cloudless sky. It lasts about eleven minutes. Rifts open, and something crosses over.</p>
              <Link className="text-link" href="/lore#theories">Explore the four Theories<span aria-hidden="true">→</span></Link>
            </div>
            <ul className={styles.theories}>
              {theories.map(({ id, name, description }) => (
                <li key={id}>
                  <Image className={styles.emblem} src={`/images/world/${id}-emblem.webp`} alt="" width={44} height={56} />
                  <div>
                    <h3 className="display-type">{name}</h3>
                    <p>{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.finalCta} aria-labelledby="final-cta-title">
            <h2 id="final-cta-title" className="display-type">Choose your cards. Find out what waits beyond the veil.</h2>
            <Link className="button" href="/register">Create your account <span aria-hidden="true">→</span></Link>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
