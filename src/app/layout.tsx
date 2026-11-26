import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "./globals.css";
import { RoleProvider } from "@/lib/role-context";
import { Shell } from "@/components/Shell";
import { RegisterWorker } from "@/components/RegisterWorker";
import { ErrorReporter } from "@/components/ErrorReporter";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://trivium-web-delta.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  openGraph: { siteName: "Trivium", type: "website", locale: "en_GB", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Trivium: tactical profiles for national teams" }] },
  twitter: { card: "summary_large_image", images: ["/og.jpg"] },
  title: { default: "Trivium", template: "%s · Trivium" },
  description: "Tactical profiles for national teams: how a team plays, what to do against it, and whether results were earned.",
  applicationName: "Trivium",
  appleWebApp: { capable: true, title: "Trivium", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#0e1210",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  preload("/fonts/barlow-condensed-800.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang="en">
      <body>
        <RoleProvider>
          <Shell>{children}</Shell>
          <RegisterWorker />
          <ErrorReporter />
        </RoleProvider>
      </body>
    </html>
  );
}
