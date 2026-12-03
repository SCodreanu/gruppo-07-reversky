import Link from "next/link";
import { Brand } from "@/components/brand";
import styles from "./site-footer.module.css";

const groups = [
  {
    title: "Discover",
    links: [
      { label: "The game", href: "/rules" },
      { label: "The lore", href: "/lore" },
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
      { label: "Privacy policy", href: "#" },
      { label: "Terms of use", href: "#" },
    ],
  },
];

const authGroups = [
  {
    title: "Explore",
    links: [
      { label: "The world of Reversky", href: "/lore" },
      { label: "How to play", href: "/rules" },
      { label: "Glossary", href: "/glossary" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    title: "Information & support",
    links: [{ label: "About", href: "/about" }, { label: "Contact" }, { label: "Privacy Policy" }],
  },
];

export function SiteFooter({ variant }: { variant?: "auth" } = {}) {
  const auth = variant === "auth";
  return (
    <footer className={auth ? `${styles.footer} ${styles.authFooter}` : styles.footer}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.identity}>
            <Brand compact wordmark={auth} />
            <p>{auth ? "When reality turns upside down." : "Where reality meets legend."}</p>
            {auth && <span className={styles.studio}>Downfall Digital Game Studio</span>}
          </div>
          {(auth ? authGroups : groups).map((group) => (
            <nav className={styles.group} aria-label={group.title} key={group.title}>
              <h2>{group.title}</h2>
              {group.links.map((link) => (
                link.href ? <Link href={link.href} key={link.label}>{link.label}</Link> : <span key={link.label}>{link.label}</span>
              ))}
            </nav>
          ))}
        </div>
        <div className={styles.bottom}>
          <span>© Reversky</span>
          <span>{auth ? "A digital arcane card game" : "A digital horror card game."}</span>
        </div>
      </div>
    </footer>
  );
}
