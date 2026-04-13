import path from "node:path";
import { cp, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

import { DEFAULT_ARCHIVE_ROOT } from "./iccg-archive/shared";

async function main() {
  const sourceDir = DEFAULT_ARCHIVE_ROOT;
  const targetDir = path.join(process.cwd(), "public", "iccg-archive");

  if (!existsSync(sourceDir)) {
    throw new Error(`ICCG_ARCHIVE_NOT_FOUND:${sourceDir}`);
  }

  await mkdir(path.dirname(targetDir), { recursive: true });
  await cp(sourceDir, targetDir, { recursive: true, force: true });

  console.log(
    JSON.stringify(
      {
        sourceDir,
        targetDir,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
