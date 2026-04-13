import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env, isDatabaseConfigured } from "@/lib/env";

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString:
        env.databaseUrl ||
        "postgresql://postgres:postgres@localhost:5432/postgres?schema=public",
    }),
    log: env.nodeEnv === "development" ? ["warn", "error"] : ["error"],
  });

if (env.nodeEnv !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function withDatabaseReadFallback<T>(
  query: () => Promise<T>,
  fallback: () => Promise<T> | T,
): Promise<T> {
  if (!isDatabaseConfigured) {
    return await fallback();
  }

  try {
    return await query();
  } catch (error) {
    console.warn("Database read failed, using demo fallback instead.", error);
    return await fallback();
  }
}
