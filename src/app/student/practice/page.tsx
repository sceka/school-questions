import { UserRole } from "@/generated/prisma/enums";
import { FrontendAuthGate } from "@/components/auth/frontend-auth-gate";
import { AppShell } from "@/components/layout/app-shell";
import { PdfArchiveBrowser } from "@/components/practice/pdf-archive-browser";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { FRONTEND_STUDENT } from "@/lib/frontend-auth";
import { buildAppNav } from "@/lib/navigation";
import { getIccgArchiveWorkspace } from "@/server/services/iccg-archive";

export default async function StudentPracticePage() {
  const workspace = await getIccgArchiveWorkspace(FRONTEND_STUDENT.preferredName);
  const subjectCounts = workspace.items.reduce<Record<string, { label: string; count: number }>>(
    (counts, item) => {
      counts[item.subjectKey] = {
        label: item.subjectLabel,
        count: (counts[item.subjectKey]?.count ?? 0) + 1,
      };
      return counts;
    },
    {},
  );

  return (
    <FrontendAuthGate>
      <AppShell
        title="Baza zadataka"
        subtitle="Otvaraj zvanične PDF testove po predmetima, pregledaj ih direktno u aplikaciji i označavaj šta je završeno."
        userName={FRONTEND_STUDENT.fullName}
        role={UserRole.STUDENT}
        nav={buildAppNav(UserRole.STUDENT, "/student/practice")}
      >
        <div className="space-y-6">
        <Card className="space-y-4">
          <CardTitle>{workspace.studentName}, spremni su zvanični PDF testovi</CardTitle>
          <CardDescription>
            Trenutno je dostupno {workspace.items.length} PDF-ova iz zvanične ICCG arhive.
          </CardDescription>
          <div className="flex flex-wrap gap-2">
            {Object.entries(subjectCounts).map(([subjectKey, entry]) => (
              <Badge key={subjectKey} variant="accent">
                {entry.label}: {entry.count} PDF
              </Badge>
            ))}
          </div>
        </Card>

        {workspace.items.length > 0 ? (
          <PdfArchiveBrowser items={workspace.items} />
        ) : (
          <Card className="space-y-3">
            <CardTitle>Nema još dostupnih PDF-ova</CardTitle>
            <CardDescription>
              Kad se ICCG arhiva sinhronizuje, ovdje će se pojaviti svi dostupni
              zvanični testovi sa preview-om i prostorom za unos rješenja.
            </CardDescription>
          </Card>
        )}
        </div>
      </AppShell>
    </FrontendAuthGate>
  );
}
