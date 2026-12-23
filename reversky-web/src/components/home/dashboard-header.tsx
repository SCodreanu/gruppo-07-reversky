"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Brand } from "@/components/brand-mark";
import { PortalIcon } from "@/components/portal-icon";
import { PublicNavigation } from "@/components/public-navigation";
import { CreditMark } from "@/components/credit-mark";
import { useStickyHeader } from "@/components/use-sticky-header";
import { gameFetch } from "@/lib/api/browser";
import type { Inventory, UserProfile } from "@/lib/api/contracts";
import { ProfileAvatar } from "./profile-avatar";
import { NotificationLink } from "../notifications/notification-link";
import { currentLink, portalLocation } from "./portal-location";
import styles from "./dashboard-header.module.css";

const navStart = [
  { href: "/home", label: "Home" },
  { href: "/catalog", label: "Catalog" },
  { href: "/collection", label: "Collection" },
] as const;
const navEnd = [
  { href: "/decks", label: "Decks" },
  { href: "/shop", label: "Shop" },
  { href: "/inventory", label: "Inventory" },
] as const;

export function DashboardHeader({
  user,
  avatarIndex,
  logoutPending,
  onLogout,
  variant = "dashboard",
  contentRef,
  pageLabel,
}: {
  user: UserProfile;
  avatarIndex: number;
  logoutPending: boolean;
  onLogout: () => void;
  variant?: "dashboard" | "public" | "auth";
  contentRef?: RefObject<HTMLElement | null>;
  pageLabel?: string;
}) {
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [scrolledPath, setScrolledPath] = useState<string | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [creditsLoading, setCreditsLoading] = useState(true);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const playRef = useRef<HTMLDetailsElement>(null);
  const publicVariant = variant !== "dashboard";
  const auth = variant === "auth";
  const headerRef = useStickyHeader(!auth);
  const menuId = useId();
  const menuOpen = menuPath === pathname;
  const location = publicVariant ? undefined : portalLocation(pathname);
  const showMobileLocation = Boolean(location && scrolledPath === pathname);
  const headerClass = auth ? `auth-header ${styles.authVariant}` : `sticky-header ${publicVariant ? "public-header" : styles.header}`;
  const actionsClass = auth ? "auth-header__actions" : publicVariant ? "public-header__actions" : "";

  useEffect(() => {
    const header = headerRef.current;
    const main = contentRef?.current;
    if (!header || !main) return;

    let headingObserver: IntersectionObserver | undefined;
    const pendingHeading = new MutationObserver(observeHeading);

    function observeHeading() {
      if (!header || !main) return;
      headingObserver?.disconnect();
      const heading = main.querySelector("h1");
      if (!heading) {
        // Some portal screens render their heading only after their data loads.
        pendingHeading.observe(main, { childList: true, subtree: true });
        return;
      }

      pendingHeading.disconnect();
      // Treat the heading as out of view once it passes behind the sticky bar.
      headingObserver = new IntersectionObserver(([entry]) => {
        setScrolledPath(entry.boundingClientRect.bottom <= header.offsetHeight ? pathname : null);
      }, { rootMargin: `-${header.offsetHeight}px 0px 0px` });
      headingObserver.observe(heading);
    }

    const sizeObserver = new ResizeObserver(observeHeading);
    sizeObserver.observe(header);
    observeHeading();
    return () => {
      sizeObserver.disconnect();
      headingObserver?.disconnect();
      pendingHeading.disconnect();
    };
  }, [contentRef, headerRef, pathname]);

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
        setMenuPath(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuPath(null);
        triggerRef.current?.focus({ preventScroll: true });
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
    <header className={headerClass} ref={headerRef} data-mobile-location={showMobileLocation || undefined}>
      {publicVariant ? <Brand wordmark current={pathname === "/"} /> : (
        <div className={styles.identity}>
          <Brand wordmark href="/home" current={pathname === "/home"} />
          {location && (
            <p className={styles.location} data-desktop={location.desktop || undefined}>
              {location.section && <><span>{location.section}</span><span className={styles.separator} aria-hidden="true">›</span></>}
              <strong>{location.label}</strong>
            </p>
          )}
        </div>
      )}
      {publicVariant ? (
        <PublicNavigation className={auth ? "auth-header__primary" : "public-header__links"} showLocation={!auth} pageLabel={pageLabel} />
      ) : (
        <nav className={styles.nav} aria-label="Home navigation">
          <div className={styles.navGroup}>
            {navStart.map(({ href, label }) => <Link key={href} href={href} aria-current={currentLink(pathname, href)}>{label}</Link>)}
          </div>
          <Link className={styles.play} href="/battles" aria-current={currentLink(pathname, "/battles")}>
            <span>Play</span>
          </Link>
          <div className={styles.navGroup}>
            {navEnd.map(({ href, label }) => <Link key={href} href={href} aria-current={currentLink(pathname, href)}>{label}</Link>)}
          </div>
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
            aria-controls={menuOpen ? menuId : undefined}
            onClick={() => setMenuPath(menuOpen ? null : pathname)}
          >
            <ProfileAvatar index={avatarIndex} className={styles.avatar} />
            <span className={styles.username}>{user.username}</span>
            <PortalIcon className={styles.chevron} name="chevron" />
          </button>
          {menuOpen && (
            <div className={styles.menu} id={menuId}>
              <div className={styles.menuIdentity}>
                <ProfileAvatar index={avatarIndex} className={styles.menuAvatar} />
                <span>
                  <strong>{user.username}</strong>
                  <small>{user.email}</small>
                </span>
              </div>
              <div className={styles.menuLinks}>
                <Link href="/missions" aria-current={currentLink(pathname, "/missions")} onClick={() => setMenuPath(null)}>
                  <PortalIcon name="missions" /> Missions
                </Link>
                <Link href="/trades" aria-current={currentLink(pathname, "/trades")} onClick={() => setMenuPath(null)}>
                  <PortalIcon name="trades" /> Trades
                </Link>
                <Link href="/inventory" aria-current={currentLink(pathname, "/inventory")} onClick={() => setMenuPath(null)}>
                  <PortalIcon name="pack" /> Sealed packs
                </Link>
                <Link href="/friends" aria-current={currentLink(pathname, "/friends")} onClick={() => setMenuPath(null)}>
                  <PortalIcon name="friends" /> Friends
                </Link>
                <Link href="/account" aria-current={currentLink(pathname, "/account")} onClick={() => setMenuPath(null)}>
                  <PortalIcon name="account" /> Manage account
                </Link>
                <Link href="/guide" aria-current={currentLink(pathname, "/guide")} onClick={() => setMenuPath(null)}>
                  <PortalIcon name="guide" /> Portal guide
                </Link>
                <Link href="/rules" aria-current={currentLink(pathname, "/rules")} onClick={() => setMenuPath(null)}>
                  <PortalIcon name="help" /> How to play
                </Link>
              </div>
              <button
                className={styles.signOut}
                type="button"
                onClick={() => {
                  setMenuPath(null);
                  onLogout();
                }}
                disabled={logoutPending}
              >
                <PortalIcon name="logout" />{logoutPending ? "Signing out…" : "Log out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
