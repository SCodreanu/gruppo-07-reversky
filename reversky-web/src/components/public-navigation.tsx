"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/lore", label: "The world" },
  { href: "/rules", label: "How to play" },
  { href: "/faq", label: "FAQ" },
] as const;

export function PublicNavigation({ className }: { className: string }) {
  const pathname = usePathname();

  return (
    <nav className={className} aria-label="Explore Reversky">
      {links.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
