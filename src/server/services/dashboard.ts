import { startOfDay } from "date-fns";

import { AttemptStatus } from "@/generated/prisma/enums";
import { prisma, withDatabaseReadFallback } from "@/lib/db";
import type { GuardianDashboardData, StudentDashboardData } from "@/lib/types/domain";
import { demoGuardianDashboard, demoStudentDashboard } from "@/server/demo-data";
import { getGuardianDashboardSnapshot } from "@/server/queries/guardian-dashboard";
import { getDailyPlanForDate, listDueWeakTopics } from "@/server/services/daily-plan";

export async function getStudentDashboardData(
  studentId: string,
): Promise<StudentDashboardData> {
  return withDatabaseReadFallback(
    async () => {
      const [student, dailyPlan, weakTopics, todayAttempts, recentAttempts] =
        await Promise.all([
          prisma.studentProfile.findUniqueOrThrow({
            where: { id: studentId },
            include: { user: true },
          }),
          getDailyPlanForDate(studentId, new Date()),
          listDueWeakTopics(studentId),
          prisma.attempt.findMany({
            where: {
              studentId,
              status: AttemptStatus.EVALUATED,
              submittedAt: {
                gte: startOfDay(new Date()),
              },
            },
            include: {
              question: {
                include: {
                  subject: true,
                },
              },
            },
          }),
          prisma.attempt.findMany({
            where: {
              studentId,
              status: AttemptStatus.EVALUATED,
            },
            include: {
              question: {
                include: {
                  subject: true,
                },
              },
            },
            take: 120,
          }),
        ]);

      const subjectProgressMap = new Map<
        (typeof recentAttempts)[number]["question"]["subject"]["code"],
        { total: number; correct: number }
      >();

      for (const attempt of recentAttempts) {
        const key = attempt.question.subject.code;
        const current = subjectProgressMap.get(key) ?? { total: 0, correct: 0 };
        current.total += 1;
        if (attempt.correctness) {
          current.correct += 1;
        }
        subjectProgressMap.set(key, current);
      }

      return {
        studentName: student.preferredName ?? student.user.fullName,
        streakCount: student.streakCount,
        todayMinutes: dailyPlan.items
          .filter((item) => item.status === "COMPLETED")
          .reduce((sum, item) => sum + item.estimatedDurationMinutes, 0),
        completedTasks: dailyPlan.items.filter((item) => item.status === "COMPLETED")
          .length,
        totalTasks: dailyPlan.items.length,
        todayAccuracy:
          todayAttempts.length === 0
            ? 0
            : (todayAttempts.filter((attempt) => attempt.correctness).length /
                Math.max(todayAttempts.length, 1)) *
              100,
        dailyPlan,
        subjectProgress: Array.from(subjectProgressMap.entries()).map(
          ([subject, counts]) => ({
            subject,
            accuracy:
              counts.total === 0
                ? 0
                : (counts.correct / Math.max(counts.total, 1)) * 100,
            completedCount: counts.total,
            plannedCount: counts.total,
          }),
        ),
        weakTopics,
      };
    },
    () => demoStudentDashboard,
  );
}

export async function getGuardianDashboardData(
  guardianUserId: string,
): Promise<GuardianDashboardData> {
  return withDatabaseReadFallback(
    async () => {
      const guardianLink = await prisma.guardianStudentLink.findFirst({
        where: {
          guardianId: guardianUserId,
        },
        orderBy: {
          createdAt: "asc",
        },
      });

      if (!guardianLink) {
        return demoGuardianDashboard;
      }

      return getGuardianDashboardSnapshot(guardianLink.studentId);
    },
    () => demoGuardianDashboard,
  );
}
