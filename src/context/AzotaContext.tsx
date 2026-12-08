import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createSeedSubmissions,
  INITIAL_PRACTICE_STATS,
  SEED_ACCOUNTS,
  SEED_EXAMS,
  SEED_FOLDERS,
} from '../data/seedData';
import type {
  AppView,
  Exam,
  ExamFolder,
  ExamSubmission,
  LiveExamSession,
  OnlineClientsStats,
  PracticeStats,
  Question,
  SyncStatus,
  UserAccount,
  UserRole,
} from '../types/azota';
import { generateId, prepareExamQuestions } from '../utils/examParser';
import {
  apiBootstrap,
  apiCreateFolder,
  apiDeleteExam,
  apiDeleteFolder,
  apiFetchMe,
  apiLogin,
  apiLoginDemo,
  apiLogout,
  apiRegister,
  apiReportPresence,
  apiReset,
  apiSaveExam,
  apiSubmitExam,
} from '../utils/realtimeClient';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export interface PracticeSessionRequest {
  title: string;
  subtitle: string;
  questions: Question[];
  examId?: string;
  durationMinutes?: number; // 0 = unlimited
  shuffleQuestions?: boolean;
  shuffleAnswers?: boolean;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  role: UserRole;
  className?: string;
  schoolName?: string;
}

interface AzotaContextValue {
  // Real-Time Sync State
  syncStatus: SyncStatus;
  onlineClients: OnlineClientsStats;
  liveSessions: LiveExamSession[];
  totalActiveSessions: number;
  lastSyncedAt: string | null;
  reportExamPresence: typeof apiReportPresence;

  // Auth
  accounts: UserAccount[];
  currentUser: UserAccount | null;
  authLoading: boolean;
  authModalMode: 'none' | 'login' | 'register';
  openAuth: (mode: 'login' | 'register') => void;
  closeAuth: () => void;
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (payload: RegisterPayload) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  loginDemoAccount: (role: UserRole) => Promise<void>;

  // Permissions
  isTeacher: boolean;
  canDeleteExam: (exam: Exam) => boolean;
  canEditExam: (exam: Exam) => boolean;

  // Profile / Role
  role: UserRole;
  setRole: (role: UserRole) => void;
  userName: string;
  teacherName: string;
  studentName: string;
  setStudentName: (name: string) => void;
  userClass: string;
  setUserClass: (cls: string) => void;

  view: AppView;
  setView: (view: AppView) => void;

  exams: Exam[];
  folders: ExamFolder[];
  submissions: ExamSubmission[];
  practiceStats: PracticeStats;

  editingExamId: string | null;
  activeExamId: string | null;
  activeSubmissionId: string | null;
  activePracticeSession: PracticeSessionRequest | null;
  pendingExamQuestions: Question[] | null;
  createExamInitialTab: 'editor' | 'import' | 'config';

  // Navigation helpers
  openCreateExam: (
    prefillQuestions?: Question[],
    initialTab?: 'editor' | 'import' | 'config'
  ) => void;
  openEditExam: (examId: string) => void;
  openTakeExam: (examId: string) => void;
  openPracticeExam: (
    exam: Exam,
    options?: {
      durationMinutes?: number;
      shuffleQuestions?: boolean;
      shuffleAnswers?: boolean;
    }
  ) => void;
  openCustomPractice: (req: PracticeSessionRequest) => void;
  openSubmissionDetail: (submissionId: string) => void;

  // Data mutations (auto-synced in real time)
  saveExam: (exam: Exam) => void;
  deleteExam: (examId: string) => void;
  duplicateExam: (examId: string) => void;
  toggleExamPublish: (examId: string) => void;
  createFolder: (name: string, color?: string) => ExamFolder;
  deleteFolder: (folderId: string) => void;
  addSubmission: (sub: ExamSubmission, liveSessionId?: string | null) => void;
  recordPracticeAnswer: (questionId: string, isCorrect: boolean) => void;
  completePracticeSession: () => void;
  toggleBookmarkQuestion: (questionId: string) => void;
  removeWrongQuestion: (questionId: string) => void;
  resetDemoData: () => void;

  // All questions aggregated across exams
  allQuestions: (Question & { examTitle: string; examId: string })[];

  // Toasts
  toasts: ToastItem[];
  notify: (message: string, type?: ToastItem['type']) => void;
}

