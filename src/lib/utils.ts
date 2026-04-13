import { Subject } from "@/generated/prisma/enums";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function normalizeFreeText(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("sr-Latn-ME")
    .replace(/\s+/g, " ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function toNumber(value: unknown) {
  if (typeof value === "number") {
    return value;
  }

  if (
    value &&
    typeof value === "object" &&
    "toNumber" in value &&
    typeof value.toNumber === "function"
  ) {
    return value.toNumber();
  }

  const parsed = Number(value);

  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatDurationMinutes(minutes: number) {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (!remainingMinutes) {
    return `${hours} h`;
  }

  return `${hours} h ${remainingMinutes} min`;
}

export function formatPercent(value: number) {
  return `${Math.round(value)}%`;
}

export function formatSubject(subject: Subject) {
  switch (subject) {
    case Subject.NATIVE_LANGUAGE:
      return "Maternji jezik";
    case Subject.MATHEMATICS:
      return "Matematika";
    case Subject.ENGLISH:
      return "Engleski";
    default:
      return subject;
  }
}

export function startOfLocalDay(input: Date | string) {
  const date = typeof input === "string" ? new Date(input) : new Date(input);

  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isoDate(input: Date | string) {
  return startOfLocalDay(input).toISOString();
}
