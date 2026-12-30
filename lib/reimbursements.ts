import "server-only";

import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { database } from "./db";
import { readEventMeta } from "./eventMeta";
import { driveClient, driveStatus, FOLDER_MIME, getDriveFolder, listDriveChildren } from "./google";
import { isTemporaryExpenseId, MAX_RECEIPT_BYTES } from "./receiptConfig";
import type { EventReceipts, ReceiptFile } from "./types";

const FOLDER_NAME = "Reimbursements";
const UPLOAD_ID_PROPERTY = "amoredioReceiptUploadId";
const FILE_FIELDS = "id,name,parents,trashed,appProperties,sha256Checksum,size,mimeType,capabilities(canTrash)";
const MAX_MULTIPART_BYTES = 4_500_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Drive = ReturnType<typeof driveClient>;
type DriveFolder = { id: string; driveId?: string | null };
type FolderBinding = { drive_folder_id: string; confirmed: boolean };
type ReceiptRecord = {
  upload_id: string;
  expense_id: string;
  drive_file_id: string;
  uploader_id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  content_sha256: string;
  uploaded_at: Date | null;
};
type ReceiptUpload = {
  uploadId: string;
  expenseId: string;
  filename: string;
  contentType: string;
  bytes: Buffer;
};

export class ReceiptError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
const fileUrl = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;

async function reserveDriveId(drive: Drive) {
  const { data } = await drive.files.generateIds({ count: 1, space: "drive", type: "files" });
  const id = data.ids?.[0];
  if (!id) throw new Error("Drive could not reserve a file ID.");
  return id;
}

async function receiptFolder(accessToken: string, event: DriveFolder, create: boolean) {
  const sql = database();
  const drive = driveClient(accessToken);
  const rows = await sql`
    select drive_folder_id, confirmed from reimbursement_folders where event_id = ${event.id}
  `;
  let binding = rows[0] as FolderBinding | undefined;

  if (!binding) {
    const folders = await listDriveChildren(
      drive,
      event,
      `mimeType = '${FOLDER_MIME}' and name = '${FOLDER_NAME}'`,
      "id",
    );
    if (folders.length > 1) {
      throw new ReceiptError("There are multiple Reimbursements folders for this event. Keep one with that name and try again.", 409);
    }
    const existingId = folders[0]?.id;
    if (!create) return existingId ? getDriveFolder(accessToken, existingId, event.id) : null;

    const folderId = existingId ?? await reserveDriveId(drive);
    const saved = await sql`
      insert into reimbursement_folders (event_id, drive_folder_id, confirmed)
      values (${event.id}, ${folderId}, ${!!existingId})
      on conflict (event_id) do update set event_id = excluded.event_id
      returning drive_folder_id, confirmed
    `;
    binding = saved[0] as FolderBinding;
  }

  if (!binding.confirmed && create) {
    try {
      await drive.files.create({
        supportsAllDrives: true,
        requestBody: {
          id: binding.drive_folder_id,
          name: FOLDER_NAME,
          mimeType: FOLDER_MIME,
          parents: [event.id],
        },
        fields: "id",
      });
    } catch (error) {
      if (driveStatus(error) !== 409) throw error;
    }
  }

  try {
    const folder = await getDriveFolder(accessToken, binding.drive_folder_id, event.id);
    if (!binding.confirmed && create) {
      await sql`
        update reimbursement_folders set confirmed = true
        where event_id = ${event.id} and drive_folder_id = ${folder.id}
      `;
    }
    return folder;
  } catch (error) {
    if (!binding.confirmed && !create && (error as { status?: number }).status === 404) return null;
    throw error;
  }
}

export async function prepareReimbursementsFolder(accessToken: string, event: DriveFolder) {
  await receiptFolder(accessToken, event, true);
}

