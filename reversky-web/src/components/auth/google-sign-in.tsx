"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { flushSync } from "react-dom";
import {
  GoogleSignInCancelledError,
  GoogleSignInPopupBlockedError,
  loadGoogleSignInConfig,
  signInWithGoogle,
  type GoogleSignInResult,
} from "@/lib/api/firebase-google";
import { AuthConsents, inputError, validateAuthInputs } from "./auth-fields";
import { AuthSpinner } from "./auth-spinner";
import styles from "./auth-form.module.css";

type FieldViolation = { field: string; message: string };
type ApiError = { code?: string; message?: string; errors?: FieldViolation[] };

/** Messages for the Google error codes of reversky-api (docs/autenticazione, "Accesso con Google"). */
export function googleErrorMessage(code: string | undefined): string {
  switch (code) {
    case "POPUP_BLOCKED":
      return "Your browser blocked the Google window. Allow pop-ups for this site and try again.";
    case "AUTH_GOOGLE_TOKEN_INVALID":
      return "Your Google sign-in has expired or couldn’t be verified. Please continue with Google again.";
    case "AUTH_GOOGLE_EMAIL_TAKEN":
      return "An account with this Google email already exists. Sign in with your password, then link Google from your account page.";
    case "AUTH_GOOGLE_ACCOUNT_TAKEN":
      return "This Google account is already linked to another Reversky account.";
    case "USER_GOOGLE_ALREADY_LINKED":
      return "Your account is already linked to a Google account.";
    case "AUTH_ACCOUNT_DISABLED":
      return "This account is temporarily disabled.";
    case "AUTH_USERNAME_TAKEN":
      return "That username is already taken.";
    case "VALIDATION_FAILED":
      return "Check the highlighted fields and try again.";
    case "API_UNAVAILABLE":
      return "The service is unavailable. Please try again shortly.";
    default:
      return "Google sign-in failed. Please try again.";
  }
}

/** Error code for a failure of the Google popup itself, before Reversky is called. */
export function googleFailureCode(cause: unknown): string | undefined {
  return cause instanceof GoogleSignInPopupBlockedError ? "POPUP_BLOCKED" : undefined;
}

async function postJson(url: string, payload: unknown): Promise<{ ok: true } | { ok: false; error: ApiError }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.ok) return { ok: true };
    return { ok: false, error: (await response.json().catch(() => ({}))) as ApiError };
  } catch {
    return { ok: false, error: { code: "API_UNAVAILABLE" } };
  }
}

export function useGoogleSignInAvailable(): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void loadGoogleSignInConfig().then((configured) => {
      if (active) setAvailable(configured);
    });
    return () => { active = false; };
  }, []);

  return available;
}

/**
 * "Continue with Google" on the sign-in and registration pages. A known Google account goes straight in;
 * an unknown one hands its token to {@link GoogleRegistration} so the person can choose a username.
 */
export function GoogleButton({
  nextUrl,
  onNeedsRegistration,
}: {
  nextUrl: string;
  onNeedsRegistration: (google: GoogleSignInResult) => void;
}) {
  const router = useRouter();
  const available = useGoogleSignInAvailable();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  if (!available) return null;

  async function continueWithGoogle() {
    setPending(true);
    setError("");
    try {
      const google = await signInWithGoogle();
      const result = await postJson("/api/auth/google", { idToken: google.idToken });
      if (result.ok) {
        router.replace(nextUrl);
        return;
      }
      if (result.error.code === "AUTH_GOOGLE_ACCOUNT_NOT_FOUND") {
        onNeedsRegistration(google);
        return;
      }
      setError(googleErrorMessage(result.error.code));
    } catch (cause) {
      if (!(cause instanceof GoogleSignInCancelledError)) setError(googleErrorMessage(googleFailureCode(cause)));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.googleBlock}>
      <span className={styles.divider}>or</span>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button
        className={`button button--quiet ${styles.googleButton}`}
        type="button"
        disabled={pending}
        onClick={() => void continueWithGoogle()}
      >
        <GoogleMark />
        {pending ? "Waiting for Google…" : "Continue with Google"}
      </button>
    </div>
  );
}

/**
 * Last step of a Google registration: the Google account has no Reversky account yet, so the person
 * chooses a username and accepts privacy and terms. The ID token stays in memory for this step only.
 */
export function GoogleRegistration({
  google,
  onCancel,
}: {
  google: GoogleSignInResult;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [expired, setExpired] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const form = event.currentTarget;
    const { firstInvalid, errors: validationErrors } = validateAuthInputs(form);
    if (firstInvalid) {
      flushSync(() => setErrors(validationErrors));
      firstInvalid.focus();
      return;
    }

    setPending(true);
    setErrors({});

    const data = new FormData(form);
    const result = await postJson("/api/auth/google/register", {
      idToken: google.idToken,
      username: String(data.get("username") ?? "").trim(),
      acceptPrivacy: data.get("acceptPrivacy") === "on",
      acceptTerms: data.get("acceptTerms") === "on",
    });
    setPending(false);

    if (result.ok) {
      router.replace("/home?welcome=1");
      return;
    }
    setExpired(result.error.code === "AUTH_GOOGLE_TOKEN_INVALID");
    setErrors(Object.fromEntries((result.error.errors ?? []).map((item) => [item.field, item.message])));
    setFormError(googleErrorMessage(result.error.code));
  }

  const invalid = (field: string) => Boolean(errors[field]);

  return (
    <form className={styles.form} onSubmit={submit} noValidate aria-busy={pending} onChange={(event) => {
      const input = event.target;
      if (input instanceof HTMLInputElement && errors[input.name]) {
        setErrors((current) => ({ ...current, [input.name]: inputError(input) }));
      }
    }}>
      {google.email && (
        <p className={`notice ${styles.registeredNotice}`} role="status">
          Signing up with Google as <strong>{google.email}</strong>.
        </p>
      )}
      {formError && <p className="notice notice--error" role="alert">{formError}</p>}

      {!expired && (
        <>
          <div className="form-field">
            <label htmlFor="google-username">Username</label>
            <input
              className="text-input"
              id="google-username"
              name="username"
              type="text"
              autoComplete="username"
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9_]{3,30}"
              placeholder="e.g. inverse_rain"
              required
              autoFocus
              aria-invalid={invalid("username")}
              aria-describedby={invalid("username") ? "google-username-error" : undefined}
            />
            {invalid("username") && <span id="google-username-error" className="input-error">{errors.username}</span>}
          </div>

          <AuthConsents errors={errors} />

          <button className={`button ${styles.submit} ${styles.editorialSubmit}`} type="submit" disabled={pending}>
            {pending ? "Please wait…" : "Create my account"}
            {pending ? <AuthSpinner /> : <span className={styles.submitArrow} aria-hidden="true">→</span>}
          </button>
        </>
      )}

      <button className={`text-link ${styles.googleCancel}`} type="button" onClick={onCancel}>
        {expired ? "Back to sign in options" : "Use a different method"}
      </button>
    </form>
  );
}

export function GoogleMark() {
  return (
    <svg className={styles.googleMark} viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}
