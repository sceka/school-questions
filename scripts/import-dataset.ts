import "dotenv/config";
import path from "node:path";

import { runDatasetImport } from "../src/server/services/imports";

async function main() {
  const filePath =
    process.argv[2] ?? path.resolve(process.cwd(), "data/sample-dataset.json");

  const result = await runDatasetImport({
    filePath,
  });

  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
