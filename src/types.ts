export type UserRole = 'admin' | 'faculty' | 'student';

export interface PublicUser {
  id: number;
  username: string;
  fullName: string;
  memberCode: string;
  department: string;
  role: UserRole;
  createdAt: string;
}

export interface ActiveSessionInfo {
  sessionId: string;
  userId: number;
  username: string;
  fullName: string;
  memberCode: string;
  department: string;
  role: UserRole;
  loggedInAt: string;
  lastActiveAt: string;
}

export type LoginResponse =
  | {
      requiresIdentityVerification?: false;
      user: PublicUser;
      token?: string;
    }
  | {
      requiresIdentityVerification: true;
      role: 'faculty' | 'student';
      verificationToken: string;
      hintName?: string;
    };

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface Question {
  id: number;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: OptionKey;
  difficulty: Difficulty;
  subject: string;
  createdById: number | null;
  createdBy: string;
  createdAt: string;
}

export interface StudentQuestion {
  id: number;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  difficulty: Difficulty;
}

export interface Exam {
  id: number;
  title: string;
  subject: string;
  durationMinutes: number;
  passPercentage: number;
  maxAttempts: number;
  proctoringEnabled: boolean;
  active: boolean;
  questionIds: number[];
  createdById: number | null;
  createdBy: string;
  createdAt: string;
}

export interface StudentExamSummary extends Exam {
  questionCount: number;
  attemptsUsed: number;
}

export interface ProctorViolation {
  timestamp: string;
  type: string;
  detail: string;
}

export interface AttemptAnswerDetail {
  questionId: number;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  selectedOption: OptionKey | null;
  correctOption: OptionKey;
  isCorrect: boolean;
  difficulty: Difficulty;
}

export interface AiEvaluationReport {
  overallVerdict: string;
  strengths: string[];
  weakAreas: string[];
  studyRecommendations: string[];
  questionExplanations: {
    questionId: number;
    explanation: string;
  }[];
  generatedAt: string;
}

export interface ExamAttempt {
  id: number;
  examId: number;
  examTitle: string;
  studentId: number;
  studentUsername: string;
  attemptNumber: number;
  maxAttempts: number;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  scorePercentage: number;
  passed: boolean;
  processingSpeedMs: number;
  violations: ProctorViolation[];
  autoSubmittedReason?: string | null;
  answers: AttemptAnswerDetail[];
  aiEvaluation?: AiEvaluationReport | null;
  submittedAt: string;
}

export interface FacultyLoginHistoryRow {
  id: number;
  facultyUserId: number;
  facultyName: string;
  facultyCode: string;
  sessionId: string;
  loginAt: string;
  logoutAt: string | null;
  expiresAt: string;
  loginStatus: string;
}

export interface FacultyActivityLogRow {
  id: number;
  facultyUserId: number;
  facultyName: string;
  facultyCode: string;
  activityType: string;
  description: string;
  targetId: number | null;
  createdAt: string;
}

export interface StudentLoginHistoryRow {
  id: number;
  studentUserId: number;
  studentName: string;
  studentRollNumber: string;
  sessionId: string;
  loginAt: string;
  logoutAt: string | null;
  expiresAt: string;
  loginStatus: string;
}

export interface StudentActivityLogRow {
  id: number;
  studentUserId: number;
  studentName: string;
  studentRollNumber: string;
  activityType: string;
  description: string;
  examId: number | null;
  createdAt: string;
}
