"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function Modal({
  labelledBy,
  onDismiss,
  dismissible = true,
  className,
  children,
}: {
  labelledBy: string;
  onDismiss: () => void;
  dismissible?: boolean;
  className: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onDismiss();
      }}
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) onDismiss();
      }}
      className={`surface fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto p-0 text-ink shadow-2xl backdrop:bg-plum/55 ${className}`}
    >
      {children}
    </dialog>
  );
}
