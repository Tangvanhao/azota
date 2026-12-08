import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Phone,
  School,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import type { UserRole } from '../types/azota';
import { AzotaLogo } from './AzotaLayout';

export const AuthScreen: React.FC = () => {
  const {
    authModalMode,
    currentUser,
    authLoading,
    onlineClients,
    openAuth,
    closeAuth,
    login,
    register,
    loginDemoAccount,
  } = useAzota();

  const [mode, setMode] = useState<'login' | 'register'>(
    authModalMode === 'register' ? 'register' : 'login'
  );

  // Login form
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Register form
  const [regRole, setRegRole] = useState<UserRole>('student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [className, setClassName] = useState('12A1');
  const [schoolName, setSchoolName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  const [error, setError] = useState('');

  useEffect(() => {
    if (authModalMode === 'login' || authModalMode === 'register') {
      setMode(authModalMode);
      setError('');
    }
  }, [authModalMode]);

  if (authModalMode === 'none') return null;

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    openAuth(next);
    setError('');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = await login(identifier, loginPassword);
    if (!res.ok) {
      setError(res.error || 'Đăng nhập thất bại.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (regPassword !== regConfirm) {
      setError('Mật khẩu xác nhận không khớp. Vui lòng nhập lại.');
      return;
    }
    const res = await register({
      fullName,
      email,
      phone,
      password: regPassword,
      role: regRole,
      className: regRole === 'student' ? className : undefined,
      schoolName,
    });
    if (!res.ok) {
      setError(res.error || 'Đăng ký thất bại.');
    }
  };

  const capacity = onlineClients.capacity || 1000;
  const activeCount = Math.max(onlineClients.total, onlineClients.loggedInUsers || 0);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="animate-modal-in relative grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-3xl border border-white/20 bg-white shadow-2xl md:grid-cols-12">
        {/* Close button */}
        <button
          onClick={closeAuth}
          className="absolute right-4 top-4 z-10 rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition"
          title="Đóng"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Iconic Azota Branding Panel */}
        <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-gradient-to-br from-[#1E40AF] via-[#1C3B9E] to-[#142970] p-8 text-white relative overflow-hidden">
          <div className="pointer-events-none absolute -right-12 -bottom-12 h-56 w-56 rounded-full bg-sky-400/20 blur-2xl" />
          <div className="pointer-events-none absolute -left-10 top-1/2 h-40 w-40 rounded-full bg-white/10 blur-xl" />

          <div className="relative">
            <AzotaLogo />
            <h2 className="mt-7 text-2xl font-extrabold leading-snug">
              Nền tảng Tạo đề thi, Kiểm tra & Luyện tập chuẩn Azota
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-blue-100/90">
              Giải pháp học tập trực tuyến toàn diện cho Giáo viên và Học sinh Việt Nam.
            </p>
          </div>

          <div className="relative space-y-3.5 text-xs text-blue-50">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-300 mt-0.5" />
              <span>Tạo đề từ file Word / văn bản, trộn câu hỏi & đảo đáp án tự động</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300 mt-0.5" />
              <span>Phòng thi bấm giờ chuẩn OMR, xuất link làm bài và mã QR chia sẻ tức thì</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-sky-300 mt-0.5" />
              <span>Chế độ Luyện tập chọn lại khi sai, chỉnh số phút & lời giải chi tiết</span>
            </div>
          </div>

          <div className="relative space-y-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
              <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  Hệ thống tải cao 1.000+ Users
                </span>
                <span className="inline-flex items-center gap-1 text-white">
                  <Users className="h-3.5 w-3.5 text-sky-300" />
                  {activeCount}/{capacity}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(4, Math.round((activeCount / capacity) * 100)))}%` }}
                />
              </div>
            </div>
            <div className="border-t border-white/15 pt-3 text-[11px] text-blue-200/80">
              © 2026 Azota Education Platform
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
          <div className="md:hidden mb-4">
            <AzotaLogo dark />
          </div>

          {/* Auth Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition ${
                mode === 'login'
                  ? 'bg-white text-[#1E40AF] shadow-xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <LogIn className="h-4 w-4" />
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold transition ${
                mode === 'register'
                  ? 'bg-white text-[#1E40AF] shadow-xs'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Đăng ký
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* LOGIN TAB */}
          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Chào mừng trở lại Azota!
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Đăng nhập bằng Email hoặc Số điện thoại để quản lý đề thi và lưu lịch sử học tập.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Email hoặc Số điện thoại
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="VD: giaovien@azota.vn hoặc 0912345678"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Nhập mật khẩu (mẫu: 123456)"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-10 text-sm focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1E40AF] to-[#2563EB] py-3 text-sm font-extrabold text-white shadow-md shadow-blue-600/20 hover:from-[#1B3796] hover:to-[#1D4ED8] disabled:opacity-60 transition"
              >
                {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                {authLoading ? 'Đang xác thực...' : 'Đăng nhập ngay'}
              </button>

              {/* Demo Quick Login Shortcuts */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Đăng nhập nhanh tài khoản mẫu (MK: 123456)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => loginDemoAccount('teacher')}
                    className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:border-[#1E40AF] hover:bg-blue-50/60 transition"
                  >
                    <UserCheck className="h-4 w-4 shrink-0 text-[#1E40AF]" />
                    <div className="min-w-0">
                      <div className="font-bold text-[#1E40AF]">Tài khoản Giáo viên</div>
                      <div className="truncate text-[11px] text-slate-400">
                        giaovien@azota.vn
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => loginDemoAccount('student')}
                    className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50/60 transition"
                  >
                    <GraduationCap className="h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0">
                      <div className="font-bold text-emerald-700">Tài khoản Học sinh</div>
                      <div className="truncate text-[11px] text-slate-400">
                        hocsinh@azota.vn
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                <span>
                  Chưa có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-bold text-[#1E40AF] hover:underline"
                  >
                    Đăng ký miễn phí
                  </button>
                </span>
                {!currentUser && (
                  <button
                    type="button"
                    onClick={closeAuth}
                    className="font-semibold text-slate-400 hover:text-slate-600"
                  >
                    Dùng thử chế độ khách →
                  </button>
                )}
              </div>
            </form>
          ) : (
            /* REGISTER TAB (Authentic Azota Role-Selection Register UI) */
            <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Tạo tài khoản Azota mới
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Chọn vai trò của bạn để trải nghiệm giao diện phù hợp nhất.
                </p>
              </div>

              {/* Authentic Azota Role Selection Cards */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRegRole('student')}
                  className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition ${
                    regRole === 'student'
                      ? 'border-[#1E40AF] bg-blue-50/70'
                      : 'border-slate-200 bg-white hover:border-blue-300'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      regRole === 'student'
                        ? 'bg-[#1E40AF] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-800">
                      Tôi là Học sinh
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Làm bài & Luyện tập
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRegRole('teacher')}
                  className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition ${
                    regRole === 'teacher'
                      ? 'border-[#1E40AF] bg-blue-50/70'
                      : 'border-slate-200 bg-white hover:border-blue-300'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      regRole === 'teacher'
                        ? 'bg-[#1E40AF] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-800">
                      Tôi là Giáo viên
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Tạo đề & Chấm điểm
                    </div>
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Họ và tên *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={
                        regRole === 'teacher' ? 'VD: Cô Nguyễn Thu Trang' : 'VD: Lê Minh Đức'
                      }
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Email *
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ban@email.com"
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Số điện thoại
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09xx xxx xxx"
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:outline-none"
                    />
                  </div>
                </div>

                {regRole === 'student' ? (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Lớp học
                    </label>
                    <input
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="VD: 12A1"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                    />
                  </div>
                ) : null}

                <div className={regRole === 'teacher' ? 'sm:col-span-2' : ''}>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Trường học (tùy chọn)
                  </label>
                  <div className="relative">
                    <School className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="VD: THPT Chu Văn An"
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Mật khẩu (tối thiểu 6 ký tự) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Xác nhận mật khẩu *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regConfirm}
                    onChange={(e) => setRegConfirm(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1E40AF] to-[#2563EB] py-3 text-sm font-extrabold text-white shadow-md shadow-blue-600/20 hover:from-[#1B3796] hover:to-[#1D4ED8] disabled:opacity-60 transition"
              >
                {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                {authLoading ? 'Đang khởi tạo tài khoản...' : 'Hoàn tất đăng ký'}
              </button>

              <p className="text-center text-xs text-slate-500">
                Đã có tài khoản Azota?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-[#1E40AF] hover:underline"
                >
                  Đăng nhập ngay
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
