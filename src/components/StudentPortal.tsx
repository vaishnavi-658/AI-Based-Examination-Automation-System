import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  LogOut,
  Play,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type {
  ExamAttempt,
  PublicUser,
  StudentExamSummary,
  StudentQuestion,
} from '../types';
import { ExamProctorRunner } from './ExamProctorRunner';
import { ExamResultCard } from './ExamResultCard';

interface StudentPortalProps {
  user: PublicUser;
  onLogout: () => void;
}

type StudentView = 'dashboard' | 'taking-exam' | 'result' | 'review';

export function StudentPortal({ user, onLogout }: StudentPortalProps) {
  const [view, setView] = useState<StudentView>('dashboard');
  const [exams, setExams] = useState<StudentExamSummary[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeExam, setActiveExam] = useState<StudentExamSummary | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<StudentQuestion[]>([]);
  const [currentAttempt, setCurrentAttempt] = useState<ExamAttempt | null>(null);
  const [explaining, setExplaining] = useState(false);

  const loadDashboard = useCallback(async (logView = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<{
        exams: StudentExamSummary[];
        attempts: ExamAttempt[];
      }>(`/api/student/dashboard${logView ? '?log=1' : ''}`);
      setExams(data.exams);
      setAttempts(data.attempts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(true);
  }, [loadDashboard]);

  async function handleStartExam(examId: number) {
    setError(null);
    try {
      const res = await api.get<{
        exam: StudentExamSummary;
        questions: StudentQuestion[];
      }>(`/api/student/exams/${examId}/start`);
      setActiveExam(res.exam);
      setActiveQuestions(res.questions);
      setView('taking-exam');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot start exam.');
    }
  }

  function handleOpenAttemptView(attempt: ExamAttempt, targetView: 'result' | 'review') {
    setCurrentAttempt(attempt);
    setView(targetView);
    void api.post(`/api/student/attempts/${attempt.id}/viewed`).catch(() => undefined);
  }

  async function handleGenerateAiReview() {
    if (!currentAttempt) return;
    setExplaining(true);
    setError(null);
    try {
      const res = await api.post<{ attempt: ExamAttempt }>('/api/ai/evaluate-attempt', {
        attemptId: currentAttempt.id,
      });
      setCurrentAttempt(res.attempt);
      await loadDashboard(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI explanation failed.');
    } finally {
      setExplaining(false);
    }
  }

  if (view === 'taking-exam' && activeExam) {
    return (
      <ExamProctorRunner
        exam={activeExam}
        questions={activeQuestions}
        studentDisplayName={`${user.fullName} (${user.memberCode})`}
        onComplete={(attempt) => {
          setCurrentAttempt(attempt);
          setView('result');
          void loadDashboard(false);
        }}
        onCancel={() => {
          setActiveExam(null);
          setView('dashboard');
        }}
      />
    );
  }

  if (view === 'result' && currentAttempt) {
    return (
      <ExamResultCard
        attempt={currentAttempt}
        onDashboard={() => {
          setView('dashboard');
          void loadDashboard(false);
        }}
        onViewReview={() => setView('review')}
      />
    );
  }

  if (view === 'review' && currentAttempt) {
    return (
      <div className="min-h-screen bg-[#050914] text-white pb-16">
        <header className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setView('result')}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Result
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={explaining}
              onClick={handleGenerateAiReview}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold px-4 py-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {explaining
                ? 'Generating AI Review...'
                : currentAttempt.aiEvaluation
                ? 'Refresh AI Explanations'
                : 'Explain Answers with AI'}
            </button>
            <button
              type="button"
              onClick={() => {
                setView('dashboard');
                void loadDashboard(false);
              }}
              className="rounded-lg bg-[#1b2437] hover:bg-[#253149] text-white text-xs font-semibold px-4 py-2 cursor-pointer whitespace-nowrap"
            >
              Dashboard
            </button>
          </div>
        </header>

        <div className="max-w-4xl mx-auto px-6 pt-8 space-y-6">
          <div className="rounded-2xl bg-[#0b1222] border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">{currentAttempt.examTitle} · Review</h1>
              <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
                Attempt {currentAttempt.attemptNumber} of {currentAttempt.maxAttempts} · Score:{' '}
                {currentAttempt.scorePercentage}% ({currentAttempt.correctCount}/
                {currentAttempt.totalQuestions}) · Violations: {currentAttempt.violations.length}
              </p>
            </div>
            <span
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                currentAttempt.passed
                  ? 'bg-[#0b2a24] text-emerald-400 border border-emerald-700/40'
                  : 'bg-[#2a1219] text-rose-400 border border-rose-700/40'
              }`}
            >
              {currentAttempt.passed ? '✓ PASSED' : '✕ FAILED'}
            </span>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-950/70 border border-rose-700/50 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {currentAttempt.aiEvaluation && (
            <div className="rounded-2xl bg-[#0b1222] border border-blue-900/50 p-6 space-y-4">
              <div className="flex items-center gap-2 text-blue-400 text-sm font-bold">
                <Sparkles className="w-4 h-4" />
                <span>AI Diagnostic Summary</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">
                {currentAttempt.aiEvaluation.overallVerdict}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl bg-[#091820] border border-emerald-900/40 p-4">
                  <div className="font-bold text-emerald-400 mb-1.5">Strengths</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-300">
                    {currentAttempt.aiEvaluation.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-[#161020] border border-amber-900/40 p-4">
                  <div className="font-bold text-amber-300 mb-1.5">Focus Next</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-300">
                    {currentAttempt.aiEvaluation.studyRecommendations.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {currentAttempt.answers.map((ans, idx) => {
              const aiExp = currentAttempt.aiEvaluation?.questionExplanations.find(
                (e) => e.questionId === ans.questionId
              );
              return (
                <div
                  key={ans.questionId}
                  className="rounded-2xl bg-[#0b1222] border border-slate-800 p-6 space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs font-mono font-bold text-blue-400">
                        Q{idx + 1} · {ans.difficulty}
                      </span>
                      <h3 className="mt-1 text-base font-bold text-white">{ans.question}</h3>
                    </div>
                    {ans.isCorrect ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                      const isCorrect = ans.correctOption === letter;
                      const isPicked = ans.selectedOption === letter;
                      return (
                        <div
                          key={letter}
                          className={`rounded-lg px-3 py-2 border ${
                            isCorrect
                              ? 'bg-[#0b2a24] border-emerald-700/60 text-emerald-300'
                              : isPicked && !isCorrect
                              ? 'bg-[#2a1219] border-rose-700/60 text-rose-300'
                              : 'bg-[#0f172a] border-slate-800 text-slate-300'
                          }`}
                        >
                          <span className="font-bold mr-2">{letter})</span>
                          {ans[`option${letter}`]}
                        </div>
                      );
                    })}
                  </div>

                  <div className="text-xs text-slate-400 flex items-center gap-3 pt-1">
                    <span>Your Answer: {ans.selectedOption ?? 'Not Answered'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400">Correct Answer: {ans.correctOption}</span>
                  </div>

                  {aiExp && (
                    <div className="rounded-lg bg-[#0f1a33] border border-blue-900/50 px-3.5 py-2.5 text-xs text-blue-200 leading-relaxed">
                      <span className="font-bold text-blue-300">AI Explanation: </span>
                      {aiExp.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050914] text-white">
      <header className="border-b border-slate-800/80 bg-[#070b18]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-blue-500 shrink-0" />
            <span className="font-bold text-lg tracking-tight whitespace-nowrap">
              AI Examination System
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-300">
              Verified Student: <strong className="text-white">{user.fullName}</strong>
              <span className="hidden sm:inline text-blue-300 font-mono"> · {user.memberCode}</span>
              <span className="hidden md:inline text-slate-400"> · {user.department}</span>
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#141c30] hover:bg-[#1d2842] border border-slate-700/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <div className="rounded-2xl bg-[#0b1222] border border-slate-800/90 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tight">
              Welcome, {user.fullName}
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Roll Number: <span className="font-mono font-semibold text-blue-300">{user.memberCode}</span> · Department:{' '}
              <span className="text-slate-200 font-medium">{user.department}</span>
            </p>
          </div>
          <span className="rounded-lg bg-[#0d1f3a] border border-blue-800/50 px-3 py-1.5 text-xs font-semibold text-blue-300">
            Identity Verified Session
          </span>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-950/70 border border-rose-700/50 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Available Exams */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-white">Available Examinations</h2>

          {loading ? (
            <div className="rounded-2xl bg-[#0b1222] border border-slate-800 p-8 text-sm text-slate-400">
              Loading examinations...
            </div>
          ) : exams.length === 0 ? (
            <div className="rounded-2xl bg-[#0b1222] border border-slate-800 p-8 text-sm text-slate-400">
              No active examinations have been published yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {exams.map((exam) => {
                const limitReached = exam.attemptsUsed >= exam.maxAttempts;
                return (
                  <div
                    key={exam.id}
                    className="rounded-2xl bg-[#0b1222] border border-slate-800/90 p-6 flex flex-col justify-between gap-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-xl font-bold text-white">{exam.title}</h3>
                        <span className="font-mono text-xs text-blue-300 tabular-nums">
                          {exam.attemptsUsed} / {exam.maxAttempts} attempts
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span>{exam.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{exam.questionCount} questions</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {exam.durationMinutes} min
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Pass {exam.passPercentage}%</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={limitReached}
                      onClick={() => handleStartExam(exam.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold py-3 px-5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" />
                      {limitReached ? 'Max Attempts Reached' : 'Start Exam'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Attempt History */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-white">Your Exam History &amp; Previous Scores</h2>
            {attempts.length > 0 && (
              <span className="text-xs font-mono text-blue-300 tabular-nums">
                {attempts.length} attempt{attempts.length === 1 ? '' : 's'} · Avg{' '}
                {Math.round(attempts.reduce((s, a) => s + a.scorePercentage, 0) / attempts.length)}%
              </span>
            )}
          </div>

          <div className="rounded-2xl bg-[#0b1222] border border-slate-800/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#0e172c] text-slate-300 border-b border-slate-800">
                  <tr>
                    <th className="py-3.5 px-5 font-semibold">Exam</th>
                    <th className="py-3.5 px-5 font-semibold">Attempt</th>
                    <th className="py-3.5 px-5 font-semibold">Score Accuracy</th>
                    <th className="py-3.5 px-5 font-semibold">Status</th>
                    <th className="py-3.5 px-5 font-semibold">Violations</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {attempts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        You have not completed any exams yet.
                      </td>
                    </tr>
                  ) : (
                    attempts.map((a) => (
                      <tr key={a.id} className="hover:bg-[#10192e]">
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-white">{a.examTitle}</div>
                          {a.autoSubmittedReason && (
                            <div className="text-[11px] text-rose-400 mt-0.5">
                              {a.autoSubmittedReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-slate-300">
                          {a.attemptNumber} OF {a.maxAttempts}
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums font-bold text-white">
                          {a.scorePercentage}% ({a.correctCount}/{a.totalQuestions})
                        </td>
                        <td className="py-3.5 px-5">
                          <span
                            className={`text-xs font-bold ${
                              a.passed ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {a.passed ? '✓ PASSED' : '✕ FAILED'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-slate-300">
                          {a.violations.length}
                        </td>
                        <td className="py-3.5 px-5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => handleOpenAttemptView(a, 'result')}
                            className="rounded-lg bg-[#18233c] hover:bg-[#233254] text-slate-200 text-xs font-semibold px-3 py-1.5 cursor-pointer whitespace-nowrap"
                          >
                            Result Card
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAttemptView(a, 'review')}
                            className="rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold px-3 py-1.5 cursor-pointer whitespace-nowrap"
                          >
                            View Review
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
