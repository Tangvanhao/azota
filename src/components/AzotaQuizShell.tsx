import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ClipboardList,
  Clock,
  Maximize2,
  Minimize2,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export type QuestionDotStatus =
  | 'unanswered'
  | 'answered'
  | 'correct'
  | 'wrong'
  | 'partial';

export interface QuestionDotItem {
  id: string;
  index: number;
  status: QuestionDotStatus;
  flagged?: boolean;
  label?: string; // selected option letter e.g. 'A'
}

interface AzotaQuizShellProps {
  mode: 'exam' | 'practice';
  studentDisplayName: string;
  timerText: string;
  timerUrgency?: 'normal' | 'warning' | 'critical';
  onTimerClick?: () => void;
  timerPopover?: React.ReactNode;
  headerExtra?: React.ReactNode;

  isFlagged: boolean;
  onToggleFlag: () => void;

  soundEnabled: boolean;
  onToggleSound: () => void;

  fontScale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;

  onBack: () => void;
  onRestart: () => void;
  restartLabel?: string;

  currentIndex: number;
  totalQuestions: number;
  dots: QuestionDotItem[];
  onJumpTo: (index: number) => void;

  rightFooterActions: React.ReactNode;
  children: React.ReactNode;
}

export const AzotaQuizShell: React.FC<AzotaQuizShellProps> = ({
  mode,
  studentDisplayName,
  timerText,
  timerUrgency = 'normal',
  onTimerClick,
  timerPopover,
  headerExtra,
  isFlagged,
  onToggleFlag,
  soundEnabled,
  onToggleSound,
  fontScale,
  onZoomIn,
  onZoomOut,
  onBack,
  onRestart,
  restartLabel = 'Bắt đầu lại',
  currentIndex,
  totalQuestions,
  dots,
  onJumpTo,
  rightFooterActions,
  children,
}) => {
  const [showShortcuts, setShowShortcuts] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [gridDrawerOpen, setGridDrawerOpen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Compute a clean sliding window of inline progress dots so footer never overflows on 100+ questions
  const MAX_INLINE_DOTS = 16;
  let windowStart = 0;
  if (dots.length > MAX_INLINE_DOTS) {
    windowStart = Math.max(
      0,
      Math.min(dots.length - MAX_INLINE_DOTS, currentIndex - Math.floor(MAX_INLINE_DOTS / 2))
    );
  }
  const visibleDots = dots.slice(windowStart, windowStart + MAX_INLINE_DOTS);

  const timerColor =
    timerUrgency === 'critical'
      ? 'text-rose-600 animate-pulse-soft font-extrabold'
      : timerUrgency === 'warning'
      ? 'text-amber-600 font-bold'
      : 'text-slate-700 font-semibold';

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F5F9] text-slate-800">
      {/* ==================== TOP HEADER BAR (MATCHING AZOTA SCREENSHOT) ==================== */}
      <header className="sticky top-0 z-40 h-14 border-b border-slate-200/90 bg-white px-3 sm:px-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2">
          {/* Left: < Quay lại */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-slate-50 hover:text-[#1E40AF] transition"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Quay lại</span>
            </button>
          </div>

          {/* Center: Thí sinh: Tên học sinh */}
          <div className="hidden sm:flex items-center gap-1.5 text-sm min-w-0">
            <span className="text-slate-500">Thí sinh:</span>
            <span className="truncate font-bold text-slate-900 max-w-[260px]">
              {studentDisplayName || 'Khách tự do'}
            </span>
            {headerExtra}
          </div>

          {/* Right: Timer + Đánh dấu + Zoom Out/In + Sound + Fullscreen */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Timer */}
            <div className="relative">
              {onTimerClick ? (
                <button
                  type="button"
                  onClick={onTimerClick}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-100 transition ${timerColor}`}
                  title="Bấm để chỉnh thời gian (phút)"
                >
                  <Clock className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{timerText}</span>
                </button>
              ) : (
                <div
                  className={`inline-flex items-center gap-1.5 px-2 py-1.5 text-xs ${timerColor}`}
                >
                  <Clock className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{timerText}</span>
                </div>
              )}
              {timerPopover}
            </div>

            {/* Đánh dấu button */}
            <button
              type="button"
              onClick={onToggleFlag}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                isFlagged
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/80'
              }`}
              title="Đánh dấu câu hỏi này để xem lại"
            >
              <Bookmark
                className="h-3.5 w-3.5"
                fill={isFlagged ? 'currentColor' : 'none'}
              />
              <span className="hidden md:inline">
                {isFlagged ? 'Đã đánh dấu' : 'Đánh dấu'}
              </span>
            </button>

            {/* Zoom Out */}
            <button
              type="button"
              onClick={onZoomOut}
              disabled={fontScale <= 0.85}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 disabled:opacity-40 transition"
              title="Thu nhỏ cỡ chữ"
            >
              <ZoomOut className="h-4 w-4" />
            </button>

            {/* Zoom In */}
            <button
              type="button"
              onClick={onZoomIn}
              disabled={fontScale >= 1.35}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 disabled:opacity-40 transition"
              title="Phóng to cỡ chữ"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={onToggleSound}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                soundEnabled
                  ? 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/80'
                  : 'bg-slate-100/60 text-slate-400 hover:bg-slate-200/60'
              }`}
              title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 transition"
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* ==================== MAIN CONTENT AREA ==================== */}
      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-3.5 px-3 py-4 sm:px-5">
        {/* Keyboard Shortcuts Bar (exact match to screenshot) */}
        {showShortcuts && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-slate-600">
              <span className="font-bold text-slate-800">Phím tắt:</span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 shadow-[0_1px_0_#cbd5e1]">
                  1
                </kbd>
                <span>→ Chọn A</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 shadow-[0_1px_0_#cbd5e1]">
                  2
                </kbd>
                <span>→ Chọn B</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 shadow-[0_1px_0_#cbd5e1]">
                  3
                </kbd>
                <span>→ Chọn C</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 shadow-[0_1px_0_#cbd5e1]">
                  4
                </kbd>
                <span>→ Chọn D</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 shadow-[0_1px_0_#cbd5e1]">
                  Enter
                </kbd>
                <span>
                  → {mode === 'practice' ? 'Kiểm tra/Câu hỏi tiếp theo' : 'Câu hỏi tiếp theo'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 shadow-[0_1px_0_#cbd5e1]">
                  Esc
                </kbd>
                <span>→ Bỏ qua</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowShortcuts(false)}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-500 hover:bg-rose-100 transition"
              title="Ẩn thanh phím tắt"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Question Card Content */}
        <div
          className="rounded-xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
          style={{ fontSize: `${Math.round(fontScale * 100)}%` }}
        >
          {children}
        </div>
      </main>

      {/* ==================== STICKY BOTTOM FOOTER BAR (MATCHING AZOTA SCREENSHOT) ==================== */}
      <footer className="sticky bottom-0 z-40 border-t border-slate-200/90 bg-white px-4 py-3 shadow-[0_-2px_8px_rgba(15,23,42,0.03)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          {/* Left: Bắt đầu lại | Câu X/Y | Progress Dots */}
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E40AF] hover:text-[#1B3796] transition"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{restartLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setGridDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-[#1E40AF] hover:bg-blue-50 transition"
              title="Mở bảng danh sách tất cả câu hỏi"
            >
              <ClipboardList className="h-4 w-4" />
              <span>
                Câu {currentIndex + 1}/{totalQuestions}
              </span>
            </button>

            {/* Inline Status Dots (✓ ✕ ○ o o o...) */}
            <div className="hidden md:flex items-center gap-2">
              {windowStart > 0 && (
                <button
                  type="button"
                  onClick={() => setGridDrawerOpen(true)}
                  className="text-xs font-bold text-slate-400 hover:text-[#1E40AF]"
                >
                  ...
                </button>
              )}
              {visibleDots.map((dot) => {
                const isCur = dot.index === currentIndex;
                return (
                  <button
                    key={dot.id}
                    type="button"
                    onClick={() => onJumpTo(dot.index)}
                    title={`Câu ${dot.index + 1}${dot.label ? ` (Đã chọn ${dot.label})` : ''}${
                      dot.flagged ? ' • Đã đánh dấu' : ''
                    }`}
                    className="relative flex h-5 w-5 items-center justify-center rounded-full transition hover:scale-110"
                  >
                    {dot.status === 'correct' ? (
                      <Check
                        className={`h-3.5 w-3.5 stroke-[3] text-emerald-500 ${
                          isCur ? 'scale-125' : ''
                        }`}
                      />
                    ) : dot.status === 'wrong' ? (
                      <X
                        className={`h-3.5 w-3.5 stroke-[3] text-rose-500 ${
                          isCur ? 'scale-125' : ''
                        }`}
                      />
                    ) : dot.status === 'answered' || dot.status === 'partial' ? (
                      <span
                        className={`rounded-full bg-[#1E40AF] transition ${
                          isCur ? 'h-3.5 w-3.5 ring-2 ring-blue-300' : 'h-2.5 w-2.5'
                        }`}
                      />
                    ) : isCur ? (
                      <span className="h-3.5 w-3.5 rounded-full border-2 border-slate-500 bg-white" />
                    ) : (
                      <span className="h-2 w-2 rounded-full border border-slate-400 bg-white" />
                    )}
                    {dot.flagged && (
                      <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                    )}
                  </button>
                );
              })}
              {windowStart + MAX_INLINE_DOTS < dots.length && (
                <button
                  type="button"
                  onClick={() => setGridDrawerOpen(true)}
                  className="text-xs font-bold text-slate-400 hover:text-[#1E40AF]"
                >
                  ...
                </button>
              )}
            </div>
          </div>

          {/* Right: Action Buttons (Kiểm tra / Câu tiếp theo / Nộp bài) */}
          <div className="flex items-center gap-2 shrink-0">{rightFooterActions}</div>
        </div>
      </footer>

      {/* ==================== QUESTION GRID MODAL (OPENED BY CLICKING "Câu X/Y") ==================== */}
      {gridDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setGridDrawerOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-800">
                  Danh sách câu hỏi ({totalQuestions} câu)
                </h3>
                <p className="text-xs text-slate-500">
                  Bấm vào số thứ tự để chuyển nhanh tới câu hỏi tương ứng
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGridDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-h-[340px] overflow-y-auto pr-1">
              {dots.map((dot) => {
                const isCur = dot.index === currentIndex;
                let cls = 'border-slate-200 bg-white text-slate-700 hover:border-blue-400';
                if (dot.status === 'correct') {
                  cls = 'border-emerald-500 bg-emerald-500 text-white';
                } else if (dot.status === 'wrong') {
                  cls = 'border-rose-500 bg-rose-500 text-white';
                } else if (dot.status === 'answered' || dot.status === 'partial') {
                  cls = 'border-[#1E40AF] bg-[#1E40AF] text-white';
                }
                return (
                  <button
                    key={dot.id}
                    type="button"
                    onClick={() => {
                      onJumpTo(dot.index);
                      setGridDrawerOpen(false);
                    }}
                    className={`relative flex h-10 flex-col items-center justify-center rounded-xl border text-xs font-bold transition ${cls} ${
                      isCur ? 'ring-2 ring-[#1E40AF] ring-offset-1' : ''
                    }`}
                  >
                    <span>{dot.index + 1}</span>
                    {dot.label && (
                      <span className="text-[9px] font-extrabold opacity-90 leading-none">
                        {dot.label}
                      </span>
                    )}
                    {dot.flagged && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                {mode === 'practice' ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                      Đúng
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
                      Có chọn sai
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#1E40AF]" />
                    Đã trả lời
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs border border-slate-300 bg-white" />
                  Chưa làm
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  Đánh dấu
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGridDrawerOpen(false)}
                className="rounded-lg bg-slate-100 px-3 py-1 font-bold text-slate-700 hover:bg-slate-200"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
