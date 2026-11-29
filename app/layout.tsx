import type { Metadata, Viewport } from "next";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-semi-condensed/500.css";
import "@fontsource/barlow-semi-condensed/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Heat Studio: PNG, electric heater, heat pump and biomass for a bhujia fryer",
  description: "Isometric plant model and financial model comparing a PNG thermic fluid heater with an electric heater, a heat pump and a biomass heater for frying oil at 205°C.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
