import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardPlus,
  Edit3,
  LayoutDashboard,
  LogOut,
  Menu,
  Presentation,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { Difficulty, Exam, ExamAttempt, OptionKey, PublicUser, Question } from '../types';

type FacultyTab = 'dashboard' | 'questions' | 'create-exam' | 'ai-evaluation';

interface FacultyOverview {
  stats: {
    questionCount: number;
    examCount: number;
    attemptCount: number;
    avgScore: number;
  };
  recentAttempts: ExamAttempt[];
}

interface FacultyExamRow extends Exam {
  questionCount: number;
  attemptCount: number;
}

interface FacultyPanelProps {
  user: PublicUser;
  onLogout: () => void;
}

export function FacultyPanel({ user, onLogout }: FacultyPanelProps) {
  const [activeTab, setActiveTab] = useState<FacultyTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<FacultyOverview | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [exams, setExams] = useState<FacultyExamRow[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);

  // Question Bank form
  const [qText, setQText] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctOption, setCorrectOption] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('Easy');
  const [qSuccess, setQSuccess] = useState<string | null>(null);
  const [qError, setQError] = useState<string | null>(null);
  const [filterDiff, setFilterDiff] = useState<'All' | Difficulty>('All');

  // Inline Edit Question state
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [editQText, setEditQText] = useState('');
  const [editOptionA, setEditOptionA] = useState('');
  const [editOptionB, setEditOptionB] = useState('');
  const [editOptionC, setEditOptionC] = useState('');
  const [editOptionD, setEditOptionD] = useState('');
  const [editCorrectOpt, setEditCorrectOpt] = useState<OptionKey>('A');
  const [editDiff, setEditDiff] = useState<Difficulty>('Easy');

  // AI Question Generator
  const [aiTopic, setAiTopic] = useState('Java Collections & OOP');
  const [aiDiff, setAiDiff] = useState<Difficulty>('Medium');
  const [aiCount, setAiCount] = useState(3);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiGenError, setAiGenError] = useState<string | null>(null);

  // Create Exam form
  const [examTitle, setExamTitle] = useState('');
  const [examSubject, setExamSubject] = useState('Java Programming');
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [passPercentage, setPassPercentage] = useState(50);
  const [maxAttempts, setMaxAttempts] = useState(10);
  const [proctoringEnabled, setProctoringEnabled] = useState(true);
  const [selectedQIds, setSelectedQIds] = useState<number[]>([]);
  const [examMsg, setExamMsg] = useState<string | null>(null);
  const [examErr, setExamErr] = useState<string | null>(null);

  // Inline Edit Exam state
  const [editingExam, setEditingExam] = useState<FacultyExamRow | null>(null);
  const [editExamTitle, setEditExamTitle] = useState('');
  const [editExamSubject, setEditExamSubject] = useState('');
  const [editExamDuration, setEditExamDuration] = useState(10);
  const [editExamPass, setEditExamPass] = useState(50);

  // AI Evaluation state
  const [evaluatingId, setEvaluatingId] = useState<number | null>(null);
  const [selectedAttempt, setSelectedAttempt] = useState<ExamAttempt | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);

  const refreshAll = useCallback(async (logResultsView = false) => {
    const [ov, qs, ex, att] = await Promise.all([
      api.get<FacultyOverview>('/api/faculty/overview'),
      api.get<{ questions: Question[] }>('/api/faculty/questions'),
      api.get<{ exams: FacultyExamRow[] }>('/api/faculty/exams'),
      api.get<{ attempts: ExamAttempt[] }>(
        `/api/faculty/attempts${logResultsView ? '?log=1' : ''}`
      ),
    ]);
    setOverview(ov);
    setQuestions(qs.questions);
    setExams(ex.exams);
    setAttempts(att.attempts);
  }, []);

  useEffect(() => {
    void refreshAll(false);
  }, [refreshAll]);

  function openTab(tab: FacultyTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (tab === 'ai-evaluation') {
      void api
        .get<{ attempts: ExamAttempt[] }>('/api/faculty/attempts?log=1')
        .then((res) => setAttempts(res.attempts))
        .catch(() => undefined);
    }
  }

  async function handleAddQuestion(e: FormEvent) {
    e.preventDefault();
    setQSuccess(null);
    setQError(null);
    try {
      const normalizedOpt = correctOption.trim().toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(normalizedOpt)) {
        setQError('Correct Option must be A, B, C, or D.');
        return;
      }
      await api.post('/api/faculty/questions', {
        question: qText,
        optionA,
        optionB,
        optionC,
        optionD,
        correctOption: normalizedOpt as OptionKey,
        difficulty,
        subject: examSubject || 'General',
      });
      setQText('');
      setOptionA('');
      setOptionB('');
      setOptionC('');
      setOptionD('');
      setCorrectOption('');
      setDifficulty('Easy');
      setQSuccess('Question added to your bank.');
      await refreshAll(false);
    } catch (err) {
      setQError(err instanceof Error ? err.message : 'Failed to add question.');
    }
  }

  function startEditQuestion(q: Question) {
    setEditingQ(q);
    setEditQText(q.question);
    setEditOptionA(q.optionA);
    setEditOptionB(q.optionB);
    setEditOptionC(q.optionC);
    setEditOptionD(q.optionD);
    setEditCorrectOpt(q.correctOption);
    setEditDiff(q.difficulty);
    setQError(null);
    setQSuccess(null);
  }

  async function handleSaveEditQuestion(e: FormEvent) {
    e.preventDefault();
    if (!editingQ) return;
    setQError(null);
    setQSuccess(null);
    try {
      await api.patch(`/api/faculty/questions/${editingQ.id}`, {
        question: editQText,
        optionA: editOptionA,
        optionB: editOptionB,
        optionC: editOptionC,
        optionD: editOptionD,
        correctOption: editCorrectOpt,
        difficulty: editDiff,
      });
      setEditingQ(null);
      setQSuccess('Question updated successfully.');
      await refreshAll(false);
    } catch (err) {
      setQError(err instanceof Error ? err.message : 'Failed to update question.');
    }
  }

  async function handleGenerateAiQuestions(e: FormEvent) {
    e.preventDefault();
    setAiGenError(null);
    setAiGenerating(true);
    try {
      const res = await api.post<{ questions: Question[] }>('/api/ai/generate-questions', {
        topic: aiTopic,
        difficulty: aiDiff,
        count: aiCount,
      });
      setQSuccess(`Generated ${res.questions.length} AI questions on "${aiTopic}".`);
      await refreshAll(false);
    } catch (err) {
      setAiGenError(err instanceof Error ? err.message : 'Failed to generate AI questions.');
    } finally {
      setAiGenerating(false);
    }
  }

  async function handleDeleteQuestion(id: number) {
    await api.del(`/api/faculty/questions/${id}`);
    setSelectedQIds((prev) => prev.filter((qId) => qId !== id));
    await refreshAll(false);
  }

  async function handleCreateExam(e: FormEvent) {
    e.preventDefault();
    setExamMsg(null);
    setExamErr(null);
    try {
      await api.post('/api/faculty/exams', {
        title: examTitle,
        subject: examSubject,
        durationMinutes,
        passPercentage,
        maxAttempts,
        proctoringEnabled,
        questionIds: selectedQIds,
      });
      setExamTitle('');
      setSelectedQIds([]);
      setExamMsg('Exam created and published to students.');
      await refreshAll(false);
    } catch (err) {
      setExamErr(err instanceof Error ? err.message : 'Failed to create exam.');
    }
  }

  function startEditExam(ex: FacultyExamRow) {
    setEditingExam(ex);
    setEditExamTitle(ex.title);
    setEditExamSubject(ex.subject);
    setEditExamDuration(ex.durationMinutes);
    setEditExamPass(ex.passPercentage);
    setExamErr(null);
    setExamMsg(null);
  }

  async function handleSaveEditExam(e: FormEvent) {
    e.preventDefault();
    if (!editingExam) return;
    try {
      await api.patch(`/api/faculty/exams/${editingExam.id}`, {
        title: editExamTitle,
        subject: editExamSubject,
        durationMinutes: editExamDuration,
        passPercentage: editExamPass,
      });
      setEditingExam(null);
      setExamMsg('Exam details updated.');
      await refreshAll(false);
    } catch (err) {
      setExamErr(err instanceof Error ? err.message : 'Failed to update exam details.');
    }
  }

  async function handleTogglePublishExam(ex: FacultyExamRow) {
    await api.patch(`/api/faculty/exams/${ex.id}`, { active: !ex.active });
    setExamMsg(ex.active ? `Paused "${ex.title}".` : `Published "${ex.title}" to students.`);
    await refreshAll(false);
  }

  async function handleDeleteExam(id: number) {
    await api.del(`/api/faculty/exams/${id}`);
    await refreshAll(false);
  }

  async function handleRunAiEvaluation(attempt: ExamAttempt) {
    setEvalError(null);
    setEvaluatingId(attempt.id);
    try {
      const res = await api.post<{ attempt: ExamAttempt }>('/api/ai/evaluate-attempt', {
        attemptId: attempt.id,
      });
      setSelectedAttempt(res.attempt);
      await refreshAll(false);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'AI evaluation failed.');
    } finally {
      setEvaluatingId(null);
    }
  }

  const filteredQuestions =
    filterDiff === 'All' ? questions : questions.filter((q) => q.difficulty === filterDiff);

  const navItems: { id: FacultyTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'questions', label: 'Question Bank', icon: BookOpen },
    { id: 'create-exam', label: 'Create Exam', icon: ClipboardPlus },
    { id: 'ai-evaluation', label: 'AI Evaluation', icon: BrainCircuit },
  ];

  return (
    <div className="min-h-screen flex bg-[#f4f6f9] text-slate-900">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 h-14 bg-[#0f172a] text-white flex items-center justify-between px-4 border-b border-slate-800">
        <span className="font-bold text-lg">Faculty Panel</span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="p-2 rounded-lg hover:bg-slate-800"
          aria-label="Toggle navigation"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Left Dark Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-20 w-64 bg-[#0f172a] text-slate-200 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-6">
          <div className="mb-8 pt-10 lg:pt-0">
            <div className="flex items-center gap-2.5 justify-center lg:justify-start">
              <h2 className="text-[22px] font-bold text-white tracking-tight">Faculty Panel</h2>
              <Presentation className="w-5 h-5 text-amber-400 shrink-0" />
            </div>
            <div className="mt-2 rounded-lg bg-slate-800/70 border border-slate-700/70 px-3 py-2 text-xs">
              <div className="font-semibold text-white truncate">{user.fullName}</div>
              <div className="font-mono text-blue-300 mt-0.5">{user.memberCode}</div>
              <div className="text-slate-400 truncate mt-0.5">{user.department}</div>
            </div>
          </div>

          <nav className="space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#2563eb] text-white'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-rose-950/60 hover:text-rose-200 transition-colors cursor-pointer whitespace-nowrap mt-4"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pt-20 lg:pt-6 pb-12 px-5 sm:px-8 lg:px-10">
        <div className="max-w-6xl mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 text-xs text-slate-600">
          <div>
            Verified Faculty: <strong className="text-slate-900">{user.fullName}</strong>
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="font-mono font-semibold text-blue-700">{user.memberCode}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>{user.department}</span>
          </div>
          <span>Isolated to your authored questions, exams &amp; submissions</span>
        </div>

        {activeTab === 'dashboard' && (
          <div className="max-w-6xl space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">
                  Welcome, {user.fullName}
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Faculty ID: <span className="font-mono font-semibold text-blue-700">{user.memberCode}</span> · Department:{' '}
                  <span className="font-medium text-slate-700">{user.department}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => openTab('questions')}
                className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Manage Question Bank
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="text-sm font-medium text-slate-500">Your Question Bank</div>
                <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                  {overview?.stats.questionCount ?? questions.length}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="text-sm font-medium text-slate-500">Your Published Exams</div>
                <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                  {overview?.stats.examCount ?? exams.length}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="text-sm font-medium text-slate-500">Student Attempts</div>
                <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                  {overview?.stats.attemptCount ?? attempts.length}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="text-sm font-medium text-slate-500">Avg Score Accuracy</div>
                <div className="mt-2 text-3xl font-bold text-blue-600 tabular-nums">
                  {overview?.stats.avgScore ?? 0}%
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Student Attempts &amp; Scores ({attempts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => openTab('ai-evaluation')}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  Open AI Evaluation →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-3 font-semibold">Student</th>
                      <th className="px-6 py-3 font-semibold">Exam</th>
                      <th className="px-6 py-3 font-semibold">Attempt</th>
                      <th className="px-6 py-3 font-semibold">Score</th>
                      <th className="px-6 py-3 font-semibold">Result</th>
                      <th className="px-6 py-3 font-semibold">Violations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attempts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-6 text-center text-slate-500">
                          No student submissions yet for your exams.
                        </td>
                      </tr>
                    ) : (
                      attempts.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="px-6 py-3.5 font-medium text-slate-900">{a.studentUsername}</td>
                          <td className="px-6 py-3.5 text-slate-700">
                            <div>{a.examTitle}</div>
                            {a.autoSubmittedReason && (
                              <div className="text-[11px] text-rose-600">{a.autoSubmittedReason}</div>
                            )}
                          </td>
                          <td className="px-6 py-3.5 font-mono tabular-nums text-slate-600">
                            {a.attemptNumber} / {a.maxAttempts}
                          </td>
                          <td className="px-6 py-3.5 font-mono tabular-nums font-semibold">
                            {a.scorePercentage}% ({a.correctCount}/{a.totalQuestions})
                          </td>
                          <td className="px-6 py-3.5">
                            <span
                              className={`text-xs font-semibold ${
                                a.passed ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {a.passed ? '✓ PASSED' : '✕ FAILED'}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 font-mono tabular-nums text-slate-600">
                            {a.violations.length}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'questions' && (
          <div className="max-w-6xl space-y-5">
            <div className="flex items-center gap-3">
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">Question Bank</h1>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
                <BookOpen className="w-5 h-5" />
              </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">Add Question</h2>

              {qSuccess && (
                <div className="mb-3 rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-sm font-medium text-emerald-700 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{qSuccess}</span>
                </div>
              )}
              {qError && (
                <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2 text-sm font-medium text-rose-700">
                  {qError}
                </div>
              )}

              <form onSubmit={handleAddQuestion} className="space-y-3">
                <input
                  type="text"
                  placeholder="Question"
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Option A"
                  value={optionA}
                  onChange={(e) => setOptionA(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Option B"
                  value={optionB}
                  onChange={(e) => setOptionB(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Option C"
                  value={optionC}
                  onChange={(e) => setOptionC(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Option D"
                  value={optionD}
                  onChange={(e) => setOptionD(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Correct Option (A/B/C/D)"
                  value={correctOption}
                  onChange={(e) => setCorrectOption(e.target.value)}
                  maxLength={1}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none uppercase"
                  required
                />
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Add Question
                </button>
              </form>
            </div>

            {/* AI Question Generator Bar */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">AI Question Generator</h2>
              </div>
              {aiGenError && (
                <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {aiGenError}
                </div>
              )}
              <form onSubmit={handleGenerateAiQuestions} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="text"
                  placeholder="Enter topic (e.g. Java Streams, DBMS Normalization)"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  className="sm:col-span-6 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  required
                />
                <select
                  value={aiDiff}
                  onChange={(e) => setAiDiff(e.target.value as Difficulty)}
                  className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <select
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value))}
                  className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value={2}>2 Qs</option>
                  <option value={3}>3 Qs</option>
                  <option value={5}>5 Qs</option>
                </select>
                <button
                  type="submit"
                  disabled={aiGenerating}
                  className="sm:col-span-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold py-2 px-3 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {aiGenerating ? 'Generating...' : 'Generate AI'}
                </button>
              </form>
            </div>

            {/* Filter Card */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
              <h2 className="text-base font-bold text-slate-900 mb-2">Filter</h2>
              <div className="flex items-center gap-2 text-sm">
                {(['All', 'Easy', 'Medium', 'Hard'] as const).map((level, idx) => (
                  <span key={level} className="inline-flex items-center gap-2">
                    {idx > 0 && <span className="text-slate-300">|</span>}
                    <button
                      type="button"
                      onClick={() => setFilterDiff(level)}
                      className={`cursor-pointer transition-colors ${
                        filterDiff === level
                          ? 'text-blue-700 font-bold underline underline-offset-4'
                          : 'text-indigo-700 hover:text-blue-600 underline underline-offset-4'
                      }`}
                    >
                      {level}
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Inline Edit Question Card */}
            {editingQ && (
              <div className="bg-white rounded-xl border-2 border-blue-500 shadow-sm p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-slate-900">
                    Update Question #{editingQ.id}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingQ(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <form onSubmit={handleSaveEditQuestion} className="space-y-3">
                  <input
                    type="text"
                    value={editQText}
                    onChange={(e) => setEditQText(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={editOptionA}
                      onChange={(e) => setEditOptionA(e.target.value)}
                      placeholder="Option A"
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      required
                    />
                    <input
                      type="text"
                      value={editOptionB}
                      onChange={(e) => setEditOptionB(e.target.value)}
                      placeholder="Option B"
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      required
                    />
                    <input
                      type="text"
                      value={editOptionC}
                      onChange={(e) => setEditOptionC(e.target.value)}
                      placeholder="Option C"
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      required
                    />
                    <input
                      type="text"
                      value={editOptionD}
                      onChange={(e) => setEditOptionD(e.target.value)}
                      placeholder="Option D"
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={editCorrectOpt}
                      onChange={(e) => setEditCorrectOpt(e.target.value as OptionKey)}
                      className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="A">Correct: A</option>
                      <option value="B">Correct: B</option>
                      <option value="C">Correct: C</option>
                      <option value="D">Correct: D</option>
                    </select>
                    <select
                      value={editDiff}
                      onChange={(e) => setEditDiff(e.target.value as Difficulty)}
                      className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="rounded-md bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold py-2 px-5 cursor-pointer"
                  >
                    Save Question Changes
                  </button>
                </form>
              </div>
            )}

            {/* Questions List Card */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900">Your Questions</h2>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {filteredQuestions.length} total
                </span>
              </div>

              {filteredQuestions.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  No questions match the selected filter.
                </p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {filteredQuestions.map((q) => (
                    <div key={q.id} className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <p className="font-bold text-slate-900 text-[15px]">{q.question}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-slate-700">
                          <span className={q.correctOption === 'A' ? 'font-semibold text-emerald-700' : ''}>
                            A) {q.optionA}
                          </span>
                          <span className={q.correctOption === 'B' ? 'font-semibold text-emerald-700' : ''}>
                            B) {q.optionB}
                          </span>
                          <span className={q.correctOption === 'C' ? 'font-semibold text-emerald-700' : ''}>
                            C) {q.optionC}
                          </span>
                          <span className={q.correctOption === 'D' ? 'font-semibold text-emerald-700' : ''}>
                            D) {q.optionD}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 pt-0.5">
                          <span>Correct: {q.correctOption}</span>
                          <span aria-hidden="true">·</span>
                          <span>{q.difficulty}</span>
                          <span aria-hidden="true">·</span>
                          <span>{q.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>Added by {q.createdBy}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditQuestion(q)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'create-exam' && (
          <div className="max-w-5xl space-y-6">
            <div>
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">Create Exam</h1>
              <p className="text-sm text-slate-500 mt-1">
                Configure exam duration, passing criteria, AI proctoring, and select questions from your bank.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
              {examMsg && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
                  {examMsg}
                </div>
              )}
              {examErr && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-medium text-rose-700">
                  {examErr}
                </div>
              )}

              <form onSubmit={handleCreateExam} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Exam Title</label>
                    <input
                      type="text"
                      placeholder="e.g. Java Mock exam"
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
                    <input
                      type="text"
                      value={examSubject}
                      onChange={(e) => setExamSubject(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Duration (minutes)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Pass Percentage (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={passPercentage}
                      onChange={(e) => setPassPercentage(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Max Attempts</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={proctoringEnabled}
                    onChange={(e) => setProctoringEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Enable AI Camera Proctoring & Violation Detection
                </label>

                <div className="pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-slate-900">
                      Select Questions ({selectedQIds.length} selected)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedQIds(
                          selectedQIds.length === questions.length ? [] : questions.map((q) => q.id)
                        )
                      }
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      {selectedQIds.length === questions.length ? 'Clear Selection' : 'Select All Questions'}
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {questions.map((q) => {
                      const checked = selectedQIds.includes(q.id);
                      return (
                        <label
                          key={q.id}
                          className="flex items-start gap-3 p-3 hover:bg-slate-50 cursor-pointer text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedQIds((prev) =>
                                checked ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                              )
                            }
                            className="mt-1 rounded border-slate-300 text-blue-600"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">{q.question}</p>
                            <p className="text-xs text-slate-500">
                              {q.difficulty} · Correct: {q.correctOption}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  className="rounded-md bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold py-2.5 px-6 cursor-pointer whitespace-nowrap"
                >
                  Publish Exam
                </button>
              </form>
            </div>

            {editingExam && (
              <div className="bg-white rounded-xl border-2 border-blue-500 p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-slate-900">
                    Update Exam Details · {editingExam.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingExam(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <form onSubmit={handleSaveEditExam} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    value={editExamTitle}
                    onChange={(e) => setEditExamTitle(e.target.value)}
                    placeholder="Title"
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                  <input
                    type="text"
                    value={editExamSubject}
                    onChange={(e) => setEditExamSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={editExamDuration}
                    onChange={(e) => setEditExamDuration(Number(e.target.value))}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={editExamPass}
                      onChange={(e) => setEditExamPass(Number(e.target.value))}
                      className="w-24 rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="flex-1 rounded-md bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold py-2.5 px-4 cursor-pointer whitespace-nowrap"
                    >
                      Save
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900">Your Published Exams</h2>
              </div>
              <div className="divide-y divide-slate-200">
                {exams.map((ex) => (
                  <div key={ex.id} className="px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-slate-900">{ex.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {ex.subject} · {ex.questionCount} questions · {ex.durationMinutes} min · Pass{' '}
                        {ex.passPercentage}% · {ex.attemptCount} attempts · Created by {ex.createdBy}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleTogglePublishExam(ex)}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-md border cursor-pointer ${
                          ex.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {ex.active ? 'Published' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditExam(ex)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExam(ex.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'ai-evaluation' && (
          <div className="max-w-6xl space-y-6">
            <div>
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">AI Evaluation</h1>
              <p className="text-sm text-slate-500 mt-1">
                Generate automated Gemini diagnostic reports and proctoring integrity reviews for student submissions.
              </p>
            </div>

            {evalError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                {evalError}
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#0f172a] text-white">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Student</th>
                      <th className="py-3 px-5 font-semibold">Exam</th>
                      <th className="py-3 px-5 font-semibold">Attempt</th>
                      <th className="py-3 px-5 font-semibold">Accuracy</th>
                      <th className="py-3 px-5 font-semibold">Violations</th>
                      <th className="py-3 px-5 font-semibold text-right">AI Evaluation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {attempts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No student attempts available to evaluate.
                        </td>
                      </tr>
                    ) : (
                      attempts.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-5 font-semibold text-slate-900">{a.studentUsername}</td>
                          <td className="py-3.5 px-5 text-slate-700">{a.examTitle}</td>
                          <td className="py-3.5 px-5 font-mono tabular-nums text-slate-600">
                            {a.attemptNumber} of {a.maxAttempts}
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`font-mono tabular-nums font-bold ${
                                a.passed ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {a.scorePercentage}% ({a.correctCount}/{a.totalQuestions})
                            </span>
                          </td>
                          <td className="py-3.5 px-5 font-mono tabular-nums text-slate-700">
                            {a.violations.length === 0
                              ? '0 (Clean)'
                              : `${a.violations.length} alert(s)`}
                          </td>
                          <td className="py-3.5 px-5 text-right space-x-2">
                            {a.aiEvaluation && (
                              <button
                                type="button"
                                onClick={() => setSelectedAttempt(a)}
                                className="px-3 py-1.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                View Report
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={evaluatingId === a.id}
                              onClick={() => handleRunAiEvaluation(a)}
                              className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                            >
                              {evaluatingId === a.id
                                ? 'Evaluating...'
                                : a.aiEvaluation
                                ? 'Re-evaluate AI'
                                : 'Run AI Evaluation'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedAttempt?.aiEvaluation && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      AI Evaluation Report · {selectedAttempt.studentUsername} ({selectedAttempt.examTitle})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Score: {selectedAttempt.scorePercentage}% · Proctoring Alerts:{' '}
                      {selectedAttempt.violations.length}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAttempt(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <p className="text-sm text-slate-800 leading-relaxed">
                  {selectedAttempt.aiEvaluation.overallVerdict}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-4">
                    <h3 className="text-xs font-bold text-emerald-800 mb-2">Strengths</h3>
                    <ul className="space-y-1 text-xs text-emerald-900 list-disc pl-4">
                      {selectedAttempt.aiEvaluation.strengths.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg bg-amber-50/70 border border-amber-200 p-4">
                    <h3 className="text-xs font-bold text-amber-800 mb-2">Weak Areas</h3>
                    <ul className="space-y-1 text-xs text-amber-900 list-disc pl-4">
                      {selectedAttempt.aiEvaluation.weakAreas.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg bg-blue-50/70 border border-blue-200 p-4">
                    <h3 className="text-xs font-bold text-blue-800 mb-2">Study Recommendations</h3>
                    <ul className="space-y-1 text-xs text-blue-900 list-disc pl-4">
                      {selectedAttempt.aiEvaluation.studyRecommendations.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
