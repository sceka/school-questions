import { Prisma } from "@/generated/prisma/client";
import { prisma, withDatabaseReadFallback } from "@/lib/db";
import type { QuestionBankWorkspaceView } from "@/lib/types/domain";
import { demoQuestionBankWorkspace } from "@/server/demo-data";

const subjectOrder = {
  NATIVE_LANGUAGE: 0,
  MATHEMATICS: 1,
  ENGLISH: 2,
} as const;

type QuestionBankQuestion = Prisma.QuestionGetPayload<{
  include: {
    topic: {
      select: {
        name: true;
      };
    };
    subject: {
      select: {
        code: true;
      };
    };
    sourceExam: {
      select: {
        title: true;
        year: true;
        season: true;
      };
    };
    options: {
      select: {
        id: true;
        optionKey: true;
        text: true;
      };
    };
  };
}>;

function buildSourceTitle(question: QuestionBankQuestion) {
  if (!question.sourceExam) {
    return null;
  }

  const parts = [
    question.sourceExam.year ? String(question.sourceExam.year) : null,
    question.sourceExam.title,
    question.sourceExam.season ?? null,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" · ") : null;
}

function parseQuestionNumber(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const parsed = Number.parseFloat(value.replace(",", "."));

  return Number.isFinite(parsed) ? parsed : null;
}

function compareQuestions(left: QuestionBankQuestion, right: QuestionBankQuestion) {
  const subjectDiff =
    subjectOrder[left.subject.code] - subjectOrder[right.subject.code];

  if (subjectDiff !== 0) {
    return subjectDiff;
  }

  const yearDiff = (right.sourceExam?.year ?? 0) - (left.sourceExam?.year ?? 0);

  if (yearDiff !== 0) {
    return yearDiff;
  }

  const titleDiff = (left.sourceExam?.title ?? "").localeCompare(
    right.sourceExam?.title ?? "",
    "sr-Latn-ME",
  );

  if (titleDiff !== 0) {
    return titleDiff;
  }

  const leftQuestionNumber = parseQuestionNumber(left.sourceQuestionNumber);
  const rightQuestionNumber = parseQuestionNumber(right.sourceQuestionNumber);

  if (leftQuestionNumber != null && rightQuestionNumber != null) {
    return leftQuestionNumber - rightQuestionNumber;
  }

  if (leftQuestionNumber != null) {
    return -1;
  }

  if (rightQuestionNumber != null) {
    return 1;
  }

  return (left.sourceQuestionNumber ?? "").localeCompare(
    right.sourceQuestionNumber ?? "",
    "sr-Latn-ME",
  );
}

export async function getQuestionBankWorkspace(
  studentId: string,
): Promise<QuestionBankWorkspaceView> {
  return withDatabaseReadFallback(
    async () => {
      const [student, questions] = await Promise.all([
        prisma.studentProfile.findUniqueOrThrow({
          where: { id: studentId },
          include: { user: true },
        }),
        prisma.question.findMany({
          where: {
            isActive: true,
            isOfficial: true,
            options: {
              some: {},
            },
          },
          include: {
            topic: {
              select: {
                name: true,
              },
            },
            subject: {
              select: {
                code: true,
              },
            },
            sourceExam: {
              select: {
                title: true,
                year: true,
                season: true,
              },
            },
            options: {
              orderBy: {
                sortOrder: "asc",
              },
              select: {
                id: true,
                optionKey: true,
                text: true,
              },
            },
          },
          take: 1000,
        }),
      ]);

      const items = questions
        .sort(compareQuestions)
        .map((question) => ({
          id: question.id,
          questionId: question.id,
          subject: question.subject.code,
          topic: question.topic.name,
          prompt: question.normalizedPrompt,
          difficulty: question.difficulty,
          answerFormat: question.answerFormat,
          sourceTitle: buildSourceTitle(question),
          sourceQuestionNumber: question.sourceQuestionNumber ?? null,
          options: question.options.map((option) => ({
            id: option.id,
            optionKey: option.optionKey,
            text: option.text,
          })),
        }));

      return {
        studentName: student.preferredName ?? student.user.fullName,
        items,
      };
    },
    () => demoQuestionBankWorkspace,
  );
}
