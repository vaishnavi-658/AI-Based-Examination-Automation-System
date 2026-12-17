import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  AiEvaluationReport,
  AttemptAnswerDetail,
  ProctorViolation,
} from '../types.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  fullName: text('full_name').notNull(),
  memberCode: text('member_code').notNull().unique(),
  department: text('department').notNull().default('Computer Science & Engineering'),
  firebaseUid: text('firebase_uid').unique(),
  passwordHash: text('password_hash').notNull(),
  passwordSalt: text('password_salt').notNull(),
  role: text('role').notNull(), // 'admin' | 'faculty' | 'student'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  question: text('question').notNull(),
  optionA: text('option_a').notNull(),
  optionB: text('option_b').notNull(),
  optionC: text('option_c').notNull(),
  optionD: text('option_d').notNull(),
  correctOption: text('correct_option').notNull(),
  difficulty: text('difficulty').notNull(),
  subject: text('subject').notNull(),
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const exams = pgTable('exams', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  passPercentage: integer('pass_percentage').notNull(),
  maxAttempts: integer('max_attempts').notNull(),
  proctoringEnabled: boolean('proctoring_enabled').notNull().default(true),
  active: boolean('active').notNull().default(true),
  questionIds: jsonb('question_ids').$type<number[]>().notNull(),
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const examAttempts = pgTable('exam_attempts', {
  id: serial('id').primaryKey(),
  examId: integer('exam_id')
    .references(() => exams.id, { onDelete: 'cascade' })
    .notNull(),
  examTitle: text('exam_title').notNull(),
  studentId: integer('student_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  studentUsername: text('student_username').notNull(),
  attemptNumber: integer('attempt_number').notNull(),
  maxAttempts: integer('max_attempts').notNull(),
  totalQuestions: integer('total_questions').notNull(),
  attemptedCount: integer('attempted_count').notNull(),
  correctCount: integer('correct_count').notNull(),
  incorrectCount: integer('incorrect_count').notNull(),
  scorePercentage: integer('score_percentage').notNull(),
  passed: boolean('passed').notNull(),
  processingSpeedMs: doublePrecision('processing_speed_ms').notNull(),
  violations: jsonb('violations').$type<ProctorViolation[]>().notNull(),
  autoSubmittedReason: text('auto_submitted_reason'),
  answers: jsonb('answers').$type<AttemptAnswerDetail[]>().notNull(),
  aiEvaluation: jsonb('ai_evaluation').$type<AiEvaluationReport | null>(),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

export const facultyLoginHistory = pgTable('faculty_login_history', {
  id: serial('id').primaryKey(),
  facultyUserId: integer('faculty_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  facultyName: text('faculty_name').notNull(),
  facultyCode: text('faculty_code').notNull(),
  sessionId: text('session_id').notNull(),
  loginAt: timestamp('login_at').defaultNow().notNull(),
  logoutAt: timestamp('logout_at'),
  expiresAt: timestamp('expires_at').notNull(),
  loginStatus: text('login_status').notNull(), // 'Active' | 'Logged Out' | 'Session Expired'
});

export const facultyActivityLogs = pgTable('faculty_activity_logs', {
  id: serial('id').primaryKey(),
  facultyUserId: integer('faculty_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  facultyName: text('faculty_name').notNull(),
  facultyCode: text('faculty_code').notNull(),
  activityType: text('activity_type').notNull(),
  description: text('description').notNull(),
  targetId: integer('target_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studentLoginHistory = pgTable('student_login_history', {
  id: serial('id').primaryKey(),
  studentUserId: integer('student_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  studentName: text('student_name').notNull(),
  studentRollNumber: text('student_roll_number').notNull(),
  sessionId: text('session_id').notNull(),
  loginAt: timestamp('login_at').defaultNow().notNull(),
  logoutAt: timestamp('logout_at'),
  expiresAt: timestamp('expires_at').notNull(),
  loginStatus: text('login_status').notNull(), // 'Active' | 'Logged Out' | 'Session Expired'
});

export const studentActivityLogs = pgTable('student_activity_logs', {
  id: serial('id').primaryKey(),
  studentUserId: integer('student_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  studentName: text('student_name').notNull(),
  studentRollNumber: text('student_roll_number').notNull(),
  activityType: text('activity_type').notNull(),
  description: text('description').notNull(),
  examId: integer('exam_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  questions: many(questions),
  exams: many(exams),
  attempts: many(examAttempts),
  facultyLogins: many(facultyLoginHistory),
  facultyActivities: many(facultyActivityLogs),
  studentLogins: many(studentLoginHistory),
  studentActivities: many(studentActivityLogs),
}));
