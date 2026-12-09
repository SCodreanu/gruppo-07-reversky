import { publicMetadata } from "@/lib/public-seo";
import Link from "next/link";
import { PublicInfoPage } from "@/components/public-info-page";
import styles from "@/components/public-info-page.module.css";

export const metadata = publicMetadata("/terms",
  "Terms of Service",
  "Terms for player accounts, virtual cards, credits and play in the Reversky academic demo.",
);

export default function TermsPage() {
  return (
    <PublicInfoPage
      eyebrow="Information"
      title="Terms of Service"
      summary="What to expect from the Reversky demo and the rules that apply when you play."
      showBanner={false}
    >
      <section className={styles.section}>
        <h2>The demo and your account</h2>
        <p>
          Reversky is an academic digital collectible card game by{" "}
          <Link href="/about">Downfall Digital Game Studio</Link>. These terms apply to this demo.
          An account lets you collect cards, build decks, trade and take part in challenges and ranked play.
        </p>
        <p>
          Use an email address you control, choose a username that does not impersonate someone else and keep
          your sign-in details private. You can use email and password or Google where available. To learn how
          those options use your data, read the <Link href="/privacy">Privacy Policy</Link>.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Virtual cards, packs and credits</h2>
        <p>
          You can spend in-game credits on packs. The shop shows each pack’s price in credits and its possible
          contents. Cards and credits are for use within Reversky and have no cash value. The demo takes no
          real-money payments. Use the in-game trade feature to exchange eligible cards with other players.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Fair play</h2>
        <p>
          Follow the <Link href="/rules">game rules</Link> and respect other players. Cheating, abusing bugs,
          accessing another player’s account, harassing others and disrupting the service are prohibited.
          Report problems through the project channel. The team may restrict access if necessary to protect
          players or keep the demo working, for example if an account is used to abuse trades or disrupt matches.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Project materials</h2>
        <p>
          The project name, artwork, cards, text and code belong to their respective rights holders.
          Playing the demo lets you use these materials within the game. Any separate licences for project
          materials continue to apply.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Availability and contact</h2>
        <p>
          The team may adjust card balance, update the rules or take the demo offline for maintenance. A test
          reset can clear your collection, credits and match history. Your rights under applicable law still apply.
        </p>
        <p>For questions, use the project channel through which you received access to the demo.</p>
      </section>
    </PublicInfoPage>
  );
}
