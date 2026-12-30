"use client";

import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "./icons";

export default function CopyBirthdaysButton({ text }: { text: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 2500);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      const trigger = document.activeElement;
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        setStatus(document.execCommand("copy") ? "copied" : "failed");
      } catch {
        setStatus("failed");
      } finally {
        area.remove();
        if (trigger instanceof HTMLElement) trigger.focus();
      }
    }
  }

  return (
    <button type="button" onClick={copy} className="primary-button">
      {status === "copied" ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
      <span aria-live="polite">
        {status === "copied" ? "Copied!" : status === "failed" ? "Copy failed · Try again" : "Copy birthdays"}
      </span>
    </button>
  );
}
