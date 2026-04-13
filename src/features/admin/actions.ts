"use server";

import { revalidatePath } from "next/cache";

import { runDatasetImport } from "@/server/services/imports";

export async function runImportAction(input: {
  filePath: string;
  uploadedByUserId?: string;
}) {
  const result = await runDatasetImport(input);
  revalidatePath("/admin/content");
  return result;
}
