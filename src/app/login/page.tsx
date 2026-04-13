import Link from "next/link";

import { FrontendLoginForm } from "@/components/auth/frontend-login-form";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { FRONTEND_STUDENT } from "@/lib/frontend-auth";

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,_#f8fafc_0%,_#eef2f7_100%)] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="flex flex-col justify-between bg-slate-950 text-white">
          <div className="space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-teal-200">
              Frontend Only
            </p>
            <div className="space-y-4">
              <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
                Jednostavan login bez baze i bez backend komplikacija.
              </h1>
              <p className="max-w-xl text-base leading-7 text-slate-300">
                Aplikacija sada radi kao statični frontend: prijava se čuva u browseru,
                a PDF status i bilješke ostaju lokalno na uređaju.
              </p>
            </div>
          </div>
          <div className="grid gap-3 text-sm text-slate-300">
            <div className="rounded-2xl bg-white/8 p-4">
              Email: `{FRONTEND_STUDENT.email}`
            </div>
            <div className="rounded-2xl bg-white/8 p-4">
              Lozinka: `{FRONTEND_STUDENT.password}`
            </div>
          </div>
        </Card>

        <Card className="flex flex-col justify-center">
          <div className="space-y-6">
            <div className="space-y-2">
              <CardTitle>Prijava</CardTitle>
              <CardDescription>
                Otvara samo studentski dio aplikacije, bez admin i guardian tokova.
              </CardDescription>
            </div>

            <FrontendLoginForm />

            <p className="text-sm text-slate-500">
              Ako želiš, možeš otvoriti i{" "}
              <Link href="/" className="font-medium text-slate-900 underline">
                početnu stranicu
              </Link>
              .
            </p>
          </div>
        </Card>
      </div>
    </main>
  );
}
