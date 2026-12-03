"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DashboardHeader } from "@/components/home/dashboard-header";
import { Brand } from "@/components/brand-mark";
import { authNavigation } from "@/components/auth/auth-navigation";
import type { UserProfile } from "@/lib/api/contracts";
import { getOrCreateProfileAvatar } from "@/lib/profile-avatar";

export { Brand } from "@/components/brand-mark";

export function PublicHeader({ active = "login", variant }: { active?: "login" | "register" | "none"; variant?: "auth" }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatarIndex, setAvatarIndex] = useState(0);
  const [sessionState, setSessionState] = useState<"checking" | "guest" | "signed-in">("checking");
  const [logoutPending, setLogoutPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadSession() {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        const result = (await response.json().catch(() => ({}))) as { user?: UserProfile };
        if (cancelled) return;
        if (response.ok && result.user) {
          setAvatarIndex(getOrCreateProfileAvatar(result.user.id));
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
        <nav className="auth-header__primary" aria-label="Primary">
          {authNavigation.map(({ href, label }) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}
        </nav>
        <nav className="auth-header__nav" aria-label="Account">
          <Link href="/login" aria-current={active === "login" ? "page" : undefined}>Sign in</Link>
          <Link href="/register" aria-current={active === "register" ? "page" : undefined}>Create account</Link>
        </nav>
      </header>
    );
  }

  if (sessionState === "checking") {
    return (
      <header className="public-header">
        <Brand />
        <span className="public-header__session-loading" role="status" aria-label="Checking account" />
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
      />
    );
  }

  return (
    <header className="public-header">
      <Brand />
      <nav className="public-header__links" aria-label="Explore Reversky">
        <Link href="/lore">The world</Link>
        <Link href="/rules">How to play</Link>
        <Link href="/faq">FAQ</Link>
      </nav>
      <nav className="public-header__nav" aria-label="Account">
        <Link className={active === "login" ? "public-header__current" : ""} aria-current={active === "login" ? "page" : undefined} href="/login">
          Sign in
        </Link>
        <Link className="button public-header__cta" aria-current={active === "register" ? "page" : undefined} href="/register">
          Create account
        </Link>
      </nav>
    </header>
  );
}
