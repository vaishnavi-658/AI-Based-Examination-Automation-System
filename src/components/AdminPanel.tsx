import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  CheckSquare,
  ClipboardList,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  ActiveSessionInfo,
  Exam,
  ExamAttempt,
  FacultyActivityLogRow,
  FacultyLoginHistoryRow,
  PublicUser,
  StudentActivityLogRow,
  StudentLoginHistoryRow,
} from '../types';

type AdminTab =
  | 'dashboard'
  | 'faculty'
  | 'students'
  | 'exams'
  | 'faculty-tracking'
  | 'student-tracking';

interface AdminOverview {
  stats: {
    facultyCount: number;
    studentCount: number;
    examCount: number;
    attemptCount: number;
    violationCount: number;
  };
  activeSessions: ActiveSessionInfo[];
  recentAttempts: ExamAttempt[];
}

interface AdminExamRow extends Exam {
  questionCount: number;
  attemptCount: number;
}

interface AdminTrackingResponse {
  facultyLogins: FacultyLoginHistoryRow[];
  facultyActivities: FacultyActivityLogRow[];
  studentLogins: StudentLoginHistoryRow[];
  studentActivities: StudentActivityLogRow[];
  studentSubmissions: ExamAttempt[];
}

interface AdminPanelProps {
  user: PublicUser;
  onLogout: () => void;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

export function AdminPanel({ user, onLogout }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('faculty');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [facultyList, setFacultyList] = useState<PublicUser[]>([]);
  const [studentList, setStudentList] = useState<PublicUser[]>([]);
  const [exams, setExams] = useState<AdminExamRow[]>([]);

  // Tracking states
  const [tracking, setTracking] = useState<AdminTrackingResponse | null>(null);
  const [filterFacultyId, setFilterFacultyId] = useState<string>('');
  const [filterFacultyDate, setFilterFacultyDate] = useState<string>('');
  const [filterStudentId, setFilterStudentId] = useState<string>('');
  const [filterStudentDate, setFilterStudentDate] = useState<string>('');
  const [trackingLoading, setTrackingLoading] = useState(false);

  // Add Faculty form
  const [newFacultyUser, setNewFacultyUser] = useState('');
  const [newFacultyFullName, setNewFacultyFullName] = useState('');
  const [newFacultyCode, setNewFacultyCode] = useState('');
  const [newFacultyDept, setNewFacultyDept] = useState('Computer Science & Engineering');
  const [newFacultyPass, setNewFacultyPass] = useState('');
  const [facultyMsg, setFacultyMsg] = useState<string | null>(null);
  const [facultyErr, setFacultyErr] = useState<string | null>(null);

  // Add Student form
  const [newStudentUser, setNewStudentUser] = useState('');
  const [newStudentFullName, setNewStudentFullName] = useState('');
  const [newStudentCode, setNewStudentCode] = useState('');
  const [newStudentDept, setNewStudentDept] = useState('Computer Science & Engineering');
  const [newStudentPass, setNewStudentPass] = useState('');
  const [studentMsg, setStudentMsg] = useState<string | null>(null);
  const [studentErr, setStudentErr] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);

