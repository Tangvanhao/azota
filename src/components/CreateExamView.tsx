import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  FileUp,
  Link2,
  ListChecks,
  Play,
  Plus,
  Save,
  Send,
  Settings2,
  Shuffle,
  Trash2,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import {
  DIFFICULTY_LABELS,
  GRADES,
  SUBJECTS,
} from '../types/azota';
import type {
  Difficulty,
  Exam,
  Question,
  QuestionType,
} from '../types/azota';
import {
  AZOTA_BOLD_SAMPLE_TEXT,
  extractStyledLinesFromDocx,
  extractStyledLinesFromHtml,
  extractStyledLinesFromMarkdown,
  generateSampleBoldDocxBlob,
  parseStyledLinesToExam,
} from '../utils/docxBoldParser';
import type { AnswerDetectionSource, StyledLine } from '../utils/docxBoldParser';
import {
  generateExamCode,
  generateId,
  prepareExamQuestions,
} from '../utils/examParser';
import { QrCodeSvg } from './QrCodeSvg';

function createBlankQuestion(type: QuestionType, subject: string): Question {
  const qid = generateId('q');
  if (type === 'true_false') {
    return {
      id: qid,
      type: 'true_false',
      content: '',
      trueFalseItems: [
        { id: `${qid}_a`, label: 'a', text: '', isTrue: true },
        { id: `${qid}_b`, label: 'b', text: '', isTrue: false },
        { id: `${qid}_c`, label: 'c', text: '', isTrue: true },
        { id: `${qid}_d`, label: 'd', text: '', isTrue: false },
      ],
      points: 1,
      difficulty: 'thong_hieu',
      explanation: '',
      hint: '',
      subject,
    };
  }
  if (type === 'short_answer') {
    return {
      id: qid,
      type: 'short_answer',
      content: '',
      correctTextAnswers: [''],
      points: 1,
      difficulty: 'thong_hieu',
      explanation: '',
      hint: '',
      subject,
    };
  }
  const optA = `${qid}_a`;
  return {
    id: qid,
    type: 'multiple_choice',
    content: '',
    options: [
      { id: optA, label: 'A', text: '' },
      { id: `${qid}_b`, label: 'B', text: '' },
      { id: `${qid}_c`, label: 'C', text: '' },
      { id: `${qid}_d`, label: 'D', text: '' },
    ],
    correctOptionId: optA,
    points: 1,
    difficulty: 'nhan_biet',
    explanation: '',
    hint: '',
    subject,
  };
}

