"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { AnswerFormat, PracticeSource } from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import type {
  PracticeAttemptResultView,
  QuestionBankItemView,
} from "@/lib/types/domain";
import { formatSubject } from "@/lib/utils";

function isSingleOptionQuestion(item: QuestionBankItemView) {
  return item.answerFormat === AnswerFormat.SINGLE_OPTION;
}

export function QuestionBankCard({ item }: { item: QuestionBankItemView }) {
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [result, setResult] = useState<PracticeAttemptResultView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const toggleOption = (optionId: string) => {
    setError(null);
    setResult(null);

    if (isSingleOptionQuestion(item)) {
      setSelectedOptionIds([optionId]);
      return;
    }

    setSelectedOptionIds((current) =>
      current.includes(optionId)
        ? current.filter((entry) => entry !== optionId)
        : [...current, optionId],
    );
  };

  const submitAttempt = () => {
    if (selectedOptionIds.length === 0) {
      setError("Izaberi odgovor prije slanja.");
      return;
    }

    startTransition(async () => {
      setError(null);

      const response = await fetch("/api/attempts/submit", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          questionId: item.questionId,
          selectedOptionIds,
          durationMs: Date.now() - (startedAtRef.current ?? Date.now()),
          source: PracticeSource.MANUAL,
          subject: item.subject,
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Slanje odgovora nije uspjelo.");
        return;
      }

      setResult(payload);
      startedAtRef.current = Date.now();
    });
  };

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="accent">{formatSubject(item.subject)}</Badge>
        <Badge>{item.difficulty}</Badge>
        {item.sourceQuestionNumber ? <Badge>Pitanje {item.sourceQuestionNumber}</Badge> : null}
      </div>

      <div className="space-y-2">
        <CardTitle>{item.topic}</CardTitle>
        <CardDescription>{item.prompt}</CardDescription>
        {item.sourceTitle ? (
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-400">
            {item.sourceTitle}
          </p>
        ) : null}
      </div>

      <div className="space-y-3">
        {item.options.map((option) => {
          const isActive = selectedOptionIds.includes(option.id);

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggleOption(option.id)}
              className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                isActive
                  ? "border-teal-500 bg-teal-50"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                {option.optionKey}
              </span>
              <span className="text-sm leading-6 text-slate-700">{option.text}</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {result ? (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
            result.correctness
              ? "bg-teal-50 text-teal-900"
              : "bg-amber-50 text-amber-900"
          }`}
        >
          {result.correctness ? "Tačno." : "Netačno."}
        </div>
      ) : null}

      <button
        type="button"
        disabled={isPending}
        onClick={submitAttempt}
        className="btn-primary rounded-full px-5 py-3 text-sm font-semibold disabled:opacity-60"
      >
        {isPending ? "Provjeravam..." : "Pošalji odgovor"}
      </button>
    </Card>
  );
}
