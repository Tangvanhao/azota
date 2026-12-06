import type {
  Difficulty,
  Exam,
  ExamSubmission,
  GradedQuestionDetail,
  Question,
  StudentAnswer,
} from '../types/azota';

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateExamCode(subject: string): string {
  const map: Record<string, string> = {
    'Toán học': 'TOAN',
    'Tiếng Anh': 'ANH',
    'Vật Lý': 'LY',
    'Hóa học': 'HOA',
    'Sinh học': 'SINH',
    'Ngữ văn': 'VAN',
    'Lịch sử': 'SU',
    'Địa lý': 'DIA',
    'Tin học': 'TIN',
  };
  const tag = map[subject] || 'DE';
  const num = Math.floor(1000 + Math.random() * 9000);
  return `AZ-${tag}${num}`;
}

export const AZOTA_SAMPLE_IMPORT_TEXT = `Câu 1: [Nhận biết] Hàm số y = x^3 - 3x + 2 đạt cực đại tại điểm nào sau đây?
*A. x = -1
B. x = 1
C. x = 0
D. x = 2
Gợi ý: Tính đạo hàm y' = 3x^2 - 3 và xét dấu y' qua các nghiệm.
Giải thích: Ta có y' = 3x^2 - 3 = 0 ⇔ x = -1 hoặc x = 1. Xét dấu y'' = 6x: tại x = -1 có y''(-1) = -6 < 0 nên hàm số đạt cực đại tại x = -1.

Câu 2: [Thông hiểu] Nghiệm của phương trình 2^(x - 1) = 8 là:
A. x = 2
B. x = 3
*C. x = 4
D. x = 5
Gợi ý: Đưa 8 về lũy thừa cơ số 2.
Giải thích: 2^(x - 1) = 8 = 2^3 ⇔ x - 1 = 3 ⇔ x = 4.

Câu 3: [Vận dụng] Cho cấp số cộng (u_n) có u_1 = 3 và công sai d = 4. Giá trị của u_10 bằng bao nhiêu?
A. 35
*B. 39
C. 43
D. 40
Giải thích: Áp dụng công thức số hạng tổng quát u_n = u_1 + (n - 1)d ⇒ u_10 = 3 + 9 × 4 = 39.

Câu 4: [Thông hiểu] Tính giá trị của biểu thức log_2(32) + log_3(27).
Đáp án ngắn: 8
Gợi ý: Tính riêng từng logarit: 2^5 = 32 và 3^3 = 27.
Giải thích: log_2(32) = 5 và log_3(27) = 3, do đó tổng bằng 5 + 3 = 8.`;

export interface ParseResult {
  questions: Question[];
  warnings: string[];
}

function detectDifficulty(text: string): { difficulty: Difficulty; cleaned: string } {
  const lower = text.toLowerCase();
  if (/\[vận dụng cao\]|\(vận dụng cao\)/i.test(lower)) {
    return {
      difficulty: 'van_dung_cao',
      cleaned: text.replace(/\[vận dụng cao\]|\(vận dụng cao\)/gi, '').trim(),
    };
  }
  if (/\[vận dụng\]|\(vận dụng\)/i.test(lower)) {
    return {
      difficulty: 'van_dung',
      cleaned: text.replace(/\[vận dụng\]|\(vận dụng\)/gi, '').trim(),
    };
  }
  if (/\[thông hiểu\]|\(thông hiểu\)/i.test(lower)) {
    return {
      difficulty: 'thong_hieu',
      cleaned: text.replace(/\[thông hiểu\]|\(thông hiểu\)/gi, '').trim(),
    };
  }
  if (/\[nhận biết\]|\(nhận biết\)/i.test(lower)) {
    return {
      difficulty: 'nhan_biet',
      cleaned: text.replace(/\[nhận biết\]|\(nhận biết\)/gi, '').trim(),
    };
  }
  return { difficulty: 'thong_hieu', cleaned: text };
}

/**
 * Smart Azota-style Exam Text Parser.
 * Parses "Câu 1:", options A./B./C./D., *A. for correct answer, "Đáp án: B",
 * "Đáp án ngắn: ...", "Giải thích:", "Gợi ý:" into structured Questions.
 */
