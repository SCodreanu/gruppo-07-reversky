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
