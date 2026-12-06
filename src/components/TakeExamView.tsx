import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flag,
  LayoutGrid,
  LayoutList,
  Lock,
  Send,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  User,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import { DIFFICULTY_LABELS } from '../types/azota';
import type { Question, StudentAnswer } from '../types/azota';
import {
  formatTimeMMSS,
  generateId,
  gradeExamSubmission,
  prepareExamQuestions,
} from '../utils/examParser';
import { AzotaLogo } from './AzotaLayout';

export const TakeExamView: React.FC = () => {
  const {
    exams,
    activeExamId,
    studentName: storedStudentName,
    userClass,
    setStudentName: setStoredStudentName,
    setUserClass,
    submissions,
    addSubmission,
    reportExamPresence,
    openSubmissionDetail,
    setView,
    notify,
  } = useAzota();

  const exam = useMemo(
    () => exams.find((e) => e.id === activeExamId) || null,
    [exams, activeExamId]
  );

  // Pre-exam gate state
  const [started, setStarted] = useState(false);
  const [studentName, setStudentName] = useState(
    storedStudentName || 'Nguyễn Hoàng Bảo Anh'
  );
  const [studentClass, setStudentClass] = useState(userClass || '12A1');
  const [passwordInput, setPasswordInput] = useState('');
  const [gateError, setGateError] = useState('');
  const [shuffleQOverride, setShuffleQOverride] = useState<boolean>(
    exam?.config.shuffleQuestions ?? false
  );
  const [shuffleAOverride, setShuffleAOverride] = useState<boolean>(
    exam?.config.shuffleAnswers ?? false
  );

  useEffect(() => {
    if (exam) {
      setShuffleQOverride(exam.config.shuffleQuestions);
      setShuffleAOverride(exam.config.shuffleAnswers);
    }
  }, [exam]);

  // Live exam state
  const [preparedQuestions, setPreparedQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, StudentAnswer>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [showCheatWarning, setShowCheatWarning] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  const [displayMode, setDisplayMode] = useState<'scroll' | 'single'>('scroll');
  const [activeIndex, setActiveIndex] = useState(0);
  const [omrFilter, setOmrFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');

  const submittedRef = useRef(false);
  const liveSessionIdRef = useRef<string>(generateId('live'));
  const startedAtRef = useRef<string>(new Date().toISOString());

  const finalizeSubmit = useCallback(
    (autoSubmitted = false) => {
      if (!exam || submittedRef.current) return;
      submittedRef.current = true;
      const submission = gradeExamSubmission({
        exam,
        questionsOrder: preparedQuestions,
        answers,
        studentName,
        studentClass,
        mode: 'exam',
        durationSeconds: Math.max(1, elapsedSeconds),
        tabSwitches,
      });
      addSubmission(submission, liveSessionIdRef.current);
      notify(
        autoSubmitted
          ? 'Đã hết thời gian! Hệ thống đã tự động nộp bài của bạn.'
          : 'Nộp bài thi thành công!',
        autoSubmitted ? 'warning' : 'success'
      );
      openSubmissionDetail(submission.id);
    },
    [
      exam,
      preparedQuestions,
      answers,
      studentName,
      studentClass,
      elapsedSeconds,
      tabSwitches,
      addSubmission,
      notify,
      openSubmissionDetail,
    ]
  );

  // Timer Effect
  useEffect(() => {
    if (!started || !exam) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      if (exam.config.durationMinutes > 0) {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [started, exam]);

  // Trigger auto-submit when countdown hits 0
  useEffect(() => {
    if (
      started &&
      exam &&
      exam.config.durationMinutes > 0 &&
      remainingSeconds === 0 &&
      elapsedSeconds > 0
    ) {
      finalizeSubmit(true);
    }
  }, [started, exam, remainingSeconds, elapsedSeconds, finalizeSubmit]);

  // Anti-cheat Tab Switch Monitor (Authentic Azota feature)
  useEffect(() => {
    if (!started || !exam?.config.antiCheatMonitor) return;
    const handleVisibility = () => {
      if (document.hidden && !submittedRef.current) {
        setTabSwitches((prev) => prev + 1);
        setShowCheatWarning(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [started, exam]);

  // Real-Time Presence Heartbeat -> streams student live progress & tab-switch alerts to Teacher!
  const answeredCountLive = useMemo(() => {
    return preparedQuestions.filter((q) => {
      const a = answers[q.id];
      if (!a) return false;
      if (q.type === 'multiple_choice') return Boolean(a.selectedOptionId);
      if (q.type === 'true_false') return Object.keys(a.trueFalseSelections || {}).length > 0;
      return Boolean(a.textAnswer && a.textAnswer.trim().length > 0);
    }).length;
  }, [preparedQuestions, answers]);

  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;

  useEffect(() => {
    if (!started || !exam || submittedRef.current) return;
    const sendBeat = () => {
      if (submittedRef.current) return;
      reportExamPresence({
        sessionId: liveSessionIdRef.current,
        status: 'active',
        studentName: studentName.trim() || 'Học sinh',
        studentClass: studentClass.trim() || 'Tự do',
        examId: exam.id,
        examTitle: exam.title,
        examCode: exam.code,
        answeredCount: answeredCountLive,
        totalQuestions: preparedQuestions.length,
        tabSwitches,
        remainingSeconds: remainingSecondsRef.current,
        durationMinutes: exam.config.durationMinutes,
        startedAt: startedAtRef.current,
      });
    };

    sendBeat();
    const timer = setInterval(sendBeat, 5000);
    return () => clearInterval(timer);
  }, [
    started,
    exam,
    studentName,
    studentClass,
    answeredCountLive,
    preparedQuestions.length,
    tabSwitches,
    reportExamPresence,
  ]);

  useEffect(() => {
    if (!started) return;
    const handleLeave = () => {
      if (!submittedRef.current) {
        reportExamPresence({ sessionId: liveSessionIdRef.current, status: 'leave' });
      }
    };
    window.addEventListener('beforeunload', handleLeave);
    return () => {
      window.removeEventListener('beforeunload', handleLeave);
      handleLeave();
    };
  }, [started, reportExamPresence]);

  if (!exam) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <p className="text-lg font-bold text-slate-700">Không tìm thấy đề thi này.</p>
        <button
          onClick={() => setView('exam_center')}
          className="mt-4 rounded-xl bg-[#1E40AF] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Quay lại phòng thi
        </button>
      </div>
    );
  }

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    if (!studentName.trim()) {
      setGateError('Vui lòng nhập họ và tên học sinh.');
      return;
    }
    if (exam.config.password && passwordInput.trim() !== exam.config.password) {
      setGateError('Mật khẩu đề thi không chính xác. Vui lòng thử lại.');
      return;
    }
    if (exam.config.maxAttempts > 0) {
      const prior = submissions.filter(
        (s) =>
          s.examId === exam.id &&
          s.studentName.toLowerCase() === studentName.trim().toLowerCase()
      ).length;
      if (prior >= exam.config.maxAttempts) {
        setGateError(
          `Bạn đã hết số lượt thi cho phép (${exam.config.maxAttempts} lượt) của đề này.`
        );
        return;
      }
    }

    setStoredStudentName(studentName.trim());
    setUserClass(studentClass.trim() || '12A1');

    // Prepare questions with optional shuffle for questions & answers
    const qList = prepareExamQuestions(
      exam.questions,
      shuffleQOverride,
      shuffleAOverride
    );

    setPreparedQuestions(qList);
    setAnswers({});
    setFlaggedIds({});
    setTabSwitches(0);
    setElapsedSeconds(0);
    setRemainingSeconds(exam.config.durationMinutes * 60);
    liveSessionIdRef.current = generateId('live');
    startedAtRef.current = new Date().toISOString();
    submittedRef.current = false;
    setStarted(true);
  };

  const isQuestionAnswered = (q: Question): boolean => {
    const a = answers[q.id];
    if (!a) return false;
    if (q.type === 'multiple_choice') return Boolean(a.selectedOptionId);
    if (q.type === 'true_false') {
      const sel = a.trueFalseSelections || {};
      return Object.keys(sel).length > 0;
    }
    return Boolean(a.textAnswer && a.textAnswer.trim().length > 0);
  };

  const answeredCount = preparedQuestions.filter(isQuestionAnswered).length;
  const unansweredCount = preparedQuestions.length - answeredCount;
  const flaggedCount = Object.values(flaggedIds).filter(Boolean).length;

  const setMultipleChoiceAnswer = (qId: string, optionId: string) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: { questionId: qId, selectedOptionId: optionId },
    }));
  };

  const setTrueFalseAnswer = (qId: string, itemId: string, val: boolean) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        questionId: qId,
        trueFalseSelections: {
          ...(prev[qId]?.trueFalseSelections || {}),
          [itemId]: val,
        },
      },
    }));
  };

  const setShortTextAnswer = (qId: string, text: string) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: { questionId: qId, textAnswer: text },
    }));
  };

  const toggleFlag = (qId: string) => {
    setFlaggedIds((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const jumpToQuestion = (index: number) => {
    setActiveIndex(index);
    if (displayMode === 'scroll') {
      const el = document.getElementById(`exam-q-${index}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // ==================== PHASE 1: PRE-EXAM ENTRY SCREEN (AZOTA GATE) ====================
  if (!started) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <button onClick={() => setView('exam_center')} className="focus:outline-none">
            <AzotaLogo dark />
          </button>
          <button
            onClick={() => setView('exam_center')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </button>
        </header>

        <main className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-lg bg-blue-50 px-3 py-1 font-mono text-xs font-bold text-[#1E40AF]">
                Mã đề: {exam.code}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {exam.subject} • {exam.grade}
              </span>
            </div>

            <h1 className="mt-3 text-xl font-extrabold text-slate-900 leading-snug">
              {exam.title}
            </h1>
            {exam.description && (
              <p className="mt-1.5 text-sm text-slate-500">{exam.description}</p>
            )}

            {/* Info Grid */}
            <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <div>
                <div className="text-xs text-slate-500">Thời gian</div>
                <div className="mt-1 flex items-center justify-center gap-1 text-base font-extrabold text-[#1E40AF]">
                  <Clock className="h-4 w-4" />
                  {exam.config.durationMinutes > 0
                    ? `${exam.config.durationMinutes} phút`
                    : 'Tự do'}
                </div>
              </div>
              <div className="border-x border-slate-200">
                <div className="text-xs text-slate-500">Số lượng câu</div>
                <div className="mt-1 flex items-center justify-center gap-1 text-base font-extrabold text-slate-800">
                  <FileText className="h-4 w-4 text-sky-600" />
                  {exam.questions.length} câu
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Giám sát</div>
                <div className="mt-1 flex items-center justify-center gap-1 text-sm font-bold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  {exam.config.antiCheatMonitor ? 'Bật' : 'Tắt'}
                </div>
              </div>
            </div>

            {exam.config.antiCheatMonitor && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  <strong>Lưu ý chống gian lận:</strong> Bài thi có bật giám sát chuyển tab. Vui lòng không rời khỏi màn hình làm bài trong suốt quá trình thi.
                </span>
              </div>
            )}

            <form onSubmit={handleStartExam} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Họ và tên thí sinh *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Nhập họ tên đầy đủ..."
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Lớp
                  </label>
                  <input
                    type="text"
                    value={studentClass}
                    onChange={(e) => setStudentClass(e.target.value)}
                    placeholder="VD: 12A1"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>
              </div>

              {exam.config.password && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Mật khẩu đề thi *
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Nhập mật khẩu giáo viên đã cung cấp..."
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Shuffle Questions & Answers Options */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <Shuffle className="h-3.5 w-3.5 text-[#1E40AF]" />
                    Trộn thứ tự câu hỏi
                  </span>
                  <input
                    type="checkbox"
                    checked={shuffleQOverride}
                    onChange={(e) => setShuffleQOverride(e.target.checked)}
                    className="h-4 w-4 accent-[#1E40AF]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <Shuffle className="h-3.5 w-3.5 text-sky-600" />
                    Trộn đáp án A, B, C, D
                  </span>
                  <input
                    type="checkbox"
                    checked={shuffleAOverride}
                    onChange={(e) => setShuffleAOverride(e.target.checked)}
                    className="h-4 w-4 accent-[#1E40AF]"
                  />
                </label>
              </div>

              {gateError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {gateError}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-[#1E40AF] py-3 text-sm font-extrabold text-white shadow-md hover:bg-[#1B3796] active:scale-[0.99] transition"
              >
                Bắt đầu làm bài ngay
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ==================== PHASE 2: LIVE AZOTA EXAM TAKING UI ====================
  const isLowTime = exam.config.durationMinutes > 0 && remainingSeconds <= 300;
  const isCriticalTime = exam.config.durationMinutes > 0 && remainingSeconds <= 60;

  const visibleQuestions =
    displayMode === 'scroll'
      ? preparedQuestions.map((q, idx) => ({ q, idx }))
      : preparedQuestions[activeIndex]
      ? [{ q: preparedQuestions[activeIndex], idx: activeIndex }]
      : [];

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col">
      {/* AUTHENTIC AZOTA STICKY EXAM TOPBAR */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <AzotaLogo collapsed dark />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-slate-800 sm:text-base">
                {exam.title}
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">{studentName}</span>
                <span>•</span>
                <span>Lớp {studentClass}</span>
              </div>
            </div>
          </div>

          {/* Center Live Countdown Timer */}
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-1.5 font-mono text-base font-extrabold shadow-xs transition ${
              isCriticalTime
                ? 'border-rose-300 bg-rose-50 text-rose-600 animate-pulse-soft'
                : isLowTime
                ? 'border-amber-300 bg-amber-50 text-amber-700'
                : 'border-blue-200 bg-blue-50 text-[#1E40AF]'
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>
              {exam.config.durationMinutes > 0
                ? formatTimeMMSS(remainingSeconds)
                : formatTimeMMSS(elapsedSeconds)}
            </span>
          </div>

          {/* Right Exam Controls */}
          <div className="flex items-center gap-2">
            {exam.config.antiCheatMonitor && (
              <div
                className={`hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                  tabSwitches > 0
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {tabSwitches > 0 ? (
                  <>
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Rời tab: {tabSwitches}
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Đang giám sát
                  </>
                )}
              </div>
            )}

            <div className="hidden sm:inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                onClick={() => setDisplayMode('scroll')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  displayMode === 'scroll'
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-slate-500'
                }`}
                title="Xem toàn bộ câu hỏi dạng cuộn"
              >
                <LayoutList className="h-3.5 w-3.5" />
                Tất cả
              </button>
              <button
                onClick={() => setDisplayMode('single')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  displayMode === 'single'
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-slate-500'
                }`}
                title="Xem từng câu một"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Từng câu
              </button>
            </div>

            <button
              onClick={() => setShowSubmitModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#1B3796] transition"
            >
              <Send className="h-4 w-4" />
              Nộp bài
            </button>
          </div>
        </div>
      </header>

      {/* MAIN SPLIT EXAM WORKSPACE (70% Exam Paper + 30% OMR Question Grid) */}
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-5 p-4 lg:grid-cols-12 lg:p-6">
        {/* Left/Center Exam Paper */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-4">
          {visibleQuestions.map(({ q, idx }) => {
            const ans = answers[q.id];
            const isFlagged = Boolean(flaggedIds[q.id]);
            const diff = DIFFICULTY_LABELS[q.difficulty];

            return (
              <div
                key={q.id}
                id={`exam-q-${idx}`}
                className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#1E40AF] px-3 py-1 text-xs font-extrabold text-white">
                      Câu {idx + 1}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                      {q.points} điểm
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${diff.bg} ${diff.color}`}
                    >
                      {diff.label}
                    </span>
                  </div>

                  <button
                    onClick={() => toggleFlag(q.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      isFlagged
                        ? 'border-amber-300 bg-amber-50 text-amber-700'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" fill={isFlagged ? 'currentColor' : 'none'} />
                    {isFlagged ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}
                  </button>
                </div>

                {/* Question Text */}
                <p className="mt-4 whitespace-pre-line text-[15px] font-semibold leading-relaxed text-slate-800">
                  {q.content}
                </p>

                {/* MULTIPLE CHOICE OPTIONS */}
                {q.type === 'multiple_choice' && q.options && (
                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const selected = ans?.selectedOptionId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setMultipleChoiceAnswer(q.id, opt.id)}
                          className={`group flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                            selected
                              ? 'border-[#1E40AF] bg-blue-50/80 ring-1 ring-[#1E40AF]/25'
                              : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/70'
                          }`}
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold transition ${
                              selected
                                ? 'bg-[#1E40AF] text-white shadow-xs'
                                : 'bg-slate-100 text-slate-700 group-hover:bg-blue-100 group-hover:text-[#1E40AF]'
                            }`}
                          >
                            {opt.label}
                          </span>
                          <span
                            className={`pt-1 text-sm leading-snug ${
                              selected ? 'font-semibold text-[#1E3A8A]' : 'text-slate-700'
                            }`}
                          >
                            {opt.text}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* TRUE / FALSE 4-ITEM MATRIX (MOET 2025) */}
                {q.type === 'true_false' && q.trueFalseItems && (
                  <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                    <div className="grid grid-cols-12 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-500 border-b border-slate-200">
                      <div className="col-span-8">Mệnh đề</div>
                      <div className="col-span-2 text-center">Đúng</div>
                      <div className="col-span-2 text-center">Sai</div>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {q.trueFalseItems.map((it) => {
                        const val = ans?.trueFalseSelections?.[it.id];
                        return (
                          <div
                            key={it.id}
                            className="grid grid-cols-12 items-center px-4 py-3 text-sm"
                          >
                            <div className="col-span-8 pr-2 text-slate-700">
                              <strong className="text-[#1E40AF]">{it.label})</strong> {it.text}
                            </div>
                            <div className="col-span-2 flex justify-center">
                              <button
                                type="button"
                                onClick={() => setTrueFalseAnswer(q.id, it.id, true)}
                                className={`h-8 w-14 rounded-lg border text-xs font-bold transition ${
                                  val === true
                                    ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'
                                }`}
                              >
                                Đúng
                              </button>
                            </div>
                            <div className="col-span-2 flex justify-center">
                              <button
                                type="button"
                                onClick={() => setTrueFalseAnswer(q.id, it.id, false)}
                                className={`h-8 w-14 rounded-lg border text-xs font-bold transition ${
                                  val === false
                                    ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'
                                }`}
                              >
                                Sai
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SHORT ANSWER INPUT */}
                {q.type === 'short_answer' && (
                  <div className="mt-4">
                    <label className="mb-1.5 block text-xs font-bold text-slate-500">
                      Nhập câu trả lời của bạn:
                    </label>
                    <input
                      type="text"
                      value={ans?.textAnswer || ''}
                      onChange={(e) => setShortTextAnswer(q.id, e.target.value)}
                      placeholder="Nhập đáp án ngắn (VD: 8 hoặc 50)..."
                      className="w-full max-w-md rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-bold text-[#1E40AF] focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                    />
                  </div>
                )}
              </div>
            );
          })}

          {/* Single-question Next/Prev navigation */}
          {displayMode === 'single' && (
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                disabled={activeIndex === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Câu trước
              </button>
              <span className="text-xs font-semibold text-slate-500">
                Câu {activeIndex + 1} / {preparedQuestions.length}
              </span>
              <button
                onClick={() =>
                  setActiveIndex((i) => Math.min(preparedQuestions.length - 1, i + 1))
                }
                disabled={activeIndex === preparedQuestions.length - 1}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1B3796] disabled:opacity-40"
              >
                Câu tiếp theo
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* STICKY RIGHT COLUMN: AZOTA QUESTION GRID / OMR SHEET */}
        <aside className="lg:col-span-4 xl:col-span-3">
          <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-800 text-sm">
                Danh sách câu hỏi
              </h3>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-extrabold text-[#1E40AF]">
                {answeredCount}/{preparedQuestions.length}
              </span>
            </div>

            {/* Progress bar */}
            <div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#1E40AF] transition-all duration-300"
                  style={{
                    width: `${
                      preparedQuestions.length > 0
                        ? (answeredCount / preparedQuestions.length) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#1E40AF]" />
                  Đã làm ({answeredCount})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs border border-slate-300 bg-white" />
                  Chưa làm ({unansweredCount})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" />
                  Cờ ({flaggedCount})
                </span>
              </div>
            </div>

            {/* OMR Filter Pills */}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 text-[11px] font-semibold">
              <button
                onClick={() => setOmrFilter('all')}
                className={`rounded-md py-1 transition ${
                  omrFilter === 'all' ? 'bg-white text-[#1E40AF] shadow-xs' : 'text-slate-500'
                }`}
              >
                Tất cả
              </button>
              <button
                onClick={() => setOmrFilter('unanswered')}
                className={`rounded-md py-1 transition ${
                  omrFilter === 'unanswered'
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Chưa làm
              </button>
              <button
                onClick={() => setOmrFilter('flagged')}
                className={`rounded-md py-1 transition ${
                  omrFilter === 'flagged'
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Đánh dấu
              </button>
            </div>

            {/* Numbered OMR Grid */}
            <div className="grid grid-cols-5 gap-2 max-h-[340px] overflow-y-auto pr-1">
              {preparedQuestions.map((q, idx) => {
                const answered = isQuestionAnswered(q);
                const flagged = Boolean(flaggedIds[q.id]);
                if (omrFilter === 'unanswered' && answered) return null;
                if (omrFilter === 'flagged' && !flagged) return null;

                const selectedOptLabel =
                  q.type === 'multiple_choice'
                    ? q.options?.find((o) => o.id === answers[q.id]?.selectedOptionId)?.label
                    : undefined;

                return (
                  <button
                    key={q.id}
                    onClick={() => jumpToQuestion(idx)}
                    className={`relative flex h-11 flex-col items-center justify-center rounded-xl border text-xs font-bold transition ${
                      answered
                        ? 'border-[#1E40AF] bg-[#1E40AF] text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50'
                    } ${flagged ? 'ring-2 ring-amber-400 ring-offset-1' : ''}`}
                  >
                    <span>{idx + 1}</span>
                    {selectedOptLabel && (
                      <span className="text-[9px] font-extrabold text-blue-100 leading-none">
                        {selectedOptLabel}
                      </span>
                    )}
                    {flagged && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white" />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setShowSubmitModal(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E40AF] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#1B3796] transition"
            >
              <CheckCircle2 className="h-4 w-4" />
              Hoàn thành & Nộp bài
            </button>
          </div>
        </aside>
      </div>

      {/* ANTI-CHEAT WARNING MODAL */}
      {showCheatWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              Cảnh báo giám sát phòng thi!
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Hệ thống Azota ghi nhận bạn vừa chuyển tab hoặc rời khỏi màn hình làm bài (
              <strong className="text-rose-600">Lần thứ {tabSwitches}</strong>). Hành động này sẽ được báo cáo trong kết quả gửi giáo viên.
            </p>
            <button
              onClick={() => setShowCheatWarning(false)}
              className="mt-5 w-full rounded-xl bg-[#1E40AF] py-2.5 text-sm font-bold text-white hover:bg-[#1B3796]"
            >
              Tôi đã hiểu, tiếp tục làm bài
            </button>
          </div>
        </div>
      )}

      {/* CONFIRM SUBMIT MODAL */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  unansweredCount > 0
                    ? 'bg-amber-100 text-amber-600'
                    : 'bg-emerald-100 text-emerald-600'
                }`}
              >
                {unansweredCount > 0 ? (
                  <AlertTriangle className="h-6 w-6" />
                ) : (
                  <CheckCircle2 className="h-6 w-6" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Xác nhận nộp bài thi?
                </h3>
                <p className="text-xs text-slate-500">
                  Sau khi nộp bài, bạn không thể thay đổi đáp án đã chọn.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
              <div>
                <div className="text-slate-400">Đã làm</div>
                <div className="mt-0.5 text-base font-extrabold text-[#1E40AF]">
                  {answeredCount}
                </div>
              </div>
              <div className="border-x border-slate-200">
                <div className="text-slate-400">Chưa làm</div>
                <div
                  className={`mt-0.5 text-base font-extrabold ${
                    unansweredCount > 0 ? 'text-rose-600' : 'text-emerald-600'
                  }`}
                >
                  {unansweredCount}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Cắm cờ</div>
                <div className="mt-0.5 text-base font-extrabold text-amber-600">
                  {flaggedCount}
                </div>
              </div>
            </div>

            {unansweredCount > 0 && (
              <p className="mt-3 text-xs font-medium text-amber-700">
                Bạn vẫn còn {unansweredCount} câu chưa trả lời. Bạn có chắc muốn nộp bài ngay không?
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowSubmitModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Tiếp tục làm bài
              </button>
              <button
                onClick={() => {
                  setShowSubmitModal(false);
                  finalizeSubmit(false);
                }}
                className="rounded-xl bg-[#1E40AF] px-5 py-2 text-sm font-bold text-white hover:bg-[#1B3796]"
              >
                Đồng ý nộp bài
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
