import { redirect } from "next/navigation";
import { auth } from "@/auth";
import SignInButton from "@/components/SignInButton";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user && !session.error) redirect("/");

  return (
    <div className="page-shell grid items-center sm:min-h-[calc(100svh-4.25rem)]">
      <div className="surface mx-auto w-full max-w-lg px-6 py-8 sm:rounded-3xl sm:p-10">
        <h1 className="display-heading text-ink">Sign in to Amoredio Events</h1>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted sm:text-base">
          Organize events, email participants, and keep track of member birthdays.
        </p>
        <div className="mt-7">
          <SignInButton />
        </div>
        <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
          Sign in with the Google account you use to access event files and send event emails.
        </p>
      </div>
    </div>
  );
}
