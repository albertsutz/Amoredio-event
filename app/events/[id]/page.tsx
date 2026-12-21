import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getFileName, listEventFiles } from "@/lib/google";
import { defaultEventMeta, readEventMeta } from "@/lib/eventMeta";
import { formatEventDate } from "@/lib/format";
import type { DriveFile, EventMeta } from "@/lib/types";
import EventBudget from "@/components/EventBudget";
import EventDetailsEditor from "@/components/EventDetailsEditor";
import EventWorkspace from "@/components/EventWorkspace";
import StatusBadge from "@/components/StatusBadge";
import {
  ArrowLeftIcon,
  CalendarIcon,
  MapPinIcon,
  UsersIcon,
} from "@/components/icons";

function eventDateLine(meta: EventMeta) {
  if (!meta.date) return null;
  const date = formatEventDate(meta.date);
  if (!date) return null;
  const time = meta.startTime
    ? `${meta.startTime}${meta.endTime ? `–${meta.endTime}` : ""}`
    : "";
  return [date, time].filter(Boolean).join(" · ");
}

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ warning?: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.error) {
    redirect("/login");
  }

  const { id } = await params;
  const { warning } = await searchParams;

  let files: DriveFile[] = [];
  let eventName = "Event";
  let meta: EventMeta = defaultEventMeta();
  let error: string | null = null;
  try {
    const [loadedFiles, loadedName, loadedMeta] = await Promise.all([
      listEventFiles(session.accessToken!, id),
      getFileName(session.accessToken!, id).then((n) => n ?? "Event"),
      readEventMeta(session.accessToken!, id).catch(() => defaultEventMeta()),
    ]);
    files = loadedFiles;
    eventName = loadedName;
    meta = loadedMeta;
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load event";
  }

  const dateLine = eventDateLine(meta);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 rounded-lg text-sm text-slate-500 transition hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        All events
      </Link>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {eventName}
              </h1>
              <StatusBadge status={meta.status} />
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">
              {meta.description ||
                "No description yet. Add event details below to keep your team aligned."}
            </p>
          </div>
        </div>

        {(dateLine || meta.venue || meta.capacity != null) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
            {dateLine && (
              <span className="inline-flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-slate-400" />
                {dateLine}
              </span>
            )}
            {meta.venue && (
              <span className="inline-flex items-center gap-2">
                <MapPinIcon className="h-4 w-4 text-slate-400" />
                {meta.venue}
                {meta.address ? `, ${meta.address}` : ""}
              </span>
            )}
            {meta.capacity != null && (
              <span className="inline-flex items-center gap-2">
                <UsersIcon className="h-4 w-4 text-slate-400" />
                Capacity {meta.capacity}
              </span>
            )}
          </div>
        )}
      </div>

      {warning && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {warning}
        </div>
      )}

      {error ? (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {error}
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <EventDetailsEditor eventId={id} initialMeta={meta} />
          <EventBudget eventId={id} initialMeta={meta} />
          <EventWorkspace
            key={id}
            eventId={id}
            eventName={eventName}
            eventMeta={meta}
            files={files}
          />
        </div>
      )}
    </div>
  );
}
