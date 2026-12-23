import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { PortalIcon } from "./portal-icon";
import styles from "./public-hero.module.css";

export function PublicHero({
  titleId,
  firstSectionId,
  children,
  side,
}: {
  titleId: string;
  firstSectionId: string;
  children: ReactNode;
  side?: ReactNode;
}) {
  return (
    <section className={styles.hero} aria-labelledby={titleId} data-has-side={side ? true : undefined}>
      <Image className={styles.banner} src="/images/reverse-rain-banner.png" alt="" fill sizes="100vw" preload />
      <div className={styles.inner}>
        <div className={styles.copy}>{children}</div>
        {side}
      </div>
      {/* Keep the hash entry in the App Router history so Back restores the page. */}
      <Link className={styles.scroll} href={`#${firstSectionId}`} aria-label="Skip to the first section">
        <PortalIcon name="arrowDown" />
      </Link>
    </section>
  );
}
