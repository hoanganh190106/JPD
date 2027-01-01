import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  useDeferredValue,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Volume2,
  Shuffle,
  CheckCircle2,
  AlertCircle,
  Search,
  Sparkles,
  Filter,
  X,
  Layers,
  RotateCcw,
  Trash2,
  Pencil,
  MoreVertical,
  Clock,
  ListChecks,
  Headphones,
  Keyboard,
  ChevronRight,
  BookOpen,
} from 'lucide-react';
import {
  getLevelData,
  getVocabStatusBaseKey,
  getLessonNumbers,
  getLessonRangeLabel,
  getCachedLevelVocabulary,
  loadLevelVocabulary,
} from '../data/levelRegistry';
import { getUserStorageKey } from '../utils/auth';
import EmptyLevelState from './EmptyLevelState';
import HorizontalScrollStrip from './HorizontalScrollStrip';
import VocabActivePractice from './VocabActivePractice';
import VocabFlashcardSession from './VocabFlashcardSession';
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
  awardVocabStudyXp,
} from '../utils/studyProgress';
import { POS_SCOPES, isPosScope, getPosScopeMeta, inferWordPos } from '../utils/vocabPos';

const KANJI_CHAR_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf々]/;

function hasKanjiChar(text = '') {
  return KANJI_CHAR_REGEX.test(String(text));
}

