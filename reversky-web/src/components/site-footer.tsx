import Link from "next/link";
import { Brand } from "@/components/brand";
import styles from "./site-footer.module.css";

const legalLinks = [
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Service", href: "/terms" },
];

const groups = [
  {
    title: "Discover",
    links: [
      { label: "The world", href: "/lore" },
      { label: "How to play", href: "/rules" },
      { label: "Meet the Theories", href: "/lore#theories" },
    ],
  },
  {
    title: "Your account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Create account", href: "/register" },
    ],
  },
  {
    title: "Information",
    links: [
      { label: "About", href: "/about" },
      { label: "Glossary", href: "/glossary" },
      { label: "FAQ", href: "/faq" },
      ...legalLinks,
    ],
  },
];

const gameGroups = [
  {
    title: "Play",
    links: [
      { label: "Arena", href: "/battles" },
      { label: "Decks", href: "/decks" },
      { label: "Match history", href: "/battles/history" },
    ],
  },
  {
    title: "Your account",
    links: [
      { label: "Your profile", href: "/account" },
      { label: "Collection", href: "/collection" },
      { label: "Inventory", href: "/inventory" },
    ],
  },
  {
    title: "Information",
    links: [
      { label: "Portal guide", href: "/guide" },
      { label: "How to play", href: "/rules" },
      ...legalLinks,
    ],
  },
];

export function SiteFooter({ gameUsername }: { gameUsername?: string }) {
  const gameHome = gameUsername !== undefined;
  const footerGroups = gameHome ? gameGroups : groups;

  return (
    <footer className={gameHome ? [styles.footer, styles.game].join(" ") : styles.footer}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.identity}>
            <Brand compact href={gameHome ? "/home" : undefined} />
            <p>Where reality meets legend.</p>
            {gameHome && <Link className={styles.backHome} href="/">Back to home page</Link>}
          </div>
          {footerGroups.map((group) => (
            <nav className={styles.group} aria-label={group.title} key={group.title}>
              <h2>{group.title}</h2>
              {group.links.map((link) => (
                <Link href={link.href} key={link.label}>
                  {link.label}
                  {link.href === "/account" && gameUsername && <small className={styles.accountName}>{gameUsername}</small>}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <div className={styles.bottom}>
          <span>© Reversky</span>
          <span>A digital horror card game.</span>
        </div>
      </div>
    </footer>
  );
}
