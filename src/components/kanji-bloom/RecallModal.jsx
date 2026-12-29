import React, { useState, useEffect, useRef } from 'react';
import { X, CheckCircle2, AlertCircle, Lightbulb, Eye, ArrowRight, RotateCcw } from 'lucide-react';
import {
  normalizeVN,
  normalizeReadingInput,
  hiraganaToRomaji,
  makeSrsKey,
} from './kanjiBloomStore';

/**
 * Build typing questions for "Gõ để nhớ":
 * - Single kanji mode: 1 Hán Việt + 4 focus word readings = 5 questions
 * - Group mode: 10 Hán Việt + 10 word readings = 20 questions
 */
export function buildRecallItems(kanjiList, state) {
  if (!kanjiList || !kanjiList.length) return [];
  if (kanjiList.length === 1) {
    const c = kanjiList[0];
    const qs = [
      {
        id: `${c.k}:hv`,
        kind: 'hv',
        kanjiObj: c,
        srsItem: { key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null },
        prompt: 'Gõ âm Hán Việt của chữ Kanji này:',
        answer: c.hv,
        altAnswers: (c.rawHan || []).filter(Boolean),
        hint: `Nghĩa: ${c.vi} · Bắt đầu bằng "${c.hv.slice(0, 1)}..."`,
      },
    ];
    (c.words || []).forEach((w, wi) => {
      qs.push({
        id: `${c.k}:reading:${wi}`,
        kind: 'reading',
        kanjiObj: c,
        wordObj: w,
        srsItem: { key: makeSrsKey(c.k, 'reading', wi), k: c.k, skill: 'reading', wordIdx: wi },
        prompt: 'Gõ cách đọc (Hiragana hoặc Romaji) của từ sau:',
        answer: w.kana,
        romaji: hiraganaToRomaji(w.kana),
        hint: `Nghĩa: ${w.vi} · Bắt đầu bằng "${w.kana.slice(0, 1)}" (${hiraganaToRomaji(w.kana).slice(0, 2)}...)`,
      });
    });
    return qs;
  }

  // Group mode: all Hán Việt + 1 most-due word reading per kanji (up to 20 total)
  const qs = [];
  kanjiList.forEach((c) => {
    qs.push({
      id: `${c.k}:hv`,
      kind: 'hv',
      kanjiObj: c,
      srsItem: { key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null },
      prompt: 'Gõ âm Hán Việt của chữ Kanji này:',
      answer: c.hv,
      altAnswers: (c.rawHan || []).filter(Boolean),
      hint: `Nghĩa: ${c.vi} · Bắt đầu bằng "${c.hv.slice(0, 1)}..."`,
    });
  });
  kanjiList.forEach((c) => {
    const words = c.words || [];
    if (!words.length) return;
    // Pick most-due word
    let bestWi = 0;
    let earliestDue = Infinity;
    words.forEach((_, wi) => {
      const rec = state?.srs?.[makeSrsKey(c.k, 'reading', wi)];
      const due = rec?.dueAt ?? 0;
      if (due < earliestDue) {
        earliestDue = due;
        bestWi = wi;
      }
    });
    const w = words[bestWi];
    qs.push({
      id: `${c.k}:reading:${bestWi}`,
      kind: 'reading',
      kanjiObj: c,
      wordObj: w,
      srsItem: { key: makeSrsKey(c.k, 'reading', bestWi), k: c.k, skill: 'reading', wordIdx: bestWi },
      prompt: 'Gõ cách đọc (Hiragana hoặc Romaji) của từ sau:',
      answer: w.kana,
      romaji: hiraganaToRomaji(w.kana),
      hint: `Nghĩa: ${w.vi} · Bắt đầu bằng "${w.kana.slice(0, 1)}" (${hiraganaToRomaji(w.kana).slice(0, 2)}...)`,
    });
  });
  return qs;
}

