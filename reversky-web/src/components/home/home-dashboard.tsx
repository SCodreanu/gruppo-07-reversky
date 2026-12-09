"use client";

import { PortalLoading } from "@/components/portal-loading";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Brand } from "@/components/brand-mark";
import { DashboardHeader } from "@/components/home/dashboard-header";
import { HomeExplorer } from "@/components/home/home-explorer";
import { PortalMobileNav } from "@/components/home/portal-mobile-nav";
import type { UserProfile } from "@/lib/api/contracts";
import { fetchSession, type SessionLoad } from "@/lib/api/session-client";
import { SiteFooter } from "@/components/site-footer";
import { playerAvatar } from "@/lib/profile-avatar";
import styles from "./home-dashboard.module.css";

type ProblemResponse = { message?: string; code?: string };

export function HomeDashboard({ welcome = false }: { welcome?: boolean }) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatarIndex, setAvatarIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [resending, setResending] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState("");
  const [logoutPending, setLogoutPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const applySession = useCallback((result: SessionLoad) => {
    if (result.kind === "signed-out") {
      router.replace(`/login?next=${encodeURIComponent("/home")}`);
      return;
    }
    if (result.kind === "error") setLoadError(result.message);
    else {
      setAvatarIndex(playerAvatar(result.user.id));
      setUser(result.user);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    let active = true;
    void fetchSession().then((result) => {
      if (active) applySession(result);
    });
    return () => {
      active = false;
    };
  }, [attempt, applySession]);

  async function resendVerification() {
    setResending(true);
    setVerificationMessage("");
    try {
      const response = await fetch("/api/auth/resend-verification", { method: "POST" });
      if (response.ok) {
        setVerificationMessage("We’ve sent you a new verification link.");
      } else {
        if (response.status === 401 || response.status === 403) {
          router.replace(`/login?next=${encodeURIComponent("/home")}`);
          return;
        }
        const result = (await response.json().catch(() => ({}))) as ProblemResponse;
        setVerificationMessage(
          result.code === "AUTH_EMAIL_ALREADY_VERIFIED"
            ? "This email address is already verified."
            : "We couldn’t send the link. Please try again.",
        );
      }
    } catch {
      setVerificationMessage("Connection unavailable. Please try again shortly.");
    } finally {
      setResending(false);
    }
  }

  async function logout() {
    setLogoutPending(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Clear the local session even if the API is temporarily unreachable.
    } finally {
      router.replace("/login");
    }
  }

  if (loading) {
    return (
      <main><PortalLoading label="The veil is lifting…" fullscreen /></main>
    );
  }

  if (!user) {
    return (
      <main className={styles.loadError}>
        <Brand compact href="/home" />
        <h1 className="display-type">We can’t reach your space.</h1>
        <p>{loadError || "Please try again shortly."}</p>
        <button className="button" type="button" onClick={() => {
          setLoading(true);
          setLoadError("");
          setAttempt((value) => value + 1);
        }}>Try again</button>
      </main>
    );
  }

  return (
    <div className={styles.page}>
      <DashboardHeader
        user={user}
        avatarIndex={avatarIndex}
        logoutPending={logoutPending}
        onLogout={() => void logout()}
      />

      <main>
        {welcome && (
          <p className={styles.welcomeNotice} role="status">Welcome to Reversky, <strong>{user.username}</strong>. Your story starts now.</p>
        )}

        {!user.emailVerified && (
          <section className={styles.verifyBanner} aria-label="Email verification">
            <div className={styles.verifyIcon} aria-hidden="true">✉</div>
            <div className={styles.verifyCopy}>
              <strong>Confirm your email address</strong>
              <span>This helps keep your account secure.</span>
              {verificationMessage && <span className={styles.verifyMessage} role="status">{verificationMessage}</span>}
            </div>
            <button className="button button--quiet" type="button" onClick={resendVerification} disabled={resending}>
              {resending ? "Sending…" : "Send a new link"}
            </button>
          </section>
        )}

        <HomeExplorer />
      </main>

      <SiteFooter gameUsername={user.username} />
      <PortalMobileNav />
    </div>
  );
}
