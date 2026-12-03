import type { ReactNode } from "react";
import { PublicHeader } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import styles from "./auth-page.module.css";

export function AuthPage({
  active = "login",
  entry = false,
  eyebrow,
  title,
  description,
  children,
}: {
  active?: "login" | "register";
  entry?: boolean;
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className={entry ? `${styles.page} ${styles.entry}` : styles.page}>
      <PublicHeader active={active} />
      <main className={styles.main}>
        <section className={styles.story} aria-label="Reversky">
          <div className={styles.storyCopy}>
            <p className="eyebrow">{eyebrow}</p>
            <p className={`display-type ${styles.storyTitle}`}>{title}</p>
            <p className={styles.storyText}>{description}</p>
          </div>
          <div className={styles.storyFoot}>
            <span>Four theories. One threshold.</span>
          </div>
        </section>
        <section className={styles.panelWrap}>
          <div className={styles.panel}>{children}</div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
