import type { Metadata } from "next";

export const publicPages = ["/", "/rules", "/lore", "/faq", "/about", "/glossary", "/privacy", "/terms"] as const;

export function publicOrigin(): string | undefined {
  const configured = process.env.REVERSKY_PUBLIC_ORIGIN?.trim();
  if (!configured) return;

  const url = new URL(configured);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("REVERSKY_PUBLIC_ORIGIN must be an HTTP(S) origin with no path, query, credentials, or fragment.");
  }
  return url.origin;
}

export type PublicPage = (typeof publicPages)[number];

export const nonIndexableSections = [
  "account", "admin", "api", "battles", "catalog", "collection", "decks",
  "forgot-password", "friends", "guide", "home", "inventory", "login",
  "notifications", "register", "reset-password", "shop", "trades", "verify-email",
];

export const privateRobots = { index: false, follow: false };
export const organizationName = "Downfall Digital Game Studio";
export const siteName = "Reversky";

export function publicPageUrl(path: PublicPage, origin: string) {
  return path === "/" ? origin : new URL(path, origin).href;
}

export function publicMetadata(path: PublicPage, title: string, description: string): Metadata {
  const origin = publicOrigin();
  const url = origin ? publicPageUrl(path, origin) : undefined;
  const socialTitle = path === "/" ? title : `${title} | ${siteName}`;
  const image = url ? {
    url: new URL("/images/reversky-social.jpg", url),
    width: 1200,
    height: 630,
    alt: "The Reverse Rain rising over a dark street in Reversky",
  } : undefined;

  return {
    title: { absolute: socialTitle },
    description,
    robots: url ? { index: true, follow: true } : privateRobots,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: "website", siteName, title: socialTitle, description, url,
      images: image ? [image] : undefined,
    },
    twitter: {
      card: "summary_large_image", title: socialTitle, description,
      images: image ? [image] : undefined,
    },
  };
}
