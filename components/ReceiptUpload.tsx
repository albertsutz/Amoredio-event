"use client";

import { useRef, useState } from "react";
import { MAX_RECEIPT_BYTES, RECEIPT_FILE_ACCEPT } from "@/lib/receiptConfig";
import type { ReceiptFile } from "@/lib/types";
import { ExternalLinkIcon, UploadIcon } from "./icons";

type Upload = { file: File; id: string };

export default function ReceiptUpload({
  eventId,
  expenseId,
  receipts,
  canUpload,
  onUpload,
}: {
  eventId: string;
  expenseId: string;
  receipts: ReceiptFile[];
  canUpload: boolean;
  onUpload: (receipt: ReceiptFile, folderUrl: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState<Upload | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(selected: Upload) {
    if (busy.current) return;
    busy.current = true;
    setUploading(true);
    setError("");
    setPending(selected);
    try {
      const body = new FormData();
      body.set("file", selected.file);
      body.set("uploadId", selected.id);
      body.set("expenseId", expenseId);
      const response = await fetch(`/api/events/${encodeURIComponent(eventId)}/receipts`, { method: "POST", body });
      if (response.status === 413) throw new Error("Receipts must be 4 MB or smaller.");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not upload the receipt.");
      onUpload(data.receipt, data.folderUrl);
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

  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
      {receipts.length > 0 && (
        <ul aria-label="Attached receipts" className="min-w-0 space-y-1">
          {receipts.map((receipt) => (
            <li key={receipt.id}>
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
              if (!selected) return;
              if (selected.size > MAX_RECEIPT_BYTES) {
                setPending(null);
                setError("Receipts must be 4 MB or smaller.");
                return;
              }
              void upload({ file: selected, id: crypto.randomUUID() });
            }}
          />
          {pending && error && (
            <button className="secondary-button" type="button" onClick={() => upload(pending)}>
              Retry upload
            </button>
          )}
          <button
            className="secondary-button"
            type="button"
            disabled={uploading}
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
