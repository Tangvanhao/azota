import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Radio,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import {
  formatDateTimeVN,
  formatTimeMMSS,
  getScoreClassification,
} from '../utils/examParser';

export const ResultsView: React.FC = () => {
  const { exams, submissions, liveSessions, totalActiveSessions, openSubmissionDetail, notify } =
    useAzota();

  const [examFilter, setExamFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const filtered = useMemo(() => {
    return submissions.filter((s) => {
      if (examFilter !== 'all' && s.examId !== examFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !s.studentName.toLowerCase().includes(q) &&
          !s.studentClass.toLowerCase().includes(q) &&
          !s.examTitle.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [submissions, examFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedSubmissions = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const stats = useMemo(() => {
    if (filtered.length === 0) {
      return { avg: 0, max: 0, min: 0, alerts: 0 };
    }
    const scores = filtered.map((s) => s.score);
    return {
      avg: Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)),
      max: Math.max(...scores),
      min: Math.min(...scores),
      alerts: filtered.reduce((sum, s) => sum + s.tabSwitches, 0),
    };
  }, [filtered]);

  // Score Distribution Histogram (0-2, 2-4, 4-5, 5-6.5, 6.5-8, 8-9, 9-10)
  const histogram = useMemo(() => {
    const buckets = [
      { label: '< 5', min: 0, max: 5, count: 0, color: 'bg-rose-500' },
      { label: '5 - 6.4', min: 5, max: 6.5, count: 0, color: 'bg-amber-500' },
      { label: '6.5 - 7.9', min: 6.5, max: 8, count: 0, color: 'bg-sky-500' },
      { label: '8 - 8.9', min: 8, max: 9, count: 0, color: 'bg-[#1E40AF]' },
      { label: '9 - 10', min: 9, max: 10.1, count: 0, color: 'bg-emerald-500' },
    ];
    filtered.forEach((s) => {
      const b = buckets.find((bk) => s.score >= bk.min && s.score < bk.max);
      if (b) b.count++;
    });
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return { buckets, maxCount };
  }, [filtered]);

  const handleExportCsv = () => {
    const headers = [
      'Ho va ten',
      'Lop',
      'Ma de',
      'Ten de thi',
      'Diem (10)',
      'So cau dung',
      'Tong cau',
      'Thoi gian lam',
      'Canh bao roi tab',
      'Thoi diem nop',
    ];
    const rows = filtered.map((s) => [
      `"${s.studentName}"`,
      `"${s.studentClass}"`,
      s.examCode,
      `"${s.examTitle}"`,
      s.score,
      s.correctCount,
      s.totalQuestions,
      formatTimeMMSS(s.durationSeconds),
      s.tabSwitches,
      `"${formatDateTimeVN(s.submittedAt)}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `azota-bang-diem-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Đã xuất bảng điểm CSV (Excel) thành công!');
  };

  return (
    <div className="space-y-5">
      {/* Live In-Progress Exam Monitor inside Gradebook */}
      {liveSessions.length > 0 && (
        <div className="azota-card border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
              <Radio className="h-4 w-4 text-emerald-600 animate-pulse" />
              Đang có {Math.max(totalActiveSessions, liveSessions.length)} học sinh làm bài trực tiếp
            </div>
            <span className="text-xs font-semibold text-emerald-700">
              Điểm sẽ tự động cập nhật ngay khi học sinh nộp bài
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {liveSessions.slice(0, 12).map((s) => (
              <div
                key={s.sessionId}
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 truncate">
                    {s.studentName} ({s.studentClass})
                  </div>
                  <div className="text-slate-500 truncate">
                    [{s.examCode}] {s.answeredCount}/{s.totalQuestions} câu
                  </div>
                </div>
                {s.tabSwitches > 0 ? (
                  <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-700">
                    Rời tab: {s.tabSwitches}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">
                    Live
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tổng bài đã nộp</span>
            <Users className="h-4 w-4 text-[#1E40AF]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {filtered.length}
          </div>
        </div>
        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Điểm trung bình</span>
            <Award className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1E40AF]">
            {stats.avg} <span className="text-xs font-medium text-slate-400">/ 10</span>
          </div>
        </div>
        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Cao nhất / Thấp nhất</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-emerald-600">
              {stats.max.toFixed(1)}
            </span>
            <span className="text-slate-300">/</span>
            <span className="inline-flex items-center gap-0.5 text-lg font-bold text-rose-500">
              <TrendingDown className="h-4 w-4" />
              {stats.min.toFixed(1)}
            </span>
          </div>
        </div>
        <div className="azota-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Cảnh báo rời màn hình</span>
            <ShieldAlert className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-rose-600">
            {stats.alerts} <span className="text-xs font-medium text-slate-400">lần</span>
          </div>
        </div>
      </div>

      {/* Score Distribution Chart (Phổ điểm Azota) */}
      <div className="azota-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#1E40AF]" />
            <h3 className="font-bold text-slate-800">Biểu đồ phổ điểm bài thi</h3>
          </div>
          <button
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất Excel (.CSV)
          </button>
        </div>

        <div className="grid grid-cols-5 gap-3 items-end h-36 pt-4 px-2">
          {histogram.buckets.map((bk) => {
            const pct = Math.round((bk.count / histogram.maxCount) * 100);
            return (
              <div key={bk.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-xs font-extrabold text-slate-700">{bk.count}</span>
                <div className="w-full max-w-[64px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-300 ${bk.color}`}
                    style={{ height: `${Math.max(8, pct)}%` }}
                  />
                </div>
                <span className="text-[11px] font-semibold text-slate-500">{bk.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters & Submissions Table */}
      <div className="azota-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tên học sinh, lớp, tên đề..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={examFilter}
            onChange={(e) => {
              setExamFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="all">Tất cả đề thi</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                [{ex.code}] {ex.title}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Học sinh</th>
                <th className="px-4 py-3 font-semibold">Đề thi</th>
                <th className="px-4 py-3 font-semibold text-center">Điểm số</th>
                <th className="px-4 py-3 font-semibold text-center">Số câu đúng</th>
                <th className="px-4 py-3 font-semibold text-center">Thời gian</th>
                <th className="px-4 py-3 font-semibold text-center">Giám sát</th>
                <th className="px-4 py-3 font-semibold">Nộp lúc</th>
                <th className="px-4 py-3 text-right font-semibold">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedSubmissions.map((sub) => {
                const cls = getScoreClassification(sub.score);
                return (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800">{sub.studentName}</div>
                      <div className="text-xs text-slate-500">Lớp {sub.studentClass}</div>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="truncate font-semibold text-slate-700">
                        {sub.examTitle}
                      </div>
                      <div className="font-mono text-[11px] font-bold text-[#1E40AF]">
                        {sub.examCode}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block rounded-lg border px-2.5 py-1 text-sm font-extrabold ${cls.bg} ${cls.color}`}
                      >
                        {sub.score.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-700">
                      {sub.correctCount}/{sub.totalQuestions}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs text-slate-600">
                      {formatTimeMMSS(sub.durationSeconds)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {sub.tabSwitches > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-600">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {sub.tabSwitches} lần
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          An toàn
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTimeVN(sub.submittedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openSubmissionDetail(sub.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#1E40AF] hover:bg-[#1E40AF] hover:text-white transition"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem bài
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    Chưa có bài nộp nào phù hợp với bộ lọc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
            <span>
              Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} trong tổng số{' '}
              <strong>{filtered.length.toLocaleString('vi-VN')}</strong> bài nộp
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Trước
              </button>
              <span className="font-bold text-slate-700">
                Trang {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Sau
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
