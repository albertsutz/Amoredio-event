"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  CheckIcon,
  PlusIcon,
  SparklesIcon,
  WalletIcon,
  XIcon,
} from "./icons";
import type { BudgetExpense, EventBudget as EventBudgetData, EventMeta } from "@/lib/types";

interface Props {
  eventId: string;
  initialMeta: EventMeta;
}

const MONEY = new Intl.NumberFormat("en-SG", {
  style: "currency",
  currency: "SGD",
  minimumFractionDigits: 2,
});

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/20";

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function newId() {
  return crypto.randomUUID();
}

export default function EventBudget({ eventId, initialMeta }: Props) {
  const router = useRouter();
  const [budget, setBudget] = useState<EventBudgetData>(initialMeta.budget);
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify(initialMeta.budget),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const dirty = JSON.stringify(budget) !== savedSnapshot;

  function updateBudget(updater: (prev: EventBudgetData) => EventBudgetData) {
    setBudget(updater);
    setJustSaved(false);
  }

  const totalSpent = useMemo(
    () =>
      round2(
        budget.expenses.reduce((sum, expense) => sum + expense.amount, 0),
      ),
    [budget.expenses],
  );
  const averageExpense =
    budget.expenses.length > 0
      ? round2(totalSpent / budget.expenses.length)
      : 0;

  function addExpense() {
    updateBudget((prev) => ({
      ...prev,
      expenses: [
        ...prev.expenses,
        { id: newId(), title: "", category: "", amount: 0, date: "" },
      ],
    }));
  }

  function updateExpense(id: string, patch: Partial<BudgetExpense>) {
    updateBudget((prev) => ({
      ...prev,
      expenses: prev.expenses.map((expense) =>
        expense.id === id ? { ...expense, ...patch } : expense,
      ),
    }));
  }

  function removeExpense(id: string) {
    updateBudget((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((expense) => expense.id !== id),
    }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setJustSaved(false);
    try {
      const res = await fetch(`/api/events/${eventId}/meta`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ budget }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save budget");
      const next = data.meta as EventMeta;
      setBudget(next.budget);
      setSavedSnapshot(JSON.stringify(next.budget));
      setJustSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save budget");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <WalletIcon className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Event budget
            </h2>
            <p className="text-xs text-slate-500">
              Track what the event costs — add each expense as it comes in.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {justSaved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
              <CheckIcon className="h-3.5 w-3.5" />
              Saved
            </span>
          )}
          {dirty && !justSaved && (
            <span className="text-xs text-amber-600">Unsaved changes</span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty || saving}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-accent/20 transition enabled:hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2"
          >
            {saving && (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            )}
            {saving ? "Saving…" : "Save budget"}
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
        >
          {error}
        </p>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <SummaryCard
          icon={<WalletIcon className="h-4 w-4" />}
          label="Total spent"
          value={MONEY.format(totalSpent)}
        />
        <SummaryCard
          icon={<CheckIcon className="h-4 w-4" />}
          label="Expenses"
          value={String(budget.expenses.length)}
        />
        <SummaryCard
          icon={<SparklesIcon className="h-4 w-4" />}
          label="Average expense"
          value={MONEY.format(averageExpense)}
        />
      </div>

      <div className="mt-5 rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Expenses</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Log each cost with an optional category and date.
            </p>
          </div>
          <button
            type="button"
            onClick={addExpense}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add expense
          </button>
        </div>

        {budget.expenses.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm">
              <WalletIcon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-medium text-slate-700">
              No expenses yet
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
              Add expenses like venue, catering, or materials to see the total
              cost of this event.
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {budget.expenses.map((expense) => (
              <li
                key={expense.id}
                className="rounded-xl border border-slate-200 p-3 transition hover:border-slate-300"
              >
                <div className="grid gap-2 sm:grid-cols-[1fr_150px_130px_150px_auto]">
                  <input
                    type="text"
                    value={expense.title}
                    onChange={(e) =>
                      updateExpense(expense.id, { title: e.target.value })
                    }
                    placeholder="What was it for?"
                    aria-label="Expense title"
                    className={`${INPUT} font-medium`}
                  />
                  <input
                    type="text"
                    value={expense.category}
                    onChange={(e) =>
                      updateExpense(expense.id, { category: e.target.value })
                    }
                    placeholder="Category"
                    aria-label="Expense category"
                    className={INPUT}
                  />
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      $
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={expense.amount}
                      onChange={(e) =>
                        updateExpense(expense.id, {
                          amount: round2(
                            Math.max(0, Number(e.target.value) || 0),
                          ),
                        })
                      }
                      aria-label="Expense amount"
                      className={`${INPUT} pl-6 text-right font-semibold`}
                    />
                  </div>
                  <input
                    type="date"
                    value={expense.date}
                    onChange={(e) =>
                      updateExpense(expense.id, { date: e.target.value })
                    }
                    aria-label="Expense date"
                    className={INPUT}
                  />
                  <button
                    type="button"
                    onClick={() => removeExpense(expense.id)}
                    aria-label="Remove expense"
                    className="flex h-8 w-8 items-center justify-center self-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex items-center gap-2 text-slate-400">
        {icon}
        <span className="text-xs font-medium text-slate-500">{label}</span>
      </div>
      <p className="mt-2 text-xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}
