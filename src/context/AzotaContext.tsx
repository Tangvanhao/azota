import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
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
  PracticeStats,
  Question,
  UserAccount,
  UserRole,
} from '../types/azota';
import { generateId, prepareExamQuestions } from '../utils/examParser';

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
  // Auth
  accounts: UserAccount[];
  currentUser: UserAccount | null;
  authModalMode: 'none' | 'login' | 'register';
  openAuth: (mode: 'login' | 'register') => void;
  closeAuth: () => void;
  login: (identifier: string, password: string) => { ok: boolean; error?: string };
  register: (payload: RegisterPayload) => { ok: boolean; error?: string };
  logout: () => void;
  loginDemoAccount: (role: UserRole) => void;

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

  // Data mutations
  saveExam: (exam: Exam) => void;
  deleteExam: (examId: string) => void;
  duplicateExam: (examId: string) => void;
  toggleExamPublish: (examId: string) => void;
  createFolder: (name: string, color?: string) => ExamFolder;
  deleteFolder: (folderId: string) => void;
  addSubmission: (sub: ExamSubmission) => void;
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
  CURRENT_USER_ID: 'azota_clone_current_user_id_v1',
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
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
      if (raw === null) return SEED_ACCOUNTS[0].id;
      return JSON.parse(raw) as string | null;
    } catch {
      return SEED_ACCOUNTS[0].id;
    }
  });
  const [authModalMode, setAuthModalMode] = useState<'none' | 'login' | 'register'>('none');

  const currentUser = useMemo(
    () => (currentUserId ? accounts.find((a) => a.id === currentUserId) || null : null),
    [accounts, currentUserId]
  );

  const [role, setRoleState] = useState<UserRole>(() =>
    readStorage<UserRole>(STORAGE_KEYS.ROLE, 'teacher')
  );
  const [teacherName, setTeacherNameState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.TEACHER_NAME, 'Thầy Nguyễn Minh Khôi')
  );
  const [studentName, setStudentNameState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.STUDENT_NAME, 'Nguyễn Hoàng Bảo Anh')
  );
  const [userClass, setUserClassState] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.USER_CLASS, '12A1')
  );

  const userName = currentUser
    ? currentUser.role === role
      ? currentUser.fullName
      : role === 'teacher'
      ? teacherName
      : studentName
    : role === 'teacher'
    ? teacherName
    : studentName;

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

  const [view, setView] = useState<AppView>('dashboard');
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [activeSubmissionId, setActiveSubmissionId] = useState<string | null>(null);
  const [activePracticeSession, setActivePracticeSession] =
    useState<PracticeSessionRequest | null>(null);
  const [pendingExamQuestions, setPendingExamQuestions] = useState<Question[] | null>(null);
  const [createExamInitialTab, setCreateExamInitialTab] = useState<'editor' | 'import' | 'config'>('editor');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
    } catch {}
  }, [accounts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, JSON.stringify(currentUserId));
    } catch {}
  }, [currentUserId]);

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
      localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(submissions));
    } catch {}
  }, [submissions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PRACTICE, JSON.stringify(practiceStats));
    } catch {}
  }, [practiceStats]);

  const notify = (message: string, type: ToastItem['type'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole);
    try {
      localStorage.setItem(STORAGE_KEYS.ROLE, JSON.stringify(newRole));
    } catch {}
    notify(
      newRole === 'teacher'
        ? 'Đã chuyển sang không gian Giáo viên'
        : 'Đã chuyển sang không gian Học sinh',
      'info'
    );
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

  const applySignedInUser = (acc: UserAccount) => {
    setCurrentUserId(acc.id);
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

  const login = (identifier: string, password: string): { ok: boolean; error?: string } => {
    const norm = identifier.trim().toLowerCase();
    if (!norm || !password) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ Email/SĐT và mật khẩu.' };
    }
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
    applySignedInUser(found);
    notify(`Đăng nhập thành công! Chào mừng ${found.fullName}`);
    return { ok: true };
  };

  const register = (payload: RegisterPayload): { ok: boolean; error?: string } => {
    const email = payload.email.trim().toLowerCase();
    const fullName = payload.fullName.trim();
    if (!fullName) return { ok: false, error: 'Vui lòng nhập họ và tên.' };
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Vui lòng nhập địa chỉ email hợp lệ.' };
    }
    if (payload.password.length < 6) {
      return { ok: false, error: 'Mật khẩu phải có ít nhất 6 ký tự.' };
    }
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
    applySignedInUser(newAcc);
    notify(`Đăng ký tài khoản ${payload.role === 'teacher' ? 'Giáo viên' : 'Học sinh'} thành công!`);
    return { ok: true };
  };

  const logout = () => {
    setCurrentUserId(null);
    setView('dashboard');
    setAuthModalMode('login');
    notify('Bạn đã đăng xuất khỏi tài khoản Azota', 'info');
  };

  const loginDemoAccount = (targetRole: UserRole) => {
    const acc = accounts.find((a) => a.role === targetRole) || SEED_ACCOUNTS[0];
    applySignedInUser(acc);
    notify(`Đã đăng nhập tài khoản mẫu: ${acc.fullName}`);
  };

  const openCreateExam = (
    prefillQuestions?: Question[],
    initialTab: 'editor' | 'import' | 'config' = 'editor'
  ) => {
    setEditingExamId(null);
    setPendingExamQuestions(prefillQuestions ?? null);
    setCreateExamInitialTab(initialTab);
    setView('create_exam');
  };

  const openEditExam = (examId: string) => {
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
    setExams((prev) => {
      const exists = prev.some((e) => e.id === exam.id);
      if (exists) {
        return prev.map((e) =>
          e.id === exam.id ? { ...exam, updatedAt: new Date().toISOString() } : e
        );
      }
      return [
        { ...exam, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        ...prev,
      ];
    });
  };

  const deleteExam = (examId: string) => {
    setExams((prev) => prev.filter((e) => e.id !== examId));
    notify('Đã xóa đề thi khỏi hệ thống', 'info');
  };

  const duplicateExam = (examId: string) => {
    const src = exams.find((e) => e.id === examId);
    if (!src) return;
    const clone: Exam = {
      ...src,
      id: generateId('exam'),
      code: `AZ-COPY${Math.floor(100 + Math.random() * 900)}`,
      title: `${src.title} (Bản sao)`,
      status: 'draft',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setExams((prev) => [clone, ...prev]);
    notify('Đã nhân bản đề thi thành công');
  };

  const toggleExamPublish = (examId: string) => {
    setExams((prev) =>
      prev.map((e) =>
        e.id === examId
          ? {
              ...e,
              status: e.status === 'published' ? 'draft' : 'published',
              updatedAt: new Date().toISOString(),
            }
          : e
      )
    );
    notify('Đã cập nhật trạng thái xuất bản của đề thi');
  };

  const createFolder = (name: string, color = '#1E40AF'): ExamFolder => {
    const folder: ExamFolder = {
      id: generateId('folder'),
      name: name.trim(),
      color,
      createdAt: new Date().toISOString(),
    };
    setFolders((prev) => [...prev, folder]);
    notify(`Đã tạo thư mục "${folder.name}"`);
    return folder;
  };

  const deleteFolder = (folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setExams((prev) =>
      prev.map((e) => (e.folderId === folderId ? { ...e, folderId: '' } : e))
    );
    notify('Đã xóa thư mục (các đề bên trong được giữ lại)', 'info');
  };

  const addSubmission = (sub: ExamSubmission) => {
    setSubmissions((prev) => [sub, ...prev]);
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
    setExams(SEED_EXAMS);
    setFolders(SEED_FOLDERS);
    setSubmissions(createSeedSubmissions());
    setPracticeStats(INITIAL_PRACTICE_STATS);
    setAccounts(SEED_ACCOUNTS);
    applySignedInUser(SEED_ACCOUNTS[0]);
    notify('Đã khôi phục toàn bộ dữ liệu mẫu Azota', 'info');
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
        accounts,
        currentUser,
        authModalMode,
        openAuth,
        closeAuth,
        login,
        register,
        logout,
        loginDemoAccount,
        role,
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
