export interface EventFolder {
  id: string;
  name: string;
  modifiedTime?: string;
}

/** Name of the JSON file stored inside each event's Drive folder. */
export const EVENT_META_FILENAME = "amoredio-event.json";

export const EVENT_STATUSES = [
  "draft",
  "planning",
  "open",
  "closed",
  "completed",
] as const;

export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Draft",
  planning: "Planning",
  open: "Registration open",
  closed: "Registration closed",
  completed: "Completed",
};

export interface BudgetExpense {
  id: string;
  title: string;
  /** Optional free-text category, e.g. "Catering". */
  category: string;
  amount: number;
  /** YYYY-MM-DD, empty when not set. */
  date: string;
}

export interface EventBudget {
  expenses: BudgetExpense[];
}

export const MAX_BUDGET_EXPENSES = 200;

export interface ReceiptFile {
  id: string;
  expenseId: string;
  filename: string;
  driveUrl: string;
  canRemove: boolean;
}

export interface EventReceipts {
  folderUrl: string | null;
  canUpload: boolean;
  receipts: ReceiptFile[];
}

/** Organizer metadata persisted as amoredio-event.json inside the event folder. */
export interface EventMeta {
  version: 1;
  description: string;
  /** Local calendar date, YYYY-MM-DD. Empty when not set. */
  date: string;
  /** Local wall-clock time, HH:mm. Empty when not set. */
  startTime: string;
  endTime: string;
  venue: string;
  /** CG (Catholic Group) responsible for organizing the event. */
  organizingCg: string;
  status: EventStatus;
  notes: string;
  budget: EventBudget;
  /** ISO timestamp of the last save. */
  updatedAt: string;
  updatedBy: string;
}

export interface EventCardData extends EventFolder {
  meta: Pick<EventMeta, "date" | "startTime" | "description" | "venue" | "organizingCg" | "status" | "updatedAt">;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  /** True for Google Sheets / spreadsheet-like files we can read as responses. */
  isSpreadsheet: boolean;
  /** True for Google Forms; responses are read via the Forms API. */
  isForm: boolean;
}

export interface ResponsesData {
  headers: string[];
  rows: Record<string, string>[];
  /** Best-guess column names for personalization + sending. */
  detected: {
    name?: string;
    email?: string;
  };
}

export interface BirthdayPerson {
  name: string;
  /** Day of month, 1-31. Undefined when the source only has a birthday month. */
  day?: number;
  /** Month, 1-12. */
  month: number;
  /** The raw birthday cell value, for display fallback. */
  raw: string;
  /** Cell group name, e.g. "CG 1". Empty string if not found in the sheet. */
  cellGroup: string;
}

export interface MonthBirthdays {
  /** New membership sheet — full dates, sorted by day. */
  newMembers: BirthdayPerson[];
  /** Old (legacy) membership sheet — full dates, sorted by day. */
  oldMembers: BirthdayPerson[];
}

export interface Recipient {
  name: string;
  email: string;
}

export interface SendAttachment {
  filename: string;
  contentType: string;
  /** Base64-encoded (not data-URI) file contents. */
  base64: string;
}

export interface SendRequest {
  recipients: Recipient[];
  subject: string;
  /** HTML body. May contain {name} tokens and data-URI <img> tags (inline images). */
  html: string;
  attachments: SendAttachment[];
}

export interface SendResult {
  sent: number;
  failed: { email: string; error: string }[];
}
