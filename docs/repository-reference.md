# Repository reference

## Architecture

Amoredio Events is a Next.js 16 App Router application. Server pages check the Auth.js session and load data from Google. Client components handle interactive forms, the response Sheet picker, recipient selection, the email editor, and clipboard actions. Route handlers under `app/api/` support reads and writes initiated by client components.

Each organizer connects their own Google account. On session checks, Auth.js attempts to refresh the Google access token if it has expired or will expire within 60 seconds and a refresh token is available. The JWT holds the Google token data, and the session callback exposes the access token and any refresh error. Google OAuth audience settings and the signed-in account's permissions determine which accounts and resources the integration can use. [auth.ts](../auth.ts)

| Source | Responsibility |
| --- | --- |
| [app/](../app) | Pages, layout, navigation shell, loading and error states, global styles, and route handlers |
| [components/](../components) | Dashboard filters and event creation, event details and budget editors, email workspace and TinyMCE integration, birthday controls |
| [lib/google.ts](../lib/google.ts) | Drive folder and file discovery, template copying, Google Sheets readers, and Gmail client |
| [lib/eventMeta.ts](../lib/eventMeta.ts) | Drive JSON defaults, validation, legacy budget normalization, and persistence |
| [lib/types.ts](../lib/types.ts) | Shared event, expense, Sheet response, birthday, and send types |
| [lib/emailTemplates.ts](../lib/emailTemplates.ts), [lib/emailFooter.ts](../lib/emailFooter.ts), [lib/mime.ts](../lib/mime.ts) | Template content and footer, per-recipient personalization, and MIME message building |
| [lib/birthday.ts](../lib/birthday.ts), [lib/format.ts](../lib/format.ts) | Birthday clipboard text and shared date formatting |
| [types/next-auth.d.ts](../types/next-auth.d.ts) | Session and JWT type extensions for Google tokens |
| [public/](../public) | Static assets, including the Forms helper screenshot and TinyMCE assets generated at install time |

Before changing Next.js code, read the relevant guide under `node_modules/next/dist/docs/`, as specified in [AGENTS.md](../AGENTS.md).

## Page routes

| Route | Behavior |
| --- | --- |
| `/login` | Google sign-in. An active session redirects to `/`. |
| `/` | Events dashboard. Lists direct child folders of the configured Events folder and reads their metadata. |
| `/events/[id]` | Event workspace keyed by the event's Drive folder ID. Loads details, budget, and event files. |
| `/birthdays?month=2` | Member birthdays for the selected month and the following month. Accepts `month=1` through `month=12` and defaults to the current month when the parameter is absent or invalid. |

The Events, Event workspace, and Birthdays pages redirect to `/login` if the user has no session or the session has a refresh error.

## API routes

These routes serve the app's own UI. Except for the Auth.js handler, they require a session with a Google access token and return `401` when the token is missing or the session has a refresh error.

| Method and route | Request | Success response |
| --- | --- | --- |
| `GET`, `POST` `/api/auth/[...nextauth]` | Auth.js protocol endpoints, including the Google OAuth callback | Auth.js-managed response |
| `POST /api/events` | JSON `{ name }`, trimmed and limited to 120 characters | `201` with `{ event, copied, failed }`. Individual template copy failures are reported in `failed`. |
| `POST /api/events/refresh` | Signed-in organizer with Neon configured | `{ refreshed }`. Returns `202` if another refresh is running. |
| `GET /api/events/[id]/files` | Drive folder ID | `{ files }`. File entries identify Google Sheets, Google Forms, and resolved shortcut targets. |
| `GET /api/events/[id]/meta` | Drive folder ID | `{ meta }`. Uses default fields when no metadata file exists. |
| `PUT /api/events/[id]/meta` | Drive folder ID and JSON with metadata fields to update | `{ meta }` containing the normalized, saved record |
| `GET /api/events/[id]/receipts` | Drive event folder ID and Neon-enabled session | `{ folderUrl, canUpload, receipts }` scoped by current Drive access |
| `POST /api/events/[id]/receipts` | Multipart `file`, `expenseId`, and a client-generated UUID `uploadId` | `201` with `{ folderUrl, receipt }`. Retry with the same UUID and file. |
| `DELETE /api/events/[id]/receipts?receiptId=<id>` | Event folder ID and the receipt's upload UUID | `204` after the Drive file is in the Bin. The acting Google account must have Drive trash permission. |
| `GET /api/responses?fileId=<id>` | Google spreadsheet ID | `{ headers, rows, detected }`. Reads the first tab and uses its first row as headers. |
| `POST /api/send` | JSON `{ recipients, subject, html, attachments }`. Each recipient has `name` and `email`. Each attachment has `filename`, `contentType`, and `base64`. | `{ sent, failed }`. Each failure contains an `email` and an `error`. |

