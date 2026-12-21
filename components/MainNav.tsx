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
    <nav className="flex items-center gap-1 rounded-xl bg-slate-100/80 p-1">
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
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:px-3 ${
              active
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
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
