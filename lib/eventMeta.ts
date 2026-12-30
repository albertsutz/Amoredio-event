import { driveClient, escapeQuery, listDriveFiles } from "./google";
import { isTemporaryExpenseId, TEMPORARY_EXPENSE_PREFIX } from "./receiptConfig";
import {
  EVENT_META_FILENAME,
  EVENT_STATUSES,
  MAX_BUDGET_EXPENSES,
  type BudgetExpense,
  type EventBudget,
  type EventMeta,
  type EventStatus,
} from "./types";

const MAX_SHORT = 300;
const MAX_LONG = 4000;

export function defaultEventMeta(): EventMeta {
  return {
    version: 1,
    description: "",
    date: "",
    startTime: "",
    endTime: "",
    venue: "",
    organizingCg: "",
    status: "planning",
    notes: "",
    budget: { expenses: [] },
    updatedAt: "",
    updatedBy: "",
  };
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function parseAmount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function normalizeBudget(input: unknown, persistIds: boolean): EventBudget {
  const seen = new Set<string>();
  function expenseId(value: unknown, position: number) {
    const id = cleanText(value, 64);
    if (id && !seen.has(id) && !isTemporaryExpenseId(id)) {
      seen.add(id);
      return id;
    }
    return persistIds ? crypto.randomUUID() : `${TEMPORARY_EXPENSE_PREFIX}${position}`;
  }

  // Legacy format: EventBudgetItem[] with { label, category, planned, actual }.
  if (Array.isArray(input)) {
    const expenses: BudgetExpense[] = [];
    for (const [position, raw] of input.slice(0, MAX_BUDGET_EXPENSES).entries()) {
      const r =
        raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
      const label = cleanText(r.label, 200);
      const category = cleanText(r.category, 100);
      const actual = parseAmount(r.actual);
      if (actual === 0) continue;
      expenses.push({
        id: expenseId(r.id, position),
        title: label || category || "Expense",
        category,
        amount: actual,
        date: "",
      });
    }
    return { expenses };
  }

  const raw =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};

  // Map old category ids to names when migrating the richer budget format.
  const categoryNames = new Map<string, string>();
  if (Array.isArray(raw.categories)) {
    for (const item of raw.categories.slice(0, 100)) {
      const r =
        item && typeof item === "object"
          ? (item as Record<string, unknown>)
          : {};
      const id = cleanText(r.id, 64);
      const name = cleanText(r.name, 100);
      if (id && name) categoryNames.set(id, name);
    }
  }

  const expenses: BudgetExpense[] = [];
  if (Array.isArray(raw.expenses)) {
    for (const [position, item] of raw.expenses.slice(0, MAX_BUDGET_EXPENSES).entries()) {
      const r =
        item && typeof item === "object"
          ? (item as Record<string, unknown>)
          : {};
      const title = cleanText(r.title, 200);
      const amount = parseAmount(r.amount);
      if (!title && amount === 0) continue;
      const categoryId = cleanText(r.categoryId, 64);
      const category =
        cleanText(r.category, 100) || categoryNames.get(categoryId) || "";
      const dateRaw = cleanText(r.date, 10);
      expenses.push({
        id: expenseId(r.id, position),
        title,
        category,
        amount,
        date: isValidDate(dateRaw) ? dateRaw : "",
      });
    }
  }

  return { expenses };
}

/** Coerce untrusted JSON into a valid EventMeta, filling gaps with defaults. */
export function normalizeEventMeta(input: unknown, persistExpenseIds = false): EventMeta {
  const raw =
    input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const status = EVENT_STATUSES.includes(raw.status as EventStatus)
    ? (raw.status as EventStatus)
    : "planning";
  const date = cleanText(raw.date, 10);
  const startTime = cleanText(raw.startTime, 5);
  const endTime = cleanText(raw.endTime, 5);

  return {
    version: 1,
    description: cleanText(raw.description, MAX_LONG),
    date: isValidDate(date) ? date : "",
    startTime: isValidTime(startTime) ? startTime : "",
    endTime: isValidTime(endTime) ? endTime : "",
    venue: cleanText(raw.venue, MAX_SHORT),
    organizingCg: cleanText(raw.organizingCg, MAX_SHORT),
    status,
    notes: cleanText(raw.notes, MAX_LONG),
    budget: normalizeBudget(raw.budget, persistExpenseIds),
    updatedAt: cleanText(raw.updatedAt, 40),
    updatedBy: cleanText(raw.updatedBy, MAX_SHORT),
  };
}

