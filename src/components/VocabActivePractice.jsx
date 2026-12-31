import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Volume2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RotateCcw,
  Lightbulb,
  Eye,
  ArrowLeftRight,
  Sparkles,
  Headphones,
  Keyboard,
  ListChecks,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  normalizeReadingInput,
  hiraganaToRomaji,
  shuffleArr,
} from './kanji-bloom/kanjiBloomStore';

function buildMcqRound(sourceWords, allPoolWords, count, direction) {
  if (!sourceWords || sourceWords.length === 0) return [];
  const pool = allPoolWords && allPoolWords.length >= 4 ? allPoolWords : sourceWords;
  const limit = count === 'all' ? sourceWords.length : Math.min(Number(count) || 10, sourceWords.length);
  const picked = shuffleArr(sourceWords).slice(0, limit);

  return picked.map((word) => {
    const isJpToVi = direction === 'jp-vi';
    const correctVal = isJpToVi ? word.meaning_vi : word.word_jp;
    const used = new Set([correctVal]);
    const distractors = [];

    for (const cand of shuffleArr(pool)) {
      if (cand.id === word.id) continue;
      const val = isJpToVi ? cand.meaning_vi : cand.word_jp;
      if (val && !used.has(val)) {
        used.add(val);
        distractors.push({
          value: val,
          sub: isJpToVi ? null : cand.reading && cand.reading !== cand.word_jp ? cand.reading : null,
        });
        if (distractors.length === 3) break;
      }
    }

    const options = shuffleArr([
      {
        value: correctVal,
        sub: isJpToVi ? null : word.reading && word.reading !== word.word_jp ? word.reading : null,
        isCorrect: true,
      },
      ...distractors.map((d) => ({ ...d, isCorrect: false })),
    ]);

    return {
      word,
      options,
      answer: correctVal,
    };
  });
}

function buildTypingRound(sourceWords, count) {
  if (!sourceWords || sourceWords.length === 0) return [];
  const limit = count === 'all' ? sourceWords.length : Math.min(Number(count) || 10, sourceWords.length);
  return shuffleArr(sourceWords).slice(0, limit);
}

