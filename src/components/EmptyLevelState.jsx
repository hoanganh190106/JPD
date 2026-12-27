import React from 'react';
import { FolderOpen, ArrowLeft, Database, FileJson } from 'lucide-react';

export default function EmptyLevelState({
  level = 'N4',
  tabLabel = 'Nội dung',
  filePaths = [],
  onSwitchToN5,
  description = 'Chưa có dữ liệu — sẵn sàng bổ sung. Khi nạp dữ liệu đúng schema vào file JSON bên dưới, web sẽ tự động hiển thị bài học, flashcard, bảng lưới và bài tập mà không cần sửa code giao diện.',
}) {
  return (
    <div className="max-w-2xl mx-auto my-6 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 shadow-sm p-8 sm:p-10 text-center space-y-5 animate-fadeIn">
      <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
        <FolderOpen className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold border border-slate-200/80 dark:border-slate-700">
          <Database className="w-3.5 h-3.5 text-indigo-500" />
          <span>
            JLPT {level} • {tabLabel}
          </span>
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
          Chưa có dữ liệu — sẵn sàng bổ sung
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">
          {description}
        </p>
      </div>

      {filePaths.length > 0 && (
        <div className="text-left bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
            <FileJson className="w-3.5 h-3.5 text-amber-500" />
            <span>File JSON cần nạp dữ liệu sau này</span>
          </div>
          <ul className="space-y-1.5">
            {filePaths.map((fp) => (
              <li
                key={fp}
                className="font-mono text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/80 px-3 py-1.5 rounded-lg break-all"
              >
                {fp}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 pt-1">
            Xem mô tả schema chi tiết tại <code className="font-mono text-slate-600 dark:text-slate-300">src/data/SCHEMA_README.md</code>.
          </p>
        </div>
      )}

      {onSwitchToN5 && (
        <div className="pt-1">
          <button
            onClick={onSwitchToN5}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm shadow-indigo-500/20 transition-all active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại JLPT N5</span>
          </button>
        </div>
      )}
    </div>
  );
}
