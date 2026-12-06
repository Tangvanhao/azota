import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckSquare,
  FilePlus2,
  Search,
  Sparkles,
  Square,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import {
  DIFFICULTY_LABELS,
  SUBJECTS,
} from '../types/azota';
import type {
  Difficulty,
  QuestionType,
} from '../types/azota';
import { generateId } from '../utils/examParser';

const TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'Trắc nghiệm ABCD',
  true_false: 'Đúng / Sai (4 ý)',
  short_answer: 'Trả lời ngắn',
};

export const QuestionBankView: React.FC = () => {
  const {
    allQuestions,
    practiceStats,
    toggleBookmarkQuestion,
    openCreateExam,
    openCustomPractice,
    notify,
  } = useAzota();

  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('all');
  const [difficulty, setDifficulty] = useState<'all' | Difficulty>('all');
  const [qType, setQType] = useState<'all' | QuestionType>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    return allQuestions.filter((q) => {
      if (subject !== 'all' && q.subject !== subject) return false;
      if (difficulty !== 'all' && q.difficulty !== difficulty) return false;
      if (qType !== 'all' && q.type !== qType) return false;
      if (search.trim()) {
        const s = search.trim().toLowerCase();
        if (
          !q.content.toLowerCase().includes(s) &&
          !q.examTitle.toLowerCase().includes(s)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [allQuestions, subject, difficulty, qType, search]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((q) => q.id));
    }
  };

  const selectedQuestions = allQuestions.filter((q) => selectedIds.includes(q.id));

  const handleBuildExamFromSelected = () => {
    if (selectedQuestions.length === 0) {
      notify('Vui lòng chọn ít nhất 1 câu hỏi từ ngân hàng', 'warning');
      return;
    }
    const cloned = selectedQuestions.map(({ examTitle: _t, examId: _e, ...q }) => ({
      ...q,
      id: generateId('q'),
    }));
    openCreateExam(cloned);
    notify(`Đã nạp ${cloned.length} câu hỏi vào trình tạo đề thi`);
  };

  const handlePracticeSelected = () => {
    if (selectedQuestions.length === 0) {
      notify('Vui lòng chọn ít nhất 1 câu hỏi để luyện tập', 'warning');
      return;
    }
    openCustomPractice({
      title: `Luyện tập tùy chọn (${selectedQuestions.length} câu)`,
      subtitle: 'Bộ câu hỏi chọn lọc từ Ngân hàng câu hỏi Azota',
      questions: selectedQuestions,
    });
  };

  return (
    <div className="space-y-5">
      {/* Filter & Bulk Action Bar */}
      <div className="azota-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nội dung câu hỏi trong ngân hàng..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">Tất cả môn học</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as 'all' | Difficulty)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">Tất cả mức độ</option>
            {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABELS[d].label}
              </option>
            ))}
          </select>
          <select
            value={qType}
            onChange={(e) => setQType(e.target.value as 'all' | QuestionType)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">Tất cả dạng câu</option>
            {(Object.keys(TYPE_LABELS) as QuestionType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-3">
            <button
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1E40AF]"
            >
              {selectedIds.length === filtered.length && filtered.length > 0 ? (
                <CheckSquare className="h-4 w-4 text-[#1E40AF]" />
              ) : (
                <Square className="h-4 w-4 text-slate-400" />
              )}
              Chọn tất cả ({filtered.length})
            </button>
            <span className="text-xs text-slate-400">
              Đã chọn: <strong className="text-[#1E40AF]">{selectedIds.length}</strong> câu
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handlePracticeSelected}
              disabled={selectedIds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Luyện tập câu đã chọn
            </button>
            <button
              onClick={handleBuildExamFromSelected}
              disabled={selectedIds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3796] disabled:opacity-45"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Tạo đề từ {selectedIds.length > 0 ? `${selectedIds.length} ` : ''}câu đã chọn
            </button>
          </div>
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-3">
        {filtered.map((q, idx) => {
          const isSelected = selectedIds.includes(q.id);
          const isBookmarked = practiceStats.bookmarkedQuestionIds.includes(q.id);
          const diff = DIFFICULTY_LABELS[q.difficulty];
          return (
            <div
              key={q.id}
              className={`azota-card p-4 transition ${
                isSelected ? 'border-[#1E40AF] bg-blue-50/30 ring-1 ring-[#1E40AF]/20' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  onClick={() => toggleSelect(q.id)}
                  className="mt-0.5 text-slate-400 hover:text-[#1E40AF]"
                >
                  {isSelected ? (
                    <CheckSquare className="h-5 w-5 text-[#1E40AF]" />
                  ) : (
                    <Square className="h-5 w-5" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#1E40AF]">
                        #{idx + 1}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {q.subject}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${diff.bg} ${diff.color}`}
                      >
                        {diff.label}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                        {TYPE_LABELS[q.type]}
                      </span>
                    </div>
                    <button
                      onClick={() => toggleBookmarkQuestion(q.id)}
                      className={`rounded-lg p-1.5 transition ${
                        isBookmarked
                          ? 'bg-amber-50 text-amber-500'
                          : 'text-slate-400 hover:bg-slate-100'
                      }`}
                      title="Lưu câu hỏi quan trọng"
                    >
                      <Bookmark
                        className="h-4 w-4"
                        fill={isBookmarked ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  <p className="mt-2 whitespace-pre-line text-sm font-semibold text-slate-800">
                    {q.content}
                  </p>

                  {q.type === 'multiple_choice' && q.options && (
                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt) => {
                        const isCorrect = opt.id === q.correctOptionId;
                        return (
                          <div
                            key={opt.id}
                            className={`rounded-lg border px-3 py-1.5 text-xs ${
                              isCorrect
                                ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-800'
                                : 'border-slate-200 bg-slate-50/70 text-slate-600'
                            }`}
                          >
                            <span className="font-bold">{opt.label}.</span> {opt.text}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.type === 'true_false' && q.trueFalseItems && (
                    <div className="mt-2.5 space-y-1">
                      {q.trueFalseItems.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs"
                        >
                          <span>
                            <strong>{it.label})</strong> {it.text}
                          </span>
                          <span
                            className={`shrink-0 rounded px-2 py-0.5 font-bold ${
                              it.isTrue
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {it.isTrue ? 'Đúng' : 'Sai'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {q.type === 'short_answer' && q.correctTextAnswers && (
                    <div className="mt-2 text-xs font-semibold text-emerald-700">
                      Đáp án đúng: {q.correctTextAnswers.join(' / ')}
                    </div>
                  )}

                  <div className="mt-2 text-[11px] text-slate-400">
                    Nguồn: {q.examTitle}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
