# Setup and deployment

## Google Cloud setup

1. Create or select a Google Cloud project. Enable **Google Drive API**, **Google Sheets API**, and **Gmail API** in that project. [Enable Google Workspace APIs](https://developers.google.com/workspace/guides/enable-apis)
2. In **Google Auth Platform**, configure the app's branding, audience, and data access. Use **Internal** if your Workspace organization supports it and access is for its members. For an **External** app in **Testing**, add each intended account as a test user. Google expires test authorizations for this app's scopes after seven days. For wider external use, review Google's verification requirements. [Manage App Audience](https://support.google.com/cloud/answer/15549945?hl=en)
3. Under **Clients**, create an OAuth client of type **Web application**. Add `http://localhost:3000/api/auth/callback/google` as an **Authorized redirect URI**. The production callback uses the deployed HTTPS origin and the same path. Copy the client ID and client secret into your environment. [Create access credentials](https://developers.google.com/workspace/guides/create-credentials?hl=en)
4. Prepare the Events folder in Drive. The signed-in account needs write access there to create event folders or save event details and budgets. It also needs access to the response and member Sheets. For automatic template copying, grant the account access to the three source files configured in [lib/google.ts](../lib/google.ts).

The OAuth request in [auth.ts](../auth.ts) includes `openid`, `email`, and `profile` for sign-in. The remaining scopes grant access to the Google APIs the app uses.

| Scope | Used for |
| --- | --- |
| `https://www.googleapis.com/auth/drive` | Listing folders and files, creating event folders, copying templates, and reading and writing event metadata |
| `https://www.googleapis.com/auth/spreadsheets.readonly` | Reading registration responses and member birthdays |
| `https://www.googleapis.com/auth/gmail.send` | Sending from the signed-in user's Gmail account |

## Environment variables

Copy [.env.example](../.env.example) to `.env.local` for local development. Generate a session secret with `openssl rand -base64 32`, and keep the populated file out of Git.

| Variable | Value |
| --- | --- |
| `AUTH_GOOGLE_ID` | Google OAuth web client ID |
| `AUTH_GOOGLE_SECRET` | Google OAuth web client secret |
| `AUTH_SECRET` | Secret used by Auth.js for sessions |
| `AUTH_URL` | `http://localhost:3000` locally, or your deployed HTTPS origin in production |
| `EVENTS_FOLDER_ID` | Preferred. The ID from `https://drive.google.com/drive/folders/<id>`. |
| `EVENTS_FOLDER_NAME` | Optional fallback when the ID is unset. Defaults to `Events`. If several accessible folders have that name, use the ID to select the intended one. |
| `DATABASE_URL` | Optional server-only Neon Postgres connection string. Enables the dashboard index and reimbursement receipt uploads once the schema is applied. |
| `BIRTHDAY_SHEET_ID_NEW` | Required to use the Birthdays page. Accepts the new members spreadsheet's URL or ID. |
| `BIRTHDAY_SHEET_ID_OLD` | Optional legacy members spreadsheet URL or ID. |

## Enable Neon and receipt uploads

1. Connect a Neon project to Vercel through its Marketplace integration, or create a Neon project for local testing. Select the database or branch intended for that environment. [Vercel Postgres integrations](https://vercel.com/docs/postgres)
2. Run [the database schema](../db/001-event-index-and-receipts.sql) in the Neon SQL Editor for that branch. You can also run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001-event-index-and-receipts.sql` from a terminal where the connection string is already set. The migration can be run again safely.
3. Set `DATABASE_URL` for the matching deployment environment or in `.env.local`. Redeploy or restart the local server. Organizers with sessions created before this change should sign out and back in once. The first visit builds that organizer's index from Drive.
4. Verify the dashboard and upload a sample receipt in a test event. Confirm the account can create and read files in its Reimbursements folder. Google Drive sharing controls who can see receipts. Use a limited-access Reimbursements folder when its parent is shared more widely. [Drive limited-access folders](https://developers.google.com/workspace/drive/api/guides/limited-expansive-access)

When `DATABASE_URL` is unset, the dashboard reads Drive directly and the budget editor works as before. Receipt files are stored in Drive, so back up the receipt linkage records in Postgres as well as retaining the Drive files.

## Birthday sheet format

| Source | Full-name header | Birthday header |
| --- | --- | --- |
| New members | `Nama Lengkap/ Full Name` | `Ulang Tahun/ Birthday` |
| Old members | `Nama Lengkap` | `Birthday` |

Use month/day/year in both sheets, for example `2/17/1997`. The app scans tabs in order and uses the first one that has both required columns in the first 15 rows. It prefers the expected headers and can match compatible name and birthday labels. Optional headers include `Preferred Name` or `Nama Pilihan` (also `Nickname`) and `CG` or `Cell Group`. Blank or unreadable birthdays are skipped.

## Local development

| Command | Purpose |
| --- | --- |
| `npm ci` | Install from the lockfile. The postinstall script copies TinyMCE into the gitignored `public/tinymce/` directory. |
| `npm run dev` | Run the development server. |
| `npm run lint` | Run ESLint. |
| `npm run build` | Build the production app. The root layout loads Geist through `next/font/google`, so a fresh build may need network access to Google Fonts. |
| `npm start` | Run the production server after building. |

Keep the local origin and callback in sync if you change the port.

## Deploy to Vercel

The repository's [Vercel configuration](../vercel.json) runs server functions in Singapore (`sin1`) to keep requests close to the Singapore Neon database. [Vercel function regions](https://vercel.com/docs/functions/configuring-functions/region)

1. Import the Git repository as a Next.js project. Use a server deployment because Auth.js and the Google API route handlers run on the server.
2. Confirm the production HTTPS origin. If using a custom domain, add it in the project settings and follow the DNS records Vercel provides. [Set up a custom domain](https://vercel.com/docs/domains/set-up-custom-domain)
3. Set the variables from the [environment table](#environment-variables) for the Production environment, with `AUTH_URL` set to that origin. Deploy again after changing environment values. [Manage Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables)
4. Register `https://<your-domain>/api/auth/callback/google` as an authorized redirect URI on the OAuth client used in production. Keep the local callback as well if the same client serves development.
5. Sign in with an intended organizer account and test the website using a test Drive folder and sample Sheets. Check event creation, details and budget persistence, response loading, a one-recipient email to a test inbox you control, and the birthday list.

For a standalone Node.js deployment, use `npm ci`, `npm run build`, and `npm start` with the same environment and OAuth callback requirements.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Google reports a redirect URI mismatch | Compare the callback URI the browser reports with the OAuth client's registered redirect URI. Check the scheme, host, port, and path, and make sure `AUTH_URL` matches the app's origin. |
| Google rejects sign-in or the session stops working | Confirm the OAuth audience permits the account. If the grant expired or the Drive permissions changed, sign out and sign in again. |
| The dashboard cannot find the Events folder | Confirm the folder ID and the signed-in account's access. With name lookup, verify the folder name matches the configuration. |
| Creating an event returns an error | Check Drive for the folder before retrying. Creation of the folder, template copies, and the metadata write happen in separate calls. |
| A responses file is missing or a recipient list is empty | Confirm that the event folder contains a native Google Sheet or a shortcut to it, the account can open the source, the first tab contains the responses, and the email column is set. |
| The birthday list is empty or errors | Verify the member sheet settings and account access. Check the headers and month/day/year formatting, then check the selected month. |
| Sending with attachments returns HTTP 413 | The browser allows up to 20 MiB of regular attachments and up to 2 MiB per inline image. Vercel's default request-body limit is 4.5 MB for the entire JSON payload, including base64-encoded files and images. Remove or reduce attachments and inline images to fit the host limit. [Vercel payload limits](https://vercel.com/docs/errors/function_payload_too_large) |
| Sending times out or succeeds for only some recipients | Sends run sequentially in one request with a configured maximum duration of 60 seconds. Check the returned failure list or Gmail's Sent folder before resending. |
