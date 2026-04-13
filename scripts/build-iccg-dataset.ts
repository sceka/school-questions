import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";

import {
  DEFAULT_OUTPUT_DIR,
  getStringArg,
  normalizeWhitespace,
  parseArgs,
  readJsonFile,
  stripHtml,
  type EnrichedManifestRow,
  type QuestionDatasetRow,
} from "./iccg-archive/shared";

type DatasetSubjectCode = "NATIVE_LANGUAGE" | "MATHEMATICS" | "ENGLISH";

type Dataset = {
  subjects: Array<{
    code: DatasetSubjectCode;
    name: string;
    shortLabel: string;
  }>;
  topics: Array<{
    subject: DatasetSubjectCode;
    slug: string;
    name: string;
    gradeTags: number[];
  }>;
  exams: Array<{
    key: string;
    subject: DatasetSubjectCode;
    title: string;
    year: number;
    season: string;
    durationMinutes?: number;
  }>;
  questions: Array<{
    subject: DatasetSubjectCode;
    topicSlug: string;
    sourceExamKey: string;
    sourceQuestionNumber: string;
    taskType: "MULTIPLE_CHOICE";
    answerFormat: "SINGLE_OPTION";
    cognitiveLevel: "UNDERSTAND" | "APPLY";
    difficulty: "EASY" | "MEDIUM" | "HARD";
    gradeFoundation: number;
    originalText: string;
    normalizedPrompt: string;
    canonicalAnswer: string;
    points: number;
    options: Array<{
      key: string;
      text: string;
      isCorrect: boolean;
    }>;
  }>;
  explanations: Array<{
    scope: "QUESTION";
    type: "CANONICAL_SHORT";
    sourceQuestionNumber: string;
    shortText: string;
  }>;
};

type EligibleQuestion = {
  examKey: string;
  subject: DatasetSubjectCode;
  topicSlug: string;
  topicName: string;
  sourceQuestionNumber: string;
  prompt: string;
  options: Array<{ key: string; text: string }>;
  canonicalAnswer: string;
  points: number;
  cognitiveLevel: "UNDERSTAND" | "APPLY";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  year: number;
  term: string;
};

type QuestionWithContext = QuestionDatasetRow & {
  parentSection: string | null;
  examKey: string;
};

const SUBJECT_CONFIG: Record<
  DatasetSubjectCode,
  { name: string; shortLabel: string }
> = {
  NATIVE_LANGUAGE: {
    name: "Crnogorski / srpski / bosanski / hrvatski jezik i književnost",
    shortLabel: "CSBH",
  },
  MATHEMATICS: {
    name: "Matematika",
    shortLabel: "Mat",
  },
  ENGLISH: {
    name: "Engleski jezik",
    shortLabel: "Eng",
  },
};

