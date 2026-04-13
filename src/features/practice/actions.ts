"use server";

import { revalidatePath } from "next/cache";

import type { PracticeSource, Subject } from "@/generated/prisma/enums";
import { submitAttempt, startPracticeSession } from "@/server/services/practice";

export async function startPracticeSessionAction(input: {
  studentId: string;
  source: PracticeSource;
  subject?: Subject | null;
  dailyPlanId?: string | null;
  dailyPlanItemId?: string | null;
  weeklyAssessmentId?: string | null;
  weeklyAssessmentItemId?: string | null;
  examSimulationId?: string | null;
  examSimulationItemId?: string | null;
}) {
  const session = await startPracticeSession(input);
  revalidatePath("/student/practice");
  return session;
}

export async function submitAttemptAction(input: {
  studentId: string;
  sessionId: string;
  questionId: string;
  rawAnswer?: unknown;
  selectedOptionIds?: string[];
  skipped?: boolean;
  confidenceRating?: number | null;
  hintsUsed?: number;
  source: PracticeSource;
}) {
  const result = await submitAttempt(input);
  revalidatePath("/student");
  revalidatePath("/student/review");
  revalidatePath("/guardian");
  return result;
}
