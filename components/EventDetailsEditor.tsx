"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import StatusBadge from "./StatusBadge";
import { CalendarIcon, MapPinIcon, UsersIcon } from "./icons";
import { formatDateTime, formatEventDate } from "@/lib/format";
import {
  EVENT_STATUSES,
  EVENT_STATUS_LABELS,
  type EventMeta,
  type EventStatus,
} from "@/lib/types";

interface Props {
  eventId: string;
  initialMeta: EventMeta;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/20";

function editableSnapshot(meta: EventMeta) {
  return JSON.stringify({
    description: meta.description,
    date: meta.date,
    startTime: meta.startTime,
    endTime: meta.endTime,
    venue: meta.venue,
    address: meta.address,
    status: meta.status,
    capacity: meta.capacity,
    contactEmail: meta.contactEmail,
    notes: meta.notes,
  });
}

export default function EventDetailsEditor({ eventId, initialMeta }: Props) {
  const router = useRouter();
  const hasDetails = Boolean(
    initialMeta.date ||
      initialMeta.venue ||
      initialMeta.description ||
      initialMeta.notes,
  );
  const [expanded, setExpanded] = useState(!hasDetails);
  const [meta, setMeta] = useState<EventMeta>(initialMeta);
  const [saved, setSaved] = useState<EventMeta>(initialMeta);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const dirty = editableSnapshot(meta) !== editableSnapshot(saved);

  function update<K extends keyof EventMeta>(key: K, value: EventMeta[K]) {
    setMeta((prev) => ({ ...prev, [key]: value }));
    setJustSaved(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setJustSaved(false);
    try {
      const res = await fetch(`/api/events/${eventId}/meta`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: meta.description,
          date: meta.date,
          startTime: meta.startTime,
          endTime: meta.endTime,
          venue: meta.venue,
          address: meta.address,
          status: meta.status,
          capacity: meta.capacity,
          contactEmail: meta.contactEmail,
          notes: meta.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save event details");
      const next = data.meta as EventMeta;
      setMeta(next);
      setSaved(next);
      setJustSaved(true);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save event details",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setMeta(saved);
    setError(null);
    setJustSaved(false);
  }

  const dateLabel = saved.date ? formatEventDate(saved.date) : null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Event details
          </h2>
          <StatusBadge status={meta.status} />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">
            {justSaved
              ? "Saved to Drive"
              : saved.updatedAt
                ? `Last saved ${formatDateTime(saved.updatedAt)}`
                : "Stored as amoredio-event.json in this event folder"}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            {expanded ? "Hide" : hasDetails ? "Edit details" : "Add details"}
          </button>
        </div>
      </div>

      {!expanded && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            {dateLabel && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="h-4 w-4 text-slate-400" />
                {dateLabel}
                {saved.startTime
                  ? ` · ${saved.startTime}${saved.endTime ? `–${saved.endTime}` : ""}`
                  : ""}
              </span>
            )}
            {saved.venue && (
              <span className="inline-flex items-center gap-1.5">
                <MapPinIcon className="h-4 w-4 text-slate-400" />
                {saved.venue}
                {saved.address ? `, ${saved.address}` : ""}
              </span>
            )}
            {saved.capacity != null && (
              <span className="inline-flex items-center gap-1.5">
                <UsersIcon className="h-4 w-4 text-slate-400" />
                Capacity {saved.capacity}
              </span>
            )}
          </div>
          {saved.description && (
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              {saved.description}
            </p>
          )}
          {!dateLabel && !saved.venue && !saved.description && (
            <p className="text-sm text-slate-400">
              No event details yet. Add a date, venue, and description so your
              team knows what this event is about.
            </p>
          )}
        </div>
      )}

      {expanded && (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="event-description"
              className="mb-1 block text-xs font-medium text-slate-500"
            >
              Description
            </label>
            <textarea
              id="event-description"
              rows={2}
              value={meta.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder="What is this event about?"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="event-date"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Date
              </label>
              <input
                id="event-date"
                type="date"
                value={meta.date}
                onChange={(e) => update("date", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="event-start"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Start time
              </label>
              <input
                id="event-start"
                type="time"
                value={meta.startTime}
                onChange={(e) => update("startTime", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="event-end"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                End time
              </label>
              <input
                id="event-end"
                type="time"
                value={meta.endTime}
                onChange={(e) => update("endTime", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-venue"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Venue
              </label>
              <input
                id="event-venue"
                type="text"
                value={meta.venue}
                onChange={(e) => update("venue", e.target.value)}
                placeholder="e.g. Church Hall"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="event-address"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Address
              </label>
              <input
                id="event-address"
                type="text"
                value={meta.address}
                onChange={(e) => update("address", e.target.value)}
                placeholder="Street, city"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="event-status"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Status
              </label>
              <select
                id="event-status"
                value={meta.status}
                onChange={(e) => update("status", e.target.value as EventStatus)}
                className={INPUT_CLASS}
              >
                {EVENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {EVENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="event-capacity"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Capacity
              </label>
              <input
                id="event-capacity"
                type="number"
                min={0}
                value={meta.capacity ?? ""}
                onChange={(e) =>
                  update(
                    "capacity",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
                placeholder="Optional"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="event-contact"
                className="mb-1 block text-xs font-medium text-slate-500"
              >
                Contact email
              </label>
              <input
                id="event-contact"
                type="email"
                value={meta.contactEmail}
                onChange={(e) => update("contactEmail", e.target.value)}
                placeholder="organizer@example.com"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="event-notes"
              className="mb-1 block text-xs font-medium text-slate-500"
            >
              Internal notes
            </label>
            <textarea
              id="event-notes"
              rows={2}
              value={meta.notes}
              onChange={(e) => update("notes", e.target.value)}
              placeholder="Planning notes, reminders, links…"
              className={INPUT_CLASS}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 border-t border-slate-200 pt-4">
            <button
              type="submit"
              disabled={!dirty || saving}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-accent/20 transition enabled:hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2"
            >
              {saving && (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              )}
              {saving ? "Saving…" : "Save details"}
            </button>
            {dirty && (
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
              >
                Discard changes
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
