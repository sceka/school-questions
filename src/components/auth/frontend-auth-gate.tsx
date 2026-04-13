"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

import {
  FRONTEND_AUTH_STORAGE_KEY,
  type FrontendAuthSession,
} from "@/lib/frontend-auth";

export function FrontendAuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const rawSession = window.localStorage.getItem(FRONTEND_AUTH_STORAGE_KEY);

    if (!rawSession) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    try {
      JSON.parse(rawSession) as FrontendAuthSession;
      setIsReady(true);
    } catch {
      window.localStorage.removeItem(FRONTEND_AUTH_STORAGE_KEY);
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [pathname, router]);

  if (!isReady) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white/90 p-6 text-sm text-slate-600 shadow-[0_18px_60px_-40px_rgba(15,23,42,0.35)]">
        Provjeravam prijavu...
      </div>
    );
  }

  return <>{children}</>;
}
