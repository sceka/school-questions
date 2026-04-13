import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  DEFAULT_ARCHIVE_ROOT,
  DEFAULT_OUTPUT_DIR,
  getStringArg,
  parseArgs,
} from "./iccg-archive/shared";
import { runIccgCrawl } from "./iccg-crawl";
import { runIccgProcess } from "./iccg-process";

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
  const limitArg = getStringArg(args, "limit", "");
  const limit =
    limitArg.length > 0 && Number.isFinite(Number(limitArg))
      ? Number(limitArg)
      : undefined;

  const crawlResult = await runIccgCrawl({ outDir });
  const processResult = await runIccgProcess({
    inputPath: crawlResult.rawJsonPath,
    outDir,
    archiveRoot,
    limit,
  });

  console.log(
    JSON.stringify(
      {
        crawl: crawlResult,
        process: processResult,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
