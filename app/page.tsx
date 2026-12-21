import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listEvents } from "@/lib/google";
import { readEventMetas } from "@/lib/eventMeta";
import type { EventCardData, EventFolder } from "@/lib/types";
import EventsGrid from "@/components/EventsGrid";
import NewEventButton from "@/components/NewEventButton";
import { CalendarIcon, ClockIcon, SparklesIcon, UsersIcon } from "@/components/icons";

export default async function HomePage() {
  const session = await auth();
  if (!session?.user || session.error) {
    redirect("/login");
  }

  let events: EventFolder[] = [];
  let cards: EventCardData[] = [];
  let error: string | null = null;
  try {
    events = await listEvents(session.accessToken!);
    const metas = await readEventMetas(
      session.accessToken!,
      events.map((e) => e.id),
    );
    cards = events.map((event) => ({
      ...event,
      meta: metas.get(event.id)!,
    }));
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load events";
  }

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = cards.filter(
    (c) => c.meta.date && c.meta.date >= today && c.meta.status !== "completed",
  ).length;
  const open = cards.filter((c) => c.meta.status === "open").length;
  const needsDetails = cards.filter((c) => !c.meta.date).length;

  const stats = [
    { label: "Total events", value: cards.length, icon: CalendarIcon },
    { label: "Upcoming", value: upcoming, icon: ClockIcon },
    { label: "Registration open", value: open, icon: UsersIcon },
    { label: "Needs details", value: needsDetails, icon: SparklesIcon },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Events
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Pick an event to manage its details and email its registered
            participants.
          </p>
        </div>
        <NewEventButton />
      </div>

      {error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {error}
        </div>
      ) : (
        <>
          {cards.length > 0 && (
            <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {stats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xl font-semibold leading-none text-slate-900">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{stat.label}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <EventsGrid events={cards} />
        </>
      )}
    </div>
  );
}
