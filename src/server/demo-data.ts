import {
  AssessmentStatus,
  Difficulty,
  PlanStatus,
  PracticeSource,
  Subject,
  TaskType,
  WeaknessSeverity,
} from "@/generated/prisma/enums";
import type {
  DailyPlanView,
  ExamSimulationView,
  GuardianDashboardData,
  QuestionBankWorkspaceView,
  StudentDashboardData,
  WeeklyAssessmentView,
} from "@/lib/types/domain";

export const demoDailyPlan: DailyPlanView = {
  id: "demo-daily-plan",
  date: new Date().toISOString(),
  totalEstimatedMinutes: 47,
  status: PlanStatus.PENDING,
  items: [
    {
      id: "plan-native-1",
      subject: Subject.NATIVE_LANGUAGE,
      topic: "Pravopis i razumijevanje teksta",
      topicId: "topic-native-pravopis",
      prompt: "Izaberi pravilno napisanu rečenicu i objasni pravilo.",
      taskType: TaskType.MULTIPLE_CHOICE,
      difficulty: Difficulty.MEDIUM,
      estimatedDurationMinutes: 12,
      selectionReason:
        "Tema je česta na zvaničnim testovima i dugo nije ponavljana.",
      status: PlanStatus.PENDING,
    },
    {
      id: "plan-math-1",
      subject: Subject.MATHEMATICS,
      topic: "Linearne jednačine",
      topicId: "topic-math-linear",
      prompt: "Riješi jednačinu i pokaži korake do konačnog rješenja.",
      taskType: TaskType.NUMERIC_ANSWER,
      difficulty: Difficulty.MEDIUM,
      estimatedDurationMinutes: 15,
      selectionReason:
        "Tačnost je pala ispod 60%, pa tema ulazi u brži review ciklus.",
      status: PlanStatus.PENDING,
    },
    {
      id: "plan-eng-1",
      subject: Subject.ENGLISH,
      topic: "Reported speech",
      topicId: "topic-eng-reported",
      prompt: "Preoblikuj rečenice u reported speech bez promjene značenja.",
      taskType: TaskType.GRAMMAR_TRANSFORMATION,
      difficulty: Difficulty.HARD,
      estimatedDurationMinutes: 20,
      selectionReason:
        "Tri uzastopne greške su podigle severity teme i traže jaču intervenciju.",
      status: PlanStatus.PENDING,
    },
  ],
};

export const demoStudentDashboard: StudentDashboardData = {
  studentName: "Mia",
  streakCount: 6,
  todayMinutes: 18,
  completedTasks: 1,
  totalTasks: 3,
  todayAccuracy: 71,
  dailyPlan: demoDailyPlan,
  subjectProgress: [
    {
      subject: Subject.NATIVE_LANGUAGE,
      accuracy: 78,
      completedCount: 9,
      plannedCount: 12,
    },
    {
      subject: Subject.MATHEMATICS,
      accuracy: 61,
      completedCount: 7,
      plannedCount: 11,
    },
    {
      subject: Subject.ENGLISH,
      accuracy: 67,
      completedCount: 8,
      plannedCount: 10,
    },
  ],
  weakTopics: [
    {
      topicId: "weak-math-linear",
      topicName: "Linearne jednačine",
      subject: Subject.MATHEMATICS,
      severity: WeaknessSeverity.HIGH,
      accuracy: 54,
      nextReviewAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      consecutiveIncorrect: 3,
    },
    {
      topicId: "weak-eng-reported",
      topicName: "Reported speech",
      subject: Subject.ENGLISH,
      severity: WeaknessSeverity.CRITICAL,
      accuracy: 50,
      nextReviewAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      consecutiveIncorrect: 4,
    },
  ],
};

export const demoGuardianDashboard: GuardianDashboardData = {
  studentName: "Mia",
  totalMinutesToday: 18,
  tasksCompletedToday: 1,
  accuracyToday: 71,
  skippedSubjectSignal:
    "Engleski je u posljednjih 7 dana otvaran rjeđe od ostala dva predmeta.",
  subjectBreakdown: demoStudentDashboard.subjectProgress,
  weakTopics: demoStudentDashboard.weakTopics,
  trend7Days: [
    { label: "Pon", accuracy: 68, tasksCompleted: 6, minutes: 34 },
    { label: "Uto", accuracy: 72, tasksCompleted: 5, minutes: 29 },
    { label: "Sri", accuracy: 64, tasksCompleted: 4, minutes: 25 },
    { label: "Čet", accuracy: 75, tasksCompleted: 7, minutes: 40 },
    { label: "Pet", accuracy: 70, tasksCompleted: 5, minutes: 31 },
    { label: "Sub", accuracy: 82, tasksCompleted: 4, minutes: 22 },
    { label: "Ned", accuracy: 71, tasksCompleted: 3, minutes: 18 },
  ],
  trend30Days: [
    { label: "Sed. 1", accuracy: 66, tasksCompleted: 24, minutes: 128 },
    { label: "Sed. 2", accuracy: 69, tasksCompleted: 26, minutes: 140 },
    { label: "Sed. 3", accuracy: 73, tasksCompleted: 30, minutes: 162 },
    { label: "Sed. 4", accuracy: 71, tasksCompleted: 28, minutes: 149 },
  ],
  heatmap: Array.from({ length: 28 }, (_, index) => ({
    date: new Date(Date.now() - index * 24 * 60 * 60 * 1000).toISOString(),
    tasksCompleted: index % 6 === 0 ? 0 : (index % 4) + 2,
    minutes: index % 6 === 0 ? 0 : 16 + (index % 5) * 7,
  })).reverse(),
  recentSessions: [
    {
      id: "session-1",
      label: "Dnevni plan / Matematika",
      source: PracticeSource.DAILY_PLAN,
      startedAt: new Date().toISOString(),
      durationMinutes: 18,
      correctCount: 5,
      totalCount: 7,
    },
    {
      id: "session-2",
      label: "Mini proba / sva 3 predmeta",
      source: PracticeSource.WEEKLY_ASSESSMENT,
      startedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      durationMinutes: 42,
      correctCount: 14,
      totalCount: 20,
    },
  ],
};

