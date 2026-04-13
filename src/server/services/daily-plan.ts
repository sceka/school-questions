import { differenceInCalendarDays, subDays } from "date-fns";

import { Prisma } from "@/generated/prisma/client";
import {
  Difficulty,
  LearningTaskKind,
  PlanStatus,
  Subject,
  TaskType,
  WeaknessSeverity,
} from "@/generated/prisma/enums";
import { prisma, withDatabaseReadFallback } from "@/lib/db";
import type { DailyPlanView } from "@/lib/types/domain";
import { startOfLocalDay } from "@/lib/utils";
import { demoDailyPlan } from "@/server/demo-data";

const ENGINE_VERSION = "daily-plan-v1";

const SUBJECT_BLUEPRINT: Array<{
  subject: Subject;
  targetMinutes: number;
  preferredDifficulty: Difficulty;
}> = [
  {
    subject: Subject.NATIVE_LANGUAGE,
    targetMinutes: 12,
    preferredDifficulty: Difficulty.MEDIUM,
  },
  {
    subject: Subject.MATHEMATICS,
    targetMinutes: 15,
    preferredDifficulty: Difficulty.MEDIUM,
  },
  {
    subject: Subject.ENGLISH,
    targetMinutes: 18,
    preferredDifficulty: Difficulty.HARD,
  },
];

type WeakTopicLite = {
  topicId: string;
  severity: WeaknessSeverity;
  nextReviewAt: Date | null;
  lastPracticedAt: Date | null;
};

type CandidateQuestion = {
  questionId: string;
  topicId: string;
  topicName: string;
  prompt: string;
  taskType: TaskType;
  difficulty: Difficulty;
  estimatedDurationMinutes: number;
  frequencyWeight: number;
  score: number;
  selectionReason: string;
};

function weaknessBoost(severity?: WeaknessSeverity) {
  switch (severity) {
    case WeaknessSeverity.CRITICAL:
      return 2.4;
    case WeaknessSeverity.HIGH:
      return 1.8;
    case WeaknessSeverity.MEDIUM:
      return 1.1;
    case WeaknessSeverity.LOW:
      return 0.6;
    default:
      return 0;
  }
}

function difficultyBoost(
  candidateDifficulty: Difficulty,
  preferredDifficulty: Difficulty,
) {
  if (candidateDifficulty === preferredDifficulty) {
    return 1;
  }

  if (
    candidateDifficulty === Difficulty.MEDIUM ||
    preferredDifficulty === Difficulty.MEDIUM
  ) {
    return 0.6;
  }

  return 0.35;
}

function fallbackReason(subject: Subject) {
  switch (subject) {
    case Subject.NATIVE_LANGUAGE:
      return "Nema dovoljno aktivnih pitanja, pa je ubačen lagani review blok iz jezika.";
    case Subject.MATHEMATICS:
      return "Nema dovoljno aktivnih pitanja, pa je ubačen review blok za održavanje kontinuiteta.";
    case Subject.ENGLISH:
      return "Nema dovoljno aktivnih pitanja, pa je ubačen kratki grammar review blok.";
    default:
      return "Rezervni review blok.";
  }
}

function mapPlan(plan: Prisma.DailyPlanGetPayload<{
  include: {
    items: {
      include: {
        topic: true;
        question: true;
      };
      orderBy: {
        displayOrder: "asc";
      };
    };
  };
}>): DailyPlanView {
  return {
    id: plan.id,
    date: plan.date.toISOString(),
    totalEstimatedMinutes: plan.totalEstimatedMinutes,
    status: plan.status,
    items: plan.items.map((item) => ({
      id: item.id,
      subject: item.subject,
      topic: item.topic?.name ?? "Review blok",
      topicId: item.topicId,
      prompt:
        item.question?.normalizedPrompt ??
        (item.metadata &&
        typeof item.metadata === "object" &&
        "prompt" in item.metadata
          ? String(item.metadata.prompt)
          : "Pregledaj kratku lekciju i uradi usmeni pregled gradiva."),
      taskType: item.taskType,
      difficulty: item.difficulty,
      estimatedDurationMinutes: item.estimatedDurationMinutes,
      selectionReason: item.selectionReason,
      status: item.status,
    })),
  };
}

