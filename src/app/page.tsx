import Link from "next/link";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";

export default function Home() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.16),_transparent_30%),linear-gradient(180deg,_#f8fafc_0%,_#eef2f7_100%)] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-10">
        <section className="rounded-[2.5rem] border border-white/80 bg-white/82 p-8 shadow-[0_28px_90px_-50px_rgba(15,23,42,0.45)] backdrop-blur sm:p-12">
          <div className="grid gap-10 lg:grid-cols-[1.3fr_0.9fr] lg:items-end">
            <div className="space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">
                School Questions
              </p>
              <div className="space-y-4">
                <h1 className="max-w-4xl text-4xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-6xl">
                  Zvanični PDF testovi za eksterni, bez haosa i bez komplikacija.
                </h1>
                <p className="max-w-2xl text-lg leading-8 text-slate-600">
                  Jednostavan frontend za pregled svih godina iz maternjeg,
                  matematike i engleskog, sa lokalnim bilješkama i označavanjem
                  završenih PDF-ova.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="btn-primary rounded-full px-6 py-3 text-sm font-semibold"
                >
                  Otvori login
                </Link>
                <Link
                  href="/student"
                  className="btn-secondary rounded-full px-6 py-3 text-sm font-semibold"
                >
                  Student dashboard
                </Link>
              </div>
            </div>
            <Card className="space-y-4 bg-slate-950 text-white">
              <CardTitle className="text-white">Svedeno na ono što stvarno treba</CardTitle>
              <CardDescription className="text-slate-300">
                Fokus je sada samo na testovima, PDF preview-u i jednostavnom
                praćenju šta je završeno.
              </CardDescription>
              <div className="grid gap-3 text-sm text-slate-200">
                <div className="rounded-2xl bg-white/8 p-4">
                  3 glavna predmeta su skupljena na jednom mjestu.
                </div>
                <div className="rounded-2xl bg-white/8 p-4">
                  Login radi bez baze, samo kroz browser.
                </div>
                <div className="rounded-2xl bg-white/8 p-4">
                  Notes i završeni PDF-ovi se čuvaju lokalno.
                </div>
              </div>
            </Card>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-3">
          {[
            {
              title: "Login",
              description:
                "Jedan studentski nalog, bez baze i bez dodatnih korisničkih uloga.",
            },
            {
              title: "PDF arhiva",
              description:
                "Preview i originalni PDF za sve dostupne godine iz tri glavna predmeta.",
            },
            {
              title: "Lokalni progres",
              description:
                "Završeno i notes ostaju sačuvani u browseru, bez servera.",
            },
          ].map((item) => (
            <Card key={item.title} className="space-y-3">
              <CardTitle>{item.title}</CardTitle>
              <CardDescription>{item.description}</CardDescription>
            </Card>
          ))}
        </section>
      </div>
    </main>
  );
}
