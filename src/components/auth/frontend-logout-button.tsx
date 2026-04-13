"use client";

import { useRouter } from "next/navigation";

import { FRONTEND_AUTH_STORAGE_KEY } from "@/lib/frontend-auth";

export function FrontendLogoutButton() {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        window.localStorage.removeItem(FRONTEND_AUTH_STORAGE_KEY);
        router.replace("/login");
      }}
      className="btn-primary rounded-2xl px-4 py-3 text-sm font-semibold"
    >
      Odjavi se
    </button>
  );
}
