import { EVENT_STATUS_LABELS, type EventStatus } from "@/lib/types";

const STYLES: Record<EventStatus, string> = {
  draft: "border-slate-200 bg-slate-100 text-slate-600",
  planning: "border-amber-200 bg-amber-50 text-amber-700",
  open: "border-emerald-200 bg-emerald-50 text-emerald-700",
  closed: "border-sky-200 bg-sky-50 text-sky-700",
  completed: "border-violet-200 bg-violet-50 text-violet-700",
};

export default function StatusBadge({ status }: { status: EventStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[status]}`}
    >
      {EVENT_STATUS_LABELS[status]}
    </span>
  );
}
