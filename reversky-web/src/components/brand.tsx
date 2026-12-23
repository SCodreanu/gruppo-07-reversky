"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DashboardHeader } from "@/components/home/dashboard-header";
import { Brand } from "@/components/brand-mark";
import { PublicNavigation } from "@/components/public-navigation";
import { useStickyHeader } from "@/components/use-sticky-header";
import type { UserProfile } from "@/lib/api/contracts";
import { playerAvatar } from "@/lib/profile-avatar";

export { Brand } from "@/components/brand-mark";

export function PublicHeader({ active = "login", variant, pageLabel }: { active?: "login" | "register" | "none"; variant?: "auth"; pageLabel?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatarIndex, setAvatarIndex] = useState(0);
  const [sessionState, setSessionState] = useState<"checking" | "guest" | "signed-in">("checking");
  const [logoutPending, setLogoutPending] = useState(false);
  const headerRef = useStickyHeader(variant !== "auth" && sessionState !== "signed-in");

  useEffect(() => {
    let cancelled = false;
    async function loadSession() {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        const result = (await response.json().catch(() => ({}))) as { user?: UserProfile };
        if (cancelled) return;
        if (response.ok && result.user) {
          setAvatarIndex(playerAvatar(result.user.id));
          setUser(result.user);
          setSessionState("signed-in");
        } else {
          setSessionState("guest");
        }
      } catch {
        if (!cancelled) setSessionState("guest");
      }
    }

    void loadSession();
    return () => { cancelled = true; };
  }, []);

  async function logout() {
    setLogoutPending(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // The local session is cleared by the BFF response whenever it is reachable.
    } finally {
      router.replace("/login");
    }
  }

  if (variant === "auth") {
    if (sessionState === "signed-in" && user) {
      return <DashboardHeader user={user} avatarIndex={avatarIndex} logoutPending={logoutPending} onLogout={() => void logout()} variant="auth" />;
    }

    return (
      <header className="auth-header">
        <Brand wordmark />
        <PublicNavigation className="auth-header__primary" />
        <nav className="auth-header__nav" aria-label="Account">
          <Link href="/login" aria-current={active === "login" ? "page" : undefined}>Sign in</Link>
          <Link href="/register" aria-current={active === "register" ? "page" : undefined}>Create account</Link>
        </nav>
      </header>
    );
  }

  if (sessionState === "signed-in" && user) {
    return (
      <DashboardHeader
        user={user}
        avatarIndex={avatarIndex}
        logoutPending={logoutPending}
        onLogout={() => void logout()}
        variant="public"
        pageLabel={pageLabel}
      />
    );
  }

  return (
    <header className="public-header sticky-header" ref={headerRef}>
      <Brand wordmark current={pathname === "/"} />
      <PublicNavigation className="public-header__links" showLocation pageLabel={pageLabel} />
      {sessionState === "checking" ? (
        <span className="public-header__session-loading" role="status" aria-label="Checking account" />
      ) : (
        <nav className="public-header__nav" aria-label="Account">
          <Link href="/login">
            Sign in
          </Link>
          <Link className="button public-header__cta" href="/register">
            Create account
          </Link>
        </nav>
      )}
    </header>
  );
}
