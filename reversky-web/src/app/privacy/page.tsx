import { publicMetadata } from "@/lib/public-seo";
import Link from "next/link";
import { PublicInfoPage } from "@/components/public-info-page";
import styles from "@/components/public-info-page.module.css";

export const metadata = publicMetadata("/privacy",
  "Privacy Policy",
  "How the Reversky academic demo handles account data, Google sign-in and browser storage.",
);

export default function PrivacyPage() {
  return (
    <PublicInfoPage
      eyebrow="Information"
      title="Privacy Policy"
      summary="What information Reversky uses to run the academic demo, who can see it and how to ask about your data."
      showBanner={false}
    >
      <section className={styles.section}>
        <h2>Who runs the demo</h2>
        <p>
          Reversky is a Laboratorio Integrato student project developed by{" "}
          <Link href="/about">Downfall Digital Game Studio</Link>. For privacy questions about this demo, use the
          project channel through which you received access.
        </p>
      </section>

      <section className={styles.section}>
        <h2>What we collect and why</h2>
        <p>
          The public pages are open to visitors. If you register, we keep your username, email address and a
          record of when you acknowledged this notice and agreed to the terms. If you set a password, Reversky
          stores a hash of it. Your email is used for account verification and requested password resets.
        </p>
        <p>
          Your account keeps your collection, decks, credit balance and pack history between visits. Reversky
          also records friendships, challenges, trades, match results, rankings and notifications so those
          features work. Other players see your username and the game information they need to interact with
          you, such as a match result or a trade offer.
        </p>
        <p>
          We use session tokens and verification records to protect access to your account. The registration
          checkbox records your acknowledgement of this notice.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Google sign-in</h2>
        <p>
          Google sign-in is optional. When it is available, the sign-in and registration screens may contact
          Firebase Hosting for the public configuration used to display the Google option. That request does
          not include the details you type into the form.
        </p>
        <p>
          If you choose Google sign-in or link a Google account, Google and Firebase handle authentication.
          Reversky receives a verified email address and a Firebase account identifier to create or match your
          player account. Google may process technical data such as your IP address and browser details. Firebase
          Authentication processes data in the United States. Read the{" "}
          <a href="https://firebase.google.com/support/privacy">Firebase privacy notice</a> and the{" "}
          <a href="https://policies.google.com/privacy">Google Privacy Policy</a> for details.
        </p>
      </section>

      <section id="cookies" className={styles.section}>
        <h2>Cookies and browser storage</h2>
        <p>
          Reversky sets <code>reversky_access</code> (normally 15 minutes) and <code>reversky_refresh</code>{" "}
          (up to 30 days) when you sign in. These cookies authenticate requests and let the session renew.
          Signing out clears both cookies. If you choose an avatar, the browser saves that preference until you
          change it or clear site data. The Arena stores pending challenge IDs for this tab, so refreshing the
          page can still take you to the battle once your opponent accepts.
        </p>
        <p>
          This demo uses browser storage for these functions. It does not use advertising or analytics trackers.
          You can clear Reversky’s cookies and local storage in your browser settings.
        </p>
      </section>

      <section className={styles.section}>
        <h2>Retention and your rights</h2>
        <p>
          Account and game records remain in the demo database while the environment is in use, until they are
          removed or the environment is reset. Verification links normally expire after 24 hours and password
          reset links after 30 minutes. Google handles retention of data it processes under its own service terms.
        </p>
        <p>
          Where applicable, you can ask for access, correction, erasure, restriction or portability of your data,
          or object to certain uses. Contact the project team through your course channel. You can also lodge
          a complaint with a data protection authority such as the{" "}
          <a href="https://www.garanteprivacy.it/">Italian Data Protection Authority</a>.
        </p>
        <p>Read the <Link href="/terms">Terms of Service</Link> for rules on using the demo.</p>
      </section>
    </PublicInfoPage>
  );
}
