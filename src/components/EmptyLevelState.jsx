import React from 'react';
import { FolderOpen, ArrowLeft, Database, FileJson } from 'lucide-react';

export default function EmptyLevelState({
  level = 'N4',
  tabLabel = 'Nội dung',
  filePaths = [],
  onSwitchToN5,
  description = 'Chưa có dữ liệu — sẵn sàng bổ sung. Khi nạp dữ liệu đúng schema vào file JSON bên dưới, web sẽ tự động hiển thị bài học và bài luyện tập mà không cần sửa giao diện.',
}) {
  return (
    <div className="max-w-2xl mx-auto my-6 jpd-card border-dashed border-[var(--kb-border-strong)] p-8 sm:p-10 text-center space-y-5 animate-fadeIn">
      <div className="w-16 h-16 rounded-2xl bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center mx-auto">
        <FolderOpen className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--kb-tile-bg)] text-[var(--kb-muted)] text-xs font-bold border border-[var(--kb-border)]">
          <Database className="w-3.5 h-3.5 text-[var(--kb-green)]" />
          <span>
            JLPT {level} · {tabLabel}
          </span>
        </div>
        <h2 className="jpd-serif text-xl sm:text-2xl font-bold text-[var(--kb-text)]">
          Chưa có dữ liệu — sẵn sàng bổ sung
        </h2>
        <p className="text-xs sm:text-sm text-[var(--kb-muted)] leading-relaxed max-w-lg mx-auto">
          {description}
        </p>
      </div>

      {filePaths.length > 0 && (
        <div className="text-left bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] rounded-2xl p-4 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-muted)] flex items-center gap-1.5">
            <FileJson className="w-3.5 h-3.5 text-[#bc5452]" />
            <span>File JSON nguồn dữ liệu</span>
          </div>
          <ul className="space-y-1.5">
            {filePaths.map((fp) => (
              <li
                key={fp}
                className="font-mono text-xs text-[var(--kb-text)] bg-[var(--kb-surface)] border border-[var(--kb-border)] px-3 py-1.5 rounded-lg break-all"
              >
                {fp}
              </li>
            ))}
          </ul>
        </div>
      )}

      {onSwitchToN5 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onSwitchToN5}
            className="jpd-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại JLPT N5</span>
          </button>
        </div>
      )}
    </div>
  );
}
