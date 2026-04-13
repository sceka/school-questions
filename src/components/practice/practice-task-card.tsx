"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  AnswerFormat,
  PracticeSource,
  Subject,
  TaskType,
} from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import type {
  PracticeAttemptResultView,
  PracticePlanItemView,
} from "@/lib/types/domain";
import { formatDurationMinutes, formatSubject } from "@/lib/utils";

function isSingleOptionQuestion(item: PracticePlanItemView) {
  return item.question?.answerFormat === AnswerFormat.SINGLE_OPTION;
}

function isTextQuestion(item: PracticePlanItemView) {
  return (
    item.question?.answerFormat === AnswerFormat.FREE_TEXT ||
    item.question?.answerFormat === AnswerFormat.ESSAY_TEXT ||
    item.question?.taskType === TaskType.GRAMMAR_TRANSFORMATION ||
    item.question?.taskType === TaskType.WRITING ||
    item.question?.taskType === TaskType.OPEN_RESPONSE ||
    item.question?.taskType === TaskType.SHORT_ANSWER ||
    item.question?.taskType === TaskType.VOCABULARY
  );
}

function isNumericQuestion(item: PracticePlanItemView) {
  return item.question?.answerFormat === AnswerFormat.NUMERIC;
}

function buildAnswerPlaceholder(item: PracticePlanItemView) {
  if (item.subject === Subject.ENGLISH) {
    return "Napiši odgovor direktno ovdje na platformi.";
  }

  if (item.subject === Subject.MATHEMATICS) {
    return "Upiši rezultat ili korake ukratko.";
  }

  return "Upiši kratak odgovor.";
}

export function PracticeTaskCard({ item }: { item: PracticePlanItemView }) {
  const router = useRouter();
  const [textAnswer, setTextAnswer] = useState("");
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [confidenceRating, setConfidenceRating] = useState("3");
  const [result, setResult] = useState<PracticeAttemptResultView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const toggleOption = (optionId: string) => {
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

  const submitAttempt = (skip = false) => {
    const question = item.question;

    if (!question) {
      return;
    }

    startTransition(async () => {
      setError(null);

      const formData = new FormData();
      formData.set("dailyPlanId", item.dailyPlanId);
      formData.set("dailyPlanItemId", item.id);
      formData.set("questionId", question.questionId);
      formData.set("source", PracticeSource.DAILY_PLAN);
      formData.set("subject", item.subject);
      formData.set("confidenceRating", confidenceRating);
      formData.set(
        "durationMs",
        String(Date.now() - (startedAtRef.current ?? Date.now())),
      );
      formData.set("skipped", skip ? "true" : "false");

      if (textAnswer.trim().length > 0) {
        formData.set("rawAnswer", textAnswer.trim());
      }

      for (const optionId of selectedOptionIds) {
        formData.append("selectedOptionIds", optionId);
      }

      const files = fileInputRef.current?.files;

      if (files) {
        Array.from(files)
          .slice(0, 3)
          .forEach((file) => {
            formData.append("images", file);
          });
      }

      const response = await fetch("/api/attempts/submit", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Slanje pokušaja nije uspjelo.");
        return;
      }

      setResult(payload);
      startedAtRef.current = Date.now();
      router.refresh();
    });
  };

  if (!item.question) {
    return (
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">{formatSubject(item.subject)}</Badge>
          <Badge>{item.difficulty}</Badge>
        </div>
        <CardTitle>{item.topic}</CardTitle>
        <CardDescription>{item.prompt}</CardDescription>
        <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
          Ovo je review blok bez konkretnog pitanja. Koristi ga za kratko
          ponavljanje pravila ili usmeno prepričavanje gradiva.
        </div>
      </Card>
    );
  }

  const question = item.question;

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="accent">{formatSubject(item.subject)}</Badge>
        <Badge>{item.difficulty}</Badge>
        {item.subject === Subject.ENGLISH ? (
          <Badge variant="accent">Radi se na platformi</Badge>
        ) : null}
      </div>

      <div className="space-y-2">
        <CardTitle>{item.topic}</CardTitle>
        <CardDescription>{question.prompt}</CardDescription>
      </div>

      {question.options.length > 0 ? (
        <div className="space-y-3">
          {question.options.map((option) => {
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
      ) : null}

      {isTextQuestion(item) ? (
        <label className="block space-y-2">
          <span className="text-sm font-medium text-slate-700">Odgovor</span>
          <textarea
            value={textAnswer}
            onChange={(event) => setTextAnswer(event.target.value)}
            rows={item.subject === Subject.ENGLISH ? 5 : 4}
            placeholder={buildAnswerPlaceholder(item)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-teal-400"
          />
        </label>
      ) : null}

      {isNumericQuestion(item) ? (
        <label className="block space-y-2">
          <span className="text-sm font-medium text-slate-700">Numerički odgovor</span>
          <input
            value={textAnswer}
            onChange={(event) => setTextAnswer(event.target.value)}
            inputMode="numeric"
            placeholder="Upiši broj"
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-teal-400"
          />
        </label>
      ) : null}

      <div className="grid gap-4 md:grid-cols-[1fr_180px]">
        <label className="block space-y-2">
          <span className="text-sm font-medium text-slate-700">
            Dodaj fotografiju sveske
          </span>
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="block w-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-500"
          />
          <p className="text-xs text-slate-500">
            Korisno za matematiku, pismene zadatke ili kada želiš da sačuvaš rad iz sveske.
          </p>
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-medium text-slate-700">Sigurnost</span>
          <select
            value={confidenceRating}
            onChange={(event) => setConfidenceRating(event.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-teal-400"
          >
            <option value="1">1 / nijesam sigurna</option>
            <option value="2">2 / slabo</option>
            <option value="3">3 / osrednje</option>
            <option value="4">4 / prilično</option>
            <option value="5">5 / sigurna</option>
          </select>
        </label>
      </div>

      <div className="rounded-2xl bg-slate-50 p-4">
        <p className="text-sm font-medium text-slate-800">Zašto je izabrano</p>
        <p className="mt-1 text-sm leading-6 text-slate-600">{item.selectionReason}</p>
        <p className="mt-2 text-xs text-slate-500">
          Procijenjeno vrijeme: {formatDurationMinutes(item.estimatedDurationMinutes)}
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {result ? (
        <div
          className={`space-y-3 rounded-2xl px-4 py-4 text-sm ${
            result.correctness
              ? "bg-teal-50 text-teal-900"
              : "bg-amber-50 text-amber-900"
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            <p className="font-semibold">{result.feedbackSummary}</p>
            <Badge variant={result.correctness ? "accent" : "warn"}>
              {result.awardedPoints}/{result.possiblePoints}
            </Badge>
          </div>
          {result.feedbackDetailed ? <p>{result.feedbackDetailed}</p> : null}
          {result.attachments.length > 0 ? (
            <div className="space-y-2">
              <p className="font-medium">Sačuvane fotografije</p>
              <div className="flex flex-wrap gap-2">
                {result.attachments.map((attachment) => (
                  <a
                    key={attachment.id}
                    href={attachment.publicUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200"
                  >
                    {attachment.fileName}
                  </a>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={isPending}
          onClick={() => submitAttempt(false)}
          className="btn-primary rounded-full px-5 py-3 text-sm font-semibold disabled:opacity-60"
        >
          {isPending ? "Šaljem..." : "Pošalji odgovor"}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => submitAttempt(true)}
          className="btn-soft rounded-full px-5 py-3 text-sm font-semibold disabled:opacity-60"
        >
          Označi kao preskočeno
        </button>
      </div>
    </Card>
  );
}
