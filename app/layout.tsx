import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Claimly — Evidence-backed purchase claims",
  description: "Compare what a product listing promised with what actually arrived.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
