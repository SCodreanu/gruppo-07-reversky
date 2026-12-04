"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand-mark";
import { PublicNavigation } from "@/components/public-navigation";
import { CreditMark } from "@/components/credit-mark";
import { gameFetch } from "@/lib/api/browser";
import type { Inventory, UserProfile } from "@/lib/api/contracts";
import { ProfileAvatar } from "./profile-avatar";
import { NotificationLink } from "../notifications/notification-link";
import styles from "./dashboard-header.module.css";

const mainLinks = [
  { href: "/home", label: "Home" },
  { href: "/catalog", label: "Catalog" },
  { href: "/collection", label: "Collection" },
  { href: "/decks", label: "Decks" },
  { href: "/battles", label: "Play" },
  { href: "/shop", label: "Shop" },
  { href: "/inventory", label: "Inventory" },
] as const;
export function DashboardHeader({
  user,
  avatarIndex,
  logoutPending,
  onLogout,
  variant = "dashboard",
}: {
  user: UserProfile;
  avatarIndex: number;
  logoutPending: boolean;
  onLogout: () => void;
  variant?: "dashboard" | "public" | "auth";
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);
  const [creditsLoading, setCreditsLoading] = useState(true);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const playRef = useRef<HTMLDetailsElement>(null);
  const publicVariant = variant !== "dashboard";
  const auth = variant === "auth";
  const headerClass = auth ? `auth-header ${styles.authVariant}` : publicVariant ? "public-header" : styles.header;
  const actionsClass = auth ? "auth-header__actions" : publicVariant ? "public-header__actions" : "";

  useEffect(() => {
    let active = true;
    function handleCreditUpdate(event: Event) {
      const updatedCredits = (event as CustomEvent<number>).detail;
      if (typeof updatedCredits === "number" && Number.isFinite(updatedCredits)) setCredits(updatedCredits);
    }
    window.addEventListener("reversky:credits-updated", handleCreditUpdate);
    async function loadCredits() {
      const result = await gameFetch<Inventory>("inventory");
      if (!active) return;
      setCredits(result.ok ? result.data.credits : null);
      setCreditsLoading(false);
    }
    void loadCredits();
    return () => {
      active = false;
      window.removeEventListener("reversky:credits-updated", handleCreditUpdate);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className={headerClass}>
      <Brand compact={!publicVariant} wordmark={auth} href={publicVariant ? "/" : "/home"} />
      {publicVariant ? (
        <PublicNavigation className={auth ? "auth-header__primary" : "public-header__links"} />
      ) : (
        <nav className={styles.nav} aria-label="Home navigation">
          {mainLinks.map(({ href, label }) => {
            const current = pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "location" : undefined;
            return <Link key={href} href={href} aria-current={current}>{label}</Link>;
          })}
        </nav>
      )}
      <div className={`${styles.account} ${actionsClass} ${publicVariant ? styles.publicAccount : ""}`}>
        {auth && (
          <details className={styles.playDisclosure} ref={playRef} onKeyDown={(event) => {
            if (event.key === "Escape" && playRef.current?.open) {
              playRef.current.open = false;
              playRef.current.querySelector("summary")?.focus();
            }
          }}>
            <summary className={`button ${styles.homeCta}`}>Play now <span aria-hidden="true">⌄</span></summary>
            <div className={styles.playLinks}>
              <Link href="/home">Game home</Link>
              <Link href="/battles">Arena</Link>
            </div>
          </details>
        )}
        {variant === "public" && (
          <Link className={`button ${styles.homeCta}`} href="/home">
            Game home <span aria-hidden="true">→</span>
          </Link>
        )}
        <div
          aria-label={credits === null ? "Credit balance unavailable" : `${new Intl.NumberFormat("en-US").format(credits)} credits`}
          className={styles.walletBalance}
          role="status"
          title="In-game credits"
        >
          <CreditMark className={styles.walletIcon} size={16} />
          <strong>{creditsLoading ? "···" : credits === null ? "—" : new Intl.NumberFormat("en-US").format(credits)}</strong>
        </div>
        {variant === "dashboard" && <NotificationLink />}
        <div className={styles.accountMenu} ref={menuRef}>
          <button
            ref={triggerRef}
            className={styles.trigger}
            type="button"
            aria-label={`Account menu for ${user.username}`}
            aria-expanded={menuOpen}
            aria-controls="account-actions"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <ProfileAvatar index={avatarIndex} className={styles.avatar} />
            <span className={styles.username}>{user.username}</span>
            <span className={styles.chevron} aria-hidden="true">{menuOpen ? "⌃" : "⌄"}</span>
          </button>
          {menuOpen && (
            <div className={styles.menu} id="account-actions">
              <div className={styles.menuIdentity}>
                <ProfileAvatar index={avatarIndex} className={styles.menuAvatar} />
                <span>
                  <strong>{user.username}</strong>
                  <small>{user.email}</small>
                </span>
              </div>
              <div className={styles.menuLinks}>
                <Link href="/trades" onClick={() => setMenuOpen(false)}>
                  <span aria-hidden="true">⇄</span> Trades
                </Link>
                <Link href="/inventory" onClick={() => setMenuOpen(false)}>
                  <span aria-hidden="true">◈</span> Sealed packs
                </Link>
                <Link href="/account" onClick={() => setMenuOpen(false)}>
                  <span aria-hidden="true">◉</span> Manage account
                </Link>
                <Link href="/guide" onClick={() => setMenuOpen(false)}>
                  <span aria-hidden="true">⌘</span> Portal guide
                </Link>
                <Link href="/rules" onClick={() => setMenuOpen(false)}>
                  <span aria-hidden="true">✦</span> How to play
                </Link>
              </div>
              <button
                className={styles.signOut}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                disabled={logoutPending}
              >
                <span aria-hidden="true">↗</span>{logoutPending ? "Signing out…" : "Log out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