function loadVocabSession(sessionKey) {
  const defaults = {
    selectedLesson: 'all',
    studyMode: 'flashcard',
    filterKanjiOnly: false,
    filterReviewOnly: false,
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
    return {
      selectedLesson,
      studyMode,
      filterKanjiOnly: Boolean(saved.filterKanjiOnly),
      filterReviewOnly: Boolean(saved.filterReviewOnly),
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

const INITIAL_VISIBLE_WORDS = 40;

export default function VocabPractice({
  level = 'N5',
  username,
  routeLesson = null,
  routeStudyMode = null,
  routeFlashcardDir = null,
  onRouteChange,
  onSwitchToN5,
  showFurigana,
  setShowFurigana,
  speech,
  speed,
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

  const vocabStatusJpViKey = getUserStorageKey(
    getVocabStatusBaseKey(levelData, 'jp-vi'),
    username
  );
  const vocabStatusViJpKey = getUserStorageKey(
    getVocabStatusBaseKey(levelData, 'vi-jp'),
    username
  );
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
  const [editForm, setEditForm] = useState({
    word_jp: '',
    reading: '',
    han_viet: '',
    meaning_vi: '',
    topic: '',
    example_jp: '',
    example_vi: '',
  });

  // Active full-page Flashcard Session (driven by clicking a deck or direct URL route)
  const [activeFlashcard, setActiveFlashcard] = useState(() =>
    routeStudyMode === 'flashcard' && routeFlashcardDir
      ? {
          lesson: routeLesson || initialSession.selectedLesson || 'all',
          direction: routeFlashcardDir,
          isSrs: false,
          srsWordIds: null,
          initialShuffle: false,
        }
      : null
  );
  const [openDeckMenuKey, setOpenDeckMenuKey] = useState(null);
  const [visibleWordCount, setVisibleWordCount] = useState(INITIAL_VISIBLE_WORDS);
  const deckMenuRef = useRef(null);

  const [localShowFurigana, setLocalShowFurigana] = useState(showFurigana);
  const effectiveShowFurigana = setShowFurigana ? showFurigana : localShowFurigana;

  const [vocabStatusByDir, setVocabStatusByDir] = useState(() => {
    const readMap = (key) => {
      try {
        const saved = localStorage.getItem(key);
        const parsed = saved ? JSON.parse(saved) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    };
    return {
      'jp-vi': readMap(vocabStatusJpViKey),
      'vi-jp': readMap(vocabStatusViJpKey),
    };
  });

  const [vocabSrsByDir, setVocabSrsByDir] = useState(() => ({
    'jp-vi': loadVocabSrsMap(level, username, 'jp-vi'),
    'vi-jp': loadVocabSrsMap(level, username, 'vi-jp'),
  }));
  const [srsTick, setSrsTick] = useState(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(vocabStatusJpViKey, JSON.stringify(vocabStatusByDir['jp-vi']));
    } catch {
      // ignore storage error
    }
  }, [vocabStatusByDir, vocabStatusJpViKey]);

  useEffect(() => {
    try {
      localStorage.setItem(vocabStatusViJpKey, JSON.stringify(vocabStatusByDir['vi-jp']));
    } catch {
      // ignore storage error
    }
  }, [vocabStatusByDir, vocabStatusViJpKey]);

  useEffect(() => {
    saveVocabSrsMap(level, username, vocabSrsByDir['jp-vi'], 'jp-vi');
  }, [level, username, vocabSrsByDir]);

  useEffect(() => {
    saveVocabSrsMap(level, username, vocabSrsByDir['vi-jp'], 'vi-jp');
  }, [level, username, vocabSrsByDir]);

  useEffect(() => {
    if (!vocabSessionKey) return;
    try {
      localStorage.setItem(
        vocabSessionKey,
        JSON.stringify({
          selectedLesson,
          studyMode,
          filterKanjiOnly,
          filterReviewOnly,
        })
      );
    } catch {
      // ignore storage error
    }
  }, [vocabSessionKey, selectedLesson, studyMode, filterKanjiOnly, filterReviewOnly]);

  // Close deck item `⋮` menu on outside click
  useEffect(() => {
    if (!openDeckMenuKey) return undefined;
    const onDocClick = (e) => {
      if (deckMenuRef.current && !deckMenuRef.current.contains(e.target)) {
        setOpenDeckMenuKey(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openDeckMenuKey]);

  // Sync Hash URL route
  const prevFlashcardOpenRef = useRef(Boolean(activeFlashcard));
  useEffect(() => {
    const isNowOpen = Boolean(activeFlashcard);
    const toggledSession = isNowOpen !== prevFlashcardOpenRef.current;
    prevFlashcardOpenRef.current = isNowOpen;

    onRouteChange?.({
      lesson: activeFlashcard?.lesson || selectedLesson,
      studyMode,
      flashcardDir: studyMode === 'flashcard' && activeFlashcard ? activeFlashcard.direction : null,
      pushHistory: toggledSession,
    });
  }, [selectedLesson, studyMode, activeFlashcard, onRouteChange]);

  const handleToggleFurigana = useCallback(() => {
    if (setShowFurigana) {
      setShowFurigana((prev) => !prev);
    } else {
      setLocalShowFurigana((prev) => !prev);
    }
  }, [setShowFurigana]);

  const activeBaseVocab = useMemo(
    () =>
      vocabData
        .filter((item) => !deletedIds.has(item.id))
        .map((item) => (editedMap[item.id] ? { ...item, ...editedMap[item.id] } : item)),
    [vocabData, deletedIds, editedMap]
  );

  const posCounts = useMemo(() => {
    const allPool = customVocab.length > 0 ? [...customVocab, ...activeBaseVocab] : activeBaseVocab;
    const counts = { noun: 0, adj: 0, verb: 0 };
    for (const item of allPool) {
      const p = inferWordPos(item);
      if (p in counts) counts[p]++;
    }
    return counts;
  }, [activeBaseVocab, customVocab]);

  // Filter words for a specific lesson target with current search/kanji/review filters
  const getWordsForLesson = useCallback(
    (lessonKey, { applyReviewFilter = false, applySearch = true, direction = null } = {}) => {
      let list = activeBaseVocab;

      if (lessonKey === 'custom') {
        list = customVocab;
      } else if (lessonKey === 'all') {
        list = customVocab.length > 0 ? [...customVocab, ...activeBaseVocab] : activeBaseVocab;
      } else if (isPosScope(lessonKey)) {
        const allPool =
          customVocab.length > 0 ? [...customVocab, ...activeBaseVocab] : activeBaseVocab;
        list = allPool.filter((item) => inferWordPos(item) === lessonKey);
      } else {
        const lessonNum = Number(lessonKey);
        list = list.filter((item) => item.lesson === lessonNum);
      }

      if (filterKanjiOnly) {
        list = list.filter((item) => hasKanjiChar(item.word_jp));
      }

      if (applySearch && deferredSearchQuery.trim()) {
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

      if (applyReviewFilter) {
        if (direction === 'jp-vi' || direction === 'vi-jp') {
          const dirMap = vocabStatusByDir[direction] || {};
          list = list.filter((item) => {
            const st = dirMap[item.id];
            return st === 'review' || st === 'unsure';
          });
        } else {
          const jpMap = vocabStatusByDir['jp-vi'] || {};
          const viMap = vocabStatusByDir['vi-jp'] || {};
          list = list.filter((item) => {
            const stJp = jpMap[item.id];
            const stVi = viMap[item.id];
            return (
              stJp === 'review' ||
              stJp === 'unsure' ||
              stVi === 'review' ||
              stVi === 'unsure'
            );
          });
        }
      }

      return list;
    },
    [activeBaseVocab, customVocab, filterKanjiOnly, deferredSearchQuery, vocabStatusByDir]
  );

  const baseScopeVocab = useMemo(
    () => getWordsForLesson(selectedLesson, { applyReviewFilter: false, applySearch: true }),
    [getWordsForLesson, selectedLesson]
  );

  const filteredVocab = useMemo(
    () =>
      filterReviewOnly
        ? baseScopeVocab.filter((item) => {
            const stJp = vocabStatusByDir['jp-vi']?.[item.id];
            const stVi = vocabStatusByDir['vi-jp']?.[item.id];
            return (
              stJp === 'review' ||
              stJp === 'unsure' ||
              stVi === 'review' ||
              stVi === 'unsure'
            );
          })
        : baseScopeVocab,
    [baseScopeVocab, filterReviewOnly, vocabStatusByDir]
  );

  const dueSrsByDir = useMemo(
    () => ({
      'jp-vi': getDueVocabIds(
        vocabSrsByDir['jp-vi'],
        baseScopeVocab,
        vocabStatusByDir['jp-vi'],
        srsTick
      ),
      'vi-jp': getDueVocabIds(
        vocabSrsByDir['vi-jp'],
        baseScopeVocab,
        vocabStatusByDir['vi-jp'],
        srsTick
      ),
    }),
    [vocabSrsByDir, baseScopeVocab, vocabStatusByDir, srsTick]
  );

  const scopeStats = useMemo(() => {
    const compute = (dir) => {
      const map = vocabStatusByDir[dir] || {};
      let mastered = 0;
      let review = 0;
      for (const item of baseScopeVocab) {
        const st = map[item.id];
        if (st === 'mastered') mastered++;
        else if (st === 'review' || st === 'unsure') review++;
      }
      return { mastered, review };
    };
    return {
      total: baseScopeVocab.length,
      jpVi: compute('jp-vi'),
      viJp: compute('vi-jp'),
    };
  }, [baseScopeVocab, vocabStatusByDir]);

  // Build Flashcard Deck list (each lesson has 2 decks: Việt - Nhật & Nhật - Việt with independent progress)
  const flashcardDecks = useMemo(() => {
    const buildDeck = (lessonKey, label, direction, dirLabel) => {
      const words = getWordsForLesson(lessonKey, {
        applyReviewFilter: filterReviewOnly,
        applySearch: true,
        direction,
      });
      if (words.length === 0) return null;
      const dirStatus = vocabStatusByDir[direction] || {};
      let mastered = 0;
      let needReview = 0;
      for (const w of words) {
        const st = dirStatus[w.id];
        if (st === 'mastered') mastered++;
        else if (st === 'review' || st === 'unsure') needReview++;
      }

      return {
        id: `${lessonKey}-${direction}`,
        lessonKey,
        lessonLabel: label,
        direction,
        dirLabel,
        total: words.length,
        mastered,
        needReview,
      };
    };

    const buildDeckGroup = (lessonKey, label) =>
      [
        buildDeck(lessonKey, label, 'vi-jp', 'Việt - Nhật'),
        buildDeck(lessonKey, label, 'jp-vi', 'Nhật - Việt'),
      ].filter(Boolean);

    if (selectedLesson === 'custom') {
      return buildDeckGroup('custom', 'Từ vựng tự thêm');
    }

    const posMeta = getPosScopeMeta(selectedLesson);
    if (posMeta) {
      return buildDeckGroup(posMeta.key, `${posMeta.fullLabel} ${level}`);
    }

    if (selectedLesson !== 'all') {
      return buildDeckGroup(selectedLesson, `Bài ${selectedLesson}`);
    }

    // selectedLesson === 'all': gộp toàn bộ các bài thành đúng 2 bộ thẻ (Việt - Nhật & Nhật - Việt)
    return buildDeckGroup('all', `Tất cả (${lessonRangeLabel})`);
  }, [
    selectedLesson,
    lessonRangeLabel,
    level,
    getWordsForLesson,
    filterReviewOnly,
    vocabStatusByDir,
  ]);

  const handleSelectLesson = (lessonVal) => {
    setSelectedLesson(lessonVal);
    setVisibleWordCount(INITIAL_VISIBLE_WORDS);
    setOpenDeckMenuKey(null);
  };

  // Record study outcome (used by Flashcard, Quiz, Listen, Typing) — strictly scoped per direction
  const recordWordStudyOutcome = useCallback(
    (
      wordId,
      { correct, assisted = false, mode = 'flashcard', explicitStatus = null, direction = 'jp-vi' }
    ) => {
      if (wordId === undefined || wordId === null) return 0;
      const targetDir = direction === 'vi-jp' ? 'vi-jp' : 'jp-vi';
      const now = Date.now();
      const nextStatus =
        explicitStatus || (correct && !assisted ? 'mastered' : assisted ? 'unsure' : 'review');

      setVocabStatusByDir((prev) => ({
        ...prev,
        [targetDir]: {
          ...prev[targetDir],
          [wordId]: nextStatus,
        },
      }));
      setVocabSrsByDir((prev) => ({
        ...prev,
        [targetDir]: updateVocabSrsEntry(prev[targetDir], wordId, { correct, assisted }, now),
      }));
      setSrsTick(now);

      if (correct && !assisted) {
        return (
          awardVocabStudyXp(username, { level, wordId, mode: `${mode}:${targetDir}`, xp: 2 }, now) ||
          0
        );
      }
      return 0;
    },
    [username, level]
  );

  // Flashcard 3-level rating handler: 'review' (Chưa thuộc) | 'unsure' (Chưa chắc) | 'mastered' (Đã thuộc)
  const handleRateFlashcardWord = useCallback(
    (wordId, rating) => {
      const targetDir = activeFlashcard?.direction === 'vi-jp' ? 'vi-jp' : 'jp-vi';
      if (rating === 'mastered') {
        recordWordStudyOutcome(wordId, {
          correct: true,
          assisted: false,
          mode: 'flashcard',
          explicitStatus: 'mastered',
          direction: targetDir,
        });
      } else if (rating === 'unsure') {
        recordWordStudyOutcome(wordId, {
          correct: true,
          assisted: true,
          mode: 'flashcard',
          explicitStatus: 'unsure',
          direction: targetDir,
        });
      } else {
        recordWordStudyOutcome(wordId, {
          correct: false,
          assisted: false,
          mode: 'flashcard',
          explicitStatus: 'review',
          direction: targetDir,
        });
      }
    },
    [recordWordStudyOutcome, activeFlashcard]
  );

  const handleOpenDeck = useCallback((lessonKey, direction, { initialShuffle = false } = {}) => {
    setOpenDeckMenuKey(null);
    setStudyMode('flashcard');
    setActiveFlashcard({
      lesson: lessonKey,
      direction,
      isSrs: false,
      srsWordIds: null,
      initialShuffle,
    });
  }, []);

  const handleStartSrsDueSession = useCallback(
    (direction = 'jp-vi') => {
      const targetDir = direction === 'vi-jp' ? 'vi-jp' : 'jp-vi';
      const ids = getDueVocabIds(
        vocabSrsByDir[targetDir],
        baseScopeVocab,
        vocabStatusByDir[targetDir],
        Date.now()
      );
      if (ids.length === 0) return;
      setStudyMode('flashcard');
      setActiveFlashcard({
        lesson: selectedLesson,
        direction: targetDir,
        isSrs: true,
        srsWordIds: ids,
        initialShuffle: false,
      });
    },
    [vocabSrsByDir, baseScopeVocab, vocabStatusByDir, selectedLesson]
  );

  const handleResetLessonProgress = useCallback(
    (lessonKey, label, direction = 'jp-vi') => {
      setOpenDeckMenuKey(null);
      const targetDir = direction === 'vi-jp' ? 'vi-jp' : 'jp-vi';
      const dirLabel = targetDir === 'vi-jp' ? 'Việt - Nhật' : 'Nhật - Việt';
      const targetWords = getWordsForLesson(lessonKey, {
        applyReviewFilter: false,
        applySearch: false,
      });
      if (targetWords.length === 0) return;

      if (
        !window.confirm(
          `Đặt lại toàn bộ tiến độ (Đã thuộc / Chưa chắc / Chưa thuộc / SRS) của ${label} (${dirLabel}) về 0?\n(Dữ liệu chiều học còn lại sẽ không bị ảnh hưởng.)`
        )
      ) {
        return;
      }

      setVocabStatusByDir((prev) => {
        const nextDir = { ...prev[targetDir] };
        targetWords.forEach((item) => {
          delete nextDir[item.id];
        });
        return { ...prev, [targetDir]: nextDir };
      });
      setVocabSrsByDir((prev) => {
        const nextDir = { ...prev[targetDir] };
        targetWords.forEach((item) => {
          delete nextDir[String(item.id)];
        });
        return { ...prev, [targetDir]: nextDir };
      });
      setSrsTick(Date.now());
    },
    [getWordsForLesson]
  );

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

      setVocabStatusByDir((prev) => {
        let changed = false;
        const nextJp = { ...prev['jp-vi'] };
        const nextVi = { ...prev['vi-jp'] };
        if (word.id in nextJp) {
          delete nextJp[word.id];
          changed = true;
        }
        if (word.id in nextVi) {
          delete nextVi[word.id];
          changed = true;
        }
        return changed ? { 'jp-vi': nextJp, 'vi-jp': nextVi } : prev;
      });
      setVocabSrsByDir((prev) => {
        const key = String(word.id);
        let changed = false;
        const nextJp = { ...prev['jp-vi'] };
        const nextVi = { ...prev['vi-jp'] };
        if (key in nextJp) {
          delete nextJp[key];
          changed = true;
        }
        if (key in nextVi) {
          delete nextVi[key];
          changed = true;
        }
        return changed ? { 'jp-vi': nextJp, 'vi-jp': nextVi } : prev;
      });
    },
    [customVocab, level]
  );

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

  // Words & metadata for the currently open Focus Flashcard Session
  const activeSessionMeta = useMemo(() => {
    if (!activeFlashcard) return null;

    if (activeFlashcard.isSrs && Array.isArray(activeFlashcard.srsWordIds)) {
      const idSet = new Set(activeFlashcard.srsWordIds);
      const mapById = new Map(activeBaseVocab.map((w) => [w.id, w]));
      customVocab.forEach((w) => mapById.set(w.id, w));
      const words = activeFlashcard.srsWordIds
        .map((id) => mapById.get(id))
        .filter((w) => w && idSet.has(w.id));

      return {
        title: 'Ôn SRS đến hạn',
        subtitle: `${level} · ${words.length} từ đến hạn`,
        lessonLabel: 'Ôn SRS đến hạn',
        words,
      };
    }

    const words = getWordsForLesson(activeFlashcard.lesson, {
      applyReviewFilter: filterReviewOnly,
      applySearch: true,
      direction: activeFlashcard.direction,
    });
    const posMeta = getPosScopeMeta(activeFlashcard.lesson);
    const lessonLabel =
      activeFlashcard.lesson === 'all'
        ? `Tất cả (${lessonRangeLabel})`
        : activeFlashcard.lesson === 'custom'
          ? 'Từ vựng tự thêm'
          : posMeta
            ? `${posMeta.fullLabel} ${level}`
            : `Bài ${activeFlashcard.lesson}`;

    const filterBadges = [];
    if (filterKanjiOnly) filterBadges.push('Có chữ Hán');
    if (filterReviewOnly) filterBadges.push('Từ cần ôn');
    if (deferredSearchQuery.trim()) filterBadges.push(`Tìm: "${deferredSearchQuery.trim()}"`);

    const subtitle = `${level} · ${words.length} từ${
      filterBadges.length > 0 ? ` · ${filterBadges.join(' · ')}` : ''
    }`;

    return {
      title: lessonLabel,
      subtitle,
      lessonLabel,
      words,
    };
  }, [
    activeFlashcard,
    activeBaseVocab,
    customVocab,
    getWordsForLesson,
    filterReviewOnly,
    filterKanjiOnly,
    deferredSearchQuery,
    lessonRangeLabel,
    level,
  ]);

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

  const visibleWordList = filteredVocab.slice(0, visibleWordCount);
  const remainingWords = Math.max(0, filteredVocab.length - visibleWordList.length);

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
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)] inline-flex items-center gap-1"
                  title="Tiến độ đã thuộc chiều Nhật – Việt"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    N→V: {scopeStats.jpVi.mastered}/{scopeStats.total}
                  </span>
                </span>
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] inline-flex items-center gap-1"
                  title="Tiến độ đã thuộc chiều Việt – Nhật"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    V→N: {scopeStats.viJp.mastered}/{scopeStats.total}
                  </span>
                </span>
                {dueSrsByDir['jp-vi'].length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleStartSrsDueSession('jp-vi')}
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg text-white bg-[var(--kb-badge-due)] hover:brightness-105 inline-flex items-center gap-1 transition-all"
                    title="Ôn các từ vựng đến hạn SRS (chiều Nhật – Việt)"
                  >
                    <Clock className="w-3 h-3" />
                    <span>SRS N→V ({dueSrsByDir['jp-vi'].length})</span>
                  </button>
                )}
                {dueSrsByDir['vi-jp'].length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleStartSrsDueSession('vi-jp')}
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg text-white bg-[#b45309] hover:brightness-105 inline-flex items-center gap-1 transition-all"
                    title="Ôn các từ vựng đến hạn SRS (chiều Việt – Nhật)"
                  >
                    <Clock className="w-3 h-3" />
                    <span>SRS V→N ({dueSrsByDir['vi-jp'].length})</span>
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
                  onClick={() => {
                    setStudyMode(id);
                    if (id !== 'flashcard') setActiveFlashcard(null);
                  }}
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
          <select
            aria-label="Chọn nhanh bài học"
            value={selectedLesson}
            onChange={(e) => handleSelectLesson(e.target.value)}
            className="sm:hidden mt-0.5 px-3 py-1.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-xs font-bold text-[var(--kb-text)] shrink-0"
          >
            <option value="all">Tất cả ({lessonRangeLabel})</option>
            {POS_SCOPES.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label} ({posCounts[item.key] || 0})
              </option>
            ))}
            {customVocab.length > 0 && (
              <option value="custom">Tự thêm ({customVocab.length})</option>
            )}
            {lessons.map((num) => (
              <option key={num} value={String(num)}>
                Bài {num}
              </option>
            ))}
          </select>

          <HorizontalScrollStrip
            activeKey={`${level}-${selectedLesson}`}
            ariaLabel="Danh sách bài học"
            className="flex items-center gap-1.5 py-0.5"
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

            {POS_SCOPES.map((item) => {
              const active = selectedLesson === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-active={active ? 'true' : undefined}
                  onClick={() => handleSelectLesson(item.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                    active
                      ? 'bg-[var(--kb-green)] text-white'
                      : 'bg-[var(--kb-green-soft-2)] text-[var(--kb-green)] border border-[var(--kb-border-strong)] hover:border-[var(--kb-green)]'
                  }`}
                  title={`${item.fullLabel} cấp độ ${level}`}
                >
                  {item.label} ({posCounts[item.key] || 0})
                </button>
              );
            })}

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

            <span
              aria-hidden="true"
              className="h-4 w-px bg-[var(--kb-border-strong)] mx-0.5 shrink-0"
            />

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
                setVisibleWordCount(INITIAL_VISIBLE_WORDS);
              }}
              placeholder="Tìm Kanji, Kana, Tiếng Việt..."
              className="w-full pl-8.5 pr-7 py-1.5 text-xs bg-[var(--kb-bg)] text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] border border-[var(--kb-border-strong)] rounded-xl focus:outline-none focus:border-[var(--kb-green)] focus:bg-[var(--kb-surface)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVisibleWordCount(INITIAL_VISIBLE_WORDS);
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
              setFilterKanjiOnly((prev) => !prev);
              setVisibleWordCount(INITIAL_VISIBLE_WORDS);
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
              setFilterReviewOnly((prev) => !prev);
              setVisibleWordCount(INITIAL_VISIBLE_WORDS);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              filterReviewOnly
                ? 'bg-[#b45309] text-white border-[#b45309]'
                : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border-strong)] hover:border-[#b45309]'
            }`}
            title="Lọc các từ đánh dấu Chưa thuộc / Chưa chắc"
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
        /* ==================== FLASHCARD DECK LIST + VOCABULARY LIST ==================== */
        <div className="space-y-4">
          {flashcardDecks.length === 0 ? (
            <div className="jpd-card p-10 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-[var(--kb-coral)] mx-auto" />
              <h3 className="jpd-serif text-lg font-bold text-[var(--kb-text)]">
                Không tìm thấy bộ thẻ phù hợp
              </h3>
              <p className="text-xs text-[var(--kb-muted)]">
                Hãy thử đổi bài học, xóa từ khóa tìm kiếm hoặc tắt bộ lọc &ldquo;Từ cần ôn&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedLesson('all');
                  setSearchQuery('');
                  setFilterKanjiOnly(false);
                  setFilterReviewOnly(false);
                  setVisibleWordCount(INITIAL_VISIBLE_WORDS);
                }}
                className="jpd-btn-primary px-4 py-2 text-xs"
              >
                Xem tất cả {activeBaseVocab.length} từ vựng
              </button>
            </div>
          ) : (
            <>
              {/* SECTION 1: FLASHCARD DECKS (NotebookLM Studio Style) */}
              <section className="jpd-card p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="jpd-serif text-sm sm:text-base font-bold text-[var(--kb-text)]">
                      Bộ thẻ Flashcard
                    </h2>
                    <p className="text-[11px] text-[var(--kb-muted)]">
                      Bấm vào một bộ thẻ để mở trang học tập trung toàn màn hình
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--kb-bg)] border border-[var(--kb-border)] text-[var(--kb-muted)]">
                    {flashcardDecks.length} bộ thẻ
                  </span>
                </div>

                <div className="space-y-1.5">
                  {flashcardDecks.map((deck) => {
                    const progressPct =
                      deck.total > 0 ? Math.round((deck.mastered / deck.total) * 100) : 0;
                    const isMenuOpen = openDeckMenuKey === deck.id;

                    return (
                      <div
                        key={deck.id}
                        className="group relative flex items-center justify-between gap-3 px-3.5 py-3 rounded-2xl bg-[var(--kb-bg)]/65 hover:bg-[var(--kb-green-soft-2)] border border-[var(--kb-border)] hover:border-[var(--kb-green)]/45 transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenDeck(deck.lessonKey, deck.direction)}
                          className="flex-1 min-w-0 flex items-center gap-3.5 text-left"
                        >
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                              deck.direction === 'vi-jp'
                                ? 'bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)]'
                                : 'bg-[var(--kb-green-soft)] text-[var(--kb-green)]'
                            }`}
                          >
                            <Layers className="w-5 h-5" />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-[var(--kb-text)] group-hover:text-[var(--kb-green)] transition-colors truncate">
                                {deck.lessonLabel} ({deck.dirLabel})
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-[var(--kb-muted)] flex-wrap">
                              <span>{deck.total} từ</span>
                              <span>·</span>
                              <span className="text-[var(--kb-ok-text)] font-medium">
                                Đã thuộc {deck.mastered}
                              </span>
                              {deck.needReview > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-[var(--kb-warn-text)] font-medium">
                                    Cần ôn {deck.needReview}
                                  </span>
                                </>
                              )}
                              {progressPct > 0 && (
                                <span className="hidden sm:inline-flex items-center gap-1.5 ml-1">
                                  <span className="w-16 h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden inline-block">
                                    <span
                                      className="block h-full bg-[var(--kb-green)] rounded-full transition-all"
                                      style={{ width: `${progressPct}%` }}
                                    />
                                  </span>
                                  <span className="text-[10px] font-semibold tabular-nums">
                                    {progressPct}%
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>

                          <ChevronRight className="w-4 h-4 text-[var(--kb-subtle)] group-hover:text-[var(--kb-green)] group-hover:translate-x-0.5 transition-all shrink-0 hidden sm:block" />
                        </button>

                        {/* Deck Item Menu `⋮` */}
                        <div
                          className="relative shrink-0"
                          ref={isMenuOpen ? deckMenuRef : undefined}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenDeckMenuKey((prev) => (prev === deck.id ? null : deck.id));
                            }}
                            className="p-2 rounded-xl text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] transition-colors"
                            title="Tùy chọn bộ thẻ"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {isMenuOpen && (
                            <div className="absolute right-0 mt-1 w-48 jpd-card p-1.5 shadow-xl z-30 text-xs space-y-0.5 animate-fadeIn">
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenDeck(deck.lessonKey, deck.direction, {
                                    initialShuffle: true,
                                  })
                                }
                                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)] font-medium"
                              >
                                <Shuffle className="w-3.5 h-3.5 text-[var(--kb-green)]" />
                                <span>Học xáo trộn ngay</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleResetLessonProgress(
                                    deck.lessonKey,
                                    deck.lessonLabel,
                                    deck.direction
                                  )
                                }
                                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-err-bg)] text-[var(--kb-err-text)] font-semibold"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Đặt lại tiến độ ({deck.dirLabel})</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* SECTION 2: VOCABULARY LIST BELOW DECKS */}
              <section className="jpd-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--kb-green)]" />
                    <h2 className="jpd-serif text-sm sm:text-base font-bold text-[var(--kb-text)]">
                      Danh sách từ vựng ({filteredVocab.length})
                    </h2>
                  </div>
                  <p className="text-[11px] text-[var(--kb-muted)]">
                    Bấm biểu tượng loa để nghe phát âm nhanh
                  </p>
                </div>

                <div className="divide-y divide-[var(--kb-border)]">
                  {visibleWordList.map((word) => {
                    const stJp = vocabStatusByDir['jp-vi']?.[word.id];
                    const stVi = vocabStatusByDir['vi-jp']?.[word.id];
                    const renderDirBadge = (st, dirPrefix) => {
                      if (st === 'mastered') {
                        return (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)] whitespace-nowrap">
                            {dirPrefix} · Đã thuộc
                          </span>
                        );
                      }
                      if (st === 'unsure') {
                        return (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] whitespace-nowrap">
                            {dirPrefix} · Chưa chắc
                          </span>
                        );
                      }
                      if (st === 'review') {
                        return (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--kb-err-bg)] text-[var(--kb-err-text)] whitespace-nowrap">
                            {dirPrefix} · Chưa thuộc
                          </span>
                        );
                      }
                      return null;
                    };
                    return (
                      <div
                        key={word.id}
                        className="py-2.5 sm:py-3 flex items-start sm:items-center justify-between gap-3 hover:bg-[var(--kb-bg)]/50 -mx-2 px-2 rounded-xl transition-colors"
                      >
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              speech?.speak?.(word.reading || word.word_jp, speed)
                            }
                            className="mt-0.5 sm:mt-0 p-2 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border)] text-[var(--kb-muted)] hover:text-[var(--kb-green)] hover:border-[var(--kb-green)] transition-colors shrink-0"
                            title="Nghe phát âm"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>

                          <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 items-baseline">
                            <div className="sm:col-span-5 flex items-baseline gap-2 flex-wrap min-w-0">
                              <span className="jpd-kanji text-base font-bold text-[var(--kb-text)]">
                                {word.word_jp}
                              </span>
                              {effectiveShowFurigana &&
                                word.reading &&
                                word.reading !== word.word_jp && (
                                  <span className="text-xs font-medium text-[var(--kb-green)] font-japanese">
                                    {word.reading}
                                  </span>
                                )}
                              {word.han_viet && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--kb-peach)] text-[var(--kb-hint-text)]">
                                  {word.han_viet}
                                </span>
                              )}
                            </div>

                            <div className="sm:col-span-7 space-y-0.5">
                              <div className="text-xs sm:text-sm text-[var(--kb-muted)] font-medium">
                                {word.meaning_vi}
                              </div>
                              {(word.example_jp || word.example_vi) && (
                                <p className="text-[11px] text-[var(--kb-subtle)] truncate">
                                  {word.example_jp}
                                  {word.example_jp && word.example_vi ? ' — ' : ''}
                                  {word.example_vi}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
                          {renderDirBadge(stJp, 'N→V')}
                          {renderDirBadge(stVi, 'V→N')}

                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(word)}
                            className="p-1.5 rounded-lg text-[var(--kb-subtle)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] transition-colors"
                            title="Chỉnh sửa từ"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCard(word)}
                            className="p-1.5 rounded-lg text-[var(--kb-subtle)] hover:text-[var(--kb-err-text)] hover:bg-[var(--kb-err-bg)] transition-colors"
                            title="Xóa từ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {remainingWords > 0 && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleWordCount((prev) => prev + 60)}
                      className="jpd-btn-outline px-4 py-2 text-xs"
                    >
                      Xem thêm {Math.min(60, remainingWords)} từ (còn {remainingWords} từ)
                    </button>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* ==================== FULL-PAGE FOCUS FLASHCARD SESSION ==================== */}
      {studyMode === 'flashcard' && activeFlashcard && activeSessionMeta && (
        <VocabFlashcardSession
          key={`${activeFlashcard.lesson}-${activeFlashcard.direction}-${activeFlashcard.isSrs ? 'srs' : 'deck'}-${activeFlashcard.initialShuffle ? 'shuf' : 'ord'}`}
          title={activeSessionMeta.title}
          subtitle={activeSessionMeta.subtitle}
          words={activeSessionMeta.words}
          direction={activeFlashcard.direction}
          initialShuffle={activeFlashcard.initialShuffle}
          vocabStatus={vocabStatusByDir[activeFlashcard.direction] || {}}
          vocabSrs={vocabSrsByDir[activeFlashcard.direction] || {}}
          srsTick={srsTick}
          showFurigana={effectiveShowFurigana}
          onToggleFurigana={handleToggleFurigana}
          speech={speech}
          speed={speed}
          isModalOpen={Boolean(editingWord)}
          onDirectionChange={(nextDir) =>
            setActiveFlashcard((prev) => (prev ? { ...prev, direction: nextDir } : null))
          }
          onRateWord={handleRateFlashcardWord}
          onEditWord={handleOpenEditModal}
          onDeleteWord={handleDeleteCard}
          onResetDeckProgress={
            !activeFlashcard.isSrs
              ? () =>
                  handleResetLessonProgress(
                    activeFlashcard.lesson,
                    activeSessionMeta.lessonLabel,
                    activeFlashcard.direction
                  )
              : undefined
          }
          onSwitchToQuiz={() => {
            setSelectedLesson(activeFlashcard.lesson);
            setActiveFlashcard(null);
            setStudyMode('quiz');
          }}
          onClose={() => setActiveFlashcard(null)}
        />
      )}

      {/* MODAL CHỈNH SỬA THẺ TỪ VỰNG */}
      {editingWord &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setEditingWord(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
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
        </div>,
          document.body
        )}
    </div>
  );
}
