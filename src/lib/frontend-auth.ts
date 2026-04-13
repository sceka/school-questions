export const FRONTEND_AUTH_STORAGE_KEY = "school-questions-auth";

export const FRONTEND_STUDENT = {
  email: "student@example.com",
  password: "Student123!",
  fullName: "Mia Student",
  preferredName: "Mia",
  role: "STUDENT" as const,
};

export type FrontendAuthSession = {
  email: string;
  fullName: string;
  preferredName: string;
  role: "STUDENT";
};
