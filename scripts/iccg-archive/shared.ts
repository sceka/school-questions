import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { PDFParse } from "pdf-parse";

export const ICCG_API_BASE = "https://iccg.co.me/wp-json/wp/v2";
export const ICCG_CATEGORY_PATH =
  "/kategorija/provjera-znanja/provjera-znanja-u-osnovnoj-skoli/testovi/";
export const DEFAULT_OUTPUT_DIR = path.resolve(process.cwd(), "output", "iccg");
export const DEFAULT_ARCHIVE_ROOT = path.resolve(DEFAULT_OUTPUT_DIR, "archive");

export type ArchiveSubject = "CSBH" | "Mathematics" | "English" | "Other";
export type ArchiveRole = "test" | "scoring";
export type ArchiveTerm =
  | "April"
  | "May"
  | "June"
  | "FirstRound"
  | "SecondRound"
  | "Unknown";
export type ArchiveLanguageVariant = "MAIN" | "ALB";

export type WpPost = {
  id: number;
  date: string;
  link: string;
  title: {
    rendered: string;
  };
  content: {
    rendered: string;
  };
};

export type RawManifestRow = {
  postId: number;
  postDate: string;
  postUrl: string;
  postTitle: string;
  pdfUrl: string;
  filename: string;
  linkText: string;
  subject: ArchiveSubject;
  role: ArchiveRole;
  languageVariant: ArchiveLanguageVariant;
  year: number | null;
  term: ArchiveTerm;
  testVariant: string | null;
};

export type EnrichedManifestRow = RawManifestRow & {
  archiveRelativePath: string | null;
  localPdfPath: string | null;
  localTextPath: string | null;
  fileSizeBytes: number | null;
  sha256: string | null;
  pdfPages: number | null;
  pdfTitle: string | null;
  pdfAuthor: string | null;
  pdfCreator: string | null;
  pdfProducer: string | null;
  creationDate: string | null;
  modificationDate: string | null;
  extractedTextChars: number;
  downloadStatus: "downloaded" | "failed";
  errorMessage: string | null;
};

export type QuestionDatasetRow = {
  subject: ArchiveSubject;
  languageVariant: ArchiveLanguageVariant;
  year: number | null;
  term: ArchiveTerm;
  testVariant: string | null;
  questionNumber: string;
  fullQuestionText: string;
  oblast: string;
  podoblast: string | null;
  answerKey: string | null;
  points: string | null;
  sourcePdfUrl: string;
  sourceScoringPdfUrl: string | null;
  localPdfPath: string | null;
  localTextPath: string | null;
};

type ParsedArgs = {
  _: string[];
  [key: string]: string | boolean | string[];
};

const HTML_ENTITY_MAP: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  hellip: "...",
  copy: "(c)",
};

export function parseArgs(argv: string[]) {
  const parsed: ParsedArgs = { _: [] };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (!token.startsWith("--")) {
      parsed._.push(token);
      continue;
    }

    const [rawKey, inlineValue] = token.slice(2).split("=", 2);

    if (inlineValue !== undefined) {
      parsed[rawKey] = inlineValue;
      continue;
    }

    const nextToken = argv[index + 1];

    if (!nextToken || nextToken.startsWith("--")) {
      parsed[rawKey] = true;
      continue;
    }

    parsed[rawKey] = nextToken;
    index += 1;
  }

  return parsed;
}

export function getStringArg(
  args: ParsedArgs,
  key: string,
  fallback: string,
): string {
  const value = args[key];

  return typeof value === "string" ? value : fallback;
}

export async function ensureDirectory(directoryPath: string) {
  await mkdir(directoryPath, { recursive: true });
}

export async function writeJsonFile(filePath: string, value: unknown) {
  await ensureDirectory(path.dirname(filePath));
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function readJsonFile<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

export async function writeCsvFile<Row extends Record<string, unknown>>(
  filePath: string,
  rows: Row[],
  headers: Array<keyof Row>,
) {
  await ensureDirectory(path.dirname(filePath));
  const lines = [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((header) => escapeCsvCell(row[header]))
        .join(","),
    ),
  ];

  await writeFile(filePath, `${lines.join("\n")}\n`, "utf8");
}

