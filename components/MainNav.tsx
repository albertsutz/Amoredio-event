"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarIcon, GiftIcon } from "./icons";

const LINKS = [
  { href: "/", label: "Events", icon: CalendarIcon },
  { href: "/birthdays", label: "Birthdays", icon: GiftIcon },
];

export default function MainNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main navigation" className="flex items-center gap-1.5 py-1.5 sm:gap-2.5 sm:py-0">
      {LINKS.map((link) => {
        const active =
          link.href === "/"
            ? pathname === "/" || pathname.startsWith("/events")
            : pathname.startsWith(link.href);
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-3.5 ${
              active
                ? "bg-accent-soft text-accent-dark"
                : "text-muted hover:bg-canvas hover:text-ink"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
