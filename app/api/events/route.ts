import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { databaseConfigured } from "@/lib/db";
import { copyEventTemplates, createEventFolder, resolveEventsFolderId } from "@/lib/google";
import { driveWriteErrorMessage, writeEventMeta } from "@/lib/eventMeta";
import { recordDashboardEvent } from "@/lib/eventIndex";
import { prepareReimbursementsFolder } from "@/lib/reimbursements";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.accessToken || session.error) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let name = "";
  try {
    const body = (await req.json()) as { name?: unknown };
    name = typeof body.name === "string" ? body.name.trim() : "";
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!name) {
    return NextResponse.json({ error: "Event name is required" }, { status: 400 });
  }
  if (name.length > 120) {
    return NextResponse.json(
      { error: "Event name must be 120 characters or fewer" },
      { status: 400 },
    );
  }

  try {
    const rootId = await resolveEventsFolderId(session.accessToken);
    const event = await createEventFolder(session.accessToken, name, rootId);
    const [templates, receiptFolderPending] = await Promise.all([
      copyEventTemplates(session.accessToken, event.id),
      databaseConfigured()
        ? prepareReimbursementsFolder(session.accessToken, event).then(() => false, () => true)
        : false,
    ]);
    const meta = await writeEventMeta(
      session.accessToken,
      event.id,
      { status: "planning" },
      session.user?.email ?? "",
    );
    const indexPending = await recordDashboardEvent(session.googleAccountId, rootId, event, meta).then(
      () => false,
      () => true,
    );
    return NextResponse.json(
      { event, copied: templates.copied, failed: templates.failed, indexPending, receiptFolderPending },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: driveWriteErrorMessage(err) },
      { status: 500 },
    );
  }
}
