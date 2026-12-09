import type { Metadata } from "next";
import type { ReactNode } from "react";
import { privateRobots, publicOrigin } from "@/lib/public-seo";
import "./globals.css";

const origin = publicOrigin();

export const metadata: Metadata = {
  metadataBase: origin ? new URL(origin) : undefined,
  robots: privateRobots,
  title: {
    default: "Reversky | The veil is lifting",
    template: "%s | Reversky",
  },
  description:
    "Enter the world of Reversky: collect cards, build your deck, and face what waits beyond the veil.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