export function parseAzotaText(rawText: string, defaultSubject = 'Toán học'): ParseResult {
  const warnings: string[] = [];
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return { questions: [], warnings: [] };

  // Split by question headers: Câu 1:, Câu 1., Bài 1:, Question 1.
  const blocks = normalized
    .split(/(?=^(?:Câu|Bài|Question)\s*\d+\s*[:.)])/gim)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: Question[] = [];

  blocks.forEach((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) return;

    // Strip leading "Câu 1:"
    let headerLine = lines[0].replace(/^(?:Câu|Bài|Question)\s*\d+\s*[:.)]\s*/i, '');
    const { difficulty, cleaned } = detectDifficulty(headerLine);
    headerLine = cleaned;

    const stemLines: string[] = [headerLine];
    const options: { id: string; label: string; text: string }[] = [];
    let correctLabel = '';
    let shortAnswers: string[] = [];
    let explanation = '';
    let hint = '';
    let points = 1;
    let mode: 'stem' | 'options' | 'explanation' | 'hint' = 'stem';

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];

      // Points line
      const ptMatch = line.match(/^(?:Điểm|Points?)\s*[:=]\s*([\d.,]+)/i);
      if (ptMatch) {
        const parsed = parseFloat(ptMatch[1].replace(',', '.'));
        if (!isNaN(parsed) && parsed > 0) points = parsed;
        continue;
      }

      // Hint line
      const hintMatch = line.match(/^(?:Gợi ý|Hint)\s*[:.]\s*(.+)/i);
      if (hintMatch) {
        hint = hintMatch[1].trim();
        mode = 'hint';
        continue;
      }

      // Explanation line
      const expMatch = line.match(/^(?:Giải thích|Lời giải|Hướng dẫn(?:\s+giải)?|Explanation)\s*[:.]\s*(.+)/i);
      if (expMatch) {
        explanation = expMatch[1].trim();
        mode = 'explanation';
        continue;
      }

      // Short answer line
      const shortMatch = line.match(/^(?:Đáp án ngắn|Trả lời ngắn|Short answer)\s*[:.]\s*(.+)/i);
      if (shortMatch) {
        shortAnswers = shortMatch[1]
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
        continue;
      }

      // Answer key line: "Đáp án: C" or "Đáp án đúng: *B"
      const ansKeyMatch = line.match(/^(?:Đáp án(?:\s+đúng)?|Answer)\s*[:.]\s*\*?([A-D])\b/i);
      if (ansKeyMatch) {
        correctLabel = ansKeyMatch[1].toUpperCase();
        continue;
      }

      // Option line: "*A. text" or "A. text" or "A) text"
      const optMatch = line.match(/^(\*)?\s*([A-D])\s*[.)]\s*(.+)$/);
      if (optMatch) {
        mode = 'options';
        const isCorrect = Boolean(optMatch[1]);
        const label = optMatch[2].toUpperCase();
        const text = optMatch[3].trim();
        if (isCorrect) correctLabel = label;
        options.push({
          id: `opt_${idx}_${label.toLowerCase()}`,
          label,
          text,
        });
        continue;
      }

      // Continuation lines
      if (mode === 'stem') {
        stemLines.push(line);
      } else if (mode === 'explanation') {
        explanation += (explanation ? ' ' : '') + line;
      } else if (mode === 'hint') {
        hint += (hint ? ' ' : '') + line;
      } else if (mode === 'options' && options.length > 0) {
        options[options.length - 1].text += ' ' + line;
      }
    }

    const content = stemLines.join('\n').trim();
    if (!content) return;

    if (shortAnswers.length > 0 && options.length === 0) {
      questions.push({
        id: generateId('q'),
        type: 'short_answer',
        content,
        correctTextAnswers: shortAnswers,
        points,
        difficulty,
        explanation: explanation || `Đáp án chính xác là: ${shortAnswers[0]}.`,
        hint,
        subject: defaultSubject,
      });
    } else if (options.length >= 2) {
      let correctOpt = options.find((o) => o.label === correctLabel);
      if (!correctOpt) {
        correctOpt = options[0];
        warnings.push(
          `Câu ${idx + 1}: Chưa đánh dấu đáp án đúng (dùng dấu * trước chữ cái như *A. hoặc dòng "Đáp án: A"). Hệ thống tạm chọn ${correctOpt.label}.`
        );
      }
      questions.push({
        id: generateId('q'),
        type: 'multiple_choice',
        content,
        options,
        correctOptionId: correctOpt.id,
        points,
        difficulty,
        explanation:
          explanation ||
          `Đáp án đúng là ${correctOpt.label}. ${correctOpt.text}`,
        hint,
        subject: defaultSubject,
      });
    } else {
      warnings.push(
        `Câu ${idx + 1}: Không nhận diện được danh sách đáp án A/B/C/D hoặc "Đáp án ngắn:". Đã bỏ qua.`
      );
    }
  });

  return { questions, warnings };
}

function normalizeTextAnswer(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ');
}

