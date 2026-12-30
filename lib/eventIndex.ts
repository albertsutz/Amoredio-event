import "server-only";

import { after } from "next/server";
import { database, databaseConfigured } from "./db";
import { defaultEventMeta, downloadEventMeta, listEventMetaSources } from "./eventMeta";
import { DriveFolderError, driveStatus, listEvents } from "./google";
import type { EventCardData, EventFolder, EventMeta } from "./types";

const REFRESH_AGE_MS = 10 * 60 * 1000;
const MAX_SNAPSHOT_AGE_MS = 30 * 60 * 1000;

type IndexScope = { accountId: string; key: string };
type IndexedEvent = EventCardData & {
  source?: { id: string; version: string };
};
type IndexRow = {
  root_id: string | null;
  events: IndexedEvent[] | null;
  synced_at: Date | string | null;
  sync_failed: boolean;
};

function indexScope(accountId?: string): IndexScope | null {
  if (!accountId || !databaseConfigured()) return null;

  const key = process.env.EVENTS_FOLDER_ID
    ? `id:${process.env.EVENTS_FOLDER_ID}`
    : `name:${process.env.EVENTS_FOLDER_NAME || "Events"}`;
  return { accountId, key };
}

function eventSummary(event: EventFolder, meta: EventCardData["meta"]): EventCardData {
  const { date, startTime, description, venue, organizingCg, status, updatedAt } = meta;
  return {
    id: event.id,
    name: event.name,
    modifiedTime: event.modifiedTime,
    meta: { date, startTime, description, venue, organizingCg, status, updatedAt },
  };
}

async function readDriveEvents(
  accessToken: string,
  previous?: Pick<IndexRow, "root_id" | "events">,
) {
  const { parent, events } = await listEvents(accessToken);
  const sources = await listEventMetaSources(accessToken, events.map(({ id }) => id), parent.driveId);
  const cached = new Map((previous?.root_id === parent.id ? previous.events ?? [] : [])
    .map((event) => [event.id, event]));
  const cards: IndexedEvent[] = [];

  const downloadConcurrency = 8;
  for (let offset = 0; offset < events.length; offset += downloadConcurrency) {
    const batch = events.slice(offset, offset + downloadConcurrency);
    const summaries = await Promise.all(batch.map(async (event): Promise<IndexedEvent> => {
      const source = sources.get(event.id);
      if (!source) return eventSummary(event, defaultEventMeta());

      const indexed = cached.get(event.id);
      const version = source.version && source.canDownload
        ? { id: source.id, version: source.version }
        : undefined;
      if (version && indexed?.source?.id === version.id && indexed.source.version === version.version) {
        return { ...eventSummary(event, indexed.meta), source: version };
      }

      try {
        const meta = await downloadEventMeta(accessToken, source.id);
        return { ...eventSummary(event, meta), source: version };
      } catch (error) {
        if (previous) throw error;
        return eventSummary(event, defaultEventMeta());
      }
    }));
    cards.push(...summaries);
  }
  return { rootId: parent.id, cards };
}

async function readIndex(scope: IndexScope): Promise<IndexRow | undefined> {
  const sql = database();
  const rows = await sql`
    select root_id, events, synced_at, retry_after is not null as sync_failed
    from event_dashboard_index
    where account_id = ${scope.accountId} and scope_key = ${scope.key}
  `;
  return rows[0] as IndexRow | undefined;
}

async function refreshIndex(scope: IndexScope, accessToken: string, force = false) {
  const sql = database();
  const refreshId = crypto.randomUUID();
  const claimed = await sql`
    insert into event_dashboard_index (account_id, scope_key, refresh_id, refresh_until)
    values (${scope.accountId}, ${scope.key}, ${refreshId}, now() + interval '90 seconds')
    on conflict (account_id, scope_key) do update
      set refresh_id = excluded.refresh_id, refresh_until = excluded.refresh_until
      where (event_dashboard_index.refresh_until is null or event_dashboard_index.refresh_until <= now())
        and (${force} or event_dashboard_index.retry_after is null or event_dashboard_index.retry_after <= now())
        and (${force} or event_dashboard_index.synced_at is null or event_dashboard_index.synced_at <= now() - interval '10 minutes')
    returning root_id, events
  `;
  if (!claimed.length) return null;

  let scan: Awaited<ReturnType<typeof readDriveEvents>>;
  try {
    scan = await readDriveEvents(accessToken, claimed[0] as Pick<IndexRow, "root_id" | "events">);
  } catch (error) {
    const lostAccess = error instanceof DriveFolderError ||
      [401, 403, 404].includes(driveStatus(error) ?? 0);
    await sql`
      update event_dashboard_index
      set refresh_id = null, refresh_until = null, retry_after = now() + interval '30 seconds',
          events = case when ${lostAccess} then null else events end,
          synced_at = case when ${lostAccess} then null else synced_at end
      where account_id = ${scope.accountId} and scope_key = ${scope.key} and refresh_id = ${refreshId}
    `.catch(() => {});
    throw error;
  }

  const published = await sql`
    update event_dashboard_index
    set root_id = ${scan.rootId}, events = ${JSON.stringify(scan.cards)}::jsonb, synced_at = now(),
        refresh_id = null, refresh_until = null, retry_after = null
    where account_id = ${scope.accountId} and scope_key = ${scope.key} and refresh_id = ${refreshId}
    returning root_id, events, synced_at, false as sync_failed
  `;
  return (published[0] as IndexRow | undefined) ?? null;
}

