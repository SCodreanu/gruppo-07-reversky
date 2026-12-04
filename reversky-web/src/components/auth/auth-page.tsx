import type { ReactNode } from "react";
import { PublicHeader } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { AuthMascot } from "./auth-mascot";
import { AuthScene, type AuthView } from "./auth-scene";
import styles from "./auth-page.module.css";

export function AuthPage({
  active = "login",
  view,
  title,
  description,
  children,
}: {
  active?: "login" | "register";
  view?: AuthView;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const storyCopy = (
    <>
      <div className={styles.storyCopy}>
        <p className={`display-type ${styles.storyTitle}`}>{title}</p>
        <p className={styles.storyText}>{description}</p>
      </div>
      <div className={styles.storyFoot}>
        <span>Four theories. One threshold.</span>
      </div>
    </>
  );

  return (
    <div className={view ? `${styles.page} ${styles.editorial}` : styles.page} data-auth-view={view}>
      {view && <a className={styles.skipLink} href="#auth-main-content">Skip to main content</a>}
      <PublicHeader active={view === "forgot" || view === "reset" ? "none" : active} variant={view ? "auth" : undefined} />
      <main className={styles.main} id={view ? "auth-main-content" : undefined} tabIndex={view ? -1 : undefined}>
        {view ? <AuthScene view={view}>{storyCopy}</AuthScene> : <section className={styles.story} aria-label="Reversky">{storyCopy}</section>}
        <section className={styles.panelWrap}>
          <div className={styles.panel}>{children}</div>
          {view && <AuthMascot key={view} view={view} />}
        </section>
      </main>
      {!view && <SiteFooter />}
    </div>
  );
}