async function findMetaFileId(
  accessToken: string,
  folderId: string,
): Promise<string | null> {
  const sources = await listEventMetaSources(accessToken, [folderId]);
  return sources.get(folderId)?.id ?? null;
}

export interface EventMetaSource {
  id: string;
  version?: string;
  canDownload: boolean;
}

/** Match metadata to event folders with bounded, paginated Drive queries. */
export async function listEventMetaSources(
  accessToken: string,
  folderIds: string[],
  driveId?: string | null,
): Promise<Map<string, EventMetaSource>> {
  const drive = driveClient(accessToken);
  const sources = new Map<string, EventMetaSource>();
  const batchSize = 40;
  for (let offset = 0; offset < folderIds.length; offset += batchSize) {
    const folderBatch = folderIds.slice(offset, offset + batchSize);
    const parents = new Set(folderBatch);
    const matches = folderBatch.map((id) => `'${escapeQuery(id)}' in parents`).join(" or ");
    const files = await listDriveFiles(drive, {
      q: `name = '${EVENT_META_FILENAME}' and trashed = false and (${matches})`,
      fields: "id,parents,version,capabilities(canDownload)",
      driveId,
      orderBy: "createdTime",
    });
    for (const file of files) {
      if (!file.id) continue;
      for (const folderId of file.parents ?? []) {
        if (!parents.has(folderId) || sources.has(folderId)) continue;
        sources.set(folderId, {
          id: file.id,
          version: file.version ?? undefined,
          canDownload: file.capabilities?.canDownload === true,
        });
      }
    }
  }
  return sources;
}

export async function downloadEventMeta(
  accessToken: string,
  fileId: string,
): Promise<EventMeta> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" },
  );
  if (!res.ok) {
    throw Object.assign(new Error(`Failed to read event metadata (${res.status})`), { code: res.status });
  }
  return normalizeEventMeta(await res.json());
}

/** Read amoredio-event.json from an event folder; returns defaults if absent. */
export async function readEventMeta(
  accessToken: string,
  folderId: string,
): Promise<EventMeta> {
  const fileId = await findMetaFileId(accessToken, folderId);
  if (!fileId) return defaultEventMeta();
  return downloadEventMeta(accessToken, fileId);
}

/**
 * Create or update amoredio-event.json inside an event folder.
 * Partial updates are merged over the stored metadata so independent editors
 * (details, tasks, schedule, budget) don't overwrite each other.
 */
export async function writeEventMeta(
  accessToken: string,
  folderId: string,
  input: unknown,
  updatedBy: string,
): Promise<EventMeta> {
  const drive = driveClient(accessToken);
  const fileId = await findMetaFileId(accessToken, folderId);
  const existing = fileId
    ? await downloadEventMeta(accessToken, fileId)
    : defaultEventMeta();
  const patch =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const meta = normalizeEventMeta({ ...existing, ...patch }, true);
  meta.updatedAt = new Date().toISOString();
  meta.updatedBy = updatedBy;
  const body = JSON.stringify(meta, null, 2);

  if (fileId) {
    await drive.files.update({
      fileId,
      media: { mimeType: "application/json", body },
      fields: "id,modifiedTime",
      supportsAllDrives: true,
    });
  } else {
    await drive.files.create({
      requestBody: {
        name: EVENT_META_FILENAME,
        parents: [folderId],
        mimeType: "application/json",
      },
      media: { mimeType: "application/json", body },
      fields: "id",
      supportsAllDrives: true,
    });
  }

  return meta;
}

/** Turn a Google API error into a user-facing message. */
export function driveWriteErrorMessage(err: unknown): string {
  const e = err as { code?: number; response?: { status?: number }; message?: string };
  const status = e?.code ?? e?.response?.status;
  if (status === 403) {
    return "Google Drive write permission is missing. Sign out and sign in again to grant access.";
  }
  if (status === 404) {
    return "Event folder was not found in Google Drive.";
  }
  return err instanceof Error ? err.message : "Failed to save event details";
}
