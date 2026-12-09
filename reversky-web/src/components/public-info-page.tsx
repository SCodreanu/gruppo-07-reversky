import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { PublicHeader } from "@/components/brand";
import { PublicHero } from "@/components/public-hero";
import { SiteFooter } from "@/components/site-footer";
import styles from "./public-info-page.module.css";

export function PublicInfoPage({
  eyebrow,
  title,
  summary,
  showBanner = true,
  firstSectionId,
  children,
}: {
  eyebrow?: string;
  title: string;
  summary: string;
  showBanner?: boolean;
  firstSectionId?: string;
  children: ReactNode;
}) {
  const heading = (
    <>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 id={firstSectionId ? "public-info-title" : undefined} className={`display-type ${styles.title}`}>{title}</h1>
      <p className={styles.summary}>{summary}</p>
      <Link className={styles.backLink} href="/">← Back to Reversky</Link>
    </>
  );
  return (
    <div className={styles.page}>
      <PublicHeader active="none" />
      <main className={styles.main} data-full-hero={firstSectionId ? true : undefined}>
        {firstSectionId ? (
          <PublicHero titleId="public-info-title" firstSectionId={firstSectionId}>{heading}</PublicHero>
        ) : (
          <header className={showBanner ? styles.hero : styles.documentHeader}>
            {showBanner && <Image
              className={styles.banner}
              src="/images/reverse-rain-banner.png"
              alt=""
              fill
              sizes="(max-width: 520px) calc(100vw - 20px), (max-width: 660px) calc(100vw - 40px), (max-width: 760px) 620px, (max-width: 1424px) calc(100vw - 64px), 1360px"
              preload
            />}
            <div className={styles.heroCopy}>{heading}</div>
          </header>
        )}
        <div className={styles.content}>{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
