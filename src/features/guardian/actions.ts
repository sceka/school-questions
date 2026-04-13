"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/db";
import { createExamSimulation, createWeeklyAssessment } from "@/server/services/assessments";

export async function markFocusTopicAction(input: {
  studentId: string;
  topicId: string | null;
}) {
  await prisma.studentProfile.update({
    where: {
      id: input.studentId,
    },
    data: {
      focusTopicId: input.topicId,
      focusSetAt: input.topicId ? new Date() : null,
    },
  });

  revalidatePath("/guardian");
  revalidatePath("/student");
}

export async function generateWeeklyAssessmentAction(studentId: string) {
  const result = await createWeeklyAssessment(studentId);
  revalidatePath("/student/weekly-report");
  return result;
}

export async function generateExamSimulationAction(studentId: string) {
  const result = await createExamSimulation(studentId);
  revalidatePath("/student/exam-simulation");
  return result;
}
