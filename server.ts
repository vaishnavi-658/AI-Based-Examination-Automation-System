import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import { and, desc, eq } from 'drizzle-orm';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { analyzeProctoringFrame, evaluateExamAttempt, generateExamQuestions } from './server/ai.ts';
import { db } from './src/db/index.ts';
import {
  ensureSeeded,
  expireStaleLoginSessions,
  getAdminTrackingData,
  hashPassword,
  isValidDifficulty,
  isValidOption,
  logFacultyActivity,
  logStudentActivity,
  recordFacultyLogin,
  recordLogoutForSession,
  recordStudentLogin,
  saveAttemptAiEvaluation,
  toAttempt,
  toExam,
  toPublicUser,
  toQuestion,
  upsertGoogleUser,
  verifyPassword,
} from './src/db/queries.ts';
import { examAttempts, exams, questions, users } from './src/db/schema.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import type {
  AttemptAnswerDetail,
  Difficulty,
  OptionKey,
  ProctorViolation,
  PublicUser,
  StudentQuestion,
  UserRole,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'exam_session';
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  type: 'session';
  sessionId: string;
  userId: number;
  username: string;
  role: UserRole;
  exp: number;
}

interface Step2VerificationPayload {
  type: 'faculty-step2' | 'student-step2';
  expectedUserId: number | null;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  currentUser?: PublicUser;
  sessionId?: string;
}

function signToken(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTokenRaw<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as T;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function signSession(payload: Omit<SessionPayload, 'type'>): string {
  return signToken({ ...payload, type: 'session' });
}

function verifySession(token: string | undefined): SessionPayload | null {
  const parsed = verifyTokenRaw<SessionPayload>(token);
  if (!parsed || parsed.type !== 'session' || typeof parsed.userId !== 'number' || !parsed.sessionId) {
    return null;
  }
  return parsed;
}

function signStep2Token(
  type: 'faculty-step2' | 'student-step2',
  expectedUserId: number | null
): string {
  const payload: Step2VerificationPayload = {
    type,
    expectedUserId,
    exp: Date.now() + 5 * 60 * 1000,
  };
  return signToken(payload);
}

function verifyStep2Token(
  token: string | undefined,
  expectedType: 'faculty-step2' | 'student-step2'
): Step2VerificationPayload | null {
  const parsed = verifyTokenRaw<Step2VerificationPayload>(token);
  if (!parsed || parsed.type !== expectedType) return null;
  return parsed;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  });
}

function extractAuthToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE];
}

interface ActiveSessionEntry {
  sessionId: string;
  userId: number;
  username: string;
  fullName: string;
  memberCode: string;
  department: string;
  role: UserRole;
  loggedInAt: string;
  lastActiveAt: string;
  exp: number;
}

const activeSessions = new Map<string, ActiveSessionEntry>();

function touchActiveSession(sessionId: string, user: PublicUser, exp: number): void {
  const now = new Date().toISOString();
  const existing = activeSessions.get(sessionId);
  if (existing) {
    existing.lastActiveAt = now;
    existing.username = user.username;
    existing.fullName = user.fullName;
    existing.memberCode = user.memberCode;
    existing.department = user.department;
    existing.role = user.role;
  } else {
    activeSessions.set(sessionId, {
      sessionId,
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      memberCode: user.memberCode,
      department: user.department,
      role: user.role,
      loggedInAt: now,
      lastActiveAt: now,
      exp,
    });
  }
}

