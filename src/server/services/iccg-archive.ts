import { readFile } from "node:fs/promises";
import path from "node:path";

import { Subject } from "@/generated/prisma/enums";
import type {
  ArchivePdfItemView,
  ArchivePdfWorkspaceView,
} from "@/lib/types/domain";
import {
  DEFAULT_OUTPUT_DIR,
  type EnrichedManifestRow,
  type QuestionDatasetRow,
} from "../../../scripts/iccg-archive/shared";

const MANIFEST_PATH = path.join(DEFAULT_OUTPUT_DIR, "manifest.json");
const QUESTIONS_PATH = path.join(DEFAULT_OUTPUT_DIR, "questions.ndjson");

const subjectOrder: Record<Subject, number> = {
  [Subject.NATIVE_LANGUAGE]: 0,
  [Subject.MATHEMATICS]: 1,
  [Subject.ENGLISH]: 2,
};

export async function getIccgArchiveWorkspace(
  studentName: string,
): Promise<ArchivePdfWorkspaceView> {
  const [manifest, questions] = await Promise.all([
    readJsonFile<EnrichedManifestRow[]>(MANIFEST_PATH),
    readNdjson<QuestionDatasetRow>(QUESTIONS_PATH),
  ]);

  const taskCountsByPdfUrl = buildTaskCountsByPdfUrl(questions);
  const eligibleRows = manifest.filter(
    (row) =>
      row.role === "test" &&
      row.downloadStatus === "downloaded" &&
      row.archiveRelativePath &&
      row.languageVariant === "MAIN" &&
      mapArchiveSubject(row.subject) !== null,
  );

  const resolvedItems = await Promise.all(
    eligibleRows.map(async (row): Promise<ArchivePdfItemView | null> => {
      const relativePath = row.archiveRelativePath;

      if (!relativePath) {
        return null;
      }

      const subjectCode = mapArchiveSubject(row.subject);
      const subjectLabel = buildSubjectLabel(row, subjectCode);
      const taskCount =
        taskCountsByPdfUrl.get(row.pdfUrl) ??
        (await estimateTaskCountFromTextFile(row.localTextPath));

      return {
        id: createPdfId(row),
        subjectCode,
        subjectKey: slugifySubjectLabel(subjectLabel),
        subjectLabel,
        title: buildPdfTitle(row, subjectLabel),
        year: row.year,
        term: row.term,
        variant: row.testVariant,
        languageVariant: row.languageVariant,
        pageCount: row.pdfPages,
        taskCount,
        previewUrl: `/iccg-archive/${relativePath.replaceAll("\\", "/")}`,
        sourceUrl: row.pdfUrl,
      };
    }),
  );

  const items = resolvedItems
    .filter((item): item is ArchivePdfItemView => item !== null)
    .sort(compareArchiveItems);

  return {
    studentName,
    items,
  };
}

function createPdfId(row: EnrichedManifestRow) {
  return [
    row.subject,
    row.year ?? "unknown-year",
    row.term,
    row.testVariant ?? "main",
    row.languageVariant,
    row.filename,
  ].join(":");
}

function buildPdfTitle(row: EnrichedManifestRow, subjectLabel: string) {
  const parts = [
    subjectLabel,
    row.term !== "Unknown" ? row.term : null,
    row.year ? String(row.year) : null,
    row.testVariant ? `Varijanta ${row.testVariant}` : null,
    row.languageVariant === "ALB" ? "Alb" : null,
  ].filter(Boolean);

  return parts.join(" · ");
}

function compareArchiveItems(left: ArchivePdfItemView, right: ArchivePdfItemView) {
  const leftOrder = left.subjectCode ? subjectOrder[left.subjectCode] : 99;
  const rightOrder = right.subjectCode ? subjectOrder[right.subjectCode] : 99;
  const subjectDiff = leftOrder - rightOrder;

  if (subjectDiff !== 0) {
    return subjectDiff;
  }

  const labelDiff = left.subjectLabel.localeCompare(right.subjectLabel, "sr-Latn-ME");

  if (labelDiff !== 0) {
    return labelDiff;
  }

  const yearDiff = (right.year ?? 0) - (left.year ?? 0);

  if (yearDiff !== 0) {
    return yearDiff;
  }

  const termDiff = left.term.localeCompare(right.term, "sr-Latn-ME");

  if (termDiff !== 0) {
    return termDiff;
  }

  return left.title.localeCompare(right.title, "sr-Latn-ME");
}

function buildTaskCountsByPdfUrl(rows: QuestionDatasetRow[]) {
  const taskNumbersByPdfUrl = new Map<string, Set<string>>();

  for (const row of rows) {
    const taskNumber = extractTopLevelTaskNumber(row.questionNumber);

    if (!taskNumber) {
      continue;
    }

    const current = taskNumbersByPdfUrl.get(row.sourcePdfUrl) ?? new Set<string>();
    current.add(taskNumber);
    taskNumbersByPdfUrl.set(row.sourcePdfUrl, current);
  }

  return new Map(
    Array.from(taskNumbersByPdfUrl.entries()).map(([pdfUrl, taskNumbers]) => [
      pdfUrl,
      taskNumbers.size,
    ]),
  );
}

function extractTopLevelTaskNumber(value: string) {
  const match = value.match(/^(\d+)(?:\.\d+)?\.$/);

  if (!match || match[1] === "0") {
    return null;
  }

  return match[1];
}

function mapArchiveSubject(subject: EnrichedManifestRow["subject"]) {
  switch (subject) {
    case "CSBH":
      return Subject.NATIVE_LANGUAGE;
    case "Mathematics":
      return Subject.MATHEMATICS;
    case "English":
      return Subject.ENGLISH;
    default:
      return null;
  }
}

function buildSubjectLabel(row: EnrichedManifestRow, subjectCode: Subject | null) {
  if (subjectCode === Subject.NATIVE_LANGUAGE) {
    return "Maternji jezik";
  }

  if (subjectCode === Subject.MATHEMATICS) {
    return "Matematika";
  }

  if (subjectCode === Subject.ENGLISH) {
    return "Engleski jezik";
  }

  return normalizeSubjectLabel(row.linkText) || normalizeSubjectLabel(row.postTitle) || "Ostalo";
}

function normalizeSubjectLabel(value: string) {
  return value
    .replace(/\s+/g, " ")
    .replace(/–/g, "-")
    .trim();
}

function slugifySubjectLabel(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function estimateTaskCountFromTextFile(filePath: string | null) {
  if (!filePath) {
    return 0;
  }

  const content = await readFile(filePath, "utf8");
  const normalized = content.replace(/--\s*\d+\s+of\s+\d+\s*--/gi, " ");
  const topLevelNumbers = new Set<string>();

  for (const match of normalized.matchAll(/(?:^|\n)\s*(\d{1,2})(?:\.\d+)?\./g)) {
    const number = Number(match[1]);

    if (number >= 1 && number <= 40) {
      topLevelNumbers.add(match[1]);
    }
  }

  return topLevelNumbers.size;
}

async function readJsonFile<T>(filePath: string) {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function readNdjson<T>(filePath: string) {
  const content = await readFile(filePath, "utf8");

  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}
