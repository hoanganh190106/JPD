import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Search,
  Volume2,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  CheckCircle2,
  RotateCcw,
  LayoutGrid,
  Layers,
  HelpCircle,
  X,
  Trophy,
  AlertCircle,
  Sparkles,
  BookOpen,
  ClipboardCheck,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { getLevelData } from '../data/levelRegistry';
import { getUserStorageKey } from '../utils/auth';
import EmptyLevelState from './EmptyLevelState';
import KanjiExamPractice from './KanjiExamPractice';

export const KANJI_STATUS_KEY = 'jpd_kanji_n5_status_v1';

const QUIZ_TYPES = [
  { id: 'mixed', label: 'Hỗn hợp' },
  { id: 'han_viet', label: 'Hán Việt' },
  { id: 'meaning', label: 'Nghĩa Việt' },
  { id: 'reading', label: 'Âm đọc' },
];

const TOPIC_SHORT_LABELS = {
  '1.1': 'Số đếm',
  '1.2': 'Phương hướng & Vị trí',
  '1.3': 'Ngũ hành & Thiên nhiên',
  '1.4': 'Thời gian',
  '1.5': 'Con người & Hành động',
  '1.6': 'Tính chất & Địa điểm',
};

function normalizeSearch(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function hashWithSeed(str, seed) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sortWithSeed(list, seed, getKey) {
  return [...list].sort((a, b) => hashWithSeed(getKey(a), seed) - hashWithSeed(getKey(b), seed));
}

function createRandomSeed() {
  return Math.floor(Math.random() * 1000000) + 1;
}

function getBestTtsText(item) {
  if (!item) return '';
  if (item.examples && item.examples.length > 0 && item.examples[0].reading) {
    return item.examples[0].reading;
  }
  const kunFirst = (item.kun_reading || '')
    .split('/')[0]
    .replace(/[-・〜~()（）]/g, '')
    .trim();
  return kunFirst || item.kanji;
}

function getReadingSummary(item) {
  const parts = [];
  if (item.on_reading && item.on_reading !== '—') parts.push(`On: ${item.on_reading}`);
  if (item.kun_reading && item.kun_reading !== '—') parts.push(`Kun: ${item.kun_reading}`);
  return parts.join(' • ');
}

function getQuizQuestionType(item, quizType, seed) {
  if (quizType !== 'mixed') return quizType;
  const types = ['han_viet', 'meaning', 'reading'];
  return types[hashWithSeed(item.id, seed) % types.length];
}

function getQuizAnswerText(item, qType) {
  if (qType === 'han_viet') return item.han_viet || '';
  if (qType === 'meaning') return item.meaning_vi || '';
  return getReadingSummary(item);
}

function getQuizPrompt(item, qType) {
  if (qType === 'han_viet') {
    return {
      badge: 'Hán Việt',
      question: `Âm Hán Việt của chữ 「${item.kanji}」 là gì?`,
      hint: item.topic,
    };
  }
  if (qType === 'meaning') {
    return {
      badge: 'Nghĩa Việt',
      question: `Chữ Kanji 「${item.kanji}」 có nghĩa là gì?`,
      hint: `Âm Hán Việt: ${item.han_viet}`,
    };
  }
  return {
    badge: 'Âm đọc',
    question: `Cách đọc (On / Kun) của chữ 「${item.kanji}」 là gì?`,
    hint: `${item.han_viet} — ${item.meaning_vi}`,
  };
}

function loadKanjiSession(sessionKey) {
  const defaults = {
    viewMode: 'flashcard',
    selectedTopic: 'all',
    cardIdx: 0,
    shuffleSeed: 0,
    quizType: 'mixed',
    quizIdx: 0,
    quizSeed: 1,
    quizAnswers: {},
    quizCompleted: false,
  };
  if (!sessionKey) return defaults;
  try {
    const raw = localStorage.getItem(sessionKey);
    if (!raw) return defaults;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return defaults;
    return {
      viewMode: ['flashcard', 'grid', 'quiz', 'exam'].includes(saved.viewMode) ? saved.viewMode : 'flashcard',
      selectedTopic: typeof saved.selectedTopic === 'string' ? saved.selectedTopic : 'all',
      cardIdx: Number.isInteger(saved.cardIdx) && saved.cardIdx >= 0 ? saved.cardIdx : 0,
      shuffleSeed: typeof saved.shuffleSeed === 'number' ? saved.shuffleSeed : 0,
      quizType: ['mixed', 'han_viet', 'meaning', 'reading'].includes(saved.quizType) ? saved.quizType : 'mixed',
      quizIdx: Number.isInteger(saved.quizIdx) && saved.quizIdx >= 0 ? saved.quizIdx : 0,
      quizSeed: typeof saved.quizSeed === 'number' && saved.quizSeed > 0 ? saved.quizSeed : 1,
      quizAnswers: saved.quizAnswers && typeof saved.quizAnswers === 'object' ? saved.quizAnswers : {},
      quizCompleted: Boolean(saved.quizCompleted),
    };
  } catch {
    return defaults;
  }
}

export default function KanjiPractice({ level = 'N5', username, onSwitchToN5, speech, speed = 1 }) {
  const levelData = useMemo(() => getLevelData(level), [level]);
  const kanjiN5Data = levelData.kanji;
  const storageKey = getUserStorageKey(levelData.storageKeys.kanjiStatus || KANJI_STATUS_KEY, username);
  const sessionKey = getUserStorageKey(levelData.storageKeys.kanjiSession, username);
  const examStorageKey = getUserStorageKey(levelData.storageKeys.kanjiQuiz, username);
  const hasOfficialExam = Boolean(levelData.kanjiExercises?.questions?.length);

  const initialSession = useMemo(() => loadKanjiSession(sessionKey), [sessionKey]);

  const [selectedTopic, setSelectedTopic] = useState(initialSession.selectedTopic); // 'all' | 'review' | topic_id
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState(() =>
    initialSession.viewMode === 'exam' && !hasOfficialExam ? 'flashcard' : initialSession.viewMode
  );

  // Status map saved in localStorage
  const [statusMap, setStatusMap] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(statusMap));
    } catch {
      // ignore storage errors
    }
  }, [storageKey, statusMap]);

  // Flashcard state
  const [cardIdx, setCardIdx] = useState(initialSession.cardIdx);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(initialSession.shuffleSeed);

  // Grid modal state
  const [selectedKanji, setSelectedKanji] = useState(null);

  // Quiz state (persisted, NEVER auto-reset)
  const [quizType, setQuizType] = useState(initialSession.quizType);
  const [quizIdx, setQuizIdx] = useState(initialSession.quizIdx);
  const [quizSeed, setQuizSeed] = useState(initialSession.quizSeed);
  const [selectedOption, setSelectedOption] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState(initialSession.quizAnswers);
  const [quizCompleted, setQuizCompleted] = useState(initialSession.quizCompleted);

  useEffect(() => {
    if (!sessionKey) return;
    try {
      localStorage.setItem(
        sessionKey,
        JSON.stringify({
          viewMode,
          selectedTopic,
          cardIdx,
          shuffleSeed,
          quizType,
          quizIdx,
          quizSeed,
          quizAnswers,
          quizCompleted,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    sessionKey,
    viewMode,
    selectedTopic,
    cardIdx,
    shuffleSeed,
    quizType,
    quizIdx,
    quizSeed,
    quizAnswers,
    quizCompleted,
  ]);

  // Topic metadata
  const topics = useMemo(() => {
    const map = new Map();
    kanjiN5Data.forEach((item) => {
      if (!map.has(item.topic_id)) {
        map.set(item.topic_id, {
          id: item.topic_id,
          name: item.topic,
          shortName: TOPIC_SHORT_LABELS[item.topic_id] || item.topic,
          count: 0,
        });
      }
      map.get(item.topic_id).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.id.localeCompare(b.id));
  }, [kanjiN5Data]);

  // Global stats
  const stats = useMemo(() => {
    let mastered = 0;
    let review = 0;
    kanjiN5Data.forEach((item) => {
      const st = statusMap[item.id];
      if (st === 'mastered') mastered += 1;
      else if (st === 'review') review += 1;
    });
    return {
      total: kanjiN5Data.length,
      mastered,
      review,
      unseen: Math.max(0, kanjiN5Data.length - mastered - review),
      pct: kanjiN5Data.length > 0 ? Math.round((mastered / kanjiN5Data.length) * 100) : 0,
    };
  }, [kanjiN5Data, statusMap]);

  // Filtered list
  const filteredList = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    const list = kanjiN5Data.filter((item) => {
      if (selectedTopic === 'review' && statusMap[item.id] !== 'review') return false;
      if (selectedTopic !== 'all' && selectedTopic !== 'review' && item.topic_id !== selectedTopic) {
        return false;
      }
      if (!q) return true;
      return (
        item.kanji.includes(searchQuery.trim()) ||
        normalizeSearch(item.han_viet).includes(q) ||
        normalizeSearch(item.on_reading).includes(q) ||
        normalizeSearch(item.kun_reading).includes(q) ||
        normalizeSearch(item.meaning_vi).includes(q) ||
        normalizeSearch(item.topic).includes(q)
      );
    });
    if (shuffleSeed > 0) {
      return sortWithSeed(list, shuffleSeed, (item) => item.id);
    }
    return list;
  }, [kanjiN5Data, selectedTopic, searchQuery, statusMap, shuffleSeed]);

  const resetFilterView = useCallback(() => {
    setCardIdx(0);
    setIsFlipped(false);
    setQuizIdx(0);
    setSelectedOption(null);
    setQuizCompleted(false);
  }, []);

  const handleTopicChange = useCallback(
    (topicId) => {
      setSelectedTopic(topicId);
      resetFilterView();
    },
    [resetFilterView]
  );

  const handleSearchChange = useCallback(
    (value) => {
      setSearchQuery(value);
      resetFilterView();
    },
    [resetFilterView]
  );

  const handleQuizTypeChange = useCallback((typeId) => {
    setQuizType(typeId);
    setQuizIdx(0);
    setSelectedOption(null);
    setQuizCompleted(false);
  }, []);

  const safeCardIdx = filteredList.length === 0 ? 0 : Math.min(cardIdx, filteredList.length - 1);
  const safeQuizIdx = filteredList.length === 0 ? 0 : Math.min(quizIdx, filteredList.length - 1);
  const currentCard = filteredList[safeCardIdx] || null;
  const currentQuizItem = filteredList[safeQuizIdx] || null;

  const setItemStatus = useCallback((id, status) => {
    setStatusMap((prev) => {
      const next = { ...prev };
      if (next[id] === status) {
        delete next[id];
      } else {
        next[id] = status;
      }
      return next;
    });
  }, []);

  const handleSpeak = useCallback(
    (text) => {
      if (!speech || !text) return;
      speech.speak(text, speed);
    },
    [speech, speed]
  );

  const handleNextCard = useCallback(() => {
    if (filteredList.length === 0) return;
    setIsFlipped(false);
    setCardIdx((prev) => (prev + 1) % filteredList.length);
  }, [filteredList.length]);

  const handlePrevCard = useCallback(() => {
    if (filteredList.length === 0) return;
    setIsFlipped(false);
    setCardIdx((prev) => (prev - 1 + filteredList.length) % filteredList.length);
  }, [filteredList.length]);

  const handleShuffle = useCallback(() => {
    setShuffleSeed(createRandomSeed());
    resetFilterView();
  }, [resetFilterView]);

  const handleResetOrder = useCallback(() => {
    setShuffleSeed(0);
    resetFilterView();
  }, [resetFilterView]);

  // Keyboard shortcuts for flashcard mode
  useEffect(() => {
    if (viewMode !== 'flashcard' || selectedKanji) return;
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextCard();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevCard();
      } else if (e.key.toLowerCase() === 's' && currentCard) {
        e.preventDefault();
        handleSpeak(getBestTtsText(currentCard));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, selectedKanji, handleNextCard, handlePrevCard, handleSpeak, currentCard]);

  // Quiz question & options
  const activeQuizQuestion = useMemo(() => {
    if (!currentQuizItem) return null;
    const qType = getQuizQuestionType(currentQuizItem, quizType, quizSeed);
    const correctText = getQuizAnswerText(currentQuizItem, qType);
    const prompt = getQuizPrompt(currentQuizItem, qType);

    // Prefer distractors from same topic first, then global pool
    const sameTopicPool = kanjiN5Data.filter(
      (x) =>
        x.id !== currentQuizItem.id &&
        x.topic_id === currentQuizItem.topic_id &&
        getQuizAnswerText(x, qType) !== correctText
    );
    const otherPool = kanjiN5Data.filter(
      (x) =>
        x.id !== currentQuizItem.id &&
        x.topic_id !== currentQuizItem.topic_id &&
        getQuizAnswerText(x, qType) !== correctText
    );

    const picked = [];
    const usedTexts = new Set([correctText]);
    for (const candidate of [
      ...sortWithSeed(sameTopicPool, quizSeed + 7, (x) => x.id),
      ...sortWithSeed(otherPool, quizSeed + 13, (x) => x.id),
    ]) {
      const txt = getQuizAnswerText(candidate, qType);
      if (!txt || usedTexts.has(txt)) continue;
      usedTexts.add(txt);
      picked.push(txt);
      if (picked.length >= 3) break;
    }

    const options = sortWithSeed(
      [correctText, ...picked],
      quizSeed + hashWithSeed(currentQuizItem.id, 31),
      (txt) => txt
    );

    return {
      item: currentQuizItem,
      qType,
      correctText,
      options,
      ...prompt,
    };
  }, [kanjiN5Data, currentQuizItem, quizType, quizSeed]);

  const handleSelectQuizOption = (opt) => {
    if (!activeQuizQuestion || quizAnswers[activeQuizQuestion.item.id]) return;
    setSelectedOption(opt);
    const isCorrect = opt === activeQuizQuestion.correctText;
    setQuizAnswers((prev) => ({
      ...prev,
      [activeQuizQuestion.item.id]: {
        selected: opt,
        correct: isCorrect,
        correctAnswer: activeQuizQuestion.correctText,
      },
    }));
  };

  const handleNextQuiz = () => {
    if (safeQuizIdx + 1 >= filteredList.length) {
      setQuizCompleted(true);
      const score = filteredList.filter((item) => quizAnswers[item.id]?.correct).length;
      if (filteredList.length > 0 && score / filteredList.length >= 0.7) {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.65 } });
      }
      return;
    }
    const nextIdx = safeQuizIdx + 1;
    setQuizIdx(nextIdx);
    const nextItem = filteredList[nextIdx];
    setSelectedOption(nextItem ? quizAnswers[nextItem.id]?.selected || null : null);
  };

  const handlePrevQuiz = () => {
    if (safeQuizIdx <= 0) return;
    const prevIdx = safeQuizIdx - 1;
    setQuizIdx(prevIdx);
    const prevItem = filteredList[prevIdx];
    setSelectedOption(prevItem ? quizAnswers[prevItem.id]?.selected || null : null);
  };

  const handleRestartQuiz = () => {
    if (
      Object.keys(quizAnswers).length > 0 &&
      !window.confirm('Reset kết quả trắc nghiệm nhanh Kanji để làm lại từ đầu?')
    ) {
      return;
    }
    setQuizIdx(0);
    setSelectedOption(null);
    setQuizAnswers({});
    setQuizCompleted(false);
    setQuizSeed(createRandomSeed());
  };

  const quizCorrectCount = useMemo(
    () => filteredList.filter((item) => quizAnswers[item.id]?.correct).length,
    [filteredList, quizAnswers]
  );
  const quizAnsweredCount = useMemo(
    () => filteredList.filter((item) => Boolean(quizAnswers[item.id])).length,
    [filteredList, quizAnswers]
  );

  if (kanjiN5Data.length === 0) {
    return (
      <EmptyLevelState
        level={level}
        tabLabel="Kanji theo chủ đề"
        filePaths={[levelData.filePaths.kanji]}
        onSwitchToN5={onSwitchToN5}
      />
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5 animate-fadeIn">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
              <span className="font-japanese font-black text-xl">漢</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Kanji JLPT {level}
                </h1>
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70">
                  {stats.total} chữ • {topics.length} chủ đề
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Hán Việt, âm On/Kun, nghĩa tiếng Việt &amp; từ vựng ví dụ theo bậc JLPT {level}.
              </p>
            </div>
          </div>

          {/* Stats pill */}
          <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl px-4 py-2.5 shrink-0">
            <div className="text-center">
              <div className="text-base font-black text-emerald-600 dark:text-emerald-400 leading-none">
                {stats.mastered}
              </div>
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
                Đã thuộc
              </div>
            </div>
            <div className="w-px h-7 bg-slate-200 dark:bg-slate-700" />
            <div className="text-center">
              <div className="text-base font-black text-amber-600 dark:text-amber-400 leading-none">
                {stats.review}
              </div>
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
                Cần ôn
              </div>
            </div>
            <div className="w-px h-7 bg-slate-200 dark:bg-slate-700" />
            <div className="text-center">
              <div className="text-base font-black text-slate-700 dark:text-slate-200 leading-none">
                {stats.pct}%
              </div>
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
                Hoàn thành
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden flex">
          <div
            style={{ width: `${(stats.mastered / stats.total) * 100}%` }}
            className="bg-emerald-500 h-full transition-all duration-300"
          />
          <div
            style={{ width: `${(stats.review / stats.total) * 100}%` }}
            className="bg-amber-400 h-full transition-all duration-300"
          />
        </div>

        {/* Controls row: View Mode Switch + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200/70 dark:border-slate-700/70 w-fit">
            {[
              { id: 'flashcard', label: 'Flashcard', Icon: Layers },
              { id: 'grid', label: 'Bảng lưới', Icon: LayoutGrid },
              { id: 'quiz', label: 'Trắc nghiệm nhanh', Icon: HelpCircle },
              ...(levelData.kanjiExercises?.questions?.length
                ? [
                    {
                      id: 'exam',
                      label: `Bài tập trắc nghiệm (${levelData.kanjiExercises.questions.length} câu)`,
                      Icon: ClipboardCheck,
                    },
                  ]
                : []),
            ].map(({ id, label, Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  onClick={() => setViewMode(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs border border-slate-200/80 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {viewMode !== 'exam' && (
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Tìm Kanji, Hán Việt, âm On/Kun, nghĩa Việt..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
              />
              {searchQuery && (
                <button
                  onClick={() => handleSearchChange('')}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Topic filters */}
        {viewMode !== 'exam' && (
          <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => handleTopicChange('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
              selectedTopic === 'all'
                ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Tất cả ({stats.total})
          </button>

          <button
            onClick={() => handleTopicChange('review')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
              selectedTopic === 'review'
                ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                : 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-900/40'
            }`}
          >
            Cần ôn tập ({stats.review})
          </button>

          {topics.map((t) => {
            const active = selectedTopic === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleTopicChange(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                  active
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs font-bold'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                title={`${t.id} ${t.name}`}
              >
                {t.id} {t.shortName} ({t.count})
              </button>
            );
          })}
          </div>
        )}
      </div>

      {/* MODE 4: BÀI TẬP TRẮC NGHIỆM KANJI CHÍNH THỨC (TỪ PDF) */}
      {viewMode === 'exam' && levelData.kanjiExercises?.questions?.length > 0 && (
        <KanjiExamPractice
          key={examStorageKey}
          examData={levelData.kanjiExercises}
          storageKey={examStorageKey}
          speech={speech}
          speed={speed}
        />
      )}

      {/* Empty state */}
      {viewMode !== 'exam' && filteredList.length === 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <p className="font-bold text-slate-700 dark:text-slate-200">
            Không tìm thấy chữ Kanji phù hợp
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {selectedTopic === 'review'
              ? 'Bạn chưa đánh dấu chữ Kanji nào là "Cần ôn". Hãy chuyển sang "Tất cả" để học nhé!'
              : 'Thử xóa từ khóa tìm kiếm hoặc chọn chủ đề khác.'}
          </p>
          <button
            onClick={() => {
              setSelectedTopic('all');
              setSearchQuery('');
              resetFilterView();
            }}
            className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition-colors"
          >
            Xem tất cả {stats.total} chữ {level}
          </button>
        </div>
      )}

      {/* MODE 1: FLASHCARD */}
      {viewMode === 'flashcard' && currentCard && (
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Toolbar */}
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              Thẻ {safeCardIdx + 1} / {filteredList.length}
              <span className="ml-2 font-normal text-slate-400">
                ({currentCard.topic_id} {currentCard.topic})
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleShuffle}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold transition-colors"
                title="Trộn ngẫu nhiên"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Trộn</span>
              </button>
              {shuffleSeed > 0 && (
                <button
                  onClick={handleResetOrder}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold transition-colors"
                  title="Về thứ tự gốc"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Gốc</span>
                </button>
              )}
            </div>
          </div>

          {/* Card */}
          <div
            onClick={() => setIsFlipped((prev) => !prev)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setIsFlipped((prev) => !prev);
            }}
            className="min-h-[360px] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-md p-6 sm:p-8 flex flex-col justify-between cursor-pointer select-none transition-all hover:border-amber-300 dark:hover:border-amber-700/80"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                #{currentCard.stt} • {currentCard.level || level}
                {currentCard.dekiru_lesson ? ` • Dekiru B${currentCard.dekiru_lesson}` : ''}
              </span>
              <div className="flex items-center gap-2">
                {statusMap[currentCard.id] === 'mastered' && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    Đã thuộc
                  </span>
                )}
                {statusMap[currentCard.id] === 'review' && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    Cần ôn
                  </span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSpeak(getBestTtsText(currentCard));
                  }}
                  className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200/70 dark:border-amber-800/70 transition-colors"
                  title="Nghe phát âm (S)"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isFlipped ? (
              <div className="my-auto py-8 text-center space-y-4">
                <div className="font-japanese text-8xl sm:text-9xl font-bold text-slate-900 dark:text-white leading-none">
                  {currentCard.kanji}
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Nhấn thẻ hoặc phím <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">Space</kbd> để xem Hán Việt, âm đọc &amp; nghĩa
                </p>
              </div>
            ) : (
              <div className="my-auto py-4 space-y-4 animate-fadeIn">
                <div className="flex items-center justify-center gap-4">
                  <span className="font-japanese text-5xl sm:text-6xl font-bold text-slate-900 dark:text-white">
                    {currentCard.kanji}
                  </span>
                  <div className="text-left">
                    <div className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400 tracking-wide">
                      {currentCard.han_viet}
                    </div>
                    <div className="text-sm sm:text-base font-bold text-slate-700 dark:text-slate-200">
                      {currentCard.meaning_vi}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-100 dark:border-indigo-800/50">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-400 mb-0.5">
                      Âm On (音読み)
                    </div>
                    <div className="font-japanese font-bold text-sm text-indigo-950 dark:text-indigo-100">
                      {currentCard.on_reading || '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-100 dark:border-emerald-800/50">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-0.5">
                      Âm Kun (訓読み)
                    </div>
                    <div className="font-japanese font-bold text-sm text-emerald-950 dark:text-emerald-100">
                      {currentCard.kun_reading || '—'}
                    </div>
                  </div>
                </div>

                {currentCard.examples && currentCard.examples.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Từ vựng ví dụ
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentCard.examples.slice(0, 6).map((ex, i) => (
                        <button
                          key={`${ex.word}-${i}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSpeak(ex.reading || ex.word);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-600 text-xs transition-colors"
                          title="Nhấn để nghe phát âm"
                        >
                          <span className="font-japanese font-bold text-slate-900 dark:text-white">
                            {ex.word}
                          </span>
                          {ex.reading && (
                            <span className="font-japanese text-slate-500 dark:text-slate-400">
                              （{ex.reading}）
                            </span>
                          )}
                          {ex.meaning && (
                            <span className="text-slate-600 dark:text-slate-300">
                              : {ex.meaning}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-center text-[11px] text-slate-400 dark:text-slate-500">
              <span>{isFlipped ? 'Nhấn để úp thẻ lại' : 'Mặt trước — Chữ Kanji'}</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <button
              onClick={handlePrevCard}
              className="flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Trước</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setItemStatus(currentCard.id, 'review')}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                  statusMap[currentCard.id] === 'review'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                }`}
              >
                <AlertCircle className="w-4 h-4" />
                <span>Cần ôn</span>
              </button>
              <button
                onClick={() => setItemStatus(currentCard.id, 'mastered')}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                  statusMap[currentCard.id] === 'mastered'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Đã thuộc</span>
              </button>
            </div>

            <button
              onClick={handleNextCard}
              className="flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-amber-600 text-white text-xs sm:text-sm font-bold hover:bg-amber-700 shadow-sm transition-colors"
            >
              <span className="hidden sm:inline">Sau</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* MODE 2: GRID */}
      {viewMode === 'grid' && filteredList.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {filteredList.map((item) => {
            const st = statusMap[item.id];
            return (
              <button
                key={item.id}
                onClick={() => setSelectedKanji(item)}
                className={`group relative text-center p-4 rounded-2xl border bg-white dark:bg-slate-900 transition-all hover:-translate-y-0.5 hover:shadow-md ${
                  st === 'mastered'
                    ? 'border-emerald-300 dark:border-emerald-700/80'
                    : st === 'review'
                      ? 'border-amber-300 dark:border-amber-700/80'
                      : 'border-slate-200/80 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-600'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 mb-1">
                  <span>#{item.stt}</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      st === 'mastered'
                        ? 'bg-emerald-500'
                        : st === 'review'
                          ? 'bg-amber-400'
                          : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                </div>
                <div className="font-japanese text-5xl font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors leading-tight">
                  {item.kanji}
                </div>
                <div className="text-xs font-black text-amber-600 dark:text-amber-400 mt-1.5 truncate">
                  {item.han_viet}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {item.meaning_vi}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* MODE 3: QUIZ */}
      {viewMode === 'quiz' && filteredList.length > 0 && (
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Quiz type switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
              {QUIZ_TYPES.map((qt) => (
                <button
                  key={qt.id}
                  onClick={() => handleQuizTypeChange(qt.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                    quizType === qt.id
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {qt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>
                Điểm: <span className="text-emerald-600 dark:text-emerald-400">{quizCorrectCount}</span> /{' '}
                {quizAnsweredCount} (Tổng {filteredList.length} câu)
              </span>
              {quizAnsweredCount > 0 && (
                <button
                  type="button"
                  onClick={handleRestartQuiz}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {quizCompleted ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 sm:p-10 text-center space-y-4 shadow-sm">
              <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <Trophy className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                Hoàn thành trắc nghiệm Kanji {level}!
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Bạn trả lời đúng{' '}
                <b className="text-emerald-600 dark:text-emerald-400">
                  {quizCorrectCount} / {filteredList.length}
                </b>{' '}
                câu ({Math.round((quizCorrectCount / filteredList.length) * 100)}%).
              </p>
              <button
                onClick={handleRestartQuiz}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm transition-colors shadow-sm"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Làm lại với thứ tự mới</span>
              </button>
            </div>
          ) : (
            activeQuizQuestion && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-500 dark:text-slate-400">
                    Câu {safeQuizIdx + 1} / {filteredList.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold border border-amber-200/70 dark:border-amber-800/70">
                    {activeQuizQuestion.badge}
                  </span>
                </div>

                <div className="text-center space-y-3 py-2">
                  <div className="font-japanese text-7xl font-bold text-slate-900 dark:text-white leading-none">
                    {activeQuizQuestion.item.kanji}
                  </div>
                  <p className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100">
                    {activeQuizQuestion.question}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    Gợi ý: {activeQuizQuestion.hint}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {activeQuizQuestion.options.map((opt, idx) => {
                    const ans = quizAnswers[activeQuizQuestion.item.id];
                    const isPicked = (ans?.selected || selectedOption) === opt;
                    const isCorrectOpt = opt === activeQuizQuestion.correctText;
                    let btnClass =
                      'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-amber-400 dark:hover:border-amber-600';
                    if (ans) {
                      if (isCorrectOpt) {
                        btnClass =
                          'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200';
                      } else if (isPicked) {
                        btnClass =
                          'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-200';
                      } else {
                        btnClass =
                          'bg-slate-50/50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 text-slate-400 dark:text-slate-500';
                      }
                    }

                    return (
                      <button
                        key={`${idx}-${opt}`}
                        onClick={() => handleSelectQuizOption(opt)}
                        disabled={Boolean(ans)}
                        className={`w-full text-left px-4 py-3.5 rounded-2xl border-2 text-sm font-semibold transition-all flex items-center gap-3 ${btnClass}`}
                      >
                        <span className="w-6 h-6 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-black shrink-0">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className={activeQuizQuestion.qType === 'reading' ? 'font-japanese' : ''}>
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {quizAnswers[activeQuizQuestion.item.id] && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-bold flex items-center gap-1.5 ${
                          quizAnswers[activeQuizQuestion.item.id].correct
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {quizAnswers[activeQuizQuestion.item.id].correct
                          ? 'Chính xác!'
                          : 'Chưa đúng — xem lại nhé'}
                      </span>
                      <button
                        onClick={() => handleSpeak(getBestTtsText(activeQuizQuestion.item))}
                        className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold hover:underline"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Nghe
                      </button>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200">
                      <b>{activeQuizQuestion.item.kanji}</b> — Hán Việt:{' '}
                      <b>{activeQuizQuestion.item.han_viet}</b> — Nghĩa:{' '}
                      <b>{activeQuizQuestion.item.meaning_vi}</b>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 font-japanese">
                      {getReadingSummary(activeQuizQuestion.item)}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={handlePrevQuiz}
                    disabled={safeQuizIdx === 0}
                    className="flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Trước</span>
                  </button>

                  <button
                    onClick={handleNextQuiz}
                    disabled={!quizAnswers[activeQuizQuestion.item.id]}
                    className="flex items-center gap-1 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-40 transition-colors"
                  >
                    <span>{safeQuizIdx + 1 >= filteredList.length ? 'Xem kết quả' : 'Câu tiếp'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* DETAIL MODAL */}
      {selectedKanji && (
        <div
          onClick={() => setSelectedKanji(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 flex items-center justify-center font-japanese text-5xl font-bold text-slate-900 dark:text-white shrink-0">
                  {selectedKanji.kanji}
                </div>
                <div>
                  <div className="text-xl font-black text-amber-600 dark:text-amber-400">
                    {selectedKanji.han_viet}
                  </div>
                  <div className="text-base font-bold text-slate-800 dark:text-slate-100">
                    {selectedKanji.meaning_vi}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {selectedKanji.topic_id} {selectedKanji.topic}
                    {selectedKanji.dekiru_lesson ? ` • Dekiru Bài ${selectedKanji.dekiru_lesson}` : ''}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedKanji(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-100 dark:border-indigo-800/50">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-400 mb-0.5">
                  Âm On (音読み)
                </div>
                <div className="font-japanese font-bold text-sm text-indigo-950 dark:text-indigo-100">
                  {selectedKanji.on_reading || '—'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-100 dark:border-emerald-800/50">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-0.5">
                  Âm Kun (訓読み)
                </div>
                <div className="font-japanese font-bold text-sm text-emerald-950 dark:text-emerald-100">
                  {selectedKanji.kun_reading || '—'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => handleSpeak(getBestTtsText(selectedKanji))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
              >
                <Volume2 className="w-4 h-4" />
                <span>Nghe phát âm</span>
              </button>
              <button
                onClick={() => setItemStatus(selectedKanji.id, 'review')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                  statusMap[selectedKanji.id] === 'review'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Cần ôn</span>
              </button>
              <button
                onClick={() => setItemStatus(selectedKanji.id, 'mastered')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                  statusMap[selectedKanji.id] === 'mastered'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Đã thuộc</span>
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Từ vựng ví dụ ({selectedKanji.examples?.length || 0})
              </h3>
              {selectedKanji.examples && selectedKanji.examples.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                  {selectedKanji.examples.map((ex, i) => (
                    <button
                      key={`${ex.word}-${i}`}
                      onClick={() => handleSpeak(ex.reading || ex.word)}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="font-japanese font-bold text-sm text-slate-900 dark:text-white">
                          {ex.word}
                        </span>
                        {ex.reading && (
                          <span className="font-japanese text-xs text-slate-500 dark:text-slate-400 ml-2">
                            {ex.reading}
                          </span>
                        )}
                        {ex.meaning && (
                          <span className="text-xs text-slate-600 dark:text-slate-300 ml-2">
                            — {ex.meaning}
                          </span>
                        )}
                      </div>
                      <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                  Chưa có từ vựng ví dụ riêng cho chữ này.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
