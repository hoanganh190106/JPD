import React, { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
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
    const filterKanjiOnly = Boolean(saved.filterKanjiOnly);
    const filterReviewOnly = Boolean(saved.filterReviewOnly);

    const deckStates = {};
    if (saved.deckStates && typeof saved.deckStates === 'object') {
      Object.entries(saved.deckStates).forEach(([key, value]) => {
        deckStates[key] = normalizeDeckEntry(value);
      });
    }

    // Tương thích dữ liệu cũ (chỉ lưu 1 currentIndex ở top-level)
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

export default function VocabPractice({
  level = 'N5',
  username,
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

  const [selectedLesson, setSelectedLesson] = useState(initialSession.selectedLesson);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [filterReviewOnly, setFilterReviewOnly] = useState(initialSession.filterReviewOnly);
  const [filterKanjiOnly, setFilterKanjiOnly] = useState(initialSession.filterKanjiOnly);
  const [customVocab, setCustomVocab] = useState(() => (level === 'N5' ? getCustomVocab() : []));
  const [deletedIds, setDeletedIds] = useState(() => getDeletedVocabIds(level));
  const [editedMap, setEditedMap] = useState(() => getEditedVocabMap(level));
  const [editingWord, setEditingWord] = useState(null);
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

  useEffect(() => {
    try {
      localStorage.setItem(vocabStatusKey, JSON.stringify(vocabStatus));
    } catch (e) {
      console.error(e);
    }
  }, [vocabStatus, vocabStatusKey]);

  // ==========================================
  // FLASHCARD STATE
  // ==========================================
  const [deckStates, setDeckStates] = useState(initialSession.deckStates);
  const [reviewSession, setReviewSession] = useState(initialSession.reviewSession); // null | { ids, currentIndex, shuffleSeed }
  const [reviewFilterSnapshots, setReviewFilterSnapshots] = useState(() => {
    const snaps = { ...initialSession.reviewFilterSnapshots };
    if (initialSession.filterReviewOnly) {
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

  const handleToggleDirection = (dir) => {
    if (dir === cardDirection) return;
    setCardDirection(dir);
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

  // Dữ liệu từ vựng gốc đã loại bỏ thẻ bị xóa và áp dụng các chỉnh sửa đã lưu
  const activeBaseVocab = useMemo(
    () =>
      vocabData
        .filter((item) => !deletedIds.has(item.id))
        .map((item) => (editedMap[item.id] ? { ...item, ...editedMap[item.id] } : item)),
    [vocabData, deletedIds, editedMap]
  );

  // Phạm vi từ vựng gốc theo bài học & tìm kiếm (chưa lọc reviewSessionIds / shuffleSessionIds / filterReviewOnly)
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

  // Thống kê của phạm vi đang học (để hiển thị chính xác ở trang tổng kết & thanh trên)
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

    // Ưu tiên các từ đánh dấu "Cần ôn lại" lên đầu danh sách ôn tập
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

  // Tráo ngẫu nhiên toàn bộ danh sách thẻ đang hiển thị (cho phép tráo ngay cả khi tất cả từ đã được đánh dấu)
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

  // Khôi phục toàn bộ danh sách theo thứ tự gốc của giáo trình
  const handleResetOrder = () => {
    updateActiveDeckState({
      currentIndex: 0,
      shuffleSeed: null,
    });
    setIsFlashcardCompleted(false);
    triggerCardTransition('prev');
  };

  // Xóa vĩnh viễn 1 thẻ khỏi dữ liệu (không còn xuất hiện lại sau khi tải lại)
  const handleDeleteCard = useCallback(
    (word) => {
      if (!word) return;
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

  // Mở modal chỉnh sửa thẻ hiện tại
  const handleOpenEditModal = useCallback((word) => {
    if (!word) return;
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

  // Đánh dấu "Đã nhớ" / "Cần ôn lại" -> Ghi nhớ trạng thái + Tự động lướt sang thẻ tiếp theo (hoặc sang trang Tổng kết nếu hết bài)
  // Giữ cố định danh sách thẻ của lượt ôn hiện tại để người học có thể bấm Trước (<-) xem lại các từ vừa thuộc mà không bị mất thẻ hay reset
  const handleMarkAndAdvance = useCallback(
    (wordId, newStatus) => {
      if (!wordId) return;

      // Bảo đảm chế độ "Từ cần ôn" luôn có snapshot cố định trước khi đổi trạng thái thẻ
      if (filterReviewOnly && !reviewSession && !Array.isArray(activeReviewSnapshotIds)) {
        const currentIds = filteredVocab.map((item) => item.id);
        setReviewFilterSnapshots((prev) => ({
          ...prev,
          [activeReviewSnapshotKey]: currentIds,
        }));
      }

      const updatedStatus = {
        ...vocabStatus,
        [wordId]: newStatus,
      };
      setVocabStatus(updatedStatus);
      setIsFlipped(false);

      if (safeIndex + 1 < filteredVocab.length) {
        triggerCardTransition('next');
        setCurrentIndex(safeIndex + 1);
      } else {
        // Đã học hết thẻ cuối cùng -> Mở màn hình tổng kết & gợi ý ôn lại từ chưa thuộc
        setIsFlashcardCompleted(true);
        const remainingNotMastered = filterReviewOnly
          ? filteredVocab.filter((item) => updatedStatus[item.id] !== 'mastered')
          : baseScopeVocab.filter((item) => updatedStatus[item.id] !== 'mastered');
        if (remainingNotMastered.length === 0 && filteredVocab.length > 0) {
          confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
        }
      }
    },
    [
      vocabStatus,
      filterReviewOnly,
      reviewSession,
      activeReviewSnapshotIds,
      activeReviewSnapshotKey,
      filteredVocab,
      safeIndex,
      triggerCardTransition,
      baseScopeVocab,
      setCurrentIndex,
    ]
  );

  // Bắt đầu vòng ôn lại các từ chưa thuộc (tùy chọn tráo ngẫu nhiên luôn)
  const handleStartReviewUnmastered = (shouldShuffle = false) => {
    const ids = scopeStats.unmasteredList.map((item) => item.id);
    if (ids.length === 0) return;
    setFilterReviewOnly(false);
    setReviewSession({
      ids,
      currentIndex: 0,
      shuffleSeed: shouldShuffle ? createRandomSeed() : null,
    });
    setIsFlashcardCompleted(false);
    triggerCardTransition('next');
  };

  // Học lại toàn bộ danh sách hiện tại từ đầu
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

  // Xóa tiến độ riêng bài/phạm vi hiện tại để học mới hoàn toàn
  const handleResetScopeProgress = () => {
    setVocabStatus((prev) => {
      const next = { ...prev };
      baseScopeVocab.forEach((item) => {
        delete next[item.id];
      });
      return next;
    });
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

  // Nút Reset thẻ: xóa trạng thái Đã nhớ / Cần ôn của phạm vi đang học (có xác nhận) và quay về thẻ 1
  const handleConfirmResetCards = () => {
    const scopeLabel =
      selectedLesson === 'all'
        ? `tất cả ${lessonRangeLabel}`
        : selectedLesson === 'custom'
          ? 'kho Tự thêm'
          : `Bài ${selectedLesson}`;

    if (scopeStats.mastered > 0 || scopeStats.review > 0) {
      if (
        !window.confirm(
          `Reset trạng thái (Đã nhớ / Cần ôn) của ${scopeLabel} về 0 và quay lại thẻ đầu tiên?`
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
      isDisabled: isFlashcardCompleted || Boolean(editingWord),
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
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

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

  // Chuyển sang bài học / bộ lọc khác mà vẫn giữ nguyên tiến độ thẻ của từng bài đã lưu
  const switchDeckView = () => {
    setIsFlipped(false);
    setIsFlashcardCompleted(false);
    setReviewSession(null);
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
  const hasNextLesson = !Number.isNaN(lessonNumber) && currentLessonPos !== -1 && currentLessonPos < lessons.length - 1;

  if (isVocabLoading) {
    return (
      <div className="max-w-4xl mx-auto bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center text-slate-500 dark:text-slate-400 text-sm shadow-sm animate-fadeIn">
        <div className="w-8 h-8 border-2 border-violet-600 dark:border-violet-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="font-medium">Đang tải từ vựng {level}...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-800 p-10 text-center space-y-2">
        <p className="text-sm font-bold text-rose-600 dark:text-rose-400">{loadError}</p>
        <button
          onClick={() => {
            setLoadError('');
            setLoadedVocab(null);
          }}
          className="px-4 py-2 bg-violet-600 text-white rounded-xl text-xs font-bold hover:bg-violet-700"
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

  return (
    <div className="space-y-5 max-w-5xl mx-auto animate-fadeIn">
      {/* Top Controller Bar */}
      <div className="bg-white/95 dark:bg-slate-900/90 backdrop-blur-md p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-violet-100 dark:bg-violet-950/70 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                Flashcard Từ Vựng {level}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {levelData.sourceLabel} • {vocabData.length} từ ({lessonRangeLabel})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 rounded-xl flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                Đã nhớ: {scopeStats.mastered}/{scopeStats.total}
              </span>
            </span>
            <span className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 rounded-xl flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Cần ôn: {scopeStats.review}</span>
            </span>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => handleSelectLesson('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                selectedLesson === 'all'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Tất cả ({lessonRangeLabel})
            </button>

            {customVocab.length > 0 && (
              <button
                onClick={() => handleSelectLesson('custom')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  selectedLesson === 'custom'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/50 border border-purple-200/80 dark:border-purple-800/60'
                }`}
                title="Các từ vựng đã lưu từ Trợ lý Dịch AI"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tự thêm ({customVocab.length})</span>
              </button>
            )}

            {lessons.map((num) => (
              <button
                key={num}
                onClick={() => handleSelectLesson(String(num))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  selectedLesson === String(num)
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                Bài {num}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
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
                  className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-violet-500 focus:bg-white dark:focus:bg-slate-800"
                />
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSearchDeckState({ currentIndex: 0, shuffleSeed: null });
                      setIsFlipped(false);
                      setIsFlashcardCompleted(false);
                      setCardAnimKey((k) => k + 1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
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
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  filterKanjiOnly
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
                title="Chỉ hiển thị các từ có chứa chữ Hán (bỏ qua từ thuần Hiragana/Katakana)"
              >
                <span className="font-japanese font-black text-xs leading-none">漢</span>
                <span>Chỉ từ có Hán</span>
              </button>

              <button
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
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  filterReviewOnly
                    ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
                title="Lọc chỉ những từ cần ôn lại"
              >
                <Filter className="w-3.5 h-3.5" />
                <span>Từ cần ôn</span>
              </button>
            </div>
        </div>
      </div>

      {/* FLASHCARD 3D */}
      <div className="space-y-4">
          {isFlashcardCompleted ? (
            /* ===================================================== */
            /* MÀN HÌNH TỔNG KẾT SAU KHI HỌC HẾT BỘ THẺ             */
            /* ===================================================== */
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 border border-slate-200/80 dark:border-slate-800 shadow-md space-y-6 animate-fadeIn">
              <div className="text-center space-y-2.5">
                <div
                  className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center shadow-md ${
                    scopeStats.unmasteredList.length === 0
                      ? 'bg-gradient-to-tr from-emerald-500 to-teal-500 text-white'
                      : 'bg-gradient-to-tr from-amber-500 to-rose-500 text-white'
                  }`}
                >
                  {scopeStats.unmasteredList.length === 0 ? (
                    <Trophy className="w-8 h-8" />
                  ) : (
                    <RotateCcw className="w-8 h-8" />
                  )}
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {scopeStats.unmasteredList.length === 0
                    ? 'Xuất sắc! Bạn đã thuộc hết tất cả từ vựng'
                    : 'Bạn đã lướt hết lượt học!'}
                </h2>

                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
                  {scopeStats.unmasteredList.length === 0
                    ? `Toàn bộ ${scopeStats.total} từ trong ${
                        selectedLesson === 'all'
                          ? lessonRangeLabel
                          : selectedLesson === 'custom'
                            ? 'kho Tự thêm'
                            : `Bài ${selectedLesson}`
                      } đã được đánh dấu Đã nhớ.`
                    : `Bạn còn ${scopeStats.unmasteredList.length} từ chưa thuộc (${scopeStats.review} từ đánh dấu Cần ôn lại${
                        scopeStats.unseen > 0 ? `, ${scopeStats.unseen} từ chưa đánh dấu` : ''
                      }). Bạn có muốn ôn lại những từ chưa thuộc ngay không?`}
                </p>
              </div>

              {/* Thống kê tổng kết */}
              <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto text-center">
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60">
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                    Đã nhớ
                  </p>
                  <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                    {scopeStats.mastered}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60">
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase">
                    Cần ôn lại
                  </p>
                  <p className="text-2xl font-black text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums">
                    {scopeStats.review}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                    Tổng số từ
                  </p>
                  <p className="text-2xl font-black text-slate-800 dark:text-white mt-0.5 tabular-nums">
                    {scopeStats.total}
                  </p>
                </div>
              </div>

              {/* Danh sách xem nhanh các từ chưa thuộc */}
              {scopeStats.unmasteredList.length > 0 && (
                <div className="space-y-2.5 max-w-2xl mx-auto">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Danh sách từ chưa thuộc ({scopeStats.unmasteredList.length})
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Bấm biểu tượng loa để nghe nhanh
                    </span>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-2xl bg-slate-50/60 dark:bg-slate-950/40">
                    {scopeStats.unmasteredList.map((w) => (
                      <div
                        key={w.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              vocabStatus[w.id] === 'review'
                                ? 'bg-amber-500'
                                : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="font-bold text-sm text-slate-900 dark:text-white font-japanese">
                                {w.word_jp}
                              </span>
                              {effectiveShowFurigana && w.reading && w.reading !== w.word_jp && (
                                <span className="text-[11px] text-violet-600 dark:text-violet-400 font-japanese">
                                  ({w.reading})
                                </span>
                              )}
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 truncate">
                              {w.meaning_vi}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => speech.speak(w.reading || w.word_jp, speed)}
                          className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-violet-600 dark:hover:text-violet-300 shrink-0 transition-colors"
                          title="Nghe phát âm"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Nút hành động chính */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {scopeStats.unmasteredList.length > 0 && (
                  <>
                    <button
                      onClick={() => handleStartReviewUnmastered(false)}
                      className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-105 text-white rounded-2xl text-sm font-bold shadow-md shadow-amber-500/20 transition-all active:scale-95"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Ôn lại {scopeStats.unmasteredList.length} từ chưa thuộc</span>
                    </button>

                    {scopeStats.unmasteredList.length > 1 && (
                      <button
                        onClick={() => handleStartReviewUnmastered(true)}
                        className="flex items-center gap-2 px-5 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-2xl text-sm font-bold shadow-sm transition-all active:scale-95"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>Tráo &amp; ôn lại</span>
                      </button>
                    )}
                  </>
                )}

                {hasNextLesson && (
                  <button
                    onClick={() => handleSelectLesson(String(lessons[currentLessonPos + 1]))}
                    className="flex items-center gap-2 px-5 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-2xl text-sm font-bold shadow-sm transition-all active:scale-95"
                  >
                    <span>Học tiếp Bài {lessons[currentLessonPos + 1]}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={() => handleRestartFlashcardDeck(false)}
                  className="flex items-center gap-2 px-5 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-2xl text-sm font-bold transition-all active:scale-95"
                >
                  <RefreshCcw className="w-4 h-4" />
                  <span>Học lại cả bài ({scopeStats.total} từ)</span>
                </button>

                {scopeStats.total > 1 && (
                  <button
                    onClick={() => handleRestartFlashcardDeck(true)}
                    className="flex items-center gap-2 px-5 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-violet-50 dark:hover:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-bold transition-all active:scale-95"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Tráo &amp; học lại cả bài ({scopeStats.total} từ)</span>
                  </button>
                )}
              </div>

              {scopeStats.mastered > 0 && (
                <div className="text-center pt-1">
                  <button
                    onClick={() => {
                      if (window.confirm('Đặt lại trạng thái Đã nhớ / Cần ôn của phần từ vựng này?')) {
                        handleResetScopeProgress();
                      }
                    }}
                    className="text-[11px] text-slate-400 hover:text-rose-500 underline"
                  >
                    Đặt lại tiến độ bài này để học mới
                  </button>
                </div>
              )}
            </div>
          ) : filteredVocab.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800 space-y-3">
              <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Không tìm thấy từ vựng phù hợp
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hãy thử đổi bài học, xóa từ khóa tìm kiếm hoặc tắt bộ lọc &ldquo;Từ cần ôn&rdquo;.
              </p>
              <button
                onClick={() => {
                  setSelectedLesson('all');
                  setSearchQuery('');
                  setSearchDeckState({ currentIndex: 0, shuffleSeed: null });
                  setFilterKanjiOnly(false);
                  setFilterReviewOnly(false);
                  switchDeckView();
                }}
                className="px-4 py-2 bg-violet-600 text-white rounded-xl text-xs font-bold hover:bg-violet-700"
              >
                Xem tất cả {activeBaseVocab.length} từ vựng
              </button>
            </div>
          ) : (
            <>
              {/* Banner thông báo khi đang trong chế độ tráo thẻ */}
              {shuffleSeed !== null && !reviewSession && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/70 rounded-2xl text-xs text-violet-900 dark:text-violet-200 animate-fadeIn">
                  <div className="flex items-center gap-2 font-semibold">
                    <Shuffle className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                    <span>
                      Đang tráo ngẫu nhiên <b>{filteredVocab.length} thẻ</b>
                    </span>
                  </div>
                  <button
                    onClick={handleResetOrder}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-violet-200 dark:border-violet-700 text-violet-800 dark:text-violet-200 font-bold hover:bg-violet-100 transition-colors"
                  >
                    Thứ tự gốc
                  </button>
                </div>
              )}

              {/* Banner thông báo khi đang trong vòng ôn lại các từ chưa thuộc */}
              {reviewSessionIds && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl text-xs text-amber-900 dark:text-amber-200 animate-fadeIn">
                  <div className="flex items-center gap-2 font-semibold">
                    <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      Đang ôn tập <b>{filteredVocab.length} từ chưa thuộc</b> • Bấm &ldquo;Đã nhớ&rdquo; khi bạn đã thuộc từ này
                    </span>
                  </div>
                  <button
                    onClick={() => handleRestartFlashcardDeck(false)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-bold hover:bg-amber-100 transition-colors"
                  >
                    Thoát chế độ ôn
                  </button>
                </div>
              )}

              {/* Flashcard Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white/95 dark:bg-slate-900/90 px-4 py-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handlePrevCard}
                    disabled={safeIndex <= 0}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
                    title="Từ trước (Phím ←)"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Trước</span>
                  </button>

                  <span className="px-3 py-1.5 font-extrabold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/60 border border-violet-200/60 dark:border-violet-800/60 rounded-xl tabular-nums">
                    {safeIndex + 1} / {filteredVocab.length}
                  </span>

                  <button
                    onClick={handleNextCard}
                    disabled={safeIndex + 1 >= filteredVocab.length}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
                    title="Từ sau (Phím →)"
                  >
                    <span className="hidden sm:inline">Sau</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <button
                    onClick={handleShuffleDeck}
                    disabled={filteredVocab.length <= 1}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition-all active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed ${
                      shuffleSeed !== null
                        ? 'bg-violet-600 text-white shadow-xs hover:bg-violet-700'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-violet-50 dark:hover:bg-violet-950/70 hover:text-violet-600 dark:hover:text-violet-300 text-slate-600 dark:text-slate-300'
                    }`}
                    title={
                      filteredVocab.length <= 1
                        ? 'Cần ít nhất 2 thẻ để tráo'
                        : 'Tráo ngẫu nhiên toàn bộ thẻ trong danh sách hiện tại'
                    }
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>{shuffleSeed !== null ? 'Tráo lại' : 'Tráo thẻ'}</span>
                  </button>

                  {shuffleSeed !== null && (
                    <button
                      onClick={handleResetOrder}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-semibold transition-all active:scale-95"
                      title="Khôi phục toàn bộ danh sách theo thứ tự gốc"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Thứ tự gốc</span>
                    </button>
                  )}

                  <button
                    onClick={handleConfirmResetCards}
                    disabled={
                      scopeStats.mastered === 0 &&
                      scopeStats.review === 0 &&
                      safeIndex === 0 &&
                      shuffleSeed === null &&
                      !reviewSession
                    }
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 font-semibold transition-all active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
                    title="Reset tiến độ thẻ (Đã nhớ / Cần ôn) của bài hiện tại và quay về thẻ 1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Reset thẻ</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                    title="Đổi chiều học thẻ: Nhật → Việt hoặc Việt → Nhật"
                  >
                    <button
                      onClick={() => handleToggleDirection('jp-vi')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        cardDirection === 'jp-vi'
                          ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-2xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Nhật → Việt
                    </button>
                    <button
                      onClick={() => handleToggleDirection('vi-jp')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-all ${
                        cardDirection === 'vi-jp'
                          ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>Việt → Nhật</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleFurigana}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-semibold border transition-all ${
                      effectiveShowFurigana
                        ? 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/60'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 shadow-2xs'
                    }`}
                    title={
                      effectiveShowFurigana
                        ? 'Bấm để ẩn chữ Hiragana (chỉ hiện chữ Hán ở mặt trước — Phím F)'
                        : 'Đang ẩn chữ Hiragana (chỉ hiện chữ Hán) — Bấm để hiện lại (Phím F)'
                    }
                  >
                    {effectiveShowFurigana ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{effectiveShowFurigana ? 'Đang hiện Hira' : 'Đang ẩn Hira (chỉ Hán)'}</span>
                  </button>

                  {setSpeed && (
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                      {[0.5, 0.75, 1.0, 1.25].map((s) => (
                        <button
                          key={s}
                          onClick={() => setSpeed(s)}
                          className={`px-2 py-0.5 rounded-lg text-xs font-bold transition-all ${
                            speed === s
                              ? 'bg-white dark:bg-slate-700 text-violet-700 dark:text-violet-300 shadow-2xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                          title={`Tốc độ đọc ${s}x`}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Session Progress Bar */}
              <div className="w-full bg-slate-200/70 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    reviewSessionIds
                      ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                      : 'bg-gradient-to-r from-violet-600 to-indigo-500'
                  }`}
                  style={{ width: `${((safeIndex + 1) / filteredVocab.length) * 100}%` }}
                />
              </div>

              {/* 3D Flip Flashcard với hiệu ứng lướt chuyển trang */}
              {(() => {
                const renderCardFooter = (face) => {
                  const isShowingJpMain = cardDirection === 'jp-vi' || face === 'back';
                  const copyText = isShowingJpMain ? currentWord.word_jp : currentWord.meaning_vi;
                  const copyKey = `${face}_word`;
                  return (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/70 dark:border-slate-800 select-none"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => speech.speak(currentWord.reading || currentWord.word_jp, speed)}
                          className="flex items-center gap-2 px-4 py-2 bg-violet-100/90 dark:bg-violet-950/80 hover:bg-violet-200 dark:hover:bg-violet-900 text-violet-800 dark:text-violet-200 rounded-xl text-xs sm:text-sm font-bold transition-all"
                          title="Nghe phát âm tiếng Nhật (Phím S)"
                        >
                          <Volume2 className="w-4 h-4" />
                          <span>Phát âm ({speed}x)</span>
                        </button>

                        <button
                          onClick={() => handleCopyText(copyText, copyKey)}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all active:scale-95 ${
                            copiedKey === copyKey
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 border-slate-200/80 dark:border-slate-700'
                          }`}
                          title={isShowingJpMain ? 'Sao chép từ tiếng Nhật' : 'Sao chép nghĩa tiếng Việt'}
                        >
                          {copiedKey === copyKey ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span className="hidden sm:inline">Đã copy</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              <span className="hidden sm:inline">Copy chữ</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => handleOpenEditModal(currentWord)}
                          className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/60 text-slate-600 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-300 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs font-semibold transition-all active:scale-95"
                          title="Chỉnh sửa nội dung thẻ này"
                        >
                          <Pencil className="w-4 h-4" />
                          <span className="hidden sm:inline">Sửa thẻ</span>
                        </button>

                        <button
                          onClick={() => handleDeleteCard(currentWord)}
                          className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs font-semibold transition-all active:scale-95"
                          title="Xóa thẻ này vĩnh viễn khỏi dữ liệu"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span className="hidden sm:inline">Xóa thẻ</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleMarkAndAdvance(currentWord.id, 'review')}
                          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                            vocabStatus[currentWord.id] === 'review'
                              ? 'bg-amber-500 text-white shadow-sm'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                          }`}
                          title="Đánh dấu cần ôn lại và chuyển sang từ tiếp theo"
                        >
                          <AlertCircle className="w-4 h-4" />
                          <span>Cần ôn lại</span>
                        </button>

                        <button
                          onClick={() => handleMarkAndAdvance(currentWord.id, 'mastered')}
                          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                            vocabStatus[currentWord.id] === 'mastered'
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                          }`}
                          title="Đánh dấu đã nhớ và chuyển sang từ tiếp theo"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Đã nhớ</span>
                        </button>
                      </div>
                    </div>
                  );
                };

                return (
              <div
                key={`${currentWord.id}-${cardAnimKey}`}
                className={`perspective-1000 ${
                  slideDirection === 'prev' ? 'animate-card-prev' : 'animate-card-next'
                }`}
              >
                <div
                  onClick={handleCardFlipClick}
                  className={`relative min-h-[340px] sm:min-h-[380px] w-full cursor-pointer preserve-3d transition-transform duration-500 ease-out ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* FRONT FACE */}
                  <div className="absolute inset-0 backface-hidden bg-gradient-to-br from-white via-violet-50/35 to-indigo-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/30 rounded-3xl border-2 border-violet-200/80 dark:border-slate-700/90 shadow-md p-6 sm:p-9 flex flex-col justify-between hover:border-violet-300 dark:hover:border-violet-700 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 select-none">
                        <span className="px-3 py-1 bg-violet-600 text-white rounded-xl text-xs font-bold shadow-2xs">
                          Bài {currentWord.lesson}
                        </span>
                        {cardDirection === 'vi-jp' && (
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 text-[11px] font-bold">
                            Việt → Nhật
                          </span>
                        )}
                        {vocabStatus[currentWord.id] === 'mastered' && (
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                            Đã nhớ
                          </span>
                        )}
                        {vocabStatus[currentWord.id] === 'review' && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                            Cần ôn
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-violet-600 dark:text-violet-400 font-semibold flex items-center gap-1 shrink-0 select-none">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Lật thẻ</span>
                      </span>
                    </div>

                    {cardDirection === 'jp-vi' ? (
                      <div className="my-auto text-center space-y-3 py-4 flex flex-col items-center">
                        {effectiveShowFurigana &&
                          currentWord.reading &&
                          currentWord.reading !== currentWord.word_jp && (
                            <p
                              onClick={(e) => e.stopPropagation()}
                              className="inline-block px-2 py-0.5 rounded-lg text-sm sm:text-base font-bold text-violet-600 dark:text-violet-400 font-japanese select-text cursor-text"
                            >
                              {currentWord.reading}
                            </p>
                          )}
                        <h2
                          onClick={(e) => e.stopPropagation()}
                          className="inline-block px-3 py-1 rounded-2xl text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-wide font-japanese select-text cursor-text"
                        >
                          {currentWord.word_jp}
                        </h2>
                        <p className="text-xs text-slate-400 dark:text-slate-500 select-none">
                          Bôi trực tiếp lên chữ để copy • Nhấn vùng trống hoặc Space để lật thẻ
                        </p>
                      </div>
                    ) : (
                      <div className="my-auto text-center space-y-3 py-4 flex flex-col items-center">
                        <h2
                          onClick={(e) => e.stopPropagation()}
                          className="inline-block px-3 py-1 rounded-2xl text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-wide select-text cursor-text"
                        >
                          {currentWord.meaning_vi}
                        </h2>
                        <p className="text-xs text-slate-400 dark:text-slate-500 select-none">
                          Nhớ từ tiếng Nhật tương ứng • Nhấn vùng trống hoặc Space để xem đáp án
                        </p>
                      </div>
                    )}

                    {renderCardFooter('front')}
                  </div>

                  {/* BACK FACE */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 bg-gradient-to-br from-white via-emerald-50/30 to-indigo-50/35 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/25 rounded-3xl border-2 border-emerald-300/80 dark:border-emerald-700/70 shadow-md p-6 sm:p-9 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-3 py-1 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-2xs select-none">
                        {cardDirection === 'vi-jp' ? 'Đáp án Tiếng Nhật' : 'Nghĩa & Ví dụ'}
                      </span>
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 shrink-0 select-none">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Mặt trước</span>
                      </span>
                    </div>

                    <div className="my-auto text-center space-y-4 py-3 flex flex-col items-center">
                      {cardDirection === 'jp-vi' ? (
                        <div className="space-y-1.5 flex flex-col items-center">
                          {!effectiveShowFurigana &&
                            currentWord.reading &&
                            currentWord.reading !== currentWord.word_jp && (
                              <p
                                onClick={(e) => e.stopPropagation()}
                                className="inline-block px-3 py-1 rounded-xl text-base sm:text-lg font-bold bg-violet-100/80 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800/60 font-japanese select-text cursor-text"
                              >
                                {currentWord.reading}
                              </p>
                            )}
                          {currentWord.han_viet && (
                            <span
                              onClick={(e) => e.stopPropagation()}
                              className="px-2.5 py-0.5 bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-200 rounded-lg text-xs font-bold border border-purple-200/70 dark:border-purple-800/60 select-text cursor-text"
                            >
                              Âm Hán: {currentWord.han_viet}
                            </span>
                          )}
                          <h3
                            onClick={(e) => e.stopPropagation()}
                            className="inline-block px-3 py-0.5 rounded-xl text-2xl sm:text-3xl font-black text-slate-900 dark:text-white select-text cursor-text"
                          >
                            {currentWord.meaning_vi}
                          </h3>
                        </div>
                      ) : (
                        <div className="space-y-2 flex flex-col items-center">
                          {currentWord.han_viet && (
                            <span
                              onClick={(e) => e.stopPropagation()}
                              className="px-2.5 py-0.5 bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-200 rounded-lg text-xs font-bold border border-purple-200/70 dark:border-purple-800/60 select-text cursor-text"
                            >
                              Âm Hán: {currentWord.han_viet}
                            </span>
                          )}
                          {currentWord.reading && currentWord.reading !== currentWord.word_jp && (
                            <p
                              onClick={(e) => e.stopPropagation()}
                              className="inline-block px-2 py-0.5 rounded-lg text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-300 font-japanese select-text cursor-text"
                            >
                              {currentWord.reading}
                            </p>
                          )}
                          <h3
                            onClick={(e) => e.stopPropagation()}
                            className="inline-block px-3 py-0.5 rounded-2xl text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-wide font-japanese select-text cursor-text"
                          >
                            {currentWord.word_jp}
                          </h3>
                        </div>
                      )}

                      {currentWord.example_jp && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="w-full p-3.5 bg-indigo-50/80 dark:bg-slate-800/80 border border-indigo-100 dark:border-slate-700 rounded-2xl max-w-lg mx-auto text-left space-y-1 select-text cursor-text"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider select-none">
                              Ví dụ minh họa
                            </p>
                            <button
                              onClick={() => handleCopyText(currentWord.example_jp, 'back_example')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/80 dark:bg-slate-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-slate-700 hover:bg-indigo-100 dark:hover:bg-slate-700 transition-colors select-none cursor-pointer"
                              title="Sao chép câu ví dụ"
                            >
                              {copiedKey === 'back_example' ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  <span>Đã copy</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy ví dụ</span>
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-100 font-japanese">
                            {currentWord.example_jp}
                          </p>
                          {currentWord.example_vi && (
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {currentWord.example_vi}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {renderCardFooter('back')}
                  </div>
                </div>
              </div>
                );
              })()}

              <p className="text-center text-xs text-slate-400 dark:text-slate-500">
                Phím tắt:{' '}
                <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[10px]">
                  Space
                </kbd>{' '}
                Lật thẻ •{' '}
                <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[10px]">
                  ←
                </kbd>{' '}
                <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[10px]">
                  →
                </kbd>{' '}
                Chuyển từ •{' '}
                <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[10px]">
                  S
                </kbd>{' '}
                Phát âm
              </p>
            </>
          )}
        </div>

      {/* MODAL CHỈNH SỬA THẺ TỪ VỰNG */}
      {editingWord && (
        <div
          onClick={() => setEditingWord(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-fadeIn"
        >
          <form
            onSubmit={handleSaveEditCard}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 bg-gradient-to-r from-violet-600 to-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold leading-tight">Chỉnh sửa thẻ từ vựng</h3>
                  <p className="text-[11px] text-indigo-100">
                    Bài {editingWord.lesson} • Thay đổi sẽ được lưu tự động
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingWord(null)}
                className="p-1.5 rounded-xl hover:bg-white/20 text-white/80 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                    Từ tiếng Nhật *
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.word_jp}
                    onChange={(e) => setEditForm((f) => ({ ...f, word_jp: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl font-japanese font-bold focus:outline-none focus:border-violet-500"
                    placeholder="Ví dụ: 私"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                    Phiên âm (Hiragana / Katakana)
                  </label>
                  <input
                    type="text"
                    value={editForm.reading}
                    onChange={(e) => setEditForm((f) => ({ ...f, reading: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl font-japanese focus:outline-none focus:border-violet-500"
                    placeholder="Ví dụ: わたし"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                    Nghĩa tiếng Việt *
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.meaning_vi}
                    onChange={(e) => setEditForm((f) => ({ ...f, meaning_vi: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl font-semibold focus:outline-none focus:border-violet-500"
                    placeholder="Ví dụ: Tôi"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                    Âm Hán Việt
                  </label>
                  <input
                    type="text"
                    value={editForm.han_viet}
                    onChange={(e) => setEditForm((f) => ({ ...f, han_viet: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-violet-500"
                    placeholder="Ví dụ: TƯ"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                  Chủ đề
                </label>
                <input
                  type="text"
                  value={editForm.topic}
                  onChange={(e) => setEditForm((f) => ({ ...f, topic: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-violet-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                  Câu ví dụ tiếng Nhật
                </label>
                <textarea
                  rows={2}
                  value={editForm.example_jp}
                  onChange={(e) => setEditForm((f) => ({ ...f, example_jp: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl font-japanese resize-none focus:outline-none focus:border-violet-500"
                  placeholder="Ví dụ minh họa..."
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                  Dịch nghĩa ví dụ
                </label>
                <input
                  type="text"
                  value={editForm.example_vi}
                  onChange={(e) => setEditForm((f) => ({ ...f, example_vi: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-violet-500"
                  placeholder="Nghĩa tiếng Việt của câu ví dụ..."
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              {!String(editingWord.id).startsWith('custom_') && editedMap[editingWord.id] ? (
                <button
                  type="button"
                  onClick={handleRestoreDefaultCard}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors"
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
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 font-semibold text-xs transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shadow-md transition-all"
                >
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
