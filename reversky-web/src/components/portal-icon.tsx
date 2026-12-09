const shapes = {
  bell: "M18 8a6 6 0 0 0-12 0c0 5-1.5 6.5-2.5 8h17C19.5 14.5 18 13 18 8ZM10 20a2 2 0 0 0 4 0M12 2V1",
  chevron: "m6 9 6 6 6-6",
  arrowDown: "M12 4v15m-6-6 6 6 6-6",
  play: "M8 5.5v13L19 12 8 5.5Z",
  trades: "M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4",
  pack: "M4 8 12 4l8 4v9l-8 4-8-4V8Zm0 0 8 4 8-4m-8 4v9m-4-15 8 4",
  account: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0",
  guide: "M12 6C9 4.5 6 4.5 3 6v14c3-1.5 6-1.5 9 0 3-1.5 6-1.5 9 0V6c-3-1.5-6-1.5-9 0Zm0 0v14",
  friends: "M16 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM6 20v-1a6.5 6.5 0 0 1 13 0v1M6.5 6a3 3 0 0 0 0 5.5M4 20v-1a6 6 0 0 1 2-4.5",
  help: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.1 9a3 3 0 1 1 4.8 2.4c-1.1.7-1.9 1.1-1.9 2.6m0 3h.01",
  logout: "M10 4H5v16h5m5-12 4 4-4 4m4-4H9",
  home: "m3 10 9-7 9 7M5 9v11h14V9M10 20v-6h4v6",
  cards: "M7 6h12v15H7zM4 17V3h12",
  decks: "m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5m-18 4 9 5 9-5",
  shop: "M5 8h14l2 13H3L5 8Zm4 2V6a3 3 0 0 1 6 0v4",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  gridCompact: "M3 3h3v3H3zM10.5 3h3v3h-3zM18 3h3v3h-3zM3 10.5h3v3H3zM10.5 10.5h3v3h-3zM18 10.5h3v3h-3zM3 18h3v3H3zM10.5 18h3v3h-3zM18 18h3v3h-3z",
  add: "M12 5v14M5 12h14",
  remove: "M5 12h14",
  check: "m5 12 4 4L19 6",
  warning: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v6m0 4h.01",
  cross: "m6 6 12 12M18 6 6 18",
  pause: "M9 5v14m6-14v14",
  save: "M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-8h8v8",
  edit: "m4 16 11-11 4 4L8 20H4zM13 7l4 4",
  send: "m3 4 18 8-18 8 4-8-4-8Zm4 8h14",
  incoming: "M12 3v11m-4-4 4 4 4-4M3 14v6h18v-6",
  outgoing: "M12 15V4m-4 4 4-4 4 4M3 14v6h18v-6",
  missions: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-4 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm-4 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
};

export type PortalIconName = keyof typeof shapes;

export function PortalIcon({ name, className }: { name: PortalIconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" fill={name === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={shapes[name]} />
    </svg>
  );
}
