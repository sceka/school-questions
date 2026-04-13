import { startOfWeek } from "date-fns";

import {
  AssessmentStatus,
  LearningTaskKind,
  PlanStatus,
  Subject,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { isDatabaseConfigured } from "@/lib/env";
import type { ExamSimulationView, WeeklyAssessmentView } from "@/lib/types/domain";
import { demoExamSimulation, demoWeeklyAssessment } from "@/server/demo-data";
import { getDailyPlanForDate } from "@/server/services/daily-plan";

const WEEKLY_ENGINE_VERSION = "weekly-assessment-v1";
const SIMULATION_ENGINE_VERSION = "exam-simulation-v1";

function mapAssessmentItems<
  T extends {
    id: string;
    status: AssessmentStatus;
    durationMinutes: number;
    recommendationSummary?: string | null;
    title?: string | null;
    items: Array<{
      id: string;
      subject: Subject;
      difficulty: WeeklyAssessmentView["items"][number]["difficulty"];
      estimatedDurationMinutes: number;
      selectionReason: string;
      topic: { name: string } | null;
    }>;
  },
>(record: T) {
  return record.items.map((item) => ({
    id: item.id,
    subject: item.subject,
    topic: item.topic?.name ?? "Review blok",
    difficulty: item.difficulty,
    estimatedDurationMinutes: item.estimatedDurationMinutes,
    selectionReason: item.selectionReason,
  }));
}

export async function createWeeklyAssessment(
  studentId: string,
): Promise<WeeklyAssessmentView> {
  if (!isDatabaseConfigured) {
    return demoWeeklyAssessment;
  }

  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const existing = await prisma.weeklyAssessment.findUnique({
    where: {
      studentId_weekStartDate: {
        studentId,
        weekStartDate: weekStart,
      },
    },
    include: {
      items: {
        include: {
          topic: true,
        },
        orderBy: {
          displayOrder: "asc",
        },
      },
    },
  });

  if (existing) {
    return {
      id: existing.id,
      status: existing.status,
      durationMinutes: existing.durationMinutes,
      recommendationSummary:
        existing.recommendationSummary ?? "Procjena je već generisana za ovu sedmicu.",
      items: mapAssessmentItems(existing),
    };
  }

  const todayPlan = await getDailyPlanForDate(studentId, new Date());
  const items = todayPlan.items.map((item, index) => ({
    displayOrder: index + 1,
    subject: item.subject,
    topicId: item.topicId ?? null,
    questionId: null,
    taskKind: LearningTaskKind.QUESTION_TASK,
    taskType: item.taskType ?? null,
    difficulty: item.difficulty,
    estimatedDurationMinutes: item.estimatedDurationMinutes + 3,
    pointsPossible: 2,
    selectionReason: `${item.selectionReason} Sedmična mini proba zadržava isti fokus, ali sa malo većim opterećenjem.`,
    status: PlanStatus.PENDING,
  }));

  const assessment = await prisma.weeklyAssessment.create({
    data: {
      studentId,
      weekStartDate: weekStart,
      status: AssessmentStatus.READY,
      durationMinutes: items.reduce(
        (sum, item) => sum + item.estimatedDurationMinutes,
        0,
      ),
      engineVersion: WEEKLY_ENGINE_VERSION,
      recommendationSummary:
        "Mini proba je generisana iz dnevnog fokusa + slabih oblasti da naredna sedmica krene preciznije.",
      items: {
        create: items,
      },
    },
    include: {
      items: {
        include: {
          topic: true,
        },
        orderBy: {
          displayOrder: "asc",
        },
      },
    },
  });

  return {
    id: assessment.id,
    status: assessment.status,
    durationMinutes: assessment.durationMinutes,
    recommendationSummary:
      assessment.recommendationSummary ?? demoWeeklyAssessment.recommendationSummary,
    items: mapAssessmentItems(assessment),
  };
}

export async function createExamSimulation(
  studentId: string,
): Promise<ExamSimulationView> {
  if (!isDatabaseConfigured) {
    return demoExamSimulation;
  }

  const existing = await prisma.examSimulation.findFirst({
    where: {
      studentId,
      status: {
        in: [AssessmentStatus.DRAFT, AssessmentStatus.READY, AssessmentStatus.IN_PROGRESS],
      },
    },
    include: {
      items: {
        include: {
          topic: true,
        },
        orderBy: {
          displayOrder: "asc",
        },
      },
    },
    orderBy: {
      generatedAt: "desc",
    },
  });

  if (existing) {
    return {
      id: existing.id,
      status: existing.status,
      durationMinutes: existing.durationMinutes,
      title: existing.title ?? demoExamSimulation.title,
      items: mapAssessmentItems(existing),
    };
  }

  const questionPool = await prisma.question.findMany({
    where: {
      isActive: true,
    },
    include: {
      topic: true,
      subject: true,
    },
    orderBy: [{ isOfficial: "desc" }, { difficulty: "desc" }],
    take: 12,
  });

  const bySubject = new Map<Subject, typeof questionPool>();

  for (const question of questionPool) {
    const subjectQuestions = bySubject.get(question.subject.code) ?? [];
    subjectQuestions.push(question);
    bySubject.set(question.subject.code, subjectQuestions);
  }

  const simulationItems = [
    ...(bySubject.get(Subject.NATIVE_LANGUAGE) ?? []).slice(0, 2),
    ...(bySubject.get(Subject.MATHEMATICS) ?? []).slice(0, 2),
    ...(bySubject.get(Subject.ENGLISH) ?? []).slice(0, 2),
  ].map((question, index) => ({
    displayOrder: index + 1,
    subject: question.subject.code,
    topicId: question.topicId,
    questionId: question.id,
    taskKind: LearningTaskKind.QUESTION_TASK,
    taskType: question.taskType,
    difficulty: question.difficulty,
    estimatedDurationMinutes: Math.max(
      8,
      Math.ceil((question.estimatedDurationSec ?? 180) / 60),
    ),
    pointsPossible: question.points,
    selectionReason:
      "Pitanje je izabrano da liči na ritam i raspored težine pravog eksternog testa.",
    status: PlanStatus.PENDING,
  }));

  const simulation = await prisma.examSimulation.create({
    data: {
      studentId,
      title: "Simulacija eksternog testa",
      status: AssessmentStatus.READY,
      durationMinutes: simulationItems.reduce(
        (sum, item) => sum + item.estimatedDurationMinutes,
        0,
      ),
      engineVersion: SIMULATION_ENGINE_VERSION,
      blueprintJson: {
        subjects: ["NATIVE_LANGUAGE", "MATHEMATICS", "ENGLISH"],
        note: "Minimalni exam simulation skeleton",
      },
      items: {
        create: simulationItems,
      },
    },
    include: {
      items: {
        include: {
          topic: true,
        },
        orderBy: {
          displayOrder: "asc",
        },
      },
    },
  });

  return {
    id: simulation.id,
    status: simulation.status,
    durationMinutes: simulation.durationMinutes,
    title: simulation.title ?? demoExamSimulation.title,
    items: mapAssessmentItems(simulation),
  };
}