function escapeCsvCell(value: unknown) {
  if (value == null) {
    return "";
  }

  const stringValue =
    typeof value === "string" ? value : JSON.stringify(value);
  const normalizedValue = stringValue.replace(/\r?\n/g, " ").trim();

  if (/[",]/.test(normalizedValue)) {
    return `"${normalizedValue.replace(/"/g, '""')}"`;
  }

  return normalizedValue;
}

export async function discoverIccgTestCategoryId() {
  const categories = await fetchJson<
    Array<{ id: number; slug: string; link: string; name: string }>
  >(`${ICCG_API_BASE}/categories?search=Testovi&per_page=100`);

  const category = categories.find(
    (entry) =>
      entry.slug === "testovi" && entry.link.includes(ICCG_CATEGORY_PATH),
  );

  if (!category) {
    throw new Error("ICCG_TEST_CATEGORY_NOT_FOUND");
  }

  return category.id;
}

export async function fetchAllIccgPosts(categoryId: number) {
  const posts: WpPost[] = [];
  let page = 1;

  while (true) {
    const response = await fetch(
      `${ICCG_API_BASE}/posts?categories=${categoryId}&per_page=100&page=${page}&_fields=id,date,link,title,content`,
      {
        headers: {
          accept: "application/json",
        },
      },
    );

    if (response.status === 400) {
      break;
    }

    if (!response.ok) {
      throw new Error(`ICCG_POST_FETCH_FAILED:${response.status}`);
    }

    const pagePosts = (await response.json()) as WpPost[];

    if (pagePosts.length === 0) {
      break;
    }

    posts.push(...pagePosts);

    if (pagePosts.length < 100) {
      break;
    }

    page += 1;
  }

  return posts;
}

export function buildRawManifestRows(posts: WpPost[]) {
  const rows = posts.flatMap((post) => {
    const postTitle = stripHtml(post.title.rendered);
    const pdfLinks = extractPdfLinks(post.content.rendered);

    return pdfLinks.map<RawManifestRow>((link) => {
      const filename = fileNameFromUrl(link.url);
      const subject = classifySubject(link.text, filename, postTitle);
      const role = classifyRole(link.text, filename, postTitle);
      const languageVariant = classifyLanguageVariant(link.text, filename, postTitle);
      const year = detectYear(filename, postTitle, post.date);
      const term = detectTerm(filename, postTitle, post.date);
      const testVariant = detectTestVariant(filename, postTitle);

      return {
        postId: post.id,
        postDate: post.date,
        postUrl: post.link,
        postTitle,
        pdfUrl: link.url,
        filename,
        linkText: link.text,
        subject,
        role,
        languageVariant,
        year,
        term,
        testVariant,
      };
    });
  });

  rows.sort((left, right) => {
    const dateDiff =
      new Date(right.postDate).getTime() - new Date(left.postDate).getTime();

    if (dateDiff !== 0) {
      return dateDiff;
    }

    return left.pdfUrl.localeCompare(right.pdfUrl, "sr-Latn-ME");
  });

  return rows;
}

function extractPdfLinks(renderedHtml: string) {
  const matches = renderedHtml.matchAll(
    /<a\b[^>]*href="([^"]+?\.pdf(?:[^"]*)?)"[^>]*>(.*?)<\/a>/gim,
  );
  const linksByUrl = new Map<string, { url: string; text: string }>();

  for (const match of matches) {
    const url = decodeHtmlEntities(match[1].trim());

    if (!url.toLowerCase().includes(".pdf")) {
      continue;
    }

    const text = normalizeWhitespace(stripHtml(match[2]));
    const existing = linksByUrl.get(url);

    if (!existing || existing.text.toLowerCase() === "download") {
      linksByUrl.set(url, {
        url,
        text,
      });
    }
  }

  return Array.from(linksByUrl.values());
}

function classifySubject(
  linkText: string,
  filename: string,
  postTitle: string,
): ArchiveSubject {
  const haystack = normalizeForDetection(
    `${linkText} ${filename} ${postTitle}`,
  );

  if (haystack.includes("engleski")) {
    return "English";
  }

  if (haystack.includes("matematika") || /(^|[^a-z])mat([^a-z]|$)/.test(haystack)) {
    return "Mathematics";
  }

  if (
    haystack.includes("crnogorski") ||
    haystack.includes("srpski") ||
    haystack.includes("bosanski") ||
    haystack.includes("hrvatski") ||
    haystack.includes("knjizevnost") ||
    /^cg-ix/.test(haystack)
  ) {
    return "CSBH";
  }

  return "Other";
}

function classifyRole(
  linkText: string,
  filename: string,
  postTitle: string,
): ArchiveRole {
  const primaryHaystack = normalizeForDetection(`${linkText} ${filename}`);
  const fallbackHaystack = normalizeForDetection(postTitle);

  if (containsScoringMarkers(primaryHaystack)) {
    return "scoring";
  }

  if (
    (!linkText || normalizeWhitespace(linkText).toLowerCase() === "download") &&
    containsScoringMarkers(fallbackHaystack)
  ) {
    return "scoring";
  }

  return "test";
}

function classifyLanguageVariant(
  linkText: string,
  filename: string,
  postTitle: string,
): ArchiveLanguageVariant {
  const primaryHaystack = normalizeForDetection(`${linkText} ${filename}`);
  const fallbackHaystack = normalizeForDetection(postTitle);

  if (
    primaryHaystack.includes(" alb ") ||
    primaryHaystack.endsWith(" alb") ||
    primaryHaystack.includes(" albanski") ||
    primaryHaystack.includes(" ajk ") ||
    /^alb[-_\s]/.test(primaryHaystack)
  ) {
    return "ALB";
  }

  if (
    primaryHaystack.includes(" crnogors") ||
    primaryHaystack.includes(" srpsk") ||
    primaryHaystack.includes(" bosansk") ||
    primaryHaystack.includes(" hrvatsk") ||
    primaryHaystack.includes(" csbh ") ||
    /^cg[-_\s]/.test(primaryHaystack)
  ) {
    return "MAIN";
  }

  if (
    fallbackHaystack.includes(" albanski") &&
    !fallbackHaystack.includes(" crnogors") &&
    !fallbackHaystack.includes(" srpsk") &&
    !fallbackHaystack.includes(" bosansk") &&
    !fallbackHaystack.includes(" hrvatsk")
  ) {
    return "ALB";
  }

  return "MAIN";
}

function containsScoringMarkers(value: string) {
  return (
    value.includes("uputstvo") ||
    value.includes("upustvo") ||
    value.includes("bodovanje") ||
    value.includes("shema") ||
    value.includes("rjesenja") ||
    value.includes("rjesenja")
  );
}

function detectYear(filename: string, postTitle: string, postDate: string) {
  const yearMatch =
    filename.match(/\b(20\d{2})\b/) ?? postTitle.match(/\b(20\d{2})\b/);

  if (yearMatch) {
    return Number(yearMatch[1]);
  }

  const parsedPostDate = new Date(postDate);

  return Number.isNaN(parsedPostDate.getTime())
    ? null
    : parsedPostDate.getFullYear();
}

function detectTerm(
  filename: string,
  postTitle: string,
  postDate: string,
): ArchiveTerm {
  const haystack = normalizeForDetection(`${filename} ${postTitle}`);

  if (haystack.includes("ii rok") || haystack.includes("2 rok")) {
    return "SecondRound";
  }

  if (haystack.includes("i rok") || haystack.includes("1 rok")) {
    return "FirstRound";
  }

  if (haystack.includes("jun")) {
    return "June";
  }

  if (haystack.includes("maj")) {
    return "May";
  }

  if (haystack.includes("april")) {
    return "April";
  }

  const parsedPostDate = new Date(postDate);

  if (Number.isNaN(parsedPostDate.getTime())) {
    return "Unknown";
  }

  switch (parsedPostDate.getMonth()) {
    case 3:
      return "April";
    case 4:
      return "May";
    case 5:
      return "June";
    default:
      return "Unknown";
  }
}

function detectTestVariant(filename: string, postTitle: string) {
  const haystack = `${path.basename(filename, path.extname(filename))} ${postTitle}`
    .replace(/ALB/gi, " ")
    .replace(/alb/gi, " ");
  const variantMatch = haystack.match(/(?:^|[-_\s(])([A-D])(?=$|[-_\s).])/i);

  return variantMatch ? variantMatch[1].toUpperCase() : null;
}

export async function downloadPdfBuffer(url: string) {
  const response = await fetch(url, {
    headers: {
      accept: "application/pdf,*/*",
    },
  });

  if (!response.ok) {
    throw new Error(`DOWNLOAD_FAILED:${response.status}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

export async function extractPdfDetails(buffer: Buffer) {
  const parser = new PDFParse({ data: buffer });

  try {
    const textResult = await parser.getText();
    const infoResult = await parser.getInfo();
    const dates = infoResult.getDateNode();

    return {
      text: textResult.text,
      pdfPages: infoResult.total ?? null,
      pdfTitle: infoResult.info?.Title ?? null,
      pdfAuthor: infoResult.info?.Author ?? null,
      pdfCreator: infoResult.info?.Creator ?? null,
      pdfProducer: infoResult.info?.Producer ?? null,
      creationDate: dates.CreationDate?.toISOString() ?? null,
      modificationDate: dates.ModDate?.toISOString() ?? null,
    };
  } finally {
    await parser.destroy();
  }
}

export function buildArchiveRelativePath(row: RawManifestRow) {
  const yearSegment = row.year ? String(row.year) : "UnknownYear";
  const termSegment = row.term;

  return path.join(
    "ICCG",
    row.subject,
    yearSegment,
    termSegment,
    sanitizeFileName(row.filename),
  );
}

export function sha256(buffer: Buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export async function writeTextSidecar(filePath: string, text: string) {
  await ensureDirectory(path.dirname(filePath));
  await writeFile(filePath, text, "utf8");
}

export function inferQuestionTaxonomy(
  subject: ArchiveSubject,
  questionText: string,
): { oblast: string; podoblast: string | null } {
  const normalized = normalizeForDetection(questionText);

  if (subject === "English") {
    if (
      normalized.includes("read") ||
      normalized.includes("text") ||
      normalized.includes("passage")
    ) {
      return { oblast: "Reading", podoblast: "Reading comprehension" };
    }

    if (
      normalized.includes("write") ||
      normalized.includes("email") ||
      normalized.includes("letter") ||
      normalized.includes("composition")
    ) {
      return { oblast: "Writing", podoblast: "Written production" };
    }

    if (
      normalized.includes("complete") ||
      normalized.includes("choose") ||
      normalized.includes("grammar") ||
      normalized.includes("vocabulary")
    ) {
      return { oblast: "Grammar and Vocabulary", podoblast: null };
    }

    return { oblast: "English", podoblast: null };
  }

  if (subject === "CSBH") {
    if (
      normalized.includes("tekst") ||
      normalized.includes("odlomak") ||
      normalized.includes("procitaj")
    ) {
      return { oblast: "Reading", podoblast: "Comprehension" };
    }

    if (
      normalized.includes("pisac") ||
      normalized.includes("lik") ||
      normalized.includes("knjizev")
    ) {
      return { oblast: "Literature", podoblast: null };
    }

    if (
      normalized.includes("pravopis") ||
      normalized.includes("glagol") ||
      normalized.includes("imenic") ||
      normalized.includes("recenic")
    ) {
      return { oblast: "Grammar and Orthography", podoblast: null };
    }

    if (
      normalized.includes("napisi") ||
      normalized.includes("sastav") ||
      normalized.includes("pismo")
    ) {
      return { oblast: "Writing", podoblast: null };
    }

    return { oblast: "CSBH", podoblast: null };
  }

  if (subject === "Mathematics") {
    if (
      normalized.includes("trougao") ||
      normalized.includes("ugao") ||
      normalized.includes("krug") ||
      normalized.includes("pravouga")
    ) {
      return { oblast: "Geometry", podoblast: null };
    }

    if (
      normalized.includes("funkc") ||
      normalized.includes("graf") ||
      normalized.includes("koordinat")
    ) {
      return { oblast: "Functions", podoblast: null };
    }

    if (
      normalized.includes("procen") ||
      normalized.includes("jednac") ||
      normalized.includes("razlom") ||
      normalized.includes("izraz")
    ) {
      return { oblast: "Algebra and Arithmetic", podoblast: null };
    }

    if (
      normalized.includes("tabela") ||
      normalized.includes("dijagram") ||
      normalized.includes("vjerovat")
    ) {
      return { oblast: "Data and Probability", podoblast: null };
    }

    return { oblast: "Mathematics", podoblast: null };
  }

  return { oblast: "Other", podoblast: null };
}

export function extractQuestionBlocks(text: string) {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\u0000/g, "");
  const hierarchicalMatches = Array.from(
    normalized.matchAll(
      /(?:^|\n)\s*((?:\d{1,2}\.){1,2}\d{0,2}[a-z]?)\s*[\.\)]?\s+/gim,
    ),
  );
  const simpleMatches = Array.from(
    normalized.matchAll(/(?:^|\n)\s*(\d{1,2}[a-z]?)\s*[\.\)]\s+/gim),
  );
  const matches =
    hierarchicalMatches.length >= 2 ? hierarchicalMatches : simpleMatches;

  if (matches.length < 2) {
    return [];
  }

  return matches
    .map((match, index) => {
      const number = match[1];
      const start = (match.index ?? 0) + match[0].search(/\d/);
      const end = matches[index + 1]?.index ?? normalized.length;
      const block = normalizeWhitespace(normalized.slice(start, end));

      return {
        questionNumber: number,
        fullQuestionText: block,
      };
    })
    .filter((entry) => entry.fullQuestionText.length >= 15);
}

export function buildScoringLookup(rows: EnrichedManifestRow[]) {
  const exact = new Map<string, EnrichedManifestRow>();
  const fallback = new Map<string, EnrichedManifestRow[]>();

  for (const row of rows) {
    if (row.role !== "scoring") {
      continue;
    }

    exact.set(buildSessionKey(row, true), row);
    const fallbackKey = buildSessionKey(row, false);
    const current = fallback.get(fallbackKey) ?? [];
    current.push(row);
    fallback.set(fallbackKey, current);
  }

  return {
    findMatch(testRow: EnrichedManifestRow) {
      const exactKey = buildSessionKey(testRow, true);
      const exactMatch = exact.get(exactKey);

      if (exactMatch) {
        return exactMatch;
      }

      const fallbackKey = buildSessionKey(testRow, false);
      const fallbackMatches = fallback.get(fallbackKey) ?? [];

      return fallbackMatches.length === 1 ? fallbackMatches[0] : null;
    },
  };
}

function buildSessionKey(
  row: Pick<
    RawManifestRow,
    "subject" | "languageVariant" | "year" | "term" | "testVariant"
  >,
  includeVariant: boolean,
) {
  return [
    row.subject,
    row.languageVariant,
    row.year ?? "unknown-year",
    row.term,
    includeVariant ? row.testVariant ?? "unknown-variant" : "any-variant",
  ].join("|");
}

export function sanitizeFileName(fileName: string) {
  return fileName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-");
}

function fileNameFromUrl(url: string) {
  const parsedUrl = new URL(url);
  const rawFileName =
    decodeURIComponent(path.basename(parsedUrl.pathname)) || "unknown.pdf";

  return sanitizeFileName(rawFileName);
}

function normalizeForDetection(value: string) {
  return ` ${decodeHtmlEntities(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("sr-Latn-ME")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

export function normalizeWhitespace(value: string) {
  return decodeHtmlEntities(value).replace(/\s+/g, " ").trim();
}

export function stripHtml(value: string) {
  return decodeHtmlEntities(value.replace(/<[^>]+>/g, " "));
}

export function decodeHtmlEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, decimal) =>
      String.fromCodePoint(Number.parseInt(decimal, 10)),
    )
    .replace(/&([a-z]+);/gi, (_, name: string) => HTML_ENTITY_MAP[name] ?? `&${name};`);
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`FETCH_JSON_FAILED:${response.status}`);
  }

  return (await response.json()) as T;
}
