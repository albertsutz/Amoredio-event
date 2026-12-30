import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { databaseConfigured } from "@/lib/db";
import { refreshDashboard } from "@/lib/eventIndex";
import { DriveFolderError } from "@/lib/google";

export const maxDuration = 60;

export async function POST() {
  const session = await auth();
  if (!session?.accessToken || session.error) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!session.googleAccountId || !databaseConfigured()) {
    return NextResponse.json({ error: "The event index is unavailable for this session." }, { status: 503 });
  }

  try {
    const refreshed = await refreshDashboard(session.accessToken, session.googleAccountId);
    return NextResponse.json({ refreshed }, { status: refreshed ? 200 : 202 });
  } catch (error) {
    if (error instanceof DriveFolderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Could not refresh events from Drive." }, { status: 502 });
  }
}
