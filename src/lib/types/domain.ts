import type {
  AnswerFormat,
  AssessmentStatus,
  Difficulty,
  PlanStatus,
  PracticeSource,
  Subject,
  TaskType,
  UserRole,
  WeaknessSeverity,
} from "@/generated/prisma/enums";

export type AppUserContext = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentProfileId?: string | null;
};

export type DailyPlanItemView = {
  id: string;
  subject: Subject;
  topic: string;
  topicId?: string | null;
  prompt: string;
  taskType?: TaskType | null;
  difficulty: Difficulty;
  estimatedDurationMinutes: number;
  selectionReason: string;
  status: PlanStatus;
};

export type DailyPlanView = {
  id: string;
  date: string;
  totalEstimatedMinutes: number;
  status: PlanStatus;
  items: DailyPlanItemView[];
};

export type SubjectProgressView = {
  subject: Subject;
  accuracy: number;
  completedCount: number;
  plannedCount: number;
};

export type WeakTopicView = {
  topicId: string;
  topicName: string;
  subject: Subject;
  severity: WeaknessSeverity;
  accuracy: number;
  nextReviewAt?: string | null;
  consecutiveIncorrect: number;
};

export type TrendPoint = {
  label: string;
  accuracy: number;
  tasksCompleted: number;
  minutes: number;
};

export type HeatmapCell = {
  date: string;
  tasksCompleted: number;
  minutes: number;
};

export type RecentSessionView = {
  id: string;
  label: string;
  source: PracticeSource;
  startedAt: string;
  durationMinutes: number;
  correctCount: number;
  totalCount: number;
};

export type StudentDashboardData = {
  studentName: string;
  streakCount: number;
  todayMinutes: number;
  completedTasks: number;
  totalTasks: number;
  todayAccuracy: number;
  dailyPlan: DailyPlanView;
  subjectProgress: SubjectProgressView[];
  weakTopics: WeakTopicView[];
};

export type GuardianDashboardData = {
  studentName: string;
  totalMinutesToday: number;
  tasksCompletedToday: number;
  accuracyToday: number;
  skippedSubjectSignal: string | null;
  subjectBreakdown: SubjectProgressView[];
  weakTopics: WeakTopicView[];
  trend7Days: TrendPoint[];
  trend30Days: TrendPoint[];
  heatmap: HeatmapCell[];
  recentSessions: RecentSessionView[];
};

export type AssessmentItemView = {
  id: string;
  subject: Subject;
  topic: string;
  difficulty: Difficulty;
  estimatedDurationMinutes: number;
  selectionReason: string;
};

export type WeeklyAssessmentView = {
  id: string;
  status: AssessmentStatus;
  durationMinutes: number;
  recommendationSummary: string;
  items: AssessmentItemView[];
};

export type ExamSimulationView = {
  id: string;
  status: AssessmentStatus;
  durationMinutes: number;
  title: string;
  items: AssessmentItemView[];
};

export type PracticeOptionView = {
  id: string;
  optionKey: string;
  text: string;
};

export type PracticeAttachmentView = {
  id: string;
  fileName: string;
  publicUrl: string;
  mimeType: string;
  byteSize: number;
};

export type PracticeAttemptResultView = {
  attemptId: string;
  sessionId: string;
  correctness: boolean;
  awardedPoints: number;
  possiblePoints: number;
  feedbackSummary: string;
  feedbackDetailed: string | null;
  attachments: PracticeAttachmentView[];
};

export type PracticeQuestionView = {
  questionId: string;
  prompt: string;
  taskType: TaskType;
  answerFormat: AnswerFormat;
  difficulty: Difficulty;
  options: PracticeOptionView[];
  allowsImageUpload: boolean;
};

export type PracticePlanItemView = DailyPlanItemView & {
  dailyPlanId: string;
  question: PracticeQuestionView | null;
};

export type PracticeWorkspaceView = {
  date: string;
  dailyPlanId: string;
  studentName: string;
  items: PracticePlanItemView[];
};

export type QuestionBankItemView = {
  id: string;
  questionId: string;
  subject: Subject;
  topic: string;
  prompt: string;
  difficulty: Difficulty;
  answerFormat: AnswerFormat;
  sourceTitle: string | null;
  sourceQuestionNumber: string | null;
  options: PracticeOptionView[];
};

export type QuestionBankWorkspaceView = {
  studentName: string;
  items: QuestionBankItemView[];
};

export type ArchiveLanguageVariantView = "MAIN" | "ALB";

export type ArchivePdfItemView = {
  id: string;
  subjectCode: Subject | null;
  subjectKey: string;
  subjectLabel: string;
  title: string;
  year: number | null;
  term: string;
  variant: string | null;
  languageVariant: ArchiveLanguageVariantView;
  pageCount: number | null;
  taskCount: number;
  previewUrl: string;
  sourceUrl: string;
};

export type ArchivePdfWorkspaceView = {
  studentName: string;
  items: ArchivePdfItemView[];
};
