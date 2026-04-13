import Link from "next/link";

import { UserRole } from "@/generated/prisma/enums";
import { FrontendAuthGate } from "@/components/auth/frontend-auth-gate";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { FRONTEND_STUDENT } from "@/lib/frontend-auth";
import { buildAppNav } from "@/lib/navigation";
import { getIccgArchiveWorkspace } from "@/server/services/iccg-archive";

const subjectOrder = {
  "Maternji jezik": 0,
  Matematika: 1,
  "Engleski jezik": 2,
} as const;

export default async function StudentDashboardPage() {
  const workspace = await getIccgArchiveWorkspace(FRONTEND_STUDENT.preferredName);
  const subjectCounts = Object.values(
    workspace.items.reduce<Record<string, { label: string; count: number }>>(
      (counts, item) => {
        counts[item.subjectKey] = {
          label: item.subjectLabel,
          count: (counts[item.subjectKey]?.count ?? 0) + 1,
        };
        return counts;
      },
      {},
    ),
  ).sort(
    (left, right) =>
      (subjectOrder[left.label as keyof typeof subjectOrder] ?? 99) -
      (subjectOrder[right.label as keyof typeof subjectOrder] ?? 99),
  );

  const yearValues = workspace.items
    .map((item) => item.year)
    .filter((year): year is number => year != null);
  const distinctYears = new Set(yearValues);
  const minYear = yearValues.length > 0 ? Math.min(...yearValues) : null;
  const maxYear = yearValues.length > 0 ? Math.max(...yearValues) : null;

  return (
    <FrontendAuthGate>
      <AppShell
        title={`Zdravo, ${workspace.studentName}`}
        subtitle="Dashboard je sada sveden na zvaničnu PDF arhivu i brz ulaz u testove."
        userName={FRONTEND_STUDENT.fullName}
        role={UserRole.STUDENT}
        nav={buildAppNav(UserRole.STUDENT, "/student")}
      >
        <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="space-y-2">
            <CardDescription>Ukupno PDF-ova</CardDescription>
            <CardTitle className="text-3xl">{workspace.items.length}</CardTitle>
          </Card>
          <Card className="space-y-2">
            <CardDescription>Predmeti</CardDescription>
            <CardTitle className="text-3xl">{subjectCounts.length}</CardTitle>
          </Card>
          <Card className="space-y-2">
            <CardDescription>Godine</CardDescription>
            <CardTitle className="text-3xl">
              {distinctYears.size}
              {minYear && maxYear ? (
                <span className="ml-2 text-sm font-medium text-slate-500">
                  {minYear}-{maxYear}
                </span>
              ) : null}
            </CardTitle>
          </Card>
        </div>

        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <CardTitle>Zvanična PDF arhiva</CardTitle>
              <CardDescription>
                Sve je sada organizovano oko zvaničnih testova. Otvori PDF, označi kad
                završiš i ostavi kratku bilješku.
              </CardDescription>
            </div>
            <Link
              href="/student/practice"
              className="btn-primary rounded-full px-5 py-3 text-sm font-semibold"
            >
              Otvori zadatke
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            {subjectCounts.map((entry) => (
              <Badge key={entry.label} variant="accent">
                {entry.label}: {entry.count} PDF
              </Badge>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <CardTitle>Po predmetima</CardTitle>
          <div className="grid gap-4 md:grid-cols-3">
            {subjectCounts.map((entry) => (
              <div
                key={entry.label}
                className="rounded-3xl border border-slate-200 bg-slate-50/80 p-5"
              >
                <p className="text-sm font-medium text-slate-500">{entry.label}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {entry.count} PDF
                </p>
              </div>
            ))}
          </div>
        </Card>
        </div>
      </AppShell>
    </FrontendAuthGate>
  );
}
