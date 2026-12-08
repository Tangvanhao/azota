import type {
  Exam,
  ExamFolder,
  ExamSubmission,
  OnlineClientsStats,
  UserAccount,
  UserRole,
} from '../types/azota';

export interface AuthResponse {
  ok: boolean;
  token?: string;
  user?: UserAccount;
  clients?: OnlineClientsStats;
  error?: string;
  offline?: boolean;
}

async function postJson<T = unknown>(
  url: string,
  body: unknown,
  token?: string | null
): Promise<T | null> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function apiLogin(identifier: string, password: string): Promise<AuthResponse> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const data = (await res.json().catch(() => ({}))) as AuthResponse;
    if (!res.ok) {
      return { ok: false, error: data.error || 'Đăng nhập thất bại.' };
    }
    return data;
  } catch {
    return { ok: false, offline: true, error: 'Không thể kết nối máy chủ.' };
  }
}

export async function apiRegister(payload: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  role: UserRole;
  className?: string;
  schoolName?: string;
}): Promise<AuthResponse> {
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as AuthResponse;
    if (!res.ok) {
      return { ok: false, error: data.error || 'Đăng ký thất bại.' };
    }
    return data;
  } catch {
    return { ok: false, offline: true, error: 'Không thể kết nối máy chủ.' };
  }
}

export async function apiFetchMe(token: string): Promise<AuthResponse> {
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json().catch(() => ({}))) as AuthResponse;
    if (!res.ok) return { ok: false, error: data.error };
    return data;
  } catch {
    return { ok: false, offline: true };
  }
}

export async function apiLoginDemo(role: UserRole): Promise<AuthResponse> {
  try {
    const res = await fetch('/api/auth/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const data = (await res.json().catch(() => ({}))) as AuthResponse;
    if (!res.ok) return { ok: false, error: data.error };
    return data;
  } catch {
    return { ok: false, offline: true };
  }
}

export async function apiLogout(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {}
}

export function apiBootstrap(payload: {
  exams: Exam[];
  folders: ExamFolder[];
  submissions: ExamSubmission[];
  accounts: UserAccount[];
}) {
  return postJson('/api/bootstrap', payload);
}

export function apiReset(payload: {
  exams: Exam[];
  folders: ExamFolder[];
  submissions: ExamSubmission[];
  accounts: UserAccount[];
}) {
  return postJson('/api/reset', payload);
}

export function apiSaveExam(
  exam: Exam,
  actor: string,
  clientId: string | null,
  requesterId?: string | null
) {
  return postJson('/api/exams', { exam, actor, clientId, requesterId });
}

export async function apiDeleteExam(
  examId: string,
  clientId: string | null,
  requester: { id: string; role: string; name: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const params = new URLSearchParams();
    if (clientId) params.set('clientId', clientId);
    params.set('requesterId', requester.id);
    params.set('requesterRole', requester.role);
    params.set('requesterName', requester.name);
    const res = await fetch(
      `/api/exams/${encodeURIComponent(examId)}?${params.toString()}`,
      { method: 'DELETE' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Không có quyền xóa đề thi này.' };
    }
    return { ok: true };
  } catch {
    return { ok: true }; // offline fallback
  }
}

export function apiCreateFolder(folder: ExamFolder, clientId: string | null) {
  return postJson('/api/folders', { folder, clientId });
}

export async function apiDeleteFolder(folderId: string, clientId: string | null) {
  try {
    const q = clientId ? `?clientId=${encodeURIComponent(clientId)}` : '';
    await fetch(`/api/folders/${encodeURIComponent(folderId)}${q}`, { method: 'DELETE' });
  } catch {}
}

export function apiSubmitExam(
  submission: ExamSubmission,
  sessionId: string | null,
  clientId: string | null
) {
  return postJson('/api/submissions', { submission, sessionId, clientId });
}

export function apiRegisterAccount(account: UserAccount, clientId: string | null) {
  return postJson('/api/accounts', { account, clientId });
}

export function apiReportPresence(payload: {
  sessionId: string;
  status: 'active' | 'leave';
  studentName?: string;
  studentClass?: string;
  examId?: string;
  examTitle?: string;
  examCode?: string;
  answeredCount?: number;
  totalQuestions?: number;
  tabSwitches?: number;
  remainingSeconds?: number;
  durationMinutes?: number;
  startedAt?: string;
}) {
  if (payload.status === 'leave' && typeof navigator !== 'undefined' && navigator.sendBeacon) {
    try {
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      navigator.sendBeacon('/api/presence', blob);
      return Promise.resolve(null);
    } catch {}
  }
  return postJson('/api/presence', payload);
}
