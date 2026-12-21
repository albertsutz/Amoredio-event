"use client";

import { useRouter } from "next/navigation";
import { MONTH_NAMES } from "@/lib/birthday";

export default function MonthPicker({ value }: { value: number }) {
  const router = useRouter();

  return (
    <label className="inline-flex items-center gap-2 text-xs text-slate-500">
      <span>Starting month</span>
      <select
        value={value}
        onChange={(e) => router.push(`/birthdays?month=${e.target.value}`)}
        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 shadow-sm outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
      >
        {MONTH_NAMES.map((name, index) => (
          <option key={name} value={index + 1}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
