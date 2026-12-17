import { Check, X } from 'lucide-react';
import type { ExamAttempt } from '../types';

interface ExamResultCardProps {
  attempt: ExamAttempt;
  onDashboard: () => void;
  onViewReview: () => void;
}

export function ExamResultCard({ attempt, onDashboard, onViewReview }: ExamResultCardProps) {
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(Math.max(attempt.scorePercentage, 0), 100);
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="min-h-screen w-full bg-[#050914] text-white flex items-center justify-center p-4 sm:p-8">
      <div
        className={`relative w-full max-w-3xl rounded-2xl bg-[#0b1222] border border-slate-800/80 p-7 sm:p-10 shadow-2xl overflow-hidden ${
          attempt.passed
            ? 'border-t-2 border-t-emerald-400 shadow-[0_-4px_30px_rgba(16,185,129,0.18)]'
            : 'border-t-2 border-t-rose-500 shadow-[0_-4px_30px_rgba(244,63,94,0.18)]'
        }`}
      >
        <div className="flex justify-end">
          <span className="inline-flex items-center rounded-full bg-[#132242] px-3.5 py-1 text-[11px] font-bold tracking-wider text-blue-300 font-mono tabular-nums">
            ATTEMPT {attempt.attemptNumber} OF {attempt.maxAttempts}
          </span>
        </div>

        <div className="text-center mt-2">
          <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {attempt.examTitle}
          </h1>
          <p className="mt-2 font-mono text-xs text-slate-400 tabular-nums">
            Neural Processing Speed: {attempt.processingSpeedMs.toFixed(2)}ms
          </p>
          {attempt.autoSubmittedReason && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#2a1219] border border-rose-700/50 px-3.5 py-1.5 text-xs font-semibold text-rose-300">
              <span>{attempt.autoSubmittedReason}</span>
            </div>
          )}
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          {/* Left: Circular Accuracy Gauge */}
          <div className="flex flex-col items-center">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg className="w-44 h-44 -rotate-90" viewBox="0 0 176 176">
                <circle
                  cx="88"
                  cy="88"
                  r={radius}
                  fill="none"
                  stroke="#1c253b"
                  strokeWidth="12"
                />
                {clamped > 0 && (
                  <circle
                    cx="88"
                    cy="88"
                    r={radius}
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-700"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-4xl font-extrabold text-white tabular-nums">
                  {attempt.scorePercentage}%
                </span>
                <span className="mt-1 text-[10px] font-semibold tracking-widest text-slate-400">
                  SCORE ACCURACY
                </span>
              </div>
            </div>

            <div className="mt-5">
              {attempt.passed ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b2a24] border border-emerald-700/40 px-4 py-1.5 text-xs font-bold tracking-wider text-emerald-400">
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  PASSED
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#2a1219] border border-rose-700/40 px-4 py-1.5 text-xs font-bold tracking-wider text-rose-400">
                  <X className="w-3.5 h-3.5" strokeWidth={3} />
                  FAILED
                </span>
              )}
            </div>
          </div>

          {/* Right: 2x2 Breakdown + Actions */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-[#111a2e] border border-slate-800/80 p-4">
                <div className="text-[11px] font-semibold tracking-wider text-slate-400">
                  TOTAL QS
                </div>
                <div className="mt-1.5 text-2xl font-bold text-white tabular-nums">
                  {attempt.totalQuestions}
                </div>
              </div>

              <div className="rounded-xl bg-[#111a2e] border border-slate-800/80 p-4">
                <div className="text-[11px] font-semibold tracking-wider text-slate-400">
                  ATTEMPTED
                </div>
                <div className="mt-1.5 text-2xl font-bold text-white tabular-nums">
                  {attempt.attemptedCount}
                </div>
              </div>

              <div className="rounded-xl bg-[#0d1f26] border border-emerald-900/40 p-4">
                <div className="text-[11px] font-semibold tracking-wider text-emerald-400">
                  CORRECT
                </div>
                <div className="mt-1.5 text-2xl font-bold text-emerald-400 tabular-nums">
                  {attempt.correctCount}
                </div>
              </div>

              <div className="rounded-xl bg-[#1f121b] border border-rose-900/40 p-4">
                <div className="text-[11px] font-semibold tracking-wider text-rose-400">
                  INCORRECT
                </div>
                <div className="mt-1.5 text-2xl font-bold text-rose-400 tabular-nums">
                  {attempt.incorrectCount}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5 pt-1">
              <button
                type="button"
                onClick={onDashboard}
                className="rounded-xl bg-[#1b2437] hover:bg-[#253149] text-white text-sm font-semibold py-3 px-4 transition-colors cursor-pointer whitespace-nowrap"
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={onViewReview}
                className="rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold py-3 px-4 shadow-lg shadow-blue-600/25 transition-colors cursor-pointer whitespace-nowrap"
              >
                View Review
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
