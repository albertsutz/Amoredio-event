# Website guide

## Sign in and find an event

Sign in with a Google account that can access the organization's event files and send Gmail. The **Events** dashboard lists folders directly inside the configured Events folder. Search by event name, venue, description, or organizing CG, filter by status, and sort by name or event date. Open a card and use the links beneath the event summary to jump to details, the budget, or email.

With the event index enabled, the dashboard shows the last Drive sync and refreshes in the background after ten minutes. Use **Refresh from Drive** to pick up changes you made directly in Drive.

## Create an event and save its details

1. Select **New event**, enter a name, and create the event. The app creates a Drive folder using that name and sets the status to **Planning**.
2. The app attempts to copy the feedback form, registration form, and pre-event checklist into the new folder. If any copy fails, the event page displays a warning identifying the missing templates. Check that your Google account can access and copy those templates before adding the missing files in Drive.
3. In **Event details**, enter a description, date, start and end times, venue, organizing CG (Catholic Group), status, and any planning notes. Select **Save details**.

The available statuses are **Draft**, **Planning**, **Registration open**, **Registration closed**, and **Completed**. They drive the dashboard display and filters. Use Google Forms to open or close responses.

An existing event folder can also be added directly under the Events folder in Drive. Refresh the dashboard to see it, then open the event and save its details.

## Track expenses

In **Event budget**, select **Add expense** and enter a title and amount. Category and date are optional. The section shows the expense count, total spent, and average expense. Monetary values are in Singapore dollars. Select **Save budget** to persist changes. Event details and the budget share the same `amoredio-event.json` file in Drive and have separate save buttons.

### Attach invoices and receipts

1. Select **Add receipt** on the expense row, then choose a JPEG, PNG, WebP, or PDF up to 4 MB. You can attach a receipt while entering a new expense.
2. For a new expense, select **Save budget & upload** to save the expense and upload its receipts. A receipt added to an already saved expense uploads immediately.
3. The uploaded filename links to the file in Drive. If the upload fails, use **Retry receipts** or **Retry upload** to try again with the selected file.
4. Use **Open reimbursements folder** to see the supporting files for the event. The app creates the folder during new event setup or on the first upload for an older event.
5. Select **Remove** beside a selected file to discard it before upload or to move an uploaded file to the Google Drive Bin. Moving a file to the Bin requires permission to trash it. Restoring it from the Bin brings the link back when the budget reloads.

Receipt uploads require [Neon setup](setup-and-deployment.md#enable-neon-and-receipt-uploads) and a Google account with write access to the folder. Saving a legacy budget assigns stable expense IDs so it can accept attachments. Removing an expense keeps its supporting files in Drive for reimbursement records.

## Connect registrations

Select a Google Sheet already in the event folder, or add a Drive shortcut to the sheet. Use the first tab for responses, with the headers in row 1. Typical columns are `Name` and `Email Address`.

Use these steps if you start from a Google Form.

1. Select the form in the event workspace and click **Open form**.
2. On the form's **Responses** tab, open the linked spreadsheet with **View in Sheets**, or create the response spreadsheet if one has yet to be linked.
3. In the spreadsheet, use **Add shortcut to Drive** and choose the event folder.
4. Back in Amoredio Events, click **Refresh files** and select the response sheet. If exactly one new sheet appears, the app selects it automatically.

The app uses the Sheet as the registration source. The Form option opens setup instructions and a link to edit the form.

## Review recipients and send an email

1. Confirm the **Email column** and optional **Name column**. The app suggests columns from the headers and skips blank, invalid, or duplicate email addresses. Completely blank rows are ignored.
2. Remove anyone who should be excluded from this send. Recipient search filters the displayed list. Use the remove control to change who receives the email. **Reset list** reloads the Sheet and restores removed recipients.
3. Write a message or choose **Reminder** or **Thank you**. The reminder fills in the saved date, time, venue, and description where available. Replace any remaining agenda or dress-code placeholders. For a thank-you email, replace the placeholder feedback URL in both the button link and the visible text.
4. Use `{name}` in the subject or body to personalize each message. It becomes `there` for recipients without a name. Add images or attachments if needed, then use **Preview** to check the message for a recipient.
5. Click **Send to … recipients** and confirm the count. Sending starts immediately and each recipient gets a separate Gmail message. Review the result for the number sent and any addresses that failed.

Drafts, the selected response sheet, and recipient removals live in the current page session. If a batch reports partial success, use the failure list to retry only those addresses. If the request times out, check Gmail's **Sent** folder before retrying. Attachment and hosting limits are covered in [Troubleshooting](setup-and-deployment.md#troubleshooting).

## View and copy birthdays

Open **Birthdays**. The month picker starts at the current month and the tabs show the selected month and the following month. Birthdays appear by membership source (**New members** and **Old members**), then by cell group, with dates ordered within each group. A preferred name is used when available.

Select **Copy birthdays** next to the month tabs to copy the active month's list as plain text. The list includes the month and day. See [Birthday sheet format](setup-and-deployment.md#birthday-sheet-format) for sheet headers and date formatting.
