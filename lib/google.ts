import { google } from "googleapis";
import { EVENT_META_FILENAME } from "./types";
import type {
  DriveFile,
  EventFolder,
  MonthBirthdays,
  ResponsesData,
} from "./types";

const SPREADSHEET_MIME = "application/vnd.google-apps.spreadsheet";
export const FOLDER_MIME = "application/vnd.google-apps.folder";
const FORM_MIME = "application/vnd.google-apps.form";
const SHORTCUT_MIME = "application/vnd.google-apps.shortcut";

/** Template files copied into every newly created event folder. */
const EVENT_TEMPLATES = [
  {
    id: "1JAmXEfFjfQhH6uhqjwqfp83fp7MeZNluLzBPsoKlpzQ",
    label: "Feedback form",
  },
  {
    id: "1noZbOrQlQ0iY9Ygn9JU0vX8DJE7o2PcWnDXcZsx0a5U",
    label: "Registration form",
  },
  {
    id: "1dO8LguddwTP-L-vXFq748mZ7vJHPA54t",
    label: "Pre-event checklist",
  },
] as const;

/** Build an OAuth2 client authenticated with the user's access token. */
function oauthClient(accessToken: string) {
  const client = new google.auth.OAuth2();
  client.setCredentials({ access_token: accessToken });
  return client;
}

export function driveClient(accessToken: string) {
  return google.drive({ version: "v3", auth: oauthClient(accessToken) });
}

export function gmailClient(accessToken: string) {
  return google.gmail({ version: "v1", auth: oauthClient(accessToken) });
}

/** Send a pre-built, base64url-encoded raw MIME message as the authenticated user. */
export async function sendRawMessage(accessToken: string, raw: string) {
  const gmail = gmailClient(accessToken);
  await gmail.users.messages.send({ userId: "me", requestBody: { raw } });
}

