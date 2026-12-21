"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import StatusBadge from "./StatusBadge";
import { CalendarIcon, MapPinIcon, SearchIcon, UsersIcon } from "./icons";
import { formatEventDate, formatShortDate } from "@/lib/format";
import {
  EVENT_STATUSES,
  EVENT_STATUS_LABELS,
  type EventCardData,
  type EventStatus,
} from "@/lib/types";

export default function EventsGrid({ events }: { events: EventCardData[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<EventStatus | "all">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((event) => {
      if (status !== "all" && event.meta.status !== status) return false;
      if (!q) return true;
      return [
        event.name,
        event.meta.venue,
        event.meta.description,
        event.meta.organizingCg,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [events, query, status]);

  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <CalendarIcon className="h-6 w-6" />
        </span>
        <p className="mt-4 text-sm font-medium text-slate-700">
          No events found in your Events folder yet.
        </p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
          Create a subfolder for each event inside your Drive{" "}
          <span className="font-medium text-slate-700">Events</span> folder,
          then refresh this page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events, venues, descriptions…"
            aria-label="Search events"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as EventStatus | "all")}
          aria-label="Filter by status"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 shadow-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
        >
          <option value="all">All statuses</option>
          {EVENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {EVENT_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No events match your filters.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((event) => {
            const eventDate = formatEventDate(event.meta.date);
            const updated = formatShortDate(event.modifiedTime);
            return (
              <li key={event.id}>
                <Link
                  href={`/events/${event.id}`}
                  className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lg hover:shadow-slate-200/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                        <CalendarIcon className="h-5 w-5" />
                      </span>
                      <span className="truncate text-base font-semibold text-slate-900 group-hover:text-accent">
                        {event.name}
                      </span>
                    </div>
                    <StatusBadge status={event.meta.status} />
                  </div>

                  {event.meta.description && (
                    <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-500">
                      {event.meta.description}
                    </p>
                  )}

                  <dl className="mt-4 space-y-1.5 text-xs text-slate-500">
                    {eventDate && (
                      <div className="flex items-center gap-2">
                        <dt className="sr-only">Date</dt>
                        <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <dd>
                          {eventDate}
                          {event.meta.startTime ? ` · ${event.meta.startTime}` : ""}
                        </dd>
                      </div>
                    )}
                    {event.meta.organizingCg && (
                      <div className="flex items-center gap-2">
                        <dt className="sr-only">Organizing CG</dt>
                        <UsersIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <dd className="truncate">
                          CG: {event.meta.organizingCg}
                        </dd>
                      </div>
                    )}
                    {event.meta.venue && (
                      <div className="flex items-center gap-2">
                        <dt className="sr-only">Venue</dt>
                        <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <dd className="truncate">{event.meta.venue}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="mt-auto flex items-center justify-between pt-4 text-xs text-slate-400">
                    <span>{updated ? `Updated ${updated}` : ""}</span>
                    <span className="font-medium text-accent opacity-0 transition group-hover:opacity-100">
                      Open →
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