export async function refreshDashboard(accessToken: string, accountId?: string) {
  const scope = indexScope(accountId);
  if (!scope) return false;
  return Boolean(await refreshIndex(scope, accessToken, true));
}

type DashboardData = {
  cards: EventCardData[];
  indexed: boolean;
  syncedAt?: string;
  refreshing?: boolean;
  notice?: string;
};

function indexedDashboard(snapshot: IndexRow): DashboardData {
  return {
    cards: (snapshot.events ?? [])
      .map((event) => eventSummary(event, event.meta))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    indexed: true,
    syncedAt: snapshot.synced_at ? new Date(snapshot.synced_at).toISOString() : undefined,
    notice: snapshot.sync_failed ? "Drive refresh failed. Showing the last successful sync." : undefined,
  };
}

export async function loadDashboard(accessToken: string, accountId?: string): Promise<DashboardData> {
  const scope = indexScope(accountId);
  if (!scope) return { cards: (await readDriveEvents(accessToken)).cards, indexed: false };

  const snapshot = await readIndex(scope).catch(() => null);
  if (snapshot === null) {
    return {
      cards: (await readDriveEvents(accessToken)).cards,
      indexed: true,
      notice: "The event index is unavailable. Showing events directly from Drive.",
    };
  }

  const age = snapshot?.synced_at
    ? Date.now() - new Date(snapshot.synced_at).getTime()
    : Infinity;
  if (snapshot?.events && age < MAX_SNAPSHOT_AGE_MS) {
    if (age >= REFRESH_AGE_MS) {
      after(async () => {
        try {
          await refreshIndex(scope, accessToken);
        } catch {
          // A future visit or an explicit refresh can retry.
        }
      });
    }
    return indexedDashboard(snapshot);
  }

  const result = await refreshIndex(scope, accessToken);
  if (result) return indexedDashboard(result);

  const current = await readIndex(scope);
  if (current?.events && current.synced_at &&
      Date.now() - new Date(current.synced_at).getTime() < MAX_SNAPSHOT_AGE_MS) {
    return indexedDashboard(current);
  }
  if (current?.sync_failed) {
    return {
      cards: (await readDriveEvents(accessToken)).cards,
      indexed: true,
      notice: "The event index is waiting to retry. Showing events directly from Drive.",
    };
  }
  return { cards: [], indexed: true, refreshing: true };
}

/** Update only the acting organizer's snapshot after Drive has confirmed its write. */
export async function recordDashboardEvent(
  accountId: string | undefined,
  rootId: string,
  event: EventFolder,
  meta: EventMeta,
) {
  const scope = indexScope(accountId);
  if (!scope) return;
  const card = eventSummary(event, meta);
  const sql = database();
  await sql`
    update event_dashboard_index
    set events = case when events is null then null else
      coalesce((
        select jsonb_agg(item) from jsonb_array_elements(events) as event(item)
        where item->>'id' <> ${card.id}
      ), '[]'::jsonb) || jsonb_build_array(${JSON.stringify(card)}::jsonb)
      end,
      refresh_id = null, refresh_until = null
    where account_id = ${scope.accountId} and scope_key = ${scope.key}
      and (root_id is null or root_id = ${rootId})
      and not exists (
        select 1 from jsonb_array_elements(events) as event(item)
        where item->>'id' = ${card.id} and item->'meta'->>'updatedAt' > ${card.meta.updatedAt}
      )
  `;
}