export async function buildIccgDataset(options?: {
  outDir?: string;
  outputFile?: string;
}) {
  const outDir = options?.outDir ?? DEFAULT_OUTPUT_DIR;
  const outputFile =
    options?.outputFile ?? path.join(process.cwd(), "data", "iccg-dataset.json");

  const manifest = await readJsonFile<EnrichedManifestRow[]>(
    path.join(outDir, "manifest.json"),
  );
  const questions = await readNdjson<QuestionDatasetRow>(
    path.join(outDir, "questions.ndjson"),
  );

  const scoringTextByPdfUrl = new Map<string, string>();

  for (const row of manifest) {
    if (
      row.role !== "scoring" ||
      row.downloadStatus !== "downloaded" ||
      !row.localTextPath
    ) {
      continue;
    }

    scoringTextByPdfUrl.set(row.pdfUrl, await readFile(row.localTextPath, "utf8"));
  }

  const questionsWithContext = attachContext(questions);
  const eligible: EligibleQuestion[] = [
    ...buildMathematicsQuestions(questionsWithContext, scoringTextByPdfUrl),
    ...buildEnglishQuestions(questionsWithContext, scoringTextByPdfUrl),
  ].filter(isUsableEligibleQuestion);

  const topics = new Map<string, { subject: DatasetSubjectCode; slug: string; name: string }>();
  const exams = new Map<
    string,
    { key: string; subject: DatasetSubjectCode; title: string; year: number; season: string }
  >();

  for (const question of eligible) {
    topics.set(`${question.subject}:${question.topicSlug}`, {
      subject: question.subject,
      slug: question.topicSlug,
      name: question.topicName,
    });

    exams.set(question.examKey, {
      key: question.examKey,
      subject: question.subject,
      title: `${SUBJECT_CONFIG[question.subject].name} · ${question.term} ${question.year}`,
      year: question.year,
      season: question.term,
    });
  }

  const dataset: Dataset = {
    subjects: (Object.keys(SUBJECT_CONFIG) as DatasetSubjectCode[]).map((code) => ({
      code,
      name: SUBJECT_CONFIG[code].name,
      shortLabel: SUBJECT_CONFIG[code].shortLabel,
    })),
    topics: Array.from(topics.values()).map((topic) => ({
      subject: topic.subject,
      slug: topic.slug,
      name: topic.name,
      gradeTags: [9],
    })),
    exams: Array.from(exams.values()),
    questions: eligible.map((question) => ({
      subject: question.subject,
      topicSlug: question.topicSlug,
      sourceExamKey: question.examKey,
      sourceQuestionNumber: question.sourceQuestionNumber,
      taskType: "MULTIPLE_CHOICE",
      answerFormat: "SINGLE_OPTION",
      cognitiveLevel: question.cognitiveLevel,
      difficulty: question.difficulty,
      gradeFoundation: 9,
      originalText: question.prompt,
      normalizedPrompt: question.prompt,
      canonicalAnswer: question.canonicalAnswer,
      points: question.points,
      options: question.options.map((option) => ({
        key: option.key,
        text: option.text,
        isCorrect: option.key === question.canonicalAnswer,
      })),
    })),
    explanations: [],
  };

  await writeFile(outputFile, `${JSON.stringify(dataset, null, 2)}\n`, "utf8");

  return {
    outputFile,
    examCount: dataset.exams.length,
    topicCount: dataset.topics.length,
    questionCount: dataset.questions.length,
  };
}

function buildMathematicsQuestions(
  questions: QuestionWithContext[],
  scoringTextByPdfUrl: Map<string, string>,
) {
  const eligible: EligibleQuestion[] = [];
  const mathQuestions = questions.filter((question) => question.subject === "Mathematics");

  for (const question of mathQuestions) {
    const answerMap = parseMathAnswerMap(
      scoringTextByPdfUrl.get(question.sourceScoringPdfUrl ?? "") ?? "",
    );
    const numericQuestionNumber = normalizeSimpleNumber(question.questionNumber);

    if (!numericQuestionNumber) {
      continue;
    }

    const canonicalAnswer = answerMap.get(numericQuestionNumber);
    const parsed = parseInlineLetterOptions(question.fullQuestionText);

    if (!canonicalAnswer || !parsed || !parsed.options.some((option) => option.key === canonicalAnswer)) {
      continue;
    }

    eligible.push({
      examKey: question.examKey,
      subject: "MATHEMATICS",
      topicSlug: slugify(question.oblast),
      topicName: question.oblast,
      sourceQuestionNumber: numericQuestionNumber,
      prompt: parsed.prompt,
      options: parsed.options,
      canonicalAnswer,
      points: extractPoints(question.fullQuestionText) ?? 1,
      cognitiveLevel: "APPLY",
      difficulty: inferDifficulty(question.fullQuestionText, "Mathematics"),
      year: question.year ?? 0,
      term: question.term,
    });
  }

  return dedupeEligibleQuestions(eligible);
}

