import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { databaseConfigured } from "@/lib/db";
import { loadDashboard } from "@/lib/eventIndex";
import DashboardRefresh from "@/components/DashboardRefresh";
import EventsGrid from "@/components/EventsGrid";
import NewEventButton from "@/components/NewEventButton";
import { CalendarIcon, ClockIcon, SparklesIcon, UsersIcon } from "@/components/icons";

export const maxDuration = 60;

export default async function HomePage() {
  const session = await auth();
  if (!session?.accessToken || session.error) {
    redirect("/login");
  }

  let dashboard: Awaited<ReturnType<typeof loadDashboard>> | undefined;
  let error: string | null = null;
  try {
    dashboard = await loadDashboard(session.accessToken, session.googleAccountId);
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load events";
  }

  const cards = dashboard?.cards ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = cards.filter(
    (c) => c.meta.date && c.meta.date >= today && c.meta.status !== "completed",
  ).length;
  const open = cards.filter((c) => c.meta.status === "open").length;
  const needsDetails = cards.filter((c) => !c.meta.date).length;

  const stats = [
    { label: "Total events", value: cards.length, icon: CalendarIcon, color: "bg-accent-soft text-accent-dark" },
    { label: "Upcoming", value: upcoming, icon: ClockIcon, color: "bg-[#eee8f4] text-[#674782]" },
    { label: "Registration open", value: open, icon: UsersIcon, color: "bg-[#e8efe7] text-[#3d674e]" },
    { label: "Missing event date", value: needsDetails, icon: SparklesIcon, color: "bg-[#f7eddd] text-[#835624]" },
  ];

  return (
    <div className="page-shell">
      <div className="dashboard-banner relative isolate overflow-hidden rounded-2xl text-white sm:rounded-3xl">
        <div aria-hidden="true" className="pointer-events-none absolute -top-52 -right-24 size-[29rem] rounded-full border border-white/15 after:absolute after:inset-9 after:rounded-full after:border after:border-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-5 px-6 py-7 sm:px-9 sm:py-9">
          <div>
            <h1 className="display-heading">Events</h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#f4dde3] sm:text-base">
              Plan events, track expenses, and email participants.
            </p>
          </div>
          <NewEventButton />
        </div>
      </div>

      {error ? (
        <div role="alert" className="page-error mt-5">
          {error}
        </div>
      ) : (
        <>
          {dashboard?.indexed && (
            <DashboardRefresh
              syncedAt={dashboard.syncedAt}
              refreshing={dashboard.refreshing}
              notice={dashboard.notice}
            />
          )}
          {databaseConfigured() && !session.googleAccountId && (
            <p className="mt-4 text-sm text-muted">Sign out and sign in again to enable the event index.</p>
          )}
          {cards.length > 0 && (
            <ul aria-label="Event overview" className="surface mt-4 grid grid-cols-2 overflow-hidden md:mt-5 md:grid-cols-4">
              {stats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <li
                    key={stat.label}
                    className="flex min-w-0 items-center gap-2.5 border-line px-3 py-4 odd:border-r nth-[n+3]:border-t sm:gap-3 sm:px-5 md:border-r md:nth-[n+3]:border-t-0 md:last:border-r-0"
                  >
                    <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg sm:size-10 ${stat.color}`}>
                      <Icon className="size-4 sm:size-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xl leading-none font-semibold text-ink tabular-nums sm:text-2xl">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-xs leading-tight text-muted">{stat.label}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {!dashboard?.refreshing && <EventsGrid events={cards} />}
        </>
      )}
    </div>
  );
}
