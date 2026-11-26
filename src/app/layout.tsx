import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "./globals.css";
import { RoleProvider } from "@/lib/role-context";
import { Shell } from "@/components/Shell";
import { RegisterWorker } from "@/components/RegisterWorker";
import { ErrorReporter } from "@/components/ErrorReporter";

export const metadata: Metadata = {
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
