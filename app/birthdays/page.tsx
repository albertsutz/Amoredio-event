import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { readBirthdaysForMonths } from "@/lib/google";
import { MONTH_NAMES, ordinal, buildBirthdayMessage } from "@/lib/birthday";
import type { BirthdayPerson, MonthBirthdays } from "@/lib/types";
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
        <h2 className="font-display text-2xl tracking-tight text-ink">
          {title}
        </h2>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-dark">
          {people.length}
        </span>
      </div>
      {people.length === 0 ? (
        <div className="surface p-6 text-sm text-muted">
          No birthdays in {monthName}.
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {sortedKeys.map((key) => (
            <div
              key={key}
              className="surface overflow-hidden"
            >
              {key && (
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-2.5">
                  <p className="text-xs font-semibold tracking-wide text-muted">
                    {key}
                  </p>
                  <span className="text-xs text-muted">
                    {groups.get(key)!.length}{" "}
                    {groups.get(key)!.length === 1 ? "person" : "people"}
                  </span>
                </div>
              )}
              <ul className="divide-y divide-line">
                {groups.get(key)!.map((person, i) => (
                  <li
                    key={`${person.name}-${i}`}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                        {initials(person.name)}
                      </span>
                      <span className="text-sm font-medium wrap-anywhere text-ink">
                        {person.name}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-canvas px-2.5 py-1 text-xs font-medium text-muted">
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

  function monthContent(data: MonthBirthdays, month: number, name: string) {
    return {
      name,
      count: countOf(data),
      copyText: buildBirthdayMessage(data, month),
      content: (
        <div className="grid gap-5 md:grid-cols-2 md:gap-6">
          <BirthdayList title="New members" people={data.newMembers} monthName={name} />
          <BirthdayList title="Old members" people={data.oldMembers} monthName={name} />
        </div>
      ),
    };
  }

  return (
    <div className="page-shell">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-line bg-[#f4e8e5] p-5 sm:mb-6 sm:rounded-3xl sm:p-8">
        <div>
          <span className="mb-3 grid size-10 place-items-center rounded-xl bg-paper text-accent-dark">
            <GiftIcon className="size-5" />
          </span>
          <h1 className="display-heading">Birthdays</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            Member birthdays in {thisMonthName} and {nextMonthName}.
          </p>
        </div>
        <MonthPicker value={thisMonth} />
      </div>

      {error ? (
        <div role="alert" className="page-error">{error}</div>
      ) : (
        <MonthTabs
          key={thisMonth}
          months={[
            monthContent(thisData, thisMonth, thisMonthName),
            monthContent(nextData, nextMonth, nextMonthName),
          ]}
        />
      )}
    </div>
  );
}
