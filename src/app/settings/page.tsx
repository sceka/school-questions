import { AppShell } from "@/components/layout/app-shell";
import { FrontendAuthGate } from "@/components/auth/frontend-auth-gate";
import { FrontendLogoutButton } from "@/components/auth/frontend-logout-button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { UserRole } from "@/generated/prisma/enums";
import { FRONTEND_STUDENT } from "@/lib/frontend-auth";
import { buildAppNav } from "@/lib/navigation";

export default function SettingsPage() {
  return (
    <FrontendAuthGate>
      <AppShell
        title="Settings"
        subtitle="Frontend-only podešavanja: jednostavan prikaz naloga i lokalna odjava."
        userName={FRONTEND_STUDENT.fullName}
        role={UserRole.STUDENT}
        nav={buildAppNav(UserRole.STUDENT, "/settings")}
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <CardTitle>Nalog</CardTitle>
            <CardDescription>Email: {FRONTEND_STUDENT.email}</CardDescription>
            <CardDescription>Uloga: Student</CardDescription>
          </Card>
          <Card className="space-y-4">
            <CardTitle>Odjava</CardTitle>
            <CardDescription>
              Prijava se čuva samo u browseru, pa se odjava svodi na brisanje lokalne
              sesije.
            </CardDescription>
            <FrontendLogoutButton />
          </Card>
        </div>
      </AppShell>
    </FrontendAuthGate>
  );
}
