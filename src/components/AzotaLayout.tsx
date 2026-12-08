import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FilePlus2,
  FileText,
  GraduationCap,
  Home,
  LogIn,
  LogOut,
  Menu,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import type { AppView } from '../types/azota';
import { AuthScreen } from './AuthScreen';

export const AzotaLogo: React.FC<{ collapsed?: boolean; dark?: boolean }> = ({
  collapsed = false,
  dark = false,
}) => (
  <div className="flex items-center gap-2.5 select-none">
    <div
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm ${
        dark ? 'bg-[#1E40AF]' : 'bg-white'
      }`}
    >
      <svg viewBox="0 0 64 64" className="h-6 w-6" fill="none">
        <path
          d="M32 10L12 52H22L26.2 42.5H37.8L42 52H52L32 10ZM29.3 35L32 28.6L34.7 35H29.3Z"
          fill={dark ? '#FFFFFF' : '#1E40AF'}
        />
        <circle cx="49" cy="15" r="5.5" fill="#38BDF8" />
      </svg>
    </div>
    {!collapsed && (
      <div className="flex flex-col leading-none">
        <span
          className={`text-[21px] font-extrabold tracking-tight ${
            dark ? 'text-[#1E40AF]' : 'text-white'
          }`}
        >
          AZOTA
        </span>
        <span
          className={`text-[10px] font-medium tracking-wider uppercase mt-0.5 ${
            dark ? 'text-slate-400' : 'text-blue-200/90'
          }`}
        >
          Education Platform
        </span>
      </div>
    )}
  </div>
);

interface NavItem {
  id: AppView;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: string | number;
  roles?: ('teacher' | 'student')[];
}

export const AzotaLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    syncStatus,
    onlineClients,
    totalActiveSessions,
    currentUser,
    isTeacher,
    openAuth,
    logout,
    role,
    userName,
    view,
    setView,
    exams,
    submissions,
    practiceStats,
    openCreateExam,
    openTakeExam,
    openPracticeExam,
    resetDemoData,
    toasts,
    notify,
  } = useAzota();

  const capacity = onlineClients.capacity || 1000;
  const loadPercent = Math.min(100, Math.round((onlineClients.total / capacity) * 100));

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickCode, setQuickCode] = useState('');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const allNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Màn hình chính', icon: Home },
    {
      id: 'exams',
      label: 'Đề thi',
      icon: FileText,
      badge: exams.length,
    },
    {
      id: 'create_exam',
      label: 'Tạo đề thi',
      icon: FilePlus2,
      roles: ['teacher'],
    },
    {
      id: 'exam_center',
      label: 'Kiểm tra / Vào thi',
      icon: ClipboardCheck,
    },
    {
      id: 'practice_hub',
      label: 'Luyện tập',
      icon: Sparkles,
      badge: practiceStats.wrongQuestionIds.length > 0 ? practiceStats.wrongQuestionIds.length : undefined,
    },
    {
      id: 'question_bank',
      label: 'Ngân hàng câu hỏi',
      icon: Database,
    },
    {
      id: 'results',
      label: role === 'teacher' ? 'Bảng điểm' : 'Lịch sử thi',
      icon: Award,
      badge: submissions.length,
    },
  ];
  const navItems: NavItem[] = allNavItems.filter((item) => {
    if (!item.roles) return true;
    if (item.roles.includes('teacher') && !item.roles.includes('student')) {
      return isTeacher;
    }
    return item.roles.includes(role);
  });

  const viewTitles: Record<AppView, string> = {
    dashboard: 'Màn hình chính',
    exams: 'Quản lý Đề thi',
    create_exam: 'Tạo & Cấu hình Đề thi',
    exam_center: 'Phòng thi trực tuyến',
    take_exam: 'Đang làm bài thi',
    practice_hub: 'Trung tâm Luyện tập',
    practice_session: 'Đang luyện tập',
    question_bank: 'Ngân hàng câu hỏi',
    results: role === 'teacher' ? 'Thống kê & Bảng điểm' : 'Lịch sử làm bài',
    submission_detail: 'Chi tiết bài làm & Lời giải',
  };

  const handleQuickCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickCode.trim();
    if (!raw) return;

    // Support pasting full Azota URLs like http://localhost:5173/?exam=AZ-TOAN12 or ?practice=AZ-TOAN12
    const examUrlMatch = raw.match(/[?&]exam=([^&]+)/i);
    const practiceUrlMatch = raw.match(/[?&]practice=([^&]+)/i);
    const targetCode = (examUrlMatch?.[1] || practiceUrlMatch?.[1] || raw).trim().toUpperCase();

    const found = exams.find(
      (ex) =>
        ex.code.toUpperCase() === targetCode ||
        ex.title.toLowerCase().includes(raw.toLowerCase())
    );
    if (found) {
      setQuickCode('');
      if (practiceUrlMatch) {
        openPracticeExam(found);
      } else {
        openTakeExam(found.id);
      }
    } else {
      notify(`Không tìm thấy đề thi có mã "${targetCode}"`, 'warning');
    }
  };

  const handleNavClick = (id: AppView) => {
    setMobileMenuOpen(false);
    if (id === 'create_exam') {
      openCreateExam();
    } else {
      setView(id);
    }
  };

  // Full-focus mode for live exam taking or live practice session
  if (view === 'take_exam' || view === 'practice_session') {
    return (
      <div className="min-h-screen bg-[#F1F5F9]">
        {children}
        <AuthScreen />
        <ToastOverlay toasts={toasts} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F1F5F9] text-slate-800">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Iconic Azota Royal Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-gradient-to-b from-[#172554] via-[#1E3A8A] to-[#172E7C] text-white shadow-2xl transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:transition-[width] ${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Logo Header */}
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <button
            onClick={() => setView('dashboard')}
            className="text-left focus:outline-none"
            title="Azota - Màn hình chính"
          >
            <AzotaLogo collapsed={collapsed} />
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Account Status Box inside Sidebar (Guest vs Signed-in Teacher/Student) */}
        {!collapsed && (
          <div className="mx-3 mt-4 rounded-xl bg-white/10 p-3 backdrop-blur-xs border border-white/10">
            {currentUser ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/25 px-2 py-0.5 text-[10px] font-bold text-sky-100">
                    {isTeacher ? (
                      <>
                        <UserCheck className="h-3 w-3" />
                        Giáo viên
                      </>
                    ) : (
                      <>
                        <GraduationCap className="h-3 w-3" />
                        Học sinh
                      </>
                    )}
                  </span>
                  <button
                    onClick={logout}
                    className="text-[11px] font-semibold text-blue-200 hover:text-white underline-offset-2 hover:underline"
                  >
                    Đăng xuất
                  </button>
                </div>
                <div className="truncate text-xs font-bold text-white">
                  {currentUser.fullName}
                </div>
                <div className="truncate text-[11px] text-blue-200/80">
                  {currentUser.email}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-blue-100">
                  Chưa đăng nhập tài khoản
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => openAuth('login')}
                    className="flex items-center justify-center gap-1 rounded-lg bg-white py-1.5 text-xs font-bold text-[#1E40AF] shadow-xs hover:bg-blue-50 transition"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Đăng nhập
                  </button>
                  <button
                    onClick={() => openAuth('register')}
                    className="flex items-center justify-center gap-1 rounded-lg bg-white/15 py-1.5 text-xs font-semibold text-white hover:bg-white/25 transition"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Đăng ký
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              view === item.id ||
              (view === 'submission_detail' && item.id === 'results');

            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-white text-[#1E40AF] shadow-sm font-semibold'
                    : 'text-blue-100/90 hover:bg-white/12 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-[19px] w-[19px] shrink-0 ${
                      isActive
                        ? 'text-[#1E40AF]'
                        : 'text-blue-200 group-hover:text-white'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!collapsed && item.badge !== undefined && (
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isActive
                        ? 'bg-blue-100 text-[#1E40AF]'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Sidebar Footer */}
        <div className="border-t border-white/10 p-3 space-y-2.5">
          {!collapsed && (
            <div className="rounded-xl border border-white/12 bg-white/8 px-3 py-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-sky-200">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      syncStatus === 'connected' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  Tải trực tuyến
                </span>
                <span className="font-mono text-white">
                  {onlineClients.total.toLocaleString('vi-VN')}/{capacity.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400 transition-all duration-500"
                  style={{ width: `${Math.max(4, loadPercent)}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] text-blue-200/80">
                <span>{onlineClients.loggedInUsers ?? 0} đã đăng nhập</span>
                <span>{totalActiveSessions} đang thi</span>
              </div>
            </div>
          )}
          {!collapsed && (
            <button
              onClick={resetDemoData}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-blue-200/85 hover:bg-white/10 hover:text-white transition"
              title="Khôi phục bộ đề & dữ liệu mẫu ban đầu"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Khôi phục dữ liệu mẫu</span>
            </button>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 py-2 text-xs font-medium text-blue-100 hover:bg-white/15 transition"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>Thu gọn menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Crisp Frosted-Glass Azota Top Navbar */}
        <header className="azota-glass sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 px-4 lg:px-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-medium text-[#1E40AF]">Azota</span>
                <span>/</span>
                <span className="truncate">{viewTitles[view]}</span>
              </div>
              <h1 className="truncate text-[16px] font-bold text-slate-800 leading-tight">
                {viewTitles[view]}
              </h1>
            </div>
          </div>

          {/* Quick Exam Code Search Bar (Just like Azota Student/Teacher header) */}
          <form
            onSubmit={handleQuickCodeSubmit}
            className="hidden md:flex flex-1 max-w-md items-center relative"
          >
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={quickCode}
              onChange={(e) => setQuickCode(e.target.value)}
              placeholder="Nhập mã đề thi (vd: AZ-TOAN12) để vào thi nhanh..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-24 text-sm text-slate-700 placeholder:text-slate-400 focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15 transition"
            />
            <button
              type="submit"
              className="absolute right-1.5 rounded-full bg-[#1E40AF] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#1B3796] transition"
            >
              Vào thi
            </button>
          </form>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2">
            {/* Real-Time Sync Status Pill */}
            <div
              className={`hidden xl:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                syncStatus === 'connected'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
              title={
                syncStatus === 'connected'
                  ? `Đồng bộ thời gian thực (${onlineClients.total}/${capacity}): ${onlineClients.teachers} giáo viên, ${onlineClients.students} học sinh • ${onlineClients.loggedInUsers ?? 0} phiên đăng nhập${
                      totalActiveSessions > 0 ? ` • ${totalActiveSessions} học sinh đang làm bài` : ''
                    }`
                  : 'Đang kết nối lại máy chủ đồng bộ...'
              }
            >
              {syncStatus === 'connected' ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  <Wifi className="h-3.5 w-3.5" />
                  <span>
                    Live ({onlineClients.total.toLocaleString('vi-VN')}/{capacity.toLocaleString('vi-VN')})
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Đang nối...</span>
                </>
              )}
            </div>

            {isTeacher ? (
              <button
                onClick={() => openCreateExam()}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#1B3796] active:scale-[0.99] transition"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Tạo đề thi</span>
              </button>
            ) : currentUser ? (
              <button
                onClick={() => setView('practice_hub')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 transition"
              >
                <BookOpen className="h-4 w-4" />
                <span>Luyện tập ngay</span>
              </button>
            ) : null}

            <button
              onClick={() =>
                notify(
                  `Bạn có ${exams.filter((e) => e.status === 'published').length} đề thi đang mở và ${submissions.length} lượt nộp bài mới nhất.`,
                  'info'
                )
              }
              className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-[#1E40AF] transition"
              title="Thông báo"
            >
              <Bell className="h-5 w-5" />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
            </button>

            {/* User Profile & Auth Controls */}
            {currentUser ? (
              <div className="relative" ref={accountMenuRef}>
                <button
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/80 py-1 pl-1.5 pr-2.5 hover:border-blue-300 hover:bg-blue-50/40 transition"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E40AF] text-xs font-bold text-white">
                    {userName
                      .split(' ')
                      .slice(-2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                  <div className="hidden xl:block text-left leading-tight">
                    <div className="text-xs font-semibold text-slate-800 max-w-[130px] truncate">
                      {userName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {role === 'teacher' ? 'Giáo viên' : 'Học sinh'}
                    </div>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl z-50">
                    <div className="border-b border-slate-100 px-3 py-2.5">
                      <div className="text-sm font-bold text-slate-800 truncate">
                        {currentUser.fullName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {currentUser.email}
                      </div>
                      <span className="mt-1.5 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1E40AF]">
                        {currentUser.role === 'teacher' ? 'Tài khoản Giáo viên' : `Học sinh • Lớp ${currentUser.className || '12A1'}`}
                      </span>
                    </div>

                    <div className="py-1 space-y-0.5">
                      <button
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openAuth('login');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <LogIn className="h-4 w-4 text-[#1E40AF]" />
                        Đăng nhập tài khoản khác
                      </button>
                      <button
                        onClick={() => {
                          setAccountMenuOpen(false);
                          openAuth('register');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <UserPlus className="h-4 w-4 text-emerald-600" />
                        Đăng ký tài khoản mới
                      </button>
                      <button
                        onClick={() => {
                          setAccountMenuOpen(false);
                          logout();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Đăng xuất
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => openAuth('login')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#1E40AF] hover:text-[#1E40AF] transition"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Đăng nhập
                </button>
                <button
                  onClick={() => openAuth('register')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3 py-2 text-xs font-bold text-white hover:bg-[#1B3796] transition"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Đăng ký
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-[1360px]">{children}</div>
        </main>
      </div>

      <AuthScreen />
      <ToastOverlay toasts={toasts} />
    </div>
  );
};

const ToastOverlay: React.FC<{
  toasts: { id: string; type: 'success' | 'error' | 'info' | 'warning'; message: string }[];
}> = ({ toasts }) => {
  if (toasts.length === 0) return null;
  const styles = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    warning: 'bg-amber-500 text-white border-amber-400',
    info: 'bg-[#1E40AF] text-white border-blue-700',
  };
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${styles[t.type]}`}
        >
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
};
