import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Clock,
  FileText,
  KeyRound,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import { SUBJECTS } from '../types/azota';

export const ExamCenterView: React.FC = () => {
  const { exams, submissions, openTakeExam, openPracticeExam, notify } = useAzota();

  const [codeInput, setCodeInput] = useState('');
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('all');

  const publishedExams = useMemo(
    () => exams.filter((e) => e.status === 'published'),
    [exams]
  );

  const filtered = useMemo(() => {
    return publishedExams.filter((ex) => {
      if (subject !== 'all' && ex.subject !== subject) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !ex.title.toLowerCase().includes(q) &&
          !ex.code.toLowerCase().includes(q) &&
          !ex.subject.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [publishedExams, subject, search]);

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    const found = exams.find((ex) => ex.code.toUpperCase() === cleaned);
    if (!found) {
      notify(`Không tìm thấy đề thi có mã "${cleaned}". Hãy kiểm tra lại mã đề!`, 'warning');
      return;
    }
    openTakeExam(found.id);
  };

  return (
    <div className="space-y-6">
      {/* Azota Join-By-Code Hero Card */}
      <div className="relative overflow-hidden rounded-2xl border border-blue-200 bg-gradient-to-br from-[#1E40AF] to-[#1D4ED8] p-6 text-white shadow-md">
        <div className="pointer-events-none absolute -right-10 -bottom-10 h-52 w-52 rounded-full bg-sky-400/20 blur-2xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-50">
              <KeyRound className="h-3.5 w-3.5 text-sky-300" />
              Phòng thi trực tuyến chuẩn Azota
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold">
              Nhập mã đề thi để vào phòng kiểm tra ngay
            </h2>
            <p className="mt-1 text-sm text-blue-100">
              Đầy đủ đồng hồ đếm ngược tự động nộp bài, phiếu tô trắc nghiệm OMR, đánh dấu câu hỏi và giám sát chuyển tab.
            </p>
          </div>

          <form
            onSubmit={handleJoinByCode}
            className="flex w-full max-w-md flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="Nhập mã đề (VD: AZ-TOAN12)..."
              className="flex-1 rounded-xl border border-white/25 bg-white px-4 py-3 font-mono text-sm font-bold text-slate-800 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-900 shadow-sm hover:bg-amber-300 transition shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              Vào thi
            </button>
          </form>
        </div>

        {/* Quick Clickable Demo Exam Codes */}
        <div className="relative mt-4 flex flex-wrap items-center gap-2 text-xs text-blue-100">
          <span className="font-medium">Mã đề đang mở:</span>
          {publishedExams.slice(0, 6).map((ex) => (
            <button
              key={ex.id}
              onClick={() => openTakeExam(ex.id)}
              className="rounded-lg bg-white/15 px-2.5 py-1 font-mono font-bold text-white hover:bg-white/25 transition"
            >
              {ex.code}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="azota-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm đề kiểm tra theo tên hoặc môn học..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {/* Available Exam Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((exam) => {
          const attempts = submissions.filter((s) => s.examId === exam.id).length;
          return (
            <div key={exam.id} className="azota-card azota-card-hover flex flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-[#1E40AF]">
                  {exam.code}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  {exam.subject} • {exam.grade}
                </span>
              </div>

              <h3 className="mt-3 text-[15px] font-bold text-slate-800 leading-snug">
                {exam.title}
              </h3>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-500">
                {exam.description || 'Đề kiểm tra trực tuyến chuẩn hệ thống Azota.'}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                <div>
                  <div className="text-[11px] text-slate-400">Số câu</div>
                  <div className="mt-0.5 flex items-center justify-center gap-1 font-bold text-slate-700">
                    <FileText className="h-3.5 w-3.5 text-[#1E40AF]" />
                    {exam.questions.length}
                  </div>
                </div>
                <div className="border-x border-slate-200">
                  <div className="text-[11px] text-slate-400">Thời gian</div>
                  <div className="mt-0.5 flex items-center justify-center gap-1 font-bold text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    {exam.config.durationMinutes > 0
                      ? `${exam.config.durationMinutes}p`
                      : 'Tự do'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Lượt thi</div>
                  <div className="mt-0.5 flex items-center justify-center gap-1 font-bold text-slate-700">
                    <Users className="h-3.5 w-3.5 text-emerald-600" />
                    {attempts}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                {exam.config.antiCheatMonitor && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    <ShieldCheck className="h-3 w-3" />
                    Giám sát chống gian lận
                  </span>
                )}
                {exam.config.password && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                    <Lock className="h-3 w-3" />
                    Yêu cầu mật khẩu
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  onClick={() => openTakeExam(exam.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#1B3796] transition"
                >
                  <Play className="h-4 w-4" />
                  Bắt đầu kiểm tra
                </button>
                {exam.config.allowPractice && (
                  <button
                    onClick={() => openPracticeExam(exam)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                    title="Luyện tập xem lời giải ngay"
                  >
                    <BookOpenCheck className="h-4 w-4" />
                    Luyện
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
