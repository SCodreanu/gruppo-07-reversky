import Link from "next/link";
import { PublicHeader } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <div className={styles.page}>
      <PublicHeader active="none" pageLabel="Page not found" />
      <main className={styles.main}>
        <p className="eyebrow">Error 404</p>
        <h1 className="display-type">Page not found</h1>
        <div className={styles.artwork} aria-hidden="true" />
        <p>This address doesn’t match a page in the Reversky portal.</p>
        <Link className="button" href="/">Return to Reversky <span aria-hidden="true">→</span></Link>
      </main>
      <SiteFooter />
    </div>
  );
}
