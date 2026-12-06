import type {
  Exam,
  ExamFolder,
  ExamSubmission,
  UserAccount,
} from '../types/azota';

async function postJson<T = unknown>(url: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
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
