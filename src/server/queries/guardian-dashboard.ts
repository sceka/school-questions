import { endOfDay, format, startOfDay, subDays } from "date-fns";

import type { GuardianDashboardData, SubjectProgressView } from "@/lib/types/domain";
import { prisma } from "@/lib/db";
import { toNumber } from "@/lib/utils";

function buildSubjectBreakdown(
  attempts: Array<{
    correctness: boolean | null;
    question: {
      subject: {
        code: SubjectProgressView["subject"];
      };
    };
  }>,
) {
  const grouped = new Map<
    SubjectProgressView["subject"],
    { correct: number; total: number }
  >();

  for (const attempt of attempts) {
    const key = attempt.question.subject.code;
    const current = grouped.get(key) ?? { correct: 0, total: 0 };
    current.total += 1;
    if (attempt.correctness) {
      current.correct += 1;
    }
    grouped.set(key, current);
  }

  return Array.from(grouped.entries()).map(([subject, totals]) => ({
    subject,
    accuracy:
      totals.total === 0 ? 0 : (totals.correct / Math.max(totals.total, 1)) * 100,
    completedCount: totals.total,
    plannedCount: totals.total,
  }));
}

export async function getGuardianDashboardSnapshot(
  studentId: string,
): Promise<GuardianDashboardData> {
  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());
  const monthStart = subDays(todayStart, 30);

  const [student, attempts, sessions, weakTopics] = await Promise.all([
    prisma.studentProfile.findUniqueOrThrow({
      where: {
        id: studentId,
      },
      include: {
        user: true,
      },
    }),
    prisma.attempt.findMany({
      where: {
        studentId,
        submittedAt: {
          gte: monthStart,
        },
      },
      include: {
        question: {
          include: {
            topic: true,
            subject: true,
          },
        },
      },
      orderBy: {
        submittedAt: "desc",
      },
    }),
    prisma.practiceSession.findMany({
      where: {
        studentId,
      },
      orderBy: {
        startedAt: "desc",
      },
      take: 8,
    }),
    prisma.weakTopicSnapshot.findMany({
      where: {
        studentId,
      },
      include: {
        topic: true,
      },
      orderBy: [{ severity: "desc" }, { accuracy: "asc" }],
      take: 6,
    }),
  ]);

  const todayAttempts = attempts.filter(
    (attempt) =>
      attempt.submittedAt &&
      attempt.submittedAt >= todayStart &&
      attempt.submittedAt <= todayEnd,
  );
  const subjectBreakdown = buildSubjectBreakdown(
    todayAttempts.length ? todayAttempts : attempts,
  );
  const minutesToday = sessions
    .filter((session) => session.startedAt >= todayStart)
    .reduce((sum, session) => {
      const end = session.endedAt ?? new Date();
      return (
        sum +
        Math.max(0, Math.round((end.getTime() - session.startedAt.getTime()) / 60000))
      );
    }, 0);

  const tasksCompletedToday = todayAttempts.length;
  const accuracyToday =
    todayAttempts.length === 0
      ? 0
      : (todayAttempts.filter((attempt) => attempt.correctness).length /
          Math.max(todayAttempts.length, 1)) *
        100;

  const trend7Days = Array.from({ length: 7 }, (_, index) => {
    const date = subDays(todayStart, 6 - index);
    const attemptsForDay = attempts.filter(
      (attempt) =>
        attempt.submittedAt &&
        attempt.submittedAt >= date &&
        attempt.submittedAt < endOfDay(date),
    );

    return {
      label: format(date, "EEE"),
      accuracy:
        attemptsForDay.length === 0
          ? 0
          : (attemptsForDay.filter((attempt) => attempt.correctness).length /
              Math.max(attemptsForDay.length, 1)) *
            100,
      tasksCompleted: attemptsForDay.length,
      minutes: Math.max(0, Math.round(attemptsForDay.length * 6.5)),
    };
  });

  const trend30Days = Array.from({ length: 4 }, (_, index) => {
    const windowStart = subDays(todayStart, (4 - index) * 7);
    const windowEnd = subDays(todayStart, (3 - index) * 7);
    const attemptsForWindow = attempts.filter(
      (attempt) =>
        attempt.submittedAt &&
        attempt.submittedAt >= windowStart &&
        attempt.submittedAt < windowEnd,
    );

    return {
      label: `Sed. ${index + 1}`,
      accuracy:
        attemptsForWindow.length === 0
          ? 0
          : (attemptsForWindow.filter((attempt) => attempt.correctness).length /
              Math.max(attemptsForWindow.length, 1)) *
            100,
      tasksCompleted: attemptsForWindow.length,
      minutes: Math.round(attemptsForWindow.length * 6.5),
    };
  });

  const heatmap = Array.from({ length: 28 }, (_, index) => {
    const date = subDays(todayStart, 27 - index);
    const attemptsForDay = attempts.filter(
      (attempt) =>
        attempt.submittedAt &&
        attempt.submittedAt >= date &&
        attempt.submittedAt < endOfDay(date),
    );

    return {
      date: date.toISOString(),
      tasksCompleted: attemptsForDay.length,
      minutes: Math.round(attemptsForDay.length * 6.5),
    };
  });

  const skippedSubjects = subjectBreakdown
    .filter((subject) => subject.completedCount < 3)
    .map((subject) => subject.subject);

  return {
    studentName: student.preferredName ?? student.user.fullName,
    totalMinutesToday: minutesToday,
    tasksCompletedToday,
    accuracyToday,
    skippedSubjectSignal:
      skippedSubjects.length === 0
        ? null
        : `Predmeti sa slabijim kontinuitetom u zadnjih 30 dana: ${skippedSubjects.join(", ")}.`,
    subjectBreakdown,
    weakTopics: weakTopics.map((snapshot) => ({
      topicId: snapshot.topicId,
      topicName: snapshot.topic.name,
      subject: snapshot.subject,
      severity: snapshot.severity,
      accuracy: snapshot.accuracy,
      nextReviewAt: snapshot.nextReviewAt?.toISOString() ?? null,
      consecutiveIncorrect: snapshot.consecutiveIncorrect,
    })),
    trend7Days,
    trend30Days,
    heatmap,
    recentSessions: sessions.map((session) => ({
      id: session.id,
      label: session.source.replaceAll("_", " "),
      source: session.source,
      startedAt: session.startedAt.toISOString(),
      durationMinutes: Math.max(
        0,
        Math.round(
          ((session.endedAt ?? new Date()).getTime() - session.startedAt.getTime()) /
            60000,
        ),
      ),
      correctCount: Math.round(toNumber(session.totalAwardedPoints)),
      totalCount: Math.max(1, Math.round(toNumber(session.totalPossiblePoints))),
    })),
  };
}
