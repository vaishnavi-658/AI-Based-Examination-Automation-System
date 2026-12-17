import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ArrowRight, Camera, Shield, Upload } from 'lucide-react';
import { api } from '../api';
import type {
  ExamAttempt,
  OptionKey,
  ProctorViolation,
  StudentExamSummary,
  StudentQuestion,
} from '../types';

interface ExamProctorRunnerProps {
  exam: StudentExamSummary;
  questions: StudentQuestion[];
  studentDisplayName: string;
  onComplete: (attempt: ExamAttempt) => void;
  onCancel: () => void;
}

export function ExamProctorRunner({
  exam,
  questions,
  studentDisplayName,
  onComplete,
  onCancel,
}: ExamProctorRunnerProps) {
  const [phase, setPhase] = useState<'gate' | 'running'>('gate');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, OptionKey>>({});
  const [secondsLeft, setSecondsLeft] = useState(exam.durationMinutes * 60);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Proctoring state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNote, setCameraNote] = useState<string | null>(null);
  const [proctorLogs, setProctorLogs] = useState<string[]>(['> Neural Engine Ready...']);
  const [activeViolationBanner, setActiveViolationBanner] = useState<string | null>(null);
  const [violations, setViolations] = useState<ProctorViolation[]>([]);
  const [scanning, setScanning] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const submittedRef = useRef(false);
  const scanningRef = useRef(false);
  const answersRef = useRef<Record<number, OptionKey>>({});
  const violationsRef = useRef<ProctorViolation[]>([]);
  const autoSubmitTimerRef = useRef<number | null>(null);

  answersRef.current = answers;
  violationsRef.current = violations;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      if (autoSubmitTimerRef.current !== null) {
        window.clearTimeout(autoSubmitTimerRef.current);
      }
    };
  }, [stopCamera]);

  const appendLog = useCallback((line: string) => {
    setProctorLogs((prev) => [...prev.slice(-14), line]);
  }, []);

  const submitExamNow = useCallback(
    async (
      finalAnswers: Record<number, OptionKey>,
      finalViolations: ProctorViolation[],
      autoSubmittedReason?: string
    ) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      try {
        const res = await api.post<{ attempt: ExamAttempt }>(`/api/student/exams/${exam.id}/submit`, {
          answers: finalAnswers,
          violations: finalViolations,
          ...(autoSubmittedReason ? { autoSubmittedReason } : {}),
        });
        stopCamera();
        onComplete(res.attempt);
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        setSubmitError(err instanceof Error ? err.message : 'Failed to submit exam.');
      }
    },
    [exam.id, onComplete, stopCamera]
  );

  const handleSubmitExam = useCallback(() => {
    void submitExamNow(answersRef.current, violationsRef.current);
  }, [submitExamNow]);

  const recordViolation = useCallback(
    (type: string, detail: string, skipRemoteLog = false) => {
      const entry: ProctorViolation = {
        timestamp: new Date().toISOString(),
        type,
        detail,
      };
      const updatedViolations = [...violationsRef.current, entry];
      violationsRef.current = updatedViolations;
      setViolations(updatedViolations);

      if (!skipRemoteLog) {
        void api
          .post(`/api/student/exams/${exam.id}/violation`, { type, detail })
          .catch(() => undefined);
      }

      const isPhoneViolation = /phone|mobile|cell/i.test(type);
      if (isPhoneViolation) {
        setActiveViolationBanner(`VIOLATION: ${type} — Auto-submitting exam...`);
        appendLog(`> ALERT: ${type} (Auto-submitting exam...)`);
        if (autoSubmitTimerRef.current === null && !submittedRef.current) {
          autoSubmitTimerRef.current = window.setTimeout(() => {
            void submitExamNow(
              answersRef.current,
              violationsRef.current,
              'Auto-submitted: Phone detected by AI Proctor'
            );
          }, 1200);
        }
      } else {
        setActiveViolationBanner(`VIOLATION: ${type}`);
        appendLog(`> ALERT: ${type}`);
      }
    },
    [appendLog, exam.id, submitExamNow]
  );

  async function handleInitializeAssessment() {
    if (exam.proctoringEnabled && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 480, height: 320, facingMode: 'user' },
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);
        setCameraNote(null);
      } catch {
        setCameraActive(false);
        setCameraNote('Camera unavailable or permission blocked; focus monitor & frame upload active.');
        appendLog('> Camera unavailable; focus monitor active');
      }
    } else {
      setCameraActive(false);
      setCameraNote('Proctoring running in browser monitor mode.');
    }
    setPhase('running');
  }

  // Attach MediaStream once running phase mounts the <video> element
  useEffect(() => {
    if (phase === 'running' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [phase]);

  // Countdown timer
  useEffect(() => {
    if (phase !== 'running') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void submitExamNow(answersRef.current, violationsRef.current, 'Auto-submitted: Time expired');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, submitExamNow]);

  // Tab switch detection
  useEffect(() => {
    if (phase !== 'running' || !exam.proctoringEnabled) return;
    function onVisibilityChange() {
      if (document.hidden) {
        recordViolation('TAB SWITCH DETECTED!', 'Candidate navigated away from the exam tab.');
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [phase, exam.proctoringEnabled, recordViolation]);

  const inspectImageBase64 = useCallback(
    async (dataUrl: string, mimeType: string) => {
      if (scanningRef.current || submittedRef.current) return;
      scanningRef.current = true;
      setScanning(true);
      try {
        const result = await api.post<{
          status: 'CLEAR' | 'VIOLATION';
          violationType: string | null;
          detail: string;
          latencyMs: number;
        }>('/api/ai/proctor', {
          imageBase64: dataUrl,
          mimeType,
          examId: exam.id,
        });

        if (result.status === 'VIOLATION' && result.violationType) {
          recordViolation(result.violationType, result.detail, true);
        } else {
          setActiveViolationBanner(null);
          appendLog(`> Scan Clear (${result.latencyMs}ms)`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Vision scan skipped';
        appendLog(`> Proctor notice: ${msg}`);
      } finally {
        scanningRef.current = false;
        setScanning(false);
      }
    },
    [appendLog, exam.id, recordViolation]
  );

  // Capture webcam frame and send to Gemini Vision proctoring endpoint
  const runCameraScan = useCallback(async () => {
    if (!videoRef.current || !streamRef.current || scanningRef.current || submittedRef.current) return;
    const video = videoRef.current;
    if (video.readyState < 2 || video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    await inspectImageBase64(dataUrl, 'image/jpeg');
  }, [inspectImageBase64]);

  function handleUploadTestFrame(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void inspectImageBase64(reader.result, file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  // Frequent AI vision check every 6s when camera is live (first check after 2.5s)
  useEffect(() => {
    if (phase !== 'running' || !cameraActive || !exam.proctoringEnabled) return;
    const firstTimeout = window.setTimeout(() => {
      void runCameraScan();
    }, 2500);
    const interval = window.setInterval(() => {
      void runCameraScan();
    }, 6000);
    return () => {
      window.clearTimeout(firstTimeout);
      window.clearInterval(interval);
    };
  }, [phase, cameraActive, exam.proctoringEnabled, runCameraScan]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  const formattedTime = `${String(hrs).padStart(2, '0')}:${String(remMins).padStart(2, '0')}:${String(
    secs
  ).padStart(2, '0')}`;

  if (phase === 'gate') {
    return (
      <div className="min-h-screen w-full bg-[#050914] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#0c1324] border border-slate-800/80 px-8 py-10 text-center shadow-2xl">
          <div className="w-14 h-14 rounded-full bg-[#132242] text-[#3b82f6] mx-auto flex items-center justify-center mb-6">
            <Shield className="w-6 h-6" />
          </div>

          <h1 className="text-2xl font-bold text-white tracking-tight">Secure Environment</h1>
          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            AI Proctoring is active. Ensure your camera is on and your phone is away from the frame.
            Detecting a phone will automatically submit your exam.
          </p>

          <button
            type="button"
            onClick={handleInitializeAssessment}
            className="w-full mt-8 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold py-3.5 px-6 transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-blue-600/25"
          >
            Initialize Assessment
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="mt-4 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const selectedOpt = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isLast = currentIndex === questions.length - 1;

  const optionsList: { key: OptionKey; text: string }[] = currentQuestion
    ? [
        { key: 'A', text: currentQuestion.optionA },
        { key: 'B', text: currentQuestion.optionB },
        { key: 'C', text: currentQuestion.optionC },
        { key: 'D', text: currentQuestion.optionD },
      ]
    : [];

  return (
    <div className="min-h-screen w-full bg-[#050914] text-white flex flex-col">
      {/* Top Bar */}
      <header className="h-16 border-b border-slate-800/80 px-6 flex items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">{exam.title}</div>
          <div className="text-[11px] text-slate-400 truncate">Candidate: {studentDisplayName}</div>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          <div className="text-right">
            <div className="text-[10px] font-semibold tracking-wider text-slate-400">
              TIME REMAINING
            </div>
            <div className="font-mono tabular-nums text-sm font-bold text-blue-300">
              {formattedTime}
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmitExam}
            className="rounded-lg bg-[#1c1018] hover:bg-[#2c1623] border border-rose-900/60 text-rose-400 text-xs font-semibold px-4 py-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'End Exam'}
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Exam Stage */}
        <section className="lg:col-span-9 p-6 sm:p-10 flex flex-col justify-between">
          {submitError && (
            <div className="mb-4 rounded-lg bg-rose-950/70 border border-rose-700/50 px-4 py-2.5 text-sm text-rose-200">
              {submitError}
            </div>
          )}

          {currentQuestion && (
            <div className="max-w-3xl">
              <div className="inline-flex items-center rounded-full bg-[#132242] px-3 py-1 text-xs font-bold text-blue-400 font-mono">
                Q{currentIndex + 1}
              </div>

              <h2 className="mt-5 text-2xl sm:text-[26px] font-bold text-white leading-snug">
                {currentQuestion.question}
              </h2>

              <div className="mt-7 space-y-3.5">
                {optionsList.map((opt) => {
                  const isSelected = selectedOpt === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: opt.key,
                        }));
                        void api
                          .post(`/api/student/exams/${exam.id}/answer-log`, {
                            questionNumber: currentIndex + 1,
                            selectedOption: opt.key,
                            examTitle: exam.title,
                          })
                          .catch(() => undefined);
                      }}
                      className={`w-full text-left rounded-xl px-5 py-4 border flex items-center gap-4 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#102042] border-blue-500 text-white'
                          : 'bg-[#0b1120] border-slate-800/90 hover:border-slate-700 text-slate-200'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#161f33] text-slate-300'
                        }`}
                      >
                        {opt.key}
                      </span>
                      <span className="text-[15px]">{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="max-w-3xl mt-10 pt-6 border-t border-slate-800/60 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {questions.map((q, idx) => {
                const answered = Boolean(answers[q.id]);
                const active = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => setCurrentIndex(idx)}
                    className={`w-8 h-8 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white'
                        : answered
                        ? 'bg-[#132242] text-blue-300 border border-blue-800/60'
                        : 'bg-[#0d1426] text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                if (isLast) {
                  handleSubmitExam();
                } else {
                  setCurrentIndex((i) => Math.min(i + 1, questions.length - 1));
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold px-6 py-3 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <span>{submitting ? 'Submitting...' : isLast ? 'Submit Exam' : 'Save & Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Right AI Proctoring Sidebar */}
        <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-800/80 p-5 flex flex-col gap-4 bg-[#070b18]">
          <div className="aspect-video w-full rounded-xl overflow-hidden bg-[#0e1528] border border-slate-800 relative flex items-center justify-center">
            {cameraActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center px-4">
                <Camera className="w-6 h-6 text-slate-500 mx-auto mb-1.5" />
                <p className="text-[11px] text-slate-400">
                  {cameraNote || 'Webcam feed inactive'}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-lg bg-[#0b2a24] border border-emerald-700/40 py-2.5 px-3 text-center text-xs font-bold tracking-wider text-emerald-400">
            PROCTOR ACTIVE
          </div>

          <div className="flex-1 min-h-[120px] rounded-xl bg-[#0a0f1f] border border-slate-800/80 p-3 font-mono text-[11px] text-slate-400 space-y-1.5 overflow-y-auto">
            {proctorLogs.map((line, i) => (
              <div key={i} className={line.includes('ALERT') ? 'text-rose-400' : 'text-slate-400'}>
                {line}
              </div>
            ))}
          </div>

          {cameraActive ? (
            <button
              type="button"
              disabled={scanning || submitting}
              onClick={() => void runCameraScan()}
              className="rounded-lg bg-[#131d36] hover:bg-[#1a2748] border border-slate-700 text-xs font-semibold text-slate-200 py-2 px-3 transition-colors cursor-pointer disabled:opacity-50"
            >
              {scanning ? 'Scanning Frame...' : 'Run AI Frame Check'}
            </button>
          ) : (
            <label className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#131d36] hover:bg-[#1a2748] border border-slate-700 text-xs font-semibold text-slate-200 py-2 px-3 transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{scanning ? 'Scanning Frame...' : 'Test Camera Frame'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadTestFrame}
                className="sr-only"
                disabled={scanning || submitting}
              />
            </label>
          )}

          {activeViolationBanner && (
            <div
              role="alert"
              className="rounded-lg bg-[#dc2626] text-white text-xs font-bold tracking-wide text-center py-3 px-3 shadow-lg"
            >
              {activeViolationBanner}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
