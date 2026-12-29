import React, { useState, useRef } from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  Eye,
  ArrowRight,
  RotateCcw,
  Bookmark,
  Download,
  Upload,
  Flame,
  Zap,
  Award,
  Calendar,
  BookOpen,
  Play,
  Trash2,
} from 'lucide-react';
import {
  SKILL_META,
  MASTERY_TIERS,
  SAKURA_MILESTONES,
  ACHIEVEMENTS,
  getAllSrsItemsForKanji,
  getKanjiMasteryTier,
  formatRelativeDue,
  exportBackupJson,
  parseAndValidateBackup,
  computeMetrics,
  getDateKey,
} from './kanjiBloomStore';
import { SakuraGardenTree } from './SakuraArt';

/** 1. Active SRS / Group 20-question 4-choice MCQ Quiz Modal */
export function SrsQuizModal({
  isOpen,
  title = 'Kiểm tra',
  questions = [],
  onRecordSrs,
  onCompleteSummary,
  onClose,
}) {
  const [queue, setQueue] = useState(questions);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState(null);
  const [usedHint, setUsedHint] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState([]);
  const [isRetry, setIsRetry] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setQueue(questions);
      setIdx(0);
      setSelected(null);
      setUsedHint(false);
      setRevealed(false);
      setResults([]);
      setIsRetry(false);
    }
  }, [isOpen, questions]);

  if (!isOpen || !queue.length) return null;

  const isDone = idx >= queue.length;
  const q = !isDone ? queue[idx] : null;
  const answered = selected !== null || revealed;
  const isCorrect = selected !== null && selected === q?.answer;

  const handleSelect = (opt) => {
    if (answered || !q) return;
    setSelected(opt);
    const ok = opt === q.answer;
    setResults((prev) => [...prev, { q, ok, assisted: usedHint }]);
    if (!isRetry && onRecordSrs && q.item) {
      onRecordSrs(q.item, { correct: ok, assisted: usedHint });
    }
  };

  const handleReveal = () => {
    if (answered || !q) return;
    setRevealed(true);
    setResults((prev) => [...prev, { q, ok: false, assisted: true }]);
    if (!isRetry && onRecordSrs && q.item) {
      onRecordSrs(q.item, { correct: false, assisted: true });
    }
  };

  const handleNext = () => {
    const nextIdx = idx + 1;
    if (nextIdx >= queue.length && !isRetry && onCompleteSummary) {
      const okCount = results.filter((r) => r.ok && !r.assisted).length;
      onCompleteSummary({ title, okCount, total: queue.length });
    }
    setSelected(null);
    setUsedHint(false);
    setRevealed(false);
    setIdx(nextIdx);
  };

  const missed = results.filter((r) => !r.ok || r.assisted).map((r) => r.q);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-xl p-5 sm:p-6 relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
              {title} {isRetry ? '· Luyện lại' : ''}
            </h3>
            {!isDone && (
              <p className="text-xs text-[var(--kb-muted)]">
                Câu {idx + 1} / {queue.length} · {q.skillLabel} · N{q.kanjiObj.lv}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]">
            <X className="w-5 h-5 text-[var(--kb-muted)]" />
          </button>
        </div>

        <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden mb-5">
          <div
            className="h-full bg-[var(--kb-green)] transition-all duration-300"
            style={{ width: `${Math.min(100, ((isDone ? queue.length : idx) / queue.length) * 100)}%` }}
          />
        </div>

        {!isDone ? (
          <div>
            <p className="text-sm font-medium text-[var(--kb-muted)] mb-3">{q.prompt}</p>

            <div className="p-5 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-center mb-4">
              {q.stemKanji && (
                <div className="kb-kanji-font text-6xl text-[var(--kb-text)] leading-none py-1">
                  {q.stemKanji}
                </div>
              )}
              {q.stem && <div className="text-xl font-bold text-[var(--kb-text)]">{q.stem}</div>}
              {q.stemWord && (
                <div className="kb-kanji-font text-3xl font-bold text-[var(--kb-text)] mb-1.5">
                  {q.stemWord}
                </div>
              )}
              {q.stemSentence && (
                <div className="kb-jp-sans text-lg text-[var(--kb-text)]">{q.stemSentence}</div>
              )}
              {q.stemSub && <div className="text-sm text-[var(--kb-muted)] mt-1">{q.stemSub}</div>}
            </div>

            {usedHint && !answered && q.hint && (
              <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-[var(--kb-hint-bg)] text-sm text-[var(--kb-hint-text)] flex items-center gap-2">
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>{q.hint}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
              {q.options.map((opt, oi) => {
                let cls =
                  'bg-[var(--kb-surface)] border-[var(--kb-border-strong)] hover:border-[var(--kb-green)] hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)]';
                if (answered) {
                  if (opt === q.answer) {
                    cls =
                      'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] font-bold';
                  } else if (opt === selected) {
                    cls = 'bg-[var(--kb-err-bg)] border-rose-400 text-[var(--kb-err-text)]';
                  } else {
                    cls = 'bg-[var(--kb-surface)] border-[var(--kb-border)] opacity-55';
                  }
                }
                return (
                  <button
                    key={oi}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelect(opt)}
                    className={`px-4 py-3 rounded-xl border text-left transition-all flex items-center gap-3 ${cls}`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-black/5 dark:bg-white/10 text-xs font-bold flex items-center justify-center shrink-0">
                      {oi + 1}
                    </span>
                    <span className={q.isKanjiOptions ? 'kb-kanji-font text-2xl' : 'kb-jp-sans text-base font-medium'}>
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>

            {!answered ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUsedHint(true)}
                  className="kb-btn-outline px-3 py-1.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Lightbulb className="w-4 h-4" />
                  <span>Gợi ý</span>
                </button>
                <button
                  type="button"
                  onClick={handleReveal}
                  className="kb-btn-outline px-3 py-1.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" />
                  <span>Xem đáp án</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div
                  className={`p-3.5 rounded-xl border text-sm ${
                    isCorrect
                      ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)]'
                      : 'bg-[var(--kb-err-bg)] border-rose-300 text-[var(--kb-err-text)]'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5 mb-1">
                    {isCorrect ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                    <span>
                      {isCorrect
                        ? usedHint
                          ? 'Đúng (có dùng gợi ý — ôn lại sau 10 phút)'
                          : 'Chính xác!'
                        : `Đáp án đúng: ${q.answer}`}
                    </span>
                  </div>
                  <p className="text-xs opacity-90">{q.explanation}</p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleNext}
                    className="kb-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5"
                  >
                    <span>{idx + 1 >= queue.length ? 'Xem kết quả' : 'Câu tiếp'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-3 space-y-4">
            <div className="w-16 h-16 rounded-full bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center mx-auto text-2xl font-bold">
              {results.filter((r) => r.ok && !r.assisted).length}/{results.length}
            </div>
            <div>
              <h4 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Hoàn thành bài ôn!</h4>
              <p className="text-sm text-[var(--kb-muted)] mt-1">
                Đúng không cần trợ giúp: <b>{results.filter((r) => r.ok && !r.assisted).length}</b> /{' '}
                {results.length} câu.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {missed.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQueue(missed);
                    setIdx(0);
                    setSelected(null);
                    setUsedHint(false);
                    setRevealed(false);
                    setResults([]);
                    setIsRetry(true);
                  }}
                  className="kb-btn-outline px-4 py-2 text-sm inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Luyện lại câu chưa nhớ ({missed.length})</span>
                </button>
              )}
              <button type="button" onClick={onClose} className="kb-btn-primary px-5 py-2 text-sm">
                Xong
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** 2. Flashcard Modal ("Lật thẻ", up to 20 cards, does not alter SRS) */
export function FlashcardModal({ isOpen, cards = [], onTestSingleItem, onClose }) {
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setIdx(0);
      setFlipped(false);
    }
  }, [isOpen, cards]);

  if (!isOpen || !cards.length) return null;
  const card = cards[idx] || cards[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-lg p-5 sm:p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Thẻ ghi nhớ (Lật thẻ)</h3>
            <p className="text-xs text-[var(--kb-muted)]">
              Thẻ {idx + 1} / {cards.length} · {card.skillLabel} · N{card.kanjiObj.lv}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]">
            <X className="w-5 h-5 text-[var(--kb-muted)]" />
          </button>
        </div>

        <div
          onClick={() => setFlipped((f) => !f)}
          className="min-h-[220px] p-6 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] flex flex-col items-center justify-center text-center cursor-pointer transition-all hover:border-[var(--kb-green)]"
        >
          {!flipped ? (
            <>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-[var(--kb-green-soft)] text-[var(--kb-green)] mb-3">
                {card.skillLabel}
              </span>
              {card.stemKanji && <div className="kb-kanji-font text-7xl text-[var(--kb-text)]">{card.stemKanji}</div>}
              {card.stem && <div className="text-2xl font-bold text-[var(--kb-text)]">{card.stem}</div>}
              {card.stemWord && <div className="kb-kanji-font text-4xl font-bold text-[var(--kb-text)] mb-2">{card.stemWord}</div>}
              {card.stemSentence && <div className="kb-jp-sans text-base text-[var(--kb-muted)]">{card.stemSentence}</div>}
              <p className="text-xs text-[var(--kb-subtle)] mt-4">Nhấn vào thẻ hoặc nút "Lật thẻ" để xem đáp án</p>
            </>
          ) : (
            <div className="space-y-2">
              <div className="text-xs uppercase font-bold text-[var(--kb-green)]">Đáp án</div>
              <div className="kb-kanji-font text-3xl font-bold text-[var(--kb-text)]">{card.answer}</div>
              <p className="text-sm text-[var(--kb-muted)] max-w-md">{card.explanation}</p>
            </div>
          )}
        </div>

        <p className="text-[11px] text-[var(--kb-subtle)] mt-2.5 text-center">
          Chỉ lật thẻ sẽ giữ nguyên lịch ôn SRS. Dùng "Làm câu này" để kiểm tra trực tiếp.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="kb-btn-outline px-4 py-2 text-sm"
          >
            {flipped ? 'Lật mặt trước' : 'Lật thẻ'}
          </button>
          <div className="flex items-center gap-2">
            {onTestSingleItem && card.item && (
              <button
                type="button"
                onClick={() => onTestSingleItem(card.item)}
                className="kb-btn-outline px-3.5 py-2 text-sm"
              >
                Làm câu này
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setIdx((i) => (i + 1) % cards.length);
              }}
              className="kb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1"
            >
              <span>Thẻ tiếp</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 3. 11-item Per-Kanji SRS Schedule Inspector Modal ("Lịch ôn chữ K") */
export function KanjiScheduleModal({ isOpen, kanjiObj, state, onTestItems, onClose }) {
  if (!isOpen || !kanjiObj) return null;
  const items = getAllSrsItemsForKanji(kanjiObj.k);
  const tierId = getKanjiMasteryTier(kanjiObj.k, state);
  const tier = MASTERY_TIERS.find((t) => t.id === tierId) || MASTERY_TIERS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-lg p-5 sm:p-6 relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="kb-serif text-xl font-bold text-[var(--kb-text)]">
              Lịch ôn chữ <span className="kb-kanji-font">{kanjiObj.k}</span> · {kanjiObj.hv}
            </h3>
            <div className="flex items-center gap-2 mt-1">
              <span
                className="text-xs font-bold px-2.5 py-0.5 rounded-lg"
                style={{ backgroundColor: tier.bg, color: tier.color }}
              >
                {tier.label}
              </span>
              <span className="text-xs text-[var(--kb-muted)]">11 mục ôn tập thuộc 5 kỹ năng</span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]">
            <X className="w-5 h-5 text-[var(--kb-muted)]" />
          </button>
        </div>

        <div className="space-y-2 mb-4">
          {items.map((it) => {
            const rec = state.srs[it.key];
            const wObj = it.wordIdx !== null ? kanjiObj.words?.[it.wordIdx] : null;
            const isDue = rec && rec.dueAt <= Date.now();
            return (
              <div
                key={it.key}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[var(--kb-border)] bg-[var(--kb-tile-bg)]"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--kb-text)] truncate">
                    {SKILL_META[it.skill].label}
                    {wObj ? <span className="kb-jp-sans font-normal text-[var(--kb-muted)]"> · {wObj.w}</span> : ''}
                  </div>
                  <div className={`text-xs ${isDue ? 'text-[var(--kb-badge-due)] font-semibold' : 'text-[var(--kb-muted)]'}`}>
                    {rec ? `${formatRelativeDue(rec.dueAt)} · Đúng ${rec.okCount || 0} lần` : 'Chưa kích hoạt'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onTestItems([it], `Ôn ${kanjiObj.k} · ${SKILL_META[it.skill].short}`)}
                  className="kb-btn-outline px-3 py-1 text-xs shrink-0"
                >
                  Ôn
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex justify-between items-center pt-3 border-t border-[var(--kb-border)]">
          <button type="button" onClick={onClose} className="kb-btn-outline px-4 py-2 text-sm">
            Đóng
          </button>
          <button
            type="button"
            onClick={() => onTestItems(items.slice(0, 10), `Ôn chữ ${kanjiObj.k} · ${kanjiObj.hv}`)}
            className="kb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4" />
            <span>Ôn chữ này</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** 4. Quick Preview Modal (Library & inline compound kanji lookup) */
export function QuickPreviewModal({
  kanjiObj,
  isSaved,
  onToggleSave,
  onStudy,
  onOpenFeedback,
  onClose,
}) {
  if (!kanjiObj) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-md p-5 sm:p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="flex items-center gap-3.5">
            <div className="kb-crosshair w-16 h-16 flex items-center justify-center kb-kanji-font text-4xl text-[var(--kb-text)]">
              {kanjiObj.k}
            </div>
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
                  N{kanjiObj.lv}
                </span>
                {kanjiObj.ref && kanjiObj.ref !== kanjiObj.lv && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)]">
                    Thi N{kanjiObj.ref}
                  </span>
                )}
              </div>
              <h3 className="kb-serif text-xl font-bold text-[var(--kb-text)]">
                {kanjiObj.hv}
              </h3>
              <p className="text-sm text-[var(--kb-muted)]">{kanjiObj.vi}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]">
            <X className="w-5 h-5 text-[var(--kb-muted)]" />
          </button>
        </div>

        <div className="space-y-2 text-sm mb-4">
          <div className="text-xs text-[var(--kb-muted)]">
            Bộ <b className="kb-jp-sans text-[var(--kb-text)]">{kanjiObj.rad}</b> ·{' '}
            <b>{kanjiObj.strokes}</b> nét · Chủ đề: <b>{kanjiObj.topic}</b>
          </div>
          <div className="p-3 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] space-y-1 text-xs">
            <div>
              <span className="font-bold text-[var(--kb-coral)] mr-2">On</span>
              <span className="kb-jp-sans">{(kanjiObj.on || []).join('・') || '—'}</span>
            </div>
            <div>
              <span className="font-bold text-[var(--kb-coral)] mr-2">Kun</span>
              <span className="kb-jp-sans">{(kanjiObj.kun || []).join('・') || '—'}</span>
            </div>
          </div>
          {kanjiObj.story && (
            <div className="p-3 rounded-xl bg-[var(--kb-hint-bg)] text-xs text-[var(--kb-text)]">
              <div className="font-bold text-[var(--kb-hint-text)] mb-0.5">
                Gợi nhớ · {kanjiObj.parts}
              </div>
              {kanjiObj.story}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--kb-border)]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleSave(kanjiObj.k)}
              className="kb-btn-outline px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#cf6d62] text-[#cf6d62]' : ''}`} />
              <span>{isSaved ? 'Bỏ lưu' : 'Lưu chữ'}</span>
            </button>
            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => onOpenFeedback(kanjiObj.k)}
                className="kb-btn-outline px-3 py-1.5 text-xs"
              >
                Góp ý
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onStudy(kanjiObj.k);
              onClose();
            }}
            className="kb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4" />
            <span>Học chữ này</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** 5. Personal Note Modal ("Ghi chú cho K") */
export function NoteModal({ isOpen, kanjiObj, initialNote, onSave, onClose }) {
  const [text, setText] = useState(initialNote || '');
  React.useEffect(() => {
    if (isOpen) setText(initialNote || '');
  }, [isOpen, initialNote]);

  if (!isOpen || !kanjiObj) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div className="kb-card w-full max-w-md p-5 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
            Ghi chú cho <span className="kb-kanji-font">{kanjiObj.k}</span> ({kanjiObj.hv})
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]">
            <X className="w-5 h-5 text-[var(--kb-muted)]" />
          </button>
        </div>
        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Viết mẹo nhớ của riêng bạn… (để trống để xóa ghi chú)"
          className="w-full p-3 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)] focus:outline-none focus:ring-2 focus:ring-[var(--kb-green)]"
        />
        <div className="flex justify-end gap-2 mt-4">
          <button type="button" onClick={onClose} className="kb-btn-outline px-4 py-2 text-sm">
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(kanjiObj.k, text.trim());
              onClose();
            }}
            className="kb-btn-primary px-4 py-2 text-sm"
          >
            Lưu ghi chú
          </button>
        </div>
      </div>
    </div>
  );
}

/** 6. Feedback Modal ("Góp ý chữ này" / "Góp ý của bạn" + .txt export) */
export function FeedbackModal({ isOpen, targetKanji, feedbacks = [], onAddFeedback, onDeleteFeedback, onClose }) {
  const [text, setText] = useState('');
  if (!isOpen) return null;

  const handleExportTxt = () => {
    const content = feedbacks
      .map((f) => `[${new Date(f.createdAt).toLocaleString('vi-VN')}] ${f.k || 'Chung'}: ${f.text}`)
      .join('\n');
    const blob = new Blob([content || 'Chưa có góp ý.'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kanji-bloom-gop-y-${getDateKey()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-lg p-5 sm:p-6 max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
            {targetKanji ? `Góp ý chữ ${targetKanji}` : 'Góp ý của bạn'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]">
            <X className="w-5 h-5 text-[var(--kb-muted)]" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onAddFeedback(targetKanji || '', text.trim());
            setText('');
          }}
          className="space-y-2.5 mb-5"
        >
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ghi nhận lỗi chính tả, gợi ý ví dụ hoặc ghi chú nội dung học liệu..."
            className="w-full p-3 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)]"
          />
          <div className="flex justify-between items-center">
            {feedbacks.length > 0 ? (
              <button type="button" onClick={handleExportTxt} className="kb-btn-outline px-3 py-1.5 text-xs inline-flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>Xuất .txt ({feedbacks.length})</span>
              </button>
            ) : (
              <span />
            )}
            <button type="submit" className="kb-btn-primary px-4 py-1.5 text-sm">
              Lưu góp ý
            </button>
          </div>
        </form>

        {feedbacks.length > 0 && (
          <div className="space-y-2 border-t border-[var(--kb-border)] pt-3">
            <div className="text-xs font-bold text-[var(--kb-muted)]">Góp ý đã lưu ({feedbacks.length})</div>
            {feedbacks.map((fb) => (
              <div key={fb.id} className="p-3 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] flex justify-between gap-2 text-sm">
                <div>
                  <span className="font-bold text-[var(--kb-green)] mr-2">{fb.k || 'Chung'}</span>
                  <span className="text-[var(--kb-text)]">{fb.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteFeedback(fb.id)}
                  className="text-[var(--kb-muted)] hover:text-rose-600 p-1"
                  title="Xóa"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** 7. Settings & Backup Modal ("Cài đặt" / "Sao lưu") */
export function SettingsBackupModal({
  isOpen,
  mode = 'settings', // 'settings' | 'backup' | 'xp' | 'srs'
  state,
  onSaveSettings,
  onImportState,
  onOpenProgress,
  onOpenFeedback,
  onClose,
}) {
  const [lv, setLv] = useState(state.settings.level);
  const [goal, setGoal] = useState(state.settings.dailyGoal);
  const [furi, setFuri] = useState(state.settings.showFurigana);
  const [trans, setTrans] = useState(state.settings.showTranslation);
  const [importMsg, setImportMsg] = useState(null);
  const fileRef = useRef(null);

  React.useEffect(() => {
    if (isOpen) {
      setLv(state.settings.level);
      setGoal(state.settings.dailyGoal);
      setFuri(state.settings.showFurigana);
      setTrans(state.settings.showTranslation);
      setImportMsg(null);
    }
  }, [isOpen, state.settings]);

  if (!isOpen) return null;

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const validated = parseAndValidateBackup(txt);
      onImportState(validated);
      setImportMsg({ ok: true, text: 'Đã khôi phục dữ liệu thành công!' });
    } catch (err) {
      setImportMsg({ ok: false, text: err.message || 'File sao lưu không hợp lệ.' });
    }
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-md p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="kb-serif text-xl font-bold text-[var(--kb-text)]">
            {mode === 'backup'
              ? 'Tiến độ trên thiết bị'
              : mode === 'xp'
              ? 'Cách tính điểm XP'
              : mode === 'srs'
              ? 'Cách tính lịch ôn SRS'
              : 'Cài đặt học'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]">
            <X className="w-5 h-5 text-[var(--kb-muted)]" />
          </button>
        </div>

        {mode === 'xp' && (
          <div className="space-y-3 text-sm text-[var(--kb-text)]">
            <div className="p-3.5 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] space-y-2">
              <div><b>+5 XP</b> cho mỗi chữ Kanji mới học xong.</div>
              <div><b>+2 XP</b> cho mỗi mục ôn SRS tự trả lời đúng không cần trợ giúp.</div>
              <div><b>+1 XP</b> cho mỗi mục trả lời đúng khi chơi trò chơi.</div>
            </div>
            <p className="text-xs text-[var(--kb-muted)]">
              Mỗi mục chỉ cộng XP tối đa 1 lần trong ngày để khuyến khích ôn đều nhiều chữ.
            </p>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="kb-btn-primary px-4 py-2 text-sm">Đã hiểu</button>
            </div>
          </div>
        )}

        {mode === 'srs' && (
          <div className="space-y-3 text-sm text-[var(--kb-text)]">
            <div className="p-3.5 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] space-y-2 text-xs leading-relaxed">
              <div>• <b>11 mục / chữ Kanji</b> thuộc 5 kỹ năng: Nhận mặt chữ, Âm Hán Việt, Ý nghĩa, Cách đọc (4 từ), Dùng từ trong câu (4 từ).</div>
              <div>• <b>Mở dần từ vựng</b>: Học xong chữ sẽ mở 3 kỹ năng gốc + từ 1; các từ 2, 3, 4 tự động mở dần trong 3 ngày tiếp theo.</div>
              <div>• <b>Khoảng lặp lại</b>: Trả lời đúng không cần gợi ý khi đến hạn → <b>1 → 3 → 7 → 14 → 30 ngày</b>.</div>
              <div>• <b>Quên hoặc dùng gợi ý</b>: Đưa về ôn lại sau <b>10 phút</b> để củng cố ngay.</div>
              <div>• <b>5 bậc ghi nhớ</b>: Chưa học → Đang học → Đã nhớ → <b>Nhớ vững (nở 1 hoa Sakura)</b> → Thành thạo.</div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="kb-btn-primary px-4 py-2 text-sm">Đóng</button>
            </div>
          </div>
        )}

        {mode === 'settings' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[var(--kb-muted)] mb-1.5">Cấp học mặc định</label>
              <div className="grid grid-cols-3 gap-2">
                {[5, 4, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setLv(n)}
                    className={`py-2 rounded-xl text-sm font-bold border transition-all ${
                      lv === n
                        ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                        : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border-strong)]'
                    }`}
                  >
                    N{n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--kb-muted)] mb-1.5">
                Chữ học hoặc ôn mỗi ngày (1–30)
              </label>
              <div className="flex items-center gap-2">
                {[3, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGoal(n)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-bold border ${
                      goal === n
                        ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                        : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border-strong)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={goal}
                  onChange={(e) => setGoal(Math.max(1, Math.min(30, Number(e.target.value) || 5)))}
                  className="w-20 px-3 py-2 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm font-bold text-center text-[var(--kb-text)]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2.5 text-sm text-[var(--kb-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={furi}
                  onChange={(e) => setFuri(e.target.checked)}
                  className="w-4 h-4 accent-[#265a48]"
                />
                <span>Hiển thị Furigana trong câu ví dụ</span>
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[var(--kb-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={trans}
                  onChange={(e) => setTrans(e.target.checked)}
                  className="w-4 h-4 accent-[#265a48]"
                />
                <span>Hiển thị nghĩa tiếng Việt của câu ví dụ</span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                onSaveSettings({ level: lv, dailyGoal: goal, showFurigana: furi, showTranslation: trans });
                onClose();
              }}
              className="kb-btn-primary w-full py-2.5 text-sm"
            >
              Lưu cài đặt
            </button>

            {/* Inline Backup Section */}
            <div className="pt-4 border-t border-[var(--kb-border)] space-y-2.5">
              <div className="text-xs font-bold text-[var(--kb-muted)]">Sao lưu và khôi phục</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => exportBackupJson(state)}
                  className="kb-btn-outline px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất dữ liệu</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="kb-btn-outline px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Nhập bản sao</span>
                </button>
                <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
              </div>
              {importMsg && (
                <div className={`text-xs font-medium ${importMsg.ok ? 'text-[var(--kb-ok-text)]' : 'text-[var(--kb-err-text)]'}`}>
                  {importMsg.text}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--kb-border)] text-xs">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProgress?.();
                }}
                className="underline text-[var(--kb-green)] font-semibold"
              >
                Tiến độ của bạn
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFeedback?.();
                }}
                className="underline text-[var(--kb-muted)] font-semibold"
              >
                Góp ý
              </button>
            </div>
          </div>
        )}

        {mode === 'backup' && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--kb-muted)]">
              Mọi tiến độ học, lịch ôn SRS, sổ tay, ghi chú và kết quả luyện thi đều được lưu cục bộ trên trình duyệt này. Bạn có thể xuất tệp JSON để sao lưu hoặc chuyển sang thiết bị khác.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => exportBackupJson(state)}
                className="kb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Xuất dữ liệu</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="kb-btn-outline px-4 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>Nhập bản sao</span>
              </button>
              <input ref={fileRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            </div>
            {importMsg && (
              <div className={`text-xs font-medium ${importMsg.ok ? 'text-[var(--kb-ok-text)]' : 'text-[var(--kb-err-text)]'}`}>
                {importMsg.text}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** 8. Full Progress & Sakura Garden View ("Tiến độ của bạn") */
export function ProgressView({ state, dataset, onBack }) {
  const metrics = computeMetrics(state, dataset);
  const now = new Date();
  const [calMonth, setCalMonth] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [selectedDay, setSelectedDay] = useState(getDateKey());

  const firstDay = new Date(calMonth.year, calMonth.month, 1);
  const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
  const startDow = (firstDay.getDay() + 6) % 7; // Monday = 0
  const calCells = [];
  for (let i = 0; i < startDow; i++) calCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dk = `${calMonth.year}-${String(calMonth.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calCells.push({ day: d, dk, log: state.dailyLog[dk] });
  }

  const selLog = state.dailyLog[selectedDay] || { xp: 0, learnedCount: 0, recallOk: 0, gameOk: 0 };

  const levelProgress = [5, 4, 3].map((lv) => {
    const list = dataset.byLevel[lv] || [];
    const learned = list.filter((c) => state.learned[c.k]).length;
    return { lv, learned, total: list.length, pct: list.length ? Math.round((learned / list.length) * 100) : 0 };
  });

  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="kb-serif text-2xl sm:text-3xl font-bold text-[var(--kb-text)]">Tiến độ của bạn</h2>
          <p className="text-sm text-[var(--kb-muted)]">Theo dõi chuỗi ngày, XP, Vườn Sakura và 5 bậc ghi nhớ SRS.</p>
        </div>
        <button type="button" onClick={onBack} className="kb-btn-outline px-4 py-2 text-sm">
          Quay lại
        </button>
      </div>

      {/* 4-Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kb-card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#ffedda] text-[#bd5b26] flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-[var(--kb-muted)]">Chuỗi hiện tại</div>
            <div className="text-lg font-bold text-[var(--kb-text)]">{metrics.currentStreak} ngày</div>
            <div className="text-[11px] text-[var(--kb-subtle)]">Kỷ lục: {metrics.bestStreak} ngày</div>
          </div>
        </div>
        <div className="kb-card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#fff1c9] text-[#a16910] flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-[var(--kb-muted)]">Tổng XP</div>
            <div className="text-lg font-bold text-[var(--kb-text)]">{metrics.totalXp} XP</div>
            <div className="text-[11px] text-[var(--kb-subtle)]">Hôm nay +{metrics.todayXp}</div>
          </div>
        </div>
        <div className="kb-card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#fde7e6] text-[#dd777a] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-[var(--kb-muted)]">Vườn Sakura</div>
            <div className="text-lg font-bold text-[var(--kb-text)]">{metrics.flowers} hoa</div>
            <div className="text-[11px] text-[var(--kb-subtle)]">{metrics.stageInfo.stage}</div>
          </div>
        </div>
        <div className="kb-card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-[var(--kb-muted)]">Đã học</div>
            <div className="text-lg font-bold text-[var(--kb-text)]">{metrics.learnedCount} / 630</div>
            <div className="text-[11px] text-[var(--kb-subtle)]">
              {Math.round((metrics.learnedCount / 630) * 100)}% trọn bộ N5–N3
            </div>
          </div>
        </div>
      </div>

      {/* Full Sakura Garden + 12 Milestones */}
      <div className="rounded-[22px] p-5 sm:p-6 border border-[var(--kb-border)]" style={{ background: 'var(--kb-peach-2)' }}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#a34742]">
              {metrics.stageInfo.stage} · {metrics.flowers} HOA
            </div>
            <h3 className="kb-serif text-2xl font-bold text-[var(--kb-text)] mt-1">Vườn Sakura của bạn</h3>
            <p className="text-sm text-[var(--kb-muted)] mt-1">
              Mỗi chữ Kanji đạt bậc <b>Nhớ vững</b> trở lên sẽ nở <b>1 bông hoa Sakura</b> trên tán cây.
            </p>
            <SakuraGardenTree flowers={metrics.flowers} />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--kb-muted)] mb-2.5">
              12 mốc nở hoa (1 → 630 hoa)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SAKURA_MILESTONES.map((m) => {
                const reached = metrics.flowers >= m.flowers;
                return (
                  <div
                    key={m.flowers}
                    className={`p-2.5 rounded-xl border text-xs ${
                      reached
                        ? 'bg-white/90 dark:bg-emerald-950/60 border-[#46825d] text-[var(--kb-ok-text)]'
                        : 'bg-white/50 dark:bg-black/20 border-[var(--kb-border)] text-[var(--kb-muted)]'
                    }`}
                  >
                    <div className="font-bold">{m.flowers} hoa {reached ? '✓' : ''}</div>
                    <div className="text-[11px] truncate">{m.stage}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Calendar + Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Monthly Calendar */}
        <div className="kb-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--kb-green)]" />
              <span>Lịch hoạt động · Tháng {calMonth.month + 1}/{calMonth.year}</span>
            </h3>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() =>
                  setCalMonth((m) => (m.month === 0 ? { year: m.year - 1, month: 11 } : { ...m, month: m.month - 1 }))
                }
                className="kb-btn-outline px-2 py-1 text-xs"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() =>
                  setCalMonth((m) => (m.month === 11 ? { year: m.year + 1, month: 0 } : { ...m, month: m.month + 1 }))
                }
                className="kb-btn-outline px-2 py-1 text-xs"
              >
                ›
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[var(--kb-muted)] mb-1">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calCells.map((cell, i) => {
              if (!cell) return <div key={i} />;
              const hasAct = cell.log && (cell.log.xp > 0 || cell.log.learnedCount > 0);
              const isSel = cell.dk === selectedDay;
              return (
                <button
                  key={cell.dk}
                  type="button"
                  onClick={() => setSelectedDay(cell.dk)}
                  className={`h-9 rounded-lg text-xs font-semibold transition-all border ${
                    isSel
                      ? 'border-[var(--kb-green)] ring-2 ring-[var(--kb-green)]/30'
                      : 'border-transparent'
                  } ${
                    hasAct
                      ? 'bg-[var(--kb-green)] text-white'
                      : 'bg-[var(--kb-tile-bg)] text-[var(--kb-muted)] hover:bg-[var(--kb-green-soft)]'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
          <div className="mt-3 p-3 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-xs text-[var(--kb-text)]">
            <b>Ngày {selectedDay}:</b> +{selLog.xp || 0} XP · Học mới {selLog.learnedCount || 0} chữ · Ôn đúng {selLog.recallOk || 0} mục · Trò chơi đúng {selLog.gameOk || 0} mục.
          </div>
        </div>

        {/* 6 Achievements & Level Progress */}
        <div className="space-y-4">
          <div className="kb-card p-5">
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)] mb-3">Huy hiệu thành tích</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {ACHIEVEMENTS.map((a) => {
                const unlocked = a.check(metrics);
                return (
                  <div
                    key={a.id}
                    className={`p-3 rounded-xl border text-xs ${
                      unlocked
                        ? 'bg-[var(--kb-green-soft)] border-[var(--kb-ok-border)] text-[var(--kb-text)]'
                        : 'bg-[var(--kb-tile-bg)] border-[var(--kb-border)] text-[var(--kb-muted)] opacity-70'
                    }`}
                  >
                    <div className="font-bold mb-0.5">{a.title} {unlocked ? '✓' : ''}</div>
                    <div className="text-[11px]">{a.desc}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="kb-card p-5 space-y-3">
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Tiến độ theo cấp độ &amp; 5 bậc SRS</h3>
            <div className="space-y-2">
              {levelProgress.map((lp) => (
                <div key={lp.lv} className="text-xs">
                  <div className="flex justify-between font-semibold mb-1">
                    <span>JLPT N{lp.lv}</span>
                    <span>{lp.learned} / {lp.total} chữ ({lp.pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--kb-border)] overflow-hidden">
                    <div className="h-full bg-[var(--kb-green)]" style={{ width: `${lp.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--kb-border)]">
              {MASTERY_TIERS.map((t) => (
                <span
                  key={t.id}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg"
                  style={{ backgroundColor: t.bg, color: t.color }}
                >
                  {t.label}: {metrics.tierCounts[t.id] || 0}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
