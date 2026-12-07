"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeToggle from "./ThemeToggle";

// Top menu. The button for the page you're on stays colored.
const LINKS = [
  { href: "/", label: "💜 Swipe", match: (p: string) => p === "/" },
  { href: "/leaderboard", label: "🏆 Leaderboard", match: (p: string) => p.startsWith("/leaderboard") },
  { href: "/join", label: "✨ Join as creator", match: (p: string) => p.startsWith("/join") || p.startsWith("/login") },
];

export default function NavLinks() {
  const path = usePathname() ?? "/";
  return (
    <nav>
      {LINKS.map((l) => {
        const on = l.match(path);
        return (
          <Link key={l.href} href={l.href} className={on ? "active" : undefined} aria-current={on ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
      <ThemeToggle />
    </nav>
  );
}
