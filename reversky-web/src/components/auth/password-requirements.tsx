import styles from "./auth-form.module.css";

export function PasswordRequirements({ password }: { password: string }) {
  const requirements = [
    { label: "8–72 characters", met: password.length >= 8 && password.length <= 72 },
    { label: "At least 1 letter", met: /[A-Za-z]/.test(password) },
    { label: "At least 1 number", met: /[0-9]/.test(password) },
  ];
  const remaining = requirements.filter(({ met }) => !met).map(({ label }) => label);

  return (
    <div className={styles.requirements}>
      <ul id="password-help" className={styles.requirementList}>
        {requirements.map(({ label, met }) => (
          <li key={label} data-met={met}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
              <circle cx="8" cy="8" r="6.5" />
              {met && <path d="m5 8 2 2 4-4" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />}
            </svg>
            {label}
          </li>
        ))}
      </ul>
      <span className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {remaining.length ? `Password requirements remaining: ${remaining.join(", ")}.` : "All password requirements met."}
      </span>
    </div>
  );
}
