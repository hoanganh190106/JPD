import React, { useState, useMemo } from 'react';
import { Search, Bookmark, Trash2, MessageSquare, Play, RotateCcw } from 'lucide-react';
import { normalizeVN, makeSrsKey, buildSrsQuestion, shuffleArr } from './kanjiBloomStore';

export default function KanjiNotebookView({
  state,
  dataset,
  onOpenStudyKanji,
  onToggleSaveKanji,
  onToggleSaveWord,
  onStartQuiz,
  onOpenFeedback,
}) {
  const [query, setQuery] = useState('');
  const [lvFilter, setLvFilter] = useState('all');

  const qNorm = normalizeVN(query);

  const savedKanjiObjs = useMemo(
    () =>
      (state.savedKanji || [])
        .map((k) => dataset.byKanji[k])
        .filter((c) => {
          if (!c) return false;
          if (lvFilter !== 'all' && String(c.lv) !== lvFilter) return false;
          if (!query.trim()) return true;
          return c.k.includes(query) || normalizeVN(c.hv).includes(qNorm) || normalizeVN(c.vi).includes(qNorm);
        }),
    [state.savedKanji, dataset.byKanji, lvFilter, query, qNorm]
  );

  const savedWordObjs = useMemo(
    () =>
      (state.savedWords || [])
        .map((key) => {
          const [k, wiStr] = key.split('::');
          const c = dataset.byKanji[k];
          const wi = Number(wiStr);
          const w = c?.words?.[wi];
          return c && w ? { key, c, w, wi } : null;
        })
        .filter((row) => {
          if (!row) return false;
          if (lvFilter !== 'all' && String(row.c.lv) !== lvFilter) return false;
          if (!query.trim()) return true;
          return (
            row.w.w.includes(query) ||
            row.w.kana.includes(query) ||
            normalizeVN(row.w.vi).includes(qNorm)
          );
        }),
    [state.savedWords, dataset.byKanji, lvFilter, query, qNorm]
  );

  const noteEntries = useMemo(
    () =>
      Object.entries(state.notes || {})
        .map(([k, text]) => ({ c: dataset.byKanji[k], text }))
        .filter((r) => r.c && r.text && (lvFilter === 'all' || String(r.c.lv) === lvFilter)),
    [state.notes, dataset.byKanji, lvFilter]
  );

  const handleReviewNotebook = () => {
    const qs = [];
    savedKanjiObjs.forEach((c) => {
      const q = buildSrsQuestion({ key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null }, dataset);
      if (q) qs.push(q);
    });
    savedWordObjs.forEach(({ c, wi }) => {
      const q = buildSrsQuestion({ key: makeSrsKey(c.k, 'reading', wi), k: c.k, skill: 'reading', wordIdx: wi }, dataset);
      if (q) qs.push(q);
    });
    const batch = shuffleArr(qs).slice(0, 10);
    if (batch.length) onStartQuiz(batch, `Ôn sổ tay · ${batch.length} câu`);
  };

  const totalShown = savedKanjiObjs.length + savedWordObjs.length;

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="kb-serif text-3xl font-bold text-[var(--kb-text)]">Sổ tay</h1>
          <p className="text-sm text-[var(--kb-muted)] mt-1">
            Lưu trữ các chữ Kanji, từ vựng khó nhớ và ghi chú cá nhân của riêng bạn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenFeedback('')}
          className="kb-btn-outline px-4 py-2 text-sm inline-flex items-center gap-1.5"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Góp ý của bạn ({(state.feedbacks || []).length})</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="kb-card p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--kb-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong sổ tay…"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)]"
          />
        </div>
        <select
          value={lvFilter}
          onChange={(e) => setLvFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)]"
        >
          <option value="all">Tất cả cấp</option>
          <option value="5">N5</option>
          <option value="4">N4</option>
          <option value="3">N3</option>
        </select>
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setLvFilter('all');
          }}
          className="kb-btn-outline px-3 py-2 text-xs inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Xóa lọc</span>
        </button>
      </div>

      {/* Summary & Action Banner (#e9f1e7) */}
      <div
        className="rounded-2xl p-4 sm:p-5 border border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-3"
        style={{ background: 'var(--kb-sage)' }}
      >
        <div className="text-sm text-[var(--kb-text)]">
          <b>Ôn theo các mục đang hiển thị.</b> ({savedKanjiObjs.length} Kanji · {savedWordObjs.length} từ)
        </div>
        <button
          type="button"
          disabled={totalShown === 0}
          onClick={handleReviewNotebook}
          className="kb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5"
        >
          <Play className="w-4 h-4" />
          <span>Ôn sổ tay · {Math.min(10, totalShown)} câu</span>
        </button>
      </div>

      {/* Section 1: Kanji đã lưu */}
      <div className="kb-card p-5 space-y-3">
        <h2 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
          Kanji đã lưu · {savedKanjiObjs.length}
        </h2>
        {savedKanjiObjs.length === 0 ? (
          <p className="text-sm text-[var(--kb-muted)]">
            Chưa có chữ Kanji nào được lưu. Nhấn biểu tượng <Bookmark className="w-3.5 h-3.5 inline" /> trên thẻ học để lưu chữ.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {savedKanjiObjs.map((c) => (
              <div
                key={c.k}
                className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl border border-[var(--kb-border)] bg-[var(--kb-tile-bg)]"
              >
                <button
                  type="button"
                  onClick={() => onOpenStudyKanji(c.k)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--kb-text)] hover:text-[var(--kb-green)]"
                >
                  <span className="kb-kanji-font text-lg">{c.k}</span>
                  <span>· {c.hv}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSaveKanji(c.k)}
                  className="p-1 text-[var(--kb-muted)] hover:text-rose-600"
                  title="Bỏ lưu"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Từ đã lưu */}
      <div className="kb-card p-5 space-y-3">
        <h2 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
          Từ đã lưu · {savedWordObjs.length}
        </h2>
        {savedWordObjs.length === 0 ? (
          <p className="text-sm text-[var(--kb-muted)]">
            Chưa có từ vựng nào được lưu. Nhấn biểu tượng lưu ở mỗi từ trong phần "4 từ trọng tâm".
          </p>
        ) : (
          <div className="divide-y divide-[var(--kb-border)]">
            {savedWordObjs.map(({ key, c, w }) => (
              <div key={key} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenStudyKanji(c.k)}
                    className="kb-jp-sans text-base font-bold text-[var(--kb-text)] hover:text-[var(--kb-green)]"
                  >
                    {w.w} <span className="font-normal text-sm text-[var(--kb-muted)]">· {w.kana}</span>
                  </button>
                  <div className="text-sm text-[var(--kb-muted)]">{w.vi}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleSaveWord(key)}
                  className="kb-btn-outline px-3 py-1.5 text-xs shrink-0"
                >
                  Bỏ lưu
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 3: Ghi chú cá nhân */}
      {noteEntries.length > 0 && (
        <div className="kb-card p-5 space-y-3">
          <h2 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
            Ghi chú cá nhân · {noteEntries.length}
          </h2>
          <div className="space-y-2">
            {noteEntries.map(({ c, text }) => (
              <button
                key={c.k}
                type="button"
                onClick={() => onOpenStudyKanji(c.k)}
                className="w-full p-3 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-left hover:border-[var(--kb-green)]"
              >
                <span className="kb-kanji-font text-lg font-bold text-[var(--kb-green)] mr-2">{c.k}</span>
                <span className="text-xs font-bold text-[var(--kb-muted)] mr-2">({c.hv})</span>
                <span className="text-sm text-[var(--kb-text)]">{text}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
