type PortalLocation = {
  label: string;
  section?: string;
  desktop?: boolean;
};

const locations: Record<string, PortalLocation> = {
  home: { label: "Home" },
  catalog: { label: "Catalog" },
  collection: { label: "Collection" },
  battles: { label: "Play" },
  decks: { label: "Decks" },
  shop: { label: "Shop" },
  inventory: { label: "Inventory" },
  friends: { label: "Friends", desktop: true },
  account: { label: "Manage account", desktop: true },
  missions: { label: "Missions", desktop: true },
  trades: { label: "Trades", desktop: true },
  notifications: { label: "Notifications", desktop: true },
  guide: { label: "Portal guide", desktop: true },
};

export function currentLink(pathname: string, href: string) {
  if (pathname === href) return "page";
  if (href !== "/" && pathname.startsWith(href + "/")) return "location";
}

export function portalLocation(pathname: string): PortalLocation | undefined {
  const [, section, detail] = pathname.split("/");
  if (detail) {
    switch (section) {
      case "decks":
        return { section: "Decks", label: detail === "new" ? "New deck" : "Edit deck", desktop: true };
      case "battles":
        return { section: "Play", label: detail === "history" ? "Match history" : "Match result", desktop: true };
      case "trades":
        return { section: "Trades", label: "Trade details", desktop: true };
      case "admin":
        return { section: "Admin", label: detail === "packs" ? "Packs" : "Card catalog", desktop: true };
    }
  }
  return locations[section];
}
