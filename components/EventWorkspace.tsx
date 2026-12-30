"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import EmailEditor from "./EmailEditor";
import Modal from "./Modal";
import {
  CheckIcon,
  ExternalLinkIcon,
  EyeIcon,
  FormIcon,
  MailIcon,
  RefreshIcon,
  SearchIcon,
  SheetIcon,
  SparklesIcon,
  UploadIcon,
  XIcon,
} from "./icons";
import {
  buildReminderEmail,
  buildThankYouEmail,
} from "@/lib/emailTemplates";
import type {
  DriveFile,
  EventMeta,
  Recipient,
  ResponsesData,
  SendAttachment,
  SendResult,
} from "@/lib/types";

interface Props {
  eventId: string;
  eventName: string;
  eventMeta: EventMeta;
  files: DriveFile[];
  sender: string;
}

interface LocalAttachment extends SendAttachment {
  size: number;
}

const MAX_TOTAL_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB, under Gmail's limit

function readFileAsBase64(file: File): Promise<string> {
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  const reader = new FileReader();
  reader.onload = () => {
    const result = reader.result as string;
    resolve(result.split(",")[1] ?? "");
  };
  reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
  reader.readAsDataURL(file);
  return promise;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function previewPersonalize(template: string, name: string, escape: boolean) {
  const safe = escape
    ? name
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
    : name;
  return template.replace(/\{\{?\s*name\s*\}?\}/gi, () => safe);
}

export default function EventWorkspace({
  eventId,
  eventName,
  eventMeta,
  files,
  sender,
}: Props) {
  const [fileList, setFileList] = useState<DriveFile[]>(files);
  const [refreshingFiles, setRefreshingFiles] = useState(false);
  const [filesMessage, setFilesMessage] = useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [responses, setResponses] = useState<ResponsesData | null>(null);
  const [loadingResponses, setLoadingResponses] = useState(false);
  const [responsesError, setResponsesError] = useState<string | null>(null);

  const [nameCol, setNameCol] = useState<string>("");
  const [emailCol, setEmailCol] = useState<string>("");
  // Emails the user manually removed from the current send.
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [recipientQuery, setRecipientQuery] = useState("");

  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");
  const [attachments, setAttachments] = useState<LocalAttachment[]>([]);

  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<SendResult | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewEmail, setPreviewEmail] = useState("");

  async function loadResponses(fileId: string, { keepColumns = false } = {}) {
    setResponses(null);
    setResponsesError(null);
    setSendResult(null);
    setExcluded(new Set());
    setRecipientQuery("");
    setLoadingResponses(true);
    try {
      const res = await fetch(
        `/api/responses?fileId=${encodeURIComponent(fileId)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to read responses");
      const parsed = data as ResponsesData;
      setResponses(parsed);
      if (!keepColumns) {
        setNameCol(parsed.detected.name ?? "");
        setEmailCol(parsed.detected.email ?? "");
      }
    } catch (err) {
      setResponsesError(
        err instanceof Error ? err.message : "Failed to read responses",
      );
    } finally {
      setLoadingResponses(false);
    }
  }

  const selectedFile =
    fileList.find((file) => file.id === selectedFileId) ?? null;
  const selectedForm = selectedFile?.isForm ? selectedFile : null;

  function selectFile(file: DriveFile) {
    setSelectedFileId(file.id);
    setFilesMessage(null);
    if (file.isForm) {
      setResponses(null);
      setResponsesError(null);
      setLoadingResponses(false);
      return;
    }
    loadResponses(file.id);
  }

  // Re-GET the list from the sheet, restoring any removed recipients.
  function resetRecipients() {
    if (!selectedFile || selectedFile.isForm) return;
    loadResponses(selectedFile.id, { keepColumns: true });
  }

  async function refreshFiles() {
    setRefreshingFiles(true);
    setFilesMessage(null);
    try {
      const res = await fetch(`/api/events/${eventId}/files`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to refresh files");
      const nextFiles = data.files as DriveFile[];
      const previousIds = new Set(fileList.map((file) => file.id));
      const newSheets = nextFiles.filter(
        (file) => file.isSpreadsheet && !previousIds.has(file.id),
      );
      setFileList(nextFiles);
      if (newSheets.length === 1) {
        selectFile(newSheets[0]);
        setFilesMessage("Found the new response sheet and loaded it.");
      } else if (newSheets.length > 1) {
        setFilesMessage(
          `Found ${newSheets.length} new sheets — choose the response sheet above.`,
        );
      } else {
        setFilesMessage(
          "No new sheet found yet. Make sure it was created and is in this event folder.",
        );
      }
    } catch (err) {
      setFilesMessage(
        err instanceof Error ? err.message : "Failed to refresh files",
      );
    } finally {
      setRefreshingFiles(false);
    }
  }

  function excludeRecipient(email: string) {
    setExcluded((prev) => new Set(prev).add(email));
  }

  // Full valid/deduped list straight from the sheet, before manual removals.
  const allRecipients = useMemo<Recipient[]>(() => {
    if (!responses || !emailCol) return [];
    const seen = new Set<string>();
    const list: Recipient[] = [];
    for (const row of responses.rows) {
      const email = (row[emailCol] ?? "").trim().toLowerCase();
      if (!isValidEmail(email) || seen.has(email)) continue;
      seen.add(email);
      list.push({ name: nameCol ? (row[nameCol] ?? "").trim() : "", email });
    }
    // Sort by name A→Z (blank names last), falling back to email.
    return list.sort((a, b) => {
      if (!a.name !== !b.name) return a.name ? -1 : 1;
      return (
        a.name.localeCompare(b.name, undefined, { numeric: true }) ||
        a.email.localeCompare(b.email)
      );
    });
  }, [responses, emailCol, nameCol]);

  const recipients = useMemo<Recipient[]>(
    () => allRecipients.filter((r) => !excluded.has(r.email)),
    [allRecipients, excluded],
  );

  const visibleRecipients = useMemo(() => {
    const q = recipientQuery.trim().toLowerCase();
    if (!q) return recipients;
    return recipients.filter(
      (r) => r.name.toLowerCase().includes(q) || r.email.includes(q),
    );
  }, [recipients, recipientQuery]);

  const skippedCount = useMemo(() => {
    if (!responses || !emailCol) return 0;
    const seen = new Set<string>();
    let skipped = 0;
    for (const row of responses.rows) {
      const email = (row[emailCol] ?? "").trim().toLowerCase();
      const name = nameCol ? (row[nameCol] ?? "").trim() : "";
      // Ignore completely blank rows (common trailing rows in Sheets).
      if (!email && !name) continue;
      if (!isValidEmail(email) || seen.has(email)) {
        skipped += 1;
      } else {
        seen.add(email);
      }
    }
    return skipped;
  }, [responses, emailCol, nameCol]);

  const totalAttachmentBytes = attachments.reduce((sum, a) => sum + a.size, 0);
  const attachmentsTooBig = totalAttachmentBytes > MAX_TOTAL_ATTACHMENT_BYTES;

  function applyTemplate(kind: "reminder" | "thanks") {
    const hasDraft =
      subject.trim().length > 0 || html.replace(/<[^>]*>/g, "").trim().length > 0;
    if (
      hasDraft &&
      !window.confirm("Replace the current subject and message with this template?")
    ) {
      return;
    }
    const t =
      kind === "reminder"
        ? buildReminderEmail(eventName, eventMeta)
        : buildThankYouEmail(eventName);
    setSubject(t.subject);
    setHtml(t.html);
    setSendResult(null);
    setSendError(null);
  }

  function clearDraft() {
    if (
      (subject.trim().length > 0 ||
        html.replace(/<[^>]*>/g, "").trim().length > 0) &&
      !window.confirm("Clear the current subject and message?")
    ) {
      return;
    }
    setSubject("");
    setHtml("");
    setSendResult(null);
    setSendError(null);
  }

  async function addAttachments(fileList: FileList) {
    const next: LocalAttachment[] = [];
    for (const file of Array.from(fileList)) {
      const base64 = await readFileAsBase64(file);
      next.push({
        filename: file.name,
        contentType: file.type || "application/octet-stream",
        base64,
        size: file.size,
      });
    }
    setAttachments((prev) => [...prev, ...next]);
  }

  function removeAttachment(index: number) {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSend() {
    if (!recipients.length) return;
    const ok = window.confirm(
      `Send this email to ${recipients.length} recipient${
        recipients.length === 1 ? "" : "s"
      }?`,
    );
    if (!ok) return;

    setSending(true);
    setSendError(null);
    setSendResult(null);
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients,
          subject,
          html,
          attachments: attachments.map(({ filename, contentType, base64 }) => ({
            filename,
            contentType,
            base64,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send");
      setSendResult(data as SendResult);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Failed to send");
    } finally {
      setSending(false);
    }
  }

  const usableFiles = fileList.filter((f) => f.isSpreadsheet || f.isForm);
  const canSend =
    recipients.length > 0 &&
    subject.trim().length > 0 &&
    html.replace(/<[^>]*>/g, "").trim().length > 0 &&
    !attachmentsTooBig &&
    !sending;

  const previewRecipient =
    recipients.find((r) => r.email === previewEmail) ?? recipients[0];
  const sampleName = previewRecipient?.name?.trim() || "there";
  const previewSubject = previewPersonalize(
    subject || "(No subject)",
    sampleName,
    false,
  );
  const previewDoc = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b">${previewPersonalize(html, sampleName, true)}</body></html>`;

  const currentStep = !selectedFileId
    ? 1
    : selectedForm
      ? 2
      : recipients.length > 0
        ? 3
        : 2;
  const steps = [
    { n: 1, label: "Responses file" },
    { n: 2, label: "Recipients" },
    { n: 3, label: "Compose & send" },
  ];

  return (
    <section id="event-email" tabIndex={-1} aria-labelledby="event-email-title" className="event-section space-y-4">
      <div className="surface p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-dark">
            <MailIcon className="size-5" />
          </span>
          <h2 id="event-email-title" className="text-base font-semibold text-ink">Email participants</h2>
        </div>
        <ol aria-label="Email progress" className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2">
          {steps.map((step) => {
            const done = currentStep > step.n;
            const active = currentStep === step.n;
            return (
              <li
                key={step.n}
                aria-current={active ? "step" : undefined}
                className={`flex min-w-0 flex-col items-start gap-1.5 rounded-lg border px-2 py-2.5 sm:flex-row sm:items-center sm:gap-2.5 sm:px-3 ${
                  active ? "border-accent/30 bg-accent-soft" : "border-line bg-canvas"
                }`}
              >
                <span
                  aria-label={done ? "Done" : undefined}
                  className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                    done
                      ? "bg-emerald-100 text-emerald-800"
                      : active
                        ? "bg-accent text-white"
                        : "bg-paper text-muted"
                  }`}
                >
                  {done ? <CheckIcon className="size-3.5" /> : step.n}
                </span>
                <span className={`text-xs font-semibold sm:text-sm ${active ? "text-accent-dark" : "text-muted"}`}>
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Step 1: choose file */}
      <Section
        step={1}
        title="Choose the registration responses file"
        subtitle="Pick a Google Sheet with registrations, or a Google Form to create its response sheet."
        state={selectedFileId ? "done" : "active"}
      >
        {fileList.length === 0 ? (
          <p className="text-sm text-slate-500">No files in this event folder.</p>
        ) : (
          <div className="space-y-2">
            {fileList.map((file) => (
              <label
                key={file.id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${
                  selectedFileId === file.id
                    ? "border-accent bg-accent-soft ring-1 ring-accent/20"
                    : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                } ${!file.isSpreadsheet && !file.isForm ? "cursor-not-allowed opacity-50" : ""}`}
              >
                <input
                  type="radio"
                  name="responses-file"
                  className="accent-accent"
                  disabled={!file.isSpreadsheet && !file.isForm}
                  checked={selectedFileId === file.id}
                  onChange={() => selectFile(file)}
                />
                {file.isForm ? (
                  <FormIcon className="h-5 w-5 shrink-0 text-violet-600" />
                ) : (
                  <SheetIcon
                    className={`h-5 w-5 shrink-0 ${
                      file.isSpreadsheet ? "text-emerald-600" : "text-slate-400"
                    }`}
                  />
                )}
                <span className="flex-1 truncate font-medium text-slate-800">
                  {file.name}
                </span>
                <span className="text-xs text-slate-400">
                  {file.isForm
                    ? "Google Form"
                    : file.isSpreadsheet
                      ? "Google Sheet"
                      : "not a sheet or form"}
                </span>
              </label>
            ))}
            {usableFiles.length === 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                No Google Sheets or Forms found here. Add a registration form or
                response sheet to this event folder.
              </p>
            )}
          </div>
        )}
      </Section>

      {/* Step 2: recipients (or form-to-sheet instructions) */}
      {selectedFileId && (
        <Section
          step={2}
          title={selectedForm ? "Create the response sheet" : "Recipients"}
          subtitle={
            selectedForm
              ? "Google Forms need a response Sheet before we can read registrations."
              : "Review who will receive the email and adjust the columns if needed."
          }
          state={currentStep === 2 ? "active" : "done"}
        >
          {selectedForm ? (
            <FormInstructions
              form={selectedForm}
              refreshing={refreshingFiles}
              message={filesMessage}
              onRefresh={refreshFiles}
            />
          ) : loadingResponses ? (
            <div className="space-y-2">
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
            </div>
          ) : responsesError ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {responsesError}
            </p>
          ) : responses ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <ColumnPicker
                  label="Email column"
                  value={emailCol}
                  onChange={setEmailCol}
                  headers={responses.headers}
                />
                <ColumnPicker
                  label="Name column"
                  value={nameCol}
                  onChange={setNameCol}
                  headers={responses.headers}
                  allowNone
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xl font-semibold text-slate-900">
                    {recipients.length}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">Recipients</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xl font-semibold text-slate-900">
                    {excluded.size}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">Removed</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xl font-semibold text-slate-900">
                    {skippedCount}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">Skipped</p>
                </div>
              </div>

              {recipients.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={recipientQuery}
                        onChange={(e) => setRecipientQuery(e.target.value)}
                        placeholder="Search recipients…"
                        aria-label="Search recipients"
                        className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/20"
                      />
                    </div>
                    <button
                      onClick={resetRecipients}
                      disabled={loadingResponses}
                      title="Re-fetch the list from the sheet and restore removed recipients"
                      aria-label="Reset recipient list from the sheet"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    >
                      <RefreshIcon className="h-3.5 w-3.5" />
                      Reset list
                    </button>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <tbody>
                        {visibleRecipients.map((r) => (
                          <tr
                            key={r.email}
                            className="border-b border-slate-100 last:border-0"
                          >
                            <td className="px-3 py-2 text-slate-700">
                              {r.name || (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-500">
                              {r.email}
                            </td>
                            <td className="w-8 px-2 py-2 text-right">
                              <button
                                onClick={() => excludeRecipient(r.email)}
                                title="Remove from this send"
                                aria-label={`Remove ${r.email} from this send`}
                                className="text-slate-300 transition hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                              >
                                <XIcon className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {visibleRecipients.length === 0 && (
                          <tr>
                            <td
                              colSpan={3}
                              className="px-3 py-6 text-center text-sm text-slate-400"
                            >
                              No recipients match “{recipientQuery}”.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </Section>
      )}

      {/* Step 3: compose */}
      {recipients.length > 0 && (
        <Section
          step={3}
          title="Compose"
          subtitle="Pick a template or write your own. Use {name} to personalize each email."
          state="active"
        >
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Start from a template
                </p>
                <span className="text-xs text-slate-400">
                  You can edit everything after applying
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <TemplateCard
                  tone="rose"
                  icon={<SparklesIcon className="h-5 w-5" />}
                  title="Reminder"
                  description="Event details, agenda, and dress code"
                  action="Use reminder"
                  onClick={() => applyTemplate("reminder")}
                />
                <TemplateCard
                  tone="slate"
                  icon={<MailIcon className="h-5 w-5" />}
                  title="Thank you"
                  description="Post-event message with feedback link"
                  action="Use thank-you"
                  onClick={() => applyTemplate("thanks")}
                />
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <MailIcon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Email composer
                    </p>
                    <p className="text-xs text-slate-500">
                      {recipients.length} recipient
                      {recipients.length === 1 ? "" : "s"}
                      {attachments.length > 0
                        ? ` · ${attachments.length} attachment${
                            attachments.length === 1 ? "" : "s"
                          }`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={clearDraft}
                    disabled={
                      subject.trim().length === 0 &&
                      html.replace(/<[^>]*>/g, "").trim().length === 0
                    }
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    disabled={!html.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-accent hover:text-accent disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  >
                    <EyeIcon className="h-3.5 w-3.5" />
                    Preview
                  </button>
                </div>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label
                      htmlFor="email-subject"
                      className="text-xs font-semibold uppercase tracking-wide text-slate-400"
                    >
                      Subject
                    </label>
                    <span className="text-[11px] text-slate-400">
                      {subject.length}/120
                    </span>
                  </div>
                  <input
                    id="email-subject"
                    type="text"
                    value={subject}
                    maxLength={120}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject (you can use {name} here too)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Message
                    </label>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                      Use{" "}
                      <code className="rounded bg-white px-1 font-mono text-[10px] text-accent">
                        {"{name}"}
                      </code>{" "}
                      to personalize
                    </span>
                  </div>
                  <EmailEditor value={html} onChange={setHtml} />
                </div>

                <AttachmentList
                  attachments={attachments}
                  totalBytes={totalAttachmentBytes}
                  tooBig={attachmentsTooBig}
                  onAdd={addAttachments}
                  onRemove={removeAttachment}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-5">
                <p className="text-xs text-slate-500">
                  {attachmentsTooBig
                    ? "Attachments exceed 20 MB."
                    : canSend
                      ? `Ready to send to ${recipients.length} recipient${
                          recipients.length === 1 ? "" : "s"
                        }.`
                      : "Add a subject and message to send."}
                </p>
                <button
                  onClick={handleSend}
                  disabled={!canSend}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-accent/20 transition enabled:hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2"
                >
                  {sending ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  ) : (
                    <MailIcon className="h-4 w-4" />
                  )}
                  {sending
                    ? `Sending to ${recipients.length}…`
                    : `Send to ${recipients.length} recipient${
                        recipients.length === 1 ? "" : "s"
                      }`}
                </button>
              </div>
            </div>

            {sendResult ? (
              <SendSummary result={sendResult} />
            ) : sendError ? (
              <p
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
              >
                {sendError}
              </p>
            ) : null}
          </div>
        </Section>
      )}

      {previewOpen && (
        <Modal labelledBy="email-preview-title" onDismiss={() => setPreviewOpen(false)} className="max-w-4xl">
          <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <EyeIcon className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="email-preview-title"
                    className="text-sm font-semibold text-slate-900"
                  >
                    Email preview
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {recipients.length} recipient
                    {recipients.length === 1 ? "" : "s"} · personalized per
                    person
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close preview"
                className="secondary-button size-10 shrink-0 p-0"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5 border-b border-slate-100 bg-slate-50/60 px-5 py-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-xs text-slate-400">
                  From
                </span>
                <span className="min-w-0 truncate font-medium text-ink">{sender}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-xs text-slate-400">To</span>
                {recipients.length > 1 ? (
                  <select
                    value={previewRecipient?.email ?? ""}
                    onChange={(e) => setPreviewEmail(e.target.value)}
                    aria-label="Preview recipient"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                  >
                    {recipients.slice(0, 100).map((r) => (
                      <option key={r.email} value={r.email}>
                        {r.name ? `${r.name} — ${r.email}` : r.email}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="truncate text-slate-700">
                    {previewRecipient?.email ?? "—"}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-xs text-slate-400">
                  Subject
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-slate-900">
                  {previewSubject}
                </span>
              </div>
            </div>

            <iframe
              title="Email preview"
              srcDoc={previewDoc}
              sandbox=""
              className="h-[68dvh] min-h-0 w-full bg-canvas"
            />
          </div>
        </Modal>
      )}
    </section>
  );
}

function FormInstructions({
  form,
  refreshing,
  message,
  onRefresh,
}: {
  form: DriveFile;
  refreshing: boolean;
  message: string | null;
  onRefresh: () => void;
}) {
  const editUrl = `https://docs.google.com/forms/d/${form.id}/edit`;
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-violet-600 shadow-sm">
            <FormIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-medium text-slate-900">{form.name}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Open the form to find or create its response sheet.
            </p>
          </div>
        </div>

        <ol className="mt-4 space-y-3 text-sm text-slate-700">
          <li className="flex gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
              1
            </span>
            <span>
              Open the form and go to the <strong>Responses</strong> tab.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
              2
            </span>
            <span>
              Click <strong>View in Sheets</strong> to open the response
              spreadsheet.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
              3
            </span>
            <span>
              In the spreadsheet, click{" "}
              <strong>Add shortcut to Drive</strong> (see image below), then
              choose this event&apos;s folder.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
              4
            </span>
            <span>
              Come back here, click <strong>Refresh files</strong>, and select
              the new Google Sheet.
            </span>
          </li>
        </ol>

        <div className="mt-4 overflow-hidden rounded-lg border border-violet-200 bg-white">
          <Image
            src="/add-shortcut-to-drive.png"
            alt="Google Sheets toolbar with the Add shortcut to Drive button highlighted"
            width={1390}
            height={140}
            className="h-auto w-full"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <a
            href={editUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2"
          >
            Open form
            <ExternalLinkIcon className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            {refreshing ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
            ) : (
              <RefreshIcon className="h-4 w-4" />
            )}
            {refreshing ? "Refreshing…" : "Refresh files"}
          </button>
        </div>
      </div>

      {message && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {message}
        </p>
      )}
    </div>
  );
}

function Section({
  step,
  title,
  subtitle,
  state,
  children,
}: {
  step: number;
  title: string;
  subtitle?: string;
  state: "active" | "done";
  children: React.ReactNode;
}) {
  return (
    <section className="surface p-4 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
            state === "done"
              ? "bg-emerald-100 text-emerald-700"
              : "bg-accent text-white"
          }`}
        >
          {state === "done" ? <CheckIcon className="h-4 w-4" /> : step}
        </span>
        <div>
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

function ColumnPicker({
  label,
  value,
  onChange,
  headers,
  allowNone,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  headers: string[];
  allowNone?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
      >
        {allowNone && <option value="">— none —</option>}
        {!allowNone && value === "" && <option value="">Select a column…</option>}
        {headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
    </div>
  );
}

function TemplateCard({
  tone,
  icon,
  title,
  description,
  action,
  onClick,
}: {
  tone: "rose" | "slate";
  icon: React.ReactNode;
  title: string;
  description: string;
  action: string;
  onClick: () => void;
}) {
  const toneClass =
    tone === "rose"
      ? "bg-rose-50 text-rose-600"
      : "bg-slate-900 text-white";
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
    >
      <span className="flex items-start gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClass}`}
        >
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-900">
            {title}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
            {description}
          </span>
        </span>
      </span>
      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
        {action}
        <span aria-hidden="true">→</span>
      </span>
    </button>
  );
}

function AttachmentList({
  attachments,
  totalBytes,
  tooBig,
  onAdd,
  onRemove,
}: {
  attachments: LocalAttachment[];
  totalBytes: number;
  tooBig: boolean;
  onAdd: (files: FileList) => void;
  onRemove: (index: number) => void;
}) {
  const [dragging, setDragging] = useState(false);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Attachments
          {attachments.length > 0 && (
            <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
              {attachments.length}
            </span>
          )}
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-accent hover:text-accent focus-within:ring-2 focus-within:ring-accent/30">
          <UploadIcon className="h-3.5 w-3.5" />
          Add files
          <input
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) onAdd(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length > 0) onAdd(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed p-4 transition ${
          dragging
            ? "border-accent bg-accent-soft"
            : "border-slate-200 bg-slate-50/50"
        }`}
      >
        {attachments.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-1 text-center">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm">
              <UploadIcon className="h-4 w-4" />
            </span>
            <p className="text-xs text-slate-500">
              Drag &amp; drop files here, or use{" "}
              <span className="font-medium text-accent">Add files</span>.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {attachments.map((a, i) => (
              <li
                key={`${a.filename}-${i}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <SheetIcon className="h-4 w-4" />
                  </span>
                  <span className="truncate font-medium text-slate-700">
                    {a.filename}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-xs text-slate-400">
                    {formatBytes(a.size)}
                  </span>
                  <button
                    onClick={() => onRemove(i)}
                    className="text-slate-400 transition hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    title="Remove"
                    aria-label={`Remove attachment ${a.filename}`}
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {attachments.length > 0 && (
        <div className="mt-2 flex items-center justify-between gap-3 text-xs">
          <span className={tooBig ? "text-amber-700" : "text-slate-400"}>
            Total {formatBytes(totalBytes)} / 20 MB
          </span>
          <span className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-200">
            <span
              className={`block h-full rounded-full transition-all ${
                tooBig ? "bg-amber-500" : "bg-accent"
              }`}
              style={{
                width: `${Math.min(
                  100,
                  (totalBytes / MAX_TOTAL_ATTACHMENT_BYTES) * 100,
                )}%`,
              }}
            />
          </span>
        </div>
      )}
    </div>
  );
}

function SendSummary({ result }: { result: SendResult }) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
          <CheckIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-emerald-900">
            Sent to {result.sent} recipient{result.sent === 1 ? "" : "s"}.
          </p>
          {result.failed.length > 0 && (
            <div className="mt-2 text-amber-800">
              <p className="font-medium">{result.failed.length} failed:</p>
              <ul className="mt-1 list-inside list-disc">
                {result.failed.map((f) => (
                  <li key={f.email}>
                    {f.email} — {f.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