  const fetchTracking = useCallback(
    async (opts?: { facultyId?: string; studentId?: string; date?: string }) => {
      setTrackingLoading(true);
      try {
        const params = new URLSearchParams();
        if (opts?.facultyId) params.set('facultyId', opts.facultyId);
        if (opts?.studentId) params.set('studentId', opts.studentId);
        if (opts?.date) params.set('date', opts.date);
        const query = params.toString();
        const data = await api.get<AdminTrackingResponse>(
          `/api/admin/tracking${query ? `?${query}` : ''}`
        );
        setTracking(data);
      } finally {
        setTrackingLoading(false);
      }
    },
    []
  );

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, fac, stu, ex] = await Promise.all([
        api.get<AdminOverview>('/api/admin/overview'),
        api.get<{ users: PublicUser[] }>('/api/admin/users?role=faculty'),
        api.get<{ users: PublicUser[] }>('/api/admin/users?role=student'),
        api.get<{ exams: AdminExamRow[] }>('/api/admin/exams'),
      ]);
      setOverview(ov);
      setFacultyList(fac.users);
      setStudentList(stu.users);
      setExams(ex.exams);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (activeTab === 'faculty-tracking') {
      void fetchTracking({ facultyId: filterFacultyId, date: filterFacultyDate });
    } else if (activeTab === 'student-tracking') {
      void fetchTracking({ studentId: filterStudentId, date: filterStudentDate });
    }
  }, [
    activeTab,
    filterFacultyId,
    filterFacultyDate,
    filterStudentId,
    filterStudentDate,
    fetchTracking,
  ]);

  async function handleAddFaculty(e: FormEvent) {
    e.preventDefault();
    setFacultyMsg(null);
    setFacultyErr(null);
    try {
      await api.post('/api/admin/users', {
        username: newFacultyUser,
        fullName: newFacultyFullName || newFacultyUser,
        memberCode: newFacultyCode || undefined,
        department: newFacultyDept || 'Computer Science & Engineering',
        password: newFacultyPass,
        role: 'faculty',
      });
      setNewFacultyUser('');
      setNewFacultyFullName('');
      setNewFacultyCode('');
      setNewFacultyPass('');
      setFacultyMsg('Faculty Added Successfully');
      await refreshAll();
    } catch (err) {
      setFacultyErr(err instanceof Error ? err.message : 'Failed to add faculty.');
    }
  }

  async function handleAddStudent(e: FormEvent) {
    e.preventDefault();
    setStudentMsg(null);
    setStudentErr(null);
    try {
      await api.post('/api/admin/users', {
        username: newStudentUser,
        fullName: newStudentFullName || newStudentUser,
        memberCode: newStudentCode || undefined,
        department: newStudentDept || 'Computer Science & Engineering',
        password: newStudentPass,
        role: 'student',
      });
      setNewStudentUser('');
      setNewStudentFullName('');
      setNewStudentCode('');
      setNewStudentPass('');
      setStudentMsg('Student Added Successfully');
      await refreshAll();
    } catch (err) {
      setStudentErr(err instanceof Error ? err.message : 'Failed to add student.');
    }
  }

  async function handleDeleteUser(id: number) {
    await api.del(`/api/admin/users/${id}`);
    await refreshAll();
  }

  async function handleToggleExam(exam: AdminExamRow) {
    await api.patch(`/api/admin/exams/${exam.id}`, { active: !exam.active });
    await refreshAll();
  }

  async function handleDeleteExam(id: number) {
    await api.del(`/api/admin/exams/${id}`);
    await refreshAll();
  }

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'faculty', label: 'Manage Faculty', icon: UserCheck },
    { id: 'students', label: 'Manage Students', icon: GraduationCap },
    { id: 'exams', label: 'Manage Exams', icon: ClipboardList },
    { id: 'faculty-tracking', label: 'Faculty Activity', icon: Activity },
    { id: 'student-tracking', label: 'Student Activity', icon: History },
  ];

  return (
    <div className="min-h-screen flex bg-[#f4f6f9] text-slate-900">
      {/* Mobile Header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 h-14 bg-[#0f172a] text-white flex items-center justify-between px-4 border-b border-slate-800">
        <span className="font-bold text-lg">Admin Panel</span>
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
            <h2 className="text-[22px] font-bold text-white tracking-tight text-center lg:text-left">
              Admin Panel
            </h2>
            <p className="text-xs text-slate-400 mt-1 text-center lg:text-left">
              Signed in as <span className="text-slate-200 font-medium">{user.fullName}</span>
            </p>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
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
            Logged in as <strong className="text-slate-900">{user.fullName}</strong>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>Admin Module</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="font-mono tabular-nums">{user.memberCode}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void refreshAll();
              if (activeTab === 'faculty-tracking') {
                void fetchTracking({ facultyId: filterFacultyId, date: filterFacultyDate });
              } else if (activeTab === 'student-tracking') {
                void fetchTracking({ studentId: filterStudentId, date: filterStudentDate });
              }
            }}
            className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            Refresh Data
          </button>
        </div>

        {activeTab === 'dashboard' && (
          <div className="max-w-6xl space-y-6">
            <div>
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">Admin Dashboard</h1>
              <p className="text-sm text-slate-500 mt-1">
                System-wide overview across faculty accounts, student enrollments, exams, and verified login tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
                  <span>Faculty Members</span>
                  <UserCheck className="w-4 h-4 text-blue-600" />
                </div>
                <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                  {overview?.stats.facultyCount ?? facultyList.length}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
                  <span>Enrolled Students</span>
                  <Users className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                  {overview?.stats.studentCount ?? studentList.length}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
                  <span>Configured Exams</span>
                  <ClipboardList className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                  {overview?.stats.examCount ?? exams.length}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
                  <span>Proctor Alerts Logged</span>
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                </div>
                <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
                  {overview?.stats.violationCount ?? 0}
                </div>
              </div>
            </div>

            {/* Active Logged-In Users Across Modules */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Active Logged-In Users</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Shows verified Admin, Faculty, and Student sessions currently active.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  {overview?.activeSessions.length ?? 0} online
                </span>
              </div>

              {!overview || overview.activeSessions.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  No active user sessions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-3 font-semibold">Member ID</th>
                        <th className="px-6 py-3 font-semibold">Name</th>
                        <th className="px-6 py-3 font-semibold">Department</th>
                        <th className="px-6 py-3 font-semibold">Module / Role</th>
                        <th className="px-6 py-3 font-semibold">Logged In</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.activeSessions.map((sess) => (
                        <tr key={sess.sessionId} className="hover:bg-slate-50/70">
                          <td className="px-6 py-3 font-mono tabular-nums text-slate-600">
                            {sess.memberCode}
                          </td>
                          <td className="px-6 py-3 font-semibold text-slate-900">{sess.fullName}</td>
                          <td className="px-6 py-3 text-slate-600">{sess.department}</td>
                          <td className="px-6 py-3 capitalize font-medium text-blue-700">
                            {sess.role} Panel
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-slate-500 tabular-nums">
                            {formatDateTime(sess.loggedInAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    All Student Attempts &amp; Scores
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {overview?.recentAttempts.length ?? 0} recorded exam submission(s)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('faculty-tracking')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-white hover:bg-slate-900 cursor-pointer whitespace-nowrap"
                  >
                    Faculty Activity Logs
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('student-tracking')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
                  >
                    Student Activity Logs
                  </button>
                </div>
              </div>

              {!overview || overview.recentAttempts.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No student exam submissions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-3 font-semibold">Student</th>
                        <th className="px-6 py-3 font-semibold">Exam</th>
                        <th className="px-6 py-3 font-semibold">Attempt</th>
                        <th className="px-6 py-3 font-semibold">Score</th>
                        <th className="px-6 py-3 font-semibold">Status</th>
                        <th className="px-6 py-3 font-semibold">Proctor Alerts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.recentAttempts.map((a) => (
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
                          <td className="px-6 py-3.5 font-mono tabular-nums font-semibold text-slate-900">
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
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'faculty' && (
          <div className="max-w-6xl space-y-6">
            <div className="flex items-center gap-3">
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">Manage Faculty</h1>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
                <UserCheck className="w-5 h-5" />
              </span>
            </div>

            <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-base font-bold text-slate-900 mb-3">Add Faculty</h2>

              {facultyMsg && (
                <div className="mb-3 flex items-center gap-2 text-sm font-medium text-[#16a34a]">
                  <span>{facultyMsg}</span>
                  <CheckSquare className="w-4 h-4 shrink-0" />
                </div>
              )}
              {facultyErr && (
                <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
                  {facultyErr}
                </div>
              )}

              <form onSubmit={handleAddFaculty} className="space-y-3">
                <input
                  type="text"
                  placeholder="Enter faculty username (login)"
                  value={newFacultyUser}
                  onChange={(e) => setNewFacultyUser(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Full Name (for Step-2 verification)"
                  value={newFacultyFullName}
                  onChange={(e) => setNewFacultyFullName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Faculty ID (e.g. FAC-1025)"
                    value={newFacultyCode}
                    onChange={(e) => setNewFacultyCode(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Department"
                    value={newFacultyDept}
                    onChange={(e) => setNewFacultyDept(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <input
                  type="password"
                  placeholder="Enter password"
                  value={newFacultyPass}
                  onChange={(e) => setNewFacultyPass(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Add Faculty
                </button>
              </form>
            </div>

            <div className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900">Faculty List</h2>

              <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#2563eb] text-white">
                      <tr>
                        <th className="py-3 px-4 font-semibold">ID</th>
                        <th className="py-3 px-4 font-semibold">Faculty ID</th>
                        <th className="py-3 px-4 font-semibold">Full Name</th>
                        <th className="py-3 px-4 font-semibold">Username</th>
                        <th className="py-3 px-4 font-semibold">Department</th>
                        <th className="py-3 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {loading && facultyList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            Loading faculty accounts...
                          </td>
                        </tr>
                      ) : facultyList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No faculty accounts created yet.
                          </td>
                        </tr>
                      ) : (
                        facultyList.map((f) => (
                          <tr key={f.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{f.id}</td>
                            <td className="py-3 px-4 font-mono font-semibold text-blue-700">
                              {f.memberCode}
                            </td>
                            <td className="py-3 px-4 text-slate-900 font-semibold">{f.fullName}</td>
                            <td className="py-3 px-4 text-slate-600">{f.username}</td>
                            <td className="py-3 px-4 text-slate-600">{f.department}</td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(f.id)}
                                className="text-red-600 hover:text-red-800 font-medium text-sm cursor-pointer hover:underline"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'students' && (
          <div className="max-w-6xl space-y-6">
            <div className="flex items-center gap-3">
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">Manage Students</h1>
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100">
                <GraduationCap className="w-5 h-5" />
              </span>
            </div>

            <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-base font-bold text-slate-900 mb-3">Add Student</h2>

              {studentMsg && (
                <div className="mb-3 flex items-center gap-2 text-sm font-medium text-[#16a34a]">
                  <span>{studentMsg}</span>
                  <CheckSquare className="w-4 h-4 shrink-0" />
                </div>
              )}
              {studentErr && (
                <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
                  {studentErr}
                </div>
              )}

              <form onSubmit={handleAddStudent} className="space-y-3">
                <input
                  type="text"
                  placeholder="Enter student username (login)"
                  value={newStudentUser}
                  onChange={(e) => setNewStudentUser(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Full Name (for Step-2 verification)"
                  value={newStudentFullName}
                  onChange={(e) => setNewStudentFullName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Roll Number (e.g. STU-2025)"
                    value={newStudentCode}
                    onChange={(e) => setNewStudentCode(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Department"
                    value={newStudentDept}
                    onChange={(e) => setNewStudentDept(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <input
                  type="password"
                  placeholder="Enter password"
                  value={newStudentPass}
                  onChange={(e) => setNewStudentPass(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-[#edf3ff] px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Add Student
                </button>
              </form>
            </div>

            <div className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900">Student List</h2>

              <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#16a34a] text-white">
                      <tr>
                        <th className="py-3 px-4 font-semibold">ID</th>
                        <th className="py-3 px-4 font-semibold">Roll Number</th>
                        <th className="py-3 px-4 font-semibold">Full Name</th>
                        <th className="py-3 px-4 font-semibold">Username</th>
                        <th className="py-3 px-4 font-semibold">Department</th>
                        <th className="py-3 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {loading && studentList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            Loading student accounts...
                          </td>
                        </tr>
                      ) : studentList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No student accounts created yet.
                          </td>
                        </tr>
                      ) : (
                        studentList.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{s.id}</td>
                            <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                              {s.memberCode}
                            </td>
                            <td className="py-3 px-4 text-slate-900 font-semibold">{s.fullName}</td>
                            <td className="py-3 px-4 text-slate-600">{s.username}</td>
                            <td className="py-3 px-4 text-slate-600">{s.department}</td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(s.id)}
                                className="text-red-600 hover:text-red-800 font-medium text-sm cursor-pointer hover:underline"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'exams' && (
          <div className="max-w-6xl space-y-6">
            <div>
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">Manage Exams</h1>
              <p className="text-sm text-slate-500 mt-1">
                Monitor published examinations, toggle availability for students, or remove outdated assessments.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#0f172a] text-white">
                    <tr>
                      <th className="py-3 px-5 font-semibold">ID</th>
                      <th className="py-3 px-5 font-semibold">Exam Title</th>
                      <th className="py-3 px-5 font-semibold">Subject</th>
                      <th className="py-3 px-5 font-semibold">Questions</th>
                      <th className="py-3 px-5 font-semibold">Duration</th>
                      <th className="py-3 px-5 font-semibold">Created By</th>
                      <th className="py-3 px-5 font-semibold">Status</th>
                      <th className="py-3 px-5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {exams.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          No exams available. Faculty members can publish exams from the Faculty Panel.
                        </td>
                      </tr>
                    ) : (
                      exams.map((exam) => (
                        <tr key={exam.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-5 font-mono tabular-nums text-slate-700">{exam.id}</td>
                          <td className="py-3.5 px-5 font-semibold text-slate-900">{exam.title}</td>
                          <td className="py-3.5 px-5 text-slate-600">{exam.subject}</td>
                          <td className="py-3.5 px-5 font-mono tabular-nums text-slate-700">
                            {exam.questionCount}
                          </td>
                          <td className="py-3.5 px-5 font-mono tabular-nums text-slate-700">
                            {exam.durationMinutes} min
                          </td>
                          <td className="py-3.5 px-5 text-slate-600">{exam.createdBy}</td>
                          <td className="py-3.5 px-5">
                            <button
                              type="button"
                              onClick={() => handleToggleExam(exam)}
                              className={`text-xs font-semibold px-2.5 py-1 rounded-md cursor-pointer ${
                                exam.active
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {exam.active ? 'Active' : 'Paused'}
                            </button>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteExam(exam.id)}
                              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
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

        {activeTab === 'faculty-tracking' && (
          <div className="max-w-6xl space-y-6">
            <div>
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">
                Faculty Activity Tracking
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Audit faculty login/logout sessions and actions across question bank and examination management.
              </p>
            </div>

            {/* Filters */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Filter by Faculty Member
                </label>
                <select
                  value={filterFacultyId}
                  onChange={(e) => setFilterFacultyId(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-w-[220px]"
                >
                  <option value="">All Faculty Members</option>
                  {facultyList
                    .filter((f) => f.username.toLowerCase() !== 'faculty')
                    .map((f) => (
                      <option key={f.id} value={String(f.id)}>
                        {f.fullName} ({f.memberCode})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Filter by Date
                </label>
                <input
                  type="date"
                  value={filterFacultyDate}
                  onChange={(e) => setFilterFacultyDate(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              {(filterFacultyId || filterFacultyDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterFacultyId('');
                    setFilterFacultyDate('');
                  }}
                  className="px-3 py-2 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              {trackingLoading && (
                <span className="text-xs text-slate-500 font-medium">Updating logs...</span>
              )}
            </div>

            {/* Table 1: Faculty Login & Logout History */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Faculty Login &amp; Logout History</h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {tracking?.facultyLogins.length ?? 0} record(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#0f172a] text-white">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Faculty Name</th>
                      <th className="py-3 px-5 font-semibold">Faculty ID</th>
                      <th className="py-3 px-5 font-semibold">Login Date &amp; Time</th>
                      <th className="py-3 px-5 font-semibold">Logout Date &amp; Time</th>
                      <th className="py-3 px-5 font-semibold">Login Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {!tracking || tracking.facultyLogins.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No faculty login history records match the current filter.
                        </td>
                      </tr>
                    ) : (
                      tracking.facultyLogins.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="py-3 px-5 font-semibold text-slate-900">{row.facultyName}</td>
                          <td className="py-3 px-5 font-mono text-blue-700 font-medium">
                            {row.facultyCode}
                          </td>
                          <td className="py-3 px-5 font-mono text-xs text-slate-600 tabular-nums">
                            {formatDateTime(row.loginAt)}
                          </td>
                          <td className="py-3 px-5 font-mono text-xs text-slate-600 tabular-nums">
                            {formatDateTime(row.logoutAt)}
                          </td>
                          <td className="py-3 px-5">
                            <span
                              className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${
                                row.loginStatus === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : row.loginStatus === 'Logged Out'
                                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {row.loginStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 2: Faculty Activity Logs */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Faculty Activity Audit Logs</h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {tracking?.facultyActivities.length ?? 0} event(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Faculty Name</th>
                      <th className="py-3 px-5 font-semibold">Faculty ID</th>
                      <th className="py-3 px-5 font-semibold">Activity</th>
                      <th className="py-3 px-5 font-semibold">Details</th>
                      <th className="py-3 px-5 font-semibold">Date &amp; Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {!tracking || tracking.facultyActivities.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No faculty activity logs match the current filter.
                        </td>
                      </tr>
                    ) : (
                      tracking.facultyActivities.map((act) => (
                        <tr key={act.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5 font-semibold text-slate-900">{act.facultyName}</td>
                          <td className="py-3 px-5 font-mono text-blue-700">{act.facultyCode}</td>
                          <td className="py-3 px-5">
                            <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                              {act.activityType}
                            </span>
                          </td>
                          <td className="py-3 px-5 text-slate-700">{act.description}</td>
                          <td className="py-3 px-5 font-mono text-xs text-slate-500 tabular-nums">
                            {formatDateTime(act.createdAt)}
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

        {activeTab === 'student-tracking' && (
          <div className="max-w-6xl space-y-6">
            <div>
              <h1 className="text-[28px] font-bold text-slate-900 tracking-tight">
                Student Activity Tracking
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Audit student logins, exam participation, answers, submissions, and AI-detected violations.
              </p>
            </div>

            {/* Filters */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Filter by Student
                </label>
                <select
                  value={filterStudentId}
                  onChange={(e) => setFilterStudentId(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none min-w-[220px]"
                >
                  <option value="">All Students</option>
                  {studentList
                    .filter((s) => s.username.toLowerCase() !== 'student')
                    .map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.fullName} ({s.memberCode})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Filter by Date
                </label>
                <input
                  type="date"
                  value={filterStudentDate}
                  onChange={(e) => setFilterStudentDate(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              {(filterStudentId || filterStudentDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterStudentId('');
                    setFilterStudentDate('');
                  }}
                  className="px-3 py-2 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              {trackingLoading && (
                <span className="text-xs text-slate-500 font-medium">Updating logs...</span>
              )}
            </div>

            {/* Table 1: Student Login & Logout History */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Student Login &amp; Logout History</h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {tracking?.studentLogins.length ?? 0} record(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#0f172a] text-white">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Student Name</th>
                      <th className="py-3 px-5 font-semibold">Roll Number</th>
                      <th className="py-3 px-5 font-semibold">Login Date &amp; Time</th>
                      <th className="py-3 px-5 font-semibold">Logout Date &amp; Time</th>
                      <th className="py-3 px-5 font-semibold">Login Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {!tracking || tracking.studentLogins.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No student login history records match the current filter.
                        </td>
                      </tr>
                    ) : (
                      tracking.studentLogins.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="py-3 px-5 font-semibold text-slate-900">{row.studentName}</td>
                          <td className="py-3 px-5 font-mono text-emerald-700 font-medium">
                            {row.studentRollNumber}
                          </td>
                          <td className="py-3 px-5 font-mono text-xs text-slate-600 tabular-nums">
                            {formatDateTime(row.loginAt)}
                          </td>
                          <td className="py-3 px-5 font-mono text-xs text-slate-600 tabular-nums">
                            {formatDateTime(row.logoutAt)}
                          </td>
                          <td className="py-3 px-5">
                            <span
                              className={`text-xs font-semibold px-2.5 py-1 rounded-md border ${
                                row.loginStatus === 'Active'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : row.loginStatus === 'Logged Out'
                                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {row.loginStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 2: Student Activity & Violation Logs */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Student Activity &amp; Violation Audit Logs
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {tracking?.studentActivities.length ?? 0} event(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Student Name</th>
                      <th className="py-3 px-5 font-semibold">Roll Number</th>
                      <th className="py-3 px-5 font-semibold">Activity</th>
                      <th className="py-3 px-5 font-semibold">Details</th>
                      <th className="py-3 px-5 font-semibold">Date &amp; Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {!tracking || tracking.studentActivities.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No student activity logs match the current filter.
                        </td>
                      </tr>
                    ) : (
                      tracking.studentActivities.map((act) => {
                        const isViolation = act.activityType === 'VIOLATION_DETECTED';
                        return (
                          <tr key={act.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-5 font-semibold text-slate-900">{act.studentName}</td>
                            <td className="py-3 px-5 font-mono text-emerald-700">
                              {act.studentRollNumber}
                            </td>
                            <td className="py-3 px-5">
                              <span
                                className={`font-mono text-xs font-bold px-2 py-0.5 rounded border ${
                                  isViolation
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-slate-100 text-slate-800 border-slate-200'
                                }`}
                              >
                                {act.activityType}
                              </span>
                            </td>
                            <td className="py-3 px-5 text-slate-700">{act.description}</td>
                            <td className="py-3 px-5 font-mono text-xs text-slate-500 tabular-nums">
                              {formatDateTime(act.createdAt)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 3: Exam Participation, Submissions & Detected Violations */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Exam Participation, Submissions &amp; Detected Violations
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {tracking?.studentSubmissions.length ?? 0} submission(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-semibold">Student</th>
                      <th className="py-3 px-5 font-semibold">Exam</th>
                      <th className="py-3 px-5 font-semibold">Score</th>
                      <th className="py-3 px-5 font-semibold">Result</th>
                      <th className="py-3 px-5 font-semibold">Detected Violations</th>
                      <th className="py-3 px-5 font-semibold">Submitted At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {!tracking || tracking.studentSubmissions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          No examination submissions match the current filter.
                        </td>
                      </tr>
                    ) : (
                      tracking.studentSubmissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5 font-semibold text-slate-900">
                            {sub.studentUsername}
                          </td>
                          <td className="py-3 px-5 text-slate-700">
                            <div>{sub.examTitle}</div>
                            <div className="text-[11px] text-slate-500">
                              Attempt {sub.attemptNumber} / {sub.maxAttempts}
                            </div>
                          </td>
                          <td className="py-3 px-5 font-mono tabular-nums font-semibold text-slate-900">
                            {sub.scorePercentage}% ({sub.correctCount}/{sub.totalQuestions})
                          </td>
                          <td className="py-3 px-5">
                            <span
                              className={`text-xs font-semibold ${
                                sub.passed ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {sub.passed ? '✓ PASSED' : '✕ FAILED'}
                            </span>
                          </td>
                          <td className="py-3 px-5">
                            {sub.violations.length === 0 ? (
                              <span className="text-xs text-emerald-700 font-medium">0 (Clean)</span>
                            ) : (
                              <div className="space-y-1">
                                <span className="text-xs font-bold text-rose-700">
                                  {sub.violations.length} violation(s)
                                </span>
                                {sub.violations.slice(0, 2).map((v, idx) => (
                                  <div key={idx} className="text-[11px] text-rose-600">
                                    {v.type}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-5 font-mono text-xs text-slate-500 tabular-nums">
                            {formatDateTime(sub.submittedAt)}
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
      </main>
    </div>
  );
}
