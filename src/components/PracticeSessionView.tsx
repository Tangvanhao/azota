import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flame,
  Lightbulb,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import { DIFFICULTY_LABELS } from '../types/azota';
import type { Question, StudentAnswer } from '../types/azota';
import { formatTimeMMSS, gradeQuestion } from '../utils/examParser';
import { AzotaLogo } from './AzotaLayout';

interface SolvedInfo {
  hadMistake: boolean;
  revealed: boolean;
  attempts: number;
}

export const PracticeSessionView: React.FC = () => {
  const {
    activePracticeSession,
    practiceStats,
    recordPracticeAnswer,
    completePracticeSession,
    toggleBookmarkQuestion,
    openCustomPractice,
    setView,
    notify,
  } = useAzota();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, StudentAnswer>>({});

  // Track wrong option IDs tried per MC question (so wrong ones show red & user can keep picking!)
  const [wrongTriedOpts, setWrongTriedOpts] = useState<Record<string, string[]>>({});
  // Track retry prompt message for TF / Short Answer / MC when user gets it wrong
  const [retryNotice, setRetryNotice] = useState<Record<string, string>>({});
  // Track questions that are finally solved (either picked right or user clicked Reveal)
  const [solvedMap, setSolvedMap] = useState<Record<string, SolvedInfo>>({});
  // Track whether first-attempt stat was already recorded for a question
  const [recordedFirstAttempt, setRecordedFirstAttempt] = useState<Record<string, boolean>>({});

  const [showHintMap, setShowHintMap] = useState<Record<string, boolean>>({});

  // Timer state (supports both countdown minutes & unlimited elapsed)
  const [timerMinutes, setTimerMinutes] = useState<number>(
    activePracticeSession?.durationMinutes ?? 0
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    (activePracticeSession?.durationMinutes ?? 0) * 60
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);
  const [timerEditorOpen, setTimerEditorOpen] = useState(false);
  const [customMinutesInput, setCustomMinutesInput] = useState<string>(
    String(activePracticeSession?.durationMinutes ?? 15)
  );

  const [sessionStreak, setSessionStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [timeExpired, setTimeExpired] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    const mins = activePracticeSession?.durationMinutes ?? 0;
    setCurrentIdx(0);
    setAnswers({});
    setWrongTriedOpts({});
    setRetryNotice({});
    setSolvedMap({});
    setRecordedFirstAttempt({});
    setShowHintMap({});
    setTimerMinutes(mins);
    setRemainingSeconds(mins * 60);
    setCustomMinutesInput(String(mins || 15));
    setElapsedSeconds(0);
    setTimerPaused(false);
    setTimerEditorOpen(false);
    setSessionStreak(0);
    setFinished(false);
    setTimeExpired(false);
    finishedRef.current = false;
  }, [activePracticeSession]);

  const handleFinishSession = useCallback(
    (autoByTimer = false) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      completePracticeSession();
      setTimeExpired(autoByTimer);
      setFinished(true);
      if (autoByTimer) {
        notify('Đã hết thời gian luyện tập! Xem bảng tổng kết của bạn nhé.', 'warning');
      }
    },
    [completePracticeSession, notify]
  );

  useEffect(() => {
    if (!activePracticeSession || finished || timerPaused) return;
    const t = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      if (timerMinutes > 0) {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(t);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [activePracticeSession, finished, timerPaused, timerMinutes]);

  useEffect(() => {
    if (
      activePracticeSession &&
      !finished &&
      timerMinutes > 0 &&
      remainingSeconds === 0 &&
      elapsedSeconds > 0
    ) {
      handleFinishSession(true);
    }
  }, [
    activePracticeSession,
    finished,
    timerMinutes,
    remainingSeconds,
    elapsedSeconds,
    handleFinishSession,
  ]);

  if (!activePracticeSession || activePracticeSession.questions.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <p className="text-lg font-bold text-slate-700">Chưa có phiên luyện tập nào.</p>
        <button
          onClick={() => setView('practice_hub')}
          className="mt-4 rounded-xl bg-[#1E40AF] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Quay lại Trung tâm Luyện tập
        </button>
      </div>
    );
  }

  const questions = activePracticeSession.questions;
  const q = questions[currentIdx];
  const solved = solvedMap[q.id];
  const ans = answers[q.id];
  const triedWrong = wrongTriedOpts[q.id] || [];
  const currentRetryNotice = retryNotice[q.id];
  const isBookmarked = practiceStats.bookmarkedQuestionIds.includes(q.id);

  const solvedCount = Object.keys(solvedMap).length;
  const firstTryCorrectCount = Object.values(solvedMap).filter(
    (s) => !s.hadMistake && !s.revealed
  ).length;
  const totalAttemptedCount = Object.keys(recordedFirstAttempt).length;
  const sessionAccuracy =
    totalAttemptedCount > 0
      ? Math.round((firstTryCorrectCount / totalAttemptedCount) * 100)
      : 0;

  const applyTimerMinutes = (mins: number) => {
    const clean = Math.max(0, Math.min(240, Math.floor(mins)));
    setTimerMinutes(clean);
    setRemainingSeconds(clean * 60);
    setCustomMinutesInput(String(clean));
    setTimerPaused(false);
    setTimerEditorOpen(false);
    notify(
      clean > 0
        ? `Đã cài đồng hồ luyện tập: ${clean} phút`
        : 'Đã chuyển sang chế độ luyện tập không giới hạn thời gian',
      'info'
    );
  };

  // ==================== MULTIPLE CHOICE: CLICK WRONG -> RETRY ALLOWED! ====================
  const handleSelectMC = (optionId: string) => {
    if (solved) return;
    const isCorrect = optionId === q.correctOptionId;
    const prevWrong = wrongTriedOpts[q.id] || [];

    if (isCorrect) {
      setAnswers((prev) => ({
        ...prev,
        [q.id]: { questionId: q.id, selectedOptionId: optionId },
      }));
      const hadMistake = prevWrong.length > 0;
      setSolvedMap((prev) => ({
        ...prev,
        [q.id]: { hadMistake, revealed: false, attempts: prevWrong.length + 1 },
      }));
      setRetryNotice((prev) => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
      if (!recordedFirstAttempt[q.id]) {
        setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
        recordPracticeAnswer(q.id, true);
        setSessionStreak((s) => s + 1);
      }
    } else {
      // WRONG CHOICE -> Mark this specific option red, keep other options clickable!
      if (!prevWrong.includes(optionId)) {
        const chosenOpt = q.options?.find((o) => o.id === optionId);
        setWrongTriedOpts((prev) => ({
          ...prev,
          [q.id]: [...prevWrong, optionId],
        }));
        setRetryNotice((prev) => ({
          ...prev,
          [q.id]: `Đáp án ${chosenOpt?.label || ''} chưa chính xác! Bạn hãy chọn lại đáp án khác hoặc bấm "Xem gợi ý".`,
        }));
        if (!recordedFirstAttempt[q.id]) {
          setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
          recordPracticeAnswer(q.id, false);
          setSessionStreak(0);
        }
      }
    }
  };

  // ==================== TRUE/FALSE & SHORT ANSWER: CHECK -> RETRY ALLOWED! ====================
  const handleSelectTF = (itemId: string, val: boolean) => {
    if (solved) return;
    setAnswers((prev) => ({
      ...prev,
      [q.id]: {
        questionId: q.id,
        trueFalseSelections: {
          ...(prev[q.id]?.trueFalseSelections || {}),
          [itemId]: val,
        },
      },
    }));
  };

  const handleShortText = (val: string) => {
    if (solved) return;
    setAnswers((prev) => ({
      ...prev,
      [q.id]: { questionId: q.id, textAnswer: val },
    }));
  };

  const handleCheckEditableQuestion = () => {
    if (solved) return;
    const graded = gradeQuestion(q, answers[q.id]);
    const prevAttempts = (wrongTriedOpts[q.id]?.length || 0);

    if (graded.status === 'correct') {
      const hadMistake = prevAttempts > 0;
      setSolvedMap((prev) => ({
        ...prev,
        [q.id]: { hadMistake, revealed: false, attempts: prevAttempts + 1 },
      }));
      setRetryNotice((prev) => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
      if (!recordedFirstAttempt[q.id]) {
        setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
        recordPracticeAnswer(q.id, true);
        setSessionStreak((s) => s + 1);
      }
    } else {
      // Allow retrying!
      setWrongTriedOpts((prev) => ({
        ...prev,
        [q.id]: [...(prev[q.id] || []), `try_${Date.now()}`],
      }));
      if (q.type === 'true_false' && q.trueFalseItems) {
        const sel = answers[q.id]?.trueFalseSelections || {};
        const rightItems = q.trueFalseItems.filter((it) => sel[it.id] === it.isTrue).length;
        setRetryNotice((prev) => ({
          ...prev,
          [q.id]: `Bạn mới chọn đúng ${rightItems}/${q.trueFalseItems!.length} mệnh đề. Hãy điều chỉnh lại các ý chưa đúng rồi bấm "Kiểm tra lại"!`,
        }));
      } else {
        setRetryNotice((prev) => ({
          ...prev,
          [q.id]: 'Câu trả lời chưa chính xác! Hãy kiểm tra lại phép tính và nhập lại đáp án nhé.',
        }));
      }
      if (!recordedFirstAttempt[q.id]) {
        setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
        recordPracticeAnswer(q.id, false);
        setSessionStreak(0);
      }
    }
  };

  const handleRevealAnswer = () => {
    if (solved) return;
    setSolvedMap((prev) => ({
      ...prev,
      [q.id]: { hadMistake: true, revealed: true, attempts: (wrongTriedOpts[q.id]?.length || 0) + 1 },
    }));
    setRetryNotice((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    if (!recordedFirstAttempt[q.id]) {
      setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
      recordPracticeAnswer(q.id, false);
      setSessionStreak(0);
    }
  };

  const handleResetCurrentQuestion = () => {
    setSolvedMap((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    setWrongTriedOpts((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    setRetryNotice((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
  };

  const mistakeQuestions: Question[] = questions.filter((item) => {
    const s = solvedMap[item.id];
    const w = wrongTriedOpts[item.id];
    return (s && (s.hadMistake || s.revealed)) || (w && w.length > 0);
  });

  // ==================== PRACTICE COMPLETION SUMMARY ====================
  if (finished) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <AzotaLogo dark />
          <button
            onClick={() => setView('practice_hub')}
            className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Về Trung tâm Luyện tập
          </button>
        </header>

        <main className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <Award className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-2xl font-extrabold text-slate-900">
              {timeExpired ? 'Hết giờ luyện tập!' : 'Hoàn thành phiên luyện tập!'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{activePracticeSession.title}</p>

            <div className="mt-6 grid grid-cols-3 gap-3 rounded-2xl bg-slate-50 p-4">
              <div>
                <div className="text-xs text-slate-500">Đã giải xong</div>
                <div className="mt-1 text-2xl font-extrabold text-emerald-600">
                  {solvedCount}/{questions.length}
                </div>
              </div>
              <div className="border-x border-slate-200">
                <div className="text-xs text-slate-500">Đúng ngay lần đầu</div>
                <div className="mt-1 text-2xl font-extrabold text-[#1E40AF]">
                  {sessionAccuracy}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Thời gian học</div>
                <div className="mt-1 text-2xl font-extrabold text-slate-800">
                  {formatTimeMMSS(elapsedSeconds)}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {mistakeQuestions.length > 0 && (
                <button
                  onClick={() =>
                    openCustomPractice({
                      title: `Ôn lại ${mistakeQuestions.length} câu từng chọn sai`,
                      subtitle: activePracticeSession.title,
                      questions: mistakeQuestions,
                      durationMinutes: timerMinutes,
                      shuffleQuestions: true,
                      shuffleAnswers: true,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700 transition"
                >
                  <RotateCcw className="h-4 w-4" />
                  Luyện lại {mistakeQuestions.length} câu từng sai
                </button>
              )}
              <button
                onClick={() =>
                  openCustomPractice({
                    ...activePracticeSession,
                    questions: [...questions],
                    durationMinutes: timerMinutes,
                    shuffleQuestions: true,
                    shuffleAnswers: true,
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                <Sparkles className="h-4 w-4 text-[#1E40AF]" />
                Luyện lại (Trộn mới)
              </button>
              <button
                onClick={() => setView('practice_hub')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1B3796] transition"
              >
                Xong
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const diff = DIFFICULTY_LABELS[q.difficulty];
  const isLowTimer = timerMinutes > 0 && remainingSeconds <= 120;
  const isCritTimer = timerMinutes > 0 && remainingSeconds <= 30;

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col">
      {/* Top Practice Bar with Editable Minutes Countdown Timer */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setView('practice_hub')}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              title="Thoát phiên luyện tập"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-emerald-600">
                <Sparkles className="h-3.5 w-3.5" />
                Luyện tập • Chọn sai được chọn lại
              </div>
              <h1 className="truncate text-sm font-extrabold text-slate-800">
                {activePracticeSession.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-extrabold text-amber-700">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              {sessionStreak}
            </span>

            {/* Interactive Practice Timer + Inline Minutes Editor */}
            <div className="relative">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTimerEditorOpen((o) => !o)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-xs font-extrabold transition ${
                    isCritTimer
                      ? 'border-rose-300 bg-rose-50 text-rose-600 animate-pulse-soft'
                      : isLowTimer
                      ? 'border-amber-300 bg-amber-50 text-amber-700'
                      : timerMinutes > 0
                      ? 'border-blue-200 bg-blue-50 text-[#1E40AF]'
                      : 'border-slate-200 bg-slate-100 text-slate-700'
                  }`}
                  title="Bấm để chỉnh số phút luyện tập"
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    {timerMinutes > 0
                      ? formatTimeMMSS(remainingSeconds)
                      : formatTimeMMSS(elapsedSeconds)}
                  </span>
                  <Settings2 className="h-3 w-3 opacity-70" />
                </button>

                {timerMinutes > 0 && (
                  <button
                    type="button"
                    onClick={() => setTimerPaused((p) => !p)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                    title={timerPaused ? 'Tiếp tục đếm giờ' : 'Tạm dừng đồng hồ'}
                  >
                    {timerPaused ? (
                      <Play className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Pause className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>

              {timerEditorOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl z-50 space-y-3">
                  <div className="text-xs font-extrabold text-slate-800">
                    Chỉnh số phút luyện tập
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 5, 10, 15, 30, 45].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => applyTimerMinutes(m)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          timerMinutes === m
                            ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300'
                        }`}
                      >
                        {m === 0 ? 'Tự do' : `${m}p`}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyTimerMinutes(Number(customMinutesInput) || 0);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="number"
                      min={0}
                      max={240}
                      value={customMinutesInput}
                      onChange={(e) => setCustomMinutesInput(e.target.value)}
                      placeholder="Số phút..."
                      className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-[#1E40AF] focus:border-[#1E40AF] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1B3796]"
                    >
                      Áp dụng
                    </button>
                  </form>
                </div>
              )}
            </div>

            <button
              onClick={() => handleFinishSession(false)}
              className="rounded-xl bg-[#1E40AF] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1B3796]"
            >
              Kết thúc
            </button>
          </div>
        </div>
        {/* Progress bar */}
        <div className="h-1 w-full bg-slate-100">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${(solvedCount / questions.length) * 100}%` }}
          />
        </div>
      </header>

      {/* Main Centered Practice Workspace */}
      <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-6 space-y-4">
        {/* Question Dots Strip */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-3">
          {questions.map((item, idx) => {
            const st = solvedMap[item.id];
            const hasWrong = (wrongTriedOpts[item.id]?.length || 0) > 0;
            const isCurrent = idx === currentIdx;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentIdx(idx)}
                className={`h-8 w-8 rounded-lg text-xs font-bold transition ${
                  st
                    ? st.revealed
                      ? 'bg-slate-400 text-white'
                      : st.hadMistake
                      ? 'bg-amber-500 text-white'
                      : 'bg-emerald-600 text-white'
                    : hasWrong
                    ? 'bg-rose-500 text-white'
                    : isCurrent
                    ? 'bg-[#1E40AF] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-blue-100'
                } ${isCurrent ? 'ring-2 ring-[#1E40AF] ring-offset-1' : ''}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Active Question Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#1E40AF] px-3 py-1 text-xs font-extrabold text-white">
                Câu {currentIdx + 1} / {questions.length}
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {q.subject}
              </span>
              <span
                className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${diff.bg} ${diff.color}`}
              >
                {diff.label}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {q.hint && (
                <button
                  onClick={() =>
                    setShowHintMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {showHintMap[q.id] ? 'Ẩn gợi ý' : 'Xem gợi ý'}
                </button>
              )}
              <button
                onClick={() => toggleBookmarkQuestion(q.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  isBookmarked
                    ? 'border-amber-300 bg-amber-50 text-amber-700'
                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  fill={isBookmarked ? 'currentColor' : 'none'}
                />
                {isBookmarked ? 'Đã lưu' : 'Lưu câu'}
              </button>
            </div>
          </div>

          <p className="whitespace-pre-line text-base font-bold leading-relaxed text-slate-800">
            {q.content}
          </p>

          {/* Optional Hint Box */}
          {q.hint && showHintMap[q.id] && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900">
              <Lightbulb className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <strong>Gợi ý tư duy:</strong> {q.hint}
              </div>
            </div>
          )}

          {/* MULTIPLE CHOICE OPTIONS — RETRY ENABLED! */}
          {q.type === 'multiple_choice' && q.options && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {q.options.map((opt) => {
                const isWrongTried = triedWrong.includes(opt.id);
                const isRightOption = opt.id === q.correctOptionId;

                let cardStyle =
                  'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer';
                let circleStyle = 'bg-slate-100 text-slate-700';

                if (solved) {
                  if (isRightOption) {
                    cardStyle =
                      'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-400';
                    circleStyle = 'bg-emerald-600 text-white';
                  } else if (isWrongTried) {
                    cardStyle = 'border-rose-300 bg-rose-50/70 opacity-80';
                    circleStyle = 'bg-rose-500 text-white';
                  } else {
                    cardStyle = 'border-slate-200 bg-slate-50/60 opacity-65';
                  }
                } else if (isWrongTried) {
                  cardStyle =
                    'border-rose-400 bg-rose-50 ring-1 ring-rose-300 cursor-not-allowed';
                  circleStyle = 'bg-rose-600 text-white';
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(solved) || isWrongTried}
                    onClick={() => handleSelectMC(opt.id)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition ${cardStyle}`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${circleStyle}`}
                      >
                        {opt.label}
                      </span>
                      <span className="pt-1 text-sm font-medium text-slate-800">
                        {opt.text}
                      </span>
                    </div>
                    {isWrongTried && (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                        <XCircle className="h-3.5 w-3.5" />
                        Sai
                      </span>
                    )}
                    {solved && isRightOption && (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Đúng
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* TRUE / FALSE PRACTICE — RETRY ENABLED! */}
          {q.type === 'true_false' && q.trueFalseItems && (
            <div className="space-y-2.5">
              {q.trueFalseItems.map((it) => {
                const chosen = ans?.trueFalseSelections?.[it.id];
                const isRight = solved ? chosen === it.isTrue : null;
                return (
                  <div
                    key={it.id}
                    className={`flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                      solved
                        ? isRight
                          ? 'border-emerald-300 bg-emerald-50/70'
                          : 'border-rose-300 bg-rose-50/70'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="text-sm text-slate-800">
                      <strong className="text-[#1E40AF]">{it.label})</strong> {it.text}
                      {solved && (
                        <span className="ml-2 text-xs font-bold text-emerald-700">
                          (Đáp án: {it.isTrue ? 'Đúng' : 'Sai'})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={Boolean(solved)}
                        onClick={() => handleSelectTF(it.id, true)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                          chosen === true
                            ? 'bg-[#1E40AF] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Đúng
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(solved)}
                        onClick={() => handleSelectTF(it.id, false)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                          chosen === false
                            ? 'bg-[#1E40AF] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Sai
                      </button>
                    </div>
                  </div>
                );
              })}

              {!solved && (
                <button
                  onClick={handleCheckEditableQuestion}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1B3796]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {triedWrong.length > 0 ? 'Kiểm tra lại' : 'Kiểm tra đáp án'}
                </button>
              )}
            </div>
          )}

          {/* SHORT ANSWER PRACTICE — RETRY ENABLED! */}
          {q.type === 'short_answer' && (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  disabled={Boolean(solved)}
                  value={ans?.textAnswer || ''}
                  onChange={(e) => handleShortText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !solved) handleCheckEditableQuestion();
                  }}
                  placeholder="Nhập câu trả lời của bạn rồi nhấn Kiểm tra..."
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-[#1E40AF] focus:border-[#1E40AF] focus:outline-none disabled:bg-slate-100"
                />
                {!solved && (
                  <button
                    onClick={handleCheckEditableQuestion}
                    className="rounded-xl bg-[#1E40AF] px-5 py-3 text-sm font-bold text-white hover:bg-[#1B3796]"
                  >
                    {triedWrong.length > 0 ? 'Kiểm tra lại' : 'Kiểm tra đáp án'}
                  </button>
                )}
              </div>
              {solved && q.correctTextAnswers && (
                <div className="text-sm font-bold text-emerald-700">
                  Đáp án chính xác: {q.correctTextAnswers.join(' hoặc ')}
                </div>
              )}
            </div>
          )}

          {/* LIVE RETRY FEEDBACK BANNER (when user picks wrong — still open to choose again!) */}
          {!solved && currentRetryNotice && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{currentRetryNotice}</span>
              </div>
              <button
                onClick={handleRevealAnswer}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <Eye className="h-3.5 w-3.5" />
                Xem đáp án luôn
              </button>
            </div>
          )}

          {/* Quick Reveal Button (when no mistake yet and not solved) */}
          {!solved && !currentRetryNotice && (
            <div className="flex justify-end">
              <button
                onClick={handleRevealAnswer}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-[#1E40AF]"
              >
                <Eye className="h-3.5 w-3.5" />
                Xem đáp án & lời giải luôn
              </button>
            </div>
          )}

          {/* SOLVED / REVEALED PANEL + DETAILED EXPLANATION */}
          {solved && (
            <div
              className={`rounded-2xl border p-4 space-y-2.5 ${
                solved.revealed
                  ? 'border-blue-200 bg-blue-50/70'
                  : 'border-emerald-200 bg-emerald-50/80'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-extrabold text-sm">
                  {solved.revealed ? (
                    <>
                      <Eye className="h-5 w-5 text-[#1E40AF]" />
                      <span className="text-[#1E3A8A]">
                        Đã hiển thị đáp án & lời giải chi tiết
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      <span className="text-emerald-800">
                        {solved.hadMistake
                          ? `Chính xác! Bạn đã tìm ra đáp án đúng sau ${solved.attempts} lần chọn.`
                          : 'Chính xác tuyệt đối ngay lần chọn đầu tiên!'}
                      </span>
                    </>
                  )}
                </div>

                <button
                  onClick={handleResetCurrentQuestion}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 hover:border-[#1E40AF] hover:text-[#1E40AF]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Làm lại câu này
                </button>
              </div>

              <div className="rounded-xl bg-white/95 p-3.5 text-sm leading-relaxed text-slate-700 border border-slate-200/70">
                <div className="text-xs font-bold uppercase tracking-wider text-[#1E40AF] mb-1">
                  Lời giải chi tiết
                </div>
                {q.explanation || 'Chưa có lời giải chi tiết cho câu hỏi này.'}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Prev / Next Bar */}
        <div className="flex items-center justify-between pt-1">
          <button
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            disabled={currentIdx === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Câu trước
          </button>

          {currentIdx < questions.length - 1 ? (
            <button
              onClick={() => setCurrentIdx((i) => i + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1B3796]"
            >
              Câu tiếp theo
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={() => handleFinishSession(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <Award className="h-4 w-4" />
              Xem tổng kết phiên luyện tập
            </button>
          )}
        </div>
      </main>
    </div>
  );
};
