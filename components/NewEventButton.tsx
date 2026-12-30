"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Modal from "./Modal";
import { PlusIcon, XIcon } from "./icons";

export default function NewEventButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give your event a name.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create event");
      setOpen(false);
      setName("");
      const failed = Array.isArray(data.failed) ? data.failed : [];
      const warnings: string[] = [];
      if (failed.length) {
        warnings.push(`Some templates could not be copied (${failed.map((f: { label: string }) => f.label).join(", ")}).`);
      }
      if (data.receiptFolderPending) warnings.push("The first receipt upload can finish setting up the Reimbursements folder.");
      if (data.indexPending) warnings.push("The event was saved to Drive. Refresh the dashboard to sync it.");
      const warning = warnings.length ? `?warning=${encodeURIComponent(warnings.join(" "))}` : "";
      router.push(`/events/${data.event.id}${warning}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create event");
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setError(null);
        }}
        className="secondary-button min-h-11 focus-visible:outline-white"
      >
        <PlusIcon className="size-4" />
        New event
      </button>

      {open && (
        <Modal
          labelledBy="new-event-title"
          onDismiss={() => setOpen(false)}
          dismissible={!creating}
          className="max-w-md"
        >
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="new-event-title" className="font-display text-2xl tracking-tight">
                  Create a new event
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Creates an event folder in Google Drive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={creating}
                aria-label="Close"
                className="secondary-button size-10 shrink-0 p-0"
              >
                <XIcon className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="new-event-name" className="mb-1.5 block text-sm font-medium">
                  Event name
                </label>
                <input
                  id="new-event-name"
                  type="text"
                  data-initial-focus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Youth Fellowship Night"
                  className="field-control w-full"
                />
              </div>
              {error && <p role="alert" className="page-error">{error}</p>}
              <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={creating}
                  className="secondary-button"
                >
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="primary-button">
                  {creating && (
                    <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  )}
                  {creating ? "Creating…" : "Create event"}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}
    </>
  );
}