export const demoWeeklyAssessment: WeeklyAssessmentView = {
  id: "weekly-assessment-demo",
  status: AssessmentStatus.READY,
  durationMinutes: 45,
  recommendationSummary:
    "Zadržati matematiku u fokusu, ali ubaciti više kratkih zadataka iz engleskog da se vrati kontinuitet.",
  items: [
    {
      id: "wa-1",
      subject: Subject.NATIVE_LANGUAGE,
      topic: "Čitanje sa razumijevanjem",
      difficulty: Difficulty.MEDIUM,
      estimatedDurationMinutes: 12,
      selectionReason: "Visoka frekvencija na zvaničnim testovima.",
    },
    {
      id: "wa-2",
      subject: Subject.MATHEMATICS,
      topic: "Razlomci i proporcije",
      difficulty: Difficulty.HARD,
      estimatedDurationMinutes: 18,
      selectionReason: "Slaba oblast + overdue review.",
    },
    {
      id: "wa-3",
      subject: Subject.ENGLISH,
      topic: "Vocabulary in context",
      difficulty: Difficulty.MEDIUM,
      estimatedDurationMinutes: 15,
      selectionReason: "Balans težine i širine pokrivenosti.",
    },
  ],
};

export const demoExamSimulation: ExamSimulationView = {
  id: "exam-simulation-demo",
  status: AssessmentStatus.DRAFT,
  durationMinutes: 90,
  title: "Simulacija eksternog testa",
  items: [
    {
      id: "sim-1",
      subject: Subject.NATIVE_LANGUAGE,
      topic: "Gramatika i pravopis",
      difficulty: Difficulty.MEDIUM,
      estimatedDurationMinutes: 25,
      selectionReason: "Prati strukturu zvaničnih testova po sekcijama.",
    },
    {
      id: "sim-2",
      subject: Subject.MATHEMATICS,
      topic: "Algebra i geometrija",
      difficulty: Difficulty.HARD,
      estimatedDurationMinutes: 35,
      selectionReason: "Kombinuje česte teme i slabije rezultate.",
    },
    {
      id: "sim-3",
      subject: Subject.ENGLISH,
      topic: "Reading + grammar mix",
      difficulty: Difficulty.MEDIUM,
      estimatedDurationMinutes: 30,
      selectionReason: "Sličan raspored težine kao na realnom ispitu.",
    },
  ],
};

export const demoQuestionBankWorkspace: QuestionBankWorkspaceView = {
  studentName: "Mia",
  items: [
    {
      id: "question-bank-native-1",
      questionId: "question-bank-native-1",
      subject: Subject.NATIVE_LANGUAGE,
      topic: "Pravopis",
      prompt: "Koja rečenica je pravilno napisana?",
      difficulty: Difficulty.MEDIUM,
      answerFormat: "SINGLE_OPTION",
      sourceTitle: "Zvanični zadaci · primjer",
      sourceQuestionNumber: "1",
      options: [
        {
          id: "question-bank-native-1-a",
          optionKey: "A",
          text: "Neznam da li ce doci.",
        },
        {
          id: "question-bank-native-1-b",
          optionKey: "B",
          text: "Ne znam da li će doći.",
        },
        {
          id: "question-bank-native-1-c",
          optionKey: "C",
          text: "Neznam dali će doći.",
        },
      ],
    },
    {
      id: "question-bank-math-1",
      questionId: "question-bank-math-1",
      subject: Subject.MATHEMATICS,
      topic: "Linearne jednačine",
      prompt: "Koje je rješenje jednačine 3x - 5 = 16?",
      difficulty: Difficulty.MEDIUM,
      answerFormat: "SINGLE_OPTION",
      sourceTitle: "Zvanični zadaci · primjer",
      sourceQuestionNumber: "2",
      options: [
        {
          id: "question-bank-math-1-a",
          optionKey: "A",
          text: "x = 5",
        },
        {
          id: "question-bank-math-1-b",
          optionKey: "B",
          text: "x = 7",
        },
        {
          id: "question-bank-math-1-c",
          optionKey: "C",
          text: "x = 9",
        },
      ],
    },
    {
      id: "question-bank-eng-1",
      questionId: "question-bank-eng-1",
      subject: Subject.ENGLISH,
      topic: "Reported speech",
      prompt: 'Choose the correct reported sentence for: "I am tired," she said.',
      difficulty: Difficulty.MEDIUM,
      answerFormat: "SINGLE_OPTION",
      sourceTitle: "Zvanični zadaci · primjer",
      sourceQuestionNumber: "3",
      options: [
        {
          id: "question-bank-eng-1-a",
          optionKey: "A",
          text: "She said that she is tired.",
        },
        {
          id: "question-bank-eng-1-b",
          optionKey: "B",
          text: "She said that she was tired.",
        },
        {
          id: "question-bank-eng-1-c",
          optionKey: "C",
          text: "She said she tired.",
        },
      ],
    },
  ],
};
