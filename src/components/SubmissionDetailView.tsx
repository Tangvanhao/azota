import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HelpCircle,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import {
  formatDateTimeVN,
  formatTimeMMSS,
  getScoreClassification,
} from '../utils/examParser';

export const SubmissionDetailView: React.FC = () => {
  const {
    submissions,
    exams,
    activeSubmissionId,
    setView,
    openTakeExam,
    openCustomPractice,
  } = useAzota();

  const [filter, setFilter] = useState<'all' | 'correct' | 'wrong'>('all');

  const submission = useMemo(
    () => submissions.find((s) => s.id === activeSubmissionId) || submissions[0] || null,
    [submissions, activeSubmissionId]
  );

  if (!submission) {
    return (
      <div className="azota-card p-10 text-center">
        <p className="text-slate-600 font-semibold">Chưa có dữ liệu bài làm.</p>
        <button
          onClick={() => setView('results')}
          className="mt-4 rounded-xl bg-[#1E40AF] px-4 py-2 text-sm font-bold text-white"
        >
          Về Bảng điểm
        </button>
      </div>
    );
  }

  const exam = exams.find((e) => e.id === submission.examId);
  const canShowAnswers =
    !exam || exam.config.showAnswerAfterSubmit === 'immediately';
  const cls = getScoreClassification(submission.score);

  const wrongQuestions = submission.details
    .filter((d) => d.status !== 'correct')
    .map((d) => d.question);

  const filteredDetails = submission.details.filter((d) => {
    if (filter === 'correct') return d.status === 'correct';
    if (filter === 'wrong') return d.status !== 'correct';
    return true;
  });

  const scorePct = Math.min(100, Math.round((submission.score / 10) * 100));
  const strokeDash = `${(scorePct * 2.51).toFixed(1)} 251.2`;

  return (
    <div className="space-y-6">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setView('results')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại Bảng điểm
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {wrongQuestions.length > 0 && (
            <button
              onClick={() =>
                openCustomPractice({
                  title: `Luyện lại ${wrongQuestions.length} câu chưa đúng`,
                  subtitle: submission.examTitle,
                  questions: wrongQuestions,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-rose-700 transition"
            >
              <RotateCcw className="h-4 w-4" />
              Luyện lại {wrongQuestions.length} câu làm sai
            </button>
          )}
          {exam && (
            <button
              onClick={() => openTakeExam(exam.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-[#1B3796] transition"
            >
              <Play className="h-4 w-4" />
              Làm lại đề thi này
            </button>
          )}
        </div>
      </div>

      {/* Authentic Azota Score Summary Card */}
      <div className="azota-card p-6">
        <div className="flex flex-col items-center gap-6 md:flex-row">
          {/* Circular Score Gauge */}
          <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
            <svg className="h-32 w-32 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="10"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={
                  submission.score >= 8
                    ? '#10B981'
                    : submission.score >= 5
                    ? '#1E40AF'
                    : '#EF4444'
                }
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={strokeDash}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-black text-slate-900 leading-none">
                {submission.score.toFixed(1)}
              </span>
              <span className="mt-1 text-[11px] font-bold text-slate-400">/ 10 điểm</span>
            </div>
          </div>

          <div className="flex-1 text-center md:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
              <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-[#1E40AF]">
                {submission.examCode}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${cls.bg} ${cls.color}`}
              >
                Xếp loại: {cls.label}
              </span>
              {submission.tabSwitches > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-600">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Rời màn hình {submission.tabSwitches} lần
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Không phát hiện gian lận
                </span>
              )}
            </div>

            <h2 className="mt-2 text-xl font-extrabold text-slate-900">
              {submission.examTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Thí sinh: <strong className="text-slate-700">{submission.studentName}</strong> (Lớp{' '}
              {submission.studentClass}) • Nộp lúc {formatDateTimeVN(submission.submittedAt)}
            </p>

            {/* Metric Badges */}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
                <div className="text-xs font-semibold text-emerald-700">Câu đúng</div>
                <div className="mt-0.5 text-lg font-extrabold text-emerald-800">
                  {submission.correctCount}
                </div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-center">
                <div className="text-xs font-semibold text-rose-700">Câu sai / 1 phần</div>
                <div className="mt-0.5 text-lg font-extrabold text-rose-800">
                  {submission.wrongCount + submission.partialCount}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                <div className="text-xs font-semibold text-slate-500">Chưa làm</div>
                <div className="mt-0.5 text-lg font-extrabold text-slate-700">
                  {submission.unansweredCount}
                </div>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-center">
                <div className="text-xs font-semibold text-[#1E40AF]">Thời gian làm</div>
                <div className="mt-0.5 flex items-center justify-center gap-1 text-lg font-extrabold text-[#1E40AF]">
                  <Clock className="h-4 w-4" />
                  {formatTimeMMSS(submission.durationSeconds)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Answer Review */}
      {!canShowAnswers ? (
        <div className="azota-card p-8 text-center text-sm text-slate-500">
          Giáo viên đã cấu hình ẩn đáp án chi tiết cho đề thi này.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-slate-800">
              Xem lại chi tiết bài làm & Lời giải
            </h3>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
              <button
                onClick={() => setFilter('all')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  filter === 'all' ? 'bg-[#1E40AF] text-white' : 'text-slate-600'
                }`}
              >
                Tất cả ({submission.details.length})
              </button>
              <button
                onClick={() => setFilter('correct')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  filter === 'correct' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                Làm đúng ({submission.correctCount})
              </button>
              <button
                onClick={() => setFilter('wrong')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  filter === 'wrong' ? 'bg-rose-600 text-white' : 'text-slate-600'
                }`}
              >
                Sai / Chưa làm ({wrongQuestions.length})
              </button>
            </div>
          </div>

          {filteredDetails.map((detail) => {
            const origIdx = submission.details.indexOf(detail);
            const { question: q, answer: ans, status, earnedPoints, maxPoints } = detail;

            const badge =
              status === 'correct'
                ? { icon: CheckCircle2, text: 'Chính xác', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                : status === 'partial'
                ? { icon: HelpCircle, text: 'Đúng một phần', cls: 'bg-amber-50 text-amber-700 border-amber-200' }
                : status === 'unanswered'
                ? { icon: HelpCircle, text: 'Chưa trả lời', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
                : { icon: XCircle, text: 'Chưa chính xác', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
            const BadgeIcon = badge.icon;

            return (
              <div key={q.id} className="azota-card p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#1E40AF] px-2.5 py-1 text-xs font-extrabold text-white">
                      Câu {origIdx + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}
                    >
                      <BadgeIcon className="h-3.5 w-3.5" />
                      {badge.text}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-600">
                    Điểm đạt: <strong className="text-[#1E40AF]">{earnedPoints}</strong> / {maxPoints}
                  </span>
                </div>

                <p className="whitespace-pre-line text-sm font-bold text-slate-800">
                  {q.content}
                </p>

                {q.type === 'multiple_choice' && q.options && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const isCorrectOpt = opt.id === q.correctOptionId;
                      const isUserChoice = ans?.selectedOptionId === opt.id;
                      let style = 'border-slate-200 bg-white text-slate-600';
                      if (isCorrectOpt) {
                        style = 'border-emerald-400 bg-emerald-50 font-bold text-emerald-900';
                      } else if (isUserChoice && !isCorrectOpt) {
                        style = 'border-rose-400 bg-rose-50 font-semibold text-rose-800';
                      }
                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${style}`}
                        >
                          <span>
                            <strong>{opt.label}.</strong> {opt.text}
                          </span>
                          {isCorrectOpt && (
                            <span className="shrink-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Đáp án đúng
                            </span>
                          )}
                          {isUserChoice && !isCorrectOpt && (
                            <span className="shrink-0 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Bạn chọn
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.type === 'true_false' && q.trueFalseItems && (
                  <div className="space-y-1.5">
                    {q.trueFalseItems.map((it) => {
                      const userVal = ans?.trueFalseSelections?.[it.id];
                      const ok = userVal === it.isTrue;
                      return (
                        <div
                          key={it.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                            ok
                              ? 'border-emerald-200 bg-emerald-50/70'
                              : 'border-rose-200 bg-rose-50/70'
                          }`}
                        >
                          <span>
                            <strong>{it.label})</strong> {it.text}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-slate-600">
                              Bạn chọn:{' '}
                              <strong>
                                {userVal === undefined ? '—' : userVal ? 'Đúng' : 'Sai'}
                              </strong>
                            </span>
                            <span className="rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                              Đáp án: {it.isTrue ? 'Đúng' : 'Sai'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.type === 'short_answer' && (
                  <div className="flex flex-wrap gap-3 text-xs">
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                      Bài làm của bạn:{' '}
                      <strong className="text-slate-800">
                        {ans?.textAnswer?.trim() || '(Bỏ trống)'}
                      </strong>
                    </span>
                    <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800">
                      Đáp án đúng: <strong>{(q.correctTextAnswers || []).join(' | ')}</strong>
                    </span>
                  </div>
                )}

                {q.explanation && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs leading-relaxed text-slate-700">
                    <span className="font-bold text-[#1E40AF]">Lời giải chi tiết: </span>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
