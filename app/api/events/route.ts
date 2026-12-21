import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { copyEventTemplates, createEventFolder } from "@/lib/google";
import { driveWriteErrorMessage, writeEventMeta } from "@/lib/eventMeta";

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
    const event = await createEventFolder(session.accessToken, name);
    const templates = await copyEventTemplates(session.accessToken, event.id);
    await writeEventMeta(
      session.accessToken,
      event.id,
      { status: "planning" },
      session.user?.email ?? "",
    );
    return NextResponse.json(
      { event, copied: templates.copied, failed: templates.failed },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: driveWriteErrorMessage(err) },
      { status: 500 },
    );
  }
}
