"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthSpinner } from "./auth-spinner";
import formStyles from "./auth-form.module.css";
import styles from "./verification-card.module.css";

type State = "ready" | "pending" | "verified" | "invalid" | "unavailable";

export function VerificationCard({ token }: { token: string }) {
  const [state, setState] = useState<State>(token ? "ready" : "invalid");

  async function verify() {
    if (!token) return;
    setState("pending");
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (response.ok) setState("verified");
      else {
        const problem = (await response.json().catch(() => ({}))) as { code?: string };
        setState(response.status >= 500 || problem.code === "API_UNAVAILABLE" ? "unavailable" : "invalid");
      }
    } catch {
      setState("unavailable");
    }
  }

  const pending = state === "pending";
  const unavailable = state === "unavailable";

  return (
    <>
      <p className="eyebrow">Account activation</p>
      <h1 className={`display-type ${formStyles.title}`}>Verify your email</h1>
      <p className={formStyles.description}>Confirm your email address to complete your first sign-in.</p>
      <div className={styles.card} aria-busy={pending}>
        {state === "verified" ? (
          <>
            <p className="notice" role="status">Email verified. Your account is ready.</p>
            <Link className="button" href="/home">Go to home</Link>
          </>
        ) : state === "invalid" ? (
          <>
            <p className="notice notice--error" role="alert">This link is invalid or has expired. Sign in to request a new one.</p>
            <Link className="button" href="/login">Go to sign in</Link>
          </>
        ) : (
          <>
            {unavailable && <p className="notice notice--error" role="alert">The service is unavailable. Please try again shortly.</p>}
            <button className="button" type="button" onClick={verify} disabled={pending}>
              {pending ? "Verifying…" : unavailable ? "Try again" : "Confirm email"}
              {pending && <AuthSpinner />}
            </button>
            {unavailable && <Link className={`text-link ${styles.secondary}`} href="/login">Go to sign in</Link>}
          </>
        )}
      </div>
    </>
  );
}
