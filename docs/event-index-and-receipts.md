# Event index and reimbursement receipts

## Storage model

Neon Postgres holds dashboard summaries and receipt records. Drive holds event metadata, budgets, and the original receipt and invoice files in each event's **Reimbursements** folder. Google Sheets remains the registration source. Follow the [setup steps](setup-and-deployment.md#enable-neon-and-receipt-uploads) to enable both features.

Keep `amoredio-event.json` in Drive under the current storage model. It is the source for the full event details, organizer notes, and expenses. The Neon dashboard index is rebuildable and a warm dashboard already avoids reading these files.

Revisit this decision if event editing becomes slow or concurrent budget edits become common. A migration should store event details and expenses in structured Neon tables keyed by Drive folder and expense IDs, so updates can target individual expenses. Verify the backfill and preserve Drive-based access checks before moving writes to Neon. Keep the old JSON as a read-only export and original receipt files in Drive.

Vercel connects new projects to Postgres through Marketplace integrations. Neon has a free plan and offers Postgres in Singapore. Place the Vercel functions and database in the same region where available. Measure the first request after inactivity separately because Neon Free suspends idle compute. [Vercel Postgres integrations](https://vercel.com/docs/postgres) · [Neon Marketplace listing](https://vercel.com/marketplace/neon) · [Neon regions](https://neon.com/docs/introduction/regions) · [Neon plans](https://neon.com/docs/introduction/plans) · [Vercel function regions](https://vercel.com/docs/functions/configuring-functions/region)

## Reduce Drive calls

The original [Events dashboard](../app/page.tsx) looked up and downloaded each event's JSON separately. A warm dashboard now uses one Postgres query. When refreshing, [the metadata reader](../lib/eventMeta.ts) finds files in batches of up to 40 event folders. It reuses summaries when the same file ID and Drive version are still visible to the organizer with download permission. For 21 events under a configured root ID and an unchanged index, a refresh makes three Drive calls when the results fit on single pages. New or changed metadata files add one download each.

| Action | Data path |
| --- | --- |
| Open the Events dashboard | Query the authorized organizer's index in Postgres. Store event folder ID, name, status, date and time, venue, organizing CG, the description used by cards and search, and source revision and sync time. Aim for zero Drive requests on a warm dashboard render. |
| Open an event | The event workspace reads its details, budget, and file list live from Drive. Loading the file picker on demand remains a follow-up. |
| Create an event or save details | Write to Drive first and update the corresponding index row from the successful response. If the index update fails, report that Drive saved successfully and let the next authorized refresh repair the stale index. |
| Edit or rename something directly in Drive | Use **Refresh from Drive**, or let a visit after ten minutes trigger a background refresh. On a visit after thirty minutes, request fresh data before showing the list. If external edits become frequent, consider the Drive Changes API. [Retrieve Drive changes](https://developers.google.com/workspace/drive/api/guides/manage-changes) |
| Load recipients or use birthdays | Continue to read Sheets when those workflows need live data. Keep registration rows, member birthdays, Google tokens, and receipt bytes out of the event index. |

With the current per-organizer Google sign-in, scope the initial index by Google account and Events root. Check app membership on each request and keep Drive's permission checks on writes, receipt opens, and other sensitive actions. Expire entries after the agreed window, clear them on a confirmed access revocation, and skip cached entries when authorization is uncertain. Introduce a shared index only after the app has an explicit membership policy for the shared Events folder.

One refresh can publish per account and root at a time. If an organizer edits an event during a scan, the Drive write updates the dashboard row and invalidates that scan's lease. A complete paginated scan replaces the previous snapshot. A transient failure retains the last successfully loaded list within the thirty-minute window, and a confirmed access error clears it. Measure median and 95th-percentile time to the first usable dashboard on cold and warm visits, plus Drive call counts, before expanding the index.

## Attach receipts in the budget

**Add receipt** is available while entering a new expense. The file picker accepts JPEG, PNG, WebP, and PDF. **Save budget & upload** saves the expense to Drive and then uploads the selected receipts. If an upload fails after the budget saves, **Retry receipts** uses the same upload ID without rewriting the budget. Receipts added to already saved expenses upload immediately. After success, the filename links to the file in Drive. **Open reimbursements folder** links to the event's folder.

**Remove** moves the original file to the Drive Bin for organizers whose Google account can trash it. The app retains the upload record so an interrupted retry cannot recreate a removed receipt and a Drive restore can bring back its link.

The Drive layout stays predictable.

```text
Events/
  <Event name>/
    amoredio-event.json
    Reimbursements/
      <receipt or invoice>
```

1. **Resolve the folder.** Create **Reimbursements** as part of new event setup and create it on first use for older events. Persist the folder ID. If multiple folders share that name, ask the organizer to keep one named Reimbursements. Concurrent uploads bind to the same reserved folder ID. [Create and populate Drive folders](https://developers.google.com/workspace/drive/api/guides/folder)
2. **Authorize the upload.** On the server, verify that the organizer can attach receipts to the selected event and expense. Check Drive folder permissions too. Use limited access for the Reimbursements folder when event participants or other non-finance users can open the parent folder. Confirm the accounts or groups entitled to open receipts before rollout. [Drive folders with limited access](https://developers.google.com/workspace/drive/api/guides/limited-expansive-access)
3. **Send the file to Drive.** For a first release on Vercel, accept one JPEG, PNG, WebP, or PDF per multipart request. Validate file size and type on the server. Set a 4 MB file limit to leave room inside the default 4.5 MB request limit, and show it before upload. Keep the original when it fits. For larger phone photos or scanned PDFs, offer a Drive folder link to authorized users. If large files are common, test a direct resumable upload that preserves the originals. [Vercel Function request limits](https://vercel.com/docs/functions/limitations) · [Drive upload methods](https://developers.google.com/workspace/drive/api/guides/manage-uploads)
4. **Link and recover.** Assign stable IDs to legacy expenses when they are saved. Record the upload operation and planned Drive file ID before transfer, then mark it ready after Drive confirms the file. Postgres holds the event and expense IDs, Drive file ID, filename, content type, size, uploader, and upload time. Use the same operation on retry to reconcile Drive success with a missed database update. Show files moved or removed in Drive as unavailable, and keep the audit record if an expense is removed. [Preallocate Drive file IDs](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/generateIds)

For the first release, treat uploads as supporting documents for an expense. Finance and organizers can review the files in Drive. Add approval or payout status only once the team agrees on who submits, who approves, and what counts as paid. If community members should submit their own invoices, design a separate upload-only flow so they can submit without gaining access to event budgets or other people's receipts.

## Rollout checks

1. Apply the schema to a test Neon branch and configure its connection. Compare a first visit, a repeat visit, and a manual Drive refresh.
2. Upload sample receipts in old and new event folders. Verify that the organizer and finance accounts have the intended access. Confirm the Drive sharing settings before attaching real receipts.
3. Measure dashboard latency with production-sized data and review file-size feedback from organizers before extending uploads beyond 4 MB.
