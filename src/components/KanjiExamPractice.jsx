import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  RotateCcw,
  Volume2,
  Search,
  X,
  Trophy,
  BookOpen,
  ClipboardList,
  AlertCircle,
  HelpCircle,
  History,
  Trash2,
} from 'lucide-react';
import confetti from 'canvas-confetti';

function hashWithSeed(str, seed) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sortWithSeed(list, seed, getKey) {
  return [...list].sort((a, b) => hashWithSeed(String(getKey(a)), seed) - hashWithSeed(String(getKey(b)), seed));
}

function loadPersistedExamState(storageKey) {
  const defaults = {
    answers: {},
    selectedSection: 'all',
    currentIdx: 0,
    shuffleSeed: null,
    onlyWrong: false,
    mode: 'quiz',
    history: [],
  };
  if (!storageKey) return defaults;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    // Backward compatibility: older format stored flat { "1": "A", ... }
    if (!('answers' in parsed)) {
      return { ...defaults, answers: parsed };
    }
    return {
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      selectedSection: typeof parsed.selectedSection === 'string' ? parsed.selectedSection : 'all',
      currentIdx: Number.isInteger(parsed.currentIdx) && parsed.currentIdx >= 0 ? parsed.currentIdx : 0,
      shuffleSeed: typeof parsed.shuffleSeed === 'number' ? parsed.shuffleSeed : null,
      onlyWrong: Boolean(parsed.onlyWrong),
      mode: ['quiz', 'answer-key', 'history'].includes(parsed.mode) ? parsed.mode : 'quiz',
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return defaults;
  }
}