/** Escape a value for use inside a Drive query string literal. */
export function escapeQuery(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/**
 * Resolve the Drive folder ID for the "Events" directory.
 * Prefers EVENTS_FOLDER_ID; otherwise searches by name (EVENTS_FOLDER_NAME, default "Events").
 */
export async function resolveEventsFolderId(accessToken: string): Promise<string> {
  if (process.env.EVENTS_FOLDER_ID) return process.env.EVENTS_FOLDER_ID;

  const drive = driveClient(accessToken);
  const name = process.env.EVENTS_FOLDER_NAME || "Events";
  const res = await drive.files.list({
    q: `name = '${escapeQuery(name)}' and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: "files(id, name)",
    spaces: "drive",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    pageSize: 10,
  });

  const folder = res.data.files?.[0];
  if (!folder?.id) {
    throw new DriveFolderError(
      `Could not find a Drive folder named "${name}". Create it or set EVENTS_FOLDER_ID.`,
      404,
    );
  }
  return folder.id;
}

export class DriveFolderError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function driveStatus(error: unknown): number | undefined {
  const { response, code } = (error ?? {}) as { code?: number | string; response?: { status?: number } };
  return response?.status ?? (typeof code === "number" ? code : undefined);
}

export async function getDriveFolder(accessToken: string, id: string, parentId?: string) {
  const drive = driveClient(accessToken);
  try {
    const { data } = await drive.files.get({
      fileId: id,
      fields: "id,name,mimeType,parents,trashed,driveId,modifiedTime,capabilities(canAddChildren,canListChildren)",
      supportsAllDrives: true,
    });
    if (
      !data.id ||
      data.trashed ||
      data.mimeType !== FOLDER_MIME ||
      (parentId && !data.parents?.includes(parentId))
    ) {
      throw new DriveFolderError("This folder is outside the configured Google Drive location or is unavailable.", 404);
    }
    return { ...data, id: data.id, name: data.name ?? "Event" };
  } catch (error) {
    const status = driveStatus(error);
    if (status === 401 || status === 403 || status === 404) {
      throw new DriveFolderError("Google Drive could not open this folder with your account.", status);
    }
    throw error;
  }
}

/** List a complete result set in My Drive or one shared drive. */
export async function listDriveFiles(
  drive: ReturnType<typeof driveClient>,
  { q, fields, driveId, orderBy }: {
    q: string;
    fields: string;
    driveId?: string | null;
    orderBy?: string;
  },
) {
  const files = [];
  let pageToken: string | undefined;
  do {
    const page = await drive.files.list({
      q,
      fields: `nextPageToken,incompleteSearch,files(${fields})`,
      spaces: "drive",
      corpora: driveId ? "drive" : "user",
      driveId: driveId ?? undefined,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 200,
      pageToken,
      orderBy,
    });
    if (page.data.incompleteSearch) throw new Error("Google Drive returned an incomplete folder listing.");
    files.push(...(page.data.files ?? []));
    pageToken = page.data.nextPageToken ?? undefined;
  } while (pageToken);
  return files;
}

export function listDriveChildren(
  drive: ReturnType<typeof driveClient>,
  parent: { id: string; driveId?: string | null },
  filter: string,
  fields: string,
) {
  return listDriveFiles(drive, {
    q: `'${escapeQuery(parent.id)}' in parents and trashed = false${filter ? ` and ${filter}` : ""}`,
    fields,
    driveId: parent.driveId,
  });
}

/** List the event subfolders inside the Events directory, sorted by name. */
export async function listEvents(accessToken: string) {
  const parent = await getDriveFolder(accessToken, await resolveEventsFolderId(accessToken));
  if (parent.capabilities?.canListChildren === false) {
    throw new DriveFolderError("Your Google account cannot list events in this folder.", 403);
  }
  const drive = driveClient(accessToken);
  const files = await listDriveChildren(drive, parent, `mimeType = '${FOLDER_MIME}'`, "id,name,modifiedTime");
  const events: EventFolder[] = files
    .flatMap((f) => f.id && f.name ? [{
      id: f.id,
      name: f.name,
      modifiedTime: f.modifiedTime ?? undefined,
    }] : [])
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { parent, events };
}

/** Create a new event subfolder inside the Events directory. */
export async function createEventFolder(
  accessToken: string,
  name: string,
  parentId: string,
): Promise<EventFolder> {
  const drive = driveClient(accessToken);
  const res = await drive.files.create({
    requestBody: {
      name,
      mimeType: FOLDER_MIME,
      parents: [parentId],
    },
    fields: "id, name, modifiedTime",
    supportsAllDrives: true,
  });
  return {
    id: res.data.id!,
    name: res.data.name ?? name,
    modifiedTime: res.data.modifiedTime ?? undefined,
  };
}

export interface TemplateCopyResult {
  copied: { label: string; id: string; name: string }[];
  failed: { label: string; error: string }[];
}

/**
 * Copy the standard event templates (feedback form, registration form,
 * pre-event checklist) into a newly created event folder.
 */
export async function copyEventTemplates(
  accessToken: string,
  folderId: string,
): Promise<TemplateCopyResult> {
  const drive = driveClient(accessToken);
  const copied: TemplateCopyResult["copied"] = [];
  const failed: TemplateCopyResult["failed"] = [];

  await Promise.all(
    EVENT_TEMPLATES.map(async (template) => {
      try {
        const meta = await drive.files.get({
          fileId: template.id,
          fields: "name",
          supportsAllDrives: true,
        });
        const res = await drive.files.copy({
          fileId: template.id,
          requestBody: {
            name: meta.data.name ?? template.label,
            parents: [folderId],
          },
          fields: "id, name",
          supportsAllDrives: true,
        });
        copied.push({
          label: template.label,
          id: res.data.id!,
          name: res.data.name ?? template.label,
        });
      } catch (err) {
        failed.push({
          label: template.label,
          error: err instanceof Error ? err.message : "Copy failed",
        });
      }
    }),
  );

  return { copied, failed };
}

/** Fetch the display name of a Drive file/folder by ID. */
export async function getFileName(
  accessToken: string,
  fileId: string,
): Promise<string | null> {
  const drive = driveClient(accessToken);
  try {
    const res = await drive.files.get({ fileId, fields: "name", supportsAllDrives: true });
    return res.data.name ?? null;
  } catch {
    return null;
  }
}

/** List the files inside a single event folder. */
export async function listEventFiles(
  accessToken: string,
  eventId: string,
): Promise<DriveFile[]> {
  const drive = driveClient(accessToken);
  const res = await drive.files.list({
    q: `'${escapeQuery(eventId)}' in parents and mimeType != '${FOLDER_MIME}' and trashed = false`,
    fields:
      "files(id, name, mimeType, shortcutDetails(targetId, targetMimeType))",
    orderBy: "name",
    spaces: "drive",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    pageSize: 200,
  });

  return (res.data.files ?? [])
    // Hide the organizer metadata JSON from the responses-file picker.
    .filter((f) => f.name !== EVENT_META_FILENAME)
    .map((f) => {
      const isShortcut = f.mimeType === SHORTCUT_MIME;
      const targetId = isShortcut
        ? f.shortcutDetails?.targetId ?? f.id!
        : f.id!;
      const mimeType = isShortcut
        ? f.shortcutDetails?.targetMimeType ?? f.mimeType!
        : f.mimeType!;
      return {
        id: targetId,
        name: f.name!,
        mimeType,
        isSpreadsheet: mimeType === SPREADSHEET_MIME,
        isForm: mimeType === FORM_MIME,
      };
    });
}

function looksLikeEmail(header: string) {
  return /e-?mail/i.test(header);
}

function looksLikeName(header: string) {
  const h = header.trim().toLowerCase();
  return h === "name" || h === "full name" || /\bname\b/.test(h);
}

/**
 * Read the first sheet of a spreadsheet as form responses.
 * Returns the raw rows plus a best-guess of the name/email columns.
 */
export async function readResponses(
  accessToken: string,
  spreadsheetId: string,
): Promise<ResponsesData> {
  const sheets = google.sheets({ version: "v4", auth: oauthClient(accessToken) });

  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const firstSheet = meta.data.sheets?.[0]?.properties?.title;
  if (!firstSheet) throw new Error("Spreadsheet has no sheets.");

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: firstSheet,
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "FORMATTED_STRING",
  });

  const values = (res.data.values ?? []) as unknown[][];
  if (values.length === 0) {
    return { headers: [], rows: [], detected: {} };
  }

  const headers = values[0].map((h) => String(h ?? "").trim());
  const rows = values.slice(1).map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, i) => {
      obj[header] = row[i] == null ? "" : String(row[i]).trim();
    });
    return obj;
  });

  const detected = {
    email: headers.find(looksLikeEmail),
    name: headers.find(looksLikeName),
  };

  return { headers, rows, detected };
}

/** Extract a Google Sheets spreadsheet ID from a full URL, or pass through a raw ID. */
function extractSpreadsheetId(urlOrId: string): string {
  const match = urlOrId.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : urlOrId.trim();
}

function looksLikeCellGroup(header: string) {
  const h = header.trim().toLowerCase();
  return h === "cg" || h === "cell group" || h.includes("cell group");
}

function looksLikeFullName(header: string) {
  const h = normalizeHeader(header);
  return h.includes("nama lengkap") || h.includes("full name");
}

function looksLikePreferredName(header: string) {
  const h = normalizeHeader(header);
  return (
    h.includes("nama pilihan") ||
    h.includes("preferred name") ||
    h.includes("nickname")
  );
}

function looksLikeBirthday(header: string, birthdayColumn: string) {
  const h = normalizeHeader(header);
  if (h === normalizeHeader(birthdayColumn)) return true;
  return h.includes("birthday") || h.includes("ulang tahun");
}

/**
 * Prefer an exact header match (so "Birthday" wins over "Birthday Month"),
 * then fall back to any birthday-like header.
 */
function findBirthdayColumn(headers: string[], birthdayColumn: string) {
  const target = normalizeHeader(birthdayColumn);
  const exact = headers.findIndex((h) => normalizeHeader(h) === target);
  if (exact !== -1) return exact;
  return headers.findIndex((h) => looksLikeBirthday(h, birthdayColumn));
}

/**
 * Pick the full-name column: prefer an explicit "Nama Lengkap"/"Full Name"
 * header, then fall back to any header containing the word "name" that isn't
 * the preferred-name column.
 */
function findNameColumn(headers: string[]) {
  const explicit = headers.findIndex(looksLikeFullName);
  if (explicit !== -1) return explicit;
  return headers.findIndex((header) => {
    const h = normalizeHeader(header);
    return /\bname\b/.test(h) && !looksLikePreferredName(header);
  });
}

/** Find the row containing both a name column and the birthday column. */
function findHeaderRow(rows: unknown[][], birthdayColumn: string) {
  const limit = Math.min(rows.length, 15);
  for (let i = 0; i < limit; i++) {
    const headers = rows[i].map((cell) => String(cell ?? "").trim());
    if (
      findNameColumn(headers) !== -1 &&
      findBirthdayColumn(headers, birthdayColumn) !== -1
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * The birthday column in each members sheet. Both hold the full date written
 * as month/day/year, e.g. "2/17/1997".
 */
const NEW_BIRTHDAY_COLUMN = "Ulang Tahun/ Birthday";
const OLD_BIRTHDAY_COLUMN = "Birthday";

/** Compare headers ignoring case and extra whitespace. */
function normalizeHeader(header: string) {
  return header.trim().replace(/\s+/g, " ").toLowerCase();
}

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * Parse a birthday cell written as month/day/year (e.g. "2/17/1997").
 * Returns null if the month/day can't be read.
 */
function parseMonthDay(raw: string): { day: number; month: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const valid = (month: number, day: number) => {
    if (!Number.isInteger(month) || month < 1 || month > 12) return null;
    if (!Number.isInteger(day) || day < 1 || day > DAYS_IN_MONTH[month - 1]) {
      return null;
    }
    return { day, month };
  };

  // ISO date, e.g. "1997-02-17" or "1997-02-17T00:00:00Z".
  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return valid(Number(iso[2]), Number(iso[3]));

  // Google Sheets date serial (days since 1899-12-30).
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed);
    if (serial > 0 && serial < 100000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
      return valid(d.getUTCMonth() + 1, d.getUTCDate());
    }
  }

  // Month/day/year, e.g. "2/17/1997".
  const parts = trimmed.split(/[^0-9]+/).filter(Boolean);
  if (parts.length < 2) return null;
  return valid(Number(parts[0]), Number(parts[1]));
}

/**
 * Find the first tab that has a name column and the birthday column (header
 * row may be below a title/blank row), then return {name, raw-birthday} pairs.
 */
async function readBirthdayRows(
  accessToken: string,
  configured: string,
  birthdayColumn: string,
): Promise<{ name: string; raw: string; cellGroup: string }[]> {
  const spreadsheetId = extractSpreadsheetId(configured);
  const sheets = google.sheets({ version: "v4", auth: oauthClient(accessToken) });

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties.title",
  });
  const titles = (meta.data.sheets ?? [])
    .map((sheet) => sheet.properties?.title)
    .filter((title): title is string => Boolean(title));
  if (titles.length === 0) throw new Error("Spreadsheet has no sheets.");

  let seenHeaders: string[] = [];
  for (const title of titles) {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${title.replace(/'/g, "''")}'`,
      // FORMATTED_VALUE keeps date cells readable (e.g. "2/17/1997") instead of
      // returning raw serial numbers; parseMonthDay also handles serials/ISO.
      valueRenderOption: "FORMATTED_VALUE",
    });

    const values = (res.data.values ?? []) as unknown[][];
    if (values.length === 0) continue;

    const headerRowIdx = findHeaderRow(values, birthdayColumn);
    if (headerRowIdx === -1) {
      seenHeaders = values[0].map((cell) => String(cell ?? "").trim());
      continue;
    }

    const headers = values[headerRowIdx].map((cell) => String(cell ?? "").trim());
    const nameIdx = findNameColumn(headers);
    const preferredNameIdx = headers.findIndex(looksLikePreferredName);
    const birthdayIdx = findBirthdayColumn(headers, birthdayColumn);
    const cellGroupIdx = headers.findIndex(looksLikeCellGroup);

    const rows: { name: string; raw: string; cellGroup: string }[] = [];
    for (const row of values.slice(headerRowIdx + 1)) {
      const fullName = String(row[nameIdx] ?? "").trim();
      const preferredName =
        preferredNameIdx !== -1 ? String(row[preferredNameIdx] ?? "").trim() : "";
      const name = preferredName || fullName;
      const raw = String(row[birthdayIdx] ?? "").trim();
      const cellGroup =
        cellGroupIdx !== -1 ? String(row[cellGroupIdx] ?? "").trim() : "";
      if (!name || !raw) continue;
      rows.push({ name, raw, cellGroup });
    }
    return rows;
  }

  throw new Error(
    `Could not find a tab with a name column and "${birthdayColumn}" column in sheet ${spreadsheetId}.` +
      (seenHeaders.length
        ? ` Columns seen: ${seenHeaders.join(", ")}`
        : ""),
  );
}

