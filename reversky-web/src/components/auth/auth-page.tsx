import type { ReactNode } from "react";
import { PublicHeader } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { AuthScene, type AuthView } from "./auth-scene";
import styles from "./auth-page.module.css";

export function AuthPage({
  active = "login",
  view,
  eyebrow,
  title,
  description,
  children,
}: {
  active?: "login" | "register";
  view?: AuthView;
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const storyCopy = (
    <>
      <div className={styles.storyCopy}>
        <p className="eyebrow">{eyebrow}</p>
        <p className={`display-type ${styles.storyTitle}`}>{title}</p>
        <p className={styles.storyText}>{description}</p>
      </div>
      <div className={styles.storyFoot}>
        <span>Four theories. One threshold.</span>
      </div>
    </>
  );

  return (
    <div className={view ? `${styles.page} ${styles.editorial}` : styles.page}>
      <PublicHeader active={view === "forgot" ? "none" : active} variant={view ? "auth" : undefined} />
      <main className={styles.main}>
        {view ? <AuthScene view={view}>{storyCopy}</AuthScene> : <section className={styles.story} aria-label="Reversky">{storyCopy}</section>}
        <section className={styles.panelWrap}>
          <div className={styles.panel}>{children}</div>
        </section>
      </main>
      <SiteFooter variant={view ? "auth" : undefined} />
    </div>
  );
}
