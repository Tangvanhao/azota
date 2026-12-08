import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  Send,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  User,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import type { Question, StudentAnswer } from '../types/azota';
import {
  formatTimeMMSS,
  generateId,
  gradeExamSubmission,
  prepareExamQuestions,
} from '../utils/examParser';
import { playTone } from '../utils/soundFx';
import { AzotaLogo } from './AzotaLayout';
import { AzotaQuizShell } from './AzotaQuizShell';
import type { QuestionDotItem } from './AzotaQuizShell';

export const TakeExamView: React.FC = () => {
  const {
    currentUser,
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

  // Pre-exam gate state — blank when no account is logged in
  const [started, setStarted] = useState(false);
  const [studentName, setStudentName] = useState(
    currentUser?.role === 'student'
      ? currentUser.fullName
      : currentUser
      ? storedStudentName || currentUser.fullName
      : ''
  );
  const [studentClass, setStudentClass] = useState(
    currentUser?.role === 'student' ? currentUser.className || userClass || '' : ''
  );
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
  const [showRestartConfirm, setShowRestartConfirm] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [fontScale, setFontScale] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);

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

  // Auto-submit when countdown hits 0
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

  // Anti-cheat Tab Switch Monitor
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

  const isQuestionAnswered = useCallback(
    (q: Question): boolean => {
      const a = answers[q.id];
      if (!a) return false;
      if (q.type === 'multiple_choice') return Boolean(a.selectedOptionId);
      if (q.type === 'true_false') {
        return Object.keys(a.trueFalseSelections || {}).length > 0;
      }
      return Boolean(a.textAnswer && a.textAnswer.trim().length > 0);
    },
    [answers]
  );

  const answeredCount = useMemo(
    () => preparedQuestions.filter(isQuestionAnswered).length,
    [preparedQuestions, isQuestionAnswered]
  );

  // Real-Time Presence Heartbeat -> Teacher Live Monitor (jittered + debounced for 1,000+ concurrent students)
  const remainingSecondsRef = useRef(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;
  const answeredCountRef = useRef(answeredCount);
  answeredCountRef.current = answeredCount;
  const tabSwitchesRef = useRef(tabSwitches);
  tabSwitchesRef.current = tabSwitches;

  const sendPresenceBeat = useCallback(() => {
    if (!started || !exam || submittedRef.current) return;
    reportExamPresence({
      sessionId: liveSessionIdRef.current,
      status: 'active',
      studentName: studentName.trim() || 'Học sinh',
      studentClass: studentClass.trim() || 'Tự do',
      examId: exam.id,
      examTitle: exam.title,
      examCode: exam.code,
      answeredCount: answeredCountRef.current,
      totalQuestions: preparedQuestions.length,
      tabSwitches: tabSwitchesRef.current,
      remainingSeconds: remainingSecondsRef.current,
      durationMinutes: exam.config.durationMinutes,
      startedAt: startedAtRef.current,
    });
  }, [started, exam, studentName, studentClass, preparedQuestions.length, reportExamPresence]);

  useEffect(() => {
    if (!started || !exam || submittedRef.current) return;
    sendPresenceBeat();
    // Staggered 10-14s interval prevents synchronized thundering-herd heartbeats across 1,000 students
    const jitterMs = 10000 + Math.floor(Math.random() * 4000);
    const timer = setInterval(sendPresenceBeat, jitterMs);
    return () => clearInterval(timer);
  }, [started, exam, sendPresenceBeat]);

  // Debounced immediate sync when student answers or switches tab
  useEffect(() => {
    if (!started || !exam || submittedRef.current) return;
    const t = setTimeout(sendPresenceBeat, 1200);
    return () => clearTimeout(t);
  }, [started, exam, answeredCount, tabSwitches, sendPresenceBeat]);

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

  const currentQuestion = preparedQuestions[activeIndex];

  const setMultipleChoiceAnswer = useCallback(
    (qId: string, optionId: string) => {
      if (soundEnabled) playTone('select');
      setAnswers((prev) => ({
        ...prev,
        [qId]: { questionId: qId, selectedOptionId: optionId },
      }));
    },
    [soundEnabled]
  );

  // Keyboard shortcuts matching screenshot: 1..4 -> A..D, Enter -> Tiếp theo / Nộp bài, Esc -> Bỏ qua
  useEffect(() => {
    if (!started || !currentQuestion || showSubmitModal || showCheatWarning) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        if (activeIndex < preparedQuestions.length - 1) {
          setActiveIndex((i) => i + 1);
        } else {
          setShowSubmitModal(true);
        }
        return;
      }

      if (e.key === 'Enter') {
        if (inInput && currentQuestion.type !== 'short_answer') return;
        e.preventDefault();
        if (activeIndex < preparedQuestions.length - 1) {
          setActiveIndex((i) => i + 1);
        } else {
          setShowSubmitModal(true);
        }
        return;
      }

      if (inInput) return;

      if (
        currentQuestion.type === 'multiple_choice' &&
        currentQuestion.options &&
        ['1', '2', '3', '4'].includes(e.key)
      ) {
        const idx = Number(e.key) - 1;
        if (currentQuestion.options[idx]) {
          e.preventDefault();
          setMultipleChoiceAnswer(currentQuestion.id, currentQuestion.options[idx].id);
        }
      } else if (e.key === 'ArrowRight' && activeIndex < preparedQuestions.length - 1) {
        setActiveIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && activeIndex > 0) {
        setActiveIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    started,
    currentQuestion,
    activeIndex,
    preparedQuestions.length,
    showSubmitModal,
    showCheatWarning,
    setMultipleChoiceAnswer,
  ]);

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

  const startFreshAttempt = () => {
    const qList = prepareExamQuestions(
      exam.questions,
      shuffleQOverride,
      shuffleAOverride
    );
    setPreparedQuestions(qList);
    setAnswers({});
    setFlaggedIds({});
    setActiveIndex(0);
    setTabSwitches(0);
    setElapsedSeconds(0);
    setRemainingSeconds(exam.config.durationMinutes * 60);
    liveSessionIdRef.current = generateId('live');
    startedAtRef.current = new Date().toISOString();
    submittedRef.current = false;
    setStarted(true);
  };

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
    setUserClass(studentClass.trim() || 'Tự do');
    startFreshAttempt();
  };

  // ==================== PHASE 1: PRE-EXAM ENTRY SCREEN ====================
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

            <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <div>
                <div className="text-xs text-slate-500">Thời gian</div>
                <div className="mt-1 flex items-center justify-center gap-1 text-base font-extrabold text-[#1E40AF]">
                  <Clock className="h-4 w-4" />
                  {exam.config.durationMinutes > 0
                    ? `${exam.config.durationMinutes} phút`
                    : 'Không giới hạn'}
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
                  <strong>Lưu ý chống gian lận:</strong> Bài thi có bật giám sát chuyển tab và đồng bộ trực tiếp tới giáo viên.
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

  // ==================== PHASE 2: UNIFIED AZOTA EXAM SCREEN (EXACT SCREENSHOT LAYOUT) ====================
  if (!currentQuestion) return null;

  const unansweredCount = preparedQuestions.length - answeredCount;
  const flaggedCount = Object.values(flaggedIds).filter(Boolean).length;
  const ans = answers[currentQuestion.id];
  const isFlagged = Boolean(flaggedIds[currentQuestion.id]);

  const timerText =
    exam.config.durationMinutes > 0
      ? formatTimeMMSS(remainingSeconds)
      : 'Không giới hạn';
  const timerUrgency =
    exam.config.durationMinutes > 0 && remainingSeconds <= 60
      ? 'critical'
      : exam.config.durationMinutes > 0 && remainingSeconds <= 300
      ? 'warning'
      : 'normal';

  const dots: QuestionDotItem[] = preparedQuestions.map((q, idx) => {
    const answered = isQuestionAnswered(q);
    const label =
      q.type === 'multiple_choice'
        ? q.options?.find((o) => o.id === answers[q.id]?.selectedOptionId)?.label
        : undefined;
    return {
      id: q.id,
      index: idx,
      status: answered ? 'answered' : 'unanswered',
      flagged: Boolean(flaggedIds[q.id]),
      label,
    };
  });

  const dividerLabel =
    currentQuestion.type === 'multiple_choice'
      ? 'Chọn một đáp án đúng'
      : currentQuestion.type === 'true_false'
      ? 'Chọn Đúng hoặc Sai cho mỗi mệnh đề'
      : 'Nhập câu trả lời ngắn chính xác';

  return (
    <>
      <AzotaQuizShell
        mode="exam"
        studentDisplayName={studentName}
        timerText={timerText}
        timerUrgency={timerUrgency}
        headerExtra={
          exam.config.antiCheatMonitor && tabSwitches > 0 ? (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
              <ShieldAlert className="h-3 w-3" />
              Rời tab: {tabSwitches}
            </span>
          ) : null
        }
        isFlagged={isFlagged}
        onToggleFlag={() =>
          setFlaggedIds((prev) => ({ ...prev, [currentQuestion.id]: !prev[currentQuestion.id] }))
        }
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((s) => !s)}
        fontScale={fontScale}
        onZoomIn={() => setFontScale((z) => Math.min(1.35, Number((z + 0.1).toFixed(2))))}
        onZoomOut={() => setFontScale((z) => Math.max(0.85, Number((z - 0.1).toFixed(2))))}
        onBack={() => setShowExitConfirm(true)}
        onRestart={() => setShowRestartConfirm(true)}
        currentIndex={activeIndex}
        totalQuestions={preparedQuestions.length}
        dots={dots}
        onJumpTo={(idx) => setActiveIndex(idx)}
        rightFooterActions={
          <div className="flex items-center gap-2">
            {activeIndex < preparedQuestions.length - 1 && (
              <button
                type="button"
                onClick={() => setActiveIndex((i) => i + 1)}
                className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-[#1E40AF] hover:bg-blue-100 transition"
              >
                Câu tiếp theo
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="inline-flex min-w-[110px] items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#1B3796] transition"
            >
              <Send className="h-3.5 w-3.5" />
              Nộp bài
            </button>
          </div>
        }
      >
        {/* Question Card Content (Exact Screenshot Style) */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[1em] font-extrabold text-slate-900">
                Câu {activeIndex + 1}
              </span>
              <span className="text-xs font-medium text-slate-400">
                {currentQuestion.points} điểm
              </span>
            </div>
            <p className="whitespace-pre-line text-[0.95em] leading-relaxed text-slate-700">
              {currentQuestion.content}
            </p>
          </div>

          {/* Signature Horizontal Divider */}
          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-slate-100" />
            <span className="text-xs font-semibold text-slate-600">{dividerLabel}</span>
            <div className="h-px flex-1 bg-slate-100" />
          </div>

          {/* MULTIPLE CHOICE VERTICAL CIRCLE + PILL ROWS */}
          {currentQuestion.type === 'multiple_choice' && currentQuestion.options && (
            <div className="space-y-3">
              {currentQuestion.options.map((opt) => {
                const selected = ans?.selectedOptionId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMultipleChoiceAnswer(currentQuestion.id, opt.id)}
                    className="group flex w-full items-center gap-3 text-left transition"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold transition ${
                        selected
                          ? 'border-[#1E40AF] bg-[#1E40AF] text-white shadow-xs'
                          : 'border-slate-300 bg-white text-slate-800 group-hover:border-[#1E40AF] group-hover:text-[#1E40AF]'
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-lg border px-4 py-2 text-[0.92em] leading-snug shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition ${
                        selected
                          ? 'border-[#1E40AF] bg-blue-50/70 text-[#1E3A8A] font-semibold ring-1 ring-[#1E40AF]/20'
                          : 'border-slate-200/90 bg-white text-slate-700 group-hover:border-[#1E40AF]/60 group-hover:bg-blue-50/30'
                      }`}
                    >
                      {opt.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* TRUE / FALSE 4-ITEM MATRIX */}
          {currentQuestion.type === 'true_false' && currentQuestion.trueFalseItems && (
            <div className="space-y-2.5">
              {currentQuestion.trueFalseItems.map((it) => {
                const val = ans?.trueFalseSelections?.[it.id];
                return (
                  <div
                    key={it.id}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="text-[0.92em] text-slate-800">
                      <strong className="text-[#1E40AF]">{it.label})</strong> {it.text}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: {
                              questionId: currentQuestion.id,
                              trueFalseSelections: {
                                ...(prev[currentQuestion.id]?.trueFalseSelections || {}),
                                [it.id]: true,
                              },
                            },
                          }))
                        }
                        className={`rounded-lg border px-3.5 py-1.5 text-xs font-bold transition ${
                          val === true
                            ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                        }`}
                      >
                        Đúng
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: {
                              questionId: currentQuestion.id,
                              trueFalseSelections: {
                                ...(prev[currentQuestion.id]?.trueFalseSelections || {}),
                                [it.id]: false,
                              },
                            },
                          }))
                        }
                        className={`rounded-lg border px-3.5 py-1.5 text-xs font-bold transition ${
                          val === false
                            ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                        }`}
                      >
                        Sai
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* SHORT ANSWER INPUT */}
          {currentQuestion.type === 'short_answer' && (
            <div>
              <input
                type="text"
                value={ans?.textAnswer || ''}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [currentQuestion.id]: {
                      questionId: currentQuestion.id,
                      textAnswer: e.target.value,
                    },
                  }))
                }
                placeholder="Nhập đáp án ngắn của bạn..."
                className="w-full max-w-md rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-[#1E40AF] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
              />
            </div>
          )}
        </div>
      </AzotaQuizShell>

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
              Hệ thống Azota ghi nhận bạn vừa rời khỏi màn hình làm bài (
              <strong className="text-rose-600">Lần thứ {tabSwitches}</strong>). Cảnh báo này đã được đồng bộ tới giáo viên.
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
                  Sau khi nộp bài, kết quả sẽ được chấm và gửi ngay cho giáo viên.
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
                <div className="text-slate-400">Đánh dấu</div>
                <div className="mt-0.5 text-base font-extrabold text-amber-600">
                  {flaggedCount}
                </div>
              </div>
            </div>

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

      {/* CONFIRM RESTART MODAL */}
      {showRestartConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              Bắt đầu làm lại bài thi?
            </h3>
            <p className="text-xs text-slate-600">
              Toàn bộ đáp án bạn đã chọn sẽ được xóa và thời gian sẽ đặt lại từ đầu.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowRestartConfirm(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                onClick={() => {
                  setShowRestartConfirm(false);
                  startFreshAttempt();
                  notify('Đã đặt lại bài thi từ Câu 1', 'info');
                }}
                className="rounded-xl bg-[#1E40AF] px-4 py-2 text-xs font-bold text-white"
              >
                Bắt đầu lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM EXIT MODAL */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              Thoát khỏi phòng thi?
            </h3>
            <p className="text-xs text-slate-600">
              Bài làm chưa nộp sẽ không được lưu. Bạn có chắc muốn quay lại danh sách đề thi không?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Ở lại làm tiếp
              </button>
              <button
                onClick={() => {
                  setShowExitConfirm(false);
                  reportExamPresence({ sessionId: liveSessionIdRef.current, status: 'leave' });
                  setView('exam_center');
                }}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white"
              >
                Thoát phòng thi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
