import { Prisma } from "@/generated/prisma/client";
import type { PracticeWorkspaceView } from "@/lib/types/domain";
import { prisma, withDatabaseReadFallback } from "@/lib/db";
import { demoDailyPlan, demoStudentDashboard } from "@/server/demo-data";
import { getDailyPlanForDate } from "@/server/services/daily-plan";

function mapPracticeWorkspace(
  plan: Prisma.DailyPlanGetPayload<{
    include: {
      student: {
        include: {
          user: true;
        };
      };
      items: {
        include: {
          topic: true;
          question: {
            include: {
              options: {
                orderBy: {
                  sortOrder: "asc";
                };
              };
            };
          };
        };
        orderBy: {
          displayOrder: "asc";
        };
      };
    };
  }>,
): PracticeWorkspaceView {
  return {
    date: plan.date.toISOString(),
    dailyPlanId: plan.id,
    studentName: plan.student.preferredName ?? plan.student.user.fullName,
    items: plan.items.map((item) => ({
      id: item.id,
      dailyPlanId: plan.id,
      subject: item.subject,
      topic: item.topic?.name ?? "Review blok",
      topicId: item.topicId,
      prompt:
        item.question?.normalizedPrompt ??
        (item.metadata &&
        typeof item.metadata === "object" &&
        "prompt" in item.metadata
          ? String(item.metadata.prompt)
          : "Pregledaj kratku lekciju i prepričaj najvažnije pravilo."),
      taskType: item.taskType,
      difficulty: item.difficulty,
      estimatedDurationMinutes: item.estimatedDurationMinutes,
      selectionReason: item.selectionReason,
      status: item.status,
      question: item.question
        ? {
            questionId: item.question.id,
            prompt: item.question.normalizedPrompt,
            taskType: item.question.taskType,
            answerFormat: item.question.answerFormat,
            difficulty: item.question.difficulty,
            allowsImageUpload: true,
            options: item.question.options.map((option) => ({
              id: option.id,
              optionKey: option.optionKey,
              text: option.text,
            })),
          }
        : null,
    })),
  };
}

export async function getPracticeWorkspace(
  studentId: string,
  date: Date | string,
): Promise<PracticeWorkspaceView> {
  return withDatabaseReadFallback(
    async () => {
      const ensuredPlan = await getDailyPlanForDate(studentId, date);
      const plan = await prisma.dailyPlan.findUniqueOrThrow({
        where: {
          id: ensuredPlan.id,
        },
        include: {
          student: {
            include: {
              user: true,
            },
          },
          items: {
            include: {
              topic: true,
              question: {
                include: {
                  options: {
                    orderBy: {
                      sortOrder: "asc",
                    },
                  },
                },
              },
            },
            orderBy: {
              displayOrder: "asc",
            },
          },
        },
      });

      return mapPracticeWorkspace(plan);
    },
    () => ({
      date: new Date().toISOString(),
      dailyPlanId: demoDailyPlan.id,
      studentName: demoStudentDashboard.studentName,
      items: demoDailyPlan.items.map((item) => ({
        ...item,
        dailyPlanId: demoDailyPlan.id,
        question: {
          questionId: item.id,
          prompt: item.prompt,
          taskType: item.taskType ?? "SHORT_ANSWER",
          answerFormat:
            item.taskType === "MULTIPLE_CHOICE" ? "SINGLE_OPTION" : "FREE_TEXT",
          difficulty: item.difficulty,
          allowsImageUpload: true,
          options:
            item.taskType === "MULTIPLE_CHOICE"
              ? [
                  {
                    id: `${item.id}-a`,
                    optionKey: "A",
                    text: "Primjer opcije A",
                  },
                  {
                    id: `${item.id}-b`,
                    optionKey: "B",
                    text: "Primjer opcije B",
                  },
                ]
              : [],
        },
      })),
    }),
  );
}
