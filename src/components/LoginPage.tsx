import { useState, type FormEvent, type MouseEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, GraduationCap, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { api, setAuthToken } from '../api';
import { signInWithGoogle } from '../lib/firebase';
import type { LoginResponse, PublicUser } from '../types';
import { Login3DBackground } from './Login3DBackground';

interface LoginPageProps {
  onLoginSuccess: (user: PublicUser) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Admin', username: 'admin', password: 'admin123' },
  { label: 'Faculty', username: 'faculty', password: 'faculty123' },
  { label: 'Student', username: 'student', password: 'student123' },
] as const;

const FACULTY_DEMO_PROFILES = [
  { fullName: 'Rajsekhar', code: 'FAC-1019', password: 'faculty123' },
  { fullName: 'Vijaya Lakshmi', code: 'FAC-1020', password: 'faculty123' },
  { fullName: 'Meghana', code: 'FAC-1021', password: 'faculty123' },
  { fullName: 'Sowndarya', code: 'FAC-1023', password: 'faculty123' },
] as const;

const STUDENT_DEMO_PROFILES = [
  { fullName: 'Bhanu', code: 'STU-2013', password: 'student123' },
  { fullName: 'Janu', code: 'STU-2014', password: 'student123' },
  { fullName: 'Shruthi', code: 'STU-2015', password: 'student123' },
  { fullName: 'Sravya', code: 'STU-2016', password: 'student123' },
] as const;

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDemo, setShowDemo] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  // Step 2: Faculty / Student Identity Verification
  const [verifyStep, setVerifyStep] = useState<{
    role: 'faculty' | 'student';
    verificationToken: string;
    hintName?: string;
  } | null>(null);
  const [fullName, setFullName] = useState('');
  const [memberCode, setMemberCode] = useState('');
  const [reverifyPassword, setReverifyPassword] = useState('');
  const [showReverifyPassword, setShowReverifyPassword] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await api.post<LoginResponse>('/api/auth/login', {
        username,
        password,
      });
      if ('requiresIdentityVerification' in data && data.requiresIdentityVerification) {
        setVerifyStep({
          role: data.role,
          verificationToken: data.verificationToken,
          hintName: data.hintName,
        });
        setFullName(data.hintName || '');
        setMemberCode('');
        setReverifyPassword('');
        setShowReverifyPassword(false);
        return;
      }
      if (data.token) {
        setAuthToken(data.token);
      }
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  async function handleIdentityVerify(e: FormEvent) {
    e.preventDefault();
    if (!verifyStep) return;
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        verifyStep.role === 'faculty' ? '/api/auth/verify-faculty' : '/api/auth/verify-student';
      const payload =
        verifyStep.role === 'faculty'
          ? {
              verificationToken: verifyStep.verificationToken,
              fullName,
              facultyCode: memberCode,
              password: reverifyPassword,
            }
          : {
              verificationToken: verifyStep.verificationToken,
              fullName,
              rollNumber: memberCode,
              password: reverifyPassword,
            };

      const data = await api.post<{ user: PublicUser; token?: string }>(endpoint, payload);
      if (data.token) {
        setAuthToken(data.token);
      }
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Identity verification failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setLoading(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const data = await api.post<{ user: PublicUser; token?: string }>('/api/auth/google', {
        idToken,
      });
      if (data.token) {
        setAuthToken(data.token);
      }
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleBackToMainLogin() {
    setVerifyStep(null);
    setFullName('');
    setMemberCode('');
    setReverifyPassword('');
    setError(null);
  }

  function fillCredentials(u: string, p: string) {
    setUsername(u);
    setPassword(p);
    setError(null);
  }

  function handleCardMouseMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 7).toFixed(2)),
      ry: Number((px * 7).toFixed(2)),
    });
  }

  function handleCardMouseLeave() {
    setTilt({ rx: 0, ry: 0 });
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-center px-4 py-10">
      <Login3DBackground />

      <div
        className="relative z-10 w-full max-w-[430px]"
        style={{ perspective: '1100px' }}
      >
        <div
          onMouseMove={handleCardMouseMove}
          onMouseLeave={handleCardMouseLeave}
          className="w-full rounded-2xl px-8 py-10 border border-blue-300/30 shadow-[0_30px_80px_rgba(2,10,38,0.68),inset_0_1px_0_rgba(255,255,255,0.28)] transition-transform duration-200 ease-out"
          style={{
            background:
              'linear-gradient(155deg, rgba(37, 99, 235, 0.94) 0%, rgba(23, 73, 198, 0.95) 55%, rgba(16, 54, 160, 0.96) 100%)',
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(0)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {!verifyStep ? (
            <>
              <div
                className="flex items-start justify-center gap-3 mb-8"
                style={{ transform: 'translateZ(20px)' }}
              >
                <div className="mt-0.5 text-white shrink-0 drop-shadow">
                  <GraduationCap className="w-8 h-8" strokeWidth={2.2} />
                </div>
                <h1 className="text-[26px] leading-[1.2] font-bold text-white text-center tracking-tight drop-shadow-sm">
                  AI Examination
                  <br />
                  System
                </h1>
              </div>

              <form
                onSubmit={handleSubmit}
                className="space-y-4"
                style={{ transform: 'translateZ(14px)' }}
              >
                {error && (
                  <div
                    role="alert"
                    className="rounded-lg bg-red-950/85 border border-red-300/35 px-3.5 py-2.5 text-sm font-medium text-red-100"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <label htmlFor="login-username" className="sr-only">
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    placeholder="Enter Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-lg bg-white px-4 py-3 text-[15px] text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
                    required
                  />
                </div>

                <div className="relative">
                  <label htmlFor="login-password" className="sr-only">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg bg-white pl-4 pr-11 py-3 text-[15px] text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 rounded-lg py-3 px-6 text-[15px] font-semibold text-white shadow-[0_10px_25px_rgba(12,38,120,0.45)] hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap border border-white/20"
                  style={{
                    background: 'linear-gradient(90deg, #4f8ff7 0%, #1d4ed8 100%)',
                  }}
                >
                  {loading ? 'Signing in...' : 'Login'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div
                className="flex flex-col items-center text-center mb-5"
                style={{ transform: 'translateZ(20px)' }}
              >
                <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-white mb-3">
                  {verifyStep.role === 'faculty' ? (
                    <UserCheck className="w-6 h-6" strokeWidth={2.2} />
                  ) : (
                    <ShieldCheck className="w-6 h-6" strokeWidth={2.2} />
                  )}
                </div>
                <h1 className="text-[22px] leading-[1.2] font-bold text-white tracking-tight drop-shadow-sm">
                  {verifyStep.role === 'faculty'
                    ? 'Which Faculty Member Are You?'
                    : 'Which Student Are You?'}
                </h1>
                <p className="mt-1.5 text-xs text-blue-100/85">
                  {verifyStep.role === 'faculty'
                    ? 'Enter your Full Name, Faculty ID, and Password for identity re-verification.'
                    : 'Enter your Full Name, Student ID / Roll Number, and Password for identity re-verification.'}
                </p>
              </div>

              <form
                onSubmit={handleIdentityVerify}
                className="space-y-3.5"
                style={{ transform: 'translateZ(14px)' }}
              >
                {error && (
                  <div
                    role="alert"
                    className="rounded-lg bg-red-950/85 border border-red-300/35 px-3.5 py-2.5 text-sm font-medium text-red-100"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <label htmlFor="verify-fullname" className="block text-[11px] font-medium text-blue-100/90 mb-1">
                    Full Name
                  </label>
                  <input
                    id="verify-fullname"
                    type="text"
                    placeholder={
                      verifyStep.role === 'faculty'
                        ? 'Enter Full Name (e.g. Rajsekhar)'
                        : 'Enter Full Name (e.g. Bhanu)'
                    }
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg bg-white px-4 py-2.5 text-[14px] text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="verify-code" className="block text-[11px] font-medium text-blue-100/90 mb-1">
                    {verifyStep.role === 'faculty' ? 'Faculty ID' : 'Student ID / Roll Number'}
                  </label>
                  <input
                    id="verify-code"
                    type="text"
                    placeholder={
                      verifyStep.role === 'faculty'
                        ? 'Enter Faculty ID (e.g. FAC-1019)'
                        : 'Enter Roll Number (e.g. STU-2013)'
                    }
                    value={memberCode}
                    onChange={(e) => setMemberCode(e.target.value)}
                    className="w-full rounded-lg bg-white px-4 py-2.5 text-[14px] font-mono text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
                    required
                  />
                </div>

                <div className="relative">
                  <label htmlFor="verify-password" className="block text-[11px] font-medium text-blue-100/90 mb-1">
                    Password for Re-Verification
                  </label>
                  <div className="relative">
                    <input
                      id="verify-password"
                      type={showReverifyPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Re-enter Your Password"
                      value={reverifyPassword}
                      onChange={(e) => setReverifyPassword(e.target.value)}
                      className="w-full rounded-lg bg-white pl-4 pr-11 py-2.5 text-[14px] text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowReverifyPassword((prev) => !prev)}
                      aria-label={showReverifyPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors"
                    >
                      {showReverifyPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-1 rounded-lg py-3 px-6 text-[15px] font-semibold text-white shadow-[0_10px_25px_rgba(12,38,120,0.45)] hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap border border-white/20"
                  style={{
                    background: 'linear-gradient(90deg, #4f8ff7 0%, #1d4ed8 100%)',
                  }}
                >
                  {loading
                    ? 'Verifying Identity...'
                    : verifyStep.role === 'faculty'
                    ? 'Verify & Enter Faculty Dashboard'
                    : 'Verify & Enter Student Dashboard'}
                </button>

                <button
                  type="button"
                  onClick={handleBackToMainLogin}
                  className="w-full inline-flex items-center justify-center gap-1.5 pt-1 text-xs font-medium text-blue-100/85 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Main Login
                </button>
              </form>
            </>
          )}
        </div>

        <div className="mt-5 w-full text-center space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-100/85 hover:text-white transition-colors cursor-pointer px-3 py-1.5 rounded-lg bg-[#0d1f4e]/85 border border-blue-400/20"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {showDemo ? 'Hide Quick Login Credentials' : 'Quick Login Credentials'}
            </button>
            {!verifyStep && (
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleLogin}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-100/90 hover:text-white transition-colors cursor-pointer px-3 py-1.5 rounded-lg bg-[#0d1f4e]/85 border border-blue-400/20 disabled:opacity-60"
              >
                Continue with Google
              </button>
            )}
          </div>

          {showDemo && (
            <div className="mt-2.5 rounded-xl bg-[#0b1b44]/95 border border-blue-400/25 p-3 text-left shadow-xl">
              {!verifyStep ? (
                <>
                  <p className="text-xs text-blue-100/80 mb-2">
                    Faculty and Student logins require 2-step identity verification (Full Name, ID/Roll No &amp; Password):
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {DEMO_ACCOUNTS.map((acct) => (
                      <button
                        key={acct.label}
                        type="button"
                        onClick={() => fillCredentials(acct.username, acct.password)}
                        className="rounded-lg bg-blue-900/60 hover:bg-blue-800/80 border border-blue-400/25 px-2.5 py-2 text-left transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-bold text-white">{acct.label}</div>
                        <div className="text-[11px] font-mono text-blue-100/90 truncate">{acct.username}</div>
                        <div className="text-[11px] font-mono text-blue-200/70 truncate">{acct.password}</div>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-blue-100/80 mb-2">
                    Click a seeded {verifyStep.role} profile to fill Full Name, ID, and Password:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(verifyStep.role === 'faculty' ? FACULTY_DEMO_PROFILES : STUDENT_DEMO_PROFILES).map(
                      (p) => (
                        <button
                          key={p.code}
                          type="button"
                          onClick={() => {
                            setFullName(p.fullName);
                            setMemberCode(p.code);
                            setReverifyPassword(p.password);
                            setError(null);
                          }}
                          className="rounded-md bg-blue-900/60 hover:bg-blue-800/80 border border-blue-400/25 px-2.5 py-1.5 text-left text-xs text-white transition-colors cursor-pointer"
                        >
                          <div className="font-semibold truncate">{p.fullName}</div>
                          <div className="text-[11px] font-mono text-blue-200/80">
                            {p.code} · {p.password}
                          </div>
                        </button>
                      )
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
