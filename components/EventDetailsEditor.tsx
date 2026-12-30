"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormIcon } from "./icons";
import { formatDateTime } from "@/lib/format";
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

const INPUT_CLASS = "field-control w-full min-w-0";

function editableSnapshot(meta: EventMeta) {
  return JSON.stringify({
    description: meta.description,
    date: meta.date,
    startTime: meta.startTime,
    endTime: meta.endTime,
    venue: meta.venue,
    organizingCg: meta.organizingCg,
    status: meta.status,
    notes: meta.notes,
  });
}

export default function EventDetailsEditor({ eventId, initialMeta }: Props) {
  const router = useRouter();
  const hasDetails = Boolean(
      initialMeta.date ||
      initialMeta.venue ||
      initialMeta.description ||
      initialMeta.notes ||
      initialMeta.organizingCg,
  );
  const [expanded, setExpanded] = useState(!hasDetails);
  const [meta, setMeta] = useState<EventMeta>(initialMeta);
  const [saved, setSaved] = useState<EventMeta>(initialMeta);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");

  const dirty = editableSnapshot(meta) !== editableSnapshot(saved);

  function update<K extends keyof EventMeta>(key: K, value: EventMeta[K]) {
    setMeta((prev) => ({ ...prev, [key]: value }));
    setSaveMessage("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaveMessage("");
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
          organizingCg: meta.organizingCg,
          status: meta.status,
          notes: meta.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save event details");
      const next = data.meta as EventMeta;
      setMeta(next);
      setSaved(next);
      setSaveMessage(data.indexPending ? "Saved to Drive. The dashboard will catch up after syncing." : "Saved to Drive");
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
    setSaveMessage("");
  }

  return (
    <section id="event-details" tabIndex={-1} aria-labelledby="event-details-title" className="event-section surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-dark">
            <FormIcon className="size-5" />
          </span>
          <div>
            <h2 id="event-details-title" className="text-base font-semibold text-ink">Event details</h2>
            <p role="status" className="mt-0.5 text-xs text-muted">
              {saveMessage
                ? saveMessage
                : dirty
                  ? "Unsaved changes"
                  : saved.updatedAt
                    ? `Last saved ${formatDateTime(saved.updatedAt)}`
                    : "Date, venue, organizing group, and notes"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls="event-details-form"
          className="secondary-button"
        >
          {expanded ? "Hide details" : hasDetails ? "Edit details" : "Add details"}
        </button>
      </div>

      <form id="event-details-form" hidden={!expanded} onSubmit={handleSubmit} className="mt-5 space-y-4 border-t border-line pt-4">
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
              htmlFor="event-organizing-cg"
              className="mb-1 block text-xs font-medium text-slate-500"
            >
              Organizing CG
            </label>
            <input
              id="event-organizing-cg"
              type="text"
              value={meta.organizingCg}
              onChange={(e) => update("organizingCg", e.target.value)}
              placeholder="e.g. CG 1"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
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
            className="primary-button"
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
              className="secondary-button"
            >
              Discard changes
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
