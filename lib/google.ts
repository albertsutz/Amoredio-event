import { google } from "googleapis";
import type {
  BirthdayPerson,
  DriveFile,
  EventFolder,
  MonthBirthdays,
  ResponsesData,
} from "./types";

const SPREADSHEET_MIME = "application/vnd.google-apps.spreadsheet";
const FOLDER_MIME = "application/vnd.google-apps.folder";

/** Build an OAuth2 client authenticated with the user's access token. */
function oauthClient(accessToken: string) {
  const client = new google.auth.OAuth2();
  client.setCredentials({ access_token: accessToken });
  return client;
}

function driveClient(accessToken: string) {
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
function escapeQuery(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/**
 * Resolve the Drive folder ID for the "Events" directory.
 * Prefers EVENTS_FOLDER_ID; otherwise searches by name (EVENTS_FOLDER_NAME, default "Events").
 */
async function resolveEventsFolderId(accessToken: string): Promise<string> {
  if (process.env.EVENTS_FOLDER_ID) return process.env.EVENTS_FOLDER_ID;

  const drive = driveClient(accessToken);
  const name = process.env.EVENTS_FOLDER_NAME || "Events";
  const res = await drive.files.list({
    q: `name = '${escapeQuery(name)}' and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: "files(id, name)",
    spaces: "drive",
    pageSize: 10,
  });

  const folder = res.data.files?.[0];
  if (!folder?.id) {
    throw new Error(
      `Could not find a Drive folder named "${name}". Create it or set EVENTS_FOLDER_ID.`,
    );
  }
  return folder.id;
}

/** List the event subfolders inside the Events directory, newest first. */
export async function listEvents(accessToken: string): Promise<EventFolder[]> {
  const drive = driveClient(accessToken);
  const parentId = await resolveEventsFolderId(accessToken);

  const res = await drive.files.list({
    q: `'${parentId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    fields: "files(id, name, modifiedTime)",
    orderBy: "name",
    spaces: "drive",
    pageSize: 200,
  });

  return (res.data.files ?? [])
    .map((f) => ({
      id: f.id!,
      name: f.name!,
      modifiedTime: f.modifiedTime ?? undefined,
    }))
    // Drive's orderBy:"name" is byte-ordered (uppercase before lowercase);
    // re-sort locale-aware for a natural A→Z order.
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Fetch the display name of a Drive file/folder by ID. */
export async function getFileName(
  accessToken: string,
  fileId: string,
): Promise<string | null> {
  const drive = driveClient(accessToken);
  try {
    const res = await drive.files.get({ fileId, fields: "name" });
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
    fields: "files(id, name, mimeType)",
    orderBy: "name",
    spaces: "drive",
    pageSize: 200,
  });

  return (res.data.files ?? []).map((f) => ({
    id: f.id!,
    name: f.name!,
    mimeType: f.mimeType!,
    isSpreadsheet: f.mimeType === SPREADSHEET_MIME,
  }));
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

function looksLikeFullName(header: string) {
  const h = header.trim().toLowerCase();
  return h.includes("nama lengkap") || h.includes("full name") || looksLikeName(h);
}

function looksLikePreferredName(header: string) {
  const h = header.trim().toLowerCase();
  return h.includes("nama pilihan") || h.includes("preferred name") || h.includes("nickname");
}

function looksLikeCellGroup(header: string) {
  const h = header.trim().toLowerCase();
  return h === "cg" || h === "cell group" || h.includes("cell group");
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
  const parts = raw.split(/[^0-9]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const month = Number(parts[0]);
  const day = Number(parts[1]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > DAYS_IN_MONTH[month - 1]) return null;
  return { day, month };
}

/**
 * Read a sheet's first tab and return {name, raw-birthday} pairs, taking the
 * birthday from the column whose header is `birthdayColumn`.
 */
async function readBirthdayRows(
  accessToken: string,
  configured: string,
  birthdayColumn: string,
): Promise<{ name: string; raw: string; cellGroup: string }[]> {
  const spreadsheetId = extractSpreadsheetId(configured);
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
  if (values.length === 0) return [];

  const headers = values[0].map((h) => String(h ?? "").trim());
  const nameIdx = headers.findIndex(looksLikeFullName);
  const preferredNameIdx = headers.findIndex(looksLikePreferredName);
  const birthdayIdx = headers.findIndex(
    (h) => normalizeHeader(h) === normalizeHeader(birthdayColumn),
  );
  const cellGroupIdx = headers.findIndex(looksLikeCellGroup);

  if (nameIdx === -1) {
    throw new Error(`Could not find the name column in sheet ${spreadsheetId}.`);
  }
  if (birthdayIdx === -1) {
    throw new Error(
      `Could not find the "${birthdayColumn}" column in sheet ${spreadsheetId}.`,
    );
  }

  const rows: { name: string; raw: string; cellGroup: string }[] = [];
  for (const row of values.slice(1)) {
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

/** Everyone in one members sheet whose birthday falls in `month`, sorted by day. */
async function readSheetBirthdaysForMonth(
  accessToken: string,
  configured: string,
  birthdayColumn: string,
  month: number,
): Promise<BirthdayPerson[]> {
  const rows = await readBirthdayRows(accessToken, configured, birthdayColumn);
  const people: BirthdayPerson[] = [];
  for (const { name, raw, cellGroup } of rows) {
    const parsed = parseMonthDay(raw);
    if (!parsed || parsed.month !== month) continue;
    people.push({ name, day: parsed.day, month: parsed.month, raw, cellGroup });
  }
  return people.sort((a, b) => (a.day ?? 0) - (b.day ?? 0));
}

/**
 * Read the member sheets and return everyone whose birthday falls in the given
 * month (1-12), kept as two separate lists, each sorted by day:
 *   - newMembers: BIRTHDAY_SHEET_ID_NEW — "Ulang Tahun/ Birthday" column.
 *   - oldMembers: BIRTHDAY_SHEET_ID_OLD — "Birthday" column. Optional (legacy,
 *     to be removed later).
 * Both columns hold month/day/year dates, e.g. "2/17/1997".
 */
export async function readBirthdaysForMonth(
  accessToken: string,
  month: number,
): Promise<MonthBirthdays> {
  const newId = process.env.BIRTHDAY_SHEET_ID_NEW;
  if (!newId) {
    throw new Error(
      "BIRTHDAY_SHEET_ID_NEW is not set. Add the members sheet's URL or ID to your environment.",
    );
  }
  const oldId = process.env.BIRTHDAY_SHEET_ID_OLD;

  const [newMembers, oldMembers] = await Promise.all([
    readSheetBirthdaysForMonth(accessToken, newId, NEW_BIRTHDAY_COLUMN, month),
    oldId
      ? readSheetBirthdaysForMonth(accessToken, oldId, OLD_BIRTHDAY_COLUMN, month)
      : Promise.resolve([]),
  ]);

  return { newMembers, oldMembers };
}
