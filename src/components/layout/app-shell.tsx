import Link from "next/link";
import type { ReactNode } from "react";

import { UserRole } from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  active?: boolean;
};

const roleLabel: Record<UserRole, string> = {
  [UserRole.STUDENT]: "Student",
  [UserRole.GUARDIAN]: "Guardian",
  [UserRole.CONTENT_ADMIN]: "Content Admin",
  [UserRole.SUPER_ADMIN]: "Super Admin",
};

export function AppShell({
  title,
  subtitle,
  userName,
  role,
  nav,
  children,
}: {
  title: string;
  subtitle: string;
  userName: string;
  role: UserRole;
  nav: NavItem[];
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.12),_transparent_35%),linear-gradient(180deg,_#f7fafc_0%,_#eef2f7_100%)]">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="rounded-[2rem] border border-white/70 bg-white/80 px-6 py-5 shadow-[0_20px_70px_-45px_rgba(15,23,42,0.55)] backdrop-blur">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">
                  School Questions
                </p>
                <Badge variant="accent">{roleLabel[role]}</Badge>
              </div>
              <div>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
                  {title}
                </h1>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                  {subtitle}
                </p>
              </div>
            </div>
            <div className="space-y-3 lg:text-right">
              <p className="text-sm font-medium text-slate-700">{userName}</p>
              <nav className="flex flex-wrap gap-2 lg:justify-end">
                {nav.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                      item.active ? "btn-primary" : "btn-soft",
                    )}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>
          </div>
        </header>
        <main className="flex-1 py-8">{children}</main>
      </div>
    </div>
  );
}