function formatDateTime(iso) {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function renderSentenceWithUnderline(q) {
  const { sentence = '', targetStart, targetEnd } = q;
  if (
    typeof targetStart !== 'number' ||
    typeof targetEnd !== 'number' ||
    targetStart < 0 ||
    targetEnd > sentence.length ||
    targetStart >= targetEnd
  ) {
    return <span>{sentence}</span>;
  }
  return (
    <>
      <span>{sentence.slice(0, targetStart)}</span>
      <span className="inline-block px-1 mx-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-black underline decoration-2 decoration-rose-500 underline-offset-4">
        {sentence.slice(targetStart, targetEnd)}
      </span>
      <span>{sentence.slice(targetEnd)}</span>
    </>
  );
}

function renderPassageParagraph(paragraph, activeQuestionId) {
  const parts = paragraph.split(/(\(\d+\)\s*[^\s、。]+)/g);
  return parts.map((part, idx) => {
    const match = part.match(/^\((\d+)\)\s*(.+)$/);
    if (!match) {
      return <span key={idx}>{part}</span>;
    }
    const qNum = Number(match[1]);
    const word = match[2];
    const isActive = qNum === activeQuestionId;
    return (
      <span
        key={idx}
        className={`inline-flex items-baseline gap-1 px-1.5 py-0.5 mx-0.5 rounded-lg transition-all ${
          isActive
            ? 'bg-rose-100 dark:bg-rose-900/70 text-rose-800 dark:text-rose-200 ring-2 ring-rose-400 dark:ring-rose-500 font-black'
            : 'bg-amber-50 dark:bg-amber-950/50 text-slate-900 dark:text-slate-100 font-bold'
        }`}
      >
        <span className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400">({qNum})</span>
        <span className="underline decoration-2 decoration-rose-500/80 underline-offset-4">{word}</span>
      </span>
    );
  });
}

export default function KanjiExamPractice({ examData, storageKey, speech, speed = 1 }) {
  const sections = useMemo(() => examData?.sections || [], [examData]);
  const passagesById = useMemo(() => {
    const map = {};
    (examData?.passages || []).forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [examData]);
  const allQuestions = useMemo(() => examData?.questions || [], [examData]);

  const initialState = useMemo(() => loadPersistedExamState(storageKey), [storageKey]);

  const [mode, setMode] = useState(initialState.mode);
  const [selectedSection, setSelectedSection] = useState(initialState.selectedSection);
  const [onlyWrong, setOnlyWrong] = useState(initialState.onlyWrong);
  const [shuffleSeed, setShuffleSeed] = useState(initialState.shuffleSeed);
  const [currentIdx, setCurrentIdx] = useState(initialState.currentIdx);
  const [answers, setAnswers] = useState(initialState.answers);
  const [history, setHistory] = useState(initialState.history);
  const [searchQuery, setSearchQuery] = useState('');

  // Tự động lưu toàn bộ trạng thái & lịch sử làm bài (KHÔNG tự reset)
  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          answers,
          selectedSection,
          currentIdx,
          shuffleSeed,
          onlyWrong,
          mode,
          history,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [storageKey, answers, selectedSection, currentIdx, shuffleSeed, onlyWrong, mode, history]);

  const sectionQuestions = useMemo(() => {
    if (selectedSection === 'all') return allQuestions;
    return allQuestions.filter((q) => q.sectionId === selectedSection);
  }, [allQuestions, selectedSection]);

  const stats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    sectionQuestions.forEach((q) => {
      const picked = answers[q.id];
      if (!picked) return;
      if (picked === q.answer) correct++;
      else wrong++;
    });
    return {
      total: sectionQuestions.length,
      answered: correct + wrong,
      correct,
      wrong,
    };
  }, [sectionQuestions, answers]);

  const activeQuestions = useMemo(() => {
    let list = sectionQuestions;
    if (onlyWrong) {
      list = list.filter((q) => answers[q.id] && answers[q.id] !== q.answer);
    }
    if (shuffleSeed !== null) {
      return sortWithSeed(list, shuffleSeed, (q) => q.id);
    }
    return list;
  }, [sectionQuestions, onlyWrong, answers, shuffleSeed]);

  const safeIdx = activeQuestions.length === 0 ? 0 : Math.min(currentIdx, activeQuestions.length - 1);
  const currentQ = activeQuestions[safeIdx] || null;
  const currentPicked = currentQ ? answers[currentQ.id] : null;
  const currentPassage = currentQ?.passageId ? passagesById[currentQ.passageId] : null;

  const answerKeyFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sectionQuestions;
    return sectionQuestions.filter(
      (item) =>
        String(item.id).includes(q) ||
        item.sentence.toLowerCase().includes(q) ||
        item.target.toLowerCase().includes(q) ||
        item.answerText.toLowerCase().includes(q) ||
        item.options.some((o) => o.text.toLowerCase().includes(q))
    );
  }, [sectionQuestions, searchQuery]);

  const handleSelectSection = (secId) => {
    setSelectedSection(secId);
    setOnlyWrong(false);
    setCurrentIdx(0);
  };

  const handlePickOption = useCallback(
    (label) => {
      if (!currentQ || answers[currentQ.id]) return;
      const nextAnswers = { ...answers, [currentQ.id]: label };
      setAnswers(nextAnswers);

      // Ghi nhận vào lịch sử khi hoàn thành 100% câu hỏi trong phạm vi đang làm
      const answeredAfter = sectionQuestions.filter((q) => Boolean(nextAnswers[q.id])).length;
      if (answeredAfter === sectionQuestions.length && sectionQuestions.length > 0) {
        const correctAfter = sectionQuestions.filter((q) => nextAnswers[q.id] === q.answer).length;
        const scopeTitle =
          selectedSection === 'all'
            ? `Toàn bộ đề (${allQuestions.length} câu)`
            : sections.find((s) => s.id === selectedSection)?.shortTitle || 'Phần luyện tập';
        setHistory((prev) => [
          {
            id: `${Date.now()}`,
            completedAt: new Date().toISOString(),
            scopeTitle,
            answered: answeredAfter,
            correct: correctAfter,
            wrong: answeredAfter - correctAfter,
            total: sectionQuestions.length,
            type: 'completed',
          },
          ...prev.slice(0, 49),
        ]);
        if (correctAfter >= sectionQuestions.length * 0.7) {
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.65 } });
        }
      }
    },
    [currentQ, answers, sectionQuestions, selectedSection, allQuestions.length, sections]
  );

  const handleNext = useCallback(() => {
    if (safeIdx + 1 < activeQuestions.length) {
      setCurrentIdx(safeIdx + 1);
    }
  }, [safeIdx, activeQuestions.length]);

  const handlePrev = useCallback(() => {
    if (safeIdx > 0) {
      setCurrentIdx(safeIdx - 1);
    }
  }, [safeIdx]);

  // CHỈ reset khi người dùng bấm nút Làm lại và xác nhận (đồng thời lưu lần làm cũ vào lịch sử)
  const handleResetScope = () => {
    const scopeLabel =
      selectedSection === 'all'
        ? `toàn bộ ${allQuestions.length} câu`
        : sections.find((s) => s.id === selectedSection)?.shortTitle || 'phần này';
    if (!window.confirm(`Reset đáp án đã làm của ${scopeLabel} để làm lại từ đầu? (Kết quả vừa làm sẽ được lưu vào Lịch sử)`)) {
      return;
    }

    if (stats.answered > 0) {
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          completedAt: new Date().toISOString(),
          scopeTitle:
            selectedSection === 'all'
              ? `Toàn bộ đề (${allQuestions.length} câu)`
              : sections.find((s) => s.id === selectedSection)?.shortTitle || 'Phần luyện tập',
          answered: stats.answered,
          correct: stats.correct,
          wrong: stats.wrong,
          total: stats.total,
          type: 'reset_snapshot',
        },
        ...prev.slice(0, 49),
      ]);
    }

    if (selectedSection === 'all') {
      setAnswers({});
    } else {
      setAnswers((prev) => {
        const next = { ...prev };
        sectionQuestions.forEach((q) => {
          delete next[q.id];
        });
        return next;
      });
    }
    setOnlyWrong(false);
    setCurrentIdx(0);
  };

  const handleClearHistoryLog = () => {
    if (!window.confirm('Xóa toàn bộ nhật ký lịch sử các lần làm bài trước đây?')) return;
    setHistory([]);
  };

  const handleToggleShuffle = () => {
    if (shuffleSeed === null) {
      setShuffleSeed(Math.floor(Math.random() * 1000000) + 1);
    } else {
      setShuffleSeed(null);
    }
    setCurrentIdx(0);
  };

  useEffect(() => {
    if (mode !== 'quiz' || !currentQ) return;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (!answers[currentQ.id]) {
        const map = { a: 'A', b: 'B', c: 'C', d: 'D', 1: 'A', 2: 'B', 3: 'C', 4: 'D' };
        const picked = map[e.key.toLowerCase()];
        if (picked) {
          e.preventDefault();
          handlePickOption(picked);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, currentQ, answers, handleNext, handlePrev, handlePickOption]);

  const activeSectionMeta = sections.find((s) => s.id === selectedSection);

  const speakSentence = (q) => {
    if (!speech || !q) return;
    if (q.sectionId === 'part4') {
      speech.speak(q.type === 'kanji_to_hira' ? q.answerText : q.target, speed);
    } else {
      speech.speak(q.sentence.replace(/\s+/g, ''), speed);
    }
  };

  return (
    <div className="space-y-4">
      {/* Control Card */}
      <div className="bg-white/95 dark:bg-slate-900/90 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setMode('quiz')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'quiz'
                  ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Làm bài ({stats.total} câu)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('answer-key')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'answer-key'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Bảng đáp án ({stats.total} câu)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('history')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'history'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Lịch sử ({history.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 font-bold tabular-nums">
              Đúng: {stats.correct}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 font-bold tabular-nums">
              Sai: {stats.wrong}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 font-bold tabular-nums">
              Đã làm: {stats.answered}/{stats.total}
            </span>
          </div>
        </div>

        {/* Section Filter Pills */}
        {mode !== 'history' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectSection('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                selectedSection === 'all'
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              Tất cả ({allQuestions.length} câu)
            </button>
            {sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSelectSection(sec.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  selectedSection === sec.id
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {sec.shortTitle}
              </button>
            ))}
          </div>
        )}

        {mode !== 'history' && activeSectionMeta && (
          <p className="text-xs text-slate-600 dark:text-slate-400 bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-800/40 rounded-xl px-3 py-2">
            <b className="text-amber-800 dark:text-amber-300">{activeSectionMeta.title}:</b>{' '}
            {activeSectionMeta.instruction}
          </p>
        )}

        {/* Action Row */}
        {mode === 'quiz' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={handleToggleShuffle}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold border transition-all ${
                  shuffleSeed !== null
                    ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{shuffleSeed !== null ? 'Đang tráo câu' : 'Tráo câu'}</span>
              </button>

              {stats.wrong > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOnlyWrong((prev) => !prev);
                    setCurrentIdx(0);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold border transition-all ${
                    onlyWrong
                      ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Chỉ ôn câu sai ({stats.wrong})</span>
                </button>
              )}
            </div>

            {stats.answered > 0 && (
              <button
                type="button"
                onClick={handleResetScope}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset làm lại</span>
              </button>
            )}
          </div>
        )}

        {mode === 'answer-key' && (
          <div className="relative max-w-md pt-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 mt-0.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm số câu, chữ Kanji, Hiragana, đáp án..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 mt-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* MODE 1: INTERACTIVE QUIZ */}
      {mode === 'quiz' && (
        <div className="space-y-4">
          {activeQuestions.length > 0 && (
            <div className="bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  style={{ width: `${stats.total > 0 ? (stats.answered / stats.total) * 100 : 0}%` }}
                  className="bg-amber-500 h-full transition-all duration-300"
                />
              </div>
              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pt-0.5">
                {activeQuestions.map((q, idx) => {
                  const picked = answers[q.id];
                  const isCurrent = idx === safeIdx;
                  let pillCls =
                    'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700';
                  if (picked === q.answer) {
                    pillCls =
                      'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700';
                  } else if (picked && picked !== q.answer) {
                    pillCls =
                      'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700';
                  }
                  if (isCurrent) {
                    pillCls += ' ring-2 ring-amber-500 font-black';
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`min-w-[30px] h-7 px-1.5 rounded-lg text-[11px] font-bold transition-all ${pillCls}`}
                      title={`Câu ${q.id}`}
                    >
                      {q.id}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {stats.answered === stats.total && stats.total > 0 && !onlyWrong && (
            <div className="bg-gradient-to-r from-emerald-50 via-amber-50/70 to-indigo-50 dark:from-emerald-950/40 dark:via-slate-900 dark:to-amber-950/30 rounded-3xl border border-emerald-200/80 dark:border-emerald-800/60 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
                  <Trophy className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    Hoàn thành {stats.total}/{stats.total} câu — Điểm: {stats.correct}/{stats.total} (
                    {Math.round((stats.correct / stats.total) * 100)}%)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {stats.wrong > 0
                      ? `Còn ${stats.wrong} câu sai — bấm "Ôn câu sai" để xem lại hoặc bấm "Reset làm lại" khi muốn thi lại.`
                      : 'Xuất sắc! Bạn đã trả lời đúng 100% câu hỏi trong phần này.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {stats.wrong > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyWrong(true);
                      setCurrentIdx(0);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    Ôn {stats.wrong} câu sai
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetScope}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  Reset làm lại
                </button>
              </div>
            </div>
          )}

          {!currentQ ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
              <p className="font-bold text-slate-700 dark:text-slate-200">
                Không có câu hỏi nào trong bộ lọc hiện tại.
              </p>
              {onlyWrong && (
                <button
                  type="button"
                  onClick={() => setOnlyWrong(false)}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold"
                >
                  Quay lại toàn bộ câu hỏi
                </button>
              )}
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-4">
              {currentPassage && (
                <div className="bg-amber-50/75 dark:bg-amber-950/25 rounded-3xl border border-amber-200/80 dark:border-amber-800/60 p-5 sm:p-6 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <h3 className="text-sm sm:text-base font-extrabold text-amber-950 dark:text-amber-200 font-japanese">
                        {currentPassage.title}
                      </h3>
                    </div>
                    {speech && (
                      <button
                        type="button"
                        onClick={() =>
                          speech.speak(
                            currentPassage.paragraphs
                              .join(' ')
                              .replace(/\(\d+\)\s*/g, '')
                              .replace(/\s+/g, ''),
                            speed
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100/70 dark:hover:bg-amber-900/50 transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe bài đọc</span>
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5 text-sm sm:text-base leading-8 text-slate-800 dark:text-slate-100 font-japanese bg-white/85 dark:bg-slate-900/80 rounded-2xl p-4 border border-amber-100 dark:border-amber-900/50">
                    {currentPassage.paragraphs.map((para, pIdx) => (
                      <p key={pIdx}>{renderPassageParagraph(para, currentQ.id)}</p>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-xl bg-amber-600 text-white text-xs font-black">
                      Câu {currentQ.id}
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                      {currentQ.type === 'kanji_to_hira' ? 'Chọn cách đọc Hiragana' : 'Chọn chữ Kanji đúng'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                      Vị trí {safeIdx + 1} / {activeQuestions.length}
                    </span>
                    {speech && (
                      <button
                        type="button"
                        onClick={() => speakSentence(currentQ)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
                        title="Nghe phát âm tiếng Nhật"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Nghe</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="py-2 text-center">
                  <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-relaxed font-japanese">
                    {renderSentenceWithUnderline(currentQ)}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentQ.options.map((opt) => {
                    const isPicked = currentPicked === opt.label;
                    const isCorrectOpt = opt.label === currentQ.answer;
                    let cls =
                      'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-amber-400 dark:hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-950/20';

                    if (currentPicked) {
                      if (isCorrectOpt) {
                        cls =
                          'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 shadow-xs';
                      } else if (isPicked) {
                        cls =
                          'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200';
                      } else {
                        cls =
                          'bg-slate-50/50 dark:bg-slate-800/35 border-slate-200/60 dark:border-slate-800 text-slate-400 dark:text-slate-500';
                      }
                    }

                    return (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={Boolean(currentPicked)}
                        onClick={() => handlePickOption(opt.label)}
                        className={`w-full text-left px-4 py-3.5 rounded-2xl border-2 text-base font-bold transition-all flex items-center justify-between gap-3 ${cls}`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-black shrink-0 ${
                              currentPicked && isCorrectOpt
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : currentPicked && isPicked
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </span>
                          <span className="font-japanese text-lg truncate">{opt.text}</span>
                        </div>

                        {currentPicked && isCorrectOpt && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        {currentPicked && isPicked && !isCorrectOpt && (
                          <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {currentPicked && (
                  <div
                    className={`p-4 rounded-2xl border text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3 animate-fadeIn ${
                      currentPicked === currentQ.answer
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="font-extrabold">
                        {currentPicked === currentQ.answer
                          ? 'Chính xác!'
                          : `Chưa đúng — Bạn chọn ${currentPicked}.`}
                      </p>
                      <p className="font-japanese font-semibold">
                        Đáp án đúng: <b>{currentQ.answer}. {currentQ.answerText}</b>{' '}
                        <span className="opacity-80">
                          ({currentQ.target} → {currentQ.answerText})
                        </span>
                      </p>
                    </div>
                    {speech && (
                      <button
                        type="button"
                        onClick={() =>
                          speech.speak(
                            currentQ.type === 'kanji_to_hira' ? currentQ.answerText : currentQ.target,
                            speed
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-white transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Đọc từ này</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={safeIdx === 0}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Câu trước</span>
                  </button>

                  <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                    Phím tắt: A–D hoặc 1–4 chọn đáp án • ← → chuyển câu
                  </span>

                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={safeIdx + 1 >= activeQuestions.length}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs sm:text-sm font-bold disabled:opacity-40 hover:bg-amber-700 shadow-xs transition-colors"
                  >
                    <span>Câu tiếp</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: ANSWER KEY TABLE */}
      {mode === 'answer-key' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {answerKeyFiltered.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Không tìm thấy câu nào khớp với &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              answerKeyFiltered.map((q) => {
                const picked = answers[q.id];
                return (
                  <div
                    key={q.id}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-xs font-black">
                          Câu {q.id}
                        </span>
                        <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white font-japanese">
                          {renderSentenceWithUnderline(q)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-japanese pl-1">
                        {q.options.map((o) => (
                          <span
                            key={o.label}
                            className={
                              o.label === q.answer
                                ? 'font-extrabold text-emerald-700 dark:text-emerald-400'
                                : ''
                            }
                          >
                            {o.label}. {o.text}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-black font-japanese">
                        {q.answer}. {q.answerText}
                      </span>
                      {picked && (
                        <span
                          className={`text-[11px] font-bold px-2 py-1 rounded-lg ${
                            picked === q.answer
                              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          Bạn: {picked}
                        </span>
                      )}
                      {speech && (
                        <button
                          type="button"
                          onClick={() => speakSentence(q)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                          title="Nghe phát âm"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MODE 3: ATTEMPT HISTORY */}
      {mode === 'history' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Lịch sử các lần làm bài</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tiến độ hiện tại ({Object.keys(answers).length}/{allQuestions.length} câu đã làm) luôn được giữ nguyên cho tới khi bạn bấm Reset.
              </p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistoryLog}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa nhật ký</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
              Chưa có lần hoàn thành hoặc lần lưu nào. Khi bạn làm hết một phần hoặc bấm Reset làm lại, kết quả sẽ tự động được lưu tại đây.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {history.map((item) => {
                const pct = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
                return (
                  <div
                    key={item.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-slate-900 dark:text-white">{item.scopeTitle}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDateTime(item.completedAt)} •{' '}
                        {item.type === 'completed' ? 'Hoàn thành phần thi' : 'Lưu trước khi Reset'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                        Đúng {item.correct}/{item.answered}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
