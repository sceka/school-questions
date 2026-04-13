import path from "node:path";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";

import {
  DEFAULT_ARCHIVE_ROOT,
  DEFAULT_OUTPUT_DIR,
  type EnrichedManifestRow,
  type QuestionDatasetRow,
  type RawManifestRow,
  buildArchiveRelativePath,
  buildScoringLookup,
  downloadPdfBuffer,
  ensureDirectory,
  extractPdfDetails,
  extractQuestionBlocks,
  getStringArg,
  inferQuestionTaxonomy,
  parseArgs,
  readJsonFile,
  sha256,
  writeCsvFile,
  writeJsonFile,
  writeTextSidecar,
} from "./iccg-archive/shared";

export async function runIccgProcess(options?: {
  inputPath?: string;
  outDir?: string;
  archiveRoot?: string;
  limit?: number;
}) {
  const outDir = options?.outDir ?? DEFAULT_OUTPUT_DIR;
  const inputPath =
    options?.inputPath ?? path.join(outDir, "manifest_raw.json");
  const archiveRoot = options?.archiveRoot ?? DEFAULT_ARCHIVE_ROOT;
  const limit = options?.limit;

  await ensureDirectory(outDir);
  await ensureDirectory(archiveRoot);

  const rawRows = await readJsonFile<RawManifestRow[]>(inputPath);
  const rowsToProcess = limit ? rawRows.slice(0, limit) : rawRows;
  const enrichedRows: EnrichedManifestRow[] = [];
  const missingRows: Array<{
    pdfUrl: string;
    filename: string;
    subject: string;
    year: number | null;
    term: string;
    errorMessage: string;
  }> = [];

  for (const row of rowsToProcess) {
    const archiveRelativePath = buildArchiveRelativePath(row);
    const localPdfPath = path.join(archiveRoot, archiveRelativePath);
    const localTextPath = localPdfPath.replace(/\.pdf(?:[^.]*)?$/i, ".txt");

    try {
      const buffer = await downloadPdfBuffer(row.pdfUrl);
      const details = await extractPdfDetails(buffer);

      await ensureDirectory(path.dirname(localPdfPath));
      await writeFile(localPdfPath, buffer);
      await writeTextSidecar(localTextPath, details.text);

      enrichedRows.push({
        ...row,
        archiveRelativePath,
        localPdfPath,
        localTextPath,
        fileSizeBytes: buffer.byteLength,
        sha256: sha256(buffer),
        pdfPages: details.pdfPages,
        pdfTitle: details.pdfTitle,
        pdfAuthor: details.pdfAuthor,
        pdfCreator: details.pdfCreator,
        pdfProducer: details.pdfProducer,
        creationDate: details.creationDate,
        modificationDate: details.modificationDate,
        extractedTextChars: details.text.length,
        downloadStatus: "downloaded",
        errorMessage: null,
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "UNKNOWN_PROCESSING_ERROR";

      enrichedRows.push({
        ...row,
        archiveRelativePath,
        localPdfPath: null,
        localTextPath: null,
        fileSizeBytes: null,
        sha256: null,
        pdfPages: null,
        pdfTitle: null,
        pdfAuthor: null,
        pdfCreator: null,
        pdfProducer: null,
        creationDate: null,
        modificationDate: null,
        extractedTextChars: 0,
        downloadStatus: "failed",
        errorMessage,
      });

      missingRows.push({
        pdfUrl: row.pdfUrl,
        filename: row.filename,
        subject: row.subject,
        year: row.year,
        term: row.term,
        errorMessage,
      });
    }
  }

  const scoringLookup = buildScoringLookup(enrichedRows);
  const questionRows: QuestionDatasetRow[] = [];

  for (const row of enrichedRows) {
    if (
      row.downloadStatus !== "downloaded" ||
      row.role !== "test" ||
      row.subject === "Other" ||
      row.languageVariant !== "MAIN" ||
      !row.localTextPath
    ) {
      continue;
    }

    const text = await readFile(row.localTextPath, "utf8");
    const extractedQuestions = extractQuestionBlocks(text);
    const scoringRow = scoringLookup.findMatch(row);

    for (const question of extractedQuestions) {
      const taxonomy = inferQuestionTaxonomy(row.subject, question.fullQuestionText);

      questionRows.push({
        subject: row.subject,
        languageVariant: row.languageVariant,
        year: row.year,
        term: row.term,
        testVariant: row.testVariant,
        questionNumber: question.questionNumber,
        fullQuestionText: question.fullQuestionText,
        oblast: taxonomy.oblast,
        podoblast: taxonomy.podoblast,
        answerKey: null,
        points: null,
        sourcePdfUrl: row.pdfUrl,
        sourceScoringPdfUrl: scoringRow?.pdfUrl ?? null,
        localPdfPath: row.localPdfPath,
        localTextPath: row.localTextPath,
      });
    }
  }

  const manifestCsvPath = path.join(outDir, "manifest_pdfs.csv");
  const manifestJsonPath = path.join(outDir, "manifest.json");
  const missingCsvPath = path.join(outDir, "missing_files.csv");
  const questionsJsonPath = path.join(outDir, "questions.ndjson");
  const questionsCsvPath = path.join(outDir, "questions.csv");

  await writeJsonFile(manifestJsonPath, enrichedRows);
  await writeCsvFile(manifestCsvPath, enrichedRows, [
    "postId",
    "postDate",
    "postUrl",
    "postTitle",
    "pdfUrl",
    "filename",
    "linkText",
    "subject",
    "role",
    "languageVariant",
    "year",
    "term",
    "testVariant",
    "archiveRelativePath",
    "localPdfPath",
    "localTextPath",
    "fileSizeBytes",
    "sha256",
    "pdfPages",
    "pdfTitle",
    "pdfAuthor",
    "pdfCreator",
    "pdfProducer",
    "creationDate",
    "modificationDate",
    "extractedTextChars",
    "downloadStatus",
    "errorMessage",
  ]);
  await writeCsvFile(missingCsvPath, missingRows, [
    "pdfUrl",
    "filename",
    "subject",
    "year",
    "term",
    "errorMessage",
  ]);
  await writeCsvFile(questionsCsvPath, questionRows, [
    "subject",
    "languageVariant",
    "year",
    "term",
    "testVariant",
    "questionNumber",
    "fullQuestionText",
    "oblast",
    "podoblast",
    "answerKey",
    "points",
    "sourcePdfUrl",
    "sourceScoringPdfUrl",
    "localPdfPath",
    "localTextPath",
  ]);
  await ensureDirectory(path.dirname(questionsJsonPath));
  await writeFile(
    questionsJsonPath,
    questionRows.map((row) => JSON.stringify(row)).join("\n") +
      (questionRows.length > 0 ? "\n" : ""),
    "utf8",
  );

  return {
    inputPath,
    outDir,
    archiveRoot,
    requestedPdfCount: rowsToProcess.length,
    processedPdfCount: enrichedRows.length,
    failedPdfCount: missingRows.length,
    extractedQuestionCount: questionRows.length,
    manifestCsvPath,
    manifestJsonPath,
    missingCsvPath,
    questionsJsonPath,
    questionsCsvPath,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(
    process.cwd(),
    getStringArg(args, "outdir", DEFAULT_OUTPUT_DIR),
  );
  const archiveRoot = path.resolve(
    process.cwd(),
    getStringArg(args, "archive-root", DEFAULT_ARCHIVE_ROOT),
  );
  const inputPath = path.resolve(
    process.cwd(),
    getStringArg(args, "in", path.join(outDir, "manifest_raw.json")),
  );
  const limitArg = getStringArg(args, "limit", "");
  const limit =
    limitArg.length > 0 && Number.isFinite(Number(limitArg))
      ? Number(limitArg)
      : undefined;

  const result = await runIccgProcess({
    inputPath,
    outDir,
    archiveRoot,
    limit,
  });

  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
