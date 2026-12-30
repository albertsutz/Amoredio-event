"use client";

import { signOut } from "next-auth/react";

export default function SignOutButton() {
  return (
    <button
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="min-h-10 shrink-0 rounded-lg px-2.5 text-sm font-medium text-muted transition hover:bg-accent-soft hover:text-accent-dark focus-visible:outline-2 focus-visible:outline-accent"
    >
      Sign out
    </button>
  );
}
