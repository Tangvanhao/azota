import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookOpenCheck,
  Clock,
  Flame,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import { DIFFICULTY_LABELS, SUBJECTS } from '../types/azota';
import type { Difficulty } from '../types/azota';
import { shuffleArray } from '../utils/examParser';

const PRACTICE_TIME_PRESETS = [
  { label: 'Tự do', value: 0 },
  { label: '5 phút', value: 5 },
  { label: '10 phút', value: 10 },
  { label: '15 phút', value: 15 },
  { label: '30 phút', value: 30 },
  { label: '45 phút', value: 45 },
];

export const PracticeHubView: React.FC = () => {
  const {
    exams,
    allQuestions,
    practiceStats,
    openPracticeExam,
    openCustomPractice,
    notify,
  } = useAzota();

  const [subject, setSubject] = useState('all');
  const [difficulty, setDifficulty] = useState<'all' | Difficulty>('all');
  const [count, setCount] = useState<number>(10);
  const [practiceMinutes, setPracticeMinutes] = useState<number>(15);
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(true);
  const [shuffleAnswers, setShuffleAnswers] = useState<boolean>(true);

  const wrongQuestions = useMemo(
    () =>
      allQuestions.filter((q) => practiceStats.wrongQuestionIds.includes(q.id)),
    [allQuestions, practiceStats.wrongQuestionIds]
  );

  const bookmarkedQuestions = useMemo(
    () =>
      allQuestions.filter((q) =>
        practiceStats.bookmarkedQuestionIds.includes(q.id)
      ),
    [allQuestions, practiceStats.bookmarkedQuestionIds]
  );

  const matchingPool = useMemo(() => {
    return allQuestions.filter((q) => {
      if (subject !== 'all' && q.subject !== subject) return false;
      if (difficulty !== 'all' && q.difficulty !== difficulty) return false;
      return true;
    });
  }, [allQuestions, subject, difficulty]);

  const accuracy =
    practiceStats.totalAnswered > 0
      ? Math.round((practiceStats.totalCorrect / practiceStats.totalAnswered) * 100)
      : 0;

  const handleStartCustom = () => {
    if (matchingPool.length === 0) {
      notify('Không có câu hỏi nào khớp với bộ lọc bạn chọn.', 'warning');
      return;
    }
    const pool = shuffleQuestions ? shuffleArray(matchingPool) : matchingPool;
    const picked = count === 0 ? pool : pool.slice(0, Math.min(count, pool.length));
    openCustomPractice({
      title: `Luyện tập ${subject === 'all' ? 'Tổng hợp' : subject}`,
      subtitle: `${picked.length} câu hỏi • Mức độ: ${
        difficulty === 'all' ? 'Tất cả' : DIFFICULTY_LABELS[difficulty].label
      }`,
      questions: picked,
      durationMinutes: Math.max(0, Number(practiceMinutes) || 0),
      shuffleQuestions: false, // already sliced above
      shuffleAnswers,
    });
  };

  const handlePracticeWrong = () => {
    if (wrongQuestions.length === 0) {
      notify('Tuyệt vời! Bạn không còn câu làm sai nào cần ôn lại.', 'info');
      return;
    }
    openCustomPractice({
      title: 'Ôn luyện các câu từng làm sai',
      subtitle: `${wrongQuestions.length} câu hỏi cần chinh phục lại để đạt 100%`,
      questions: wrongQuestions,
      durationMinutes: Math.max(0, Number(practiceMinutes) || 0),
      shuffleQuestions,
      shuffleAnswers,
    });
  };

  const handlePracticeBookmarked = () => {
    if (bookmarkedQuestions.length === 0) {
      notify('Bạn chưa đánh dấu (bookmark) câu hỏi nào.', 'info');
      return;
    }
    openCustomPractice({
      title: 'Ôn tập câu hỏi đã đánh dấu',
      subtitle: `${bookmarkedQuestions.length} câu hỏi trọng tâm bạn đã lưu`,
      questions: bookmarkedQuestions,
      durationMinutes: Math.max(0, Number(practiceMinutes) || 0),
      shuffleQuestions,
      shuffleAnswers,
    });
  };

  const practiceExams = exams.filter((e) => e.config.allowPractice);

  return (
    <div className="space-y-6">
      {/* Practice Performance Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tỷ lệ chính xác</span>
            <Target className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{accuracy}%</span>
            <span className="text-xs text-slate-500">
              ({practiceStats.totalCorrect}/{practiceStats.totalAnswered} câu)
            </span>
          </div>
        </div>

        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Chuỗi đúng liên tiếp</span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-amber-600">
              {practiceStats.currentStreak}
            </span>
            <span className="text-xs text-slate-500">
              Kỷ lục: {practiceStats.bestStreak}
            </span>
          </div>
        </div>

        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Kho câu làm sai</span>
            <AlertCircle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-rose-600">
              {wrongQuestions.length}
            </span>
            <span className="text-xs text-slate-500">câu cần ôn lại</span>
          </div>
        </div>

        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Phiên đã hoàn thành</span>
            <Trophy className="h-4 w-4 text-[#1E40AF]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#1E40AF]">
              {practiceStats.sessionsCompleted}
            </span>
            <span className="text-xs text-slate-500">
              {bookmarkedQuestions.length} câu đã lưu
            </span>
          </div>
        </div>
      </div>

      {/* Mode Highlight Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
        <div className="flex items-center gap-2.5">
          <RefreshCw className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            <strong>Chế độ luyện tập chọn lại khi sai:</strong> Khi chọn đáp án chưa đúng, hệ thống sẽ báo ngay để bạn <strong>chọn lại đáp án khác</strong> cho đến khi tìm ra đáp án chính xác kèm lời giải chi tiết!
          </span>
        </div>
      </div>

      {/* Main Split: Custom Practice Builder + Smart Drills */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Custom Practice Generator */}
        <div className="azota-card lg:col-span-7 p-6">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-800">
                Cấu hình phiên Luyện tập (Số phút & Trộn đề)
              </h3>
              <p className="text-xs text-slate-500">
                Tùy chỉnh môn học, thời gian luyện tập (phút), trộn câu hỏi & trộn đáp án A/B/C/D
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                Môn học
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
              >
                <option value="all">Tất cả môn học ({allQuestions.length} câu)</option>
                {SUBJECTS.map((s) => {
                  const c = allQuestions.filter((q) => q.subject === s).length;
                  if (c === 0) return null;
                  return (
                    <option key={s} value={s}>
                      {s} ({c} câu)
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                Mức độ câu hỏi
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'all' | Difficulty)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
              >
                <option value="all">Tất cả mức độ</option>
                {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY_LABELS[d].label}
                  </option>
                ))}
              </select>
            </div>

            {/* Practice Duration Control (Minutes) */}
            <div className="sm:col-span-2 rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Clock className="h-4 w-4 text-[#1E40AF]" />
                  Chỉnh thời gian luyện tập (phút)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={practiceMinutes}
                    onChange={(e) =>
                      setPracticeMinutes(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-20 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-center text-sm font-extrabold text-[#1E40AF] focus:border-[#1E40AF] focus:outline-none"
                  />
                  <span className="text-xs font-semibold text-slate-600">
                    {practiceMinutes > 0 ? 'phút' : '(Không giới hạn)'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRACTICE_TIME_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setPracticeMinutes(preset.value)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      practiceMinutes === preset.value
                        ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                Số câu hỏi mỗi phiên
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[5, 10, 15, 0].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCount(num)}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      count === num
                        ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                    }`}
                  >
                    {num === 0 ? 'Tất cả' : `${num} câu`}
                  </button>
                ))}
              </div>
            </div>

            {/* Shuffle Q & A toggles */}
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Shuffle className="h-3.5 w-3.5 text-[#1E40AF]" />
                  Trộn thứ tự câu hỏi
                </span>
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-4 w-4 accent-[#1E40AF]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Shuffle className="h-3.5 w-3.5 text-sky-600" />
                  Trộn đáp án A, B, C, D
                </span>
                <input
                  type="checkbox"
                  checked={shuffleAnswers}
                  onChange={(e) => setShuffleAnswers(e.target.checked)}
                  className="h-4 w-4 accent-[#1E40AF]"
                />
              </label>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">
              Tìm thấy <strong className="text-[#1E40AF]">{matchingPool.length}</strong> câu hỏi •{' '}
              Thời gian:{' '}
              <strong className="text-emerald-700">
                {practiceMinutes > 0 ? `${practiceMinutes} phút` : 'Không giới hạn'}
              </strong>
            </span>
            <button
              onClick={handleStartCustom}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 transition"
            >
              <Sparkles className="h-4 w-4" />
              Bắt đầu luyện tập
            </button>
          </div>
        </div>

        {/* Smart Focus Drills (Wrong Questions + Bookmarks) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="azota-card border-rose-200/80 bg-gradient-to-br from-white to-rose-50/40 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-800">
                    Chinh phục lại câu hay sai
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Hệ thống tự động gom các câu bạn trả lời sai khi thi hoặc luyện tập. Làm đúng ngay lần đầu sẽ tự xóa khỏi danh sách này!
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-700">
                {wrongQuestions.length}
              </span>
            </div>
            <button
              onClick={handlePracticeWrong}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 transition"
            >
              <Play className="h-3.5 w-3.5" />
              Ôn ngay {wrongQuestions.length} câu làm sai
            </button>
          </div>

          <div className="azota-card border-amber-200/80 bg-gradient-to-br from-white to-amber-50/40 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                  <Bookmark className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-800">
                    Bộ câu hỏi đã đánh dấu
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Ôn tập nhanh các câu hỏi khó, câu tủ hoặc câu quan trọng bạn đã bấm lưu Bookmark.
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-700">
                {bookmarkedQuestions.length}
              </span>
            </div>
            <button
              onClick={handlePracticeBookmarked}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Luyện tập {bookmarkedQuestions.length} câu đã lưu
            </button>
          </div>
        </div>
      </div>

      {/* Practice by Full Exam (uses configured practiceMinutes + shuffle toggles!) */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Luyện tập theo từng đề thi có sẵn ({practiceExams.length})
          </h3>
          <span className="text-xs text-slate-500">
            Áp dụng thiết lập:{' '}
            <strong className="text-[#1E40AF]">
              {practiceMinutes > 0 ? `${practiceMinutes} phút` : 'Tự do'}
            </strong>
            {shuffleQuestions ? ' • Trộn câu hỏi' : ''}
            {shuffleAnswers ? ' • Trộn đáp án' : ''}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {practiceExams.map((exam) => (
            <div
              key={exam.id}
              className="azota-card azota-card-hover flex flex-col justify-between p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700">
                    {exam.code}
                  </span>
                  <span className="text-xs text-slate-500">
                    {exam.subject} • {exam.questions.length} câu
                  </span>
                </div>
                <h4 className="mt-2.5 font-bold text-slate-800 text-sm leading-snug">
                  {exam.title}
                </h4>
                <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                  {exam.description}
                </p>
              </div>
              <button
                onClick={() =>
                  openPracticeExam(exam, {
                    durationMinutes: Math.max(0, Number(practiceMinutes) || 0),
                    shuffleQuestions,
                    shuffleAnswers,
                  })
                }
                className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
              >
                <BookOpenCheck className="h-4 w-4" />
                Luyện tập ({practiceMinutes > 0 ? `${practiceMinutes}p` : 'Tự do'})
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
