import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  useDeferredValue,
} from 'react';
import {
  RotateCw,
  Volume2,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  CheckCircle2,
  AlertCircle,
  Search,
  Sparkles,
  RefreshCcw,
  Eye,
  EyeOff,
  Filter,
  Check,
  X,
  Layers,
  RotateCcw,
  ArrowRight,
  Trophy,
  Trash2,
  Copy,
  Pencil,
  ArrowLeftRight,
  MoreHorizontal,
  Clock,
  ListChecks,
  Headphones,
  Keyboard,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  getLevelData,
  getLessonNumbers,
  getLessonRangeLabel,
  getCachedLevelVocabulary,
  loadLevelVocabulary,
} from '../data/levelRegistry';
import { getUserStorageKey } from '../utils/auth';
import EmptyLevelState from './EmptyLevelState';
import HorizontalScrollStrip from './HorizontalScrollStrip';
import VocabActivePractice from './VocabActivePractice';
import {
  getCustomVocab,
  removeCustomVocab,
  updateCustomVocabItem,
  getDeletedVocabIds,
  addDeletedVocabId,
  getEditedVocabMap,
  saveEditedVocabItem,
  removeEditedVocabItem,
} from '../utils/aiClient';
import {
  loadVocabSrsMap,
  saveVocabSrsMap,
  updateVocabSrsEntry,
  getDueVocabIds,
  formatVocabNextReview,
  awardVocabStudyXp,
} from '../utils/studyProgress';

function hashWithSeed(str, seed) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
}

function sortWithSeed(items, seed, getKey) {
  return [...items].sort((a, b) => {
    const keyA = String(getKey(a));
    const keyB = String(getKey(b));
    const hashA = hashWithSeed(keyA, seed);
    const hashB = hashWithSeed(keyB, seed);
    if (hashA !== hashB) return hashA - hashB;
    return keyA.localeCompare(keyB);
  });
}

function createRandomSeed(prevSeed = null) {
  let seed = Math.floor(Math.random() * 0x7fffffff) + 1;
  if (prevSeed !== null && seed === prevSeed) {
    seed = (seed % 0x7ffffffe) + 1;
  }
  return seed;
}

const KANJI_CHAR_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf々]/;

function hasKanjiChar(text = '') {
  return KANJI_CHAR_REGEX.test(String(text));
}

function getDeckStateKey(lesson, filterKanjiOnly, filterReviewOnly) {
  return `${lesson}|k:${filterKanjiOnly ? 1 : 0}|r:${filterReviewOnly ? 1 : 0}`;
}

function getReviewSnapshotKey(lesson, filterKanjiOnly) {
  return `${lesson}|k:${filterKanjiOnly ? 1 : 0}`;
}

function normalizeDeckEntry(entry) {
  if (!entry || typeof entry !== 'object') {
    return { currentIndex: 0, shuffleSeed: null };
  }
  return {
    currentIndex:
      Number.isInteger(entry.currentIndex) && entry.currentIndex >= 0 ? entry.currentIndex : 0,
    shuffleSeed:
      Number.isInteger(entry.shuffleSeed) && entry.shuffleSeed > 0 ? entry.shuffleSeed : null,
  };
}

function loadVocabSession(sessionKey) {
  const defaults = {
    selectedLesson: 'all',
    studyMode: 'flashcard',
    filterKanjiOnly: false,
    filterReviewOnly: false,
    deckStates: {},
    reviewSession: null,
    reviewFilterSnapshots: {},
  };
  if (!sessionKey) return defaults;
  try {
    const raw = localStorage.getItem(sessionKey);
    if (!raw) return defaults;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return defaults;

    const selectedLesson = typeof saved.selectedLesson === 'string' ? saved.selectedLesson : 'all';
    const studyMode = ['flashcard', 'quiz', 'listen', 'typing'].includes(saved.studyMode)
      ? saved.studyMode
      : 'flashcard';
    const filterKanjiOnly = Boolean(saved.filterKanjiOnly);
    const filterReviewOnly = Boolean(saved.filterReviewOnly);

    const deckStates = {};
    if (saved.deckStates && typeof saved.deckStates === 'object') {
      Object.entries(saved.deckStates).forEach(([key, value]) => {
        deckStates[key] = normalizeDeckEntry(value);
      });
    }

    const activeKey = getDeckStateKey(selectedLesson, filterKanjiOnly, filterReviewOnly);
    if (!deckStates[activeKey] && Number.isInteger(saved.currentIndex) && saved.currentIndex > 0) {
      deckStates[activeKey] = {
        currentIndex: saved.currentIndex,
        shuffleSeed:
          Number.isInteger(saved.shuffleSeed) && saved.shuffleSeed > 0 ? saved.shuffleSeed : null,
      };
    }

    let reviewSession = null;
    if (
      saved.reviewSession &&
      typeof saved.reviewSession === 'object' &&
      Array.isArray(saved.reviewSession.ids) &&
      saved.reviewSession.ids.length > 0
    ) {
      reviewSession = {
        ids: saved.reviewSession.ids,
        ...normalizeDeckEntry(saved.reviewSession),
      };
    }

    const reviewFilterSnapshots = {};
    if (saved.reviewFilterSnapshots && typeof saved.reviewFilterSnapshots === 'object') {
      Object.entries(saved.reviewFilterSnapshots).forEach(([key, ids]) => {
        if (Array.isArray(ids)) {
          reviewFilterSnapshots[key] = ids;
        }
      });
    }

    return {
      selectedLesson,
      studyMode,
      filterKanjiOnly,
      filterReviewOnly,
      deckStates,
      reviewSession,
      reviewFilterSnapshots,
    };
  } catch {
    return defaults;
  }
}

const STUDY_MODES = [
  { id: 'flashcard', label: 'Thẻ lật', Icon: Layers },
  { id: 'quiz', label: 'Trắc nghiệm', Icon: ListChecks },
  { id: 'listen', label: 'Nghe chọn', Icon: Headphones },
  { id: 'typing', label: 'Gõ từ', Icon: Keyboard },
];