function getActiveSessionsList() {
  const nowMs = Date.now();
  for (const [key, entry] of activeSessions.entries()) {
    if (entry.exp <= nowMs) {
      activeSessions.delete(key);
    }
  }
  return Array.from(activeSessions.values())
    .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt))
    .map(({ exp: _exp, ...rest }) => rest);
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await ensureSeeded();
    const token = extractAuthToken(req);
    const session = verifySession(token);
    if (!session) {
      await expireStaleLoginSessions();
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const found = await db
      .select()
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);

    if (found.length === 0) {
      res.status(401).json({ error: 'Session user no longer exists.' });
      return;
    }

    const publicUser = toPublicUser(found[0]);
    touchActiveSession(session.sessionId, publicUser, session.exp);
    req.currentUser = publicUser;
    req.sessionId = session.sessionId;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication service failed. Please try again.' });
  }
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser || !roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'Access forbidden for this role.' });
      return;
    }
    next();
  };
}

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, err);
  const message = err instanceof Error ? err.message : fallbackMessage;
  res.status(500).json({ error: message });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  // --- AUTH ROUTES ---
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username || !password) {
        res.status(400).json({ error: 'Please enter both username and password.' });
        return;
      }

      const allUsers = await db.select().from(users);
      const user = allUsers.find((u) => u.username.toLowerCase() === username.toLowerCase());
      if (!user || !verifyPassword(password, user)) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      // Secondary identity verification for Faculty
      if (user.role === 'faculty') {
        const expectedUserId = user.username.toLowerCase() === 'faculty' ? null : user.id;
        const verificationToken = signStep2Token('faculty-step2', expectedUserId);
        res.json({
          requiresIdentityVerification: true,
          role: 'faculty',
          verificationToken,
          ...(expectedUserId ? { hintName: user.fullName } : {}),
        });
        return;
      }

      // Secondary identity verification for Student
      if (user.role === 'student') {
        const expectedUserId = user.username.toLowerCase() === 'student' ? null : user.id;
        const verificationToken = signStep2Token('student-step2', expectedUserId);
        res.json({
          requiresIdentityVerification: true,
          role: 'student',
          verificationToken,
          ...(expectedUserId ? { hintName: user.fullName } : {}),
        });
        return;
      }

      // Admin login: regenerate fresh session ID
      const sessionId = crypto.randomBytes(24).toString('hex');
      const exp = Date.now() + 24 * 60 * 60 * 1000;
      const publicUser = toPublicUser(user);
      const token = signSession({
        sessionId,
        userId: user.id,
        username: user.username,
        role: publicUser.role,
        exp,
      });

      touchActiveSession(sessionId, publicUser, exp);
      setSessionCookie(req, res, token);
      res.json({ user: publicUser, token });
    } catch (err) {
      handleRouteError(res, err, 'Login failed.');
    }
  });

  app.post('/api/auth/verify-faculty', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const verificationToken =
        typeof req.body?.verificationToken === 'string' ? req.body.verificationToken.trim() : '';
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const facultyCode =
        typeof req.body?.facultyCode === 'string' ? req.body.facultyCode.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      const step2 = verifyStep2Token(verificationToken, 'faculty-step2');
      if (!step2) {
        res.status(401).json({ error: 'Faculty verification expired. Please sign in again.' });
        return;
      }
      if (!fullName || !facultyCode || !password) {
        res.status(400).json({
          error: 'Please enter Full Name, Faculty ID, and Password for re-verification.',
        });
        return;
      }

      const facultyUsers = await db.select().from(users).where(eq(users.role, 'faculty'));
      const matched = facultyUsers.find(
        (u) =>
          u.username.toLowerCase() !== 'faculty' &&
          (u.fullName.toLowerCase() === fullName.toLowerCase() ||
            u.username.toLowerCase() === fullName.toLowerCase()) &&
          u.memberCode.toLowerCase() === facultyCode.toLowerCase()
      );

      if (
        !matched ||
        (step2.expectedUserId !== null && matched.id !== step2.expectedUserId) ||
        !verifyPassword(password, matched)
      ) {
        res.status(401).json({
          error: 'Verification failed: Full Name, Faculty ID, or Password did not match our records.',
        });
        return;
      }

      // Regenerate fresh session ID after successful verification
      const sessionId = crypto.randomBytes(24).toString('hex');
      const exp = Date.now() + 24 * 60 * 60 * 1000;
      const publicUser = toPublicUser(matched);
      const token = signSession({
        sessionId,
        userId: matched.id,
        username: matched.username,
        role: 'faculty',
        exp,
      });

      await recordFacultyLogin(publicUser, sessionId, new Date(exp));
      await logFacultyActivity(
        publicUser,
        'LOGIN',
        `Faculty ${publicUser.fullName} (${publicUser.memberCode}) verified identity and logged in.`
      );

      touchActiveSession(sessionId, publicUser, exp);
      setSessionCookie(req, res, token);
      res.json({ user: publicUser, token });
    } catch (err) {
      handleRouteError(res, err, 'Faculty identity verification failed.');
    }
  });

  app.post('/api/auth/verify-student', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const verificationToken =
        typeof req.body?.verificationToken === 'string' ? req.body.verificationToken.trim() : '';
      const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const rollNumber =
        typeof req.body?.rollNumber === 'string' ? req.body.rollNumber.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      const step2 = verifyStep2Token(verificationToken, 'student-step2');
      if (!step2) {
        res.status(401).json({ error: 'Student verification expired. Please sign in again.' });
        return;
      }
      if (!fullName || !rollNumber || !password) {
        res.status(400).json({
          error: 'Please enter Full Name, Student ID / Roll Number, and Password for re-verification.',
        });
        return;
      }

      const studentUsers = await db.select().from(users).where(eq(users.role, 'student'));
      const matched = studentUsers.find(
        (u) =>
          u.username.toLowerCase() !== 'student' &&
          (u.fullName.toLowerCase() === fullName.toLowerCase() ||
            u.username.toLowerCase() === fullName.toLowerCase()) &&
          u.memberCode.toLowerCase() === rollNumber.toLowerCase()
      );

      if (
        !matched ||
        (step2.expectedUserId !== null && matched.id !== step2.expectedUserId) ||
        !verifyPassword(password, matched)
      ) {
        res.status(401).json({
          error:
            'Verification failed: Full Name, Student Roll Number, or Password did not match our records.',
        });
        return;
      }

      // Regenerate fresh session ID after successful verification
      const sessionId = crypto.randomBytes(24).toString('hex');
      const exp = Date.now() + 24 * 60 * 60 * 1000;
      const publicUser = toPublicUser(matched);
      const token = signSession({
        sessionId,
        userId: matched.id,
        username: matched.username,
        role: 'student',
        exp,
      });

      await recordStudentLogin(publicUser, sessionId, new Date(exp));
      await logStudentActivity(
        publicUser,
        'LOGIN',
        `Student ${publicUser.fullName} (${publicUser.memberCode}) verified identity and logged in.`
      );

      touchActiveSession(sessionId, publicUser, exp);
      setSessionCookie(req, res, token);
      res.json({ user: publicUser, token });
    } catch (err) {
      handleRouteError(res, err, 'Student identity verification failed.');
    }
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
      if (!idToken) {
        res.status(400).json({ error: 'Firebase ID token is required.' });
        return;
      }
      const decoded = await adminAuth.verifyIdToken(idToken);
      const publicUser = await upsertGoogleUser(
        decoded.uid,
        decoded.email ?? '',
        typeof decoded.name === 'string' ? decoded.name : undefined
      );

      const sessionId = crypto.randomBytes(24).toString('hex');
      const exp = Date.now() + 24 * 60 * 60 * 1000;
      const token = signSession({
        sessionId,
        userId: publicUser.id,
        username: publicUser.username,
        role: publicUser.role,
        exp,
      });

      if (publicUser.role === 'student') {
        await recordStudentLogin(publicUser, sessionId, new Date(exp));
        await logStudentActivity(
          publicUser,
          'LOGIN',
          `Student ${publicUser.fullName} (${publicUser.memberCode}) signed in via Google.`
        );
      } else if (publicUser.role === 'faculty') {
        await recordFacultyLogin(publicUser, sessionId, new Date(exp));
        await logFacultyActivity(
          publicUser,
          'LOGIN',
          `Faculty ${publicUser.fullName} (${publicUser.memberCode}) signed in via Google.`
        );
      }

      touchActiveSession(sessionId, publicUser, exp);
      setSessionCookie(req, res, token);
      res.json({ user: publicUser, token });
    } catch (err) {
      handleRouteError(res, err, 'Google sign-in verification failed.');
    }
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    try {
      const token = extractAuthToken(req);
      const session = verifySession(token);
      if (session) {
        activeSessions.delete(session.sessionId);
        await recordLogoutForSession(session.role, session.sessionId);
        const found = await db
          .select()
          .from(users)
          .where(eq(users.id, session.userId))
          .limit(1);
        if (found.length > 0) {
          const publicUser = toPublicUser(found[0]);
          if (publicUser.role === 'faculty') {
            await logFacultyActivity(
              publicUser,
              'LOGOUT',
              `Faculty ${publicUser.fullName} (${publicUser.memberCode}) logged out.`
            );
          } else if (publicUser.role === 'student') {
            await logStudentActivity(
              publicUser,
              'LOGOUT',
              `Student ${publicUser.fullName} (${publicUser.memberCode}) logged out.`
            );
          }
        }
      }
      const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
      res.clearCookie(SESSION_COOKIE, {
        path: '/',
        sameSite: isHttps ? 'none' : 'lax',
        secure: isHttps,
      });
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Logout failed.');
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.currentUser });
  });

  // --- ADMIN ROUTES ---
  app.get('/api/admin/overview', requireAuth, requireRole('admin'), async (_req, res) => {
    try {
      await expireStaleLoginSessions();
      const [allUsers, allExams, allAttempts] = await Promise.all([
        db.select().from(users),
        db.select().from(exams),
        db.select().from(examAttempts).orderBy(desc(examAttempts.submittedAt)),
      ]);

      const facultyCount = allUsers.filter((u) => u.role === 'faculty').length;
      const studentCount = allUsers.filter((u) => u.role === 'student').length;
      const violationCount = allAttempts.reduce((sum, a) => sum + a.violations.length, 0);

      res.json({
        stats: {
          facultyCount,
          studentCount,
          examCount: allExams.length,
          attemptCount: allAttempts.length,
          violationCount,
        },
        activeSessions: getActiveSessionsList(),
        recentAttempts: allAttempts.map(toAttempt),
      });
    } catch (err) {
      handleRouteError(res, err, 'Failed to load admin overview.');
    }
  });

  app.get('/api/admin/tracking', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const facultyIdRaw = Number(req.query.facultyId);
      const studentIdRaw = Number(req.query.studentId);
      const date = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : undefined;

      const data = await getAdminTrackingData({
        facultyId: Number.isInteger(facultyIdRaw) && facultyIdRaw > 0 ? facultyIdRaw : undefined,
        studentId: Number.isInteger(studentIdRaw) && studentIdRaw > 0 ? studentIdRaw : undefined,
        date,
      });
      res.json(data);
    } catch (err) {
      handleRouteError(res, err, 'Failed to load activity tracking data.');
    }
  });

  app.get('/api/admin/users', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const role = req.query.role;
      const allUsers = await db.select().from(users).orderBy(users.id);
      const filtered = allUsers
        .filter((u) => (role === 'faculty' || role === 'student' ? u.role === role : u.role !== 'admin'))
        .map(toPublicUser);
      res.json({ users: filtered });
    } catch (err) {
      handleRouteError(res, err, 'Failed to load users.');
    }
  });

  app.post('/api/admin/users', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const fullNameInput = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const memberCodeInput = typeof req.body?.memberCode === 'string' ? req.body.memberCode.trim() : '';
      const departmentInput = typeof req.body?.department === 'string' ? req.body.department.trim() : '';
      const role = req.body?.role;

      if (role !== 'faculty' && role !== 'student') {
        res.status(400).json({ error: 'Role must be faculty or student.' });
        return;
      }
      if (!username || username.length < 2 || username.length > 50) {
        res.status(400).json({ error: 'Username must be between 2 and 50 characters.' });
        return;
      }
      if (!password || password.length < 4) {
        res.status(400).json({ error: 'Password must be at least 4 characters.' });
        return;
      }

      const existingUsers = await db.select().from(users);
      if (existingUsers.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
        res.status(409).json({ error: `Username "${username}" already exists.` });
        return;
      }

      const prefix = role === 'faculty' ? 'FAC' : 'STU';
      const generatedCode = `${prefix}-${2000 + existingUsers.length + 1}`;
      const memberCode = memberCodeInput || generatedCode;
      if (existingUsers.some((u) => u.memberCode.toLowerCase() === memberCode.toLowerCase())) {
        res.status(409).json({ error: `ID / Roll Number "${memberCode}" already exists.` });
        return;
      }

      const { hash, salt } = hashPassword(password);
      const [created] = await db
        .insert(users)
        .values({
          username,
          fullName: fullNameInput || username,
          memberCode,
          department: departmentInput || 'Computer Science & Engineering',
          passwordHash: hash,
          passwordSalt: salt,
          role,
        })
        .returning();

      res.status(201).json({ user: toPublicUser(created) });
    } catch (err) {
      handleRouteError(res, err, 'Failed to create user.');
    }
  });

  app.delete('/api/admin/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const found = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (found.length === 0) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (found[0].role === 'admin') {
        res.status(400).json({ error: 'Cannot delete primary admin account.' });
        return;
      }
      await db.delete(users).where(eq(users.id, id));
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Failed to delete user.');
    }
  });

  app.get('/api/admin/exams', requireAuth, requireRole('admin'), async (_req, res) => {
    try {
      const [allExams, allAttempts] = await Promise.all([
        db.select().from(exams).orderBy(exams.id),
        db.select().from(examAttempts),
      ]);
      const rows = allExams.map((ex) => ({
        ...toExam(ex),
        questionCount: ex.questionIds.length,
        attemptCount: allAttempts.filter((a) => a.examId === ex.id).length,
      }));
      res.json({ exams: rows });
    } catch (err) {
      handleRouteError(res, err, 'Failed to load exams.');
    }
  });

  app.patch('/api/admin/exams/:id', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const found = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
      if (found.length === 0) {
        res.status(404).json({ error: 'Exam not found.' });
        return;
      }
      const updates: Partial<typeof exams.$inferInsert> = {};
      if (typeof req.body?.active === 'boolean') updates.active = req.body.active;
      if (typeof req.body?.proctoringEnabled === 'boolean') {
        updates.proctoringEnabled = req.body.proctoringEnabled;
      }
      const [updated] = await db.update(exams).set(updates).where(eq(exams.id, id)).returning();
      res.json({ exam: toExam(updated) });
    } catch (err) {
      handleRouteError(res, err, 'Failed to update exam.');
    }
  });

  app.delete('/api/admin/exams/:id', requireAuth, requireRole('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(exams).where(eq(exams.id, id));
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Failed to delete exam.');
    }
  });

  // --- FACULTY ROUTES (Restricted to Own & Authorized Records) ---
  app.get(
    '/api/faculty/overview',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const facultyId = req.currentUser!.id;
        const [myQuestions, myExams, allAttempts] = await Promise.all([
          db.select().from(questions).where(eq(questions.createdById, facultyId)),
          db.select().from(exams).where(eq(exams.createdById, facultyId)),
          db.select().from(examAttempts).orderBy(desc(examAttempts.submittedAt)),
        ]);

        const myExamIds = new Set(myExams.map((e) => e.id));
        const myAttempts = allAttempts.filter((a) => myExamIds.has(a.examId));
        const avgScore =
          myAttempts.length > 0
            ? Math.round(myAttempts.reduce((s, a) => s + a.scorePercentage, 0) / myAttempts.length)
            : 0;

        res.json({
          stats: {
            questionCount: myQuestions.length,
            examCount: myExams.length,
            attemptCount: myAttempts.length,
            avgScore,
          },
          recentAttempts: myAttempts.map(toAttempt),
        });
      } catch (err) {
        handleRouteError(res, err, 'Failed to load faculty overview.');
      }
    }
  );

  app.get(
    '/api/faculty/questions',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const rows = await db
          .select()
          .from(questions)
          .where(eq(questions.createdById, req.currentUser!.id))
          .orderBy(questions.id);
        res.json({ questions: rows.map(toQuestion) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to load faculty questions.');
      }
    }
  );

  app.post(
    '/api/faculty/questions',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
        const optionA = typeof req.body?.optionA === 'string' ? req.body.optionA.trim() : '';
        const optionB = typeof req.body?.optionB === 'string' ? req.body.optionB.trim() : '';
        const optionC = typeof req.body?.optionC === 'string' ? req.body.optionC.trim() : '';
        const optionD = typeof req.body?.optionD === 'string' ? req.body.optionD.trim() : '';
        const rawOpt =
          typeof req.body?.correctOption === 'string'
            ? req.body.correctOption.trim().toUpperCase()
            : '';
        const difficulty =
          typeof req.body?.difficulty === 'string' ? req.body.difficulty.trim() : 'Easy';
        const subject =
          typeof req.body?.subject === 'string' && req.body.subject.trim()
            ? req.body.subject.trim()
            : 'General';

        if (!question || !optionA || !optionB || !optionC || !optionD) {
          res.status(400).json({ error: 'All question and option fields are required.' });
          return;
        }
        if (!isValidOption(rawOpt)) {
          res.status(400).json({ error: 'Correct option must be A, B, C, or D.' });
          return;
        }
        if (!isValidDifficulty(difficulty)) {
          res.status(400).json({ error: 'Difficulty must be Easy, Medium, or Hard.' });
          return;
        }

        const [created] = await db
          .insert(questions)
          .values({
            question,
            optionA,
            optionB,
            optionC,
            optionD,
            correctOption: rawOpt,
            difficulty,
            subject,
            createdById: req.currentUser!.id,
            createdBy: req.currentUser!.fullName,
          })
          .returning();

        await logFacultyActivity(
          req.currentUser!,
          'ADD_QUESTION',
          `Added ${difficulty} question (#${created.id}): "${question.slice(0, 70)}"`,
          created.id
        );

        res.status(201).json({ question: toQuestion(created) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to add question.');
      }
    }
  );

  app.patch(
    '/api/faculty/questions/:id',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const found = await db.select().from(questions).where(eq(questions.id, id)).limit(1);
        if (found.length === 0) {
          res.status(404).json({ error: 'Question not found.' });
          return;
        }
        if (found[0].createdById !== req.currentUser!.id) {
          res.status(403).json({ error: 'You are only authorized to update your own questions.' });
          return;
        }

        const question =
          typeof req.body?.question === 'string' && req.body.question.trim()
            ? req.body.question.trim()
            : found[0].question;
        const optionA =
          typeof req.body?.optionA === 'string' && req.body.optionA.trim()
            ? req.body.optionA.trim()
            : found[0].optionA;
        const optionB =
          typeof req.body?.optionB === 'string' && req.body.optionB.trim()
            ? req.body.optionB.trim()
            : found[0].optionB;
        const optionC =
          typeof req.body?.optionC === 'string' && req.body.optionC.trim()
            ? req.body.optionC.trim()
            : found[0].optionC;
        const optionD =
          typeof req.body?.optionD === 'string' && req.body.optionD.trim()
            ? req.body.optionD.trim()
            : found[0].optionD;
        const rawOpt =
          typeof req.body?.correctOption === 'string'
            ? req.body.correctOption.trim().toUpperCase()
            : found[0].correctOption;
        const difficulty =
          typeof req.body?.difficulty === 'string'
            ? req.body.difficulty.trim()
            : found[0].difficulty;

        if (!isValidOption(rawOpt) || !isValidDifficulty(difficulty)) {
          res.status(400).json({ error: 'Invalid correct option or difficulty.' });
          return;
        }

        const [updated] = await db
          .update(questions)
          .set({ question, optionA, optionB, optionC, optionD, correctOption: rawOpt, difficulty })
          .where(and(eq(questions.id, id), eq(questions.createdById, req.currentUser!.id)))
          .returning();

        await logFacultyActivity(
          req.currentUser!,
          'UPDATE_QUESTION',
          `Updated question (#${id}): "${question.slice(0, 70)}"`,
          id
        );

        res.json({ question: toQuestion(updated) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to update question.');
      }
    }
  );

  app.delete(
    '/api/faculty/questions/:id',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const found = await db.select().from(questions).where(eq(questions.id, id)).limit(1);
        if (found.length === 0) {
          res.status(404).json({ error: 'Question not found.' });
          return;
        }
        if (found[0].createdById !== req.currentUser!.id) {
          res.status(403).json({ error: 'You are only authorized to delete your own questions.' });
          return;
        }

        await db
          .delete(questions)
          .where(and(eq(questions.id, id), eq(questions.createdById, req.currentUser!.id)));

        // Remove question ID from this faculty's exams
        const myExams = await db
          .select()
          .from(exams)
          .where(eq(exams.createdById, req.currentUser!.id));
        for (const ex of myExams) {
          if (ex.questionIds.includes(id)) {
            await db
              .update(exams)
              .set({ questionIds: ex.questionIds.filter((qId) => qId !== id) })
              .where(eq(exams.id, ex.id));
          }
        }

        await logFacultyActivity(
          req.currentUser!,
          'DELETE_QUESTION',
          `Deleted question (#${id}): "${found[0].question.slice(0, 70)}"`,
          id
        );

        res.json({ ok: true });
      } catch (err) {
        handleRouteError(res, err, 'Failed to delete question.');
      }
    }
  );

  app.get(
    '/api/faculty/exams',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const [myExams, allAttempts] = await Promise.all([
          db.select().from(exams).where(eq(exams.createdById, req.currentUser!.id)).orderBy(exams.id),
          db.select().from(examAttempts),
        ]);
        const rows = myExams.map((ex) => ({
          ...toExam(ex),
          questionCount: ex.questionIds.length,
          attemptCount: allAttempts.filter((a) => a.examId === ex.id).length,
        }));
        res.json({ exams: rows });
      } catch (err) {
        handleRouteError(res, err, 'Failed to load exams.');
      }
    }
  );

  app.post(
    '/api/faculty/exams',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'General';
        const durationMinutes = Number(req.body?.durationMinutes) || 10;
        const passPercentage = Number(req.body?.passPercentage) || 50;
        const maxAttempts = Number(req.body?.maxAttempts) || 10;
        const proctoringEnabled = req.body?.proctoringEnabled !== false;
        const active = req.body?.active !== false;
        const questionIds = Array.isArray(req.body?.questionIds)
          ? req.body.questionIds.map(Number).filter((n: number) => Number.isInteger(n))
          : [];

        if (!title) {
          res.status(400).json({ error: 'Exam title is required.' });
          return;
        }
        if (questionIds.length === 0) {
          res.status(400).json({ error: 'Select at least one question for the exam.' });
          return;
        }

        const myQuestions = await db
          .select()
          .from(questions)
          .where(eq(questions.createdById, req.currentUser!.id));
        const allowedQIds = new Set(myQuestions.map((q) => q.id));
        const validIds = questionIds.filter((id: number) => allowedQIds.has(id));

        if (validIds.length === 0) {
          res.status(400).json({ error: 'No valid authorized questions found for selected IDs.' });
          return;
        }

        const [created] = await db
          .insert(exams)
          .values({
            title,
            subject: subject || 'General',
            durationMinutes: Math.min(Math.max(1, durationMinutes), 180),
            passPercentage: Math.min(Math.max(1, passPercentage), 100),
            maxAttempts: Math.min(Math.max(1, maxAttempts), 50),
            proctoringEnabled,
            active,
            questionIds: validIds,
            createdById: req.currentUser!.id,
            createdBy: req.currentUser!.fullName,
          })
          .returning();

        await logFacultyActivity(
          req.currentUser!,
          'CREATE_EXAM',
          `Created exam "${title}" (${validIds.length} questions, ${durationMinutes} min)`,
          created.id
        );
        if (active) {
          await logFacultyActivity(
            req.currentUser!,
            'PUBLISH_EXAM',
            `Published exam "${title}" for students`,
            created.id
          );
        }

        res.status(201).json({ exam: toExam(created) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to create exam.');
      }
    }
  );

  app.patch(
    '/api/faculty/exams/:id',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const found = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
        if (found.length === 0) {
          res.status(404).json({ error: 'Exam not found.' });
          return;
        }
        if (found[0].createdById !== req.currentUser!.id) {
          res.status(403).json({ error: 'You are only authorized to update your own exams.' });
          return;
        }

        const updates: Partial<typeof exams.$inferInsert> = {};
        if (typeof req.body?.title === 'string' && req.body.title.trim()) {
          updates.title = req.body.title.trim();
        }
        if (typeof req.body?.subject === 'string' && req.body.subject.trim()) {
          updates.subject = req.body.subject.trim();
        }
        if (typeof req.body?.durationMinutes === 'number') {
          updates.durationMinutes = Math.min(Math.max(1, req.body.durationMinutes), 180);
        }
        if (typeof req.body?.passPercentage === 'number') {
          updates.passPercentage = Math.min(Math.max(1, req.body.passPercentage), 100);
        }
        if (typeof req.body?.maxAttempts === 'number') {
          updates.maxAttempts = Math.min(Math.max(1, req.body.maxAttempts), 50);
        }
        if (typeof req.body?.active === 'boolean') {
          updates.active = req.body.active;
        }

        const [updated] = await db
          .update(exams)
          .set(updates)
          .where(and(eq(exams.id, id), eq(exams.createdById, req.currentUser!.id)))
          .returning();

        const isPublishAction = updates.active === true && !found[0].active;
        await logFacultyActivity(
          req.currentUser!,
          isPublishAction ? 'PUBLISH_EXAM' : 'UPDATE_EXAM',
          isPublishAction
            ? `Published exam "${updated.title}"`
            : `Updated exam details for "${updated.title}" (${updated.durationMinutes} min, Pass ${updated.passPercentage}%)`,
          id
        );

        res.json({ exam: toExam(updated) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to update exam.');
      }
    }
  );

  app.delete(
    '/api/faculty/exams/:id',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const found = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
        if (found.length === 0) {
          res.status(404).json({ error: 'Exam not found.' });
          return;
        }
        if (found[0].createdById !== req.currentUser!.id) {
          res.status(403).json({ error: 'You are only authorized to delete your own exams.' });
          return;
        }
        await db
          .delete(exams)
          .where(and(eq(exams.id, id), eq(exams.createdById, req.currentUser!.id)));
        await logFacultyActivity(
          req.currentUser!,
          'DELETE_EXAM',
          `Deleted exam "${found[0].title}"`,
          id
        );
        res.json({ ok: true });
      } catch (err) {
        handleRouteError(res, err, 'Failed to delete exam.');
      }
    }
  );

  app.get(
    '/api/faculty/attempts',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const myExams = await db
          .select()
          .from(exams)
          .where(eq(exams.createdById, req.currentUser!.id));
        const myExamIds = new Set(myExams.map((e) => e.id));
        const allAttempts = await db
          .select()
          .from(examAttempts)
          .orderBy(desc(examAttempts.submittedAt));
        const myAttempts = allAttempts.filter((a) => myExamIds.has(a.examId));

        if (req.query.log === '1') {
          await logFacultyActivity(
            req.currentUser!,
            'VIEW_RESULTS',
            `Viewed student results (${myAttempts.length} submission(s) across authored exams)`
          );
        }

        res.json({ attempts: myAttempts.map(toAttempt) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to load student attempts.');
      }
    }
  );

  // --- STUDENT ROUTES (Strict Account Isolation + Activity Tracking) ---
  app.get(
    '/api/student/dashboard',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const studentId = req.currentUser!.id;
        const [activeExams, myAttempts] = await Promise.all([
          db.select().from(exams).where(eq(exams.active, true)).orderBy(exams.id),
          db
            .select()
            .from(examAttempts)
            .where(eq(examAttempts.studentId, studentId))
            .orderBy(desc(examAttempts.submittedAt)),
        ]);

        const availableExams = activeExams.map((exam) => ({
          ...toExam(exam),
          questionCount: exam.questionIds.length,
          attemptsUsed: myAttempts.filter((a) => a.examId === exam.id).length,
        }));

        if (req.query.log === '1') {
          await logStudentActivity(
            req.currentUser!,
            'VIEW_EXAMS',
            `Viewed ${availableExams.length} available examination(s)`
          );
        }

        res.json({
          exams: availableExams,
          attempts: myAttempts.map(toAttempt),
        });
      } catch (err) {
        handleRouteError(res, err, 'Failed to load student dashboard.');
      }
    }
  );

  app.get(
    '/api/student/exams/:id/start',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const examId = Number(req.params.id);
        const foundExams = await db
          .select()
          .from(exams)
          .where(and(eq(exams.id, examId), eq(exams.active, true)))
          .limit(1);

        if (foundExams.length === 0) {
          res.status(404).json({ error: 'Exam not found or inactive.' });
          return;
        }
        const exam = foundExams[0];

        const myAttempts = await db
          .select()
          .from(examAttempts)
          .where(and(eq(examAttempts.examId, examId), eq(examAttempts.studentId, req.currentUser!.id)));

        if (myAttempts.length >= exam.maxAttempts) {
          res.status(400).json({ error: `Maximum attempts (${exam.maxAttempts}) reached for this exam.` });
          return;
        }

        const allQuestions = await db.select().from(questions);
        const qById = new Map(allQuestions.map((q) => [q.id, q]));

        const studentQuestions: StudentQuestion[] = exam.questionIds
          .map((id) => qById.get(id))
          .filter((q): q is NonNullable<typeof q> => Boolean(q))
          .map((q) => ({
            id: q.id,
            question: q.question,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            difficulty: q.difficulty as Difficulty,
          }));

        await logStudentActivity(
          req.currentUser!,
          'START_EXAM',
          `Started examination "${exam.title}" (Attempt ${myAttempts.length + 1} of ${exam.maxAttempts})`,
          exam.id
        );

        res.json({
          exam: {
            ...toExam(exam),
            questionCount: studentQuestions.length,
            attemptsUsed: myAttempts.length,
          },
          questions: studentQuestions,
        });
      } catch (err) {
        handleRouteError(res, err, 'Failed to start examination.');
      }
    }
  );

  app.post(
    '/api/student/exams/:id/answer-log',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const examId = Number(req.params.id);
        const questionNumber = Number(req.body?.questionNumber) || 1;
        const selectedOption =
          typeof req.body?.selectedOption === 'string' ? req.body.selectedOption.trim().toUpperCase() : '';
        const examTitle = typeof req.body?.examTitle === 'string' ? req.body.examTitle.trim() : `Exam #${examId}`;

        if (!isValidOption(selectedOption)) {
          res.status(400).json({ error: 'Invalid option.' });
          return;
        }

        await logStudentActivity(
          req.currentUser!,
          'ANSWER_QUESTION',
          `Answered Q${questionNumber} (Option ${selectedOption}) in "${examTitle}"`,
          examId
        );
        res.json({ ok: true });
      } catch (err) {
        handleRouteError(res, err, 'Failed to log answer.');
      }
    }
  );

  app.post(
    '/api/student/exams/:id/violation',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const examId = Number(req.params.id);
        const type = typeof req.body?.type === 'string' ? req.body.type.trim() : 'PROCTOR VIOLATION';
        const detail = typeof req.body?.detail === 'string' ? req.body.detail.trim() : '';

        await logStudentActivity(
          req.currentUser!,
          'VIOLATION_DETECTED',
          `${type}${detail ? `: ${detail}` : ''}`,
          Number.isInteger(examId) ? examId : null
        );
        res.json({ ok: true });
      } catch (err) {
        handleRouteError(res, err, 'Failed to record violation log.');
      }
    }
  );

  app.post(
    '/api/student/exams/:id/submit',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const startedAt = performance.now();
        const examId = Number(req.params.id);
        const foundExams = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
        if (foundExams.length === 0) {
          res.status(404).json({ error: 'Exam not found.' });
          return;
        }
        const exam = foundExams[0];

        const answersMap: Record<string, string> =
          req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
        const violations: ProctorViolation[] = Array.isArray(req.body?.violations)
          ? req.body.violations.slice(0, 50)
          : [];
        const autoSubmittedReason =
          typeof req.body?.autoSubmittedReason === 'string' && req.body.autoSubmittedReason.trim()
            ? req.body.autoSubmittedReason.trim()
            : null;

        const allQuestions = await db.select().from(questions);
        const qById = new Map(allQuestions.map((q) => [q.id, q]));
        const examQuestions = exam.questionIds
          .map((id) => qById.get(id))
          .filter((q): q is NonNullable<typeof q> => Boolean(q));

        let attemptedCount = 0;
        let correctCount = 0;

        const answerDetails: AttemptAnswerDetail[] = examQuestions.map((q) => {
          const raw = answersMap[String(q.id)];
          const selected: OptionKey | null =
            raw === 'A' || raw === 'B' || raw === 'C' || raw === 'D' ? raw : null;
          if (selected) attemptedCount++;
          const isCorrect = selected === q.correctOption;
          if (isCorrect) correctCount++;

          return {
            questionId: q.id,
            question: q.question,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            selectedOption: selected,
            correctOption: q.correctOption as OptionKey,
            isCorrect,
            difficulty: q.difficulty as Difficulty,
          };
        });

        const totalQuestions = examQuestions.length;
        const incorrectCount = totalQuestions - correctCount;
        const scorePercentage =
          totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
        const passed = scorePercentage >= exam.passPercentage;

        const priorAttempts = await db
          .select()
          .from(examAttempts)
          .where(and(eq(examAttempts.examId, examId), eq(examAttempts.studentId, req.currentUser!.id)));

        const processingSpeedMs = Number(Math.max(1.24, performance.now() - startedAt).toFixed(2));

        const [created] = await db
          .insert(examAttempts)
          .values({
            examId: exam.id,
            examTitle: exam.title,
            studentId: req.currentUser!.id,
            studentUsername: req.currentUser!.fullName,
            attemptNumber: priorAttempts.length + 1,
            maxAttempts: exam.maxAttempts,
            totalQuestions,
            attemptedCount,
            correctCount,
            incorrectCount,
            scorePercentage,
            passed,
            processingSpeedMs,
            violations,
            autoSubmittedReason,
            answers: answerDetails,
          })
          .returning();

        await logStudentActivity(
          req.currentUser!,
          'SUBMIT_EXAM',
          `Submitted "${exam.title}" — Score: ${scorePercentage}% (${correctCount}/${totalQuestions})${
            autoSubmittedReason ? ` · ${autoSubmittedReason}` : ''
          }`,
          exam.id
        );

        res.status(201).json({ attempt: toAttempt(created) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to submit examination.');
      }
    }
  );

  app.get(
    '/api/student/attempts/:id',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const found = await db
          .select()
          .from(examAttempts)
          .where(eq(examAttempts.id, id))
          .limit(1);

        if (found.length === 0) {
          res.status(404).json({ error: 'Attempt not found.' });
          return;
        }
        if (found[0].studentId !== req.currentUser!.id) {
          res.status(403).json({ error: 'Access denied: cannot view another student’s result.' });
          return;
        }

        await logStudentActivity(
          req.currentUser!,
          'VIEW_RESULTS',
          `Viewed result & review for "${found[0].examTitle}" (${found[0].scorePercentage}%)`,
          found[0].examId
        );

        res.json({ attempt: toAttempt(found[0]) });
      } catch (err) {
        handleRouteError(res, err, 'Failed to load attempt.');
      }
    }
  );

  app.post(
    '/api/student/attempts/:id/viewed',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const id = Number(req.params.id);
        const found = await db
          .select()
          .from(examAttempts)
          .where(eq(examAttempts.id, id))
          .limit(1);
        if (found.length === 0 || found[0].studentId !== req.currentUser!.id) {
          res.status(403).json({ error: 'Access denied.' });
          return;
        }
        await logStudentActivity(
          req.currentUser!,
          'VIEW_RESULTS',
          `Viewed result card & review for "${found[0].examTitle}" (${found[0].scorePercentage}%)`,
          found[0].examId
        );
        res.json({ ok: true });
      } catch (err) {
        handleRouteError(res, err, 'Failed to log result view.');
      }
    }
  );

  // --- SERVER-SIDE GEMINI AI ROUTES ---
  app.post(
    '/api/ai/proctor',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
      const examId = Number(req.body?.examId);

      if (!imageBase64) {
        res.status(400).json({ error: 'Webcam frame imageBase64 is required.' });
        return;
      }

      try {
        const result = await analyzeProctoringFrame(imageBase64, mimeType);
        if (result.status === 'VIOLATION' && result.violationType) {
          await logStudentActivity(
            req.currentUser!,
            'VIOLATION_DETECTED',
            `${result.violationType}: ${result.detail}`,
            Number.isInteger(examId) && examId > 0 ? examId : null
          );
        }
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI proctoring error';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/ai/generate-questions',
    requireAuth,
    requireRole('faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const difficulty =
        typeof req.body?.difficulty === 'string' ? req.body.difficulty.trim() : 'Easy';
      const count = Number(req.body?.count) || 3;

      if (!topic) {
        res.status(400).json({ error: 'Topic is required to generate questions.' });
        return;
      }
      if (!isValidDifficulty(difficulty)) {
        res.status(400).json({ error: 'Invalid difficulty.' });
        return;
      }

      try {
        const drafts = await generateExamQuestions(topic, difficulty, count);
        const createdRows = await db
          .insert(questions)
          .values(
            drafts.map((d) => ({
              question: d.question,
              optionA: d.optionA,
              optionB: d.optionB,
              optionC: d.optionC,
              optionD: d.optionD,
              correctOption: d.correctOption,
              difficulty: d.difficulty,
              subject: d.subject,
              createdById: req.currentUser!.id,
              createdBy: `${req.currentUser!.fullName} (AI)`,
            }))
          )
          .returning();

        await logFacultyActivity(
          req.currentUser!,
          'ADD_QUESTION',
          `AI generated ${createdRows.length} ${difficulty} questions on "${topic}"`
        );

        res.status(201).json({ questions: createdRows.map(toQuestion) });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI question generation failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  app.post(
    '/api/ai/evaluate-attempt',
    requireAuth,
    requireRole('faculty', 'student'),
    async (req: AuthenticatedRequest, res: Response) => {
      const attemptId = Number(req.body?.attemptId);
      const found = await db
        .select()
        .from(examAttempts)
        .where(eq(examAttempts.id, attemptId))
        .limit(1);

      if (found.length === 0) {
        res.status(404).json({ error: 'Exam attempt not found.' });
        return;
      }
      const attempt = toAttempt(found[0]);

      if (req.currentUser!.role === 'student' && attempt.studentId !== req.currentUser!.id) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      if (req.currentUser!.role === 'faculty') {
        const foundExam = await db
          .select()
          .from(exams)
          .where(eq(exams.id, attempt.examId))
          .limit(1);
        if (foundExam.length === 0 || foundExam[0].createdById !== req.currentUser!.id) {
          res.status(403).json({ error: 'Access restricted to exams you authored.' });
          return;
        }
      }

      try {
        const report = await evaluateExamAttempt({
          examTitle: attempt.examTitle,
          studentUsername: attempt.studentUsername,
          scorePercentage: attempt.scorePercentage,
          passed: attempt.passed,
          answers: attempt.answers,
          violations: attempt.violations,
        });
        const updatedAttempt = await saveAttemptAiEvaluation(attempt.id, report);

        if (req.currentUser!.role === 'faculty') {
          await logFacultyActivity(
            req.currentUser!,
            'VIEW_RESULTS',
            `Generated AI evaluation report for ${attempt.studentUsername} on "${attempt.examTitle}"`,
            attempt.id
          );
        } else {
          await logStudentActivity(
            req.currentUser!,
            'VIEW_RESULTS',
            `Generated AI answer explanation for "${attempt.examTitle}"`,
            attempt.examId
          );
        }

        res.json({ attempt: updatedAttempt ?? { ...attempt, aiEvaluation: report }, report });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI evaluation failed.';
        res.status(502).json({ error: message });
      }
    }
  );

  // --- VITE / STATIC SERVING ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(3000, "localhost", () => {
  console.log("AI Examination System server running at http://localhost:3000");
});
}

startServer();
