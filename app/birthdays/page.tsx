import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readBirthdaysForMonths } from "@/lib/google";
import { MONTH_NAMES, ordinal, buildBirthdayMessage } from "@/lib/birthday";
import type { BirthdayPerson, MonthBirthdays } from "@/lib/types";
import CopyBirthdaysButton from "@/components/CopyBirthdaysButton";
import MonthPicker from "@/components/MonthPicker";
import MonthTabs from "@/components/MonthTabs";
import { GiftIcon } from "@/components/icons";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function BirthdayList({
  title,
  people,
  monthName,
}: {
  title: string;
  people: BirthdayPerson[];
  monthName: string;
}) {
  // Group by cell group, preserving sorted order within each group.
  const groups = new Map<string, BirthdayPerson[]>();
  for (const person of people) {
    const key = person.cellGroup || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(person);
  }
  // Sort group keys: named groups alphabetically, empty last.
  const sortedKeys = [...groups.keys()].sort((a, b) => {
    if (!a) return 1;
    if (!b) return -1;
    return a.localeCompare(b);
  });

  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {title}
        </h2>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
          {people.length}
        </span>
      </div>
      {people.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          No birthdays in {monthName}.
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {sortedKeys.map((key) => (
            <div
              key={key}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              {key && (
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {key}
                  </p>
                  <span className="text-xs text-slate-400">
                    {groups.get(key)!.length}{" "}
                    {groups.get(key)!.length === 1 ? "person" : "people"}
                  </span>
                </div>
              )}
              <ul className="divide-y divide-slate-100">
                {groups.get(key)!.map((person, i) => (
                  <li
                    key={`${person.name}-${i}`}
                    className="flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                        {initials(person.name)}
                      </span>
                      <span className="truncate text-sm font-medium text-slate-900">
                        {person.name}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                      {monthName}
                      {person.day != null ? ` ${ordinal(person.day)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default async function BirthdaysPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const session = await auth();
  if (!session?.user || session.error) {
    redirect("/login");
  }

  const now = new Date();
  const params = await searchParams;
  const requested = Number(params.month);
  const thisMonth =
    Number.isInteger(requested) && requested >= 1 && requested <= 12
      ? requested
      : now.getMonth() + 1; // 1-12
  const nextMonth = thisMonth === 12 ? 1 : thisMonth + 1;
  const thisMonthName = MONTH_NAMES[thisMonth - 1];
  const nextMonthName = MONTH_NAMES[nextMonth - 1];

  let thisData: MonthBirthdays = { newMembers: [], oldMembers: [] };
  let nextData: MonthBirthdays = { newMembers: [], oldMembers: [] };
  let error: string | null = null;
  try {
    const byMonth = await readBirthdaysForMonths(session.accessToken!, [
      thisMonth,
      nextMonth,
    ]);
    thisData = byMonth[thisMonth];
    nextData = byMonth[nextMonth];
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load birthdays";
  }

  const countOf = (data: MonthBirthdays) =>
    data.newMembers.length + data.oldMembers.length;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <GiftIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Upcoming Birthdays
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Members celebrating their birthday in {thisMonthName} and{" "}
              {nextMonthName}.
            </p>
          </div>
        </div>
        <MonthPicker value={thisMonth} />
      </div>

      {error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {error}
        </div>
      ) : (
        <MonthTabs
          thisMonthName={thisMonthName}
          nextMonthName={nextMonthName}
          thisMonthCount={countOf(thisData)}
          nextMonthCount={countOf(nextData)}
          thisMonthContent={
            <div className="flex flex-col gap-8">
              <BirthdayList
                title="New members"
                people={thisData.newMembers}
                monthName={thisMonthName}
              />
              <BirthdayList
                title="Old members"
                people={thisData.oldMembers}
                monthName={thisMonthName}
              />
              <div className="flex justify-center border-t border-slate-200 pt-6">
                <CopyBirthdaysButton
                  text={buildBirthdayMessage(thisData, thisMonth)}
                />
              </div>
            </div>
          }
          nextMonthContent={
            <div className="flex flex-col gap-8">
              <BirthdayList
                title="New members"
                people={nextData.newMembers}
                monthName={nextMonthName}
              />
              <BirthdayList
                title="Old members"
                people={nextData.oldMembers}
                monthName={nextMonthName}
              />
              <div className="flex justify-center border-t border-slate-200 pt-6">
                <CopyBirthdaysButton
                  text={buildBirthdayMessage(nextData, nextMonth)}
                />
              </div>
            </div>
          }
        />
      )}
    </div>
  );
}
