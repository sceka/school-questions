import { addDays } from "date-fns";

import {
  AnswerFormat,
  AttemptStatus,
  ExplanationType,
  PlanStatus,
  PracticeSource,
  SessionStatus,
  Subject,
  TaskType,
  WeaknessSeverity,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { isDatabaseConfigured } from "@/lib/env";
import type {
  PracticeAttachmentView,
  PracticeAttemptResultView,
} from "@/lib/types/domain";
import { normalizeFreeText, toNumber } from "@/lib/utils";
import {
  deleteStoredAttemptImages,
  persistAttemptImages,
  type UploadableImageInput,
} from "@/server/storage/attempt-uploads";

type SubmitAttemptInput = {
  studentId: string;
  sessionId?: string | null;
  questionId: string;
  rawAnswer?: unknown;
  selectedOptionIds?: string[];
  skipped?: boolean;
  confidenceRating?: number | null;
  hintsUsed?: number;
  durationMs?: number;
  source: PracticeSource;
  subject?: Subject | null;
  dailyPlanId?: string | null;
  dailyPlanItemId?: string | null;
  attachmentFiles?: UploadableImageInput[];
};

function areSameOptionSet(left: string[], right: string[]) {
  if (left.length !== right.length) {
    return false;
  }

  const normalizedLeft = [...left].sort();
  const normalizedRight = [...right].sort();

  return normalizedLeft.every((value, index) => value === normalizedRight[index]);
}

function computeReviewIntervalDays(accuracy: number) {
  if (accuracy < 60) {
    return 2;
  }

  if (accuracy <= 80) {
    return 5;
  }

  return 10;
}

function computeSeverity(accuracy: number, consecutiveIncorrect: number) {
  if (consecutiveIncorrect >= 4 || accuracy < 50) {
    return WeaknessSeverity.CRITICAL;
  }

  if (consecutiveIncorrect >= 3 || accuracy < 60) {
    return WeaknessSeverity.HIGH;
  }

  if (accuracy < 75) {
    return WeaknessSeverity.MEDIUM;
  }

  return WeaknessSeverity.LOW;
}

function buildWrongOptionFeedback(wrongOptionTexts: string[]) {
  if (wrongOptionTexts.length === 0) {
    return null;
  }

  return `Izabrana opcija vodi u tipičnu grešku: ${wrongOptionTexts.join(" ")}`;
}

async function resolveSessionIdForAttempt(input: SubmitAttemptInput) {
  if (input.sessionId) {
    return input.sessionId;
  }

  const session = await startPracticeSession({
    studentId: input.studentId,
    source: input.source,
    subject: input.subject ?? null,
    dailyPlanId: input.dailyPlanId ?? null,
    dailyPlanItemId: input.dailyPlanItemId ?? null,
  });

  return session.id;
}

async function evaluateQuestionResponse(input: SubmitAttemptInput) {
  const question = await prisma.question.findUnique({
    where: {
      id: input.questionId,
    },
    include: {
      topic: true,
      options: {
        include: {
          explanations: true,
        },
      },
      explanations: true,
    },
  });

  if (!question) {
    throw new Error("QUESTION_NOT_FOUND");
  }

  const skipped = Boolean(input.skipped);
  const selectedOptionIds = input.selectedOptionIds ?? [];
  const rawText =
    typeof input.rawAnswer === "string"
      ? input.rawAnswer
      : input.rawAnswer == null
        ? ""
        : JSON.stringify(input.rawAnswer);
  const normalizedAnswer = normalizeFreeText(rawText);
  const normalizedCanonicalAnswer = normalizeFreeText(question.canonicalAnswer ?? "");
  const correctOptionIds = question.options
    .filter((option) => option.isCorrect)
    .map((option) => option.id);

  let correctness = false;

  if (skipped) {
    correctness = false;
  } else if (
    question.taskType === TaskType.MULTIPLE_CHOICE ||
    question.answerFormat === AnswerFormat.SINGLE_OPTION ||
    question.answerFormat === AnswerFormat.MULTIPLE_OPTION
  ) {
    correctness = areSameOptionSet(selectedOptionIds, correctOptionIds);
  } else if (question.taskType === TaskType.NUMERIC_ANSWER) {
    correctness =
      Number.parseFloat(normalizedAnswer) ===
      Number.parseFloat(normalizedCanonicalAnswer);
  } else {
    const acceptedAnswers = Array.isArray(question.referenceAnswer)
      ? question.referenceAnswer.map((value) => normalizeFreeText(String(value)))
      : [];

    correctness =
      normalizedAnswer === normalizedCanonicalAnswer ||
      acceptedAnswers.includes(normalizedAnswer);
  }

  const canonicalExplanation =
    question.explanations.find(
      (explanation) => explanation.type === ExplanationType.CANONICAL_SHORT,
    ) ??
    question.explanations.find(
      (explanation) => explanation.type === ExplanationType.STEP_BY_STEP,
    ) ??
    null;
  const detailedExplanation =
    question.explanations.find(
      (explanation) => explanation.type === ExplanationType.CANONICAL_DETAILED,
    ) ??
    question.explanations.find(
      (explanation) => explanation.type === ExplanationType.STEP_BY_STEP,
    ) ??
    null;
  const topicRemediation = await prisma.explanation.findFirst({
    where: {
      topicId: question.topicId,
      type: ExplanationType.TOPIC_REMEDIATION,
      isActive: true,
    },
  });
  const wrongOptionNotes = question.options
    .filter((option) => selectedOptionIds.includes(option.id) && !option.isCorrect)
    .flatMap((option) =>
      option.explanations
        .filter(
          (explanation) =>
            explanation.type === ExplanationType.MISCONCEPTION_OPTION,
        )
        .map((explanation) => explanation.shortText ?? explanation.detailedText ?? ""),
    )
    .filter(Boolean);

  const feedbackSummary = correctness
    ? "Tačno. Nastavi istim redosljedom koraka."
    : skipped
      ? "Zadatak je preskočen. Vrati ga u kratkom review bloku."
      : question.taskType === TaskType.NUMERIC_ANSWER
        ? "Provjeri korak u kojem izoluješ nepoznatu i potvrdi rješenje vraćanjem u originalnu jednačinu."
        : "Odgovor nije još u traženom obliku. Pogledaj kratko pravilo i pokušaj ponovo.";

  const feedbackDetailed =
    buildWrongOptionFeedback(wrongOptionNotes) ??
    canonicalExplanation?.detailedText ??
    detailedExplanation?.shortText ??
    topicRemediation?.shortText ??
    null;

  const awardedPoints = correctness ? toNumber(question.points) : 0;

  return {
    correctness,
    awardedPoints,
    possiblePoints: toNumber(question.points),
    normalizedAnswer,
    feedbackSummary,
    feedbackDetailed,
    canonicalExplanationId: canonicalExplanation?.id ?? null,
    misconceptionTags: question.options
      .filter((option) => selectedOptionIds.includes(option.id) && !option.isCorrect)
      .map((option) => option.misconceptionTag)
      .filter((tag): tag is string => Boolean(tag)),
  };
}

export async function startPracticeSession(input: {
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
  if (!isDatabaseConfigured) {
    return {
      id: "demo-session",
      status: SessionStatus.ACTIVE,
    };
  }

  const session = await prisma.practiceSession.create({
    data: {
      studentId: input.studentId,
      source: input.source,
      status: SessionStatus.ACTIVE,
      subject: input.subject ?? undefined,
      dailyPlanId: input.dailyPlanId ?? undefined,
      dailyPlanItemId: input.dailyPlanItemId ?? undefined,
      weeklyAssessmentId: input.weeklyAssessmentId ?? undefined,
      weeklyAssessmentItemId: input.weeklyAssessmentItemId ?? undefined,
      examSimulationId: input.examSimulationId ?? undefined,
      examSimulationItemId: input.examSimulationItemId ?? undefined,
    },
  });

  if (input.dailyPlanItemId) {
    await prisma.dailyPlanItem.update({
      where: { id: input.dailyPlanItemId },
      data: { status: PlanStatus.IN_PROGRESS },
    });
  }

  return session;
}

export async function submitAttempt(
  input: SubmitAttemptInput,
): Promise<PracticeAttemptResultView> {
  if (!isDatabaseConfigured) {
    return {
      attemptId: "demo-attempt",
      sessionId: input.sessionId ?? "demo-session",
      correctness: false,
      awardedPoints: 0,
      possiblePoints: 1,
      feedbackSummary: "Podesi bazu da bi attempt logging radio nad realnim podacima.",
      feedbackDetailed: null,
      attachments: [],
    };
  }

  const sessionId = await resolveSessionIdForAttempt(input);
  const evaluation = await evaluateQuestionResponse(input);
  const now = new Date();

  const attempt = await prisma.attempt.create({
    data: {
      studentId: input.studentId,
      questionId: input.questionId,
      sessionId,
      rawAnswer: input.rawAnswer ? JSON.parse(JSON.stringify(input.rawAnswer)) : null,
      normalizedAnswer: evaluation.normalizedAnswer,
      selectedOptionIds: input.selectedOptionIds ?? [],
      correctness: evaluation.correctness,
      awardedPoints: evaluation.awardedPoints,
      possiblePoints: evaluation.possiblePoints,
      startedAt: now,
      submittedAt: now,
      durationMs: input.durationMs ?? 0,
      skipped: Boolean(input.skipped),
      hintsUsed: input.hintsUsed ?? 0,
      confidenceRating: input.confidenceRating ?? null,
      misconceptionTags: evaluation.misconceptionTags,
      feedbackSummary: evaluation.feedbackSummary,
      feedbackDetailed: evaluation.feedbackDetailed,
      explanationShown: true,
      status: AttemptStatus.EVALUATED,
      source: input.source,
      evaluationVersion: "attempt-evaluator-v1",
      feedbackExplanationId: evaluation.canonicalExplanationId,
    },
  });

  let attachments: PracticeAttachmentView[] = [];

  if (input.attachmentFiles && input.attachmentFiles.length > 0) {
    const storedFiles = await persistAttemptImages({
      attemptId: attempt.id,
      studentId: input.studentId,
      files: input.attachmentFiles,
    });

    try {
      const createdAttachments = await Promise.all(
        storedFiles.map((file) =>
          prisma.attemptAttachment.create({
            data: {
              attemptId: attempt.id,
              studentId: input.studentId,
              sessionId,
              questionId: input.questionId,
              fileName: file.fileName,
              storageKey: file.storageKey,
              publicUrl: file.publicUrl,
              mimeType: file.mimeType,
              byteSize: file.byteSize,
            },
          }),
        ),
      );

      attachments = createdAttachments.map((file) => ({
        id: file.id,
        fileName: file.fileName,
        publicUrl: file.publicUrl,
        mimeType: file.mimeType,
        byteSize: file.byteSize,
      }));
    } catch (error) {
      await deleteStoredAttemptImages(storedFiles.map((file) => file.storageKey));
      throw error;
    }
  }

  await prisma.practiceSession.update({
    where: { id: sessionId },
    data: {
      answeredQuestions: {
        increment: 1,
      },
      totalQuestions: {
        increment: 1,
      },
      totalAwardedPoints: {
        increment: evaluation.awardedPoints,
      },
      totalPossiblePoints: {
        increment: evaluation.possiblePoints,
      },
      status: SessionStatus.COMPLETED,
      endedAt: now,
    },
  });

  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
    select: {
      dailyPlanItemId: true,
    },
  });

  if (session?.dailyPlanItemId) {
    await prisma.dailyPlanItem.update({
      where: { id: session.dailyPlanItemId },
      data: {
        status: PlanStatus.COMPLETED,
        completedAt: now,
      },
    });
  }

  await updateWeakTopics(input.studentId);

  return {
    attemptId: attempt.id,
    sessionId,
    correctness: evaluation.correctness,
    awardedPoints: evaluation.awardedPoints,
    possiblePoints: evaluation.possiblePoints,
    feedbackSummary: evaluation.feedbackSummary,
    feedbackDetailed: evaluation.feedbackDetailed,
    attachments,
  };
}

