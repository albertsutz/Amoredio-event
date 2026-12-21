import { NextResponse } from "next/server";
import { auth } from "@/auth";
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
    const meta = await writeEventMeta(
      session.accessToken,
      id,
      body,
      session.user?.email ?? "",
    );
    return NextResponse.json({ meta });
  } catch (err) {
    return NextResponse.json(
      { error: driveWriteErrorMessage(err) },
      { status: 500 },
    );
  }
}