async function loadSelectionContext(studentId: string, planDate: Date) {
  const [weakTopics, recentAttempts, recentPlanItems, profile] = await Promise.all(
    [
      prisma.weakTopicSnapshot.findMany({
        where: { studentId },
        select: {
          topicId: true,
          severity: true,
          nextReviewAt: true,
          lastPracticedAt: true,
        },
      }),
      prisma.attempt.findMany({
        where: {
          studentId,
          submittedAt: {
            gte: subDays(planDate, 30),
          },
        },
        select: {
          submittedAt: true,
          question: {
            select: {
              topicId: true,
            },
          },
        },
        orderBy: {
          submittedAt: "desc",
        },
      }),
      prisma.dailyPlanItem.findMany({
        where: {
          dailyPlan: {
            studentId,
            date: {
              gte: subDays(planDate, 14),
            },
          },
          questionId: {
            not: null,
          },
        },
        select: {
          questionId: true,
        },
      }),
      prisma.studentProfile.findUnique({
        where: {
          id: studentId,
        },
        select: {
          focusTopicId: true,
        },
      }),
    ],
  );

  const weakTopicById = new Map<string, WeakTopicLite>(
    weakTopics.map((snapshot) => [snapshot.topicId, snapshot]),
  );
  const recentQuestionIds = new Set(
    recentPlanItems
      .map((item) => item.questionId)
      .filter((questionId): questionId is string => Boolean(questionId)),
  );
  const topicLastSeen = new Map<string, Date>();

  for (const attempt of recentAttempts) {
    if (attempt.submittedAt && !topicLastSeen.has(attempt.question.topicId)) {
      topicLastSeen.set(attempt.question.topicId, attempt.submittedAt);
    }
  }

  return {
    weakTopicById,
    recentQuestionIds,
    topicLastSeen,
    focusTopicId: profile?.focusTopicId ?? null,
  };
}

async function selectQuestionForSubject(
  studentId: string,
  planDate: Date,
  subject: Subject,
  preferredDifficulty: Difficulty,
) {
  const context = await loadSelectionContext(studentId, planDate);

  const questions = await prisma.question.findMany({
    where: {
      isActive: true,
      subject: {
        code: subject,
      },
      topic: {
        isActive: true,
      },
    },
    select: {
      id: true,
      normalizedPrompt: true,
      taskType: true,
      difficulty: true,
      estimatedDurationSec: true,
      frequencyWeight: true,
      topicId: true,
      topic: {
        select: {
          name: true,
        },
      },
    },
    take: 50,
  });

  const candidates = questions
    .map<CandidateQuestion>((question) => {
      const weakTopic = context.weakTopicById.get(question.topicId);
      const lastSeen = context.topicLastSeen.get(question.topicId);
      const overdueBoost =
        weakTopic?.nextReviewAt && weakTopic.nextReviewAt <= planDate ? 1.4 : 0;
      const daysSinceTopic = lastSeen
        ? differenceInCalendarDays(planDate, lastSeen)
        : 30;
      const freshnessBoost = Math.min(daysSinceTopic / 14, 1.5);
      const repetitionPenalty = context.recentQuestionIds.has(question.id)
        ? 1.25
        : 0;
      const focusBoost =
        context.focusTopicId && context.focusTopicId === question.topicId
          ? 1.3
          : 0;
      const score =
        question.frequencyWeight * 1.25 +
        weaknessBoost(weakTopic?.severity) +
        overdueBoost +
        freshnessBoost +
        difficultyBoost(question.difficulty, preferredDifficulty) +
        focusBoost -
        repetitionPenalty;

      const reasons = [
        weakTopic?.severity
          ? "Slabija oblast dobija viši prioritet."
          : "Tema održava širinu gradiva.",
        overdueBoost ? "Review je overdue." : null,
        focusBoost ? "Guardian je ručno označio fokus." : null,
        repetitionPenalty ? "Penalizovano je nedavno ponavljanje istog pitanja." : null,
      ].filter(Boolean);

      return {
        questionId: question.id,
        topicId: question.topicId,
        topicName: question.topic.name,
        prompt: question.normalizedPrompt,
        taskType: question.taskType,
        difficulty: question.difficulty,
        estimatedDurationMinutes: Math.max(
          5,
          Math.ceil((question.estimatedDurationSec ?? 120) / 60),
        ),
        frequencyWeight: question.frequencyWeight,
        score,
        selectionReason: reasons.join(" ") || "Balansirana tema za dnevni blok.",
      };
    })
    .sort((left, right) => right.score - left.score);

  return candidates[0] ?? null;
}

