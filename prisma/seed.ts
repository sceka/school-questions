import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  AnswerFormat,
  CognitiveLevel,
  Difficulty,
  ExplanationScope,
  ExplanationType,
  Subject,
  TaskType,
  UserRole,
} from "../src/generated/prisma/enums";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString:
      process.env.DATABASE_URL ??
      "postgresql://postgres:postgres@localhost:5432/postgres?schema=public",
  }),
});

async function main() {
  const [studentPassword, guardianPassword, adminPassword] = await Promise.all([
    hashPassword("Student123!"),
    hashPassword("Guardian123!"),
    hashPassword("Admin123!"),
  ]);

  const subjects = await Promise.all([
    prisma.subjectCatalog.upsert({
      where: { code: Subject.NATIVE_LANGUAGE },
      update: {},
      create: {
        code: Subject.NATIVE_LANGUAGE,
        name: "Maternji jezik",
        shortLabel: "Jezik",
        displayOrder: 1,
      },
    }),
    prisma.subjectCatalog.upsert({
      where: { code: Subject.MATHEMATICS },
      update: {},
      create: {
        code: Subject.MATHEMATICS,
        name: "Matematika",
        shortLabel: "Mat",
        displayOrder: 2,
      },
    }),
    prisma.subjectCatalog.upsert({
      where: { code: Subject.ENGLISH },
      update: {},
      create: {
        code: Subject.ENGLISH,
        name: "Engleski jezik",
        shortLabel: "Eng",
        displayOrder: 3,
      },
    }),
  ]);

  const subjectByCode = new Map(subjects.map((subject) => [subject.code, subject]));

  const nativeTopic = await prisma.topic.upsert({
    where: {
      subjectId_slug: {
        subjectId: subjectByCode.get(Subject.NATIVE_LANGUAGE)!.id,
        slug: "pravopis-i-razumijevanje",
      },
    },
    update: {},
    create: {
      subjectId: subjectByCode.get(Subject.NATIVE_LANGUAGE)!.id,
      slug: "pravopis-i-razumijevanje",
      name: "Pravopis i razumijevanje teksta",
      normalizedName: "pravopis i razumijevanje teksta",
      gradeTags: [7, 8, 9],
      depth: 1,
      frequencyWeight: 1.25,
    },
  });

  const mathTopic = await prisma.topic.upsert({
    where: {
      subjectId_slug: {
        subjectId: subjectByCode.get(Subject.MATHEMATICS)!.id,
        slug: "linearne-jednacine",
      },
    },
    update: {},
    create: {
      subjectId: subjectByCode.get(Subject.MATHEMATICS)!.id,
      slug: "linearne-jednacine",
      name: "Linearne jednačine",
      normalizedName: "linearne jednacine",
      gradeTags: [7, 8, 9],
      depth: 1,
      frequencyWeight: 1.35,
    },
  });

  const englishTopic = await prisma.topic.upsert({
    where: {
      subjectId_slug: {
        subjectId: subjectByCode.get(Subject.ENGLISH)!.id,
        slug: "reported-speech",
      },
    },
    update: {},
    create: {
      subjectId: subjectByCode.get(Subject.ENGLISH)!.id,
      slug: "reported-speech",
      name: "Reported speech",
      normalizedName: "reported speech",
      gradeTags: [8, 9],
      depth: 1,
      frequencyWeight: 1.15,
    },
  });

  const officialExam = await prisma.exam.upsert({
    where: { id: "seed-official-exam-2025" },
    update: {},
    create: {
      id: "seed-official-exam-2025",
      subjectId: subjectByCode.get(Subject.MATHEMATICS)!.id,
      title: "Probni eksterni 2025",
      year: 2025,
      season: "Spring",
      durationMinutes: 90,
      isOfficial: true,
    },
  });

  const [studentUser, guardianUser] = await Promise.all([
    prisma.user.upsert({
      where: { email: "student@example.com" },
      update: {
        passwordHash: studentPassword,
      },
      create: {
        email: "student@example.com",
        passwordHash: studentPassword,
        fullName: "Mia Student",
        role: UserRole.STUDENT,
        studentProfile: {
          create: {
            preferredName: "Mia",
            gradeLevel: 9,
            dailyTargetMinutes: 45,
          },
        },
      },
      include: {
        studentProfile: true,
      },
    }),
    prisma.user.upsert({
      where: { email: "guardian@example.com" },
      update: {
        passwordHash: guardianPassword,
      },
      create: {
        email: "guardian@example.com",
        passwordHash: guardianPassword,
        fullName: "Ana Guardian",
        role: UserRole.GUARDIAN,
      },
    }),
    prisma.user.upsert({
      where: { email: "admin@example.com" },
      update: {
        passwordHash: adminPassword,
      },
      create: {
        email: "admin@example.com",
        passwordHash: adminPassword,
        fullName: "Content Admin",
        role: UserRole.CONTENT_ADMIN,
      },
    }),
  ]);

  await prisma.guardianStudentLink.upsert({
    where: {
      guardianId_studentId: {
        guardianId: guardianUser.id,
        studentId: studentUser.studentProfile!.id,
      },
    },
    update: {},
    create: {
      guardianId: guardianUser.id,
      studentId: studentUser.studentProfile!.id,
      relationshipLabel: "Sister guardian",
    },
  });

  const questions = await Promise.all([
    prisma.question.upsert({
      where: {
        sourceExamId_sourceQuestionNumber: {
          sourceExamId: officialExam.id,
          sourceQuestionNumber: "1",
        },
      },
      update: {},
      create: {
        subjectId: subjectByCode.get(Subject.MATHEMATICS)!.id,
        sourceExamId: officialExam.id,
        sourceQuestionNumber: "1",
        topicId: mathTopic.id,
        gradeFoundation: 8,
        taskType: TaskType.NUMERIC_ANSWER,
        answerFormat: AnswerFormat.NUMERIC,
        cognitiveLevel: CognitiveLevel.APPLY,
        difficulty: Difficulty.MEDIUM,
        originalText: "Riješi jednačinu: 3x - 5 = 16.",
        normalizedPrompt: "Riješi jednačinu 3x - 5 = 16.",
        canonicalAnswer: "7",
        points: 2,
        estimatedDurationSec: 120,
      },
    }),
    prisma.question.upsert({
      where: {
        sourceExamId_sourceQuestionNumber: {
          sourceExamId: officialExam.id,
          sourceQuestionNumber: "2",
        },
      },
      update: {},
      create: {
        subjectId: subjectByCode.get(Subject.NATIVE_LANGUAGE)!.id,
        sourceExamId: officialExam.id,
        sourceQuestionNumber: "2",
        topicId: nativeTopic.id,
        gradeFoundation: 9,
        taskType: TaskType.MULTIPLE_CHOICE,
        answerFormat: AnswerFormat.SINGLE_OPTION,
        cognitiveLevel: CognitiveLevel.UNDERSTAND,
        difficulty: Difficulty.MEDIUM,
        originalText: "Odaberi pravilno napisanu rečenicu.",
        normalizedPrompt: "Odaberi pravilno napisanu rečenicu.",
        canonicalAnswer: "B",
        points: 1,
        estimatedDurationSec: 90,
      },
    }),
    prisma.question.upsert({
      where: {
        sourceExamId_sourceQuestionNumber: {
          sourceExamId: officialExam.id,
          sourceQuestionNumber: "3",
        },
      },
      update: {},
      create: {
        subjectId: subjectByCode.get(Subject.ENGLISH)!.id,
        sourceExamId: officialExam.id,
        sourceQuestionNumber: "3",
        topicId: englishTopic.id,
        gradeFoundation: 9,
        taskType: TaskType.GRAMMAR_TRANSFORMATION,
        answerFormat: AnswerFormat.FREE_TEXT,
        cognitiveLevel: CognitiveLevel.APPLY,
        difficulty: Difficulty.HARD,
        originalText: 'Rewrite: "I am tired," she said.',
        normalizedPrompt: 'Rewrite into reported speech: "I am tired," she said.',
        canonicalAnswer: "She said that she was tired.",
        points: 2,
        estimatedDurationSec: 150,
      },
    }),
  ]);

  await prisma.questionOption.deleteMany({
    where: {
      questionId: questions[1].id,
    },
  });

  await prisma.questionOption.createMany({
    data: [
      {
        questionId: questions[1].id,
        optionKey: "A",
        text: "Neznam da li je došao na vrijeme.",
        sortOrder: 1,
        isCorrect: false,
        misconceptionTag: "spojeno-ne-znam",
      },
      {
        questionId: questions[1].id,
        optionKey: "B",
        text: "Ne znam da li je došao na vrijeme.",
        sortOrder: 2,
        isCorrect: true,
      },
      {
        questionId: questions[1].id,
        optionKey: "C",
        text: "Neznam, dali je došao na vrijeme.",
        sortOrder: 3,
        isCorrect: false,
        misconceptionTag: "dali-umjesto-da-li",
      },
    ],
  });

  await prisma.explanation.deleteMany({
    where: {
      OR: [{ questionId: { in: questions.map((question) => question.id) } }, { topicId: { in: [mathTopic.id] } }],
    },
  });

  await prisma.explanation.createMany({
    data: [
      {
        type: ExplanationType.STEP_BY_STEP,
        scope: ExplanationScope.QUESTION,
        questionId: questions[0].id,
        shortText: "Prvo izoluj član sa x, pa podijeli sa koeficijentom 3.",
        detailedText:
          "Dodaj 5 na obje strane: 3x = 21. Zatim obje strane podijeli sa 3 i dobijaš x = 7.",
        ruleText: "Kod linearnih jednačina iste operacije radiš na obje strane jednačine.",
      },
      {
        type: ExplanationType.CANONICAL_SHORT,
        scope: ExplanationScope.QUESTION,
        questionId: questions[1].id,
        shortText:
          "Odvojeno se piše 'ne znam', a veznik u zavisnoj upitnoj rečenici je 'da li'.",
      },
      {
        type: ExplanationType.TOPIC_REMEDIATION,
        scope: ExplanationScope.TOPIC,
        topicId: mathTopic.id,
        shortText:
          "Kada se često griješe linearne jednačine, vrati se na princip prenosa članova i provjere rješenja u originalnoj jednačini.",
        detailedText:
          "Mini lekcija: 1. grupiši nepoznatu na jednoj strani, 2. brojeve na drugoj, 3. skrati ili podijeli, 4. provjeri ubacivanjem rezultata nazad.",
      },
    ],
  });

  console.log("Seed completed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
