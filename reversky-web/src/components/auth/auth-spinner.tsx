import styles from "./auth-form.module.css";

export function AuthSpinner() {
  return (
    <svg className={styles.spinner} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="10" cy="10" r="7" opacity=".3" />
      <path d="M10 3a7 7 0 0 1 7 7" strokeLinecap="round" />
    </svg>
  );
}
