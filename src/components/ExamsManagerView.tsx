import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  Grid,
  List,
  Lock,
  Play,
  QrCode,
  Search,
  Share2,
  ShieldCheck,
  Shuffle,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAzota } from '../context/AzotaContext';
import { SUBJECTS } from '../types/azota';
import type { Exam } from '../types/azota';
import { formatDateTimeVN } from '../utils/examParser';
import { QrCodeSvg } from './QrCodeSvg';

const FOLDER_COLORS = ['#1E40AF', '#0284C7', '#059669', '#D97706', '#7C3AED', '#E11D48'];

export const ExamsManagerView: React.FC = () => {
  const {
    isTeacher,
    canDeleteExam,
    canEditExam,
    exams,
    folders,
    submissions,
    openCreateExam,
    openEditExam,
    openTakeExam,
    openPracticeExam,
    deleteExam,
    duplicateExam,
    toggleExamPublish,
    createFolder,
    deleteFolder,
    notify,
  } = useAzota();

  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[0]);

  const [shareExam, setShareExam] = useState<Exam | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      if (selectedFolderId !== 'all' && ex.folderId !== selectedFolderId) return false;
      if (subjectFilter !== 'all' && ex.subject !== subjectFilter) return false;
      if (statusFilter !== 'all' && ex.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !ex.title.toLowerCase().includes(q) &&
          !ex.code.toLowerCase().includes(q) &&
          !ex.subject.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [exams, selectedFolderId, subjectFilter, statusFilter, search]);

  const getSubmissionCount = (examId: string) =>
    submissions.filter((s) => s.examId === examId).length;

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    createFolder(newFolderName.trim(), newFolderColor);
    setNewFolderName('');
    setFolderModalOpen(false);
  };

  const handleCopy = (text: string, key: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    notify(`Đã sao chép ${label}`);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Top Azota Action Toolbar */}
      <div className="azota-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm tên đề thi, mã đề..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
              />
            </div>

            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#1E40AF] focus:outline-none"
            >
              <option value="all">Tất cả môn học</option>
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'draft')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#1E40AF] focus:outline-none"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="published">Đã xuất bản</option>
              <option value="draft">Bản nháp</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`rounded-md p-1.5 transition ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                title="Dạng lưới"
              >
                <Grid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`rounded-md p-1.5 transition ${
                  viewMode === 'list'
                    ? 'bg-white text-[#1E40AF] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                title="Dạng danh sách"
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            {isTeacher && (
              <>
                <button
                  onClick={() => setFolderModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:text-[#1E40AF] transition"
                >
                  <FolderPlus className="h-4 w-4" />
                  Tạo thư mục
                </button>

                <button
                  onClick={() => openCreateExam(undefined, 'import')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-[#1E40AF] hover:bg-blue-100 transition"
                  title="Tải file Word (.docx) có dòng đáp án tô đậm để tạo đề tự động"
                >
                  <FileText className="h-4 w-4" />
                  Nhập file tô đậm
                </button>

                <button
                  onClick={() => openCreateExam()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#1B3796] transition"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Tạo đề
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Authentic Azota Folders Row */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Thư mục đề thi ({folders.length})
          </h3>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => setSelectedFolderId('all')}
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
              selectedFolderId === 'all'
                ? 'border-[#1E40AF] bg-[#1E40AF] text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
            }`}
          >
            <Folder className="h-4 w-4" />
            <span>Tất cả đề thi</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                selectedFolderId === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {exams.length}
            </span>
          </button>

          {folders.map((folder) => {
            const count = exams.filter((e) => e.folderId === folder.id).length;
            const active = selectedFolderId === folder.id;
            return (
              <div
                key={folder.id}
                className={`group flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'border-[#1E40AF] bg-blue-50 text-[#1E40AF] shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                }`}
              >
                <button
                  onClick={() => setSelectedFolderId(folder.id)}
                  className="flex items-center gap-2"
                >
                  <Folder
                    className="h-4 w-4 shrink-0"
                    style={{ color: folder.color, fill: `${folder.color}22` }}
                  />
                  <span>{folder.name}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    {count}
                  </span>
                </button>
                {isTeacher && (
                  <button
                    onClick={() => {
                      if (selectedFolderId === folder.id) setSelectedFolderId('all');
                      deleteFolder(folder.id);
                    }}
                    className="ml-1 hidden rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 group-hover:inline-flex"
                    title="Xóa thư mục"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Exams Grid or Table */}
      {filteredExams.length === 0 ? (
        <div className="azota-card flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-[#1E40AF]">
            <FileText className="h-8 w-8" />
          </div>
          <h4 className="mt-4 text-base font-bold text-slate-800">
            Chưa tìm thấy đề thi nào phù hợp
          </h4>
          <p className="mt-1 text-sm text-slate-500">
            {isTeacher
              ? 'Bạn có thể đổi bộ lọc hoặc bấm nút "Tạo đề" để tạo đề thi mới ngay lập tức.'
              : 'Bạn có thể đổi bộ lọc tìm kiếm để xem các đề thi đang mở.'}
          </p>
          {isTeacher && (
            <button
              onClick={() => openCreateExam()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1B3796] transition"
            >
              <FilePlus2 className="h-4 w-4" />
              Tạo đề thi mới
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredExams.map((exam) => {
            const subCount = getSubmissionCount(exam.id);
            return (
              <div key={exam.id} className="azota-card azota-card-hover flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1E40AF]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#1E40AF]">
                          {exam.code}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            exam.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {exam.status === 'published' ? 'Đã xuất bản' : 'Bản nháp'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {exam.subject} • {exam.grade}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setShareExam(exam)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-[#1E40AF] transition"
                    title="Chia sẻ link & mã QR"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                </div>

                <h4 className="mt-3 line-clamp-2 text-[15px] font-bold text-slate-800 leading-snug">
                  {exam.title}
                </h4>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Tác giả: <strong className="text-slate-700">{exam.authorName}</strong></span>
                  {canDeleteExam(exam) && (
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#1E40AF]">
                      Đề của bạn
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 flex-1">
                  {exam.description || 'Đề thi trắc nghiệm & tự luận trực tuyến trên Azota.'}
                </p>

                {/* Metadata pills */}
                <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <FileText className="h-3.5 w-3.5 text-slate-400" />
                    {exam.questions.length} câu
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {exam.config.durationMinutes > 0
                      ? `${exam.config.durationMinutes} phút`
                      : 'Tự do'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    {subCount} lượt thi
                  </span>
                  {exam.config.password && (
                    <span className="inline-flex items-center gap-0.5 text-amber-600" title="Có mật khẩu">
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                  )}
                  {exam.config.antiCheatMonitor && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-600" title="Bật giám sát chuyển tab">
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </span>
                  )}
                  {(exam.config.shuffleQuestions || exam.config.shuffleAnswers) && (
                    <span
                      className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#1E40AF]"
                      title={`${exam.config.shuffleQuestions ? 'Trộn câu hỏi' : ''}${
                        exam.config.shuffleQuestions && exam.config.shuffleAnswers ? ' + ' : ''
                      }${exam.config.shuffleAnswers ? 'Trộn đáp án' : ''}`}
                    >
                      <Shuffle className="h-3 w-3" />
                      Trộn
                    </span>
                  )}
                </div>

                {/* Action Footer */}
                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openTakeExam(exam.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3796] transition"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Kiểm tra
                    </button>
                    <button
                      onClick={() => openPracticeExam(exam)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                    >
                      <BookOpenCheck className="h-3.5 w-3.5" />
                      Luyện tập
                    </button>
                  </div>

                  {isTeacher && (
                    <div className="flex items-center gap-1">
                      {canEditExam(exam) && (
                        <button
                          onClick={() => openEditExam(exam.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#1E40AF]"
                          title="Chỉnh sửa đề thi của bạn"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => duplicateExam(exam.id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#1E40AF]"
                        title="Nhân bản thành đề của bạn"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      {canEditExam(exam) && (
                        <button
                          onClick={() => toggleExamPublish(exam.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-600"
                          title={exam.status === 'published' ? 'Chuyển về bản nháp' : 'Xuất bản đề'}
                        >
                          <Globe className="h-4 w-4" />
                        </button>
                      )}
                      {canDeleteExam(exam) ? (
                        <button
                          onClick={() => deleteExam(exam.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Xóa đề thi của bạn"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <span
                          className="inline-flex cursor-not-allowed rounded-lg p-1.5 text-slate-300"
                          title={`Chỉ ${exam.authorName} (giáo viên tạo đề) mới có quyền xóa`}
                        >
                          <Lock className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="azota-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Tên đề thi</th>
                <th className="px-4 py-3 font-semibold">Mã đề</th>
                <th className="px-4 py-3 font-semibold">Môn / Khối</th>
                <th className="px-4 py-3 font-semibold">Cấu trúc</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Cập nhật</th>
                <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExams.map((exam) => (
                <tr key={exam.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-slate-800 max-w-xs">
                    <div className="truncate">{exam.title}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[#1E40AF]">
                    {exam.code}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {exam.subject} • {exam.grade}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {exam.questions.length} câu •{' '}
                    {exam.config.durationMinutes > 0
                      ? `${exam.config.durationMinutes}p`
                      : 'Tự do'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        exam.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {exam.status === 'published' ? 'Đã xuất bản' : 'Bản nháp'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatDateTimeVN(exam.updatedAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => openTakeExam(exam.id)}
                        className="rounded-lg bg-[#1E40AF] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1B3796]"
                      >
                        Thi
                      </button>
                      <button
                        onClick={() => openPracticeExam(exam)}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        Luyện
                      </button>
                      {isTeacher && canEditExam(exam) && (
                        <button
                          onClick={() => openEditExam(exam.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                          title="Sửa đề của bạn"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => setShareExam(exam)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        title="Chia sẻ"
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                      {isTeacher && canDeleteExam(exam) && (
                        <button
                          onClick={() => deleteExam(exam.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                          title="Xóa đề của bạn"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Folder Modal */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">Tạo thư mục đề thi mới</h3>
              <button
                onClick={() => setFolderModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateFolder} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Tên thư mục
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Ví dụ: Đề ôn thi Học kỳ 2 - Lớp 12"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Màu thư mục
                </label>
                <div className="flex items-center gap-2.5">
                  {FOLDER_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setNewFolderColor(c)}
                      className={`h-8 w-8 rounded-full transition ${
                        newFolderColor === c ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFolderModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#1E40AF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1B3796]"
                >
                  Tạo thư mục
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Authentic Azota Share Link & QR Modal */}
      {shareExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Chia sẻ đề thi Azota</h3>
                <p className="text-xs text-slate-500">
                  Gửi đường link, mã đề hoặc mã QR này cho học sinh vào thi
                </p>
              </div>
              <button
                onClick={() => setShareExam(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
              <QrCodeSvg value={`https://azota.vn/de-thi/${shareExam.code}`} size={144} />
              <div className="flex-1 space-y-3 w-full">
                <div>
                  <div className="text-xs font-semibold text-slate-500">Tên đề thi</div>
                  <div className="font-bold text-slate-800 text-sm">{shareExam.title}</div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-1">Mã đề thi</div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 font-mono text-sm font-bold text-[#1E40AF]">
                      {shareExam.code}
                    </div>
                    <button
                      onClick={() => handleCopy(shareExam.code, 'code', 'mã đề thi')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1B3796]"
                    >
                      {copiedKey === 'code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      Copy
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-1">Link vào phòng thi</div>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={`${window.location.origin}/?exam=${shareExam.code}`}
                      className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
                    />
                    <button
                      onClick={() =>
                        handleCopy(
                          `${window.location.origin}/?exam=${shareExam.code}`,
                          'link',
                          'link làm bài thi'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === 'link' ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      Copy
                    </button>
                    <a
                      href={`${window.location.origin}/?exam=${shareExam.code}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3796]"
                      title="Mở link thi ở tab mới"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Mở
                    </a>
                  </div>
                </div>
                {shareExam.config.allowPractice && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">Link luyện tập</div>
                    <div className="flex items-center gap-1.5">
                      <input
                        readOnly
                        value={`${window.location.origin}/?practice=${shareExam.code}`}
                        className="flex-1 rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-xs text-emerald-800"
                      />
                      <button
                        onClick={() =>
                          handleCopy(
                            `${window.location.origin}/?practice=${shareExam.code}`,
                            'plink',
                            'link luyện tập'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {copiedKey === 'plink' ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                        Copy
                      </button>
                      <a
                        href={`${window.location.origin}/?practice=${shareExam.code}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        title="Mở link luyện tập ở tab mới"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Mở
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                onClick={() => {
                  const target = shareExam;
                  setShareExam(null);
                  openPracticeExam(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <BookOpenCheck className="h-4 w-4" />
                Vào luyện tập
              </button>
              <button
                onClick={() => {
                  const id = shareExam.id;
                  setShareExam(null);
                  openTakeExam(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B3796]"
              >
                <Play className="h-4 w-4" />
                Mở phòng thi ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