export async function listReceipts(
  accessToken: string,
  event: Awaited<ReturnType<typeof getDriveFolder>>,
): Promise<EventReceipts> {
  const folder = await receiptFolder(accessToken, event, false);
  if (!folder) {
    return { folderUrl: null, canUpload: event.capabilities?.canAddChildren === true, receipts: [] };
  }
  if (folder.capabilities?.canListChildren !== true) {
    throw new ReceiptError("Your Google account cannot open the Reimbursements folder.", 403);
  }
  const drive = driveClient(accessToken);
  const sql = database();
  const [rows, files] = await Promise.all([
    sql`
      select upload_id, expense_id, drive_file_id, filename, uploaded_at
      from reimbursement_receipts where event_id = ${event.id} order by created_at
    `,
    listDriveChildren(drive, folder, "", "id,name,appProperties,capabilities(canTrash)"),
  ]);
  const visible = new Map(files.map((file) => [file.id, file]));
  const receipts = (rows as ReceiptRecord[]).flatMap((row) => {
    const file = visible.get(row.drive_file_id);
    if (!file || file.appProperties?.[UPLOAD_ID_PROPERTY] !== row.upload_id) return [];
    return [{
      id: row.upload_id,
      expenseId: row.expense_id,
      filename: file.name ?? row.filename,
      driveUrl: fileUrl(row.drive_file_id),
      canRemove: file.capabilities?.canTrash === true,
    }];
  });
  return {
    folderUrl: folderUrl(folder.id),
    canUpload: folder.capabilities?.canAddChildren === true,
    receipts,
  };
}

function detectReceiptType(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return { contentType: "image/jpeg", extension: "jpg", suffix: /\.jpe?g$/i };
  }
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { contentType: "image/png", extension: "png", suffix: /\.png$/i };
  }
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return { contentType: "image/webp", extension: "webp", suffix: /\.webp$/i };
  }
  if (bytes.toString("ascii", 0, 5) === "%PDF-") {
    return { contentType: "application/pdf", extension: "pdf", suffix: /\.pdf$/i };
  }
  throw new ReceiptError("Choose a JPEG, PNG, WebP, or PDF receipt.", 415);
}

export async function parseReceiptUpload(request: Request): Promise<ReceiptUpload> {
  const type = request.headers.get("content-type") ?? "";
  if (!request.body || !/^multipart\/form-data\b/i.test(type)) {
    throw new ReceiptError("Choose a receipt to upload.", 400);
  }
  const sizeError = new ReceiptError("Receipts must be 4 MB or smaller.", 413);
  if (Number(request.headers.get("content-length")) > MAX_MULTIPART_BYTES) throw sizeError;

  let received = 0;
  const limited = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > MAX_MULTIPART_BYTES) throw sizeError;
      controller.enqueue(chunk);
    },
  }));
  let form: FormData;
  try {
    form = await new Response(limited, { headers: { "content-type": type } }).formData();
  } catch (error) {
    if (received > MAX_MULTIPART_BYTES) throw sizeError;
    if (error instanceof ReceiptError) throw error;
    throw new ReceiptError("The receipt upload could not be read.", 400);
  }

  const uploadId = form.get("uploadId");
  const expenseId = form.get("expenseId");
  const file = form.get("file");
  if (typeof uploadId !== "string" || !UUID.test(uploadId) ||
      typeof expenseId !== "string" || !expenseId || expenseId.length > 64 ||
      !(file instanceof File) || file.size === 0) {
    throw new ReceiptError("Choose a file and a saved expense.", 400);
  }
  if (file.size > MAX_RECEIPT_BYTES) throw sizeError;
  const bytes = Buffer.from(await file.arrayBuffer());
  const { contentType, extension, suffix } = detectReceiptType(bytes);
  const name = file.name.replace(/[\\/]/g, "_").trim().slice(0, 170) || "Receipt";
  const filename = suffix.test(name) ? name : `${name}.${extension}`;
  return { uploadId: uploadId.toLowerCase(), expenseId, filename, contentType, bytes };
}

