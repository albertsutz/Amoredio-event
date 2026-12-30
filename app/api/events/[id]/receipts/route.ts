import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { databaseConfigured } from "@/lib/db";
import { DriveFolderError, driveStatus, getDriveFolder, resolveEventsFolderId } from "@/lib/google";
import { listReceipts, parseReceiptUpload, ReceiptError, removeReceipt, uploadReceipt } from "@/lib/reimbursements";

export const maxDuration = 30;
const privateHeaders = { "Cache-Control": "private, no-store" };

type Context = { params: Promise<{ id: string }> };

async function organizer() {
  const session = await auth();
  if (!session?.accessToken || session.error) {
    throw new ReceiptError("Sign in to use receipts.", 401);
  }
  if (!session.googleAccountId) {
    throw new ReceiptError("Sign out and sign in again to use receipts.", 401);
  }
  if (!databaseConfigured()) {
    throw new ReceiptError("Receipt storage is unavailable.", 503);
  }
  return { accessToken: session.accessToken, accountId: session.googleAccountId };
}

async function authorizedEvent(accessToken: string, id: string) {
  const rootId = await resolveEventsFolderId(accessToken);
  return getDriveFolder(accessToken, id, rootId);
}

function errorResponse(error: unknown) {
  if (error instanceof ReceiptError || error instanceof DriveFolderError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const status = driveStatus(error);
  if (status === 401 || status === 403 || status === 404) {
    return NextResponse.json({ error: "Google Drive could not access the receipt folder or file with your account." }, { status });
  }
  return NextResponse.json({ error: "Could not complete the receipt request. Try again." }, { status: 502 });
}

export async function GET(_request: Request, { params }: Context) {
  try {
    const { accessToken } = await organizer();
    const { id } = await params;
    const event = await authorizedEvent(accessToken, id);
    return NextResponse.json(await listReceipts(accessToken, event), { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const { accessToken, accountId } = await organizer();
    const input = await parseReceiptUpload(request);
    const { id } = await params;
    const event = await authorizedEvent(accessToken, id);
    const uploaded = await uploadReceipt(accessToken, accountId, event, input);
    return NextResponse.json(uploaded, { status: 201, headers: privateHeaders });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const { accessToken } = await organizer();
    const { id } = await params;
    const receiptId = new URL(request.url).searchParams.get("receiptId");
    if (!receiptId) throw new ReceiptError("Choose a receipt to remove.", 400);
    const event = await authorizedEvent(accessToken, id);
    await removeReceipt(accessToken, event, receiptId);
    return new NextResponse(null, { status: 204, headers: privateHeaders });
  } catch (error) {
    return errorResponse(error);
  }
}