function buildEnglishQuestions(
  questions: QuestionWithContext[],
  scoringTextByPdfUrl: Map<string, string>,
) {
  const eligible: EligibleQuestion[] = [];
  const groupedByPdf = groupBy(
    questions.filter((question) => question.subject === "English"),
    (question) => question.sourcePdfUrl,
  );

  for (const [pdfUrl, items] of groupedByPdf.entries()) {
    const scoringText = scoringTextByPdfUrl.get(items[0]?.sourceScoringPdfUrl ?? "");
    const sectionAnswers = parseEnglishAnswerSections(scoringText ?? "");
    const bySectionAndNumber = new Map<string, QuestionWithContext[]>();

    for (const item of items) {
      const numericQuestionNumber = normalizeSimpleNumber(item.questionNumber);

      if (!numericQuestionNumber || !item.parentSection) {
        continue;
      }

      const key = `${item.parentSection}|${numericQuestionNumber}`;
      const current = bySectionAndNumber.get(key) ?? [];
      current.push(item);
      bySectionAndNumber.set(key, current);
    }

    for (const [key, grouped] of bySectionAndNumber.entries()) {
      const [section, numericQuestionNumber] = key.split("|");
      const canonicalAnswer = sectionAnswers.get(section)?.get(numericQuestionNumber);

      if (!canonicalAnswer) {
        continue;
      }

      const mergedText = grouped.map((entry) => entry.fullQuestionText).join(" ");
      const inlineOptions = parseInlineLetterOptions(mergedText);
      const trueFalsePrompt = grouped.find((entry) => /true\s+false/i.test(entry.fullQuestionText));

      if (
        inlineOptions &&
        inlineOptions.options.some((option) => option.key === canonicalAnswer)
      ) {
        eligible.push({
          examKey: grouped[0].examKey,
          subject: "ENGLISH",
          topicSlug: slugify(grouped[0].oblast),
          topicName: grouped[0].oblast,
          sourceQuestionNumber: `${section}-${numericQuestionNumber}`,
          prompt: inlineOptions.prompt,
          options: inlineOptions.options,
          canonicalAnswer,
          points: extractPoints(mergedText) ?? 1,
          cognitiveLevel: "UNDERSTAND",
          difficulty: inferDifficulty(mergedText, "English"),
          year: grouped[0].year ?? 0,
          term: grouped[0].term,
        });
        continue;
      }

      if (
        (canonicalAnswer === "T" || canonicalAnswer === "F") &&
        trueFalsePrompt
      ) {
        eligible.push({
          examKey: grouped[0].examKey,
          subject: "ENGLISH",
          topicSlug: slugify(grouped[0].oblast),
          topicName: grouped[0].oblast,
          sourceQuestionNumber: `${section}-${numericQuestionNumber}`,
          prompt: cleanPromptText(trueFalsePrompt.fullQuestionText),
          options: [
            { key: "T", text: "True" },
            { key: "F", text: "False" },
          ],
          canonicalAnswer,
          points: 1,
          cognitiveLevel: "UNDERSTAND",
          difficulty: inferDifficulty(trueFalsePrompt.fullQuestionText, "English"),
          year: grouped[0].year ?? 0,
          term: grouped[0].term,
        });
      }
    }

    void pdfUrl;
  }

  return dedupeEligibleQuestions(eligible);
}

function attachContext(questions: QuestionDatasetRow[]) {
  const byPdf = groupBy(questions, (question) => question.sourcePdfUrl);
  const withContext: QuestionWithContext[] = [];

  for (const items of byPdf.values()) {
    let currentSection: string | null = null;
    const examKey = buildExamKey(items[0]);

    for (const item of items) {
      const sectionCandidate = normalizeSectionNumber(item.questionNumber);

      if (sectionCandidate) {
        currentSection = sectionCandidate;
      }

      withContext.push({
        ...item,
        parentSection: normalizeSimpleNumber(item.questionNumber)
          ? currentSection
          : null,
        examKey,
      });
    }
  }

  return withContext;
}

function buildExamKey(question: Pick<QuestionDatasetRow, "subject" | "year" | "term" | "testVariant">) {
  const subject = mapArchiveSubjectToDatasetSubject(question.subject);

  return [
    subject,
    question.year ?? "unknown-year",
    question.term,
    question.testVariant ?? "main",
  ].join("_").toLowerCase();
}

function parseMathAnswerMap(scoringText: string) {
  const map = new Map<string, string>();

  for (const match of scoringText.matchAll(/^\s*(\d+)\.\s*([A-D])\b/gim)) {
    map.set(match[1], match[2]);
  }

  return map;
}

function parseEnglishAnswerSections(scoringText: string) {
  const sectionMap = new Map<string, Map<string, string>>();
  const normalized = scoringText.replace(/\r\n/g, "\n");
  const sectionMatches = Array.from(
    normalized.matchAll(/^\s*(\d+\.\d+)\s*$/gim),
  );

  for (let index = 0; index < sectionMatches.length; index += 1) {
    const section = sectionMatches[index][1];
    const start = (sectionMatches[index].index ?? 0) + sectionMatches[index][0].length;
    const end = sectionMatches[index + 1]?.index ?? normalized.length;
    const chunk = normalized.slice(start, end);
    const answers = new Map<string, string>();

    for (const answerMatch of chunk.matchAll(/(\d+)\.\s*([A-DTF])\b/gim)) {
      answers.set(answerMatch[1], answerMatch[2].toUpperCase());
    }

    if (answers.size > 0) {
      sectionMap.set(section, answers);
    }
  }

  return sectionMap;
}

