"use client";

import { useState } from "react";
import type { ReactNode } from "react";

export default function MonthTabs({
  thisMonthName,
  nextMonthName,
  thisMonthCount,
  nextMonthCount,
  thisMonthContent,
  nextMonthContent,
}: {
  thisMonthName: string;
  nextMonthName: string;
  thisMonthCount?: number;
  nextMonthCount?: number;
  thisMonthContent: ReactNode;
  nextMonthContent: ReactNode;
}) {
  const [tab, setTab] = useState<"this" | "next">("this");

  const tabs = [
    { key: "this" as const, label: thisMonthName, count: thisMonthCount },
    { key: "next" as const, label: nextMonthName, count: nextMonthCount },
  ];

  return (
    <div>
      <div
        role="tablist"
        aria-label="Birthday month"
        className="mb-8 grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-slate-100/80 p-1"
      >
        {tabs.map((item) => (
          <button
            key={item.key}
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 ${
              tab === item.key
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <span className="truncate">{item.label}</span>
            {item.count != null && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                  tab === item.key
                    ? "bg-accent-soft text-accent"
                    : "bg-slate-200/70 text-slate-500"
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === "this" ? thisMonthContent : nextMonthContent}
    </div>
  );
}