export async function getDailyPlanForDate(studentId: string, date: Date | string) {
  return withDatabaseReadFallback(
    async () => {
      const normalizedDate = startOfLocalDay(date);
      const existingPlan = await prisma.dailyPlan.findUnique({
        where: {
          studentId_date: {
            studentId,
            date: normalizedDate,
          },
        },
        include: {
          items: {
            include: {
              topic: true,
              question: true,
            },
            orderBy: {
              displayOrder: "asc",
            },
          },
        },
      });

      if (existingPlan) {
        return mapPlan(existingPlan);
      }

      return generateDailyPlan(studentId, normalizedDate);
    },
    () => demoDailyPlan,
  );
}

export async function generateDailyPlan(
  studentId: string,
  date: Date | string,
): Promise<DailyPlanView> {
  const normalizedDate = startOfLocalDay(date);

  const existingPlan = await prisma.dailyPlan.findUnique({
    where: {
      studentId_date: {
        studentId,
        date: normalizedDate,
      },
    },
    include: {
      items: {
        include: {
          topic: true,
          question: true,
        },
        orderBy: {
          displayOrder: "asc",
        },
      },
    },
  });

  if (existingPlan) {
    return mapPlan(existingPlan);
  }

  const selectedItems = await Promise.all(
    SUBJECT_BLUEPRINT.map(async (config, index) => {
      const candidate = await selectQuestionForSubject(
        studentId,
        normalizedDate,
        config.subject,
        config.preferredDifficulty,
      );

      if (candidate) {
        return {
          displayOrder: index + 1,
          subject: config.subject,
          topicId: candidate.topicId,
          questionId: candidate.questionId,
          taskKind: LearningTaskKind.QUESTION_TASK,
          taskType: candidate.taskType,
          difficulty: candidate.difficulty,
          estimatedDurationMinutes: candidate.estimatedDurationMinutes,
          selectionReason: candidate.selectionReason,
          priorityScore: candidate.score,
          sourceFrequencyWeight: candidate.frequencyWeight,
          status: PlanStatus.PENDING,
          metadata: {
            prompt: candidate.prompt,
          },
        } as const;
      }

      return {
        displayOrder: index + 1,
        subject: config.subject,
        topicId: null,
        questionId: null,
        taskKind: LearningTaskKind.REVISION_TASK,
        taskType: null,
        difficulty: config.preferredDifficulty,
        estimatedDurationMinutes: config.targetMinutes,
        selectionReason: fallbackReason(config.subject),
        priorityScore: 0,
        sourceFrequencyWeight: 0,
        status: PlanStatus.PENDING,
        metadata: {
          prompt: "Pregledaj kratku lekciju i prepričaj ključna pravila svojim riječima.",
        },
      } as const;
    }),
  );

  const plan = await prisma.dailyPlan.create({
    data: {
      studentId,
      date: normalizedDate,
      engineVersion: ENGINE_VERSION,
      totalEstimatedMinutes: selectedItems.reduce(
        (sum, item) => sum + item.estimatedDurationMinutes,
        0,
      ),
      status: PlanStatus.PENDING,
      items: {
        create: selectedItems,
      },
    },
    include: {
      items: {
        include: {
          topic: true,
          question: true,
        },
        orderBy: {
          displayOrder: "asc",
        },
      },
    },
  });

  return mapPlan(plan);
}

export async function listDueWeakTopics(studentId: string) {
  return withDatabaseReadFallback(
    async () => {
      const snapshots = await prisma.weakTopicSnapshot.findMany({
        where: {
          studentId,
          OR: [
            { nextReviewAt: { lte: new Date() } },
            { severity: { in: [WeaknessSeverity.HIGH, WeaknessSeverity.CRITICAL] } },
          ],
        },
        include: {
          topic: true,
        },
        orderBy: [{ severity: "desc" }, { nextReviewAt: "asc" }],
      });

      return snapshots.map((snapshot) => ({
        topicId: snapshot.topicId,
        topicName: snapshot.topic.name,
        subject: snapshot.subject,
        severity: snapshot.severity,
        accuracy: snapshot.accuracy,
        nextReviewAt: snapshot.nextReviewAt?.toISOString() ?? null,
        consecutiveIncorrect: snapshot.consecutiveIncorrect,
      }));
    },
    () =>
      demoDailyPlan.items.slice(0, 2).map((item) => ({
        topicId: item.topicId ?? item.id,
        topicName: item.topic,
        subject: item.subject,
        severity: WeaknessSeverity.MEDIUM,
        accuracy: 60,
        nextReviewAt: new Date().toISOString(),
        consecutiveIncorrect: 2,
      })),
  );
}