## Data and behavior

### Events and expenses

The Drive folder ID is the event ID, and the Drive folder name is the event title. Each event stores its metadata in `amoredio-event.json` in that folder. [lib/types.ts](../lib/types.ts) defines the version 1 shape and [lib/eventMeta.ts](../lib/eventMeta.ts) normalizes data on read and write.

| Fields | Format |
| --- | --- |
| `version` | `1` |
| `description`, `venue`, `organizingCg`, `notes` | Strings, empty by default |
| `date`, `startTime`, `endTime` | Local calendar date `YYYY-MM-DD` and local wall-clock times `HH:mm`, or empty strings |
| `status` | `draft`, `planning`, `open`, `closed`, or `completed`. Defaults to `planning`. |
| `budget.expenses` | Array of `{ id, title, category, amount, date }`. The amount is nonnegative and rounded to two decimal places. Category and date may be empty. |
| `updatedAt`, `updatedBy` | Last save timestamp in ISO format and the signed-in user's email when available |

Saving merges the incoming top-level fields over the existing record, normalizes it, and writes the whole file. The details editor sends only its fields and the budget editor sends the full `budget` object. Writes use a read-modify-write sequence without concurrency control, so overlapping saves may overwrite changes. Older budgets normalize to `budget.expenses`. Legacy planned/actual items retain their actual amounts, and category IDs from an older format resolve to category names when available.

The dashboard paginates event folders. The event file picker requests up to 200 files. The metadata normalizer processes the first 200 expense rows. Template IDs for new event folders are configured in `EVENT_TEMPLATES` in [lib/google.ts](../lib/google.ts).

### Event index and reimbursements

[lib/eventIndex.ts](../lib/eventIndex.ts) maintains a dashboard snapshot per Google account and configured Events root. [lib/reimbursements.ts](../lib/reimbursements.ts) manages the event's Drive folder and links uploads to saved expenses. The [schema](../db/001-event-index-and-receipts.sql) stores summary snapshots and upload records. See the [event index and receipts design](event-index-and-receipts.md) for refresh behavior, permissions, and rollout checks.

### Registrations and email

The registration Sheet is read on selection or when the recipient list is reset. The event workspace derives recipients from the selected columns, filters duplicate and invalid emails, and applies manual removals before posting to the send route. The browser also holds the draft, preview, and attachment state.

The send handler builds an individual message for each recipient. [lib/mime.ts](../lib/mime.ts) substitutes `{name}`, escapes names inserted into HTML, turns inline images into CID attachments, and uses Nodemailer to produce MIME for the Gmail API. Sends happen sequentially within one request. Results are returned to the page. The application has no scheduler, automatic retry, or persistent send log.

### Birthdays

Each configured membership Sheet is read once for the two months shown on the page. The reader finds the first matching tab, prefers a preferred name when one is present, parses the birthday's month and day, and sorts each source by day. The page groups the results by cell group for display and the clipboard. See [Birthday sheet format](setup-and-deployment.md#birthday-sheet-format) for the expected inputs.

## Check changes

Run `npm run lint` and `npm run build` before shipping code changes. There is currently no automated test script in [package.json](../package.json). The [deployment walkthrough](setup-and-deployment.md#deploy-to-vercel) includes a manual check of the main workflows against Google.

## Roadmap

See the [prioritized roadmap](roadmap.md) for repository gaps, dependencies, and completion criteria.
