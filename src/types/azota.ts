export type UserRole = 'teacher' | 'student';

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  password?: string;
  role: UserRole;
  className?: string;
  schoolName?: string;
  createdAt: string;
}

export type QuestionType = 'multiple_choice' | 'true_false' | 'short_answer';

export type Difficulty = 'nhan_biet' | 'thong_hieu' | 'van_dung' | 'van_dung_cao';

export interface MultipleChoiceOption {
  id: string;
  label: string; // 'A' | 'B' | 'C' | 'D'
  text: string;
}

export interface TrueFalseStatement {
  id: string;
  label: string; // 'a' | 'b' | 'c' | 'd'
  text: string;
  isTrue: boolean;
}

export interface Question {
  id: string;
  type: QuestionType;
  content: string;
  options?: MultipleChoiceOption[];
  correctOptionId?: string;
  trueFalseItems?: TrueFalseStatement[];
  correctTextAnswers?: string[];
  points: number;
  difficulty: Difficulty;
  explanation: string;
  hint?: string;
  subject: string;
}

export interface ExamFolder {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface ExamConfig {
  durationMinutes: number; // 0 = unlimited
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
  password: string;
  maxAttempts: number; // 0 = unlimited
  antiCheatMonitor: boolean;
  showScoreAfterSubmit: boolean;
  showAnswerAfterSubmit: 'immediately' | 'only_score' | 'never';
  allowPractice: boolean;
  openTime?: string;
  closeTime?: string;
}

export interface Exam {
  id: string;
  code: string;
  title: string;
  description: string;
  subject: string;
  grade: string;
  folderId: string;
  status: 'published' | 'draft';
  questions: Question[];
  config: ExamConfig;
  authorId?: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentAnswer {
  questionId: string;
  selectedOptionId?: string;
  trueFalseSelections?: Record<string, boolean>;
  textAnswer?: string;
}

export interface GradedQuestionDetail {
  question: Question;
  answer?: StudentAnswer;
  earnedPoints: number;
  maxPoints: number;
  status: 'correct' | 'partial' | 'wrong' | 'unanswered';
}

export interface ExamSubmission {
  id: string;
  examId: string;
  examTitle: string;
  examCode: string;
  subject: string;
  studentName: string;
  studentClass: string;
  mode: 'exam' | 'practice';
  answers: Record<string, StudentAnswer>;
  score: number; // scaled to 10
  rawPoints: number;
  maxPoints: number;
  correctCount: number;
  partialCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestions: number;
  durationSeconds: number;
  tabSwitches: number;
  submittedAt: string;
  details: GradedQuestionDetail[];
}

export interface PracticeStats {
  totalAnswered: number;
  totalCorrect: number;
  currentStreak: number;
  bestStreak: number;
  wrongQuestionIds: string[];
  bookmarkedQuestionIds: string[];
  sessionsCompleted: number;
}

export interface LiveExamSession {
  sessionId: string;
  studentName: string;
  studentClass: string;
  examId: string;
  examTitle: string;
  examCode: string;
  answeredCount: number;
  totalQuestions: number;
  tabSwitches: number;
  remainingSeconds: number;
  durationMinutes: number;
  startedAt: string;
  lastSeen: number;
}

export interface OnlineClientsStats {
  total: number;
  teachers: number;
  students: number;
  loggedInUsers?: number;
  activeSessions?: number;
  capacity?: number;
  peakOnline?: number;
}

export type SyncStatus = 'connected' | 'connecting' | 'offline';

export type AppView =
  | 'dashboard'
  | 'exams'
  | 'create_exam'
  | 'exam_center'
  | 'take_exam'
  | 'practice_hub'
  | 'practice_session'
  | 'question_bank'
  | 'results'
  | 'submission_detail';

export const DIFFICULTY_LABELS: Record<Difficulty, { label: string; color: string; bg: string }> = {
  nhan_biet: { label: 'Nhận biết', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
  thong_hieu: { label: 'Thông hiểu', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
  van_dung: { label: 'Vận dụng', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
  van_dung_cao: { label: 'Vận dụng cao', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200' },
};

export const SUBJECTS = [
  'Toán học',
  'Tiếng Anh',
  'Vật Lý',
  'Hóa học',
  'Sinh học',
  'Ngữ văn',
  'Lịch sử',
  'Địa lý',
  'Tin học',
  'GDCD / KTPL',
  'Khác',
];

export const GRADES = [
  'Lớp 12',
  'Lớp 11',
  'Lớp 10',
  'Lớp 9',
  'Lớp 8',
  'Lớp 7',
  'Lớp 6',
  'Đại học / Khác',
];
