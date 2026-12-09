"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { flushSync } from "react-dom";
import type { GoogleSignInResult } from "@/lib/api/firebase-google";
import { AuthConsents, inputError, validateAuthInputs } from "./auth-fields";
import { AuthSpinner } from "./auth-spinner";
import styles from "./auth-form.module.css";
import { GoogleButton, GoogleRegistration } from "./google-sign-in";

export type AuthMode = "login" | "register" | "forgot" | "reset";

type FieldViolation = { field: string; message: string };
type ApiError = { code?: string; message?: string; errors?: FieldViolation[] };
type AuthFormProps = { mode: AuthMode; token?: string; nextUrl?: string; registered?: boolean };

const copy = {
  login: {
    eyebrow: "Welcome back",
    title: "Sign in",
    description: "Use the email address linked to your account.",
    button: "Sign in",
  },
  register: {
    eyebrow: "Your first step",
    title: "Create an account",
    description: "Choose your player name and sign up with your email.",
    button: "Create my account",
  },
  forgot: {
    eyebrow: "Get back in",
    title: "Forgot password",
    description: "We’ll email you a link to set a new one.",
    button: "Send reset link",
  },
  reset: {
    eyebrow: "Secure your account",
    title: "New password",
    description: "Choose a password you haven’t used before.",
    button: "Update password",
  },
} satisfies Record<AuthMode, { eyebrow: string; title: string; description: string; button: string }>;

function PasswordRequirements({ password }: { password: string }) {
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

function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {visible ? (
        <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.6 5.3A10.5 10.5 0 0 1 12 5c5.4 0 9 7 9 7a17 17 0 0 1-2.7 3.4M6.3 6.3A18 18 0 0 0 3 12s3.6 7 9 7a9.5 9.5 0 0 0 5.1-1.9" />
      ) : (
        <>
          <path d="M3 12s3.6-7 9-7 9 7 9 7-3.6 7-9 7-9-7-9-7Z" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      )}
    </svg>
  );
}

function localizeError(error: ApiError, mode: AuthMode): string {
  switch (error.code) {
    case "AUTH_INVALID_CREDENTIALS":
      return "That email and password don’t match. Please try again.";
    case "AUTH_ACCOUNT_DISABLED":
      return "This account is temporarily disabled.";
    case "AUTH_USERNAME_TAKEN":
      return "That username is already taken.";
    case "AUTH_EMAIL_TAKEN":
      return "An account with this email already exists.";
    case "AUTH_RESET_TOKEN_INVALID":
      return "This link is invalid or has expired. Request a new one.";
    case "VALIDATION_FAILED":
      return "Check the highlighted fields and try again.";
    case "API_UNAVAILABLE":
      return "The service is unavailable. Please try again shortly.";
    default:
      return mode === "login" ? "Sign in failed. Please try again." : "We couldn’t complete your request. Please try again.";
  }
}

function fieldErrors(error: ApiError): Record<string, string> {
  return (error.errors ?? []).reduce<Record<string, string>>((result, item) => {
    if (item.field && item.message) {
      const field = item.field === "newPassword" ? "password" : item.field;
      result[field] = item.message;
    }
    return result;
  }, {});
}

function updatePasswordConfirmation(form: HTMLFormElement) {
  const password = form.elements.namedItem("password");
  const confirmation = form.elements.namedItem("confirmPassword");
  if (!(password instanceof HTMLInputElement) || !(confirmation instanceof HTMLInputElement)) return;

  confirmation.setCustomValidity(
    confirmation.value && confirmation.value !== password.value ? "Passwords do not match." : "",
  );
  return confirmation;
}

