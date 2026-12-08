import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Database,
  FilePlus2,
  FileText,
  Flame,
  LogIn,
  Play,
  Radio,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import {
  formatDateTimeVN,
  formatTimeMMSS,
  getScoreClassification,
} from '../utils/examParser';

export const DashboardView: React.FC = () => {
  const {
    syncStatus,
    onlineClients,
    liveSessions,
    totalActiveSessions,
    currentUser,
    isTeacher,
    openAuth,
    role,
    userName,
    exams,
    submissions,
    practiceStats,
    allQuestions,
    setView,
    openCreateExam,
    openTakeExam,
    openPracticeExam,
    openSubmissionDetail,
  } = useAzota();

  const [sessionSearch, setSessionSearch] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [sessionPage, setSessionPage] = useState(1);
  const SESSIONS_PER_PAGE = 9;

  const filteredLiveSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    return liveSessions.filter((s) => {
      if (onlyAlerts && s.tabSwitches === 0) return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.studentClass.toLowerCase().includes(q) ||
        s.examCode.toLowerCase().includes(q)
      );
    });
  }, [liveSessions, sessionSearch, onlyAlerts]);

  const totalSessionPages = Math.max(1, Math.ceil(filteredLiveSessions.length / SESSIONS_PER_PAGE));
  const safeSessionPage = Math.min(sessionPage, totalSessionPages);
  const pagedLiveSessions = filteredLiveSessions.slice(
    (safeSessionPage - 1) * SESSIONS_PER_PAGE,
    safeSessionPage * SESSIONS_PER_PAGE
  );

  const capacity = onlineClients.capacity || 1000;
  const capacityPct = Math.min(100, Math.round((onlineClients.total / capacity) * 100));

  const publishedExams = exams.filter((e) => e.status === 'published');
  const avgScore =
    submissions.length > 0
      ? Number(
          (
            submissions.reduce((sum, s) => sum + s.score, 0) / submissions.length
          ).toFixed(2)
        )
      : 0;
  const practiceAccuracy =
    practiceStats.totalAnswered > 0
      ? Math.round((practiceStats.totalCorrect / practiceStats.totalAnswered) * 100)
      : 0;

  // Authentic Azota Quick-Launch Tiles on Màn hình chính
  const quickTiles = [
    {
      title: 'Tạo đề từ File (Đáp án tô đậm)',
      desc: 'Tải file Word (.docx) / HTML có dòng đáp án tô đậm — tự động bóc tách & nhận đáp án',
      icon: FilePlus2,
      iconBg: 'bg-[#1E40AF]',
      accent: 'hover:border-[#1E40AF]/40',
      onClick: () => openCreateExam(undefined, 'import'),
    },
    {
      title: 'Quản lý Đề thi',
      desc: `${exams.length} đề thi • ${publishedExams.length} đề đang xuất bản`,
      icon: FileText,
      iconBg: 'bg-sky-600',
      accent: 'hover:border-sky-400',
      onClick: () => setView('exams'),
    },
    {
      title: 'Kiểm tra / Vào thi',
      desc: 'Phòng thi bấm giờ chuẩn Azota, phiếu OMR & chống gian lận',
      icon: ClipboardCheck,
      iconBg: 'bg-emerald-600',
      accent: 'hover:border-emerald-400',
      onClick: () => setView('exam_center'),
    },
    {
      title: 'Luyện tập tự do',
      desc: `Chấm tức thì + lời giải • ${practiceStats.wrongQuestionIds.length} câu cần ôn lại`,
      icon: Sparkles,
      iconBg: 'bg-amber-500',
      accent: 'hover:border-amber-400',
      onClick: () => setView('practice_hub'),
    },
    {
      title: 'Ngân hàng câu hỏi',
      desc: `${allQuestions.length} câu hỏi phân loại theo môn & độ khó`,
      icon: Database,
      iconBg: 'bg-violet-600',
      accent: 'hover:border-violet-400',
      onClick: () => setView('question_bank'),
    },
    {
      title: role === 'teacher' ? 'Bảng điểm & Thống kê' : 'Kết quả làm bài',
      desc: `${submissions.length} bài đã nộp • Điểm TB ${avgScore}/10`,
      icon: Award,
      iconBg: 'bg-rose-600',
      accent: 'hover:border-rose-400',
      onClick: () => setView('results'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Azota Welcome Hero Banner */}
      <div className="azota-hero-mesh relative overflow-hidden rounded-3xl p-6 sm:p-7 text-white shadow-lg shadow-blue-900/15">
        <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute right-28 -bottom-20 h-48 w-48 rounded-full bg-indigo-400/25 blur-2xl" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 px-3 py-1 text-xs font-semibold text-blue-50 backdrop-blur-sm">
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-300" />
                <span>
                  {!currentUser
                    ? 'Chưa đăng nhập • Chế độ xem tự do Azota Web'
                    : isTeacher
                    ? 'Không gian làm việc Giáo viên • Azota Web'
                    : 'Không gian học tập & Kiểm tra Học sinh • Azota Web'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-2.5 py-1 text-[11px] font-bold text-emerald-100">
                <Server className="h-3 w-3 text-emerald-300" />
                Sẵn sàng {capacity.toLocaleString('vi-VN')}+ Users đồng thời
              </span>
            </div>
            <h2 className="mt-3 text-2xl sm:text-[28px] font-extrabold tracking-tight">
              {currentUser ? `Xin chào, ${userName}!` : 'Chào mừng đến với Azota!'}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-blue-100/95">
              {!currentUser
                ? 'Đăng nhập tài khoản Giáo viên để tạo, xuất bản và quản lý đề thi của riêng bạn — hoặc đăng nhập Học sinh để làm bài kiểm tra và luyện tập ngay.'
                : isTeacher
                ? 'Tạo đề thi trắc nghiệm từ file Word tô đậm hoặc soạn trực tiếp, trộn câu hỏi & đáp án, đồng bộ thời gian thực và giám sát tới 1.000 thí sinh cùng lúc.'
                : 'Chọn đề kiểm tra có bấm giờ chuẩn phòng thi Azota hoặc luyện tập từng câu chọn sai được chọn lại kèm lời giải chi tiết.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            {!currentUser ? (
              <>
                <button
                  onClick={() => openAuth('login')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#1E40AF] shadow-sm hover:bg-blue-50 transition"
                >
                  <LogIn className="h-4 w-4" />
                  Đăng nhập
                </button>
                <button
                  onClick={() => openAuth('register')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25 transition"
                >
                  <UserPlus className="h-4 w-4" />
                  Đăng ký tài khoản
                </button>
              </>
            ) : isTeacher ? (
              <>
                <button
                  onClick={() => openCreateExam()}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#1E40AF] shadow-sm hover:bg-blue-50 transition"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Tạo đề thi ngay
                </button>
                <button
                  onClick={() => setView('practice_hub')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25 transition"
                >
                  <Sparkles className="h-4 w-4" />
                  Vào luyện tập
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setView('exam_center')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#1E40AF] shadow-sm hover:bg-blue-50 transition"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  Vào phòng thi
                </button>
                <button
                  onClick={() => setView('practice_hub')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25 transition"
                >
                  <Sparkles className="h-4 w-4" />
                  Vào luyện tập
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Authentic Azota Big Function Cards Grid */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Tính năng chính
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.title}
                onClick={tile.onClick}
                className={`azota-card azota-card-hover group flex items-start gap-4 p-4 text-left ${tile.accent}`}
              >
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${tile.iconBg} group-hover:scale-105 transition-transform`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-800 group-hover:text-[#1E40AF] transition-colors">
                      {tile.title}
                    </h4>
                    <ArrowRight className="h-4 w-4 text-slate-300 group-hover:translate-x-0.5 group-hover:text-[#1E40AF] transition-all" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {tile.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="azota-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Tổng số đề thi</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-[#1E40AF]">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{exams.length}</span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              {publishedExams.length} đang mở
            </span>
          </div>
        </div>

        <div className="azota-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Lượt nộp bài thi</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{submissions.length}</span>
            <span className="text-xs font-medium text-slate-500">bài đã chấm</span>
          </div>
        </div>

        <div className="azota-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Điểm trung bình</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{avgScore}</span>
            <span className="text-xs font-medium text-slate-500">/ 10 điểm</span>
          </div>
        </div>

        <div className="azota-card p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Tỷ lệ đúng luyện tập</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
              <Flame className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900">{practiceAccuracy}%</span>
            <span className="text-xs font-semibold text-amber-600">
              Chuỗi max: {practiceStats.bestStreak}
            </span>
          </div>
        </div>
      </div>

      {/* Real-Time High-Concurrency Monitor (Supports 1,000+ Concurrent Users) */}
      <div className="azota-card overflow-hidden border-emerald-200/80">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50/80 via-white to-blue-50/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100/80 text-emerald-700">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-800">
                  Trung tâm Đồng bộ & Giám sát tải cao (1.000+ Users)
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  <Radio className="h-3 w-3 animate-pulse" />
                  {syncStatus === 'connected' ? 'REAL-TIME' : 'ĐANG NỐI'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                SSE phân luồng theo vai trò, gom gói đồng bộ tự động & không nghẽn khi 1.000 học sinh vào thi đồng loạt
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-bold text-emerald-700">
              {onlineClients.total.toLocaleString('vi-VN')} / {capacity.toLocaleString('vi-VN')} trực tuyến ({onlineClients.teachers} GV • {onlineClients.students} HS)
            </span>
            <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-bold text-[#1E40AF]">
              {(onlineClients.loggedInUsers ?? 0).toLocaleString('vi-VN')} phiên đăng nhập
            </span>
            {totalActiveSessions > 0 && (
              <span className="rounded-full bg-rose-600 px-3 py-1 font-bold text-white animate-pulse-soft">
                {totalActiveSessions.toLocaleString('vi-VN')} đang thi LIVE
              </span>
            )}
          </div>
        </div>

        {/* Capacity Progress Bar */}
        <div className="border-b border-slate-100 bg-slate-50/50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
          <div className="flex items-center gap-3 flex-1 min-w-[220px]">
            <span className="font-semibold text-slate-600 shrink-0">
              Công suất kết nối ({capacityPct}%):
            </span>
            <div className="h-2 flex-1 max-w-xs overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1E40AF] via-sky-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${Math.max(3, capacityPct)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-4 font-medium">
            <span>
              Đỉnh trực tuyến: <strong className="text-slate-700">{(onlineClients.peakOnline ?? onlineClients.total).toLocaleString('vi-VN')}</strong>
            </span>
            <span>
              Phòng thi mở: <strong className="text-slate-700">{publishedExams.length}</strong>
            </span>
          </div>
        </div>

        {liveSessions.length > 0 ? (
          <div className="p-4 space-y-3">
            {/* Search & Filter Bar for 1,000 live students */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={sessionSearch}
                  onChange={(e) => {
                    setSessionSearch(e.target.value);
                    setSessionPage(1);
                  }}
                  placeholder="Tìm thí sinh, lớp, mã đề đang thi..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOnlyAlerts((v) => !v);
                    setSessionPage(1);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                    onlyAlerts
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Chỉ cảnh báo rời tab
                </button>
                <span className="text-xs text-slate-500">
                  Hiển thị {pagedLiveSessions.length}/{filteredLiveSessions.length}
                  {totalActiveSessions > liveSessions.length
                    ? ` (Tổng ${totalActiveSessions} đang thi)`
                    : ''}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {pagedLiveSessions.map((sess) => {
                const pct =
                  sess.totalQuestions > 0
                    ? Math.round((sess.answeredCount / sess.totalQuestions) * 100)
                    : 0;
                return (
                  <div
                    key={sess.sessionId}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 hover:border-blue-200 hover:bg-white transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-slate-800 truncate">
                            {sess.studentName}
                          </span>
                          <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            {sess.studentClass}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          [{sess.examCode}] {sess.examTitle}
                        </div>
                      </div>
                      {sess.tabSwitches > 0 ? (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                          <ShieldAlert className="h-3 w-3" />
                          Rời tab: {sess.tabSwitches}
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          Đang thi
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                        <span>
                          Tiến độ: <strong className="text-[#1E40AF]">{sess.answeredCount}/{sess.totalQuestions}</strong> câu ({pct}%)
                        </span>
                        {sess.durationMinutes > 0 && (
                          <span className="font-mono text-slate-500">
                            Còn {formatTimeMMSS(sess.remainingSeconds)}
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-[#1E40AF] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalSessionPages > 1 && (
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={safeSessionPage <= 1}
                  onClick={() => setSessionPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Trước
                </button>
                <span className="text-xs font-semibold text-slate-600">
                  Trang {safeSessionPage} / {totalSessionPages}
                </span>
                <button
                  type="button"
                  disabled={safeSessionPage >= totalSessionPages}
                  onClick={() => setSessionPage((p) => Math.min(totalSessionPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Sau
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Bottom Split Section: Recent Exams + Recent Submissions */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Exams */}
        <div className="azota-card xl:col-span-7 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-bold text-slate-800">Đề thi nổi bật & Gần đây</h3>
              <p className="text-xs text-slate-500">
                Bấm "Thi ngay" để làm bài có tính giờ hoặc "Luyện tập" để xem lời giải tức thì
              </p>
            </div>
            <button
              onClick={() => setView('exams')}
              className="text-xs font-semibold text-[#1E40AF] hover:underline"
            >
              Xem tất cả →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {exams.slice(0, 5).map((exam) => (
              <div
                key={exam.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/80 transition"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1E40AF]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-800 truncate">
                        {exam.title}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {exam.code}
                      </span>
                      <span>{exam.subject}</span>
                      <span>•</span>
                      <span>{exam.questions.length} câu</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <Clock className="h-3 w-3 shrink-0" />
                        {exam.config.durationMinutes > 0
                          ? `${exam.config.durationMinutes}p`
                          : 'Tự do'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => openPracticeExam(exam)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                  >
                    <BookOpenCheck className="h-3.5 w-3.5" />
                    Luyện tập
                  </button>
                  <button
                    onClick={() => openTakeExam(exam.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3796] transition"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Thi ngay
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Submissions */}
        <div className="azota-card xl:col-span-5 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-bold text-slate-800">Bài nộp gần đây</h3>
              <p className="text-xs text-slate-500">Cập nhật tự động theo thời gian thực</p>
            </div>
            <button
              onClick={() => setView('results')}
              className="text-xs font-semibold text-[#1E40AF] hover:underline"
            >
              Bảng điểm →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {submissions.slice(0, 5).map((sub) => {
              const cls = getScoreClassification(sub.score);
              return (
                <button
                  key={sub.id}
                  onClick={() => openSubmissionDetail(sub.id)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-slate-50 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-800 truncate">
                        {sub.studentName}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {sub.studentClass}
                      </span>
                      {sub.tabSwitches > 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600"
                          title={`Rời màn hình ${sub.tabSwitches} lần`}
                        >
                          <ShieldAlert className="h-3 w-3" />
                          {sub.tabSwitches}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">{sub.examTitle}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatDateTimeVN(sub.submittedAt)} • {formatTimeMMSS(sub.durationSeconds)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block rounded-lg border px-2.5 py-1 text-sm font-extrabold ${cls.bg} ${cls.color}`}
                    >
                      {sub.score.toFixed(1)}
                    </span>
                    <div className="mt-0.5 text-[10px] font-medium text-slate-400">
                      {sub.correctCount}/{sub.totalQuestions} đúng
                    </div>
                  </div>
                </button>
              );
            })}
            {submissions.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-400">
                Chưa có lượt nộp bài nào.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