export default function RecallModal({
  isOpen,
  title = 'Gõ để nhớ',
  questions = [],
  onRecordSrs,
  onClose,
}) {
  const [queue, setQueue] = useState(questions);
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [feedback, setFeedback] = useState(null); // { status: 'ok'|'alt'|'wrong'|'revealed', message }
  const [results, setResults] = useState([]); // { q, ok, assisted }
  const [isRetryPass, setIsRetryPass] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQueue(questions);
      setIdx(0);
      setInput('');
      setUsedHint(false);
      setFeedback(null);
      setResults([]);
      setIsRetryPass(false);
    }
  }, [isOpen, questions]);

  useEffect(() => {
    if (isOpen && !feedback && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen, idx, feedback]);

  if (!isOpen || !queue.length) return null;

  const isDone = idx >= queue.length;
  const current = !isDone ? queue[idx] : null;
  const missedQuestions = results.filter((r) => !r.ok || r.assisted).map((r) => r.q);

  const handleCheck = (e) => {
    e?.preventDefault();
    if (!current || feedback) return;
    const trimmed = input.trim();
    if (!trimmed) return;

    if (current.kind === 'hv') {
      const userNorm = normalizeVN(trimmed);
      const targetNorm = normalizeVN(current.answer);
      const altNorms = (current.altAnswers || []).map(normalizeVN);

      if (userNorm === targetNorm) {
        setFeedback({ status: 'ok', message: usedHint ? 'Đúng (có dùng gợi ý)' : 'Chính xác!' });
        setResults((prev) => [...prev, { q: current, ok: true, assisted: usedHint }]);
        if (!isRetryPass && onRecordSrs) {
          onRecordSrs(current.srsItem, { correct: true, assisted: usedHint });
        }
      } else if (altNorms.includes(userNorm)) {
        // Alternate Hán Việt — recognize without penalizing, let user type lesson HV
        setFeedback({
          status: 'alt',
          message: `"${trimmed}" là âm Hán Việt khác hợp lệ. Hãy gõ âm chính của bài: "${current.answer}" (không bị tính sai).`,
        });
      } else {
        setFeedback({ status: 'wrong', message: `Chưa đúng. Đáp án là "${current.answer}".` });
        setResults((prev) => [...prev, { q: current, ok: false, assisted: usedHint }]);
        if (!isRetryPass && onRecordSrs) {
          onRecordSrs(current.srsItem, { correct: false, assisted: usedHint });
        }
      }
    } else {
      const userKana = normalizeReadingInput(trimmed);
      const targetKana = normalizeReadingInput(current.answer);
      if (userKana === targetKana) {
        setFeedback({ status: 'ok', message: usedHint ? 'Đúng (có dùng gợi ý)' : 'Chính xác!' });
        setResults((prev) => [...prev, { q: current, ok: true, assisted: usedHint }]);
        if (!isRetryPass && onRecordSrs) {
          onRecordSrs(current.srsItem, { correct: true, assisted: usedHint });
        }
      } else {
        setFeedback({
          status: 'wrong',
          message: `Chưa đúng (bạn gõ: ${userKana || trimmed}). Đáp án là "${current.answer}" (${current.romaji}).`,
        });
        setResults((prev) => [...prev, { q: current, ok: false, assisted: usedHint }]);
        if (!isRetryPass && onRecordSrs) {
          onRecordSrs(current.srsItem, { correct: false, assisted: usedHint });
        }
      }
    }
  };

  const handleReveal = () => {
    if (!current || feedback) return;
    setFeedback({
      status: 'revealed',
      message: `Đáp án: ${current.answer}${current.romaji ? ` (${current.romaji})` : ''}`,
    });
    setResults((prev) => [...prev, { q: current, ok: false, assisted: true }]);
    if (!isRetryPass && onRecordSrs) {
      onRecordSrs(current.srsItem, { correct: false, assisted: true });
    }
  };

  const handleNext = () => {
    if (feedback?.status === 'alt') {
      setFeedback(null);
      setInput('');
      return;
    }
    setFeedback(null);
    setInput('');
    setUsedHint(false);
    setIdx((i) => i + 1);
  };

  const handleRetryMissed = () => {
    if (!missedQuestions.length) return;
    setQueue(missedQuestions);
    setIdx(0);
    setInput('');
    setUsedHint(false);
    setFeedback(null);
    setResults([]);
    setIsRetryPass(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-lg p-5 sm:p-6 relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
              {title} {isRetryPass ? '· Luyện lại' : ''}
            </h3>
            {!isDone && (
              <p className="text-xs text-[var(--kb-muted)]">
                Câu {idx + 1} / {queue.length} · {current.kind === 'hv' ? 'Âm Hán Việt' : 'Cách đọc từ'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)] text-[var(--kb-muted)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden mb-5">
          <div
            className="h-full bg-[var(--kb-green)] transition-all duration-300"
            style={{ width: `${Math.min(100, ((isDone ? queue.length : idx) / queue.length) * 100)}%` }}
          />
        </div>

        {!isDone ? (
          <div>
            <p className="text-sm font-medium text-[var(--kb-muted)] mb-3">{current.prompt}</p>

            {/* Prompt Box */}
            <div className="p-5 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-center mb-4">
              {current.kind === 'hv' ? (
                <div className="kb-kanji-font text-6xl text-[var(--kb-text)] leading-none py-2">
                  {current.kanjiObj.k}
                </div>
              ) : (
                <>
                  <div className="kb-kanji-font text-3xl font-bold text-[var(--kb-text)] mb-2">
                    {current.wordObj.w}
                  </div>
                  <div className="kb-jp-sans text-base text-[var(--kb-muted)]">
                    {current.wordObj.jp}
                  </div>
                </>
              )}
            </div>

            {/* Hint callout */}
            {usedHint && !feedback && (
              <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-[var(--kb-hint-bg)] text-sm text-[var(--kb-hint-text)] flex items-center gap-2">
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>{current.hint}</span>
              </div>
            )}

            {/* Input Form */}
            <form onSubmit={handleCheck} className="space-y-3">
              <input
                ref={inputRef}
                type="text"
                value={input}
                disabled={Boolean(feedback && feedback.status !== 'alt')}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  current.kind === 'hv'
                    ? 'Nhập âm Hán Việt (có dấu hoặc không dấu)...'
                    : 'Nhập Hiragana hoặc Romaji (vd: nichiyoubi)...'
                }
                className="w-full px-4 py-3 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-[var(--kb-text)] text-base focus:outline-none focus:ring-2 focus:ring-[var(--kb-green)]"
              />

              {!feedback ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUsedHint(true)}
                      className="kb-btn-outline px-3 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
                    >
                      <Lightbulb className="w-4 h-4" />
                      <span>Gợi ý</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReveal}
                      className="kb-btn-outline px-3 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Xem đáp án</span>
                    </button>
                  </div>
                  <button type="submit" className="kb-btn-primary px-5 py-2 text-sm">
                    Kiểm tra
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`p-4 rounded-xl border text-sm ${
                      feedback.status === 'ok'
                        ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)]'
                        : feedback.status === 'alt'
                        ? 'bg-[var(--kb-warn-bg)] border-amber-400 text-[var(--kb-warn-text)]'
                        : 'bg-[var(--kb-err-bg)] border-rose-300 text-[var(--kb-err-text)]'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-2 mb-1">
                      {feedback.status === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <AlertCircle className="w-4 h-4" />
                      )}
                      <span>{feedback.message}</span>
                    </div>
                    {current.kind === 'hv' ? (
                      <div className="text-xs opacity-90 space-y-0.5 mt-1">
                        <div>
                          <b>{current.kanjiObj.k}</b> · {current.kanjiObj.hv} — {current.kanjiObj.vi}
                        </div>
                        {current.kanjiObj.story && <div>Gợi nhớ: {current.kanjiObj.story}</div>}
                      </div>
                    ) : (
                      <div className="text-xs opacity-90 space-y-0.5 mt-1">
                        <div>
                          <b>{current.wordObj.w}</b> ({current.wordObj.kana} · {current.romaji}) —{' '}
                          {current.wordObj.vi}
                        </div>
                        <div>{current.wordObj.vn}</div>
                      </div>
                    )}
                    {!isRetryPass && feedback.status !== 'alt' && (
                      <div className="text-[11px] opacity-80 mt-2 pt-1.5 border-t border-current/15">
                        {feedback.status === 'ok' && !usedHint
                          ? 'Đã cập nhật lịch ôn SRS (+2 XP nếu mục mới trong ngày).'
                          : 'Đã xếp lịch ôn lại sau 10 phút để củng cố.'}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="kb-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5"
                    >
                      <span>{feedback.status === 'alt' ? 'Thử lại' : idx + 1 >= queue.length ? 'Xem kết quả' : 'Câu tiếp'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        ) : (
          /* Summary */
          <div className="text-center py-3 space-y-4">
            <div className="w-16 h-16 rounded-full bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center mx-auto text-2xl font-bold">
              {results.filter((r) => r.ok && !r.assisted).length}/{results.length}
            </div>
            <div>
              <h4 className="kb-serif text-xl font-bold text-[var(--kb-text)]">
                Hoàn thành lượt Gõ để nhớ!
              </h4>
              <p className="text-sm text-[var(--kb-muted)] mt-1">
                Tự trả lời đúng không cần gợi ý:{' '}
                <b>{results.filter((r) => r.ok && !r.assisted).length}</b> / {results.length} câu.
                {isRetryPass && ' (Lượt luyện lại không thay đổi lịch SRS.)'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {missedQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={handleRetryMissed}
                  className="kb-btn-outline px-4 py-2 text-sm inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Luyện lại câu chưa nhớ ({missedQuestions.length})</span>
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
