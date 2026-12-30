"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import CopyBirthdaysButton from "./CopyBirthdaysButton";

type Month = {
  name: string;
  count: number;
  content: ReactNode;
  copyText: string;
};

export default function MonthTabs({ months }: { months: [Month, Month] }) {
  const id = useId();
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        next = 1 - index;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelected(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div>
      <div className="surface mb-5 flex flex-col gap-3 p-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Birthday month" className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1 sm:min-w-72">
          {months.map((month, index) => {
            const active = selected === index;
            return (
              <button
                key={month.name}
                id={`${id}-tab-${index}`}
                ref={(node) => { tabRefs.current[index] = node; }}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`${id}-panel-${index}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setSelected(index)}
                onKeyDown={(event) => handleTabKey(event, index)}
                className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-accent sm:gap-2 sm:px-4 ${
                  active ? "bg-paper text-accent-dark shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                {month.name}
                <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-xs text-accent-dark tabular-nums">
                  {month.count}
                </span>
              </button>
            );
          })}
        </div>
        <CopyBirthdaysButton key={selected} text={months[selected].copyText} />
      </div>

      {months.map((month, index) => (
        <div
          key={month.name}
          id={`${id}-panel-${index}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`}
          hidden={selected !== index}
          tabIndex={0}
          className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          {month.content}
        </div>
      ))}
    </div>
  );
}
