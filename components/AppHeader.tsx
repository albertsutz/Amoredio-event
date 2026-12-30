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
  const user = session?.error ? null : session?.user;

  return (
    <header className="relative z-40 border-b border-line bg-paper/95 backdrop-blur sm:sticky sm:top-0">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-[1fr_auto] items-center gap-x-3 px-4 sm:min-h-17 sm:grid-cols-[1fr_auto_1fr] sm:px-8 lg:px-10">
        <Link
          href="/"
          className="col-start-1 row-start-1 my-3 flex w-fit items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-plum font-display text-xl text-white">
            A
          </span>
          <span className="text-sm font-semibold tracking-tight text-ink sm:text-base">
            Amoredio <span className="font-normal text-muted">Events</span>
          </span>
        </Link>

        {user ? (
          <>
            <div className="col-span-2 row-start-2 border-t border-line sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:border-0">
              <MainNav />
            </div>
            <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 sm:col-start-3 sm:gap-3">
              <div className="hidden min-w-0 items-center gap-2.5 lg:flex" title={user.email ?? undefined}>
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-dark">
                  {initials(user.name ?? user.email)}
                </span>
                <span className="max-w-40 truncate text-xs font-medium text-muted">
                  {user.name ?? user.email}
                </span>
              </div>
              <SignOutButton />
            </div>
          </>
        ) : null}
      </div>
    </header>
  );
}