export async function evaluateAttempt(attemptId: string) {
  if (!isDatabaseConfigured) {
    return null;
  }

  return prisma.attempt.findUnique({
    where: { id: attemptId },
  });
}

export async function updateWeakTopics(studentId: string) {
  if (!isDatabaseConfigured) {
    return [];
  }

  const attempts = await prisma.attempt.findMany({
    where: {
      studentId,
      status: AttemptStatus.EVALUATED,
      submittedAt: {
        not: null,
      },
    },
    include: {
      question: {
        select: {
          topicId: true,
          subject: {
            select: {
              code: true,
            },
          },
        },
      },
    },
    orderBy: {
      submittedAt: "desc",
    },
    take: 500,
  });

  const groupedAttempts = new Map<string, typeof attempts>();

  for (const attempt of attempts) {
    const group = groupedAttempts.get(attempt.question.topicId) ?? [];
    group.push(attempt);
    groupedAttempts.set(attempt.question.topicId, group);
  }

  const upserts = Array.from(groupedAttempts.entries()).map(
    async ([topicId, topicAttempts]) => {
      const attemptCount = topicAttempts.length;
      const correctCount = topicAttempts.filter(
        (attempt) => attempt.correctness,
      ).length;
      const accuracy =
        attemptCount === 0 ? 0 : (correctCount / Math.max(attemptCount, 1)) * 100;
      const consecutiveIncorrect = topicAttempts.findIndex(
        (attempt) => attempt.correctness,
      );
      const correctedConsecutiveIncorrect =
        consecutiveIncorrect === -1 ? attemptCount : consecutiveIncorrect;
      const lastPracticedAt = topicAttempts[0]?.submittedAt ?? null;
      const reviewIntervalDays = computeReviewIntervalDays(accuracy);
      const nextReviewAt = lastPracticedAt
        ? addDays(lastPracticedAt, reviewIntervalDays)
        : null;
      const severity = computeSeverity(accuracy, correctedConsecutiveIncorrect);
      const skipCount = topicAttempts.filter((attempt) => attempt.skipped).length;
      const confidenceRatings = topicAttempts
        .map((attempt) => attempt.confidenceRating)
        .filter((rating): rating is number => typeof rating === "number");
      const confidenceProxy =
        confidenceRatings.length === 0
          ? null
          : confidenceRatings.reduce((sum, rating) => sum + rating, 0) /
            confidenceRatings.length;

      return prisma.weakTopicSnapshot.upsert({
        where: {
          studentId_topicId: {
            studentId,
            topicId,
          },
        },
        update: {
          subject: topicAttempts[0].question.subject.code,
          accuracy,
          attemptCount,
          correctCount,
          consecutiveIncorrect: correctedConsecutiveIncorrect,
          reviewIntervalDays,
          lastPracticedAt,
          nextReviewAt,
          overdueSince:
            nextReviewAt && nextReviewAt < new Date() ? nextReviewAt : null,
          severity,
          skipCount,
          confidenceProxy,
          capturedAt: new Date(),
        },
        create: {
          studentId,
          topicId,
          subject: topicAttempts[0].question.subject.code,
          accuracy,
          attemptCount,
          correctCount,
          consecutiveIncorrect: correctedConsecutiveIncorrect,
          reviewIntervalDays,
          lastPracticedAt,
          nextReviewAt,
          overdueSince:
            nextReviewAt && nextReviewAt < new Date() ? nextReviewAt : null,
          severity,
          skipCount,
          confidenceProxy,
        },
      });
    },
  );

  return Promise.all(upserts);
}