function parseInlineLetterOptions(text: string) {
  const cleaned = cleanPromptText(text);
  const compact = cleaned.replace(/\s+/g, " ").trim();
  const markerMatches = Array.from(compact.matchAll(/\b([A-D])\.\s+/g));

  if (markerMatches.length < 2) {
    return null;
  }

  const prompt = compact.slice(0, markerMatches[0].index ?? 0).trim();

  if (!prompt) {
    return null;
  }

  const options = markerMatches.map((match, index) => {
    const key = match[1];
    const start = (match.index ?? 0) + match[0].length;
    const end = markerMatches[index + 1]?.index ?? compact.length;

    return {
      key,
      text: compact.slice(start, end).trim(),
    };
  });

  if (options.some((option) => option.text.length === 0)) {
    return null;
  }

  return {
    prompt,
    options,
  };
}

function cleanPromptText(text: string) {
  return normalizeWhitespace(
    text
      .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, " ")
      .replace(/\b\d+\s+bod(?:ova)?\b/gi, " ")
      .replace(/\s+/g, " "),
  );
}

function inferDifficulty(text: string, subject: string) {
  const normalized = text.toLowerCase();

  if (subject === "Mathematics") {
    if (normalized.includes("procent") || normalized.includes("pitagor") || normalized.includes("funkc")) {
      return "MEDIUM" as const;
    }

    return "EASY" as const;
  }

  if (normalized.includes("read the extract") || normalized.includes("reported")) {
    return "MEDIUM" as const;
  }

  return "EASY" as const;
}

function extractPoints(text: string) {
  const match = text.match(/(\d+)\s+bod(?:ova)?/i);
  return match ? Number(match[1]) : null;
}

function normalizeSimpleNumber(value: string) {
  const match = value.match(/^(\d+)\.$/);
  return match ? match[1] : null;
}

function normalizeSectionNumber(value: string) {
  const match = value.match(/^(\d+\.\d+)\.$/);
  return match ? match[1] : null;
}

function dedupeEligibleQuestions(items: EligibleQuestion[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.examKey}|${item.sourceQuestionNumber}|${item.prompt}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function isUsableEligibleQuestion(item: EligibleQuestion) {
  const prompt = item.prompt.trim();

  if (prompt.length < 8 || /^\d+\.?$/.test(prompt)) {
    return false;
  }

  if (item.options.length < 2) {
    return false;
  }

  const seenOptionKeys = new Set<string>();

  for (const option of item.options) {
    const key = option.key.trim().toUpperCase();
    const text = option.text.trim();

    if (!key || !text || seenOptionKeys.has(key)) {
      return false;
    }

    seenOptionKeys.add(key);
  }

  return seenOptionKeys.has(item.canonicalAnswer.trim().toUpperCase());
}

function mapArchiveSubjectToDatasetSubject(subject: QuestionDatasetRow["subject"]) {
  switch (subject) {
    case "CSBH":
      return "NATIVE_LANGUAGE";
    case "Mathematics":
      return "MATHEMATICS";
    case "English":
      return "ENGLISH";
    default:
      throw new Error(`UNSUPPORTED_SUBJECT:${subject}`);
  }
}

function slugify(value: string) {
  return stripHtml(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function groupBy<T>(items: T[], getKey: (item: T) => string) {
  const grouped = new Map<string, T[]>();

  for (const item of items) {
    const key = getKey(item);
    const current = grouped.get(key) ?? [];
    current.push(item);
    grouped.set(key, current);
  }

  return grouped;
}

async function readNdjson<T>(filePath: string) {
  const content = await readFile(filePath, "utf8");
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(
    process.cwd(),
    getStringArg(args, "outdir", DEFAULT_OUTPUT_DIR),
  );
  const outputFile = path.resolve(
    process.cwd(),
    getStringArg(args, "out", path.join("data", "iccg-dataset.json")),
  );

  const result = await buildIccgDataset({
    outDir,
    outputFile,
  });

  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
