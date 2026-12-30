"use client";

import Link from "next/link";
import { useState } from "react";
import StatusBadge from "./StatusBadge";
import { ArrowRightIcon, CalendarIcon, ClockIcon, MapPinIcon, SearchIcon, UsersIcon } from "./icons";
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
  const [sortByDate, setSortByDate] = useState(false);

  const search = query.trim().toLowerCase();
  const filtered = events.filter((event) => {
    if (status !== "all" && event.meta.status !== status) return false;
    return [event.name, event.meta.venue, event.meta.description, event.meta.organizingCg]
      .join(" ")
      .toLowerCase()
      .includes(search);
  });

  if (sortByDate) {
    filtered.sort((a, b) => {
      return (a.meta.date || "9999-99-99").localeCompare(b.meta.date || "9999-99-99");
    });
  }

  function resetFilters() {
    setQuery("");
    setStatus("all");
  }

  if (!events.length) {
    return (
      <div className="surface mt-6 px-6 py-12 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent-dark">
          <CalendarIcon className="size-6" />
        </span>
        <h2 className="mt-4 font-display text-2xl text-ink">No events yet</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
          Select New event to get started, or add an event folder in Google Drive.
        </p>
      </div>
    );
  }

  return (
    <section aria-labelledby="event-list-title" className="mt-8 sm:mt-10">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="event-list-title" className="font-display text-[1.8rem] leading-tight tracking-tight text-ink">
          All events
        </h2>
        <p role="status" className="text-sm text-muted">
          {filtered.length === events.length
            ? `${events.length} ${events.length === 1 ? "event" : "events"}`
            : `${filtered.length} of ${events.length} events`}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-3">
        <div className="relative col-span-2 sm:col-span-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events, venues, or groups"
            aria-label="Search events"
            className="field-control w-full pl-10"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as EventStatus | "all")}
          aria-label="Filter by status"
          className="field-control min-w-0"
        >
          <option value="all">All statuses</option>
          {EVENT_STATUSES.map((item) => (
            <option key={item} value={item}>{EVENT_STATUS_LABELS[item]}</option>
          ))}
        </select>
        <select
          value={sortByDate ? "date" : "name"}
          onChange={(e) => setSortByDate(e.target.value === "date")}
          aria-label="Sort events"
          className="field-control min-w-0"
        >
          <option value="name">Name (A–Z)</option>
          <option value="date">Date (earliest)</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="surface mt-4 p-8 text-center sm:p-10">
          <p className="font-semibold text-ink">No events match your filters.</p>
          <button type="button" onClick={resetFilters} className="secondary-button mt-4">
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((event) => <EventCard key={event.id} event={event} />)}
        </ul>
      )}
    </section>
  );
}

function EventCard({ event }: { event: EventCardData }) {
  const { date, description, organizingCg, venue, startTime, status } = event.meta;
  const eventDate = formatEventDate(date);
  const updated = formatShortDate(event.modifiedTime);

  return (
    <li>
      <Link
        href={`/events/${event.id}`}
        className="surface group flex h-full flex-col p-5 transition hover:border-accent/45 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-accent-dark">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft">
              <CalendarIcon className="size-4" />
            </span>
            {eventDate ? <time dateTime={date}>{eventDate}</time> : "Date to be set"}
          </div>
          <StatusBadge status={status} />
        </div>

        <h3 className="mt-4 text-lg leading-snug font-semibold tracking-tight wrap-anywhere text-ink group-hover:text-accent-dark">
          {event.name}
        </h3>
        {description && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{description}</p>}

        <div className="mt-auto pt-4">
          <div className="flex items-end justify-between gap-2.5 border-t border-line pt-3">
            <ul className="min-w-0 space-y-1.5 text-xs text-muted">
              {startTime && (
                <li className="flex items-start gap-1.5">
                  <ClockIcon className="size-3.5 shrink-0" />
                  <span>{startTime}</span>
                </li>
              )}
              {venue && (
                <li className="flex items-start gap-1.5">
                  <MapPinIcon className="size-3.5 shrink-0" />
                  <span className="wrap-anywhere">{venue}</span>
                </li>
              )}
              {organizingCg && (
                <li className="flex items-start gap-1.5">
                  <UsersIcon className="size-3.5 shrink-0" />
                  <span className="wrap-anywhere">{organizingCg}</span>
                </li>
              )}
              {updated && <li className="pt-0.5">Folder updated {updated}</li>}
            </ul>
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-accent-dark transition group-hover:border-accent-soft group-hover:bg-accent-soft">
              <ArrowRightIcon className="size-4" />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}
