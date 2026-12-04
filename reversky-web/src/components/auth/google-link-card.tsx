"use client";

import { useState } from "react";
import { usePortalProfile } from "@/components/home/portal-page-frame";
import styles from "@/components/home/account-settings.module.css";
import type { UserProfile } from "@/lib/api/contracts";
import { GoogleSignInCancelledError, signInWithGoogle } from "@/lib/api/firebase-google";
import { GoogleMark, googleErrorMessage, googleFailureCode, useGoogleSignInAvailable } from "./google-sign-in";

/**
 * Links a Google account to the signed-in Reversky account (POST /users/me/google), so the person
 * can also sign in with Google. Hidden when the build has no Firebase configuration.
 */
export function GoogleLinkCard() {
  const { updateUser } = usePortalProfile();
  const available = useGoogleSignInAvailable();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [linked, setLinked] = useState(false);

  if (!available) return null;

  async function link() {
    setPending(true);
    setError("");
    try {
      const { idToken } = await signInWithGoogle();
      const response = await fetch("/api/auth/google/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const body = (await response.json().catch(() => ({}))) as { user?: UserProfile; code?: string };
      if (response.ok && body.user) {
        updateUser(body.user);
        setLinked(true);
      } else if (body.code === "USER_GOOGLE_ALREADY_LINKED") {
        setLinked(true);
      } else {
        setError(googleErrorMessage(body.code));
      }
    } catch (cause) {
      if (!(cause instanceof GoogleSignInCancelledError)) setError(googleErrorMessage(googleFailureCode(cause)));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.securityCard} aria-labelledby="google-title">
      <div>
        <p className="eyebrow">Sign-in methods</p>
        <h2 id="google-title" className="display-type">Google account</h2>
        {linked ? (
          <p role="status">Google is linked. You can now sign in with Google as well as your password.</p>
        ) : (
          <p>Link your Google account to sign in with one click. Your password keeps working.</p>
        )}
        {error && <p className="notice notice--error" role="alert">{error}</p>}
      </div>
      {!linked && (
        <button className="button button--quiet" type="button" disabled={pending} onClick={() => void link()}>
          <GoogleMark />
          {pending ? "Waiting for Google…" : "Link Google"}
        </button>
      )}
    </section>
  );
}