export default function VocabPractice({
  level = 'N5',
  username,
  routeLesson = null,
  routeStudyMode = null,
  onRouteChange,
  onSwitchToN5,
  showFurigana,
  setShowFurigana,
  speech,
  speed,
  setSpeed,
}) {
  const levelData = useMemo(() => getLevelData(level), [level]);
  const [loadedVocab, setLoadedVocab] = useState(() => getCachedLevelVocabulary(level));
  const [loadError, setLoadError] = useState('');
  const vocabData = useMemo(() => loadedVocab || [], [loadedVocab]);
  const isVocabLoading = loadedVocab === null && !loadError;

  useEffect(() => {
    if (loadedVocab !== null) return;
    let alive = true;
    loadLevelVocabulary(level)
      .then((data) => {
        if (alive) setLoadedVocab(data);
      })
      .catch((err) => {
        if (alive) setLoadError(err?.message || 'Không thể tải dữ liệu từ vựng.');
      });
    return () => {
      alive = false;
    };
  }, [level, loadedVocab]);

  const vocabStatusKey = getUserStorageKey(levelData.storageKeys.vocabStatus, username);
  const vocabDirectionKey = getUserStorageKey(levelData.storageKeys.vocabDirection, username);
  const vocabSessionKey = getUserStorageKey(levelData.storageKeys.vocabSession, username);
  const lessons = useMemo(() => getLessonNumbers(vocabData), [vocabData]);
  const lessonRangeLabel = useMemo(() => getLessonRangeLabel(lessons), [lessons]);

  const initialSession = useMemo(() => loadVocabSession(vocabSessionKey), [vocabSessionKey]);

  const [selectedLesson, setSelectedLesson] = useState(
    () => routeLesson || initialSession.selectedLesson
  );
  const [studyMode, setStudyMode] = useState(
    () => routeStudyMode || initialSession.studyMode || 'flashcard'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [filterReviewOnly, setFilterReviewOnly] = useState(initialSession.filterReviewOnly);
  const [filterKanjiOnly, setFilterKanjiOnly] = useState(initialSession.filterKanjiOnly);
  const [customVocab, setCustomVocab] = useState(() => (level === 'N5' ? getCustomVocab() : []));
  const [deletedIds, setDeletedIds] = useState(() => getDeletedVocabIds(level));
  const [editedMap, setEditedMap] = useState(() => getEditedVocabMap(level));
  const [editingWord, setEditingWord] = useState(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [editForm, setEditForm] = useState({
    word_jp: '',
    reading: '',
    han_viet: '',
    meaning_vi: '',
    topic: '',
    example_jp: '',
    example_vi: '',
  });

  const [vocabStatus, setVocabStatus] = useState(() => {
    try {
      const saved = localStorage.getItem(vocabStatusKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [vocabSrs, setVocabSrs] = useState(() => loadVocabSrsMap(level, username));
  const [srsTick, setSrsTick] = useState(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(vocabStatusKey, JSON.stringify(vocabStatus));
    } catch {
      // ignore storage error
    }
  }, [vocabStatus, vocabStatusKey]);

  useEffect(() => {
    saveVocabSrsMap(level, username, vocabSrs);
  }, [level, username, vocabSrs]);

  // Sync URL route whenever selectedLesson or studyMode changes
  useEffect(() => {
    onRouteChange?.({ lesson: selectedLesson, studyMode });
  }, [selectedLesson, studyMode, onRouteChange]);

  // ==========================================
  // FLASHCARD STATE
  // ==========================================
  const [deckStates, setDeckStates] = useState(initialSession.deckStates);
  const [reviewSession, setReviewSession] = useState(initialSession.reviewSession); // null | { ids, currentIndex, shuffleSeed, isSrs }
  const [reviewFilterSnapshots, setReviewFilterSnapshots] = useState(() => {
    const snaps = { ...initialSession.reviewFilterSnapshots };
    if (initialSession.filterReviewOnly && vocabData.length > 0) {
      const initSnapKey = getReviewSnapshotKey(
        initialSession.selectedLesson,
        initialSession.filterKanjiOnly
      );
      if (!Array.isArray(snaps[initSnapKey])) {
        let list = vocabData.filter((item) => !deletedIds.has(item.id));
        if (initialSession.selectedLesson === 'custom') {
          list = customVocab;
        } else if (initialSession.selectedLesson === 'all') {
          list = customVocab.length > 0 ? [...customVocab, ...list] : list;
        } else {
          const lessonNum = Number(initialSession.selectedLesson);
          list = list.filter((item) => item.lesson === lessonNum);
        }
        if (initialSession.filterKanjiOnly) {
          list = list.filter((item) => hasKanjiChar(item.word_jp));
        }
        snaps[initSnapKey] = list
          .filter((item) => vocabStatus[item.id] === 'review')
          .map((item) => item.id);
      }
    }
    return snaps;
  });
  const [searchDeckState, setSearchDeckState] = useState({ currentIndex: 0, shuffleSeed: null });
  const [isFlipped, setIsFlipped] = useState(false);
  const [localShowFurigana, setLocalShowFurigana] = useState(showFurigana);
  const effectiveShowFurigana = setShowFurigana ? showFurigana : localShowFurigana;
  const [isFlashcardCompleted, setIsFlashcardCompleted] = useState(false);
  const [cardDirection, setCardDirection] = useState(() => {
    try {
      const saved = localStorage.getItem(vocabDirectionKey);
      return saved === 'vi-jp' ? 'vi-jp' : 'jp-vi';
    } catch {
      return 'jp-vi';
    }
  });
  const [cardAnimKey, setCardAnimKey] = useState(0);
  const [slideDirection, setSlideDirection] = useState('next');
  const [copiedKey, setCopiedKey] = useState(null);
  const copyTimerRef = useRef(null);
  const moreMenuRef = useRef(null);

  // Touch swipe state for Mobile
  const touchStartRef = useRef(null);
  const [swipeDx, setSwipeDx] = useState(0);

  const isSearching = searchQuery.trim().length > 0;
  const activeScopeKey = getDeckStateKey(selectedLesson, filterKanjiOnly, filterReviewOnly);
  const reviewSessionIds = reviewSession ? reviewSession.ids : null;
  const activeDeckState = reviewSession
    ? reviewSession
    : isSearching
      ? searchDeckState
      : deckStates[activeScopeKey] || { currentIndex: 0, shuffleSeed: null };
  const currentIndex = activeDeckState.currentIndex;
  const shuffleSeed = activeDeckState.shuffleSeed;

  const updateActiveDeckState = useCallback(
    (updater) => {
      if (reviewSession) {
        setReviewSession((prev) => {
          if (!prev) return prev;
          const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
          return {
            ...prev,
            currentIndex: Math.max(0, next.currentIndex ?? prev.currentIndex),
            shuffleSeed: next.shuffleSeed !== undefined ? next.shuffleSeed : prev.shuffleSeed,
          };
        });
        return;
      }

      if (isSearching) {
        setSearchDeckState((prev) => {
          const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
          return {
            currentIndex: Math.max(0, next.currentIndex ?? prev.currentIndex),
            shuffleSeed: next.shuffleSeed !== undefined ? next.shuffleSeed : prev.shuffleSeed,
          };
        });
        return;
      }

      setDeckStates((prev) => {
        const current = prev[activeScopeKey] || { currentIndex: 0, shuffleSeed: null };
        const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
        return {
          ...prev,
          [activeScopeKey]: {
            currentIndex: Math.max(0, next.currentIndex ?? current.currentIndex),
            shuffleSeed: next.shuffleSeed !== undefined ? next.shuffleSeed : current.shuffleSeed,
          },
        };
      });
    },
    [reviewSession, isSearching, activeScopeKey]
  );

  const setCurrentIndex = useCallback(
    (nextIndexOrFn) => {
      updateActiveDeckState((prev) => ({
        ...prev,
        currentIndex:
          typeof nextIndexOrFn === 'function'
            ? nextIndexOrFn(prev.currentIndex)
            : nextIndexOrFn,
      }));
    },
    [updateActiveDeckState]
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Close `⋯` menu when clicking outside
  useEffect(() => {
    if (!showMoreMenu) return undefined;
    const onDocClick = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showMoreMenu]);

  useEffect(() => {
    try {
      localStorage.setItem(vocabDirectionKey, cardDirection);
    } catch {
      // Ignore storage error
    }
  }, [cardDirection, vocabDirectionKey]);

  useEffect(() => {
    if (!vocabSessionKey) return;
    try {
      const activeEntry = deckStates[activeScopeKey] || { currentIndex: 0, shuffleSeed: null };
      localStorage.setItem(
        vocabSessionKey,
        JSON.stringify({
          selectedLesson,
          studyMode,
          currentIndex: activeEntry.currentIndex,
          shuffleSeed: activeEntry.shuffleSeed,
          filterKanjiOnly,
          filterReviewOnly,
          deckStates,
          reviewSession,
          reviewFilterSnapshots,
        })
      );
    } catch {
      // Ignore storage error
    }
  }, [
    vocabSessionKey,
    selectedLesson,
    studyMode,
    filterKanjiOnly,
    filterReviewOnly,
    deckStates,
    reviewSession,
    reviewFilterSnapshots,
    activeScopeKey,
  ]);

  const handleToggleFurigana = useCallback(() => {
    if (setShowFurigana) {
      setShowFurigana((prev) => !prev);
    } else {
      setLocalShowFurigana((prev) => !prev);
    }
  }, [setShowFurigana]);

  const handleToggleDirection = () => {
    setCardDirection((prev) => (prev === 'jp-vi' ? 'vi-jp' : 'jp-vi'));
    setIsFlipped(false);
  };

  const handleCopyText = useCallback(async (text, key) => {
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignore clipboard error
    }
  }, []);

  const handleCardFlipClick = () => {
    const selected = window.getSelection ? window.getSelection().toString().trim() : '';
    if (selected.length > 0) return;
    setIsFlipped((prev) => !prev);
  };

  const activeBaseVocab = useMemo(
    () =>
      vocabData
        .filter((item) => !deletedIds.has(item.id))
        .map((item) => (editedMap[item.id] ? { ...item, ...editedMap[item.id] } : item)),
    [vocabData, deletedIds, editedMap]
  );

  const baseScopeVocab = useMemo(() => {
    let list = activeBaseVocab;

    if (selectedLesson === 'custom') {
      list = customVocab;
    } else if (selectedLesson === 'all') {
      list = customVocab.length > 0 ? [...customVocab, ...activeBaseVocab] : activeBaseVocab;
    } else {
      const lessonNum = Number(selectedLesson);
      list = list.filter((item) => item.lesson === lessonNum);
    }

    if (filterKanjiOnly) {
      list = list.filter((item) => hasKanjiChar(item.word_jp));
    }

    if (deferredSearchQuery.trim()) {
      const q = deferredSearchQuery.toLowerCase().trim();
      list = list.filter(
        (item) =>
          (item.word_jp && item.word_jp.toLowerCase().includes(q)) ||
          (item.reading && item.reading.toLowerCase().includes(q)) ||
          (item.meaning_vi && item.meaning_vi.toLowerCase().includes(q)) ||
          (item.han_viet && item.han_viet.toLowerCase().includes(q)) ||
          (item.topic && item.topic.toLowerCase().includes(q))
      );
    }

    return list;
  }, [activeBaseVocab, selectedLesson, filterKanjiOnly, deferredSearchQuery, customVocab]);

  const buildReviewSnapshotForScope = useCallback(
    (targetLesson, targetKanjiOnly, statusMap = vocabStatus) => {
      let list = activeBaseVocab;
      if (targetLesson === 'custom') {
        list = customVocab;
      } else if (targetLesson === 'all') {
        list = customVocab.length > 0 ? [...customVocab, ...activeBaseVocab] : activeBaseVocab;
      } else {
        const lessonNum = Number(targetLesson);
        list = list.filter((item) => item.lesson === lessonNum);
      }
      if (targetKanjiOnly) {
        list = list.filter((item) => hasKanjiChar(item.word_jp));
      }
      return list.filter((item) => statusMap[item.id] === 'review').map((item) => item.id);
    },
    [activeBaseVocab, customVocab, vocabStatus]
  );

  const activeReviewSnapshotKey = getReviewSnapshotKey(selectedLesson, filterKanjiOnly);
  const activeReviewSnapshotIds =
    filterReviewOnly && !reviewSessionIds ? reviewFilterSnapshots[activeReviewSnapshotKey] : null;

  const filteredVocab = useMemo(() => {
    let list = baseScopeVocab;

    if (reviewSessionIds) {
      const idSet = new Set(reviewSessionIds);
      const mapById = new Map(baseScopeVocab.map((item) => [item.id, item]));
      list = reviewSessionIds
        .map((id) => mapById.get(id))
        .filter((item) => item && idSet.has(item.id));
    } else if (filterReviewOnly) {
      if (Array.isArray(activeReviewSnapshotIds)) {
        const idSet = new Set(activeReviewSnapshotIds);
        const mapById = new Map(baseScopeVocab.map((item) => [item.id, item]));
        list = activeReviewSnapshotIds
          .map((id) => mapById.get(id))
          .filter((item) => item && idSet.has(item.id));
      } else {
        list = baseScopeVocab.filter((item) => vocabStatus[item.id] === 'review');
      }
    }

    if (shuffleSeed !== null) {
      return sortWithSeed(list, shuffleSeed, (item) => item.id);
    }

    return list;
  }, [
    baseScopeVocab,
    reviewSessionIds,
    filterReviewOnly,
    activeReviewSnapshotIds,
    vocabStatus,
    shuffleSeed,
  ]);

  const safeIndex =
    filteredVocab.length === 0 ? 0 : Math.min(currentIndex, filteredVocab.length - 1);
  const currentWord = filteredVocab[safeIndex] || null;

  const dueSrsIds = useMemo(
    () => getDueVocabIds(vocabSrs, baseScopeVocab, vocabStatus, srsTick),
    [vocabSrs, baseScopeVocab, vocabStatus, srsTick]
  );

  const scopeStats = useMemo(() => {
    let mastered = 0;
    let review = 0;
    const unmasteredList = [];
    const reviewOnlyList = [];

    for (const item of baseScopeVocab) {
      const st = vocabStatus[item.id];
      if (st === 'mastered') {
        mastered++;
      } else {
        if (st === 'review') {
          review++;
          reviewOnlyList.push(item);
        }
        unmasteredList.push(item);
      }
    }

    const unseenList = unmasteredList.filter((item) => vocabStatus[item.id] !== 'review');
    const orderedUnmastered = [...reviewOnlyList, ...unseenList];

    return {
      total: baseScopeVocab.length,
      mastered,
      review,
      unseen: unseenList.length,
      unmasteredList: orderedUnmastered,
    };
  }, [baseScopeVocab, vocabStatus]);

  const triggerCardTransition = useCallback((direction) => {
    setSlideDirection(direction);
    setCardAnimKey((k) => k + 1);
    setIsFlipped(false);
    setSwipeDx(0);
  }, []);

  const handleNextCard = useCallback(() => {
    if (filteredVocab.length === 0 || safeIndex + 1 >= filteredVocab.length) return;
    triggerCardTransition('next');
    setCurrentIndex(safeIndex + 1);
  }, [filteredVocab.length, safeIndex, triggerCardTransition, setCurrentIndex]);

  const handlePrevCard = useCallback(() => {
    if (filteredVocab.length === 0 || safeIndex <= 0) return;
    triggerCardTransition('prev');
    setCurrentIndex(safeIndex - 1);
  }, [filteredVocab.length, safeIndex, triggerCardTransition, setCurrentIndex]);

  const handleShuffleDeck = () => {
    if (filteredVocab.length <= 1) return;
    const nextSeed = createRandomSeed(shuffleSeed);
    updateActiveDeckState({
      currentIndex: 0,
      shuffleSeed: nextSeed,
    });
    setIsFlashcardCompleted(false);
    triggerCardTransition('next');
  };

  const handleResetOrder = () => {
    updateActiveDeckState({
      currentIndex: 0,
      shuffleSeed: null,
    });
    setIsFlashcardCompleted(false);
    triggerCardTransition('prev');
  };

  const handleDeleteCard = useCallback(
    (word) => {
      if (!word) return;
      setShowMoreMenu(false);
      if (
        !window.confirm(
          `Xóa vĩnh viễn thẻ "${word.word_jp}" (${word.meaning_vi})?\nThẻ này sẽ không còn trong dữ liệu nữa.`
        )
      ) {
        return;
      }

      const isCustom =
        String(word.id).startsWith('custom_') ||
        customVocab.some((item) => item.id === word.id);

      if (isCustom) {
        setCustomVocab(removeCustomVocab(word.id));
      } else {
        setDeletedIds(addDeletedVocabId(word.id, level));
      }

      setVocabStatus((prev) => {
        if (!(word.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[word.id];
        return copy;
      });

      setReviewFilterSnapshots((prev) => {
        const snapKey = getReviewSnapshotKey(selectedLesson, filterKanjiOnly);
        if (!Array.isArray(prev[snapKey])) return prev;
        return {
          ...prev,
          [snapKey]: prev[snapKey].filter((id) => id !== word.id),
        };
      });

      if (reviewSession) {
        const nextIds = reviewSession.ids.filter((id) => id !== word.id);
        if (nextIds.length === 0) {
          setReviewSession(null);
          setIsFlashcardCompleted(true);
        } else {
          setReviewSession((prev) =>
            prev
              ? {
                  ...prev,
                  ids: nextIds,
                  currentIndex: Math.min(prev.currentIndex, nextIds.length - 1),
                }
              : null
          );
          triggerCardTransition('next');
        }
        return;
      }

      const nextLen = filteredVocab.length - 1;
      if (nextLen > 0) {
        setCurrentIndex((prev) => Math.min(prev, nextLen - 1));
        triggerCardTransition('next');
      } else {
        setCurrentIndex(0);
      }
    },
    [
      customVocab,
      level,
      selectedLesson,
      filterKanjiOnly,
      reviewSession,
      filteredVocab.length,
      triggerCardTransition,
      setCurrentIndex,
    ]
  );

  const handleOpenEditModal = useCallback((word) => {
    if (!word) return;
    setShowMoreMenu(false);
    setEditingWord(word);
    setEditForm({
      word_jp: word.word_jp || '',
      reading: word.reading || '',
      han_viet: word.han_viet || '',
      meaning_vi: word.meaning_vi || '',
      topic: word.topic || '',
      example_jp: word.example_jp || '',
      example_vi: word.example_vi || '',
    });
  }, []);

  const handleSaveEditCard = (e) => {
    e.preventDefault();
    if (!editingWord) return;
    const trimmedWord = editForm.word_jp.trim();
    const trimmedMeaning = editForm.meaning_vi.trim();
    if (!trimmedWord || !trimmedMeaning) return;

    const patch = {
      word_jp: trimmedWord,
      reading: editForm.reading.trim() || trimmedWord,
      han_viet: editForm.han_viet.trim(),
      meaning_vi: trimmedMeaning,
      topic: editForm.topic.trim(),
      example_jp: editForm.example_jp.trim(),
      example_vi: editForm.example_vi.trim(),
    };

    const isCustom =
      String(editingWord.id).startsWith('custom_') ||
      customVocab.some((item) => item.id === editingWord.id);

    if (isCustom) {
      setCustomVocab(updateCustomVocabItem(editingWord.id, patch));
    } else {
      setEditedMap(saveEditedVocabItem(editingWord.id, patch, level));
    }

    setEditingWord(null);
  };

  const handleRestoreDefaultCard = () => {
    if (!editingWord) return;
    setEditedMap(removeEditedVocabItem(editingWord.id, level));
    setEditingWord(null);
  };

  // Ghi nhận kết quả học chung (cho cả Flashcard, Trắc nghiệm, Nghe chọn, Gõ từ) -> cập nhật trạng thái + lịch SRS + XP & Streak
  const recordWordStudyOutcome = useCallback(
    (wordId, { correct, assisted = false, mode = 'flashcard' }) => {
      if (wordId === undefined || wordId === null) return 0;
      const now = Date.now();
      const nextStatus = correct && !assisted ? 'mastered' : 'review';

      setVocabStatus((prev) => ({
        ...prev,
        [wordId]: nextStatus,
      }));
      setVocabSrs((prev) => updateVocabSrsEntry(prev, wordId, { correct, assisted }, now));
      setSrsTick(now);

      if (correct && !assisted) {
        return awardVocabStudyXp(username, { level, wordId, mode, xp: 2 }, now) || 0;
      }
      return 0;
    },
    [username, level]
  );

  // Đánh dấu "Đã nhớ" / "Cần ôn lại" trên Flashcard
  const handleMarkAndAdvance = useCallback(
    (wordId, newStatus) => {
      if (!wordId) return;

      if (filterReviewOnly && !reviewSession && !Array.isArray(activeReviewSnapshotIds)) {
        const currentIds = filteredVocab.map((item) => item.id);
        setReviewFilterSnapshots((prev) => ({
          ...prev,
          [activeReviewSnapshotKey]: currentIds,
        }));
      }

      const isMastered = newStatus === 'mastered';
      recordWordStudyOutcome(wordId, {
        correct: isMastered,
        assisted: false,
        mode: 'flashcard',
      });
      setIsFlipped(false);
      setSwipeDx(0);

      const updatedStatus = {
        ...vocabStatus,
        [wordId]: newStatus,
      };

      if (safeIndex + 1 < filteredVocab.length) {
        triggerCardTransition('next');
        setCurrentIndex(safeIndex + 1);
      } else {
        setIsFlashcardCompleted(true);
        const remainingNotMastered = filterReviewOnly
          ? filteredVocab.filter((item) => updatedStatus[item.id] !== 'mastered')
          : baseScopeVocab.filter((item) => updatedStatus[item.id] !== 'mastered');
        if (remainingNotMastered.length === 0 && filteredVocab.length > 0) {
          confetti({ particleCount: 100, spread: 72, origin: { y: 0.6 } });
        }
      }
    },
    [
      filterReviewOnly,
      reviewSession,
      activeReviewSnapshotIds,
      activeReviewSnapshotKey,
      filteredVocab,
      recordWordStudyOutcome,
      vocabStatus,
      safeIndex,
      triggerCardTransition,
      setCurrentIndex,
      baseScopeVocab,
    ]
  );

  // Mobile Touch Swipe Handlers (Vuốt phải = Đã nhớ, Vuốt trái = Cần ôn lại)
  const handleTouchStart = (e) => {
    if (!currentWord || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      lockedAxis: null,
    };
  };

  const handleTouchMove = (e) => {
    const start = touchStartRef.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.lockedAxis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      start.lockedAxis = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
    }

    if (start.lockedAxis === 'x') {
      setSwipeDx(Math.max(-130, Math.min(130, dx)));
    }
  };

  const handleTouchEnd = () => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.lockedAxis !== 'x' || !currentWord) {
      setSwipeDx(0);
      return;
    }
    if (swipeDx >= 68) {
      handleMarkAndAdvance(currentWord.id, 'mastered');
    } else if (swipeDx <= -68) {
      handleMarkAndAdvance(currentWord.id, 'review');
    } else {
      setSwipeDx(0);
    }
  };

  const handleStartReviewUnmastered = (shouldShuffle = false) => {
    const ids = scopeStats.unmasteredList.map((item) => item.id);
    if (ids.length === 0) return;
    setStudyMode('flashcard');
    setFilterReviewOnly(false);
    setReviewSession({
      ids,
      currentIndex: 0,
      shuffleSeed: shouldShuffle ? createRandomSeed() : null,
      isSrs: false,
    });
    setIsFlashcardCompleted(false);
    triggerCardTransition('next');
  };

  const handleStartSrsDueSession = () => {
    const ids = getDueVocabIds(vocabSrs, baseScopeVocab, vocabStatus, Date.now());
    if (ids.length === 0) return;
    setStudyMode('flashcard');
    setFilterReviewOnly(false);
    setReviewSession({
      ids,
      currentIndex: 0,
      shuffleSeed: null,
      isSrs: true,
    });
    setIsFlashcardCompleted(false);
    triggerCardTransition('next');
  };

  const handleRestartFlashcardDeck = (shouldShuffle = false) => {
    const targetKey = getDeckStateKey(selectedLesson, filterKanjiOnly, false);
    const nextSeed = shouldShuffle
      ? createRandomSeed(deckStates[targetKey]?.shuffleSeed ?? null)
      : null;

    setReviewSession(null);
    setFilterReviewOnly(false);
    setSearchDeckState({ currentIndex: 0, shuffleSeed: nextSeed });
    setDeckStates((prev) => ({
      ...prev,
      [targetKey]: {
        currentIndex: 0,
        shuffleSeed: nextSeed,
      },
    }));
    setIsFlashcardCompleted(false);
    triggerCardTransition('next');
  };

  const handleResetScopeProgress = () => {
    setVocabStatus((prev) => {
      const next = { ...prev };
      baseScopeVocab.forEach((item) => {
        delete next[item.id];
      });
      return next;
    });
    setVocabSrs((prev) => {
      const next = { ...prev };
      baseScopeVocab.forEach((item) => {
        delete next[String(item.id)];
      });
      return next;
    });
    setSrsTick(Date.now());
    const normalKey = getDeckStateKey(selectedLesson, filterKanjiOnly, false);
    const reviewKey = getDeckStateKey(selectedLesson, filterKanjiOnly, true);
    const snapKey = getReviewSnapshotKey(selectedLesson, filterKanjiOnly);
    setReviewSession(null);
    setFilterReviewOnly(false);
    setSearchDeckState({ currentIndex: 0, shuffleSeed: null });
    setReviewFilterSnapshots((prev) => {
      const next = { ...prev };
      delete next[snapKey];
      return next;
    });
    setDeckStates((prev) => ({
      ...prev,
      [normalKey]: { currentIndex: 0, shuffleSeed: null },
      [reviewKey]: { currentIndex: 0, shuffleSeed: null },
    }));
    setIsFlashcardCompleted(false);
    triggerCardTransition('next');
  };

  const handleConfirmResetCards = () => {
    setShowMoreMenu(false);
    const scopeLabel =
      selectedLesson === 'all'
        ? `tất cả ${lessonRangeLabel}`
        : selectedLesson === 'custom'
          ? 'kho Tự thêm'
          : `Bài ${selectedLesson}`;

    if (scopeStats.mastered > 0 || scopeStats.review > 0) {
      if (
        !window.confirm(
          `Reset trạng thái (Đã nhớ / Cần ôn / Lịch SRS) của ${scopeLabel} về 0 và quay lại thẻ đầu tiên?`
        )
      ) {
        return;
      }
      handleResetScopeProgress();
      return;
    }

    handleRestartFlashcardDeck(false);
  };

  const keydownRef = useRef(null);
  useEffect(() => {
    keydownRef.current = {
      isDisabled: studyMode !== 'flashcard' || isFlashcardCompleted || Boolean(editingWord),
      handleNextCard,
      handlePrevCard,
      handleToggleFurigana,
      currentWord,
      speed,
      speech,
    };
  });

  useEffect(() => {
    const handleKeyDown = (e) => {
      const ctx = keydownRef.current;
      if (!ctx || ctx.isDisabled) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        ctx.handleNextCard();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        ctx.handlePrevCard();
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key.toLowerCase() === 's' && ctx.currentWord) {
        e.preventDefault();
        ctx.speech.speak(ctx.currentWord.reading || ctx.currentWord.word_jp, ctx.speed);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        ctx.handleToggleFurigana();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const switchDeckView = () => {
    setIsFlipped(false);
    setIsFlashcardCompleted(false);
    setReviewSession(null);
    setShowMoreMenu(false);
    setCardAnimKey((k) => k + 1);
  };

  const handleSelectLesson = (lessonVal) => {
    if (lessonVal === selectedLesson && !reviewSession && !isFlashcardCompleted) {
      return;
    }
    if (filterReviewOnly) {
      const nextSnapKey = getReviewSnapshotKey(lessonVal, filterKanjiOnly);
      setReviewFilterSnapshots((prev) => {
        if (Array.isArray(prev[nextSnapKey]) && prev[nextSnapKey].length > 0) return prev;
        return {
          ...prev,
          [nextSnapKey]: buildReviewSnapshotForScope(lessonVal, filterKanjiOnly),
        };
      });
    }
    setSelectedLesson(lessonVal);
    switchDeckView();
  };

  const lessonNumber = Number(selectedLesson);
  const currentLessonPos = lessons.indexOf(lessonNumber);
  const hasNextLesson =
    !Number.isNaN(lessonNumber) && currentLessonPos !== -1 && currentLessonPos < lessons.length - 1;

  if (isVocabLoading) {
    return (
      <div className="max-w-4xl mx-auto jpd-card p-12 text-center text-[var(--kb-muted)] text-sm animate-fadeIn">
        <div className="w-8 h-8 border-2 border-[var(--kb-green)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="font-medium">Đang tải từ vựng {level}...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-4xl mx-auto jpd-card p-10 text-center space-y-3">
        <p className="text-sm font-bold text-[var(--kb-err-text)]">{loadError}</p>
        <button
          onClick={() => {
            setLoadError('');
            setLoadedVocab(null);
          }}
          className="jpd-btn-primary px-4 py-2 text-xs"
        >
          Thử tải lại
        </button>
      </div>
    );
  }

  if (vocabData.length === 0 && customVocab.length === 0) {
    return (
      <EmptyLevelState
        level={level}
        tabLabel="Từ vựng"
        filePaths={[levelData.filePaths.vocabulary]}
        onSwitchToN5={onSwitchToN5}
      />
    );
  }

  const currentSrsRec = currentWord ? vocabSrs[String(currentWord.id)] : null;
  const currentSrsLabel = currentSrsRec ? formatVocabNextReview(currentSrsRec, srsTick) : null;

  return (
    <div className="space-y-4 max-w-5xl mx-auto animate-fadeIn">
      {/* ==================== UNIFIED TOP STUDIO BAR ==================== */}
      <div className="jpd-card p-4 sm:p-5 space-y-3.5">
        {/* Row 1: Title + Stats Pills + 4 Study Modes */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kb-border)] pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="jpd-serif text-base sm:text-xl font-bold text-[var(--kb-text)] leading-tight">
                  Từ vựng {level}
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {scopeStats.mastered}/{scopeStats.total}
                  </span>
                </span>
                {scopeStats.review > 0 && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] inline-flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    <span>Cần ôn: {scopeStats.review}</span>
                  </span>
                )}
                {dueSrsIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleStartSrsDueSession}
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg text-white bg-[var(--kb-badge-due)] hover:brightness-105 inline-flex items-center gap-1 transition-all"
                    title="Bấm để ôn ngay các từ vựng đến hạn lặp lại ngắt quãng (SRS)"
                  >
                    <Clock className="w-3 h-3" />
                    <span>Đến hạn SRS ({dueSrsIds.length})</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[var(--kb-muted)] truncate mt-0.5">
                {levelData.sourceLabel} · {vocabData.length} từ ({lessonRangeLabel})
              </p>
            </div>
          </div>

          {/* 4 Study Mode Switcher */}
          <div
            role="tablist"
            aria-label="Chế độ luyện từ vựng"
            className="flex items-center gap-1 p-1 rounded-2xl bg-[var(--kb-bg)] border border-[var(--kb-border)] overflow-x-auto no-scrollbar max-w-full"
          >
            {STUDY_MODES.map(({ id, label, Icon }) => {
              const active = studyMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStudyMode(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[var(--kb-green)] text-white shadow-2xs'
                      : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Mobile Quick-Select + Horizontal Scrollable Lesson Strip */}
        <div className="flex items-start gap-2">
          {/* Mobile Compact Dropdown */}
          <select
            aria-label="Chọn nhanh bài học"
            value={selectedLesson}
            onChange={(e) => handleSelectLesson(e.target.value)}
            className="sm:hidden mt-0.5 px-3 py-1.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-xs font-bold text-[var(--kb-text)] shrink-0"
          >
            <option value="all">Tất cả ({lessonRangeLabel})</option>
            {customVocab.length > 0 && (
              <option value="custom">Tự thêm ({customVocab.length})</option>
            )}
            {lessons.map((num) => (
              <option key={num} value={String(num)}>
                Bài {num}
              </option>
            ))}
          </select>

          {/* Horizontal Scrollable Pill Strip with visible pill scrollbar + drag/wheel scroll */}
          <HorizontalScrollStrip
            activeKey={`${level}-${selectedLesson}`}
            ariaLabel="Danh sách bài học"
            className="flex items-center gap-1.5 pt-0.5 pb-2.5 flex-1 min-w-0"
          >
            <button
              type="button"
              data-active={selectedLesson === 'all' ? 'true' : undefined}
              onClick={() => handleSelectLesson('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                selectedLesson === 'all'
                  ? 'bg-[var(--kb-green)] text-white'
                  : 'bg-[var(--kb-bg)] text-[var(--kb-muted)] border border-[var(--kb-border)] hover:border-[var(--kb-green)] hover:text-[var(--kb-text)]'
              }`}
            >
              Tất cả ({lessonRangeLabel})
            </button>

            {customVocab.length > 0 && (
              <button
                type="button"
                data-active={selectedLesson === 'custom' ? 'true' : undefined}
                onClick={() => handleSelectLesson('custom')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all inline-flex items-center gap-1.5 shrink-0 ${
                  selectedLesson === 'custom'
                    ? 'bg-[#bc5452] text-white'
                    : 'bg-[var(--kb-hint-bg)] text-[var(--kb-hint-text)] border border-[var(--kb-border)] hover:border-[#bc5452]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tự thêm ({customVocab.length})</span>
              </button>
            )}

            {lessons.map((num) => (
              <button
                key={num}
                type="button"
                data-active={selectedLesson === String(num) ? 'true' : undefined}
                onClick={() => handleSelectLesson(String(num))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                  selectedLesson === String(num)
                    ? 'bg-[var(--kb-green)] text-white'
                    : 'bg-[var(--kb-bg)] text-[var(--kb-muted)] border border-[var(--kb-border)] hover:border-[var(--kb-green)] hover:text-[var(--kb-text)]'
                }`}
              >
                Bài {num}
              </button>
            ))}
          </HorizontalScrollStrip>
        </div>

        {/* Row 3: Search + Focused Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[190px] sm:max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--kb-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchDeckState({ currentIndex: 0, shuffleSeed: null });
                setIsFlipped(false);
                setIsFlashcardCompleted(false);
                setCardAnimKey((k) => k + 1);
              }}
              placeholder="Tìm Kanji, Kana, Tiếng Việt..."
              className="w-full pl-8.5 pr-7 py-1.5 text-xs bg-[var(--kb-bg)] text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] border border-[var(--kb-border-strong)] rounded-xl focus:outline-none focus:border-[var(--kb-green)] focus:bg-[var(--kb-surface)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchDeckState({ currentIndex: 0, shuffleSeed: null });
                  setIsFlipped(false);
                  setIsFlashcardCompleted(false);
                  setCardAnimKey((k) => k + 1);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--kb-subtle)] hover:text-[var(--kb-text)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const nextKanjiOnly = !filterKanjiOnly;
              if (filterReviewOnly) {
                const nextSnapKey = getReviewSnapshotKey(selectedLesson, nextKanjiOnly);
                setReviewFilterSnapshots((prev) => {
                  if (Array.isArray(prev[nextSnapKey]) && prev[nextSnapKey].length > 0) {
                    return prev;
                  }
                  return {
                    ...prev,
                    [nextSnapKey]: buildReviewSnapshotForScope(selectedLesson, nextKanjiOnly),
                  };
                });
              }
              setFilterKanjiOnly(nextKanjiOnly);
              switchDeckView();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              filterKanjiOnly
                ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border-strong)] hover:border-[var(--kb-green)]'
            }`}
            title="Chỉ hiển thị các từ có chứa chữ Hán"
          >
            <span className="jpd-kanji font-bold text-xs leading-none">漢</span>
            <span>Có chữ Hán</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const nextReviewOnly = !filterReviewOnly;
              if (nextReviewOnly) {
                const snapKey = getReviewSnapshotKey(selectedLesson, filterKanjiOnly);
                const ids = buildReviewSnapshotForScope(selectedLesson, filterKanjiOnly);
                const reviewDeckKey = getDeckStateKey(selectedLesson, filterKanjiOnly, true);
                setReviewFilterSnapshots((prev) => ({
                  ...prev,
                  [snapKey]: ids,
                }));
                setDeckStates((prev) => ({
                  ...prev,
                  [reviewDeckKey]: {
                    currentIndex: 0,
                    shuffleSeed: prev[reviewDeckKey]?.shuffleSeed ?? null,
                  },
                }));
              }
              setFilterReviewOnly(nextReviewOnly);
              switchDeckView();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              filterReviewOnly
                ? 'bg-[#b45309] text-white border-[#b45309]'
                : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border-strong)] hover:border-[#b45309]'
            }`}
            title="Lọc các từ đánh dấu Cần ôn lại (giữ cố định danh sách trong suốt lượt ôn)"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Từ cần ôn</span>
          </button>
        </div>
      </div>

      {/* ==================== ACTIVE RECALL MODES (QUIZ / LISTEN / TYPING) ==================== */}
      {studyMode !== 'flashcard' ? (
        <VocabActivePractice
          key={`${studyMode}-${selectedLesson}-${filterKanjiOnly}-${filterReviewOnly}-${deferredSearchQuery}`}
          mode={studyMode}
          words={filteredVocab}
          allPoolWords={activeBaseVocab}
          showFurigana={effectiveShowFurigana}
          speech={speech}
          speed={speed}
          onRecordResult={recordWordStudyOutcome}
          onBackToFlashcard={() => setStudyMode('flashcard')}
        />
      ) : (
        /* ==================== STREAMLINED 3D FLASHCARD STUDIO ==================== */
        <div className="space-y-3.5">
          {isFlashcardCompleted ? (
            <div className="jpd-card p-6 sm:p-10 space-y-6 animate-fadeIn">
              <div className="text-center space-y-2.5">
                <div
                  className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
                    scopeStats.unmasteredList.length === 0
                      ? 'bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)]'
                      : 'bg-[var(--kb-peach)] text-[var(--kb-hint-text)]'
                  }`}
                >
                  {scopeStats.unmasteredList.length === 0 ? (
                    <Trophy className="w-8 h-8" />
                  ) : (
                    <RotateCcw className="w-8 h-8" />
                  )}
                </div>

                <h2 className="jpd-serif text-xl sm:text-2xl font-bold text-[var(--kb-text)]">
                  {scopeStats.unmasteredList.length === 0
                    ? 'Xuất sắc! Bạn đã thuộc trọn bộ từ vựng này'
                    : 'Hoàn thành lượt lật thẻ!'}
                </h2>

                <p className="text-xs sm:text-sm text-[var(--kb-muted)] max-w-lg mx-auto">
                  {scopeStats.unmasteredList.length === 0
                    ? `Toàn bộ ${scopeStats.total} từ trong phạm vi đang chọn đã được đánh dấu Đã nhớ và lên lịch ôn SRS.`
                    : `Còn ${scopeStats.unmasteredList.length} từ chưa thuộc (${scopeStats.review} từ Cần ôn${
                        scopeStats.unseen > 0 ? `, ${scopeStats.unseen} từ chưa đánh dấu` : ''
                      }). Bạn có thể ôn lại ngay hoặc thử Trắc nghiệm để nhớ sâu hơn.`}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto text-center">
                <div className="p-3.5 rounded-2xl bg-[var(--kb-ok-bg)] border border-[var(--kb-ok-border)]/35">
                  <p className="text-[11px] font-bold text-[var(--kb-ok-text)] uppercase">Đã nhớ</p>
                  <p className="jpd-serif text-2xl font-bold text-[var(--kb-ok-text)] mt-0.5 tabular-nums">
                    {scopeStats.mastered}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[var(--kb-warn-bg)] border border-[#d4a359]/35">
                  <p className="text-[11px] font-bold text-[var(--kb-warn-text)] uppercase">Cần ôn</p>
                  <p className="jpd-serif text-2xl font-bold text-[var(--kb-warn-text)] mt-0.5 tabular-nums">
                    {scopeStats.review}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)]">
                  <p className="text-[11px] font-bold text-[var(--kb-muted)] uppercase">Tổng số từ</p>
                  <p className="jpd-serif text-2xl font-bold text-[var(--kb-text)] mt-0.5 tabular-nums">
                    {scopeStats.total}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {scopeStats.unmasteredList.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStartReviewUnmastered(false)}
                      className="jpd-btn-primary px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Ôn lại {scopeStats.unmasteredList.length} từ chưa thuộc</span>
                    </button>

                    {scopeStats.unmasteredList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleStartReviewUnmastered(true)}
                        className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>Tráo &amp; ôn lại</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsFlashcardCompleted(false);
                    setStudyMode('quiz');
                  }}
                  className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <ListChecks className="w-4 h-4 text-[var(--kb-green)]" />
                  <span>Làm Trắc nghiệm bài này</span>
                </button>

                {hasNextLesson && (
                  <button
                    type="button"
                    onClick={() => handleSelectLesson(String(lessons[currentLessonPos + 1]))}
                    className="jpd-btn-primary px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                  >
                    <span>Học tiếp Bài {lessons[currentLessonPos + 1]}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleRestartFlashcardDeck(false)}
                  className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <RefreshCcw className="w-4 h-4" />
                  <span>Học lại cả bài ({scopeStats.total} từ)</span>
                </button>

                {scopeStats.total > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRestartFlashcardDeck(true)}
                    className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Tráo &amp; học lại ({scopeStats.total} từ)</span>
                  </button>
                )}
              </div>
            </div>
          ) : filteredVocab.length === 0 ? (
            <div className="jpd-card p-10 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-[var(--kb-coral)] mx-auto" />
              <h3 className="jpd-serif text-lg font-bold text-[var(--kb-text)]">
                Không tìm thấy từ vựng phù hợp
              </h3>
              <p className="text-xs text-[var(--kb-muted)]">
                Hãy thử đổi bài học, xóa từ khóa tìm kiếm hoặc tắt bộ lọc &ldquo;Từ cần ôn&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedLesson('all');
                  setSearchQuery('');
                  setSearchDeckState({ currentIndex: 0, shuffleSeed: null });
                  setFilterKanjiOnly(false);
                  setFilterReviewOnly(false);
                  switchDeckView();
                }}
                className="jpd-btn-primary px-4 py-2 text-xs"
              >
                Xem tất cả {activeBaseVocab.length} từ vựng
              </button>
            </div>
          ) : (
            <>
              {/* Active Session Banners */}
              {shuffleSeed !== null && !reviewSession && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[var(--kb-green-soft)] border border-[var(--kb-border-strong)] rounded-2xl text-xs text-[var(--kb-text)]">
                  <div className="flex items-center gap-2 font-semibold">
                    <Shuffle className="w-3.5 h-3.5 text-[var(--kb-green)] shrink-0" />
                    <span>
                      Đang tráo ngẫu nhiên <b>{filteredVocab.length} thẻ</b>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetOrder}
                    className="jpd-btn-outline px-2.5 py-1 text-xs"
                  >
                    Thứ tự gốc
                  </button>
                </div>
              )}

              {reviewSession && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[var(--kb-hint-bg)] border border-[var(--kb-border-strong)] rounded-2xl text-xs text-[var(--kb-hint-text)]">
                  <div className="flex items-center gap-2 font-semibold">
                    {reviewSession.isSrs ? (
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {reviewSession.isSrs
                        ? `Đang ôn SRS đến hạn (${filteredVocab.length} từ)`
                        : `Đang ôn tập ${filteredVocab.length} từ chưa thuộc`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewSession(null);
                      setCardAnimKey((k) => k + 1);
                    }}
                    className="jpd-btn-outline px-2.5 py-1 text-xs"
                  >
                    Thoát chế độ ôn
                  </button>
                </div>
              )}

              {/* ==================== CLEAN, DE-CLUTTERED FLASHCARD ACTION BAR ==================== */}
              <div className="flex flex-wrap items-center justify-between gap-2 jpd-card px-3.5 py-2.5 text-xs">
                {/* Left: Navigation + Shuffle */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevCard}
                    disabled={safeIndex <= 0}
                    className="jpd-btn-outline flex items-center gap-1 px-2.5 sm:px-3 py-1.5"
                    title="Từ trước (Phím ←)"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Trước</span>
                  </button>

                  <span className="px-3 py-1.5 font-extrabold text-[var(--kb-green)] bg-[var(--kb-green-soft)] border border-[var(--kb-border-strong)] rounded-xl tabular-nums">
                    {safeIndex + 1} / {filteredVocab.length}
                  </span>

                  <button
                    type="button"
                    onClick={handleNextCard}
                    disabled={safeIndex + 1 >= filteredVocab.length}
                    className="jpd-btn-outline flex items-center gap-1 px-2.5 sm:px-3 py-1.5"
                    title="Từ sau (Phím →)"
                  >
                    <span className="hidden sm:inline">Sau</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleShuffleDeck}
                    disabled={filteredVocab.length <= 1}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
                      shuffleSeed !== null
                        ? 'bg-[var(--kb-green)] text-white'
                        : 'jpd-btn-outline'
                    }`}
                    title="Tráo ngẫu nhiên toàn bộ thẻ trong danh sách hiện tại"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>{shuffleSeed !== null ? 'Tráo lại' : 'Tráo thẻ'}</span>
                  </button>
                </div>

                {/* Right: 1-Click Direction + Hira + `⋯` More Menu */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleDirection}
                    className="jpd-btn-outline flex items-center gap-1.5 px-2.5 py-1.5"
                    title="Đổi chiều mặt trước thẻ: Nhật → Việt hoặc Việt → Nhật"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--kb-green)]" />
                    <span>{cardDirection === 'jp-vi' ? 'Nhật → Việt' : 'Việt → Nhật'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFurigana}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-semibold border transition-all ${
                      effectiveShowFurigana
                        ? 'bg-[var(--kb-green-soft)] text-[var(--kb-green)] border-[var(--kb-border-strong)]'
                        : 'bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] border-[#d4a359]'
                    }`}
                    title="Ẩn / hiện chữ Hiragana ở mặt trước (Phím F)"
                  >
                    {effectiveShowFurigana ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {effectiveShowFurigana ? 'Hiện Hira' : 'Ẩn Hira'}
                    </span>
                  </button>

                  {/* `⋯` More Options Popover (keeps card clean & distraction-free!) */}
                  <div className="relative" ref={moreMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowMoreMenu((v) => !v)}
                      className="jpd-btn-outline p-1.5 px-2.5 flex items-center gap-1"
                      title="Tùy chọn khác: Tốc độ đọc, Copy, Sửa, Reset, Xóa thẻ"
                      aria-expanded={showMoreMenu}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                      <span className="hidden md:inline">Tùy chọn</span>
                    </button>

                    {showMoreMenu && currentWord && (
                      <div className="absolute right-0 mt-2 w-60 jpd-card p-2 shadow-xl z-30 space-y-1 text-xs animate-fadeIn">
                        {setSpeed && (
                          <div className="px-2.5 py-1.5 space-y-1.5 border-b border-[var(--kb-border)]">
                            <span className="text-[11px] font-bold text-[var(--kb-muted)] block">
                              Tốc độ phát âm
                            </span>
                            <div className="grid grid-cols-4 gap-1">
                              {[0.5, 0.75, 1.0, 1.25].map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => setSpeed(s)}
                                  className={`py-1 rounded-lg font-bold border transition-all ${
                                    speed === s
                                      ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                                      : 'bg-[var(--kb-bg)] text-[var(--kb-text)] border-[var(--kb-border)]'
                                  }`}
                                >
                                  {s}x
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            handleCopyText(
                              isFlipped && cardDirection === 'jp-vi'
                                ? currentWord.meaning_vi
                                : currentWord.word_jp,
                              'menu_copy'
                            );
                            setShowMoreMenu(false);
                          }}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-[var(--kb-green-soft-2)] flex items-center gap-2 text-left font-medium text-[var(--kb-text)]"
                        >
                          <Copy className="w-3.5 h-3.5 text-[var(--kb-muted)]" />
                          <span>Sao chép từ hiện tại</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(currentWord)}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-[var(--kb-green-soft-2)] flex items-center gap-2 text-left font-medium text-[var(--kb-text)]"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[var(--kb-muted)]" />
                          <span>Chỉnh sửa nội dung thẻ</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleConfirmResetCards}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-[var(--kb-warn-bg)] flex items-center gap-2 text-left font-medium text-[var(--kb-warn-text)]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset tiến độ phạm vi này</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteCard(currentWord)}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-[var(--kb-err-bg)] flex items-center gap-2 text-left font-medium text-[var(--kb-err-text)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa vĩnh viễn thẻ này</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Thin Washi Progress Bar */}
              <div className="w-full bg-[var(--kb-border)] h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    reviewSession ? 'bg-[#bc5452]' : 'bg-[var(--kb-green)]'
                  }`}
                  style={{ width: `${((safeIndex + 1) / filteredVocab.length) * 100}%` }}
                />
              </div>

              {/* ==================== 3D FLIP + TOUCH-SWIPE WASHI FLASHCARD ==================== */}
              {(() => {
                const renderCardFooter = () => (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-[var(--kb-border)] select-none"
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          speech.speak(currentWord.reading || currentWord.word_jp, speed)
                        }
                        className="jpd-btn-outline flex items-center gap-2 px-4 py-2 text-xs sm:text-sm"
                        title="Nghe phát âm tiếng Nhật (Phím S)"
                      >
                        <Volume2 className="w-4 h-4 text-[var(--kb-green)]" />
                        <span>Phát âm ({speed}x)</span>
                      </button>

                      {copiedKey === 'menu_copy' && (
                        <span className="text-xs font-semibold text-[var(--kb-ok-text)] inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Đã copy
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => handleMarkAndAdvance(currentWord.id, 'review')}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all active:scale-95 ${
                          vocabStatus[currentWord.id] === 'review'
                            ? 'bg-[#c25e00] text-white border-[#c25e00]'
                            : 'bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] border-[#d4a359]/50 hover:brightness-97'
                        }`}
                        title="Đánh dấu cần ôn lại (nhắc lại sau 10 phút)"
                      >
                        <AlertCircle className="w-4 h-4" />
                        <span>Cần ôn lại</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMarkAndAdvance(currentWord.id, 'mastered')}
                        className="jpd-btn-primary flex items-center gap-1.5 px-4.5 py-2 text-xs sm:text-sm shadow-2xs"
                        title="Đánh dấu đã nhớ (+2 XP & lên lịch SRS)"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Đã nhớ</span>
                      </button>
                    </div>
                  </div>
                );

                return (
                  <div
                    key={`${currentWord.id}-${cardAnimKey}`}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    style={
                      swipeDx !== 0
                        ? {
                            transform: `translateX(${swipeDx}px) rotate(${swipeDx * 0.035}deg)`,
                            transition: 'none',
                          }
                        : undefined
                    }
                    className={`perspective-1000 relative ${
                      slideDirection === 'prev' ? 'animate-card-prev' : 'animate-card-next'
                    }`}
                  >
                    {/* Live Mobile Swipe Overlay Indicator */}
                    {Math.abs(swipeDx) > 28 && (
                      <div
                        className={`pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full text-xs font-bold shadow-md ${
                          swipeDx > 0
                            ? 'bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)] border border-[var(--kb-ok-border)]'
                            : 'bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] border border-[#d4a359]'
                        }`}
                      >
                        {swipeDx > 0 ? '✓ Thả để đánh dấu Đã nhớ' : '↻ Thả để đánh dấu Cần ôn lại'}
                      </div>
                    )}

                    <div
                      onClick={handleCardFlipClick}
                      className={`relative min-h-[330px] sm:min-h-[370px] w-full cursor-pointer preserve-3d transition-transform duration-500 ease-out ${
                        isFlipped ? 'rotate-y-180' : ''
                      }`}
                    >
                      {/* FRONT FACE */}
                      <div className="absolute inset-0 backface-hidden jpd-card bg-[var(--kb-surface)] hover:border-[var(--kb-border-strong)] p-6 sm:p-8 flex flex-col justify-between transition-colors">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap select-none">
                            <span className="px-3 py-1 bg-[var(--kb-green)] text-white rounded-xl text-xs font-bold">
                              Bài {currentWord.lesson}
                            </span>
                            {vocabStatus[currentWord.id] === 'mastered' && (
                              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)] text-[11px] font-bold">
                                Đã nhớ
                              </span>
                            )}
                            {vocabStatus[currentWord.id] === 'review' && (
                              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] text-[11px] font-bold">
                                Cần ôn
                              </span>
                            )}
                            {currentSrsLabel && (
                              <span className="px-2 py-0.5 rounded-lg bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-[var(--kb-muted)] text-[11px] font-medium">
                                {currentSrsLabel}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[var(--kb-green)] font-semibold flex items-center gap-1 shrink-0 select-none">
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Lật thẻ</span>
                          </span>
                        </div>

                        {cardDirection === 'jp-vi' ? (
                          <div className="my-auto text-center space-y-2.5 py-4 flex flex-col items-center">
                            {effectiveShowFurigana &&
                              currentWord.reading &&
                              currentWord.reading !== currentWord.word_jp && (
                                <p
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-block px-2.5 py-0.5 rounded-lg text-sm sm:text-base font-semibold text-[var(--kb-green)] font-japanese select-text cursor-text"
                                >
                                  {currentWord.reading}
                                </p>
                              )}
                            <h2
                              onClick={(e) => e.stopPropagation()}
                              className="inline-block px-3 py-1 jpd-kanji text-4xl sm:text-6xl font-bold text-[var(--kb-text)] tracking-wide select-text cursor-text"
                            >
                              {currentWord.word_jp}
                            </h2>
                            <p className="text-xs text-[var(--kb-subtle)] select-none">
                              Chạm hoặc nhấn Space để lật · Điện thoại hỗ trợ vuốt trái/phải
                            </p>
                          </div>
                        ) : (
                          <div className="my-auto text-center space-y-3 py-4 flex flex-col items-center">
                            <h2
                              onClick={(e) => e.stopPropagation()}
                              className="inline-block px-3 py-1 jpd-serif text-2xl sm:text-4xl font-bold text-[var(--kb-text)] select-text cursor-text"
                            >
                              {currentWord.meaning_vi}
                            </h2>
                            <p className="text-xs text-[var(--kb-subtle)] select-none">
                              Nhớ từ tiếng Nhật tương ứng · Chạm hoặc nhấn Space để xem đáp án
                            </p>
                          </div>
                        )}

                        {renderCardFooter()}
                      </div>

                      {/* BACK FACE */}
                      <div className="absolute inset-0 backface-hidden rotate-y-180 jpd-card bg-[var(--kb-tile-bg)] border-[var(--kb-border-strong)] p-6 sm:p-8 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-3 py-1 bg-[var(--kb-green-soft)] text-[var(--kb-green)] rounded-xl text-xs font-bold select-none">
                            {cardDirection === 'vi-jp' ? 'Đáp án Tiếng Nhật' : 'Nghĩa & Ví dụ'}
                          </span>
                          <span className="text-xs text-[var(--kb-muted)] font-semibold flex items-center gap-1 shrink-0 select-none">
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Mặt trước</span>
                          </span>
                        </div>

                        <div className="my-auto text-center space-y-3.5 py-2 flex flex-col items-center">
                          {cardDirection === 'jp-vi' ? (
                            <div className="space-y-1.5 flex flex-col items-center">
                              {!effectiveShowFurigana &&
                                currentWord.reading &&
                                currentWord.reading !== currentWord.word_jp && (
                                  <p
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-block px-3 py-0.5 rounded-xl text-base sm:text-lg font-bold bg-[var(--kb-green-soft)] text-[var(--kb-green)] font-japanese select-text cursor-text"
                                  >
                                    {currentWord.reading}
                                  </p>
                                )}
                              {currentWord.han_viet && (
                                <span
                                  onClick={(e) => e.stopPropagation()}
                                  className="px-2.5 py-0.5 bg-[var(--kb-peach)] text-[var(--kb-hint-text)] rounded-lg text-xs font-bold select-text cursor-text"
                                >
                                  Âm Hán: {currentWord.han_viet}
                                </span>
                              )}
                              <h3
                                onClick={(e) => e.stopPropagation()}
                                className="inline-block px-3 py-0.5 jpd-serif text-2xl sm:text-3xl font-bold text-[var(--kb-text)] select-text cursor-text"
                              >
                                {currentWord.meaning_vi}
                              </h3>
                            </div>
                          ) : (
                            <div className="space-y-1.5 flex flex-col items-center">
                              {currentWord.han_viet && (
                                <span
                                  onClick={(e) => e.stopPropagation()}
                                  className="px-2.5 py-0.5 bg-[var(--kb-peach)] text-[var(--kb-hint-text)] rounded-lg text-xs font-bold select-text cursor-text"
                                >
                                  Âm Hán: {currentWord.han_viet}
                                </span>
                              )}
                              {currentWord.reading && currentWord.reading !== currentWord.word_jp && (
                                <p
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-block px-2.5 py-0.5 rounded-lg text-sm sm:text-base font-bold text-[var(--kb-green)] font-japanese select-text cursor-text"
                                >
                                  {currentWord.reading}
                                </p>
                              )}
                              <h3
                                onClick={(e) => e.stopPropagation()}
                                className="inline-block px-3 py-0.5 jpd-kanji text-3xl sm:text-5xl font-bold text-[var(--kb-text)] tracking-wide select-text cursor-text"
                              >
                                {currentWord.word_jp}
                              </h3>
                            </div>
                          )}

                          {currentWord.example_jp && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="w-full p-3.5 bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded-2xl max-w-lg mx-auto text-left space-y-1 select-text cursor-text"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-bold text-[var(--kb-green)] uppercase tracking-wider select-none">
                                  Ví dụ minh họa
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(currentWord.example_jp, 'back_example')
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold jpd-btn-outline select-none"
                                >
                                  {copiedKey === 'back_example' ? (
                                    <>
                                      <Check className="w-3 h-3 text-[var(--kb-ok-text)]" />
                                      <span>Đã copy</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <p className="text-sm font-bold text-[var(--kb-text)] font-japanese">
                                {currentWord.example_jp}
                              </p>
                              {currentWord.example_vi && (
                                <p className="text-xs text-[var(--kb-muted)]">
                                  {currentWord.example_vi}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {renderCardFooter()}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <p className="text-center text-[11px] text-[var(--kb-subtle)]">
                Phím tắt:{' '}
                <kbd className="px-1.5 py-0.5 bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded font-mono text-[10px]">
                  Space
                </kbd>{' '}
                Lật ·{' '}
                <kbd className="px-1.5 py-0.5 bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded font-mono text-[10px]">
                  ←
                </kbd>{' '}
                <kbd className="px-1.5 py-0.5 bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded font-mono text-[10px]">
                  →
                </kbd>{' '}
                Chuyển thẻ ·{' '}
                <kbd className="px-1.5 py-0.5 bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded font-mono text-[10px]">
                  S
                </kbd>{' '}
                Phát âm ·{' '}
                <kbd className="px-1.5 py-0.5 bg-[var(--kb-surface)] border border-[var(--kb-border)] rounded font-mono text-[10px]">
                  F
                </kbd>{' '}
                Ẩn/hiện Hira
              </p>
            </>
          )}
        </div>
      )}

      {/* MODAL CHỈNH SỬA THẺ TỪ VỰNG */}
      {editingWord && (
        <div
          onClick={() => setEditingWord(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-fadeIn"
        >
          <form
            onSubmit={handleSaveEditCard}
            onClick={(e) => e.stopPropagation()}
            className="jpd-card w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 bg-[var(--kb-green)] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="jpd-serif text-base font-bold leading-tight">
                    Chỉnh sửa thẻ từ vựng
                  </h3>
                  <p className="text-[11px] text-white/80">
                    Bài {editingWord.lesson} · Lưu riêng theo cấp độ {level}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingWord(null)}
                className="p-1.5 rounded-xl hover:bg-white/15 text-white/85 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-[var(--kb-text)] text-xs block">
                    Từ tiếng Nhật *
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.word_jp}
                    onChange={(e) => setEditForm((f) => ({ ...f, word_jp: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl font-japanese font-bold focus:outline-none focus:border-[var(--kb-green)]"
                    placeholder="Ví dụ: 私"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-[var(--kb-text)] text-xs block">
                    Phiên âm (Hiragana / Katakana)
                  </label>
                  <input
                    type="text"
                    value={editForm.reading}
                    onChange={(e) => setEditForm((f) => ({ ...f, reading: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl font-japanese focus:outline-none focus:border-[var(--kb-green)]"
                    placeholder="Ví dụ: わたし"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-[var(--kb-text)] text-xs block">
                    Nghĩa tiếng Việt *
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.meaning_vi}
                    onChange={(e) => setEditForm((f) => ({ ...f, meaning_vi: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl font-semibold focus:outline-none focus:border-[var(--kb-green)]"
                    placeholder="Ví dụ: Tôi"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-[var(--kb-text)] text-xs block">
                    Âm Hán Việt
                  </label>
                  <input
                    type="text"
                    value={editForm.han_viet}
                    onChange={(e) => setEditForm((f) => ({ ...f, han_viet: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl focus:outline-none focus:border-[var(--kb-green)]"
                    placeholder="Ví dụ: TƯ"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-[var(--kb-text)] text-xs block">Chủ đề</label>
                <input
                  type="text"
                  value={editForm.topic}
                  onChange={(e) => setEditForm((f) => ({ ...f, topic: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl focus:outline-none focus:border-[var(--kb-green)]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-[var(--kb-text)] text-xs block">
                  Câu ví dụ tiếng Nhật
                </label>
                <textarea
                  rows={2}
                  value={editForm.example_jp}
                  onChange={(e) => setEditForm((f) => ({ ...f, example_jp: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl font-japanese resize-none focus:outline-none focus:border-[var(--kb-green)]"
                  placeholder="Ví dụ minh họa..."
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-[var(--kb-text)] text-xs block">
                  Dịch nghĩa ví dụ
                </label>
                <input
                  type="text"
                  value={editForm.example_vi}
                  onChange={(e) => setEditForm((f) => ({ ...f, example_vi: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--kb-bg)] text-[var(--kb-text)] border border-[var(--kb-border-strong)] rounded-xl focus:outline-none focus:border-[var(--kb-green)]"
                  placeholder="Nghĩa tiếng Việt của câu ví dụ..."
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-[var(--kb-bg)] border-t border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-2">
              {!String(editingWord.id).startsWith('custom_') && editedMap[editingWord.id] ? (
                <button
                  type="button"
                  onClick={handleRestoreDefaultCard}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-[var(--kb-warn-text)] hover:bg-[var(--kb-warn-bg)] transition-colors"
                >
                  Khôi phục mặc định
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingWord(null)}
                  className="jpd-btn-outline px-4 py-2 text-xs"
                >
                  Hủy
                </button>
                <button type="submit" className="jpd-btn-primary px-5 py-2 text-xs">
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
