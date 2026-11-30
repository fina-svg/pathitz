import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PATHITZ — Cable routing & containment sizing",
  description:
    "Professional cable routing and containment sizing for electrical design offices. Calculate, compare, visualise and document.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
