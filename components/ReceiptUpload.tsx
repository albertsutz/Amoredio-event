"use client";

import { useRef, useState } from "react";
import { MAX_RECEIPT_BYTES, RECEIPT_FILE_ACCEPT } from "@/lib/receiptConfig";
import type { ReceiptFile } from "@/lib/types";
import { ExternalLinkIcon, UploadIcon, XIcon } from "./icons";

export type QueuedReceipt = { file: File; id: string; error?: string };

export async function uploadBudgetReceipt(eventId: string, expenseId: string, selected: QueuedReceipt) {
  const body = new FormData();
  body.set("file", selected.file);
  body.set("uploadId", selected.id);
  body.set("expenseId", expenseId);
  const response = await fetch(`/api/events/${encodeURIComponent(eventId)}/receipts`, { method: "POST", body });
  if (response.status === 413) throw new Error("Receipts must be 4 MB or smaller.");
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Could not upload the receipt. Try again.");
  return data as { receipt: ReceiptFile; folderUrl: string };
}

export default function ReceiptUpload({
  eventId,
  expenseId,
  receipts,
  canUpload,
  disabled,
  queued,
  onQueue,
  onDiscard,
  onUpload,
  onRemove,
}: {
  eventId: string;
  expenseId: string;
  receipts: ReceiptFile[];
  canUpload: boolean;
  disabled: boolean;
  queued: QueuedReceipt[];
  onQueue?: (receipt: QueuedReceipt) => void;
  onDiscard: (id: string) => void;
  onUpload: (receipt: ReceiptFile, folderUrl: string) => void;
  onRemove: (receiptId: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState<QueuedReceipt | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function upload(selected: QueuedReceipt) {
    if (disabled || busy.current) return;
    busy.current = true;
    setUploading(true);
    setError("");
    setPending(selected);
    try {
      const { receipt, folderUrl } = await uploadBudgetReceipt(eventId, expenseId, selected);
      onUpload(receipt, folderUrl);
      setPending(null);
    } catch (failure) {
      setError(failure instanceof Error && !(failure instanceof SyntaxError)
        ? failure.message
        : "Could not upload the receipt. Try again.");
    } finally {
      busy.current = false;
      setUploading(false);
    }
  }

  async function remove(receipt: ReceiptFile) {
    if (disabled || busy.current || !window.confirm(`Move "${receipt.filename}" to the Google Drive Bin?`)) return;
    busy.current = true;
    setRemoving(receipt.id);
    setError("");
    try {
      const response = await fetch(
        `/api/events/${encodeURIComponent(eventId)}/receipts?receiptId=${encodeURIComponent(receipt.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Could not remove the receipt.");
      }
      onRemove(receipt.id);
    } catch (failure) {
      setError(failure instanceof Error && !(failure instanceof SyntaxError)
        ? failure.message
        : "Could not remove the receipt.");
    } finally {
      busy.current = false;
      setRemoving(null);
    }
  }

  if (!canUpload && receipts.length === 0 && queued.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
      {(receipts.length > 0 || queued.length > 0) && (
        <ul aria-label="Receipts" className="min-w-0 space-y-1">
          {receipts.map((receipt) => (
            <li key={receipt.id} className="flex items-center gap-2">
              <a
                href={receipt.driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 rounded text-xs font-medium wrap-anywhere text-accent-dark underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <ExternalLinkIcon className="size-3.5 shrink-0" />
                {receipt.filename}
                <span className="sr-only"> (opens in Drive)</span>
              </a>
              {receipt.canRemove && (
                <button
                  type="button"
                  disabled={disabled || uploading || removing !== null}
                  onClick={() => remove(receipt)}
                  aria-label={`Remove receipt ${receipt.filename}`}
                  className="secondary-button min-h-8 shrink-0 px-2 py-1 text-xs text-accent-dark"
                >
                  <XIcon className="size-3.5" />
                  {removing === receipt.id ? "Removing…" : "Remove"}
                </button>
              )}
            </li>
          ))}
          {queued.map((receipt) => (
            <li key={receipt.id} className="flex items-center gap-2">
              <div className="min-w-0 text-xs">
                <p className="font-medium wrap-anywhere text-ink">{receipt.file.name}</p>
                <p className={receipt.error ? "text-accent-dark" : "text-muted"}>
                  {disabled ? "Waiting to upload…" : receipt.error || "Uploads when you save"}
                </p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onDiscard(receipt.id)}
                aria-label={`Discard receipt ${receipt.file.name}`}
                className="secondary-button min-h-8 shrink-0 px-2 py-1 text-xs text-accent-dark"
              >
                <XIcon className="size-3.5" /> Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {canUpload && (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            ref={input}
            type="file"
            hidden
            accept={RECEIPT_FILE_ACCEPT}
            onChange={(event) => {
              const selected = event.target.files?.[0];
              event.target.value = "";
              if (!selected || disabled) return;
              if (selected.size > MAX_RECEIPT_BYTES) {
                setPending(null);
                setError("Receipts must be 4 MB or smaller.");
                return;
              }
              const receipt = { file: selected, id: crypto.randomUUID() };
              if (onQueue) {
                setError("");
                onQueue(receipt);
              } else {
                void upload(receipt);
              }
            }}
          />
          {pending && error && (
            <button className="secondary-button" type="button" onClick={() => upload(pending)} disabled={disabled || removing !== null}>
              Retry upload
            </button>
          )}
          <button
            className="secondary-button"
            type="button"
            disabled={disabled || uploading || removing !== null}
            onClick={() => input.current?.click()}
          >
            <UploadIcon className="size-4" />
            {uploading ? "Uploading…" : "Add receipt"}
          </button>
        </div>
      )}
      {error && <p className="w-full text-xs text-accent-dark" role="alert">{error}</p>}
    </div>
  );
}