export default function VocabActivePractice({
  mode, // 'quiz' | 'listen' | 'typing'
  words,
  allPoolWords,
  showFurigana,
  speech,
  speed,
  onRecordResult, // (wordId, { correct, assisted, mode }) => xpGained
  onBackToFlashcard,
}) {
  const [batchSize, setBatchSize] = useState(10); // 10 | 20 | 'all'
  const [quizDirection, setQuizDirection] = useState('jp-vi'); // 'jp-vi' | 'vi-jp'

  const effectiveDirection = mode === 'listen' ? 'jp-vi' : quizDirection;

  const [questions, setQuestions] = useState(() =>
    mode === 'typing'
      ? buildTypingRound(words, 10)
      : buildMcqRound(words, allPoolWords, 10, mode === 'listen' ? 'jp-vi' : 'jp-vi')
  );
  const [idx, setIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [typingInput, setTypingInput] = useState('');
  const [typingFeedback, setTypingFeedback] = useState(null); // null | { ok, assisted, message }
  const [usedHint, setUsedHint] = useState(false);
  const [results, setResults] = useState([]); // [{ word, qObj, ok, assisted }]
  const [xpEarnedTotal, setXpEarnedTotal] = useState(0);

  const inputRef = useRef(null);

  const startFreshRound = useCallback(
    (nextSize = batchSize, nextDir = effectiveDirection, customSubset = null) => {
      const targetWords = customSubset || words;
      const nextQs =
        mode === 'typing'
          ? buildTypingRound(targetWords, customSubset ? 'all' : nextSize)
          : buildMcqRound(targetWords, allPoolWords, customSubset ? 'all' : nextSize, nextDir);
      setQuestions(nextQs);
      setIdx(0);
      setSelectedOpt(null);
      setTypingInput('');
      setTypingFeedback(null);
      setUsedHint(false);
      setResults([]);
      setXpEarnedTotal(0);
    },
    [batchSize, effectiveDirection, words, allPoolWords, mode]
  );

  const isDone = questions.length > 0 && idx >= questions.length;
  const currentEntry = !isDone ? questions[idx] : null;
  const currentWord = mode === 'typing' ? currentEntry : currentEntry?.word;

  // Auto-play audio in Listening mode & focus input in Typing mode
  useEffect(() => {
    if (isDone || !currentWord) return;
    if (mode === 'listen' && selectedOpt === null) {
      speech.speak(currentWord.reading || currentWord.word_jp, speed);
    }
    if (mode === 'typing' && !typingFeedback && inputRef.current) {
      inputRef.current.focus();
    }
  }, [mode, idx, isDone, currentWord, selectedOpt, typingFeedback, speech, speed]);

  const handlePickOption = useCallback(
    (opt) => {
      if (!currentEntry || selectedOpt !== null) return;
      setSelectedOpt(opt.value);
      const ok = Boolean(opt.isCorrect);
      const gained = onRecordResult?.(currentEntry.word.id, {
        correct: ok,
        assisted: false,
        mode,
        direction: effectiveDirection,
      }) || 0;
      setXpEarnedTotal((x) => x + gained);
      setResults((prev) => [...prev, { word: currentEntry.word, qObj: currentEntry, ok, assisted: false }]);

      if (mode === 'quiz' && effectiveDirection === 'vi-jp') {
        speech.speak(currentEntry.word.reading || currentEntry.word.word_jp, speed);
      }
    },
    [currentEntry, selectedOpt, onRecordResult, mode, effectiveDirection, speech, speed]
  );

  const handleCheckTyping = (e) => {
    e?.preventDefault();
    if (!currentWord || typingFeedback) return;
    const raw = typingInput.trim();
    if (!raw) return;

    const targetReading = currentWord.reading || currentWord.word_jp;
    const normUser = normalizeReadingInput(raw);
    const normTarget = normalizeReadingInput(targetReading);
    const normWordJp = normalizeReadingInput(currentWord.word_jp);
    const exactMatch =
      raw === currentWord.word_jp ||
      raw === targetReading ||
      (normUser && (normUser === normTarget || normUser === normWordJp));

    speech.speak(targetReading, speed);

    const gained =
      onRecordResult?.(currentWord.id, {
        correct: exactMatch,
        assisted: usedHint,
        mode: 'typing',
        direction: 'vi-jp',
      }) || 0;
    setXpEarnedTotal((x) => x + gained);

    setTypingFeedback({
      ok: exactMatch,
      assisted: usedHint,
      message: exactMatch
        ? usedHint
          ? 'Chính xác (có dùng gợi ý — sẽ nhắc ôn lại sau 10 phút)'
          : 'Chính xác tuyệt đối!'
        : `Chưa khớp · Đáp án: ${currentWord.word_jp}${
            currentWord.reading && currentWord.reading !== currentWord.word_jp
              ? ` (${currentWord.reading})`
              : ''
          }`,
    });
    setResults((prev) => [
      ...prev,
      { word: currentWord, qObj: currentWord, ok: exactMatch, assisted: usedHint },
    ]);
  };

  const handleRevealTyping = () => {
    if (!currentWord || typingFeedback) return;
    const targetReading = currentWord.reading || currentWord.word_jp;
    speech.speak(targetReading, speed);
    onRecordResult?.(currentWord.id, {
      correct: false,
      assisted: true,
      mode: 'typing',
      direction: 'vi-jp',
    });
    setTypingFeedback({
      ok: false,
      assisted: true,
      message: `Đáp án: ${currentWord.word_jp}${
        currentWord.reading && currentWord.reading !== currentWord.word_jp
          ? ` (${currentWord.reading} · ${hiraganaToRomaji(currentWord.reading)})`
          : ''
      }`,
    });
    setResults((prev) => [
      ...prev,
      { word: currentWord, qObj: currentWord, ok: false, assisted: true },
    ]);
  };

  const handleAdvance = useCallback(() => {
    const nextIdx = idx + 1;
    if (nextIdx >= questions.length) {
      const allOk = results.length === questions.length && results.every((r) => r.ok && !r.assisted);
      if (allOk && questions.length >= 3) {
        confetti({ particleCount: 80, spread: 68, origin: { y: 0.6 } });
      }
    }
    setSelectedOpt(null);
    setTypingInput('');
    setTypingFeedback(null);
    setUsedHint(false);
    setIdx(nextIdx);
  }, [idx, questions.length, results]);

  // Keyboard shortcuts for MCQ & Listening modes (1..4 to answer, Enter/ArrowRight for next, S to speak)
  const kbRef = useRef(null);
  useEffect(() => {
    kbRef.current = {
      mode,
      isDone,
      currentEntry,
      currentWord,
      selectedOpt,
      typingFeedback,
      handlePickOption,
      handleAdvance,
      speech,
      speed,
    };
  });

  useEffect(() => {
    const onKey = (e) => {
      const ctx = kbRef.current;
      if (!ctx || ctx.isDone) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        if (e.key === 'Enter' && ctx.mode === 'typing' && ctx.typingFeedback) {
          e.preventDefault();
          ctx.handleAdvance();
        }
        return;
      }

      if (ctx.mode !== 'typing' && ctx.currentEntry) {
        if (['1', '2', '3', '4'].includes(e.key) && ctx.selectedOpt === null) {
          const opt = ctx.currentEntry.options[Number(e.key) - 1];
          if (opt) {
            e.preventDefault();
            ctx.handlePickOption(opt);
          }
          return;
        }
        if ((e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') && ctx.selectedOpt !== null) {
          e.preventDefault();
          ctx.handleAdvance();
          return;
        }
      }

      if (ctx.mode === 'typing' && ctx.typingFeedback && (e.key === 'Enter' || e.key === 'ArrowRight')) {
        e.preventDefault();
        ctx.handleAdvance();
        return;
      }

      if (e.key.toLowerCase() === 's' && ctx.currentWord) {
        e.preventDefault();
        ctx.speech.speak(ctx.currentWord.reading || ctx.currentWord.word_jp, ctx.speed);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!words || words.length === 0) {
    return (
      <div className="jpd-card p-8 text-center space-y-3">
        <AlertCircle className="w-10 h-10 text-[var(--kb-coral)] mx-auto" />
        <p className="text-sm font-bold text-[var(--kb-text)]">
          Chưa có từ vựng trong bộ lọc hiện tại để luyện tập.
        </p>
        <button
          type="button"
          onClick={onBackToFlashcard}
          className="jpd-btn-primary px-4 py-2 text-xs"
        >
          Quay về Thẻ lật
        </button>
      </div>
    );
  }

  const modeMeta =
    mode === 'listen'
      ? { title: 'Nghe & Chọn nghĩa', Icon: Headphones, sub: 'Nghe phát âm tiếng Nhật và chọn đáp án đúng' }
      : mode === 'typing'
        ? { title: 'Gõ từ để nhớ', Icon: Keyboard, sub: 'Chấp nhận cả Romaji (vd: shiai), Hiragana hoặc chữ Hán' }
        : { title: 'Trắc nghiệm nhanh', Icon: ListChecks, sub: 'Phím tắt 1–4 để chọn đáp án · Enter qua câu tiếp' };
  const ModeIcon = modeMeta.Icon;

  const missedWords = results.filter((r) => !r.ok || r.assisted).map((r) => r.word);
  const cleanCorrectCount = results.filter((r) => r.ok && !r.assisted).length;

  return (
    <div className="jpd-card p-5 sm:p-7 space-y-5 animate-fadeIn">
      {/* Mode Configuration Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--kb-border)]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center shrink-0">
            <ModeIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="jpd-serif text-base sm:text-lg font-bold text-[var(--kb-text)] leading-tight">
              {modeMeta.title}
            </h2>
            <p className="text-[11px] text-[var(--kb-muted)]">{modeMeta.sub}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {mode === 'quiz' && (
            <div className="flex items-center p-0.5 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border)]">
              <button
                type="button"
                onClick={() => {
                  if (quizDirection === 'jp-vi') return;
                  setQuizDirection('jp-vi');
                  startFreshRound(batchSize, 'jp-vi');
                }}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  quizDirection === 'jp-vi'
                    ? 'bg-[var(--kb-green)] text-white'
                    : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]'
                }`}
              >
                Nhật → Việt
              </button>
              <button
                type="button"
                onClick={() => {
                  if (quizDirection === 'vi-jp') return;
                  setQuizDirection('vi-jp');
                  startFreshRound(batchSize, 'vi-jp');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-all ${
                  quizDirection === 'vi-jp'
                    ? 'bg-[var(--kb-green)] text-white'
                    : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]'
                }`}
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Việt → Nhật</span>
              </button>
            </div>
          )}

          <div className="flex items-center p-0.5 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border)]">
            {[
              { id: 10, label: '10 câu' },
              { id: 20, label: '20 câu' },
              { id: 'all', label: `Tất cả (${words.length})` },
            ].map((b) => (
              <button
                key={String(b.id)}
                type="button"
                onClick={() => {
                  setBatchSize(b.id);
                  startFreshRound(b.id, effectiveDirection);
                }}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  batchSize === b.id
                    ? 'bg-[var(--kb-surface)] text-[var(--kb-green)] font-bold shadow-2xs border border-[var(--kb-border)]'
                    : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Progress Strip */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[var(--kb-muted)]">
          <span>
            {isDone ? 'Hoàn thành lượt luyện' : `Câu ${idx + 1} / ${questions.length}`}
          </span>
          <span className="font-semibold text-[var(--kb-green)]">
            Đúng: {cleanCorrectCount}
            {xpEarnedTotal > 0 ? ` · +${xpEarnedTotal} XP` : ''}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden">
          <div
            className="h-full bg-[var(--kb-green)] transition-all duration-300"
            style={{
              width: `${questions.length ? Math.min(100, ((isDone ? questions.length : idx) / questions.length) * 100) : 0}%`,
            }}
          />
        </div>
      </div>

      {/* RESULTS SUMMARY */}
      {isDone ? (
        <div className="py-4 text-center space-y-5">
          <div className="w-20 h-20 rounded-full bg-[var(--kb-green-soft)] text-[var(--kb-green)] border border-[var(--kb-ok-border)]/30 flex items-center justify-center mx-auto jpd-serif text-2xl font-bold">
            {cleanCorrectCount}/{questions.length}
          </div>

          <div className="space-y-1">
            <h3 className="jpd-serif text-xl sm:text-2xl font-bold text-[var(--kb-text)]">
              {missedWords.length === 0 ? 'Tuyệt vời! Bạn nhớ chính xác 100%' : 'Hoàn thành lượt ôn chủ động'}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--kb-muted)] max-w-md mx-auto">
              Trả lời đúng không cần trợ giúp <b>{cleanCorrectCount}</b> / {questions.length} từ
              {xpEarnedTotal > 0 ? ` (đã cộng +${xpEarnedTotal} XP vào chuỗi ngày học)` : ''}. Các từ sai đã được xếp lịch ôn lại sau 10 phút.
            </p>
          </div>

          {missedWords.length > 0 && (
            <div className="max-w-xl mx-auto text-left border border-[var(--kb-border)] rounded-2xl bg-[var(--kb-tile-bg)] divide-y divide-[var(--kb-border)] max-h-56 overflow-y-auto">
              {missedWords.map((w) => (
                <div key={w.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="jpd-kanji text-base font-bold text-[var(--kb-text)]">
                        {w.word_jp}
                      </span>
                      {w.reading && w.reading !== w.word_jp && (
                        <span className="text-[var(--kb-green)] font-medium">({w.reading})</span>
                      )}
                    </div>
                    <p className="text-[var(--kb-muted)] truncate">{w.meaning_vi}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speech.speak(w.reading || w.word_jp, speed)}
                    className="jpd-btn-outline p-1.5 shrink-0"
                    title="Nghe phát âm"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {missedWords.length > 0 && (
              <button
                type="button"
                onClick={() => startFreshRound(missedWords.length, effectiveDirection, missedWords)}
                className="jpd-btn-primary px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Luyện lại {missedWords.length} từ chưa chắc</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startFreshRound(batchSize, effectiveDirection)}
              className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4 text-[var(--kb-coral)]" />
              <span>Tạo đề mới</span>
            </button>
            <button
              type="button"
              onClick={onBackToFlashcard}
              className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm"
            >
              Về Thẻ lật
            </button>
          </div>
        </div>
      ) : mode === 'typing' && currentWord ? (
        /* ==================== TYPING RECALL MODE ==================== */
        <div className="space-y-4">
          <div className="p-6 sm:p-8 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-center space-y-2.5">
            <div className="flex items-center justify-center gap-2">
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
                Bài {currentWord.lesson}
              </span>
              {currentWord.han_viet && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-lg bg-[var(--kb-peach)] text-[var(--kb-hint-text)]">
                  Âm Hán: {currentWord.han_viet}
                </span>
              )}
            </div>
            <h3 className="jpd-serif text-2xl sm:text-3xl font-bold text-[var(--kb-text)]">
              {currentWord.meaning_vi}
            </h3>
            <p className="text-xs text-[var(--kb-muted)]">
              Nhập từ tiếng Nhật tương ứng bằng <b>Romaji</b>, <b>Hiragana</b> hoặc <b>Kanji</b>
            </p>
          </div>

          {usedHint && !typingFeedback && (
            <div className="px-4 py-2.5 rounded-xl bg-[var(--kb-hint-bg)] text-xs sm:text-sm text-[var(--kb-hint-text)] flex items-center gap-2">
              <Lightbulb className="w-4 h-4 shrink-0" />
              <span>
                Gợi ý: Bắt đầu bằng <b>&ldquo;{(currentWord.reading || currentWord.word_jp).slice(0, 1)}&rdquo;</b>{' '}
                ({hiraganaToRomaji(currentWord.reading || currentWord.word_jp).slice(0, 2)}…) · Độ dài{' '}
                {(currentWord.reading || currentWord.word_jp).length} ký tự Kana
              </span>
            </div>
          )}

          <form onSubmit={handleCheckTyping} className="flex flex-col sm:flex-row gap-2.5">
            <input
              ref={inputRef}
              type="text"
              disabled={Boolean(typingFeedback)}
              value={typingInput}
              onChange={(e) => setTypingInput(e.target.value)}
              placeholder="Gõ ví dụ: shiai hoặc しあい..."
              className="flex-1 px-4 py-3 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-base font-japanese text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] focus:outline-none focus:border-[var(--kb-green)]"
            />
            {!typingFeedback && (
              <button
                type="submit"
                disabled={!typingInput.trim()}
                className="jpd-btn-primary px-6 py-3 text-sm shrink-0"
              >
                Kiểm tra
              </button>
            )}
          </form>

          {!typingFeedback ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setUsedHint(true)}
                className="jpd-btn-outline px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Gợi ý chữ đầu</span>
              </button>
              <button
                type="button"
                onClick={() => speech.speak(currentWord.reading || currentWord.word_jp, speed)}
                className="jpd-btn-outline px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Nghe gợi ý</span>
              </button>
              <button
                type="button"
                onClick={handleRevealTyping}
                className="jpd-btn-outline px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Xem đáp án</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div
                className={`p-4 rounded-xl border text-sm ${
                  typingFeedback.ok
                    ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)]'
                    : 'bg-[var(--kb-err-bg)] border-[#d9847b] text-[var(--kb-err-text)]'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {typingFeedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{typingFeedback.message}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-2.5 text-[var(--kb-text)]">
                  <span className="jpd-kanji text-2xl font-bold">{currentWord.word_jp}</span>
                  {currentWord.reading && (
                    <span className="text-sm font-semibold text-[var(--kb-green)]">
                      {currentWord.reading} ({hiraganaToRomaji(currentWord.reading)})
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => speech.speak(currentWord.reading || currentWord.word_jp, speed)}
                    className="jpd-btn-outline px-2.5 py-1 text-xs inline-flex items-center gap-1 ml-auto"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Nghe lại</span>
                  </button>
                </div>
                {currentWord.example_jp && (
                  <p className="text-xs text-[var(--kb-muted)] mt-2 pt-2 border-t border-black/10 dark:border-white/10 font-japanese">
                    Ví dụ: {currentWord.example_jp} {currentWord.example_vi ? `— ${currentWord.example_vi}` : ''}
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAdvance}
                  className="jpd-btn-primary px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <span>{idx + 1 >= questions.length ? 'Xem kết quả' : 'Từ tiếp theo'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : currentEntry ? (
        /* ==================== 4-CHOICE QUIZ & LISTENING QUIZ ==================== */
        <div className="space-y-4">
          <div className="p-6 sm:p-8 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-center space-y-3">
            <div className="flex items-center justify-center gap-2">
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
                Bài {currentEntry.word.lesson}
              </span>
              {currentEntry.word.topic && (
                <span className="text-[11px] text-[var(--kb-muted)]">{currentEntry.word.topic}</span>
              )}
            </div>

            {mode === 'listen' ? (
              <div className="py-2 space-y-3">
                <div className="flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      speech.speak(currentEntry.word.reading || currentEntry.word.word_jp, speed)
                    }
                    className="jpd-btn-primary px-5 py-3 text-sm inline-flex items-center gap-2 shadow-sm"
                  >
                    <Volume2 className="w-5 h-5" />
                    <span>Nghe phát âm ({speed}x)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      speech.speak(currentEntry.word.reading || currentEntry.word.word_jp, 0.75)
                    }
                    className="jpd-btn-outline px-3.5 py-3 text-xs font-bold"
                    title="Nghe chậm 0.75x"
                  >
                    0.75x Chậm
                  </button>
                </div>

                {selectedOpt !== null ? (
                  <div className="pt-1 animate-fadeIn">
                    <div className="jpd-kanji text-3xl font-bold text-[var(--kb-text)]">
                      {currentEntry.word.word_jp}
                    </div>
                    {currentEntry.word.reading &&
                      currentEntry.word.reading !== currentEntry.word.word_jp && (
                        <p className="text-sm font-semibold text-[var(--kb-green)] mt-0.5">
                          {currentEntry.word.reading}
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--kb-muted)]">
                    Bấm nút loa hoặc phím <b>S</b> để nghe lại và chọn nghĩa đúng bên dưới
                  </p>
                )}
              </div>
            ) : effectiveDirection === 'jp-vi' ? (
              <div className="space-y-1.5">
                {showFurigana &&
                  currentEntry.word.reading &&
                  currentEntry.word.reading !== currentEntry.word.word_jp && (
                    <p className="text-sm font-semibold text-[var(--kb-green)] font-japanese">
                      {currentEntry.word.reading}
                    </p>
                  )}
                <div className="jpd-kanji text-3xl sm:text-5xl font-bold text-[var(--kb-text)] py-1">
                  {currentEntry.word.word_jp}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    speech.speak(currentEntry.word.reading || currentEntry.word.word_jp, speed)
                  }
                  className="jpd-btn-outline px-3 py-1 text-xs inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Phát âm (Phím S)</span>
                </button>
              </div>
            ) : (
              <div className="space-y-1.5 py-2">
                {currentEntry.word.han_viet && (
                  <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-[var(--kb-peach)] text-[var(--kb-hint-text)]">
                    Âm Hán: {currentEntry.word.han_viet}
                  </span>
                )}
                <div className="jpd-serif text-2xl sm:text-3xl font-bold text-[var(--kb-text)]">
                  {currentEntry.word.meaning_vi}
                </div>
              </div>
            )}
          </div>

          {/* 4 Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {currentEntry.options.map((opt, oi) => {
              const answered = selectedOpt !== null;
              let cls =
                'bg-[var(--kb-surface)] border-[var(--kb-border-strong)] hover:border-[var(--kb-green)] hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)]';
              if (answered) {
                if (opt.isCorrect) {
                  cls =
                    'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] font-bold';
                } else if (opt.value === selectedOpt) {
                  cls = 'bg-[var(--kb-err-bg)] border-[#d9847b] text-[var(--kb-err-text)]';
                } else {
                  cls = 'bg-[var(--kb-surface)] border-[var(--kb-border)] opacity-55';
                }
              }

              return (
                <button
                  key={oi}
                  type="button"
                  disabled={answered}
                  onClick={() => handlePickOption(opt)}
                  className={`px-4 py-3.5 rounded-xl border text-left transition-all flex items-center gap-3 ${cls}`}
                >
                  <span className="w-6 h-6 rounded-lg bg-black/5 dark:bg-white/10 text-xs font-bold flex items-center justify-center shrink-0">
                    {oi + 1}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={
                        effectiveDirection === 'vi-jp' && mode !== 'listen'
                          ? 'jpd-kanji text-xl font-bold'
                          : 'text-sm sm:text-base font-medium'
                      }
                    >
                      {opt.value}
                    </div>
                    {(answered || showFurigana) && opt.sub && (
                      <div className="text-xs opacity-80 font-japanese">{opt.sub}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedOpt !== null && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 animate-fadeIn">
              <div className="text-xs text-[var(--kb-muted)] space-y-0.5 min-w-0">
                <div>
                  <b className="text-[var(--kb-text)] font-japanese">{currentEntry.word.word_jp}</b>
                  {currentEntry.word.reading &&
                  currentEntry.word.reading !== currentEntry.word.word_jp
                    ? ` (${currentEntry.word.reading})`
                    : ''}
                  {currentEntry.word.han_viet ? ` · [${currentEntry.word.han_viet}]` : ''} —{' '}
                  {currentEntry.word.meaning_vi}
                </div>
                {currentEntry.word.example_jp && (
                  <div className="font-japanese truncate">
                    VD: {currentEntry.word.example_jp}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleAdvance}
                className="jpd-btn-primary px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5 shrink-0 ml-auto"
              >
                <span>{idx + 1 >= questions.length ? 'Xem kết quả' : 'Câu tiếp'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