export async function uploadReceipt(
  accessToken: string,
  accountId: string,
  event: Awaited<ReturnType<typeof getDriveFolder>>,
  input: ReceiptUpload,
): Promise<{ folderUrl: string; receipt: ReceiptFile }> {
  const meta = await readEventMeta(accessToken, event.id);
  if (isTemporaryExpenseId(input.expenseId) ||
      !meta.budget.expenses.some((expense) => expense.id === input.expenseId)) {
    throw new ReceiptError("Save the expense before attaching a receipt.", 409);
  }

  const folder = await receiptFolder(accessToken, event, true);
  if (!folder || folder.capabilities?.canAddChildren !== true) {
    throw new ReceiptError("Your Google account cannot upload to the Reimbursements folder.", 403);
  }

  const drive = driveClient(accessToken);
  const sql = database();
  const checksum = createHash("sha256").update(input.bytes).digest("hex");
  const existing = await sql`
    select * from reimbursement_receipts where event_id = ${event.id} and upload_id = ${input.uploadId}
  `;
  let row = existing[0] as ReceiptRecord | undefined;
  if (!row) {
    const driveId = await reserveDriveId(drive);
    const saved = await sql`
      insert into reimbursement_receipts
        (event_id, upload_id, expense_id, drive_file_id, uploader_id, filename, content_type, size_bytes, content_sha256)
      values
        (${event.id}, ${input.uploadId}, ${input.expenseId}, ${driveId}, ${accountId},
          ${input.filename}, ${input.contentType}, ${input.bytes.length}, ${checksum})
      on conflict (event_id, upload_id) do update set upload_id = excluded.upload_id
      returning *
    `;
    row = saved[0] as ReceiptRecord;
  }

  if (row.uploader_id !== accountId || row.expense_id !== input.expenseId || row.content_sha256 !== checksum) {
    throw new ReceiptError("This upload belongs to a different receipt. Choose the file again.", 409);
  }

  const getFile = () => drive.files.get({
    fileId: row.drive_file_id,
    supportsAllDrives: true,
    fields: FILE_FIELDS,
  });
  const { data } = row.uploaded_at ? await getFile() : await drive.files.create({
    supportsAllDrives: true,
    requestBody: {
      id: row.drive_file_id,
      name: row.filename,
      mimeType: row.content_type,
      parents: [folder.id],
      appProperties: { [UPLOAD_ID_PROPERTY]: row.upload_id },
    },
    media: { mimeType: row.content_type, body: Readable.from(input.bytes) },
    fields: FILE_FIELDS,
  }).catch((error: unknown) => {
    if (driveStatus(error) !== 409) throw error;
    return getFile();
  });
  if (data.trashed || !data.parents?.includes(folder.id) ||
      data.appProperties?.[UPLOAD_ID_PROPERTY] !== row.upload_id ||
      Number(data.size) !== row.size_bytes || data.mimeType !== row.content_type ||
      (data.sha256Checksum && data.sha256Checksum !== row.content_sha256)) {
    throw new ReceiptError("Drive could not verify this receipt in the event folder.", 409);
  }

  if (!row.uploaded_at) {
    await sql`
      update reimbursement_receipts set uploaded_at = coalesce(uploaded_at, now())
      where event_id = ${event.id} and upload_id = ${row.upload_id}
    `;
  }

  return {
    folderUrl: folderUrl(folder.id),
    receipt: {
      id: row.upload_id,
      expenseId: row.expense_id,
      filename: data.name ?? row.filename,
      driveUrl: fileUrl(row.drive_file_id),
      canRemove: data.capabilities?.canTrash === true,
    },
  };
}

/** Trash the Drive original and retain the upload ID for retries and restores. */
export async function removeReceipt(accessToken: string, event: DriveFolder, id: string) {
  if (!UUID.test(id)) throw new ReceiptError("Choose a receipt to remove.", 400);

  const receiptId = id.toLowerCase();
  const sql = database();
  const [folder, rows] = await Promise.all([
    receiptFolder(accessToken, event, false),
    sql`
      select drive_file_id from reimbursement_receipts
      where event_id = ${event.id} and upload_id = ${receiptId}
    `,
  ]);
  const fileId = rows[0]?.drive_file_id as string | undefined;
  if (!folder || !fileId) throw new ReceiptError("This receipt is unavailable.", 404);

  const drive = driveClient(accessToken);
  const { data } = await drive.files.get({
    fileId,
    fields: "parents,trashed,appProperties,capabilities(canTrash)",
    supportsAllDrives: true,
  });
  if (!data.parents?.includes(folder.id) || data.appProperties?.[UPLOAD_ID_PROPERTY] !== receiptId) {
    throw new ReceiptError("This receipt is unavailable in the event folder.", 404);
  }
  if (data.trashed) return;
  if (data.capabilities?.canTrash !== true) {
    throw new ReceiptError("Your Google account cannot remove this receipt.", 403);
  }
  await drive.files.update({ fileId, supportsAllDrives: true, requestBody: { trashed: true } });
}
