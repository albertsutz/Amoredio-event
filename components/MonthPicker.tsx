"use client";

import { useRouter } from "next/navigation";
import { MONTH_NAMES } from "@/lib/birthday";

export default function MonthPicker({ value }: { value: number }) {
  const router = useRouter();

  return (
    <label className="inline-flex items-center gap-2.5 text-sm font-medium text-muted">
      <span>Starting month</span>
      <select
        value={value}
        onChange={(e) => router.push(`/birthdays?month=${e.target.value}`)}
        className="field-control"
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
