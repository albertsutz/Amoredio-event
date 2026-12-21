import { redirect } from "next/navigation";
import { auth } from "@/auth";
import SignInButton from "@/components/SignInButton";
import { CalendarIcon, GiftIcon, MailIcon } from "@/components/icons";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user && !session.error) {
    redirect("/");
  }

  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden px-4 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-80 w-[42rem] -translate-x-1/2 rounded-full bg-accent/10 blur-3xl"
      />
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-lg font-bold text-white shadow-lg shadow-accent/30">
          A
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
          Welcome to Amoredio Events
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Plan events, email participants, and keep track of birthdays — all in
          one place.
        </p>

        <div className="mt-6">
          <SignInButton />
        </div>

        <ul className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-sm text-slate-600">
          <li className="flex items-center gap-2.5">
            <CalendarIcon className="h-4 w-4 shrink-0 text-accent" />
            Event details saved to your Drive folder
          </li>
          <li className="flex items-center gap-2.5">
            <MailIcon className="h-4 w-4 shrink-0 text-accent" />
            Personalized reminders &amp; thank-you emails via Gmail
          </li>
          <li className="flex items-center gap-2.5">
            <GiftIcon className="h-4 w-4 shrink-0 text-accent" />
            Member birthdays grouped by cell group
          </li>
        </ul>

        <p className="mt-5 text-xs leading-relaxed text-slate-400">
          We&apos;ll request access to your Drive &amp; Sheets (to read
          registrations and save event details) and permission to send mail on
          your behalf.
        </p>
      </div>
    </div>
  );
}
