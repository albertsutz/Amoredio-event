"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";
import { RefreshIcon } from "./icons";

export default function DashboardRefresh({
  syncedAt,
  refreshing,
  notice,
}: {
  syncedAt?: string;
  refreshing?: boolean;
  notice?: string;
}) {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!refreshing) return;
    const poll = window.setInterval(() => router.refresh(), 3000);
    const timeout = window.setTimeout(() => window.clearInterval(poll), 90000);
    return () => {
      window.clearInterval(poll);
      window.clearTimeout(timeout);
    };
  }, [refreshing, router]);

  async function refresh() {
    setWorking(true);
    setMessage("");
    try {
      const response = await fetch("/api/events/refresh", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage(result.refreshed ? "Events refreshed." : "A refresh is already running.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not refresh events.");
      router.refresh();
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <p role="status" className="text-sm text-muted">
        {message || notice || (refreshing ? "Loading events from Drive…" :
          syncedAt ? `Last synced ${formatDateTime(syncedAt)}` : "")}
      </p>
      <button type="button" className="secondary-button" onClick={refresh} disabled={working}>
        <RefreshIcon className={`size-4 ${working ? "animate-spin" : ""}`} />
        {working ? "Refreshing…" : "Refresh from Drive"}
      </button>
    </div>
  );
}