export const CreateExamView: React.FC = () => {
  const {
    currentUser,
    exams,
    folders,
    userName,
    editingExamId,
    pendingExamQuestions,
    createExamInitialTab,
    saveExam,
    setView,
    openTakeExam,
    openPracticeExam,
    notify,
  } = useAzota();

  const existingExam = useMemo(
    () => (editingExamId ? exams.find((e) => e.id === editingExamId) || null : null),
    [exams, editingExamId]
  );

  const [activeTab, setActiveTab] = useState<'editor' | 'import' | 'config'>(
    createExamInitialTab || 'editor'
  );

  useEffect(() => {
    setActiveTab(createExamInitialTab || 'editor');
  }, [createExamInitialTab]);

  // Exam metadata & config state
  const [examId] = useState<string>(() => existingExam?.id || generateId('exam'));
  const [title, setTitle] = useState(
    existingExam?.title || 'Đề kiểm tra Trắc nghiệm - Mới'
  );
  const [description, setDescription] = useState(existingExam?.description || '');
  const [subject, setSubject] = useState(existingExam?.subject || 'Toán học');
  const [grade, setGrade] = useState(existingExam?.grade || 'Lớp 12');
  const [folderId, setFolderId] = useState(
    existingExam?.folderId || folders[0]?.id || ''
  );
  const [code, setCode] = useState(
    existingExam?.code || generateExamCode(existingExam?.subject || 'Toán học')
  );

  const [durationMinutes, setDurationMinutes] = useState(
    existingExam?.config.durationMinutes ?? 45
  );
  const [shuffleQuestions, setShuffleQuestions] = useState(
    existingExam?.config.shuffleQuestions ?? true
  );
  const [shuffleAnswers, setShuffleAnswers] = useState(
    existingExam?.config.shuffleAnswers ?? true
  );
  const [password, setPassword] = useState(existingExam?.config.password ?? '');
  const [maxAttempts, setMaxAttempts] = useState(
    existingExam?.config.maxAttempts ?? 0
  );
  const [antiCheatMonitor, setAntiCheatMonitor] = useState(
    existingExam?.config.antiCheatMonitor ?? true
  );
  const [showAnswerAfterSubmit, setShowAnswerAfterSubmit] = useState<
    'immediately' | 'only_score' | 'never'
  >(existingExam?.config.showAnswerAfterSubmit ?? 'immediately');
  const [allowPractice, setAllowPractice] = useState(
    existingExam?.config.allowPractice ?? true
  );

  const [questions, setQuestions] = useState<Question[]>(() => {
    if (existingExam && existingExam.questions.length > 0) {
      return existingExam.questions;
    }
    if (pendingExamQuestions && pendingExamQuestions.length > 0) {
      return pendingExamQuestions;
    }
    return [createBlankQuestion('multiple_choice', 'Toán học')];
  });

  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  // Import parser state (supports real DOCX bold lines, HTML, Markdown **bold**, rich paste)
  const [rawImportText, setRawImportText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedStyledLines, setUploadedStyledLines] = useState<StyledLine[] | null>(null);
  const [detectBoldAnswers, setDetectBoldAnswers] = useState(true);
  const [detectAccentAnswers, setDetectAccentAnswers] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadingDocx, setUploadingDocx] = useState(false);
  const [previewAnswerOverrides, setPreviewAnswerOverrides] = useState<Record<number, string>>({});
  const importTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Published success modal
  const [publishedExam, setPublishedExam] = useState<Exam | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyText = (text: string, key: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    notify(`Đã sao chép ${label}`);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleInstantShuffleNow = () => {
    setQuestions((prev) => prepareExamQuestions(prev, true, true));
    notify('Đã trộn ngẫu nhiên thứ tự câu hỏi và đáp án A, B, C, D!');
  };

  useEffect(() => {
    if (selectedIdx >= questions.length && questions.length > 0) {
      setSelectedIdx(questions.length - 1);
    }
  }, [questions.length, selectedIdx]);

  const parsedPreview = useMemo(() => {
    const sourceLines =
      uploadedStyledLines !== null
        ? uploadedStyledLines
        : extractStyledLinesFromMarkdown(rawImportText);

    const base = parseStyledLinesToExam(sourceLines, {
      subject,
      detectBold: detectBoldAnswers,
      detectUnderlineAndColor: detectAccentAnswers,
    });

    // Apply any manual click overrides made in preview
    const mergedQuestions = base.questions.map((q, idx) => {
      const overrideOptId = previewAnswerOverrides[idx];
      if (overrideOptId && q.options?.some((o) => o.id === overrideOptId)) {
        return { ...q, correctOptionId: overrideOptId };
      }
      return q;
    });

    return { ...base, questions: mergedQuestions };
  }, [
    uploadedStyledLines,
    rawImportText,
    subject,
    detectBoldAnswers,
    detectAccentAnswers,
    previewAnswerOverrides,
  ]);

  const currentQuestion = questions[selectedIdx] || null;
  const totalPoints = Number(
    questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0).toFixed(2)
  );

  const updateQuestion = (index: number, patch: Partial<Question>) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q))
    );
  };

  const handleAddQuestion = (type: QuestionType) => {
    const newQ = createBlankQuestion(type, subject);
    setQuestions((prev) => [...prev, newQ]);
    setSelectedIdx(questions.length);
  };

  const handleDuplicateQuestion = (index: number) => {
    const src = questions[index];
    if (!src) return;
    const newId = generateId('q');
    const cloned: Question = {
      ...src,
      id: newId,
      options: src.options?.map((o) => ({ ...o, id: `${newId}_${o.label.toLowerCase()}` })),
      correctOptionId: src.options
        ? `${newId}_${
            src.options.find((o) => o.id === src.correctOptionId)?.label.toLowerCase() || 'a'
          }`
        : undefined,
      trueFalseItems: src.trueFalseItems?.map((it) => ({
        ...it,
        id: `${newId}_${it.label}`,
      })),
    };
    const next = [...questions];
    next.splice(index + 1, 0, cloned);
    setQuestions(next);
    setSelectedIdx(index + 1);
  };

  const handleDeleteQuestion = (index: number) => {
    if (questions.length <= 1) {
      notify('Đề thi cần có ít nhất 1 câu hỏi', 'warning');
      return;
    }
    setQuestions((prev) => prev.filter((_, i) => i !== index));
    if (selectedIdx >= index && selectedIdx > 0) {
      setSelectedIdx(selectedIdx - 1);
    }
  };

  const handleMoveQuestion = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    [next[index], next[target]] = [next[target], next[index]];
    setQuestions(next);
    setSelectedIdx(target);
  };

  const processUploadedFile = async (file: File) => {
    setUploadingDocx(true);
    try {
      const ext = file.name.toLowerCase().split('.').pop();
      let styledLines: StyledLine[] = [];

      if (ext === 'docx') {
        const arrayBuffer = await file.arrayBuffer();
        styledLines = await extractStyledLinesFromDocx(arrayBuffer);
      } else if (ext === 'html' || ext === 'htm') {
        const html = await file.text();
        styledLines = extractStyledLinesFromHtml(html);
      } else {
        const text = await file.text();
        styledLines = extractStyledLinesFromMarkdown(text);
      }

      const parsed = parseStyledLinesToExam(styledLines, {
        subject,
        detectBold: detectBoldAnswers,
        detectUnderlineAndColor: detectAccentAnswers,
      });

      setUploadedFileName(file.name);
      setUploadedStyledLines(styledLines);
      setPreviewAnswerOverrides({});
      setRawImportText(
        parsed.normalizedMarkdown || styledLines.map((l) => l.text).join('\n')
      );

      // Auto-fill exam title from file name if still default
      if (title === 'Đề kiểm tra Trắc nghiệm - Mới' || !title.trim()) {
        const cleanFileTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanFileTitle) setTitle(cleanFileTitle);
      }

      if (parsed.questions.length > 0) {
        notify(
          `Đã đọc "${file.name}": bóc tách ${parsed.questions.length} câu hỏi (${parsed.stats.detectedByBold} đáp án nhận diện từ dòng tô đậm)!`
        );
      } else {
        notify(
          `Đã tải "${file.name}". Hãy kiểm tra lại định dạng Câu 1 / đáp án tô đậm bên dưới.`,
          'warning'
        );
      }
    } catch {
      notify(
        'Không thể đọc file này. Vui lòng dùng file Word (.docx), HTML (.html) hoặc văn bản (.txt/.md).',
        'error'
      );
    } finally {
      setUploadingDocx(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
    e.target.value = '';
  };

  const handleDropFile = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processUploadedFile(file);
    }
  };

  const handleRichPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData.getData('text/html');
    if (!html || !/(<strong|<b\b|font-weight\s*:\s*(bold|bolder|[6-9]00))/i.test(html)) {
      return; // Normal plain text paste
    }
    const styledLines = extractStyledLinesFromHtml(html);
    const parsed = parseStyledLinesToExam(styledLines, {
      subject,
      detectBold: detectBoldAnswers,
      detectUnderlineAndColor: detectAccentAnswers,
    });
    if (parsed.questions.length > 0) {
      e.preventDefault();
      setUploadedFileName('Nội dung dán trực tiếp từ Word / Google Docs');
      setUploadedStyledLines(styledLines);
      setPreviewAnswerOverrides({});
      setRawImportText(parsed.normalizedMarkdown);
      notify(
        `Đã nhận diện định dạng tô đậm khi dán: ${parsed.questions.length} câu (${parsed.stats.detectedByBold} đáp án tô đậm)!`
      );
    }
  };

  const handleToggleBoldCurrentLine = () => {
    const el = importTextareaRef.current;
    if (!el) return;
    const text = rawImportText;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const nextNewline = text.indexOf('\n', end);
    const lineEnd = nextNewline === -1 ? text.length : nextNewline;

    const selectedLines = text.slice(lineStart, lineEnd).split('\n');
    const toggled = selectedLines
      .map((ln) => {
        const trimmed = ln.trim();
        if (!trimmed) return ln;
        if (trimmed.startsWith('**') && trimmed.endsWith('**') && trimmed.length > 4) {
          return trimmed.slice(2, -2);
        }
        return `**${trimmed}**`;
      })
      .join('\n');

    const updated = text.slice(0, lineStart) + toggled + text.slice(lineEnd);
    setUploadedStyledLines(null);
    setPreviewAnswerOverrides({});
    setRawImportText(updated);
  };

  const handleDownloadSampleDocx = async () => {
    try {
      const blob = await generateSampleBoldDocxBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'De_Thi_Mau_Azota_To_Dam.docx';
      a.click();
      URL.revokeObjectURL(url);
      notify('Đã tải file Word mẫu "De_Thi_Mau_Azota_To_Dam.docx" có đáp án tô đậm!');
    } catch {
      notify('Không thể tạo file mẫu lúc này.', 'error');
    }
  };

  const stripDetectionMeta = (list: typeof parsedPreview.questions): Question[] =>
    list.map(({ detectionSource: _src, ...q }) => q);

  const handleApplyParsed = (mode: 'append' | 'replace' | 'publish_now') => {
    if (parsedPreview.questions.length === 0) {
      notify('Chưa nhận diện được câu hỏi nào từ file / văn bản', 'warning');
      return;
    }
    const cleanQuestions = stripDetectionMeta(parsedPreview.questions);

    if (mode === 'publish_now') {
      setQuestions(cleanQuestions);
      const built: Exam = {
        id: examId,
        code: code.trim().toUpperCase() || generateExamCode(subject),
        title: title.trim() || 'Đề thi tạo từ File (Đáp án tô đậm)',
        description: description.trim(),
        subject,
        grade,
        folderId,
        status: 'published',
        questions: cleanQuestions.map((q) => ({ ...q, subject })),
        authorId: existingExam?.authorId || currentUser?.id || '',
        authorName: existingExam?.authorName || currentUser?.fullName || userName,
        createdAt: existingExam?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        config: {
          durationMinutes: Math.max(0, Number(durationMinutes) || 0),
          shuffleQuestions,
          shuffleAnswers,
          password: password.trim(),
          maxAttempts: Math.max(0, Number(maxAttempts) || 0),
          antiCheatMonitor,
          showScoreAfterSubmit: showAnswerAfterSubmit !== 'never',
          showAnswerAfterSubmit,
          allowPractice,
        },
      };
      saveExam(built);
      setPublishedExam(built);
      notify(`Đã tạo và xuất bản ngay ${cleanQuestions.length} câu hỏi từ file!`);
      return;
    }

    if (mode === 'replace') {
      setQuestions(cleanQuestions);
      setSelectedIdx(0);
    } else {
      const isSingleEmpty =
        questions.length === 1 && !questions[0].content.trim();
      if (isSingleEmpty) {
        setQuestions(cleanQuestions);
        setSelectedIdx(0);
      } else {
        setQuestions((prev) => [...prev, ...cleanQuestions]);
      }
    }
    notify(`Đã bóc tách thành công ${cleanQuestions.length} câu hỏi vào đề thi!`);
    setActiveTab('editor');
  };

  const validateAndBuildExam = (status: 'published' | 'draft'): Exam | null => {
    if (!title.trim()) {
      notify('Vui lòng nhập tên đề thi', 'warning');
      return null;
    }
    const validQuestions = questions.filter((q) => q.content.trim().length > 0);
    if (validQuestions.length === 0) {
      notify('Vui lòng soạn ít nhất 1 câu hỏi có nội dung', 'warning');
      setActiveTab('editor');
      return null;
    }
    return {
      id: examId,
      code: code.trim().toUpperCase() || generateExamCode(subject),
      title: title.trim(),
      description: description.trim(),
      subject,
      grade,
      folderId,
      status,
      questions: validQuestions.map((q) => ({ ...q, subject })),
      authorId: existingExam?.authorId || currentUser?.id || '',
      authorName: existingExam?.authorName || currentUser?.fullName || userName,
      createdAt: existingExam?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      config: {
        durationMinutes: Math.max(0, Number(durationMinutes) || 0),
        shuffleQuestions,
        shuffleAnswers,
        password: password.trim(),
        maxAttempts: Math.max(0, Number(maxAttempts) || 0),
        antiCheatMonitor,
        showScoreAfterSubmit: showAnswerAfterSubmit !== 'never',
        showAnswerAfterSubmit,
        allowPractice,
      },
    };
  };

  const handleSaveExam = (status: 'published' | 'draft') => {
    const built = validateAndBuildExam(status);
    if (!built) return;
    saveExam(built);
    if (status === 'published') {
      setPublishedExam(built);
      notify('Xuất bản đề thi thành công!');
    } else {
      notify('Đã lưu bản nháp đề thi');
      setView('exams');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Azota Creator Sticky Bar */}
      <div className="azota-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              onClick={() => setView('exams')}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-[#1E40AF]"
              title="Quay lại danh sách đề thi"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nhập tên đề thi (VD: Kiểm tra 1 tiết Toán 12)..."
                className="w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-lg font-extrabold text-slate-800 hover:border-slate-200 focus:border-[#1E40AF] focus:bg-white focus:outline-none"
              />
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 px-1">
                <span className="font-mono font-bold text-[#1E40AF]">{code}</span>
                <span>•</span>
                <span>{questions.length} câu hỏi</span>
                <span>•</span>
                <span>Tổng {totalPoints} điểm</span>
                <span>•</span>
                <span>
                  {durationMinutes > 0 ? `${durationMinutes} phút` : 'Không giới hạn thời gian'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => handleSaveExam('draft')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Save className="h-4 w-4" />
              Lưu nháp
            </button>
            <button
              onClick={() => handleSaveExam('published')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#1B3796] transition"
            >
              <Send className="h-4 w-4" />
              Xuất bản đề thi
            </button>
          </div>
        </div>

        {/* 3 Signature Azota Creator Tabs + Quick Shuffle Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab('editor')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'editor'
                  ? 'bg-[#1E40AF] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <ListChecks className="h-4 w-4" />
              1. Tự soạn đề thi ({questions.length} câu)
            </button>
            <button
              onClick={() => setActiveTab('import')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'import'
                  ? 'bg-[#1E40AF] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <FileUp className="h-4 w-4" />
              2. Tạo đề từ File (Đáp án tô đậm)
            </button>
            <button
              onClick={() => setActiveTab('config')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'config'
                  ? 'bg-[#1E40AF] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Settings2 className="h-4 w-4" />
              3. Cấu hình thi & Bảo mật
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs font-semibold text-[#1E40AF]">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#1E40AF]"
              />
              Trộn câu hỏi
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs font-semibold text-[#1E40AF]">
              <input
                type="checkbox"
                checked={shuffleAnswers}
                onChange={(e) => setShuffleAnswers(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#1E40AF]"
              />
              Trộn đáp án
            </label>
            <button
              type="button"
              onClick={handleInstantShuffleNow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[#1E40AF] hover:text-[#1E40AF] transition"
              title="Trộn trực tiếp danh sách câu hỏi và đáp án hiện tại"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Trộn ngay
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: VISUAL QUESTION BUILDER */}
      {activeTab === 'editor' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Question Navigator Panel */}
          <div className="azota-card lg:col-span-4 flex flex-col max-h-[760px]">
            <div className="border-b border-slate-100 p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800 text-sm">
                  Danh sách câu hỏi ({questions.length})
                </h3>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#1E40AF]">
                  {totalPoints} đ
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => handleAddQuestion('multiple_choice')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1E40AF] px-2 py-2 text-[11px] font-semibold text-white hover:bg-[#1B3796] transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  ABCD
                </button>
                <button
                  onClick={() => handleAddQuestion('true_false')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-2 text-[11px] font-semibold text-[#1E40AF] hover:bg-blue-100 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Đúng/Sai
                </button>
                <button
                  onClick={() => handleAddQuestion('short_answer')}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Điền đáp án
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {questions.map((q, idx) => {
                const active = idx === selectedIdx;
                const empty = !q.content.trim();
                return (
                  <div
                    key={q.id}
                    onClick={() => setSelectedIdx(idx)}
                    className={`group cursor-pointer rounded-xl border p-3 transition ${
                      active
                        ? 'border-[#1E40AF] bg-blue-50/70 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                            active
                              ? 'bg-[#1E40AF] text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-700">
                          {empty ? 'Câu hỏi chưa có nội dung...' : q.content}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-bold text-slate-400">
                        {q.points}đ
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[10px] font-medium text-slate-400">
                        {q.type === 'multiple_choice'
                          ? 'Trắc nghiệm'
                          : q.type === 'true_false'
                          ? 'Đúng/Sai 4 ý'
                          : 'Trả lời ngắn'}
                      </span>
                      <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveQuestion(idx, -1);
                          }}
                          disabled={idx === 0}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                          title="Đưa lên"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveQuestion(idx, 1);
                          }}
                          disabled={idx === questions.length - 1}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                          title="Đưa xuống"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateQuestion(idx);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-[#1E40AF]"
                          title="Nhân bản câu"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteQuestion(idx);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Xóa câu"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Question Detail Editor */}
          <div className="azota-card lg:col-span-8 p-5">
            {currentQuestion ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-[#1E40AF] px-3 py-1 text-sm font-bold text-white">
                      Câu {selectedIdx + 1}
                    </span>
                    <select
                      value={currentQuestion.type}
                      onChange={(e) => {
                        const nextType = e.target.value as QuestionType;
                        const fresh = createBlankQuestion(nextType, subject);
                        updateQuestion(selectedIdx, {
                          ...fresh,
                          id: currentQuestion.id,
                          content: currentQuestion.content,
                          points: currentQuestion.points,
                          difficulty: currentQuestion.difficulty,
                          explanation: currentQuestion.explanation,
                          hint: currentQuestion.hint,
                        });
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#1E40AF] focus:outline-none"
                    >
                      <option value="multiple_choice">Trắc nghiệm nhiều lựa chọn (A,B,C,D)</option>
                      <option value="true_false">Trắc nghiệm Đúng / Sai (4 ý chuẩn 2025)</option>
                      <option value="short_answer">Trả lời ngắn / Điền đáp án</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={currentQuestion.difficulty}
                      onChange={(e) =>
                        updateQuestion(selectedIdx, {
                          difficulty: e.target.value as Difficulty,
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((d) => (
                        <option key={d} value={d}>
                          {DIFFICULTY_LABELS[d].label}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                      <span className="text-xs font-semibold text-slate-500">Điểm:</span>
                      <input
                        type="number"
                        step="0.25"
                        min="0.25"
                        value={currentQuestion.points}
                        onChange={(e) =>
                          updateQuestion(selectedIdx, {
                            points: Math.max(0.25, parseFloat(e.target.value) || 0.25),
                          })
                        }
                        className="w-14 bg-transparent text-xs font-bold text-[#1E40AF] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Question Prompt */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Nội dung câu hỏi
                  </label>
                  <textarea
                    rows={3}
                    value={currentQuestion.content}
                    onChange={(e) =>
                      updateQuestion(selectedIdx, { content: e.target.value })
                    }
                    placeholder="Nhập nội dung câu hỏi tại đây..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm text-slate-800 focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  />
                </div>

                {/* Answer Area by Question Type */}
                {currentQuestion.type === 'multiple_choice' && currentQuestion.options && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Các phương án trả lời (Bấm chữ cái để chọn đáp án đúng)
                      </label>
                    </div>

                    {currentQuestion.options.map((opt, optIdx) => {
                      const isCorrect = opt.id === currentQuestion.correctOptionId;
                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center gap-2.5 rounded-xl border p-2.5 transition ${
                            isCorrect
                              ? 'border-emerald-400 bg-emerald-50/60'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(selectedIdx, { correctOptionId: opt.id })
                            }
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold transition ${
                              isCorrect
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-blue-100 hover:text-[#1E40AF]'
                            }`}
                            title="Chọn làm đáp án đúng"
                          >
                            {opt.label}
                          </button>

                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) => {
                              const nextOpts = currentQuestion.options!.map((o, i) =>
                                i === optIdx ? { ...o, text: e.target.value } : o
                              );
                              updateQuestion(selectedIdx, { options: nextOpts });
                            }}
                            placeholder={`Nhập nội dung đáp án ${opt.label}...`}
                            className="flex-1 bg-transparent px-2 py-1 text-sm text-slate-800 focus:outline-none"
                          />

                          {isCorrect && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shrink-0">
                              <Check className="h-3 w-3" />
                              Đáp án đúng
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === 'true_false' && currentQuestion.trueFalseItems && (
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      4 mệnh đề Đúng / Sai (Thang điểm Bộ GD&ĐT: 1 ý = 10%, 2 ý = 25%, 3 ý = 50%, 4 ý = 100%)
                    </label>
                    {currentQuestion.trueFalseItems.map((item, itIdx) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xs font-bold text-[#1E40AF]">
                          {item.label})
                        </span>
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) => {
                            const nextItems = currentQuestion.trueFalseItems!.map((it, i) =>
                              i === itIdx ? { ...it, text: e.target.value } : it
                            );
                            updateQuestion(selectedIdx, { trueFalseItems: nextItems });
                          }}
                          placeholder={`Nhập mệnh đề ${item.label}...`}
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const nextItems = currentQuestion.trueFalseItems!.map((it, i) =>
                                i === itIdx ? { ...it, isTrue: true } : it
                              );
                              updateQuestion(selectedIdx, { trueFalseItems: nextItems });
                            }}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                              item.isTrue
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                            }`}
                          >
                            Đúng
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextItems = currentQuestion.trueFalseItems!.map((it, i) =>
                                i === itIdx ? { ...it, isTrue: false } : it
                              );
                              updateQuestion(selectedIdx, { trueFalseItems: nextItems });
                            }}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                              !item.isTrue
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                            }`}
                          >
                            Sai
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {currentQuestion.type === 'short_answer' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Đáp án chính xác (Nếu có nhiều đáp án chấp nhận, ngăn cách bằng dấu | )
                    </label>
                    <input
                      type="text"
                      value={(currentQuestion.correctTextAnswers || []).join(' | ')}
                      onChange={(e) =>
                        updateQuestion(selectedIdx, {
                          correctTextAnswers: e.target.value
                            .split('|')
                            .map((s) => s.trim()),
                        })
                      }
                      placeholder="Ví dụ: 8 hoặc 3.5 | 3,5"
                      className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3.5 py-2.5 text-sm font-semibold text-emerald-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                {/* Hint & Detailed Explanation */}
                <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Gợi ý cho chế độ Luyện tập (tùy chọn)
                    </label>
                    <textarea
                      rows={2}
                      value={currentQuestion.hint || ''}
                      onChange={(e) =>
                        updateQuestion(selectedIdx, { hint: e.target.value })
                      }
                      placeholder="Gợi ý hướng tư duy cho học sinh..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-700 focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Lời giải chi tiết (hiển thị sau khi nộp / luyện tập)
                    </label>
                    <textarea
                      rows={2}
                      value={currentQuestion.explanation}
                      onChange={(e) =>
                        updateQuestion(selectedIdx, { explanation: e.target.value })
                      }
                      placeholder="Trình bày lời giải chi tiết câu hỏi..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-700 focus:border-[#1E40AF] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB 2: AZOTA BOLD-ANSWER FILE PARSER (.DOCX / .HTML / .MD / .TXT / WORD PASTE) */}
      {activeTab === 'import' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Upload + Bold-Aware Raw Editor */}
          <div className="azota-card lg:col-span-6 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-800">
                  Tạo đề từ File — Tự nhận diện dòng tô đậm là đáp án đúng
                </h3>
                <p className="text-xs text-slate-500">
                  Hỗ trợ file Word (<code>.docx</code>), HTML, Markdown (<code>**tô đậm**</code>) hoặc dán trực tiếp từ Word / Google Docs
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDownloadSampleDocx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
                  title="Tải file Word (.docx) thật có sẵn đáp án tô đậm để thử tải lên"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải .docx mẫu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedStyledLines(null);
                    setUploadedFileName('Đề mẫu đáp án tô đậm');
                    setPreviewAnswerOverrides({});
                    setRawImportText(AZOTA_BOLD_SAMPLE_TEXT);
                    notify('Đã chèn 5 câu hỏi mẫu với dòng đáp án tô đậm!');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-[#1E40AF] hover:bg-blue-100 transition"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Chèn mẫu tô đậm
                </button>
              </div>
            </div>

            {/* Drag-and-Drop File Zone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDropFile}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
                isDraggingFile
                  ? 'border-[#1E40AF] bg-blue-100/60 scale-[1.01]'
                  : 'border-blue-200 bg-blue-50/40 hover:border-[#1E40AF] hover:bg-blue-50/70'
              }`}
            >
              <UploadCloud className="h-9 w-9 text-[#1E40AF]" />
              <span className="mt-2 text-sm font-bold text-slate-800">
                {uploadingDocx
                  ? 'Đang phân tích định dạng tô đậm trong file...'
                  : 'Kéo thả hoặc chọn file Word (.docx), .html, .md, .txt'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Hệ thống tự động nhận <strong className="text-[#1E40AF]">dòng được tô đậm (Bold)</strong> là đáp án đúng (hỗ trợ cả A/B/C/D lẫn dòng thuần không cần chữ cái)
              </span>
              <input
                type="file"
                accept=".docx,.html,.htm,.md,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {/* Detection Settings & Uploaded File Info */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={detectBoldAnswers}
                    onChange={(e) => setDetectBoldAnswers(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#1E40AF]"
                  />
                  Nhận diện dòng tô đậm (Bold)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={detectAccentAnswers}
                    onChange={(e) => setDetectAccentAnswers(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#1E40AF]"
                  />
                  Cả gạch chân / tô màu
                </label>
              </div>
              <button
                type="button"
                onClick={handleToggleBoldCurrentLine}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-extrabold text-slate-800 hover:border-[#1E40AF] hover:text-[#1E40AF]"
                title="Đặt con trỏ vào dòng đáp án rồi bấm nút này để tô đậm / bỏ tô đậm"
              >
                <Bold className="h-3.5 w-3.5" />
                Tô đậm dòng
              </button>
            </div>

            {uploadedFileName && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                <span className="truncate font-semibold">
                  Nguồn: <strong>{uploadedFileName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileName('');
                    setUploadedStyledLines(null);
                    setRawImportText('');
                    setPreviewAnswerOverrides({});
                  }}
                  className="shrink-0 text-emerald-700 hover:text-rose-600 font-bold"
                >
                  Xóa
                </button>
              </div>
            )}

            <div>
              <textarea
                ref={importTextareaRef}
                rows={12}
                value={rawImportText}
                onPaste={handleRichPaste}
                onChange={(e) => {
                  setUploadedStyledLines(null);
                  setPreviewAnswerOverrides({});
                  setRawImportText(e.target.value);
                }}
                placeholder={`Tải file Word (.docx) ở trên, dán trực tiếp từ Word/Google Docs (Ctrl+V), hoặc nhập theo mẫu:\n\nCâu 1: Thủ đô của Việt Nam là thành phố nào?\nA. Đà Nẵng\n**B. Hà Nội**\nC. TP. Hồ Chí Minh\nD. Huế\nGiải thích: Hà Nội là thủ đô của Việt Nam.\n\n(Dòng nào bọc **...** hoặc được tô đậm trong Word sẽ tự động nhận là đáp án đúng!)`}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
              />
            </div>
          </div>

          {/* Right Real-Time Preview with Bold Detection Badges & Click Override */}
          <div className="azota-card lg:col-span-6 p-5 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-800">
                  Xem trước bóc tách ({parsedPreview.questions.length} câu)
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  {parsedPreview.stats.detectedByBold > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                      <Bold className="h-3 w-3" />
                      {parsedPreview.stats.detectedByBold} đáp án từ dòng tô đậm
                    </span>
                  )}
                  {parsedPreview.stats.detectedByAccent > 0 && (
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 font-bold text-violet-700">
                      {parsedPreview.stats.detectedByAccent} từ gạch chân/màu
                    </span>
                  )}
                  <span>Bấm vào bất kỳ đáp án nào để đổi lại nếu cần</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => handleApplyParsed('append')}
                  disabled={parsedPreview.questions.length === 0}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-[#1E40AF] hover:bg-blue-100 disabled:opacity-45"
                >
                  + Thêm vào đề
                </button>
                <button
                  onClick={() => handleApplyParsed('replace')}
                  disabled={parsedPreview.questions.length === 0}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-[#1E40AF] hover:text-[#1E40AF] disabled:opacity-45"
                >
                  Chỉnh sửa
                </button>
                <button
                  onClick={() => handleApplyParsed('publish_now')}
                  disabled={parsedPreview.questions.length === 0}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1B3796] disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  Xuất bản ngay
                </button>
              </div>
            </div>

            {parsedPreview.warnings.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                {parsedPreview.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex-1 max-h-[500px] overflow-y-auto space-y-3 pr-1">
              {parsedPreview.questions.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center text-center text-slate-400">
                  <FileText className="h-10 w-10 text-slate-300" />
                  <p className="mt-2 text-sm font-medium">
                    Chưa có câu hỏi xem trước
                  </p>
                  <p className="mt-1 max-w-xs text-xs">
                    Hãy tải lên file Word (.docx) có đáp án tô đậm, bấm <strong>"Tải .docx mẫu"</strong> hoặc bấm <strong>"Chèn mẫu tô đậm"</strong> ở cột bên trái.
                  </p>
                </div>
              ) : (
                parsedPreview.questions.map((q, idx) => {
                  const sourceMeta: Record<AnswerDetectionSource, { text: string; cls: string }> = {
                    bold: { text: 'Nhận diện: Dòng tô đậm', cls: 'bg-emerald-100 text-emerald-800' },
                    accent: { text: 'Nhận diện: Gạch chân/Màu', cls: 'bg-violet-100 text-violet-800' },
                    asterisk: { text: 'Nhận diện: Dấu *', cls: 'bg-blue-100 text-[#1E40AF]' },
                    answer_key: { text: 'Nhận diện: Đáp án', cls: 'bg-blue-100 text-[#1E40AF]' },
                    fallback: { text: 'Chưa tô đậm (Tạm chọn A)', cls: 'bg-amber-100 text-amber-800' },
                  };
                  const srcBadge = q.detectionSource ? sourceMeta[q.detectionSource] : null;

                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#1E40AF]">Câu {idx + 1}</span>
                          {srcBadge && (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${srcBadge.cls}`}>
                              {srcBadge.text}
                            </span>
                          )}
                        </div>
                        <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200">
                          {DIFFICULTY_LABELS[q.difficulty].label}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-800 whitespace-pre-line">{q.content}</p>
                      {q.options && (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {q.options.map((opt) => {
                            const isRight = opt.id === q.correctOptionId;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setPreviewAnswerOverrides((prev) => ({
                                    ...prev,
                                    [idx]: opt.id,
                                  }))
                                }
                                title="Bấm để đặt làm đáp án đúng"
                                className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left transition ${
                                  isRight
                                    ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-900 ring-1 ring-emerald-300'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                                }`}
                              >
                                <span>
                                  {opt.label}. {opt.text}
                                </span>
                                {isRight && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {q.correctTextAnswers && (
                        <div className="font-bold text-emerald-700">
                          Đáp án ngắn: {q.correctTextAnswers.join(' | ')}
                        </div>
                      )}
                      {q.explanation && (
                        <div className="rounded-lg bg-blue-50/70 p-2 text-[11px] text-slate-600">
                          <strong className="text-[#1E40AF]">Lời giải:</strong> {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AUTHENTIC AZOTA EXAM CONFIGURATION */}
      {activeTab === 'config' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="azota-card lg:col-span-7 p-6 space-y-5">
            <h3 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-800">
              Thông tin chung & Phân loại đề thi
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Tên đề thi
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Mã đề thi (Học sinh dùng để vào nhanh)
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm font-bold text-[#1E40AF] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Thư mục lưu trữ
                </label>
                <select
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                >
                  <option value="">Thư mục gốc</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Môn học
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Khối lớp
                </label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-bold text-slate-600">
                  Mô tả / Hướng dẫn làm bài
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ghi chú cho học sinh trước khi bấm bắt đầu làm bài..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-[#1E40AF] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="azota-card lg:col-span-5 p-6 space-y-5">
            <h3 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-800">
              Cấu hình phòng thi Online (Chuẩn Azota)
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Thời gian làm bài (phút)
                </label>
                <input
                  type="number"
                  min={0}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1E40AF] focus:outline-none"
                />
                <span className="text-[11px] text-slate-400">Nhập 0 = không giới hạn</span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Số lượt thi tối đa
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1E40AF] focus:outline-none"
                />
                <span className="text-[11px] text-slate-400">Nhập 0 = không giới hạn</span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Mật khẩu đề thi (bỏ trống nếu thi tự do)
              </label>
              <input
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ví dụ: 123456"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-[#1E40AF] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Hiển thị điểm & đáp án sau khi nộp
              </label>
              <select
                value={showAnswerAfterSubmit}
                onChange={(e) =>
                  setShowAnswerAfterSubmit(
                    e.target.value as 'immediately' | 'only_score' | 'never'
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none"
              >
                <option value="immediately">Cho xem điểm và lời giải chi tiết ngay</option>
                <option value="only_score">Chỉ cho xem điểm (ẩn đáp án)</option>
                <option value="never">Ẩn điểm và đáp án sau khi nộp</option>
              </select>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-3">
              <ToggleRow
                label="Đảo thứ tự câu hỏi"
                desc="Mỗi học sinh nhận thứ tự câu hỏi ngẫu nhiên"
                checked={shuffleQuestions}
                onChange={setShuffleQuestions}
              />
              <ToggleRow
                label="Đảo thứ tự đáp án A, B, C, D"
                desc="Tự động trộn vị trí các đáp án trắc nghiệm"
                checked={shuffleAnswers}
                onChange={setShuffleAnswers}
              />
              <ToggleRow
                label="Giám sát chuyển tab / thoát màn hình"
                desc="Cảnh báo và ghi log mỗi khi học sinh rời khỏi tab làm bài"
                checked={antiCheatMonitor}
                onChange={setAntiCheatMonitor}
              />
              <ToggleRow
                label="Cho phép Luyện tập tự do"
                desc="Học sinh có thể dùng đề này trong mục Luyện tập xem lời giải tức thì"
                checked={allowPractice}
                onChange={setAllowPractice}
              />
            </div>
          </div>
        </div>
      )}

      {/* AUTHENTIC AZOTA PUBLISHED SUCCESS MODAL WITH CLICKABLE LINKS */}
      {publishedExam && (() => {
        const examLink = `${window.location.origin}/?exam=${publishedExam.code}`;
        const practiceLink = `${window.location.origin}/?practice=${publishedExam.code}`;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
            <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <FileCheck2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-slate-800">
                      Xuất bản đề thi thành công!
                    </h3>
                    <p className="text-xs text-slate-500">
                      Sao chép hoặc mở trực tiếp đường link bên dưới để gửi cho học sinh vào làm bài
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setPublishedExam(null);
                    setView('exams');
                  }}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row">
                <QrCodeSvg value={examLink} size={132} />
                <div className="flex-1 space-y-2.5 w-full min-w-0">
                  <div className="font-bold text-slate-800 text-sm">{publishedExam.title}</div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {publishedExam.questions.length} câu •{' '}
                      {publishedExam.config.durationMinutes > 0
                        ? `${publishedExam.config.durationMinutes} phút`
                        : 'Không giới hạn'}
                    </span>
                    {publishedExam.config.shuffleQuestions && (
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-[#1E40AF]">
                        Trộn câu hỏi
                      </span>
                    )}
                    {publishedExam.config.shuffleAnswers && (
                      <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                        Trộn đáp án
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex-1 rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-mono text-sm font-bold text-[#1E40AF]">
                      {publishedExam.code}
                    </span>
                    <button
                      onClick={() => handleCopyText(publishedExam.code, 'code', 'mã đề thi')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3796]"
                    >
                      {copiedKey === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy mã
                    </button>
                  </div>
                </div>
              </div>

              {/* Direct Exam Link & Practice Link */}
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Link2 className="h-3.5 w-3.5 text-[#1E40AF]" />
                    Link vào phòng thi (Kiểm tra tính giờ)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={examLink}
                      onFocus={(e) => e.target.select()}
                      className="flex-1 rounded-xl border border-blue-200 bg-blue-50/40 px-3 py-2 text-xs font-medium text-[#1E40AF]"
                    />
                    <button
                      onClick={() => handleCopyText(examLink, 'examLink', 'link làm bài thi')}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      {copiedKey === 'examLink' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy link
                    </button>
                    <a
                      href={examLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1E40AF] px-3 py-2 text-xs font-bold text-white hover:bg-[#1B3796] shrink-0"
                      title="Mở link thi ở tab mới"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Mở link
                    </a>
                  </div>
                </div>

                {publishedExam.config.allowPractice && (
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <BookOpenCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Link vào chế độ Luyện tập
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        readOnly
                        value={practiceLink}
                        onFocus={(e) => e.target.select()}
                        className="flex-1 rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-xs font-medium text-emerald-800"
                      />
                      <button
                        onClick={() =>
                          handleCopyText(practiceLink, 'practiceLink', 'link luyện tập')
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0"
                      >
                        {copiedKey === 'practiceLink' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copy link
                      </button>
                      <a
                        href={practiceLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 shrink-0"
                        title="Mở link luyện tập ở tab mới"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Mở link
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  onClick={() => {
                    setPublishedExam(null);
                    setView('exams');
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Về kho đề thi
                </button>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const target = publishedExam;
                      setPublishedExam(null);
                      openPracticeExam(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <BookOpenCheck className="h-4 w-4" />
                    Luyện tập thử
                  </button>
                  <button
                    onClick={() => {
                      const id = publishedExam.id;
                      setPublishedExam(null);
                      openTakeExam(id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2 text-sm font-bold text-white hover:bg-[#1B3796]"
                  >
                    <Play className="h-4 w-4" />
                    Vào thi ngay
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  desc: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, desc, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between gap-3">
    <div>
      <div className="text-sm font-semibold text-slate-800">{label}</div>
      <div className="text-xs text-slate-500">{desc}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-[#1E40AF]' : 'bg-slate-300'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  </label>
);
