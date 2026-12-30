export const MAX_RECEIPT_BYTES = 4_000_000;
export const RECEIPT_FILE_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
export const TEMPORARY_EXPENSE_PREFIX = "amoredio-unsaved-expense-";

export function isTemporaryExpenseId(id: string) {
  return id.startsWith(TEMPORARY_EXPENSE_PREFIX);
}
