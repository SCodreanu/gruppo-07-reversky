"use client";

import Link from "next/link";
import { PortalIcon, type PortalIconName } from "@/components/portal-icon";
import { usePathname } from "next/navigation";
import { currentLink } from "./portal-location";
import styles from "./portal-mobile-nav.module.css";

const tabs: { label: string; href: string; icon: PortalIconName }[] = [
  { label: "Home", href: "/home", icon: "home" },
  { label: "Cards", href: "/collection", icon: "cards" },
  { label: "Play", href: "/battles", icon: "play" },
  { label: "Decks", href: "/decks", icon: "decks" },
  { label: "Trades", href: "/trades", icon: "trades" },
  { label: "Shop", href: "/shop", icon: "shop" },
];

export function PortalMobileNav() {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label="Portal navigation" data-portal-mobile-nav>
      {tabs.map((tab) => (
        <Link
          aria-current={currentLink(pathname, tab.href)}
          className={tab.icon === "play" ? styles.play : undefined}
          href={tab.href}
          key={tab.href}
        >
          <PortalIcon name={tab.icon} />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
