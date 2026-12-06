import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  Lightbulb,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import type { Question, StudentAnswer } from '../types/azota';
import { formatTimeMMSS, gradeQuestion } from '../utils/examParser';
import { playTone } from '../utils/soundFx';
import { AzotaLogo } from './AzotaLayout';
import { AzotaQuizShell } from './AzotaQuizShell';
import type { QuestionDotItem } from './AzotaQuizShell';

interface SolvedInfo {
  hadMistake: boolean;
  revealed: boolean;
  attempts: number;
}

export const PracticeSessionView: React.FC = () => {
  const {
    currentUser,
    studentName,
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

  // Track wrong option IDs tried per question (retry-on-wrong enabled!)
  const [wrongTriedOpts, setWrongTriedOpts] = useState<Record<string, string[]>>({});
  const [retryNotice, setRetryNotice] = useState<Record<string, string>>({});
  const [solvedMap, setSolvedMap] = useState<Record<string, SolvedInfo>>({});
  const [recordedFirstAttempt, setRecordedFirstAttempt] = useState<Record<string, boolean>>({});
  const [showHintMap, setShowHintMap] = useState<Record<string, boolean>>({});

  // UI controls (Zoom, Sound)
  const [fontScale, setFontScale] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Practice Timer (0 = Không giới hạn, >0 = live countdown)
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

  const [finished, setFinished] = useState(false);
  const [timeExpired, setTimeExpired] = useState(false);
  const finishedRef = useRef(false);

  const resetSessionState = useCallback((mins: number) => {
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
    setFinished(false);
    setTimeExpired(false);
    finishedRef.current = false;
  }, []);

  useEffect(() => {
    resetSessionState(activePracticeSession?.durationMinutes ?? 0);
  }, [activePracticeSession, resetSessionState]);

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

  const questions = activePracticeSession?.questions || [];
  const q = questions[currentIdx];

  const handleSelectMC = useCallback(
    (optionId: string) => {
      if (!q || solvedMap[q.id]) return;
      if ((wrongTriedOpts[q.id] || []).includes(optionId)) return;
      if (soundEnabled) playTone('select');
      setAnswers((prev) => ({
        ...prev,
        [q.id]: { questionId: q.id, selectedOptionId: optionId },
      }));
    },
    [q, solvedMap, wrongTriedOpts, soundEnabled]
  );

  const handleCheckCurrent = useCallback(() => {
    if (!q) return;

    // If already solved, Enter/button advances to next question (or finishes)
    if (solvedMap[q.id]) {
      if (currentIdx < questions.length - 1) {
        setCurrentIdx((i) => i + 1);
      } else {
        handleFinishSession(false);
      }
      return;
    }

    const ans = answers[q.id];
    const prevWrong = wrongTriedOpts[q.id] || [];

    if (q.type === 'multiple_choice') {
      const selectedId = ans?.selectedOptionId;
      if (!selectedId) return;
      if (selectedId === q.correctOptionId) {
        if (soundEnabled) playTone('correct');
        setSolvedMap((prev) => ({
          ...prev,
          [q.id]: {
            hadMistake: prevWrong.length > 0,
            revealed: false,
            attempts: prevWrong.length + 1,
          },
        }));
        setRetryNotice((prev) => {
          const next = { ...prev };
          delete next[q.id];
          return next;
        });
        if (!recordedFirstAttempt[q.id]) {
          setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
          recordPracticeAnswer(q.id, true);
        }
      } else {
        // WRONG -> mark chosen option red, clear selection so user can pick again!
        if (soundEnabled) playTone('wrong');
        const chosenOpt = q.options?.find((o) => o.id === selectedId);
        if (!prevWrong.includes(selectedId)) {
          setWrongTriedOpts((prev) => ({
            ...prev,
            [q.id]: [...prevWrong, selectedId],
          }));
        }
        setAnswers((prev) => ({
          ...prev,
          [q.id]: { questionId: q.id, selectedOptionId: undefined },
        }));
        setRetryNotice((prev) => ({
          ...prev,
          [q.id]: `Đáp án ${chosenOpt?.label || ''} chưa chính xác! Bạn có thể chọn lại đáp án khác rồi bấm Kiểm tra.`,
        }));
        if (!recordedFirstAttempt[q.id]) {
          setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
          recordPracticeAnswer(q.id, false);
        }
      }
      return;
    }

    // True/False & Short Answer
    const graded = gradeQuestion(q, ans);
    if (graded.status === 'correct') {
      if (soundEnabled) playTone('correct');
      setSolvedMap((prev) => ({
        ...prev,
        [q.id]: {
          hadMistake: prevWrong.length > 0,
          revealed: false,
          attempts: prevWrong.length + 1,
        },
      }));
      setRetryNotice((prev) => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
      if (!recordedFirstAttempt[q.id]) {
        setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
        recordPracticeAnswer(q.id, true);
      }
    } else {
      if (soundEnabled) playTone('wrong');
      setWrongTriedOpts((prev) => ({
        ...prev,
        [q.id]: [...prevWrong, `try_${Date.now()}`],
      }));
      if (q.type === 'true_false' && q.trueFalseItems) {
        const sel = ans?.trueFalseSelections || {};
        const rightItems = q.trueFalseItems.filter((it) => sel[it.id] === it.isTrue).length;
        setRetryNotice((prev) => ({
          ...prev,
          [q.id]: `Bạn mới chọn đúng ${rightItems}/${q.trueFalseItems!.length} mệnh đề. Hãy sửa lại rồi bấm Kiểm tra!`,
        }));
      } else {
        setRetryNotice((prev) => ({
          ...prev,
          [q.id]: 'Câu trả lời chưa chính xác! Hãy nhập lại đáp án khác rồi bấm Kiểm tra.',
        }));
      }
      if (!recordedFirstAttempt[q.id]) {
        setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
        recordPracticeAnswer(q.id, false);
      }
    }
  }, [
    q,
    solvedMap,
    currentIdx,
    questions.length,
    answers,
    wrongTriedOpts,
    soundEnabled,
    recordedFirstAttempt,
    recordPracticeAnswer,
    handleFinishSession,
  ]);

  const handleSkipQuestion = useCallback(() => {
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      handleFinishSession(false);
    }
  }, [currentIdx, questions.length, handleFinishSession]);

  // Keyboard shortcuts matching screenshot: 1..4 -> A..D, Enter -> Kiểm tra / Tiếp theo, Esc -> Bỏ qua
  useEffect(() => {
    if (!activePracticeSession || finished || !q) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkipQuestion();
        return;
      }
      if (e.key === 'Enter') {
        if (inInput && q.type !== 'short_answer') return;
        e.preventDefault();
        handleCheckCurrent();
        return;
      }
      if (inInput) return;

      if (q.type === 'multiple_choice' && q.options && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (q.options[idx]) {
          e.preventDefault();
          handleSelectMC(q.options[idx].id);
        }
      } else if (e.key === 'ArrowRight' && currentIdx < questions.length - 1) {
        setCurrentIdx((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIdx > 0) {
        setCurrentIdx((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePracticeSession,
    finished,
    q,
    currentIdx,
    questions.length,
    handleSelectMC,
    handleCheckCurrent,
    handleSkipQuestion,
  ]);

  if (!activePracticeSession || questions.length === 0 || !q) {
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

  const hasCurrentInput = (() => {
    if (q.type === 'multiple_choice') return Boolean(ans?.selectedOptionId);
    if (q.type === 'true_false') return Object.keys(ans?.trueFalseSelections || {}).length > 0;
    return Boolean(ans?.textAnswer && ans.textAnswer.trim().length > 0);
  })();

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
        : 'Đã chuyển sang chế độ Không giới hạn thời gian',
      'info'
    );
  };

  const handleRevealAnswer = () => {
    if (solved) return;
    setSolvedMap((prev) => ({
      ...prev,
      [q.id]: { hadMistake: true, revealed: true, attempts: triedWrong.length + 1 },
    }));
    setRetryNotice((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    if (!recordedFirstAttempt[q.id]) {
      setRecordedFirstAttempt((prev) => ({ ...prev, [q.id]: true }));
      recordPracticeAnswer(q.id, false);
    }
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
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-5">
          <AzotaLogo dark />
          <button
            onClick={() => setView('practice_hub')}
            className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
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
                <div className="text-xs text-slate-500">Đúng lần đầu</div>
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

  // Build inline footer dots matching screenshot (✓ green, ✕ red, ○ current, o upcoming)
  const dots: QuestionDotItem[] = questions.map((item, idx) => {
    const st = solvedMap[item.id];
    const hasWrong = (wrongTriedOpts[item.id]?.length || 0) > 0;
    let status: QuestionDotItem['status'] = 'unanswered';
    if (st) {
      status = st.hadMistake || st.revealed ? 'wrong' : 'correct';
    } else if (hasWrong) {
      status = 'wrong';
    }
    return {
      id: item.id,
      index: idx,
      status,
      flagged: practiceStats.bookmarkedQuestionIds.includes(item.id),
    };
  });

  const displayName = currentUser?.fullName || studentName || 'Học sinh luyện tập';
  const timerText =
    timerMinutes > 0
      ? `${formatTimeMMSS(remainingSeconds)}${timerPaused ? ' (Tạm dừng)' : ''}`
      : 'Không giới hạn';
  const timerUrgency =
    timerMinutes > 0 && remainingSeconds <= 30
      ? 'critical'
      : timerMinutes > 0 && remainingSeconds <= 120
      ? 'warning'
      : 'normal';

  const dividerLabel =
    q.type === 'multiple_choice'
      ? 'Chọn một đáp án đúng'
      : q.type === 'true_false'
      ? 'Chọn Đúng hoặc Sai cho mỗi mệnh đề'
      : 'Nhập câu trả lời ngắn chính xác';

  const timerPopover = timerEditorOpen ? (
    <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl z-50 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-extrabold text-slate-800">
          Chỉnh số phút luyện tập
        </span>
        {timerMinutes > 0 && (
          <button
            type="button"
            onClick={() => setTimerPaused((p) => !p)}
            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
          >
            {timerPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {timerPaused ? 'Tiếp' : 'Dừng'}
          </button>
        )}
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
            {m === 0 ? 'Không giới hạn' : `${m}p`}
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
  ) : null;

  return (
    <AzotaQuizShell
      mode="practice"
      studentDisplayName={displayName}
      timerText={timerText}
      timerUrgency={timerUrgency}
      onTimerClick={() => setTimerEditorOpen((o) => !o)}
      timerPopover={timerPopover}
      isFlagged={isBookmarked}
      onToggleFlag={() => toggleBookmarkQuestion(q.id)}
      soundEnabled={soundEnabled}
      onToggleSound={() => setSoundEnabled((s) => !s)}
      fontScale={fontScale}
      onZoomIn={() => setFontScale((z) => Math.min(1.35, Number((z + 0.1).toFixed(2))))}
      onZoomOut={() => setFontScale((z) => Math.max(0.85, Number((z - 0.1).toFixed(2))))}
      onBack={() => setView('practice_hub')}
      onRestart={() => {
        resetSessionState(timerMinutes);
        notify('Đã bắt đầu lại phiên luyện tập từ Câu 1', 'info');
      }}
      currentIndex={currentIdx}
      totalQuestions={questions.length}
      dots={dots}
      onJumpTo={(idx) => setCurrentIdx(idx)}
      rightFooterActions={
        <div className="flex items-center gap-2">
          {!solved && (
            <button
              type="button"
              onClick={handleRevealAnswer}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
              title="Xem đáp án và lời giải"
            >
              <Eye className="h-3.5 w-3.5" />
              Xem đáp án
            </button>
          )}
          <button
            type="button"
            disabled={!solved && !hasCurrentInput}
            onClick={handleCheckCurrent}
            className={`min-w-[116px] rounded-lg px-5 py-2 text-xs font-bold text-white shadow-xs transition ${
              solved
                ? 'bg-[#1E40AF] hover:bg-[#1B3796]'
                : hasCurrentInput
                ? 'bg-[#1E40AF] hover:bg-[#1B3796]'
                : 'bg-[#9CB0DD] cursor-not-allowed'
            }`}
          >
            {solved
              ? currentIdx < questions.length - 1
                ? 'Câu hỏi tiếp theo'
                : 'Hoàn thành'
              : 'Kiểm tra'}
          </button>
        </div>
      }
    >
      {/* Question Header matching screenshot */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="text-[1em] font-extrabold text-slate-900">
              Câu {currentIdx + 1}
            </div>
            <p className="whitespace-pre-line text-[0.95em] leading-relaxed text-slate-700">
              {q.content}
            </p>
          </div>

          {q.hint && (
            <button
              type="button"
              onClick={() =>
                setShowHintMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
              }
              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>{showHintMap[q.id] ? 'Ẩn gợi ý' : 'Gợi ý'}</span>
            </button>
          )}
        </div>

        {q.hint && showHintMap[q.id] && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            <Lightbulb className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              <strong>Gợi ý:</strong> {q.hint}
            </span>
          </div>
        )}

        {/* Signature Horizontal Divider: ────── Chọn một đáp án đúng ────── */}
        <div className="flex items-center gap-3 py-1">
          <div className="h-px flex-1 bg-slate-100" />
          <span className="text-xs font-semibold text-slate-600">{dividerLabel}</span>
          <div className="h-px flex-1 bg-slate-100" />
        </div>

        {/* MULTIPLE CHOICE VERTICAL CIRCLE + PILL ROWS (EXACT SCREENSHOT LAYOUT) */}
        {q.type === 'multiple_choice' && q.options && (
          <div className="space-y-3">
            {q.options.map((opt) => {
              const isSelected = ans?.selectedOptionId === opt.id;
              const isWrongTried = triedWrong.includes(opt.id);
              const isRightOpt = opt.id === q.correctOptionId;

              let circleCls =
                'border-slate-300 bg-white text-slate-800 group-hover:border-[#1E40AF] group-hover:text-[#1E40AF]';
              let pillCls =
                'border-slate-200/90 bg-white text-slate-700 group-hover:border-[#1E40AF]/60 group-hover:bg-blue-50/30';

              if (solved) {
                if (isRightOpt) {
                  circleCls = 'border-emerald-500 bg-emerald-500 text-white';
                  pillCls = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                } else if (isWrongTried) {
                  circleCls = 'border-rose-500 bg-rose-500 text-white';
                  pillCls = 'border-rose-300 bg-rose-50 text-rose-800';
                } else {
                  circleCls = 'border-slate-200 bg-slate-50 text-slate-400';
                  pillCls = 'border-slate-200 bg-slate-50/60 text-slate-400';
                }
              } else if (isWrongTried) {
                circleCls = 'border-rose-500 bg-rose-500 text-white';
                pillCls = 'border-rose-300 bg-rose-50 text-rose-800';
              } else if (isSelected) {
                circleCls = 'border-[#1E40AF] bg-[#1E40AF] text-white shadow-xs';
                pillCls =
                  'border-[#1E40AF] bg-blue-50/70 text-[#1E3A8A] font-semibold ring-1 ring-[#1E40AF]/20';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(solved) || isWrongTried}
                  onClick={() => handleSelectMC(opt.id)}
                  className={`group flex w-full items-center gap-3 text-left transition ${
                    isWrongTried ? 'cursor-not-allowed' : ''
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold transition ${circleCls}`}
                  >
                    {opt.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-[0.92em] leading-snug shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition ${pillCls}`}
                  >
                    <span>{opt.text}</span>
                    {isWrongTried && (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                    {solved && isRightOpt && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* TRUE / FALSE 4-ITEM MATRIX */}
        {q.type === 'true_false' && q.trueFalseItems && (
          <div className="space-y-2.5">
            {q.trueFalseItems.map((it) => {
              const chosen = ans?.trueFalseSelections?.[it.id];
              const isRight = solved ? chosen === it.isTrue : null;
              return (
                <div
                  key={it.id}
                  className={`flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between ${
                    solved
                      ? isRight
                        ? 'border-emerald-300 bg-emerald-50/70'
                        : 'border-rose-300 bg-rose-50/70'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="text-[0.92em] text-slate-800">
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
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: {
                            questionId: q.id,
                            trueFalseSelections: {
                              ...(prev[q.id]?.trueFalseSelections || {}),
                              [it.id]: true,
                            },
                          },
                        }))
                      }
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
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: {
                            questionId: q.id,
                            trueFalseSelections: {
                              ...(prev[q.id]?.trueFalseSelections || {}),
                              [it.id]: false,
                            },
                          },
                        }))
                      }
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
          </div>
        )}

        {/* SHORT ANSWER INPUT */}
        {q.type === 'short_answer' && (
          <div className="space-y-2">
            <input
              type="text"
              disabled={Boolean(solved)}
              value={ans?.textAnswer || ''}
              onChange={(e) =>
                setAnswers((prev) => ({
                  ...prev,
                  [q.id]: { questionId: q.id, textAnswer: e.target.value },
                }))
              }
              placeholder="Nhập đáp án ngắn của bạn rồi bấm Kiểm tra (hoặc nhấn Enter)..."
              className="w-full max-w-md rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-[#1E40AF] focus:border-[#1E40AF] focus:outline-none disabled:bg-slate-100"
            />
            {solved && q.correctTextAnswers && (
              <div className="text-xs font-bold text-emerald-700">
                Đáp án chính xác: {q.correctTextAnswers.join(' hoặc ')}
              </div>
            )}
          </div>
        )}

        {/* Retry Coaching Notice (when wrong — still allows picking again!) */}
        {!solved && currentRetryNotice && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{currentRetryNotice}</span>
            </div>
            <button
              type="button"
              onClick={handleRevealAnswer}
              className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
            >
              Xem đáp án
            </button>
          </div>
        )}

        {/* Solved Feedback + Detailed Explanation */}
        {solved && (
          <div
            className={`mt-2 rounded-xl border p-4 space-y-2 ${
              solved.revealed
                ? 'border-blue-200 bg-blue-50/70'
                : 'border-emerald-200 bg-emerald-50/70'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-extrabold">
              {solved.revealed ? (
                <>
                  <Eye className="h-4 w-4 text-[#1E40AF]" />
                  <span className="text-[#1E3A8A]">Đã hiển thị đáp án & lời giải chi tiết</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-emerald-800">
                    {solved.hadMistake
                      ? `Chính xác! Bạn đã tìm ra đáp án đúng sau ${solved.attempts} lần chọn.`
                      : 'Chính xác tuyệt đối! Nhấn Enter hoặc "Câu hỏi tiếp theo" để tiếp tục.'}
                  </span>
                </>
              )}
            </div>
            {q.explanation && (
              <div className="rounded-lg border border-slate-200/70 bg-white p-3 text-xs leading-relaxed text-slate-700">
                <strong className="text-[#1E40AF]">Lời giải chi tiết: </strong>
                {q.explanation}
              </div>
            )}
          </div>
        )}
      </div>
    </AzotaQuizShell>
  );
};
