import crypto from 'node:crypto';
import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from './index.ts';
import {
  examAttempts,
  exams,
  facultyActivityLogs,
  facultyLoginHistory,
  questions,
  studentActivityLogs,
  studentLoginHistory,
  users,
} from './schema.ts';
import type {
  AiEvaluationReport,
  AttemptAnswerDetail,
  Difficulty,
  Exam,
  ExamAttempt,
  FacultyActivityLogRow,
  FacultyLoginHistoryRow,
  OptionKey,
  ProctorViolation,
  PublicUser,
  Question,
  StudentActivityLogRow,
  StudentLoginHistoryRow,
  UserRole,
} from '../types.ts';

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(
  password: string,
  user: { passwordHash: string; passwordSalt: string }
): boolean {
  const { hash } = hashPassword(password, user.passwordSalt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(user.passwordHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isValidDifficulty(val: string): val is Difficulty {
  return val === 'Easy' || val === 'Medium' || val === 'Hard';
}

export function isValidOption(val: string): val is OptionKey {
  return val === 'A' || val === 'B' || val === 'C' || val === 'D';
}

export function toPublicUser(u: typeof users.$inferSelect): PublicUser {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    memberCode: u.memberCode,
    department: u.department,
    role: u.role as UserRole,
    createdAt: u.createdAt.toISOString(),
  };
}

export function toQuestion(q: typeof questions.$inferSelect): Question {
  return {
    id: q.id,
    question: q.question,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    correctOption: q.correctOption as OptionKey,
    difficulty: q.difficulty as Difficulty,
    subject: q.subject,
    createdById: q.createdById ?? null,
    createdBy: q.createdBy,
    createdAt: q.createdAt.toISOString(),
  };
}

export function toExam(e: typeof exams.$inferSelect): Exam {
  return {
    id: e.id,
    title: e.title,
    subject: e.subject,
    durationMinutes: e.durationMinutes,
    passPercentage: e.passPercentage,
    maxAttempts: e.maxAttempts,
    proctoringEnabled: e.proctoringEnabled,
    active: e.active,
    questionIds: e.questionIds,
    createdById: e.createdById ?? null,
    createdBy: e.createdBy,
    createdAt: e.createdAt.toISOString(),
  };
}

export function toAttempt(a: typeof examAttempts.$inferSelect): ExamAttempt {
  return {
    id: a.id,
    examId: a.examId,
    examTitle: a.examTitle,
    studentId: a.studentId,
    studentUsername: a.studentUsername,
    attemptNumber: a.attemptNumber,
    maxAttempts: a.maxAttempts,
    totalQuestions: a.totalQuestions,
    attemptedCount: a.attemptedCount,
    correctCount: a.correctCount,
    incorrectCount: a.incorrectCount,
    scorePercentage: a.scorePercentage,
    passed: a.passed,
    processingSpeedMs: a.processingSpeedMs,
    violations: a.violations,
    autoSubmittedReason: a.autoSubmittedReason ?? undefined,
    answers: a.answers,
    aiEvaluation: a.aiEvaluation ?? undefined,
    submittedAt: a.submittedAt.toISOString(),
  };
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runInitialSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runInitialSeed(): Promise<void> {
  try {
    const existing = await db.select({ id: users.id }).from(users).limit(1);
    if (existing.length > 0) return;

    const seededUsersInput: {
      username: string;
      fullName: string;
      memberCode: string;
      department: string;
      password: string;
      role: UserRole;
    }[] = [
      {
        username: 'admin',
        fullName: 'System Administrator',
        memberCode: 'ADM-0001',
        department: 'Examination Cell',
        password: 'admin123',
        role: 'admin',
      },
      {
        username: 'faculty',
        fullName: 'Shared Faculty Portal',
        memberCode: 'FAC-0000',
        department: 'Computer Science & Engineering',
        password: 'faculty123',
        role: 'faculty',
      },
      {
        username: 'Rajsekhar',
        fullName: 'Rajsekhar',
        memberCode: 'FAC-1019',
        department: 'Computer Science & Engineering',
        password: 'faculty123',
        role: 'faculty',
      },
      {
        username: 'Vijaya Lakshmi',
        fullName: 'Vijaya Lakshmi',
        memberCode: 'FAC-1020',
        department: 'Database & Information Systems',
        password: 'faculty123',
        role: 'faculty',
      },
      {
        username: 'Meghana',
        fullName: 'Meghana',
        memberCode: 'FAC-1021',
        department: 'Computer Science & Engineering',
        password: 'faculty123',
        role: 'faculty',
      },
      {
        username: 'Uma Maheswari',
        fullName: 'Uma Maheswari',
        memberCode: 'FAC-1022',
        department: 'Artificial Intelligence & ML',
        password: 'faculty123',
        role: 'faculty',
      },
      {
        username: 'Sowndarya',
        fullName: 'Sowndarya',
        memberCode: 'FAC-1023',
        department: 'Web & Cloud Engineering',
        password: 'faculty123',
        role: 'faculty',
      },
      {
        username: 'student',
        fullName: 'Shared Student Portal',
        memberCode: 'STU-0000',
        department: 'Computer Science & Engineering',
        password: 'student123',
        role: 'student',
      },
      {
        username: 'Bhanu',
        fullName: 'Bhanu',
        memberCode: 'STU-2013',
        department: 'Computer Science & Engineering',
        password: 'student123',
        role: 'student',
      },
      {
        username: 'Janu',
        fullName: 'Janu',
        memberCode: 'STU-2014',
        department: 'Computer Science & Engineering',
        password: 'student123',
        role: 'student',
      },
      {
        username: 'Shruthi',
        fullName: 'Shruthi',
        memberCode: 'STU-2015',
        department: 'Information Technology',
        password: 'student123',
        role: 'student',
      },
      {
        username: 'Sravya',
        fullName: 'Sravya',
        memberCode: 'STU-2016',
        department: 'Data Science',
        password: 'student123',
        role: 'student',
      },
      {
        username: 'Gopika',
        fullName: 'Gopika',
        memberCode: 'STU-2017',
        department: 'Artificial Intelligence & ML',
        password: 'student123',
        role: 'student',
      },
      {
        username: 'Lasya',
        fullName: 'Lasya',
        memberCode: 'STU-2018',
        department: 'Computer Science & Engineering',
        password: 'student123',
        role: 'student',
      },
      {
        username: 'keerthi',
        fullName: 'keerthi',
        memberCode: 'STU-2024',
        department: 'Information Technology',
        password: 'student123',
        role: 'student',
      },
    ];

    const insertedUsers = await db
      .insert(users)
      .values(
        seededUsersInput.map((u) => {
          const { hash, salt } = hashPassword(u.password);
          return {
            username: u.username,
            fullName: u.fullName,
            memberCode: u.memberCode,
            department: u.department,
            passwordHash: hash,
            passwordSalt: salt,
            role: u.role,
          };
        })
      )
      .onConflictDoNothing()
      .returning();

    const allUsers = insertedUsers.length > 0 ? insertedUsers : await db.select().from(users);
    const byUsername = new Map(allUsers.map((u) => [u.username.toLowerCase(), u]));
    const getUser = (name: string) => byUsername.get(name.toLowerCase());

    const raj = getUser('Rajsekhar')!;
    const vijaya = getUser('Vijaya Lakshmi')!;
    const meghana = getUser('Meghana')!;
    const sowndarya = getUser('Sowndarya')!;
    const bhanu = getUser('Bhanu')!;

    const javaQs = await db
      .insert(questions)
      .values([
        {
          question: 'Who is the creator of Java?',
          optionA: 'James Gosling',
          optionB: 'Dennis Ritchie',
          optionC: 'Bjarne Stroustrup',
          optionD: 'Guido van Rossum',
          correctOption: 'A',
          difficulty: 'Easy',
          subject: 'Java Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'Which package is imported by default in every Java program?',
          optionA: 'java.util',
          optionB: 'java.lang',
          optionC: 'java.io',
          optionD: 'java.awt',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Java Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'Which keyword is used to inherit a class in Java?',
          optionA: 'implements',
          optionB: 'extends',
          optionC: 'inherits',
          optionD: 'super',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Java Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'What is the size of an int data type in Java?',
          optionA: '2 bytes',
          optionB: '4 bytes',
          optionC: '8 bytes',
          optionD: 'Depends on OS',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Java Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'Which method serves as the entry point for a standard Java application?',
          optionA: 'start()',
          optionB: 'init()',
          optionC: 'main(String[] args)',
          optionD: 'run()',
          correctOption: 'C',
          difficulty: 'Easy',
          subject: 'Java Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'Which Java collection guarantees unique elements in sorted ascending order?',
          optionA: 'ArrayList',
          optionB: 'HashMap',
          optionC: 'TreeSet',
          optionD: 'LinkedList',
          correctOption: 'C',
          difficulty: 'Medium',
          subject: 'Java Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'Which keyword prevents a method from being overridden by a subclass?',
          optionA: 'static',
          optionB: 'final',
          optionC: 'abstract',
          optionD: 'volatile',
          correctOption: 'B',
          difficulty: 'Medium',
          subject: 'Java Programming',
          createdById: vijaya.id,
          createdBy: vijaya.fullName,
        },
        {
          question: 'What happens when the garbage collector runs System.gc() in Java?',
          optionA: 'Immediately terminates all daemon threads',
          optionB: 'Suggests the JVM to reclaim unreachable objects',
          optionC: 'Clears all static variables from PermGen',
          optionD: 'Throws OutOfMemoryError if heap is full',
          correctOption: 'B',
          difficulty: 'Hard',
          subject: 'Java Programming',
          createdById: meghana.id,
          createdBy: meghana.fullName,
        },
      ])
      .returning();

    const pythonQs = await db
      .insert(questions)
      .values([
        {
          question: 'Which keyword is used to define a function in Python?',
          optionA: 'function',
          optionB: 'def',
          optionC: 'fun',
          optionD: 'lambda',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Python Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'Which Python data type is ordered, immutable, and allows duplicate values?',
          optionA: 'list',
          optionB: 'set',
          optionC: 'tuple',
          optionD: 'dict',
          correctOption: 'C',
          difficulty: 'Easy',
          subject: 'Python Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'What is the output of len({"a": 1, "b": 2, "a": 3}) in Python?',
          optionA: '3',
          optionB: '2',
          optionC: '1',
          optionD: 'Raises KeyError',
          correctOption: 'B',
          difficulty: 'Medium',
          subject: 'Python Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'Which built-in function returns an iterator of (index, value) pairs?',
          optionA: 'zip()',
          optionB: 'map()',
          optionC: 'enumerate()',
          optionD: 'range()',
          correctOption: 'C',
          difficulty: 'Medium',
          subject: 'Python Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          question: 'What does the Global Interpreter Lock (GIL) in CPython prevent?',
          optionA: 'Running asynchronous coroutines',
          optionB: 'Multiple native threads executing Python bytecodes simultaneously',
          optionC: 'Spawning child processes via multiprocessing',
          optionD: 'Garbage collection of reference cycles',
          correctOption: 'B',
          difficulty: 'Hard',
          subject: 'Python Programming',
          createdById: raj.id,
          createdBy: raj.fullName,
        },
      ])
      .returning();

    const dbmsQs = await db
      .insert(questions)
      .values([
        {
          question: 'Which SQL command is used to remove all rows from a table without logging individual row deletions?',
          optionA: 'DELETE',
          optionB: 'DROP',
          optionC: 'TRUNCATE',
          optionD: 'REMOVE',
          correctOption: 'C',
          difficulty: 'Easy',
          subject: 'Database Systems',
          createdById: vijaya.id,
          createdBy: vijaya.fullName,
        },
        {
          question: 'Which key uniquely identifies each record in a relational database table?',
          optionA: 'Foreign Key',
          optionB: 'Primary Key',
          optionC: 'Composite Index',
          optionD: 'Check Constraint',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Database Systems',
          createdById: vijaya.id,
          createdBy: vijaya.fullName,
        },
        {
          question: 'In ACID properties of transactions, what does "I" stand for?',
          optionA: 'Integrity',
          optionB: 'Indexing',
          optionC: 'Isolation',
          optionD: 'Immutability',
          correctOption: 'C',
          difficulty: 'Medium',
          subject: 'Database Systems',
          createdById: vijaya.id,
          createdBy: vijaya.fullName,
        },
        {
          question: 'A relation is in Second Normal Form (2NF) if it is in 1NF and has no:',
          optionA: 'Transitive dependencies',
          optionB: 'Partial dependencies on a composite primary key',
          optionC: 'Multivalued dependencies',
          optionD: 'Candidate keys',
          correctOption: 'B',
          difficulty: 'Medium',
          subject: 'Database Systems',
          createdById: vijaya.id,
          createdBy: vijaya.fullName,
        },
        {
          question: 'Which concurrency problem occurs when a transaction reads uncommitted changes from another transaction that later rolls back?',
          optionA: 'Phantom Read',
          optionB: 'Lost Update',
          optionC: 'Dirty Read',
          optionD: 'Deadlock',
          correctOption: 'C',
          difficulty: 'Hard',
          subject: 'Database Systems',
          createdById: vijaya.id,
          createdBy: vijaya.fullName,
        },
      ])
      .returning();

    const dsaQs = await db
      .insert(questions)
      .values([
        {
          question: 'Which data structure follows the Last-In, First-Out (LIFO) principle?',
          optionA: 'Queue',
          optionB: 'Stack',
          optionC: 'Binary Heap',
          optionD: 'Hash Table',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Data Structures',
          createdById: meghana.id,
          createdBy: meghana.fullName,
        },
        {
          question: 'What is the worst-case time complexity of Binary Search on a sorted array of n elements?',
          optionA: 'O(1)',
          optionB: 'O(log n)',
          optionC: 'O(n)',
          optionD: 'O(n log n)',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Data Structures',
          createdById: meghana.id,
          createdBy: meghana.fullName,
        },
        {
          question: 'Which traversal of a Binary Search Tree yields elements in ascending sorted order?',
          optionA: 'Preorder',
          optionB: 'Inorder',
          optionC: 'Postorder',
          optionD: 'Level-order',
          correctOption: 'B',
          difficulty: 'Medium',
          subject: 'Data Structures',
          createdById: meghana.id,
          createdBy: meghana.fullName,
        },
        {
          question: 'Which algorithm finds the shortest paths from a single source vertex in a graph with non-negative edge weights?',
          optionA: 'Kruskal Algorithm',
          optionB: 'Dijkstra Algorithm',
          optionC: 'Prim Algorithm',
          optionD: 'Topological Sort',
          correctOption: 'B',
          difficulty: 'Medium',
          subject: 'Data Structures',
          createdById: meghana.id,
          createdBy: meghana.fullName,
        },
        {
          question: 'What is the average-case time complexity of QuickSort on an array of n elements?',
          optionA: 'O(n)',
          optionB: 'O(n log n)',
          optionC: 'O(n^2)',
          optionD: 'O(log n)',
          correctOption: 'B',
          difficulty: 'Hard',
          subject: 'Data Structures',
          createdById: meghana.id,
          createdBy: meghana.fullName,
        },
      ])
      .returning();

    const webQs = await db
      .insert(questions)
      .values([
        {
          question: 'Which HTTP status code indicates that a resource was successfully created?',
          optionA: '200',
          optionB: '201',
          optionC: '304',
          optionD: '401',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Web Development',
          createdById: sowndarya.id,
          createdBy: sowndarya.fullName,
        },
        {
          question: 'Which CSS layout model is specifically designed for two-dimensional row and column layouts?',
          optionA: 'Flexbox',
          optionB: 'CSS Grid',
          optionC: 'Float',
          optionD: 'Inline-block',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Web Development',
          createdById: sowndarya.id,
          createdBy: sowndarya.fullName,
        },
        {
          question: 'In JavaScript, which method converts a JSON string into a JavaScript object?',
          optionA: 'JSON.stringify()',
          optionB: 'JSON.parse()',
          optionC: 'Object.assign()',
          optionD: 'JSON.decode()',
          correctOption: 'B',
          difficulty: 'Easy',
          subject: 'Web Development',
          createdById: sowndarya.id,
          createdBy: sowndarya.fullName,
        },
        {
          question: 'Which queue has higher execution priority in the JavaScript Event Loop after the call stack clears?',
          optionA: 'Macrotask queue (setTimeout)',
          optionB: 'Microtask queue (Promise.then)',
          optionC: 'Animation frame queue',
          optionD: 'Network I/O callback queue',
          correctOption: 'B',
          difficulty: 'Medium',
          subject: 'Web Development',
          createdById: sowndarya.id,
          createdBy: sowndarya.fullName,
        },
        {
          question: 'What does the HTTP Strict-Transport-Security (HSTS) header enforce?',
          optionA: 'Cross-origin resource sharing',
          optionB: 'Browsers must interact with the domain exclusively over HTTPS',
          optionC: 'Static asset caching for 1 year',
          optionD: 'HTTP-only cookie serialization',
          correctOption: 'B',
          difficulty: 'Hard',
          subject: 'Web Development',
          createdById: sowndarya.id,
          createdBy: sowndarya.fullName,
        },
      ])
      .returning();

    const createdExams = await db
      .insert(exams)
      .values([
        {
          title: 'Java Mock exam',
          subject: 'Java Programming',
          durationMinutes: 10,
          passPercentage: 50,
          maxAttempts: 10,
          proctoringEnabled: true,
          active: true,
          questionIds: javaQs.map((q) => q.id),
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          title: 'Python Programming Assessment',
          subject: 'Python Programming',
          durationMinutes: 10,
          passPercentage: 50,
          maxAttempts: 10,
          proctoringEnabled: true,
          active: true,
          questionIds: pythonQs.map((q) => q.id),
          createdById: raj.id,
          createdBy: raj.fullName,
        },
        {
          title: 'DBMS Concepts Quiz',
          subject: 'Database Systems',
          durationMinutes: 10,
          passPercentage: 50,
          maxAttempts: 10,
          proctoringEnabled: true,
          active: true,
          questionIds: dbmsQs.map((q) => q.id),
          createdById: vijaya.id,
          createdBy: vijaya.fullName,
        },
        {
          title: 'Data Structures & Algorithms Test',
          subject: 'Data Structures',
          durationMinutes: 15,
          passPercentage: 60,
          maxAttempts: 10,
          proctoringEnabled: true,
          active: true,
          questionIds: dsaQs.map((q) => q.id),
          createdById: meghana.id,
          createdBy: meghana.fullName,
        },
        {
          title: 'Web & JavaScript Mock Exam',
          subject: 'Web Development',
          durationMinutes: 10,
          passPercentage: 50,
          maxAttempts: 10,
          proctoringEnabled: true,
          active: true,
          questionIds: webQs.map((q) => q.id),
          createdById: sowndarya.id,
          createdBy: sowndarya.fullName,
        },
      ])
      .returning();

    const javaExam = createdExams[0];
    const sampleAnswers: AttemptAnswerDetail[] = javaQs.map((q, idx) => {
      const selected = idx < 6 ? (q.correctOption as OptionKey) : idx === 6 ? 'A' : 'D';
      return {
        questionId: q.id,
        question: q.question,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        selectedOption: selected,
        correctOption: q.correctOption as OptionKey,
        isCorrect: selected === q.correctOption,
        difficulty: q.difficulty as Difficulty,
      };
    });

    await db.insert(examAttempts).values({
      examId: javaExam.id,
      examTitle: javaExam.title,
      studentId: bhanu.id,
      studentUsername: bhanu.fullName,
      attemptNumber: 1,
      maxAttempts: 10,
      totalQuestions: 8,
      attemptedCount: 8,
      correctCount: 6,
      incorrectCount: 2,
      scorePercentage: 75,
      passed: true,
      processingSpeedMs: 6.96,
      violations: [],
      answers: sampleAnswers,
    });
  } catch (error) {
    console.error('Database initial seed failed:', error);
    throw new Error('Database initialization failed. Please try again later.', { cause: error });
  }
}

export async function expireStaleLoginSessions(): Promise<void> {
  try {
    const now = new Date();
    const expiredFaculty = await db
      .select()
      .from(facultyLoginHistory)
      .where(and(eq(facultyLoginHistory.loginStatus, 'Active'), lt(facultyLoginHistory.expiresAt, now)));

    for (const row of expiredFaculty) {
      await db
        .update(facultyLoginHistory)
        .set({ loginStatus: 'Session Expired', logoutAt: row.expiresAt })
        .where(eq(facultyLoginHistory.id, row.id));
    }

    const expiredStudents = await db
      .select()
      .from(studentLoginHistory)
      .where(and(eq(studentLoginHistory.loginStatus, 'Active'), lt(studentLoginHistory.expiresAt, now)));

    for (const row of expiredStudents) {
      await db
        .update(studentLoginHistory)
        .set({ loginStatus: 'Session Expired', logoutAt: row.expiresAt })
        .where(eq(studentLoginHistory.id, row.id));
    }
  } catch (error) {
    console.error('Failed to expire stale login sessions:', error);
  }
}

export async function recordFacultyLogin(
  user: PublicUser,
  sessionId: string,
  expiresAt: Date
): Promise<void> {
  try {
    await db.insert(facultyLoginHistory).values({
      facultyUserId: user.id,
      facultyName: user.fullName,
      facultyCode: user.memberCode,
      sessionId,
      expiresAt,
      loginStatus: 'Active',
    });
  } catch (error) {
    console.error('Failed to record faculty login history:', error);
  }
}

export async function recordStudentLogin(
  user: PublicUser,
  sessionId: string,
  expiresAt: Date
): Promise<void> {
  try {
    await db.insert(studentLoginHistory).values({
      studentUserId: user.id,
      studentName: user.fullName,
      studentRollNumber: user.memberCode,
      sessionId,
      expiresAt,
      loginStatus: 'Active',
    });
  } catch (error) {
    console.error('Failed to record student login history:', error);
  }
}

export async function recordLogoutForSession(role: UserRole, sessionId: string): Promise<void> {
  try {
    const now = new Date();
    if (role === 'faculty') {
      await db
        .update(facultyLoginHistory)
        .set({ logoutAt: now, loginStatus: 'Logged Out' })
        .where(and(eq(facultyLoginHistory.sessionId, sessionId), eq(facultyLoginHistory.loginStatus, 'Active')));
    } else if (role === 'student') {
      await db
        .update(studentLoginHistory)
        .set({ logoutAt: now, loginStatus: 'Logged Out' })
        .where(and(eq(studentLoginHistory.sessionId, sessionId), eq(studentLoginHistory.loginStatus, 'Active')));
    }
  } catch (error) {
    console.error('Failed to record logout:', error);
  }
}

export async function logFacultyActivity(
  user: PublicUser,
  activityType: string,
  description: string,
  targetId?: number | null
): Promise<void> {
  try {
    await db.insert(facultyActivityLogs).values({
      facultyUserId: user.id,
      facultyName: user.fullName,
      facultyCode: user.memberCode,
      activityType,
      description,
      targetId: targetId ?? null,
    });
  } catch (error) {
    console.error('Failed to log faculty activity:', error);
  }
}

export async function logStudentActivity(
  user: PublicUser,
  activityType: string,
  description: string,
  examId?: number | null
): Promise<void> {
  try {
    await db.insert(studentActivityLogs).values({
      studentUserId: user.id,
      studentName: user.fullName,
      studentRollNumber: user.memberCode,
      activityType,
      description,
      examId: examId ?? null,
    });
  } catch (error) {
    console.error('Failed to log student activity:', error);
  }
}

export function toFacultyLoginHistoryRow(
  r: typeof facultyLoginHistory.$inferSelect
): FacultyLoginHistoryRow {
  return {
    id: r.id,
    facultyUserId: r.facultyUserId,
    facultyName: r.facultyName,
    facultyCode: r.facultyCode,
    sessionId: r.sessionId,
    loginAt: r.loginAt.toISOString(),
    logoutAt: r.logoutAt ? r.logoutAt.toISOString() : null,
    expiresAt: r.expiresAt.toISOString(),
    loginStatus: r.loginStatus,
  };
}

export function toFacultyActivityRow(
  r: typeof facultyActivityLogs.$inferSelect
): FacultyActivityLogRow {
  return {
    id: r.id,
    facultyUserId: r.facultyUserId,
    facultyName: r.facultyName,
    facultyCode: r.facultyCode,
    activityType: r.activityType,
    description: r.description,
    targetId: r.targetId ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

export function toStudentLoginHistoryRow(
  r: typeof studentLoginHistory.$inferSelect
): StudentLoginHistoryRow {
  return {
    id: r.id,
    studentUserId: r.studentUserId,
    studentName: r.studentName,
    studentRollNumber: r.studentRollNumber,
    sessionId: r.sessionId,
    loginAt: r.loginAt.toISOString(),
    logoutAt: r.logoutAt ? r.logoutAt.toISOString() : null,
    expiresAt: r.expiresAt.toISOString(),
    loginStatus: r.loginStatus,
  };
}

export function toStudentActivityRow(
  r: typeof studentActivityLogs.$inferSelect
): StudentActivityLogRow {
  return {
    id: r.id,
    studentUserId: r.studentUserId,
    studentName: r.studentName,
    studentRollNumber: r.studentRollNumber,
    activityType: r.activityType,
    description: r.description,
    examId: r.examId ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function upsertGoogleUser(uid: string, email: string, name?: string): Promise<PublicUser> {
  await ensureSeeded();
  try {
    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.firebaseUid, uid))
      .limit(1);
    if (existingByUid.length > 0) {
      return toPublicUser(existingByUid[0]);
    }

    const baseName = (name || email.split('@')[0] || 'Student').trim();
    const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));
    const code = `STU-${Math.floor(3000 + Math.random() * 6999)}`;
    const uniqueUsername = `${baseName.replace(/\s+/g, '_').slice(0, 24)}_${uid.slice(0, 5)}`;

    const inserted = await db
      .insert(users)
      .values({
        username: uniqueUsername,
        fullName: baseName,
        memberCode: code,
        department: 'Computer Science & Engineering',
        firebaseUid: uid,
        passwordHash: hash,
        passwordSalt: salt,
        role: 'student',
      })
      .onConflictDoUpdate({
        target: users.firebaseUid,
        set: { fullName: baseName },
      })
      .returning();

    return toPublicUser(inserted[0]);
  } catch (error) {
    console.error('Google user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getAdminTrackingData(filters: {
  facultyId?: number;
  studentId?: number;
  date?: string;
}) {
  await ensureSeeded();
  await expireStaleLoginSessions();
  try {
    const [fLogins, fActivities, sLogins, sActivities, allAttempts] = await Promise.all([
      db.select().from(facultyLoginHistory).orderBy(desc(facultyLoginHistory.loginAt)).limit(200),
      db.select().from(facultyActivityLogs).orderBy(desc(facultyActivityLogs.createdAt)).limit(300),
      db.select().from(studentLoginHistory).orderBy(desc(studentLoginHistory.loginAt)).limit(200),
      db.select().from(studentActivityLogs).orderBy(desc(studentActivityLogs.createdAt)).limit(300),
      db.select().from(examAttempts).orderBy(desc(examAttempts.submittedAt)).limit(200),
    ]);

    const matchDate = (iso: string) => {
      if (!filters.date) return true;
      return iso.slice(0, 10) === filters.date;
    };

    const facultyLogins = fLogins
      .map(toFacultyLoginHistoryRow)
      .filter((r) => (!filters.facultyId || r.facultyUserId === filters.facultyId) && matchDate(r.loginAt));

    const facultyActivities = fActivities
      .map(toFacultyActivityRow)
      .filter((r) => (!filters.facultyId || r.facultyUserId === filters.facultyId) && matchDate(r.createdAt));

    const studentLogins = sLogins
      .map(toStudentLoginHistoryRow)
      .filter((r) => (!filters.studentId || r.studentUserId === filters.studentId) && matchDate(r.loginAt));

    const studentActivities = sActivities
      .map(toStudentActivityRow)
      .filter((r) => (!filters.studentId || r.studentUserId === filters.studentId) && matchDate(r.createdAt));

    const studentSubmissions = allAttempts
      .map(toAttempt)
      .filter((a) => (!filters.studentId || a.studentId === filters.studentId) && matchDate(a.submittedAt));

    return {
      facultyLogins,
      facultyActivities,
      studentLogins,
      studentActivities,
      studentSubmissions,
    };
  } catch (error) {
    console.error('Failed to query admin tracking data:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveAttemptAiEvaluation(attemptId: number, report: AiEvaluationReport) {
  try {
    const [updated] = await db
      .update(examAttempts)
      .set({ aiEvaluation: report })
      .where(eq(examAttempts.id, attemptId))
      .returning();
    return updated ? toAttempt(updated) : null;
  } catch (error) {
    console.error('Failed to save AI evaluation report:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
