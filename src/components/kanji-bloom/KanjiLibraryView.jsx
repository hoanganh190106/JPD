import React, { useState, useMemo } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { normalizeVN, katakanaToHiragana } from './kanjiBloomStore';

const PAGE_SIZE = 36;

export default function KanjiLibraryView({ state, dataset, onOpenQuickPreview }) {
  const [query, setQuery] = useState('');
  const [lvFilter, setLvFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const feedbackKanjiSet = useMemo(
    () => new Set((state.feedbacks || []).map((f) => f.k).filter(Boolean)),
    [state.feedbacks]
  );

  const filtered = useMemo(() => {
    const qRaw = query.trim();
    const qNorm = normalizeVN(qRaw);
    const qHira = katakanaToHiragana(qRaw.toLowerCase());

    return dataset.chars.filter((c, idx) => {
      if (lvFilter !== 'all' && String(c.lv) !== lvFilter) return false;
      if (topicFilter !== 'all' && c.topic !== topicFilter) return false;
      const isLearned = Boolean(state.learned[c.k]);
      if (statusFilter === 'learned' && !isLearned) return false;
      if (statusFilter === 'unseen' && isLearned) return false;

      if (groupFilter === 'exam370' && c.ref !== 3) return false;
      if (groupFilter === 'sample30' && idx >= 30) return false;
      if (groupFilter === 'diffLevel' && (!c.ref || c.ref === c.lv)) return false;
      if (groupFilter === 'csvOnly' && c.source !== 'CSV') return false;
      if (groupFilter === 'emptyKun' && (c.kun || []).length > 0) return false;
      if (groupFilter === 'saved' && !state.savedKanji.includes(c.k)) return false;
      if (groupFilter === 'hasFeedback' && !feedbackKanjiSet.has(c.k)) return false;

      if (!qRaw) return true;
      if (c.k.includes(qRaw)) return true;
      if (normalizeVN(c.hv).includes(qNorm)) return true;
      if (normalizeVN(c.vi).includes(qNorm)) return true;
      if ((c.on || []).some((o) => katakanaToHiragana(o).includes(qHira))) return true;
      if ((c.kun || []).some((k) => katakanaToHiragana(k).includes(qHira))) return true;
      if (
        (c.words || []).some(
          (w) =>
            w.w.includes(qRaw) ||
            katakanaToHiragana(w.kana).includes(qHira) ||
            normalizeVN(w.vi).includes(qNorm)
        )
      ) {
        return true;
      }
      return false;
    });
  }, [
    dataset.chars,
    query,
    lvFilter,
    groupFilter,
    topicFilter,
    statusFilter,
    state.learned,
    state.savedKanji,
    feedbackKanjiSet,
  ]);

  const resetFilters = () => {
    setQuery('');
    setLvFilter('all');
    setGroupFilter('all');
    setTopicFilter('all');
    setStatusFilter('all');
    setVisibleCount(PAGE_SIZE);
  };

  const visibleList = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-5 animate-fadeIn">
      <div>
        <h1 className="kb-serif text-3xl font-bold text-[var(--kb-text)]">Thư viện Kanji</h1>
        <p className="text-sm text-[var(--kb-muted)] mt-1">
          {dataset.chars.length} bài · {(dataset.chars.length * 4).toLocaleString('vi-VN')} lượt từ và ví dụ · Nhấn vào từng chữ để xem nhanh hoặc học ngay.
        </p>
      </div>

      {/* Search & 4 Filters */}
      <div className="kb-card p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--kb-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Tìm chữ, âm Hán Việt, kana, nghĩa…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--kb-green)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lvFilter}
            onChange={(e) => {
              setLvFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-3 py-1.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-xs sm:text-sm text-[var(--kb-text)]"
          >
            <option value="all">Tất cả cấp</option>
            <option value="5">N5 (103)</option>
            <option value="4">N4 (185)</option>
            <option value="3">N3 (342)</option>
          </select>

          <select
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-3 py-1.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-xs sm:text-sm text-[var(--kb-text)]"
          >
            <option value="all">Lộ trình chính (tất cả)</option>
            <option value="exam370">Danh sách tham khảo N3 (370)</option>
            <option value="sample30">30 chữ mẫu</option>
            <option value="diffLevel">Khác cấp (Học bù N3 / chuyển cấp)</option>
            <option value="csvOnly">Riêng bộ CSV</option>
            <option value="emptyKun">Trống âm Kun</option>
            <option value="saved">Đã lưu trong Sổ tay</option>
            <option value="hasFeedback">Có góp ý</option>
          </select>

          <select
            value={topicFilter}
            onChange={(e) => {
              setTopicFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-3 py-1.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-xs sm:text-sm text-[var(--kb-text)] max-w-[190px]"
          >
            <option value="all">Mọi chủ đề</option>
            {dataset.allTopics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-3 py-1.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-xs sm:text-sm text-[var(--kb-text)]"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="unseen">Chưa học</option>
            <option value="learned">Đã học</option>
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="kb-btn-outline px-3 py-1.5 text-xs inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Xóa lọc</span>
          </button>

          <span className="ml-auto text-xs text-[var(--kb-muted)]">
            Hiển thị <b>{visibleList.length}</b> / {filtered.length} chữ
          </span>
        </div>
      </div>

      {/* Paginated Grid (36 per batch) */}
      {visibleList.length === 0 ? (
        <div className="kb-card p-10 text-center text-sm text-[var(--kb-muted)]">
          Không tìm thấy chữ Kanji nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-9 gap-2.5">
            {visibleList.map((c) => {
              const learned = Boolean(state.learned[c.k]);
              return (
                <button
                  key={c.k}
                  type="button"
                  onClick={() => onOpenQuickPreview(c.k)}
                  className="kb-card kb-card-hover relative p-3 text-center flex flex-col items-center justify-center"
                >
                  {learned && <span className="kb-dot absolute top-2 right-2" title="Đã học" />}
                  <div className="kb-kanji-font text-3xl text-[var(--kb-text)] leading-tight">
                    {c.k}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--kb-muted)] mt-1 truncate w-full">
                    {c.hv} · N{c.lv}
                  </div>
                </button>
              );
            })}
          </div>

          {visibleCount < filtered.length && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="kb-btn-outline px-6 py-2.5 text-sm"
              >
                Xem thêm {Math.min(PAGE_SIZE, filtered.length - visibleCount)} chữ · {visibleList.length}/{filtered.length}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