export function gradeQuestion(question: Question, answer?: StudentAnswer): GradedQuestionDetail {
  const maxPoints = question.points || 1;

  if (!answer) {
    return {
      question,
      answer,
      earnedPoints: 0,
      maxPoints,
      status: 'unanswered',
    };
  }

  if (question.type === 'multiple_choice') {
    if (!answer.selectedOptionId) {
      return { question, answer, earnedPoints: 0, maxPoints, status: 'unanswered' };
    }
    const isCorrect = answer.selectedOptionId === question.correctOptionId;
    return {
      question,
      answer,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
      status: isCorrect ? 'correct' : 'wrong',
    };
  }

  if (question.type === 'true_false') {
    const items = question.trueFalseItems || [];
    const sel = answer.trueFalseSelections || {};
    const answeredKeys = Object.keys(sel);
    if (answeredKeys.length === 0) {
      return { question, answer, earnedPoints: 0, maxPoints, status: 'unanswered' };
    }
    let correctItems = 0;
    items.forEach((it) => {
      if (sel[it.id] === it.isTrue) correctItems++;
    });
    // Standard Vietnam MOET 2025 True/False scoring rubric:
    // 1/4 = 10%, 2/4 = 25%, 3/4 = 50%, 4/4 = 100%
    const ratioMap: Record<number, number> = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1 };
    const ratio = items.length === 4 ? (ratioMap[correctItems] ?? 0) : correctItems / Math.max(1, items.length);
    const earned = Number((maxPoints * ratio).toFixed(2));
    const status =
      correctItems === items.length ? 'correct' : correctItems > 0 ? 'partial' : 'wrong';
    return { question, answer, earnedPoints: earned, maxPoints, status };
  }

  // short_answer
  const userText = (answer.textAnswer || '').trim();
  if (!userText) {
    return { question, answer, earnedPoints: 0, maxPoints, status: 'unanswered' };
  }
  const normalizedUser = normalizeTextAnswer(userText);
  const validAnswers = (question.correctTextAnswers || []).map(normalizeTextAnswer);
  const isCorrect = validAnswers.includes(normalizedUser);
  return {
    question,
    answer,
    earnedPoints: isCorrect ? maxPoints : 0,
    maxPoints,
    status: isCorrect ? 'correct' : 'wrong',
  };
}

export function gradeExamSubmission(params: {
  exam: Exam;
  questionsOrder: Question[];
  answers: Record<string, StudentAnswer>;
  studentName: string;
  studentClass: string;
  mode: 'exam' | 'practice';
  durationSeconds: number;
  tabSwitches: number;
}): ExamSubmission {
  const { exam, questionsOrder, answers, studentName, studentClass, mode, durationSeconds, tabSwitches } = params;

  const details: GradedQuestionDetail[] = questionsOrder.map((q) =>
    gradeQuestion(q, answers[q.id])
  );

  const rawPoints = Number(details.reduce((sum, d) => sum + d.earnedPoints, 0).toFixed(2));
  const maxPoints = Number(details.reduce((sum, d) => sum + d.maxPoints, 0).toFixed(2)) || 1;
  const score = Number(((rawPoints / maxPoints) * 10).toFixed(2));

  const correctCount = details.filter((d) => d.status === 'correct').length;
  const partialCount = details.filter((d) => d.status === 'partial').length;
  const wrongCount = details.filter((d) => d.status === 'wrong').length;
  const unansweredCount = details.filter((d) => d.status === 'unanswered').length;

  return {
    id: generateId('sub'),
    examId: exam.id,
    examTitle: exam.title,
    examCode: exam.code,
    subject: exam.subject,
    studentName: studentName.trim() || 'Học sinh ẩn danh',
    studentClass: studentClass.trim() || 'Tự do',
    mode,
    answers,
    score,
    rawPoints,
    maxPoints,
    correctCount,
    partialCount,
    wrongCount,
    unansweredCount,
    totalQuestions: questionsOrder.length,
    durationSeconds,
    tabSwitches,
    submittedAt: new Date().toISOString(),
    details,
  };
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Prepares a list of questions with optional question order shuffling
 * and multiple-choice answer option shuffling (re-labeling A, B, C, D).
 */
export function prepareExamQuestions(
  questions: Question[],
  shuffleQuestions: boolean,
  shuffleAnswers: boolean
): Question[] {
  let result = questions.map((q) => {
    if (shuffleAnswers && q.type === 'multiple_choice' && q.options) {
      const shuffledOpts = shuffleArray(q.options).map((opt, idx) => ({
        ...opt,
        label: String.fromCharCode(65 + idx),
      }));
      return { ...q, options: shuffledOpts };
    }
    if (shuffleAnswers && q.type === 'true_false' && q.trueFalseItems) {
      const shuffledItems = shuffleArray(q.trueFalseItems).map((it, idx) => ({
        ...it,
        label: String.fromCharCode(97 + idx),
      }));
      return { ...q, trueFalseItems: shuffledItems };
    }
    return q;
  });

  if (shuffleQuestions) {
    result = shuffleArray(result);
  }
  return result;
}

export function formatTimeMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatDateTimeVN(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function getScoreClassification(score: number): {
  label: string;
  color: string;
  bg: string;
} {
  if (score >= 9) return { label: 'Xuất sắc', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' };
  if (score >= 8) return { label: 'Giỏi', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' };
  if (score >= 6.5) return { label: 'Khá', color: 'text-sky-700', bg: 'bg-sky-50 border-sky-200' };
  if (score >= 5) return { label: 'Trung bình', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' };
  return { label: 'Cần cố gắng', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200' };
}
