"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { isTemporaryExpenseId } from "@/lib/receiptConfig";
import ReceiptUpload, { uploadBudgetReceipt, type QueuedReceipt } from "./ReceiptUpload";
import {
  CheckIcon,
  ExternalLinkIcon,
  PlusIcon,
  SparklesIcon,
  WalletIcon,
  XIcon,
} from "./icons";
import type { BudgetExpense, EventBudget as EventBudgetData, EventMeta, EventReceipts, ReceiptFile } from "@/lib/types";
import { MAX_BUDGET_EXPENSES } from "@/lib/types";

interface Props {
  eventId: string;
  initialMeta: EventMeta;
  receiptAccess: "enabled" | "disabled" | "sign-in";
}

const MONEY = new Intl.NumberFormat("en-SG", {
  style: "currency",
  currency: "SGD",
  minimumFractionDigits: 2,
});

const INPUT = "field-control w-full min-w-0";

type PendingReceipt = QueuedReceipt & { expenseId: string };

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function newId() {
  return crypto.randomUUID();
}

export default function EventBudget({ eventId, initialMeta, receiptAccess }: Props) {
  const router = useRouter();
  const [budget, setBudget] = useState<EventBudgetData>(initialMeta.budget);
  const [savedBudget, setSavedBudget] = useState<EventBudgetData>(initialMeta.budget);
  const [saving, setSaving] = useState<"budget" | "receipts" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [receipts, setReceipts] = useState<EventReceipts | null>(null);
  const [receiptError, setReceiptError] = useState("");
  const [receiptAttempts, setReceiptAttempts] = useState(0);
  const [queuedReceipts, setQueuedReceipts] = useState<PendingReceipt[]>([]);

  const dirty = JSON.stringify(budget) !== JSON.stringify(savedBudget);
  const needsExpenseIds = receiptAccess === "enabled" && savedBudget.expenses.some((expense) => isTemporaryExpenseId(expense.id));
  const hasBudgetChanges = dirty || needsExpenseIds;
  const hasQueuedReceipts = queuedReceipts.length > 0;
  let saveLabel = "Save budget";
  if (saving === "budget") saveLabel = "Saving budget…";
  else if (saving === "receipts") saveLabel = "Uploading receipts…";
  else if (hasQueuedReceipts) saveLabel = hasBudgetChanges ? "Save budget & upload" : "Retry receipts";
  const savedIds = new Set(savedBudget.expenses.map((expense) => expense.id));
  const receiptsByExpense = new Map<string, ReceiptFile[]>();
  for (const receipt of receipts?.receipts ?? []) {
    const linked = receiptsByExpense.get(receipt.expenseId);
    if (linked) linked.push(receipt);
    else receiptsByExpense.set(receipt.expenseId, [receipt]);
  }

  useEffect(() => {
    if (receiptAccess !== "enabled") return;
    const controller = new AbortController();
    async function loadReceipts() {
      try {
        const response = await fetch(`/api/events/${encodeURIComponent(eventId)}/receipts`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load receipts.");
        setReceipts(data);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setReceiptError(failure instanceof Error && !(failure instanceof SyntaxError)
            ? failure.message
            : "Could not load receipts.");
        }
      }
    }
    void loadReceipts();
    return () => controller.abort();
  }, [eventId, receiptAccess, receiptAttempts]);

  function addReceipt(receipt: ReceiptFile, folderUrl: string) {
    setReceipts((current) => current && ({
      ...current,
      folderUrl,
      receipts: [...current.receipts.filter((item) => item.id !== receipt.id), receipt],
    }));
  }

  function removeReceipt(receiptId: string) {
    setReceipts((current) => current && ({
      ...current,
      receipts: current.receipts.filter((receipt) => receipt.id !== receiptId),
    }));
  }

  function updateBudget(updater: (prev: EventBudgetData) => EventBudgetData) {
    setBudget(updater);
    setError(null);
    setSaveMessage("");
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
    setQueuedReceipts((current) => current.filter((receipt) => receipt.expenseId !== id));
  }

  function discardQueuedReceipt(id: string) {
    setQueuedReceipts((current) => current.filter((receipt) => receipt.id !== id));
  }

  async function handleSave() {
    setError(null);
    setSaveMessage("");
    if (hasBudgetChanges && budget.expenses.some((expense) =>
      !expense.title.trim() && !(Number.isFinite(expense.amount) && expense.amount > 0) &&
      queuedReceipts.some((receipt) => receipt.expenseId === expense.id))) {
      setError("Enter a title or amount for each expense with a receipt before saving.");
      return;
    }

    setSaving(hasBudgetChanges ? "budget" : "receipts");
    try {
      let pending = queuedReceipts;
      let indexPending = false;
      let persistedIds = savedIds;
      if (hasBudgetChanges) {
        const upgradedIds = new Map<string, string>();
        const expenses = budget.expenses.map((expense) => {
          if (!isTemporaryExpenseId(expense.id)) return expense;
          const id = newId();
          upgradedIds.set(expense.id, id);
          return { ...expense, id };
        });
        const res = await fetch(`/api/events/${encodeURIComponent(eventId)}/meta`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ budget: { expenses } }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.meta) throw new Error(data?.error || "Failed to save budget.");
        const next = data.meta as EventMeta;
        indexPending = data.indexPending;
        persistedIds = new Set(next.budget.expenses.map((expense) => expense.id));
        pending = pending.map((receipt) => ({ ...receipt, expenseId: upgradedIds.get(receipt.expenseId) ?? receipt.expenseId }));
        setQueuedReceipts(pending);
        setBudget(next.budget);
        setSavedBudget(next.budget);
      }

      if (pending.length > 0) setSaving("receipts");
      let uploadFailed = false;
      for (const receipt of pending) {
        try {
          if (!persistedIds.has(receipt.expenseId)) throw new Error("The expense could not be saved.");
          const uploaded = await uploadBudgetReceipt(eventId, receipt.expenseId, receipt);
          addReceipt(uploaded.receipt, uploaded.folderUrl);
          discardQueuedReceipt(receipt.id);
        } catch (failure) {
          uploadFailed = true;
          const message = failure instanceof Error ? failure.message : "Could not upload the receipt.";
          setQueuedReceipts((current) => current.map((item) => item.id === receipt.id ? { ...item, error: message } : item));
        }
      }
      const savedMessage = pending.length > 0 && !uploadFailed ? "Receipts uploaded" : "Budget saved";
      setSaveMessage(indexPending ? `${savedMessage}. The dashboard will catch up after syncing.` : savedMessage);
      if (hasBudgetChanges) router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save budget.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section id="event-budget" tabIndex={-1} aria-labelledby="event-budget-title" className="event-section surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-dark">
            <WalletIcon className="h-5 w-5" />
          </span>
          <div>
            <h2 id="event-budget-title" className="text-base font-semibold text-ink">
              Event budget
            </h2>
            <p className="mt-0.5 text-xs text-muted">Expenses in Singapore dollars</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span role="status" className="text-xs font-medium text-muted">
            {saveMessage || (dirty ? "Unsaved changes" : "")}
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={(!hasBudgetChanges && !hasQueuedReceipts) || saving !== null}
            className="primary-button"
          >
            {saving && (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            )}
            {saveLabel}
          </button>
        </div>
      </div>

      {(error || (!saving && queuedReceipts.some((receipt) => receipt.error))) && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
        >
          {error || "Some receipts still need to upload. Use the budget save button to try again."}
        </p>
      )}

      {receiptAccess === "sign-in" && (
        <p className="mt-3 text-sm text-muted">Sign out and sign in again to attach receipts.</p>
      )}

      {receiptAccess === "enabled" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <p>
            {receiptError || (receipts
              ? receipts.canUpload
                ? "Attach JPEG, PNG, WebP, or PDF receipts up to 4 MB to expenses."
                : "You need Google Drive write access to upload receipts."
              : "Loading receipts…")}
          </p>
          {receiptError && (
            <button type="button" className="secondary-button" onClick={() => {
              setReceiptError("");
              setReceiptAttempts((attempts) => attempts + 1);
            }}>
              Retry receipt list
            </button>
          )}
          {receipts?.folderUrl && (
            <a href={receipts.folderUrl} target="_blank" rel="noopener noreferrer" className="secondary-button">
              <ExternalLinkIcon className="size-4" /> Open reimbursements folder
            </a>
          )}
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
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

      <div className="mt-5 rounded-xl border border-line p-3 sm:p-5">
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
            disabled={saving !== null || budget.expenses.length >= MAX_BUDGET_EXPENSES}
            className="secondary-button"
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
                className="rounded-lg border border-line bg-white p-2.5 sm:p-3"
              >
                <fieldset disabled={saving !== null} className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.75fr)_minmax(8rem,1fr)_auto]">
                  <input
                    type="text"
                    value={expense.title}
                    onChange={(e) =>
                      updateExpense(expense.id, { title: e.target.value })
                    }
                    placeholder="What was it for?"
                    aria-label="Expense title"
                    className={`${INPUT} col-span-2 font-medium md:col-span-1`}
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
                    className="secondary-button size-10 self-center justify-self-end p-0 text-accent-dark"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </fieldset>
                {receiptAccess === "enabled" && receipts && (
                  <ReceiptUpload
                    eventId={eventId}
                    expenseId={expense.id}
                    receipts={receiptsByExpense.get(expense.id) ?? []}
                    canUpload={receipts.canUpload}
                    disabled={saving !== null}
                    queued={queuedReceipts.filter((receipt) => receipt.expenseId === expense.id)}
                    onQueue={!savedIds.has(expense.id) || isTemporaryExpenseId(expense.id)
                      ? (receipt) => {
                        setSaveMessage("");
                        setQueuedReceipts((current) => [...current, { ...receipt, expenseId: expense.id }]);
                      }
                      : undefined}
                    onDiscard={discardQueuedReceipt}
                    onUpload={addReceipt}
                    onRemove={removeReceipt}
                  />
                )}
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
    <div className="rounded-xl border border-line bg-canvas px-3 py-3 first:col-span-2 sm:p-4 sm:first:col-span-1">
      <div className="flex items-center gap-2 text-accent-dark">
        {icon}
        <span className="text-xs font-medium text-muted">{label}</span>
      </div>
      <p className="mt-1.5 text-xl font-semibold text-ink tabular-nums">{value}</p>
    </div>
  );
}
