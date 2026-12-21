import Link from "next/link";
import { auth } from "@/auth";
import SignOutButton from "./SignOutButton";
import MainNav from "./MainNav";

function initials(value?: string | null) {
  if (!value) return "?";
  const name = value.split("@")[0].replace(/[._-]+/g, " ").trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function AppHeader() {
  const session = await auth();
  const user = session?.user;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-sm font-bold text-white shadow-sm shadow-accent/30">
            A
          </span>
          <span className="hidden text-lg font-semibold tracking-tight text-slate-900 sm:inline">
            Amoredio{" "}
            <span className="font-normal text-slate-400">Events</span>
          </span>
        </Link>

        {user ? (
          <div className="flex items-center gap-2 sm:gap-3">
            <MainNav />
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 lg:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                {initials(user.name ?? user.email)}
              </span>
              <span className="max-w-[180px] truncate text-xs text-slate-500">
                {user.email}
              </span>
            </div>
            <SignOutButton />
          </div>
        ) : null}
      </div>
    </header>
  );
}
