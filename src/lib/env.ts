export const env = {
  appUrl: process.env.APP_URL ?? "http://localhost:3000",
  databaseUrl: process.env.DATABASE_URL ?? "",
  nodeEnv: process.env.NODE_ENV ?? "development",
  sessionSecret:
    process.env.SESSION_SECRET ?? "development-session-secret-change-me",
};

export const isDatabaseConfigured = Boolean(env.databaseUrl);
