"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/lore", label: "The world" },
  { href: "/rules", label: "How to play" },
  { href: "/faq", label: "FAQ" },
] as const;

const secondaryPages: Record<string, string> = {
  "/about": "About",
  "/glossary": "Glossary",
  "/privacy": "Privacy Policy",
  "/terms": "Terms of Service",
};

export function PublicNavigation({ className, showLocation = false, pageLabel }: { className: string; showLocation?: boolean; pageLabel?: string }) {
  const pathname = usePathname();
  const location = showLocation ? pageLabel ?? secondaryPages[pathname] : undefined;

  return (
    <nav className={className} aria-label="Explore Reversky">
      {showLocation && <Link className="public-header__home" href="/" aria-current={pathname === "/" ? "page" : undefined}>Home</Link>}
      {links.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
      ))}
      {location && <span className="public-header__location" aria-current="page">{location}</span>}
    </nav>
  );
}