/**
 * Read the member sheets once and return birthdays for every requested month
 * (1-12), keyed by month, each with newMembers/oldMembers sorted by day:
 *   - newMembers: BIRTHDAY_SHEET_ID_NEW — "Ulang Tahun/ Birthday" column.
 *   - oldMembers: BIRTHDAY_SHEET_ID_OLD — "Birthday" column. Optional (legacy,
 *     to be removed later).
 */
export async function readBirthdaysForMonths(
  accessToken: string,
  months: number[],
): Promise<Record<number, MonthBirthdays>> {
  const newId = process.env.BIRTHDAY_SHEET_ID_NEW;
  if (!newId) {
    throw new Error(
      "BIRTHDAY_SHEET_ID_NEW is not set. Add the members sheet's URL or ID to your environment.",
    );
  }
  const oldId = process.env.BIRTHDAY_SHEET_ID_OLD;

  const [newRows, oldRows] = await Promise.all([
    readBirthdayRows(accessToken, newId, NEW_BIRTHDAY_COLUMN),
    oldId
      ? readBirthdayRows(accessToken, oldId, OLD_BIRTHDAY_COLUMN)
      : Promise.resolve([]),
  ]);

  const result: Record<number, MonthBirthdays> = {};
  const wanted = new Set(months);
  for (const month of months) {
    result[month] = { newMembers: [], oldMembers: [] };
  }

  const collect = (
    rows: { name: string; raw: string; cellGroup: string }[],
    key: keyof MonthBirthdays,
  ) => {
    for (const { name, raw, cellGroup } of rows) {
      const parsed = parseMonthDay(raw);
      if (!parsed || !wanted.has(parsed.month)) continue;
      result[parsed.month][key].push({
        name,
        day: parsed.day,
        month: parsed.month,
        raw,
        cellGroup,
      });
    }
  };

  collect(newRows, "newMembers");
  collect(oldRows, "oldMembers");

  for (const month of months) {
    result[month].newMembers.sort((a, b) => (a.day ?? 0) - (b.day ?? 0));
    result[month].oldMembers.sort((a, b) => (a.day ?? 0) - (b.day ?? 0));
  }

  return result;
}
