import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import {
  AnswerFormat,
  AuditAction,
  CognitiveLevel,
  Difficulty,
  ExplanationScope,
  ExplanationType,
  ImportJobStatus,
  ImportJobType,
  Subject,
  TaskType,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { isDatabaseConfigured } from "@/lib/env";

const subjectSchema = z.object({
  code: z.nativeEnum(Subject),
  name: z.string().min(1),
  shortLabel: z.string().min(1),
});

const topicSchema = z.object({
  subject: z.nativeEnum(Subject),
  slug: z.string().min(1),
  name: z.string().min(1),
  gradeTags: z.array(z.number().int()).default([9]),
});

const examSchema = z.object({
  key: z.string().min(1),
  subject: z.nativeEnum(Subject),
  title: z.string().min(1),
  year: z.number().int().optional(),
  season: z.string().optional(),
  durationMinutes: z.number().int().optional(),
});

const questionSchema = z.object({
  subject: z.nativeEnum(Subject),
  topicSlug: z.string().min(1),
  sourceExamKey: z.string().optional(),
  sourceQuestionNumber: z.string().min(1),
  taskType: z.nativeEnum(TaskType),
  answerFormat: z.nativeEnum(AnswerFormat),
  cognitiveLevel: z.nativeEnum(CognitiveLevel),
  difficulty: z.nativeEnum(Difficulty),
  gradeFoundation: z.number().int(),
  originalText: z.string().min(1),
  normalizedPrompt: z.string().min(1),
  canonicalAnswer: z.string().optional(),
  points: z.number().default(1),
  options: z
    .array(
      z.object({
        key: z.string().min(1),
        text: z.string().min(1),
        isCorrect: z.boolean().default(false),
        misconceptionTag: z.string().optional(),
      }),
    )
    .default([]),
});

const explanationSchema = z.object({
  scope: z.nativeEnum(ExplanationScope),
  type: z.nativeEnum(ExplanationType),
  sourceQuestionNumber: z.string().optional(),
  topicSlug: z.string().optional(),
  shortText: z.string().optional(),
  detailedText: z.string().optional(),
  ruleText: z.string().optional(),
});

export const datasetSchema = z.object({
  subjects: z.array(subjectSchema).default([]),
  topics: z.array(topicSchema).default([]),
  exams: z.array(examSchema).default([]),
  questions: z.array(questionSchema).default([]),
  explanations: z.array(explanationSchema).default([]),
});

export async function runDatasetImport(input: {
  filePath: string;
  uploadedByUserId?: string;
}) {
  if (!isDatabaseConfigured) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const resolvedFilePath = path.resolve(input.filePath);
  const rawFile = await readFile(resolvedFilePath, "utf8");
  const checksum = createHash("sha256").update(rawFile).digest("hex");
  const parsed = datasetSchema.parse(JSON.parse(rawFile));
  const conflicts: string[] = [];
  const counts = {
    subjects: 0,
    topics: 0,
    exams: 0,
    questions: 0,
    explanations: 0,
  };

  const importJob = await prisma.importJob.create({
    data: {
      type: ImportJobType.FULL_DATASET,
      status: ImportJobStatus.RUNNING,
      sourceName: path.basename(resolvedFilePath),
      sourceChecksum: checksum,
      payloadPath: resolvedFilePath,
      uploadedByUserId: input.uploadedByUserId,
      startedAt: new Date(),
    },
  });

  try {
    const subjectIdByCode = new Map<Subject, string>();
    const topicIdByKey = new Map<string, string>();
    const examIdByKey = new Map<string, string>();
    const questionIdByNumber = new Map<string, string>();

    for (const subject of parsed.subjects) {
      const record = await prisma.subjectCatalog.upsert({
        where: { code: subject.code },
        update: {
          name: subject.name,
          shortLabel: subject.shortLabel,
        },
        create: {
          code: subject.code,
          name: subject.name,
          shortLabel: subject.shortLabel,
        },
      });

      subjectIdByCode.set(subject.code, record.id);
      counts.subjects += 1;
    }

    for (const topic of parsed.topics) {
      const subjectId = subjectIdByCode.get(topic.subject);

      if (!subjectId) {
        conflicts.push(`Topic "${topic.slug}" references missing subject ${topic.subject}.`);
        continue;
      }

      const record = await prisma.topic.upsert({
        where: {
          subjectId_slug: {
            subjectId,
            slug: topic.slug,
          },
        },
        update: {
          name: topic.name,
          normalizedName: topic.name.toLowerCase(),
          gradeTags: topic.gradeTags,
        },
        create: {
          subjectId,
          slug: topic.slug,
          name: topic.name,
          normalizedName: topic.name.toLowerCase(),
          gradeTags: topic.gradeTags,
        },
      });

      topicIdByKey.set(`${topic.subject}:${topic.slug}`, record.id);
      counts.topics += 1;
    }

    for (const exam of parsed.exams) {
      const subjectId = subjectIdByCode.get(exam.subject);

      if (!subjectId) {
        conflicts.push(`Exam "${exam.key}" references missing subject ${exam.subject}.`);
        continue;
      }

      const record = await prisma.exam.upsert({
        where: { id: exam.key },
        update: {
          title: exam.title,
          year: exam.year,
          season: exam.season,
          durationMinutes: exam.durationMinutes,
        },
        create: {
          id: exam.key,
          subjectId,
          title: exam.title,
          year: exam.year,
          season: exam.season,
          durationMinutes: exam.durationMinutes,
        },
      });

      examIdByKey.set(exam.key, record.id);
      counts.exams += 1;
    }

    for (const question of parsed.questions) {
      const subjectId = subjectIdByCode.get(question.subject);
      const topicId = topicIdByKey.get(`${question.subject}:${question.topicSlug}`);
      const sourceExamId = question.sourceExamKey
        ? examIdByKey.get(question.sourceExamKey)
        : null;

      if (!subjectId || !topicId) {
        conflicts.push(
          `Question "${question.sourceQuestionNumber}" is missing subject/topic mapping.`,
        );
        continue;
      }

      if (question.sourceExamKey && !sourceExamId) {
        conflicts.push(
          `Question "${question.sourceQuestionNumber}" references missing exam ${question.sourceExamKey}.`,
        );
        continue;
      }

      const existingByPrompt = await prisma.question.findFirst({
        where: {
          subjectId,
          normalizedPrompt: question.normalizedPrompt,
        },
      });

      const record =
        sourceExamId != null
          ? await prisma.question.upsert({
              where: {
                sourceExamId_sourceQuestionNumber: {
                  sourceExamId,
                  sourceQuestionNumber: question.sourceQuestionNumber,
                },
              },
              update: {
                topicId,
                taskType: question.taskType,
                answerFormat: question.answerFormat,
                cognitiveLevel: question.cognitiveLevel,
                difficulty: question.difficulty,
                originalText: question.originalText,
                normalizedPrompt: question.normalizedPrompt,
                canonicalAnswer: question.canonicalAnswer,
                points: question.points,
              },
              create: {
                subjectId,
                sourceExamId,
                sourceQuestionNumber: question.sourceQuestionNumber,
                topicId,
                gradeFoundation: question.gradeFoundation,
                taskType: question.taskType,
                answerFormat: question.answerFormat,
                cognitiveLevel: question.cognitiveLevel,
                difficulty: question.difficulty,
                originalText: question.originalText,
                normalizedPrompt: question.normalizedPrompt,
                canonicalAnswer: question.canonicalAnswer,
                points: question.points,
              },
            })
          : existingByPrompt
            ? await prisma.question.update({
                where: { id: existingByPrompt.id },
                data: {
                  topicId,
                  taskType: question.taskType,
                  answerFormat: question.answerFormat,
                  cognitiveLevel: question.cognitiveLevel,
                  difficulty: question.difficulty,
                  originalText: question.originalText,
                  normalizedPrompt: question.normalizedPrompt,
                  canonicalAnswer: question.canonicalAnswer,
                  points: question.points,
                },
              })
            : await prisma.question.create({
                data: {
                  subjectId,
                  sourceQuestionNumber: question.sourceQuestionNumber,
                  topicId,
                  gradeFoundation: question.gradeFoundation,
                  taskType: question.taskType,
                  answerFormat: question.answerFormat,
                  cognitiveLevel: question.cognitiveLevel,
                  difficulty: question.difficulty,
                  originalText: question.originalText,
                  normalizedPrompt: question.normalizedPrompt,
                  canonicalAnswer: question.canonicalAnswer,
                  points: question.points,
                },
              });

      questionIdByNumber.set(question.sourceQuestionNumber, record.id);
      counts.questions += 1;

      if (question.options.length > 0) {
        await prisma.questionOption.deleteMany({
          where: {
            questionId: record.id,
          },
        });

        await prisma.questionOption.createMany({
          data: question.options.map((option, index) => ({
            questionId: record.id,
            optionKey: option.key,
            text: option.text,
            sortOrder: index + 1,
            isCorrect: option.isCorrect,
            misconceptionTag: option.misconceptionTag,
          })),
        });
      }
    }

    for (const explanation of parsed.explanations) {
      const questionId = explanation.sourceQuestionNumber
        ? questionIdByNumber.get(explanation.sourceQuestionNumber)
        : null;
      const topicId = explanation.topicSlug
        ? Array.from(topicIdByKey.entries()).find(([key]) =>
            key.endsWith(`:${explanation.topicSlug}`),
          )?.[1] ?? null
        : null;

      if (!questionId && !topicId) {
        conflicts.push("Explanation could not be linked to a question or topic.");
        continue;
      }

      await prisma.explanation.create({
        data: {
          scope: explanation.scope,
          type: explanation.type,
          questionId,
          topicId,
          shortText: explanation.shortText,
          detailedText: explanation.detailedText,
          ruleText: explanation.ruleText,
        },
      });

      counts.explanations += 1;
    }

    await prisma.importJob.update({
      where: { id: importJob.id },
      data: {
        status: ImportJobStatus.COMPLETED,
        finishedAt: new Date(),
        summaryJson: counts,
        conflictLog: conflicts,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: input.uploadedByUserId,
        action: AuditAction.IMPORTED,
        entityType: "ImportJob",
        entityId: importJob.id,
        after: counts,
        metadata: {
          conflicts,
          sourceName: importJob.sourceName,
        },
        importJobId: importJob.id,
      },
    });

    return {
      importJobId: importJob.id,
      counts,
      conflicts,
    };
  } catch (error) {
    await prisma.importJob.update({
      where: { id: importJob.id },
      data: {
        status: ImportJobStatus.FAILED,
        finishedAt: new Date(),
        errorMessage: error instanceof Error ? error.message : "Unknown import error",
      },
    });

    throw error;
  }
}
