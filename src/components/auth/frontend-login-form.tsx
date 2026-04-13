"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  FRONTEND_AUTH_STORAGE_KEY,
  FRONTEND_STUDENT,
} from "@/lib/frontend-auth";

export function FrontendLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState(FRONTEND_STUDENT.email);
  const [password, setPassword] = useState(FRONTEND_STUDENT.password);
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      email.trim().toLowerCase() !== FRONTEND_STUDENT.email ||
      password !== FRONTEND_STUDENT.password
    ) {
      setError("Pogrešan email ili lozinka.");
      return;
    }

    window.localStorage.setItem(
      FRONTEND_AUTH_STORAGE_KEY,
      JSON.stringify({
        email: FRONTEND_STUDENT.email,
        fullName: FRONTEND_STUDENT.fullName,
        preferredName: FRONTEND_STUDENT.preferredName,
        role: FRONTEND_STUDENT.role,
      }),
    );

    const nextPath =
      new URLSearchParams(window.location.search).get("next") || "/student";
    router.replace(nextPath);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block space-y-2">
        <span className="text-sm font-medium text-slate-700">Email</span>
        <input
          name="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none ring-0 transition focus:border-teal-400"
        />
      </label>
      <label className="block space-y-2">
        <span className="text-sm font-medium text-slate-700">Lozinka</span>
        <input
          name="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none ring-0 transition focus:border-teal-400"
        />
      </label>

      {error ? (
        <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        className="btn-primary w-full rounded-2xl px-4 py-3 text-sm font-semibold"
      >
        Uloguj se
      </button>
    </form>
  );
}
