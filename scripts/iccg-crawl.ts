import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  DEFAULT_OUTPUT_DIR,
  buildRawManifestRows,
  discoverIccgTestCategoryId,
  ensureDirectory,
  fetchAllIccgPosts,
  getStringArg,
  parseArgs,
  writeCsvFile,
  writeJsonFile,
} from "./iccg-archive/shared";

export async function runIccgCrawl(options?: {
  outDir?: string;
}) {
  const outDir = options?.outDir ?? DEFAULT_OUTPUT_DIR;
  const rawCsvPath = path.join(outDir, "manifest_raw.csv");
  const rawJsonPath = path.join(outDir, "manifest_raw.json");
  const postsJsonPath = path.join(outDir, "posts.json");

  await ensureDirectory(outDir);

  const categoryId = await discoverIccgTestCategoryId();
  const posts = await fetchAllIccgPosts(categoryId);
  const rows = buildRawManifestRows(posts);

  await writeJsonFile(postsJsonPath, posts);
  await writeJsonFile(rawJsonPath, rows);
  await writeCsvFile(rawCsvPath, rows, [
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
  ]);

  return {
    categoryId,
    postCount: posts.length,
    pdfCount: rows.length,
    rawCsvPath,
    rawJsonPath,
    postsJsonPath,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(
    process.cwd(),
    getStringArg(args, "outdir", DEFAULT_OUTPUT_DIR),
  );
  const result = await runIccgCrawl({ outDir });

  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
