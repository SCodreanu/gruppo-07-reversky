"use client";

import styles from "./not-found.module.css";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <h1 className="display-type">Something went wrong</h1>
        <p>This page couldn’t be displayed.</p>
        <button className="button" type="button" onClick={reset}>Try again</button>
      </main>
    </div>
  );
}
