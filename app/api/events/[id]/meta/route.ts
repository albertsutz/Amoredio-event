import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { databaseConfigured } from "@/lib/db";
import { recordDashboardEvent } from "@/lib/eventIndex";
import { DriveFolderError, getDriveFolder, resolveEventsFolderId } from "@/lib/google";
import {
  driveWriteErrorMessage,
  readEventMeta,
  writeEventMeta,
} from "@/lib/eventMeta";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.accessToken || session.error) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    const meta = await readEventMeta(session.accessToken, id);
    return NextResponse.json({ meta });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to read event details";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.accessToken || session.error) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    const body = await req.json();
    const rootId = session.googleAccountId && databaseConfigured()
      ? await resolveEventsFolderId(session.accessToken)
      : undefined;
    const event = rootId ? await getDriveFolder(session.accessToken, id, rootId) : undefined;
    const meta = await writeEventMeta(
      session.accessToken,
      id,
      body,
      session.user?.email ?? "",
    );
    const indexPending = event && rootId
      ? await recordDashboardEvent(session.googleAccountId, rootId, {
        id: event.id,
        name: event.name,
        modifiedTime: event.modifiedTime ?? undefined,
      }, meta).then(() => false, () => true)
      : false;
    return NextResponse.json({ meta, indexPending });
  } catch (err) {
    return NextResponse.json(
      { error: driveWriteErrorMessage(err) },
      { status: err instanceof DriveFolderError ? err.status : 500 },
    );
  }
}
