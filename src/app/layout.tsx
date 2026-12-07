import "./globals.css";
import NavLinks from "@/components/NavLinks";
import { themeInitScript } from "@/components/ThemeToggle";
import type { ReactNode } from "react";

export const metadata = { title: "Swipe to Support" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme is set by the script below before React loads, hence suppressHydrationWarning.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <main>
          <NavLinks />
          {children}
        </main>
      </body>
    </html>
  );
}
