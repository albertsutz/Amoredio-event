import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { databaseConfigured } from "@/lib/db";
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
  FormIcon,
  MailIcon,
  MapPinIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/icons";

const SECTIONS = [
  { id: "event-details", label: "Event details", icon: FormIcon },
  { id: "event-budget", label: "Budget", icon: WalletIcon },
  { id: "event-email", label: "Email participants", icon: MailIcon },
];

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
    <div className="page-shell">
      <Link
        href="/"
        className="inline-flex min-h-9 items-center gap-2 rounded-lg text-sm font-semibold text-muted transition hover:text-accent-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        All events
      </Link>

      <div className="surface mt-2 overflow-hidden sm:rounded-3xl">
        <div className="bg-[#f4e8e5] px-5 py-6 sm:px-8 sm:py-8">
          <StatusBadge status={meta.status} />
          <h1 className="display-heading mt-3 wrap-anywhere">{eventName}</h1>
          {meta.description && (
            <p className="mt-3 max-w-3xl text-sm leading-relaxed wrap-anywhere text-muted sm:text-base">
              {meta.description}
            </p>
          )}

          {(dateLine || meta.venue || meta.organizingCg) && (
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2.5 border-t border-[#e6d2d0] pt-4 text-sm text-ink">
              {dateLine && (
                <li className="flex items-start gap-2">
                  <CalendarIcon className="size-4 shrink-0 text-accent-dark" />
                  {dateLine}
                </li>
              )}
              {meta.venue && (
                <li className="flex min-w-0 items-start gap-2">
                  <MapPinIcon className="size-4 shrink-0 text-accent-dark" />
                  <span className="wrap-anywhere">{meta.venue}</span>
                </li>
              )}
              {meta.organizingCg && (
                <li className="flex min-w-0 items-start gap-2">
                  <UsersIcon className="size-4 shrink-0 text-accent-dark" />
                  <span className="wrap-anywhere">Organizing CG: {meta.organizingCg}</span>
                </li>
              )}
            </ul>
          )}
        </div>
        {!error && (
          <nav aria-label="Event sections" className="flex flex-wrap gap-1.5 border-t border-line px-3 py-2 sm:gap-2.5 sm:px-5">
            {SECTIONS.map(({ id: sectionId, label, icon: Icon }) => (
              <a
                key={sectionId}
                href={`#${sectionId}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-muted transition hover:bg-accent-soft hover:text-accent-dark focus-visible:outline-2 focus-visible:outline-accent sm:px-3"
              >
                <Icon className="size-4 text-accent-dark" />
                {label}
              </a>
            ))}
          </nav>
        )}
      </div>

      {warning && (
        <div role="status" className="page-error mt-5">
          {warning}
        </div>
      )}

      {error ? (
        <div role="alert" className="page-error mt-5">
          {error}
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          <EventDetailsEditor eventId={id} initialMeta={meta} />
          <EventBudget
            key={id}
            eventId={id}
            initialMeta={meta}
            receiptAccess={!databaseConfigured() ? "disabled" : session.googleAccountId ? "enabled" : "sign-in"}
          />
          <EventWorkspace
            key={id}
            eventId={id}
            eventName={eventName}
            eventMeta={meta}
            files={files}
            sender={session.user.email ?? "Signed-in Google account"}
          />
        </div>
      )}
    </div>
  );
}