export function AuthForm({ mode, token = "", nextUrl = "/home", registered = false }: AuthFormProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState("");
  const [formError, setFormError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState("");
  const [google, setGoogle] = useState<GoogleSignInResult | null>(null);
  const withGoogle = mode === "login" || mode === "register";
  const safeNext = nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : "/home";
  const details = google
    ? { ...copy.register, eyebrow: "One last step", title: "Choose your name", description: "This is the name other players will see." }
    : copy[mode];
  const showPasswordRequirements = mode === "register" || mode === "reset";
  const errors = { ...serverErrors, ...clientErrors };

  function updateFieldError(event: FormEvent<HTMLFormElement>) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;

    const confirmation = mode === "reset" ? updatePasswordConfirmation(event.currentTarget) : undefined;
    if (!clientErrors[input.name] && !(confirmation && clientErrors.confirmPassword)) return;

    setClientErrors((current) => {
      const updated = { ...current };
      if (current[input.name]) updated[input.name] = inputError(input);
      if (confirmation && current.confirmPassword) updated.confirmPassword = inputError(confirmation);
      return updated;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setFormError("");
    setErrorCode("");
    setServerErrors({});

    if (mode === "reset") updatePasswordConfirmation(form);
    const { firstInvalid, errors: validationErrors } = validateAuthInputs(form);
    if (firstInvalid) {
      flushSync(() => setClientErrors(validationErrors));
      firstInvalid.focus();
      return;
    }
    setClientErrors({});

    setPending(true);
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    let endpoint = "/api/auth/login";
    let payload: Record<string, unknown> = { email, password: data.get("password") };

    if (mode === "register") {
      endpoint = "/api/auth/register";
      payload = {
        username: String(data.get("username") ?? "").trim(),
        email,
        password: data.get("password"),
        acceptPrivacy: data.get("acceptPrivacy") === "on",
        acceptTerms: data.get("acceptTerms") === "on",
      };
    } else if (mode === "forgot") {
      endpoint = "/api/auth/forgot-password";
      payload = { email };
    } else if (mode === "reset") {
      endpoint = "/api/auth/reset-password";
      payload = { token, newPassword: data.get("password") };
    }

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const error = (await response.json().catch(() => ({}))) as ApiError;
        setErrorCode(error.code ?? "");
        setServerErrors(fieldErrors(error));
        setFormError(localizeError(error, mode));
        return;
      }

      if (mode === "login") {
        router.replace(safeNext);
        return;
      }

      if (mode === "register") {
        const result = (await response.json().catch(() => ({}))) as { sessionStarted?: boolean };
        router.replace(result.sessionStarted ? "/home?welcome=1" : "/login?registered=1");
        return;
      }

      if (mode === "forgot") {
        setSuccess("If an account exists for this address, you’ll receive an email with instructions.");
        return;
      }

      setSuccess("Password updated. You can now sign in with your new password.");
    } catch {
      setErrorCode("API_UNAVAILABLE");
      setFormError("Connection unavailable. Check your network and try again.");
    } finally {
      setPending(false);
    }
  }

  const invalid = (field: string) => Boolean(errors[field]);
  const resetLinkInvalid = mode === "reset" && (!token || errorCode === "AUTH_RESET_TOKEN_INVALID");
  const passwordDescription = [
    showPasswordRequirements && "password-help",
    invalid("password") && "password-error",
  ].filter(Boolean).join(" ") || undefined;

  return (
    <div className={styles.formPanel}>
      <p className="eyebrow">{details.eyebrow}</p>
      <h1 className={`display-type ${styles.title}`}>{details.title}</h1>
      <p className={styles.description}>{details.description}</p>
      {mode === "login" && registered && !google && (
        <p className={`notice ${styles.registeredNotice}`} role="status">
          Account created. Sign in to continue.
        </p>
      )}

      {google ? (
        <GoogleRegistration google={google} onCancel={() => setGoogle(null)} />
      ) : success ? (
        <div className={styles.successBlock}>
          <p className="notice" role="status">{success}</p>
          <Link className="button" href="/login">Go to sign in</Link>
          {mode === "forgot" && <span className={styles.helper}>Didn’t receive an email? Check your spam folder too.</span>}
        </div>
      ) : resetLinkInvalid ? (
        <div className={styles.successBlock}>
          <p className="notice notice--error" role="alert">{formError || "The password reset link is missing or invalid."}</p>
          <Link className="button" href="/forgot-password">Request a new link</Link>
        </div>
      ) : (
        <form className={styles.form} onSubmit={submit} onChange={updateFieldError} noValidate aria-busy={pending}>
          {formError && <p className="notice notice--error" role="alert">{formError}</p>}

          {mode === "register" && (
            <div className="form-field">
              <label htmlFor="username">Username</label>
              <input
                className="text-input"
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                minLength={3}
                maxLength={30}
                pattern="[A-Za-z0-9_]{3,30}"
                placeholder="e.g. inverse_rain"
                required
                aria-invalid={invalid("username")}
                aria-describedby={invalid("username") ? "username-error" : undefined}
              />
              {invalid("username") && <span id="username-error" className="input-error">{errors.username}</span>}
            </div>
          )}

          {(mode === "login" || mode === "register" || mode === "forgot") && (
            <div className="form-field">
              <label htmlFor="email">Email</label>
              <input
                className="text-input"
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={255}
                placeholder="name@example.com"
                required
                aria-invalid={invalid("email")}
                aria-describedby={invalid("email") ? "email-error" : undefined}
              />
              {invalid("email") && <span id="email-error" className="input-error">{errors.email}</span>}
            </div>
          )}

          {(mode === "login" || mode === "register" || mode === "reset") && (
            <div className="form-field">
              <label htmlFor="password">{mode === "reset" ? "New password" : "Password"}</label>
              <div className={styles.passwordField}>
                <input
                  className="text-input"
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  minLength={mode === "login" ? undefined : 8}
                  maxLength={72}
                  pattern={mode === "login" ? undefined : "(?=.*[A-Za-z])(?=.*[0-9]).{8,72}"}
                  required
                  onChange={showPasswordRequirements ? (event) => setPasswordDraft(event.currentTarget.value) : undefined}
                  aria-invalid={invalid("password")}
                  aria-describedby={passwordDescription}
                />
                <button
                  className={styles.passwordToggle}
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>
              {showPasswordRequirements && <PasswordRequirements password={passwordDraft} />}
              {invalid("password") && <span id="password-error" className="input-error">{errors.password}</span>}
              {mode === "login" && (
                <div className={styles.forgotLink}><Link className="text-link" href="/forgot-password">Forgot password?</Link></div>
              )}
            </div>
          )}

          {mode === "reset" && (
            <div className="form-field">
              <label htmlFor="confirmPassword">Confirm password</label>
              <div className={styles.passwordField}>
                <input
                  className="text-input"
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  aria-invalid={invalid("confirmPassword")}
                  aria-describedby={invalid("confirmPassword") ? "confirm-password-error" : undefined}
                />
                <button
                  className={styles.passwordToggle}
                  type="button"
                  onClick={() => setShowConfirmPassword((value) => !value)}
                  aria-label={showConfirmPassword ? "Hide password confirmation" : "Show password confirmation"}
                  aria-pressed={showConfirmPassword}
                >
                  <EyeIcon visible={showConfirmPassword} />
                </button>
              </div>
              {invalid("confirmPassword") && <span id="confirm-password-error" className="input-error">{errors.confirmPassword}</span>}
            </div>
          )}

          {mode === "register" && <AuthConsents errors={errors} />}

          <button className={`button ${styles.submit} ${styles.editorialSubmit}`} type="submit" disabled={pending}>
            {pending ? "Please wait…" : details.button}
            {pending ? <AuthSpinner /> : <span className={styles.submitArrow} aria-hidden="true">→</span>}
          </button>
        </form>
      )}

      {withGoogle && !google && !success && <GoogleButton nextUrl={safeNext} onNeedsRegistration={setGoogle} />}

      {!google && <div className={styles.bottomLink}>
        {mode === "login" ? (
          <span>Don’t have an account? <Link className="text-link" href="/register">Create an account</Link></span>
        ) : mode === "register" ? (
          <span>Already have an account? <Link className="text-link" href="/login">Sign in</Link></span>
        ) : mode === "forgot" ? (
          <Link className="text-link" href="/login">Back to sign in</Link>
        ) : (
          <span>Remember your password? <Link className="text-link" href="/login">Sign in</Link></span>
        )}
      </div>}
    </div>
  );
}