const STORAGE_KEYS = {
  EXAMS: 'azota_clone_exams_v1',
  FOLDERS: 'azota_clone_folders_v1',
  SUBMISSIONS: 'azota_clone_submissions_v1',
  PRACTICE: 'azota_clone_practice_v1',
  ROLE: 'azota_clone_role_v1',
  TEACHER_NAME: 'azota_clone_teacher_name_v1',
  STUDENT_NAME: 'azota_clone_student_name_v1',
  USER_CLASS: 'azota_clone_userclass_v1',
  ACCOUNTS: 'azota_clone_accounts_v1',
  CURRENT_USER: 'azota_clone_current_user_v3',
  AUTH_TOKEN: 'azota_clone_auth_token_v3',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const AzotaContext = createContext<AzotaContextValue | null>(null);

export const AzotaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [accounts, setAccounts] = useState<UserAccount[]>(() =>
    readStorage<UserAccount[]>(STORAGE_KEYS.ACCOUNTS, SEED_ACCOUNTS)
  );
  const [authToken, setAuthToken] = useState<string | null>(() =>
    readStorage<string | null>(STORAGE_KEYS.AUTH_TOKEN, null)
  );
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() =>
    readStorage<UserAccount | null>(STORAGE_KEYS.CURRENT_USER, null)
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'none' | 'login' | 'register'>('none');

  const [, setRoleState] = useState<UserRole>(() => {
    if (!currentUser) return 'student';
    return currentUser.role;
  });
  const [teacherName, setTeacherNameState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.TEACHER_NAME, '')
  );
  const [studentName, setStudentNameState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.STUDENT_NAME, '')
  );
  const [userClass, setUserClassState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.USER_CLASS, '')
  );

  // Sync role strictly with currentUser when signed in; guest defaults to student (non-teacher)
  const effectiveRole: UserRole = currentUser ? currentUser.role : 'student';
  const isTeacher = Boolean(currentUser && currentUser.role === 'teacher');

  const userName = currentUser ? currentUser.fullName : '';

  const canDeleteExam = useCallback(
    (exam: Exam): boolean => {
      if (!currentUser || currentUser.role !== 'teacher') return false;
      if (exam.authorId) {
        return exam.authorId === currentUser.id;
      }
      return (
        exam.authorName.trim().toLowerCase() ===
        currentUser.fullName.trim().toLowerCase()
      );
    },
    [currentUser]
  );

  const canEditExam = useCallback(
    (exam: Exam): boolean => {
      return canDeleteExam(exam);
    },
    [canDeleteExam]
  );

  const [exams, setExams] = useState<Exam[]>(() =>
    readStorage<Exam[]>(STORAGE_KEYS.EXAMS, SEED_EXAMS)
  );
  const [folders, setFolders] = useState<ExamFolder[]>(() =>
    readStorage<ExamFolder[]>(STORAGE_KEYS.FOLDERS, SEED_FOLDERS)
  );
  const [submissions, setSubmissions] = useState<ExamSubmission[]>(() =>
    readStorage<ExamSubmission[]>(STORAGE_KEYS.SUBMISSIONS, createSeedSubmissions())
  );
  const [practiceStats, setPracticeStats] = useState<PracticeStats>(() =>
    readStorage<PracticeStats>(STORAGE_KEYS.PRACTICE, INITIAL_PRACTICE_STATS)
  );

  // Real-Time Sync State
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [onlineClients, setOnlineClients] = useState<OnlineClientsStats>({
    total: 1,
    teachers: 0,
    students: 1,
    loggedInUsers: 0,
    activeSessions: 0,
    capacity: 1000,
    peakOnline: 1,
  });
  const [liveSessions, setLiveSessions] = useState<LiveExamSession[]>([]);
  const [totalActiveSessions, setTotalActiveSessions] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const clientIdRef = useRef<string | null>(null);
  const roleRef = useRef<UserRole>(effectiveRole);
  roleRef.current = effectiveRole;

  // Keep latest state in refs for initial server bootstrap
  const examsRef = useRef(exams);
  examsRef.current = exams;
  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const submissionsRef = useRef(submissions);
  submissionsRef.current = submissions;
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;

  const [view, setView] = useState<AppView>('dashboard');
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [activeSubmissionId, setActiveSubmissionId] = useState<string | null>(null);
  const [activePracticeSession, setActivePracticeSession] =
    useState<PracticeSessionRequest | null>(null);
  const [pendingExamQuestions, setPendingExamQuestions] = useState<Question[] | null>(null);
  const [createExamInitialTab, setCreateExamInitialTab] = useState<'editor' | 'import' | 'config'>('editor');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = generateId('toast');
    // Cap toasts to 3 max so high-concurrency bursts never flood the viewport
    setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Validate saved server session on mount
  useEffect(() => {
    if (!authToken) return;
    let active = true;
    apiFetchMe(authToken).then((res) => {
      if (!active) return;
      if (res.ok && res.user) {
        setCurrentUser(res.user);
        if (res.clients) setOnlineClients(res.clients);
      } else if (!res.offline) {
        setAuthToken(null);
        setCurrentUser(null);
      }
    });
    return () => {
      active = false;
    };
  }, [authToken]);

  // Persist lightweight local cache (capped so localStorage never overflows with 1,000+ users)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, JSON.stringify(authToken));
    } catch {}
  }, [authToken]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(currentUser));
    } catch {}
  }, [currentUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.EXAMS, JSON.stringify(exams));
    } catch {}
  }, [exams]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.FOLDERS, JSON.stringify(folders));
    } catch {}
  }, [folders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(submissions.slice(0, 40)));
    } catch {}
  }, [submissions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PRACTICE, JSON.stringify(practiceStats));
    } catch {}
  }, [practiceStats]);

  // ==================== REAL-TIME SSE CONNECTION (Teacher <-> Student) ====================
  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      setSyncStatus('offline');
      return;
    }

    setSyncStatus('connecting');
    const params = new URLSearchParams({
      role: effectiveRole,
      name: userName || 'Khách',
    });
    if (authToken) params.set('token', authToken);
    const es = new EventSource(`/api/events?${params.toString()}`);

    es.addEventListener('connected', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        clientIdRef.current = data.clientId || null;
        setSyncStatus('connected');
        setLastSyncedAt(new Date().toISOString());
        if (data.clients) setOnlineClients(data.clients);
        if (Array.isArray(data.activeSessions)) {
          setLiveSessions(data.activeSessions);
          setTotalActiveSessions(
            typeof data.totalActiveSessions === 'number'
              ? data.totalActiveSessions
              : data.activeSessions.length
          );
        }

        if (!data.initialized) {
          // Seed server once from initial data
          apiBootstrap({
            exams: examsRef.current,
            folders: foldersRef.current,
            submissions: submissionsRef.current,
            accounts: accountsRef.current,
          });
        } else {
          if (Array.isArray(data.exams)) setExams(data.exams);
          if (Array.isArray(data.folders)) setFolders(data.folders);
          if (Array.isArray(data.submissions)) setSubmissions(data.submissions);
        }
      } catch {}
    });

    es.addEventListener('state_sync', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (Array.isArray(data.exams)) setExams(data.exams);
        if (Array.isArray(data.folders)) setFolders(data.folders);
        if (Array.isArray(data.submissions)) setSubmissions(data.submissions);
        setLastSyncedAt(new Date().toISOString());
      } catch {}
    });

    es.addEventListener('exam_upserted', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          exam: Exam;
          isNew: boolean;
          actor: string;
          clientId: string | null;
        };
        if (!data.exam) return;

        setExams((prev) => {
          const exists = prev.some((e) => e.id === data.exam.id);
          return exists
            ? prev.map((e) => (e.id === data.exam.id ? data.exam : e))
            : [data.exam, ...prev];
        });
        setLastSyncedAt(new Date().toISOString());

        // Show live real-time toast on OTHER connected browsers/devices!
        if (data.clientId && data.clientId !== clientIdRef.current) {
          if (data.exam.status === 'published') {
            notify(
              data.isNew
                ? `🔔 Đề thi mới vừa được xuất bản: "${data.exam.title}" (Mã: ${data.exam.code})`
                : `🔄 Đề thi "${data.exam.title}" vừa được cập nhật theo thời gian thực!`,
              'info'
            );
          } else if (roleRef.current === 'teacher') {
            notify(`📝 Giáo viên khác vừa cập nhật bản nháp: "${data.exam.title}"`, 'info');
          }
        }
      } catch {}
    });

    es.addEventListener('exam_deleted', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          examId: string;
          examTitle?: string;
          clientId: string | null;
        };
        setExams((prev) => prev.filter((e) => e.id !== data.examId));
        setLastSyncedAt(new Date().toISOString());
        if (data.clientId && data.clientId !== clientIdRef.current && data.examTitle) {
          notify(`Đề thi "${data.examTitle}" đã được gỡ khỏi hệ thống`, 'warning');
        }
      } catch {}
    });

    es.addEventListener('folders_sync', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (Array.isArray(data.folders)) setFolders(data.folders);
        setLastSyncedAt(new Date().toISOString());
      } catch {}
    });

    es.addEventListener('submission_created', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          submission: ExamSubmission;
          clientId: string | null;
        };
        if (!data.submission) return;
        setSubmissions((prev) =>
          prev.some((s) => s.id === data.submission.id)
            ? prev
            : [data.submission, ...prev].slice(0, 500)
        );
        setLastSyncedAt(new Date().toISOString());
        if (data.clientId && data.clientId !== clientIdRef.current) {
          notify(
            `🎯 ${data.submission.studentName} (${data.submission.studentClass}) vừa nộp bài "${data.submission.examTitle}" — ${data.submission.score.toFixed(1)}/10 điểm!`,
            'success'
          );
        }
      } catch {}
    });

    es.addEventListener('submissions_batch', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data) as {
          submissions: ExamSubmission[];
          count: number;
        };
        if (!Array.isArray(data.submissions) || data.submissions.length === 0) return;
        setSubmissions((prev) => {
          const existing = new Set(prev.map((s) => s.id));
          const fresh = data.submissions.filter((s) => !existing.has(s.id));
          return [...fresh, ...prev].slice(0, 500);
        });
        setLastSyncedAt(new Date().toISOString());
        notify(`🎯 Có ${data.count} bài thi mới vừa được nộp đồng loạt!`, 'success');
      } catch {}
    });

    es.addEventListener('presence_update', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (Array.isArray(data.activeSessions)) {
          setLiveSessions(data.activeSessions);
          setTotalActiveSessions(
            typeof data.totalActiveSessions === 'number'
              ? data.totalActiveSessions
              : data.activeSessions.length
          );
        }
      } catch {}
    });

    es.addEventListener('clients_update', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.clients) setOnlineClients(data.clients);
      } catch {}
    });

    es.onerror = () => {
      setSyncStatus('connecting');
    };

    return () => {
      es.close();
    };
  }, [effectiveRole, userName, authToken, notify]);

  // Same-browser tab sync fallback (works even if server is offline)
  const channelRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('azota_realtime_fallback');
    channelRef.current = ch;
    ch.onmessage = (e) => {
      const msg = e.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'exam_upserted' && msg.exam) {
        setExams((prev) =>
          prev.some((x) => x.id === msg.exam.id)
            ? prev.map((x) => (x.id === msg.exam.id ? msg.exam : x))
            : [msg.exam, ...prev]
        );
      } else if (msg.type === 'exam_deleted' && msg.examId) {
        setExams((prev) => prev.filter((x) => x.id !== msg.examId));
      } else if (msg.type === 'submission_created' && msg.submission) {
        setSubmissions((prev) =>
          prev.some((s) => s.id === msg.submission.id) ? prev : [msg.submission, ...prev]
        );
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  const setRole = (newRole: UserRole) => {
    if (!currentUser || currentUser.role !== newRole) {
      notify(
        newRole === 'teacher'
          ? 'Vui lòng đăng nhập tài khoản Giáo viên để sử dụng không gian Giáo viên'
          : 'Vui lòng đăng nhập tài khoản Học sinh để sử dụng không gian Học sinh',
        'info'
      );
      setAuthModalMode('login');
      return;
    }
    setRoleState(newRole);
  };

  const setStudentName = (name: string) => {
    setStudentNameState(name);
    try {
      localStorage.setItem(STORAGE_KEYS.STUDENT_NAME, JSON.stringify(name));
    } catch {}
  };

  const setUserClass = (cls: string) => {
    setUserClassState(cls);
    try {
      localStorage.setItem(STORAGE_KEYS.USER_CLASS, JSON.stringify(cls));
    } catch {}
  };

  // Auth actions
  const openAuth = (mode: 'login' | 'register') => setAuthModalMode(mode);
  const closeAuth = () => setAuthModalMode('none');

  const applySignedInUser = (acc: UserAccount, token?: string | null) => {
    setCurrentUser(acc);
    if (token !== undefined) setAuthToken(token);
    setRoleState(acc.role);
    try {
      localStorage.setItem(STORAGE_KEYS.ROLE, JSON.stringify(acc.role));
    } catch {}
    if (acc.role === 'teacher') {
      setTeacherNameState(acc.fullName);
      try {
        localStorage.setItem(STORAGE_KEYS.TEACHER_NAME, JSON.stringify(acc.fullName));
      } catch {}
    } else {
      setStudentName(acc.fullName);
      if (acc.className) setUserClass(acc.className);
    }
    setAuthModalMode('none');
  };

  const login = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const norm = identifier.trim().toLowerCase();
    if (!norm || !password) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ Email/SĐT và mật khẩu.' };
    }
    setAuthLoading(true);
    try {
      const serverRes = await apiLogin(norm, password);
      if (serverRes.ok && serverRes.user) {
        if (serverRes.clients) setOnlineClients(serverRes.clients);
        applySignedInUser(serverRes.user, serverRes.token || null);
        notify(`Đăng nhập thành công! Chào mừng ${serverRes.user.fullName}`);
        return { ok: true };
      }
      if (!serverRes.offline) {
        return { ok: false, error: serverRes.error || 'Đăng nhập thất bại.' };
      }
      // Offline fallback to local accounts
      const found = accounts.find(
        (a) =>
          (a.email.toLowerCase() === norm || (a.phone && a.phone.trim() === norm)) &&
          a.password === password
      );
      if (!found) {
        return {
          ok: false,
          error: 'Email/Số điện thoại hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.',
        };
      }
      applySignedInUser(found, null);
      notify(`Đăng nhập thành công! Chào mừng ${found.fullName}`);
      return { ok: true };
    } finally {
      setAuthLoading(false);
    }
  };

  const register = async (
    payload: RegisterPayload
  ): Promise<{ ok: boolean; error?: string }> => {
    const email = payload.email.trim().toLowerCase();
    const fullName = payload.fullName.trim();
    if (!fullName) return { ok: false, error: 'Vui lòng nhập họ và tên.' };
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Vui lòng nhập địa chỉ email hợp lệ.' };
    }
    if (payload.password.length < 6) {
      return { ok: false, error: 'Mật khẩu phải có ít nhất 6 ký tự.' };
    }
    setAuthLoading(true);
    try {
      const serverRes = await apiRegister({
        ...payload,
        fullName,
        email,
      });
      if (serverRes.ok && serverRes.user) {
        if (serverRes.clients) setOnlineClients(serverRes.clients);
        applySignedInUser(serverRes.user, serverRes.token || null);
        notify(
          `Đăng ký tài khoản ${payload.role === 'teacher' ? 'Giáo viên' : 'Học sinh'} thành công!`
        );
        return { ok: true };
      }
      if (!serverRes.offline) {
        return { ok: false, error: serverRes.error || 'Đăng ký thất bại.' };
      }
      // Offline fallback
      if (accounts.some((a) => a.email.toLowerCase() === email)) {
        return { ok: false, error: 'Email này đã được đăng ký. Vui lòng đăng nhập.' };
      }
      const newAcc: UserAccount = {
        id: generateId('acc'),
        fullName,
        email,
        phone: payload.phone?.trim() || '',
        password: payload.password,
        role: payload.role,
        className: payload.className?.trim() || (payload.role === 'student' ? '12A1' : ''),
        schoolName: payload.schoolName?.trim() || '',
        createdAt: new Date().toISOString(),
      };
      setAccounts((prev) => [newAcc, ...prev]);
      applySignedInUser(newAcc, null);
      notify(
        `Đăng ký tài khoản ${payload.role === 'teacher' ? 'Giáo viên' : 'Học sinh'} thành công!`
      );
      return { ok: true };
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = () => {
    apiLogout(authToken);
    setAuthToken(null);
    setCurrentUser(null);
    setView('dashboard');
    setAuthModalMode('login');
    notify('Bạn đã đăng xuất khỏi tài khoản Azota', 'info');
  };

  const loginDemoAccount = async (targetRole: UserRole) => {
    setAuthLoading(true);
    try {
      const serverRes = await apiLoginDemo(targetRole);
      if (serverRes.ok && serverRes.user) {
        if (serverRes.clients) setOnlineClients(serverRes.clients);
        applySignedInUser(serverRes.user, serverRes.token || null);
        notify(`Đã đăng nhập tài khoản mẫu: ${serverRes.user.fullName}`);
        return;
      }
      const acc = accounts.find((a) => a.role === targetRole) || SEED_ACCOUNTS[0];
      applySignedInUser(acc, null);
      notify(`Đã đăng nhập tài khoản mẫu: ${acc.fullName}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const openCreateExam = (
    prefillQuestions?: Question[],
    initialTab: 'editor' | 'import' | 'config' = 'editor'
  ) => {
    if (!currentUser || currentUser.role !== 'teacher') {
      notify('Vui lòng đăng nhập tài khoản Giáo viên để tạo đề thi!', 'warning');
      setAuthModalMode('login');
      return;
    }
    setEditingExamId(null);
    setPendingExamQuestions(prefillQuestions ?? null);
    setCreateExamInitialTab(initialTab);
    setView('create_exam');
  };

  const openEditExam = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target) return;
    if (!canEditExam(target)) {
      notify(
        `Chỉ giáo viên tạo ra đề thi này (${target.authorName}) mới có quyền chỉnh sửa!`,
        'warning'
      );
      if (!currentUser) setAuthModalMode('login');
      return;
    }
    setEditingExamId(examId);
    setPendingExamQuestions(null);
    setCreateExamInitialTab('editor');
    setView('create_exam');
  };

  const openTakeExam = (examId: string) => {
    setActiveExamId(examId);
    setView('take_exam');
  };

  const openPracticeExam = (
    exam: Exam,
    options?: {
      durationMinutes?: number;
      shuffleQuestions?: boolean;
      shuffleAnswers?: boolean;
    }
  ) => {
    const doShuffleQ = options?.shuffleQuestions ?? exam.config.shuffleQuestions;
    const doShuffleA = options?.shuffleAnswers ?? exam.config.shuffleAnswers;
    const prepared = prepareExamQuestions(exam.questions, doShuffleQ, doShuffleA);
    setActivePracticeSession({
      title: exam.title,
      subtitle: `${exam.subject} • ${exam.grade} • Mã đề ${exam.code}`,
      questions: prepared,
      examId: exam.id,
      durationMinutes: options?.durationMinutes ?? 0,
      shuffleQuestions: doShuffleQ,
      shuffleAnswers: doShuffleA,
    });
    setView('practice_session');
  };

  const openCustomPractice = (req: PracticeSessionRequest) => {
    const prepared = prepareExamQuestions(
      req.questions,
      Boolean(req.shuffleQuestions),
      Boolean(req.shuffleAnswers)
    );
    setActivePracticeSession({
      ...req,
      questions: prepared,
      durationMinutes: req.durationMinutes ?? 0,
    });
    setView('practice_session');
  };

  const openSubmissionDetail = (submissionId: string) => {
    setActiveSubmissionId(submissionId);
    setView('submission_detail');
  };

  const saveExam = (exam: Exam) => {
    if (!currentUser || currentUser.role !== 'teacher') {
      notify('Vui lòng đăng nhập tài khoản Giáo viên để lưu hoặc xuất bản đề thi!', 'warning');
      setAuthModalMode('login');
      return;
    }
    const existing = exams.find((e) => e.id === exam.id);
    if (existing && !canEditExam(existing)) {
      notify(
        `Chỉ giáo viên tạo ra đề thi này (${existing.authorName}) mới có quyền chỉnh sửa!`,
        'error'
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const updated: Exam = {
      ...exam,
      authorId: existing?.authorId || currentUser.id,
      authorName: existing?.authorName || currentUser.fullName,
      createdAt: existing?.createdAt || exam.createdAt || nowIso,
      updatedAt: nowIso,
    };
    setExams((prev) => {
      const exists = prev.some((e) => e.id === exam.id);
      return exists
        ? prev.map((e) => (e.id === exam.id ? updated : e))
        : [updated, ...prev];
    });
    apiSaveExam(updated, currentUser.fullName, clientIdRef.current, currentUser.id);
    channelRef.current?.postMessage({ type: 'exam_upserted', exam: updated });
  };

  const deleteExam = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target) return;
    if (!canDeleteExam(target)) {
      notify(
        `Chỉ giáo viên tạo ra đề thi này (${target.authorName}) mới có quyền xóa!`,
        'error'
      );
      if (!currentUser) setAuthModalMode('login');
      return;
    }
    setExams((prev) => prev.filter((e) => e.id !== examId));
    apiDeleteExam(examId, clientIdRef.current, {
      id: currentUser!.id,
      role: currentUser!.role,
      name: currentUser!.fullName,
    }).then((res) => {
      if (!res.ok) {
        // Restore if server rejected
        setExams((prev) => (prev.some((e) => e.id === target.id) ? prev : [target, ...prev]));
        notify(res.error || 'Không có quyền xóa đề thi này!', 'error');
      }
    });
    channelRef.current?.postMessage({ type: 'exam_deleted', examId });
    notify('Đã xóa đề thi của bạn khỏi hệ thống', 'info');
  };

  const duplicateExam = (examId: string) => {
    if (!currentUser || currentUser.role !== 'teacher') {
      notify('Vui lòng đăng nhập tài khoản Giáo viên để nhân bản đề thi!', 'warning');
      setAuthModalMode('login');
      return;
    }
    const src = exams.find((e) => e.id === examId);
    if (!src) return;
    const clone: Exam = {
      ...src,
      id: generateId('exam'),
      code: `AZ-COPY${Math.floor(100 + Math.random() * 900)}`,
      title: `${src.title} (Bản sao)`,
      authorId: currentUser.id,
      authorName: currentUser.fullName,
      status: 'draft',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setExams((prev) => [clone, ...prev]);
    apiSaveExam(clone, currentUser.fullName, clientIdRef.current, currentUser.id);
    notify('Đã nhân bản đề thi thành bản sao của bạn');
  };

  const toggleExamPublish = (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target) return;
    if (!canEditExam(target)) {
      notify(
        `Chỉ giáo viên tạo ra đề thi này (${target.authorName}) mới có quyền đổi trạng thái xuất bản!`,
        'warning'
      );
      return;
    }
    const nextExam: Exam = {
      ...target,
      status: target.status === 'published' ? 'draft' : 'published',
      updatedAt: new Date().toISOString(),
    };
    setExams((prev) => prev.map((e) => (e.id === examId ? nextExam : e)));
    apiSaveExam(nextExam, currentUser!.fullName, clientIdRef.current, currentUser!.id);
    channelRef.current?.postMessage({ type: 'exam_upserted', exam: nextExam });
    notify(
      nextExam.status === 'published'
        ? 'Đã xuất bản đề thi — đồng bộ ngay tới toàn bộ học sinh!'
        : 'Đã chuyển đề thi về bản nháp (đã đồng bộ)'
    );
  };

  const createFolder = (name: string, color = '#1E40AF'): ExamFolder => {
    const folder: ExamFolder = {
      id: generateId('folder'),
      name: name.trim(),
      color,
      createdAt: new Date().toISOString(),
    };
    setFolders((prev) => [...prev, folder]);
    apiCreateFolder(folder, clientIdRef.current);
    notify(`Đã tạo thư mục "${folder.name}"`);
    return folder;
  };

  const deleteFolder = (folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setExams((prev) =>
      prev.map((e) => (e.folderId === folderId ? { ...e, folderId: '' } : e))
    );
    apiDeleteFolder(folderId, clientIdRef.current);
    notify('Đã xóa thư mục (các đề bên trong được giữ lại)', 'info');
  };

  const addSubmission = (sub: ExamSubmission, liveSessionId: string | null = null) => {
    setSubmissions((prev) => [sub, ...prev]);
    apiSubmitExam(sub, liveSessionId, clientIdRef.current);
    channelRef.current?.postMessage({ type: 'submission_created', submission: sub });

    const wrongIds = sub.details
      .filter((d) => d.status === 'wrong' || d.status === 'partial')
      .map((d) => d.question.id);
    if (wrongIds.length > 0) {
      setPracticeStats((prev) => ({
        ...prev,
        wrongQuestionIds: Array.from(new Set([...wrongIds, ...prev.wrongQuestionIds])),
      }));
    }
  };

  const recordPracticeAnswer = (questionId: string, isCorrect: boolean) => {
    setPracticeStats((prev) => {
      const nextStreak = isCorrect ? prev.currentStreak + 1 : 0;
      const wrongSet = new Set(prev.wrongQuestionIds);
      if (isCorrect) {
        wrongSet.delete(questionId);
      } else {
        wrongSet.add(questionId);
      }
      return {
        ...prev,
        totalAnswered: prev.totalAnswered + 1,
        totalCorrect: prev.totalCorrect + (isCorrect ? 1 : 0),
        currentStreak: nextStreak,
        bestStreak: Math.max(prev.bestStreak, nextStreak),
        wrongQuestionIds: Array.from(wrongSet),
      };
    });
  };

  const completePracticeSession = () => {
    setPracticeStats((prev) => ({
      ...prev,
      sessionsCompleted: prev.sessionsCompleted + 1,
    }));
  };

  const toggleBookmarkQuestion = (questionId: string) => {
    setPracticeStats((prev) => {
      const exists = prev.bookmarkedQuestionIds.includes(questionId);
      return {
        ...prev,
        bookmarkedQuestionIds: exists
          ? prev.bookmarkedQuestionIds.filter((id) => id !== questionId)
          : [questionId, ...prev.bookmarkedQuestionIds],
      };
    });
  };

  const removeWrongQuestion = (questionId: string) => {
    setPracticeStats((prev) => ({
      ...prev,
      wrongQuestionIds: prev.wrongQuestionIds.filter((id) => id !== questionId),
    }));
  };

  const resetDemoData = () => {
    const freshSubs = createSeedSubmissions();
    setExams(SEED_EXAMS);
    setFolders(SEED_FOLDERS);
    setSubmissions(freshSubs);
    setPracticeStats(INITIAL_PRACTICE_STATS);
    setAccounts(SEED_ACCOUNTS);
    apiReset({
      exams: SEED_EXAMS,
      folders: SEED_FOLDERS,
      submissions: freshSubs,
      accounts: SEED_ACCOUNTS,
    });
    setCurrentUser(null);
    setAuthToken(null);
    notify('Đã khôi phục toàn bộ dữ liệu mẫu Azota và đồng bộ lên server', 'info');
  };

  const allQuestions = useMemo(() => {
    const list: (Question & { examTitle: string; examId: string })[] = [];
    const seen = new Set<string>();
    exams.forEach((ex) => {
      ex.questions.forEach((q) => {
        if (!seen.has(q.id)) {
          seen.add(q.id);
          list.push({ ...q, examTitle: ex.title, examId: ex.id });
        }
      });
    });
    return list;
  }, [exams]);

  return (
    <AzotaContext.Provider
      value={{
        syncStatus,
        onlineClients,
        liveSessions,
        totalActiveSessions,
        lastSyncedAt,
        reportExamPresence: apiReportPresence,
        accounts,
        currentUser,
        authLoading,
        authModalMode,
        openAuth,
        closeAuth,
        login,
        register,
        logout,
        loginDemoAccount,
        isTeacher,
        canDeleteExam,
        canEditExam,
        role: effectiveRole,
        setRole,
        userName,
        teacherName,
        studentName,
        setStudentName,
        userClass,
        setUserClass,
        view,
        setView,
        exams,
        folders,
        submissions,
        practiceStats,
        editingExamId,
        activeExamId,
        activeSubmissionId,
        activePracticeSession,
        pendingExamQuestions,
        createExamInitialTab,
        openCreateExam,
        openEditExam,
        openTakeExam,
        openPracticeExam,
        openCustomPractice,
        openSubmissionDetail,
        saveExam,
        deleteExam,
        duplicateExam,
        toggleExamPublish,
        createFolder,
        deleteFolder,
        addSubmission,
        recordPracticeAnswer,
        completePracticeSession,
        toggleBookmarkQuestion,
        removeWrongQuestion,
        resetDemoData,
        allQuestions,
        toasts,
        notify,
      }}
    >
      {children}
    </AzotaContext.Provider>
  );
};

export function useAzota(): AzotaContextValue {
  const ctx = useContext(AzotaContext);
  if (!ctx) throw new Error('useAzota must be used inside AzotaProvider');
  return ctx;
}
