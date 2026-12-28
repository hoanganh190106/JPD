import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  BookOpen,
  RotateCw,
  Volume2,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  CheckCircle2,
  AlertCircle,
  Search,
  Sparkles,
  Award,
  RefreshCcw,
  HelpCircle,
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
import { getLevelData, getLessonNumbers, getLessonRangeLabel } from '../data/levelRegistry';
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

const EXERCISE_IMAGE_ASSETS = import.meta.glob('../assets/exercises/*.jpg', {
  eager: true,
  import: 'default',
});

function resolveExerciseImage(imagePath) {
  if (!imagePath) return null;
  const fileName = imagePath.split('/').pop();
  return EXERCISE_IMAGE_ASSETS[`../assets/exercises/${fileName}`] || imagePath;
}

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

function createRandomSeed() {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

const KANJI_CHAR_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf々]/;

function hasKanjiChar(text = '') {
  return KANJI_CHAR_REGEX.test(String(text));
}

export default function VocabPractice({
  level = 'N5',
  onSwitchToN5,
  showFurigana,
  setShowFurigana,
  speech,
  speed,
  setSpeed,
}) {
  const levelData = useMemo(() => getLevelData(level), [level]);
  const vocabData = levelData.vocabulary;
  const exercisesData = levelData.vocabExercises;
  const exerciseExamplesData = levelData.exerciseExamples;
  const vocabStatusKey = levelData.storageKeys.vocabStatus;
  const vocabDirectionKey = levelData.storageKeys.vocabDirection;
  const lessons = useMemo(
    () => getLessonNumbers(vocabData, exercisesData, exerciseExamplesData),
    [vocabData, exercisesData, exerciseExamplesData]
  );
  const lessonRangeLabel = useMemo(() => getLessonRangeLabel(lessons), [lessons]);

  const [subMode, setSubMode] = useState('flashcard');
  const [selectedLesson, setSelectedLesson] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterReviewOnly, setFilterReviewOnly] = useState(false);
  const [filterKanjiOnly, setFilterKanjiOnly] = useState(false);
  const [customVocab, setCustomVocab] = useState(() => (level === 'N5' ? getCustomVocab() : []));
  const [deletedIds, setDeletedIds] = useState(() => (level === 'N5' ? getDeletedVocabIds() : new Set()));
  const [editedMap, setEditedMap] = useState(() => (level === 'N5' ? getEditedVocabMap() : {}));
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
  const [shuffleNotice, setShuffleNotice] = useState('');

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
  const [currentIndex, setCurrentIndex] = useState(0);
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
  const [reviewSessionIds, setReviewSessionIds] = useState(null); // null | array of word ids
  const [shuffleSessionIds, setShuffleSessionIds] = useState(null); // null | array of untouched word ids
  const [shuffleSeed, setShuffleSeed] = useState(null); // null = thứ tự gốc | number = đã tráo thẻ
  const [cardAnimKey, setCardAnimKey] = useState(0);
  const [slideDirection, setSlideDirection] = useState('next');
  const [copiedKey, setCopiedKey] = useState(null);
  const copyTimerRef = useRef(null);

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

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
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
  }, [activeBaseVocab, selectedLesson, filterKanjiOnly, searchQuery, customVocab]);

  const activeReviewStatus =
    filterReviewOnly && !reviewSessionIds && !shuffleSessionIds ? vocabStatus : null;

  const filteredVocab = useMemo(() => {
    let list = baseScopeVocab;

    if (reviewSessionIds) {
      const idSet = new Set(reviewSessionIds);
      const mapById = new Map(baseScopeVocab.map((item) => [item.id, item]));
      list = reviewSessionIds
        .map((id) => mapById.get(id))
        .filter((item) => item && idSet.has(item.id));
    } else if (shuffleSessionIds) {
      const idSet = new Set(shuffleSessionIds);
      const mapById = new Map(baseScopeVocab.map((item) => [item.id, item]));
      list = shuffleSessionIds
        .map((id) => mapById.get(id))
        .filter((item) => item && idSet.has(item.id));
    } else if (activeReviewStatus) {
      list = baseScopeVocab.filter((item) => activeReviewStatus[item.id] === 'review');
    }

    if (shuffleSeed !== null) {
      return sortWithSeed(list, shuffleSeed, (item) => item.id);
    }

    return list;
  }, [baseScopeVocab, reviewSessionIds, shuffleSessionIds, activeReviewStatus, shuffleSeed]);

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
    if (filteredVocab.length === 0) return;
    triggerCardTransition('next');
    setCurrentIndex((prev) => (prev + 1) % filteredVocab.length);
  }, [filteredVocab.length, triggerCardTransition]);

  const handlePrevCard = useCallback(() => {
    if (filteredVocab.length === 0) return;
    triggerCardTransition('prev');
    setCurrentIndex((prev) => (prev - 1 + filteredVocab.length) % filteredVocab.length);
  }, [filteredVocab.length, triggerCardTransition]);

  // Tráo ngẫu nhiên:
  // - Nếu đang ở vòng ôn từ chưa thuộc: tráo trong vòng ôn đó
  // - Ngược lại: CHỈ lấy những thẻ CHƯA CÓ THAO TÁC GÌ (!vocabStatus[id]) để tráo (bỏ qua Đã nhớ / Cần ôn lại)
  const handleShuffleDeck = () => {
    setShuffleNotice('');

    if (reviewSessionIds) {
      if (filteredVocab.length <= 1) return;
      setShuffleSeed(createRandomSeed());
      setCurrentIndex(0);
      setIsFlashcardCompleted(false);
      triggerCardTransition('next');
      return;
    }

    const untouchedIds = baseScopeVocab
      .filter((item) => !vocabStatus[item.id])
      .map((item) => item.id);

    if (untouchedIds.length === 0) {
      setShuffleNotice(
        'Tất cả các từ trong phần này đều đã được đánh dấu (Đã nhớ hoặc Cần ôn lại), không còn từ chưa thao tác để tráo.'
      );
      return;
    }

    setFilterReviewOnly(false);
    setShuffleSessionIds(untouchedIds);
    setShuffleSeed(createRandomSeed());
    setCurrentIndex(0);
    setIsFlashcardCompleted(false);
    triggerCardTransition('next');
  };

  // Khôi phục toàn bộ danh sách theo thứ tự gốc của giáo trình
  const handleResetOrder = () => {
    setShuffleNotice('');
    setShuffleSessionIds(null);
    setShuffleSeed(null);
    setCurrentIndex(0);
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
        setDeletedIds(addDeletedVocabId(word.id));
      }

      setVocabStatus((prev) => {
        if (!(word.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[word.id];
        return copy;
      });

      if (reviewSessionIds) {
        const nextReview = reviewSessionIds.filter((id) => id !== word.id);
        setReviewSessionIds(nextReview.length > 0 ? nextReview : null);
        if (nextReview.length === 0) {
          setIsFlashcardCompleted(true);
        }
      }

      if (shuffleSessionIds) {
        const nextShuffle = shuffleSessionIds.filter((id) => id !== word.id);
        setShuffleSessionIds(nextShuffle.length > 0 ? nextShuffle : null);
        if (nextShuffle.length === 0) {
          setShuffleSeed(null);
          setIsFlashcardCompleted(true);
        }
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
      reviewSessionIds,
      shuffleSessionIds,
      filteredVocab.length,
      triggerCardTransition,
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
      setEditedMap(saveEditedVocabItem(editingWord.id, patch));
    }

    setEditingWord(null);
  };

  const handleRestoreDefaultCard = () => {
    if (!editingWord) return;
    setEditedMap(removeEditedVocabItem(editingWord.id));
    setEditingWord(null);
  };

  // Đánh dấu "Đã nhớ" / "Cần ôn lại" -> Ghi nhớ trạng thái + Tự động lướt sang thẻ tiếp theo (hoặc sang trang Tổng kết nếu hết bài)
  const handleMarkAndAdvance = useCallback(
    (wordId, newStatus) => {
      if (!wordId) return;

      const updatedStatus = {
        ...vocabStatus,
        [wordId]: newStatus,
      };
      setVocabStatus(updatedStatus);
      setIsFlipped(false);

      // Trường hợp đang bật filterReviewOnly trực tiếp (ngoài reviewSessionIds) và vừa bấm "Đã nhớ"
      if (filterReviewOnly && !reviewSessionIds && newStatus === 'mastered') {
        const remainingCount = filteredVocab.length - 1;
        if (remainingCount <= 0 || safeIndex >= remainingCount) {
          setFilterReviewOnly(false);
          setIsFlashcardCompleted(true);
          if (remainingCount <= 0) {
            confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
          }
          return;
        }
        // Phần tử kế tiếp tự động dồn lên đúng vị trí safeIndex
        triggerCardTransition('next');
        setCurrentIndex(safeIndex);
        return;
      }

      if (safeIndex + 1 < filteredVocab.length) {
        triggerCardTransition('next');
        setCurrentIndex(safeIndex + 1);
      } else {
        // Đã học hết thẻ cuối cùng -> Mở màn hình tổng kết & gợi ý ôn lại từ chưa thuộc
        setIsFlashcardCompleted(true);
        const remainingNotMastered = baseScopeVocab.filter(
          (item) => updatedStatus[item.id] !== 'mastered'
        );
        if (remainingNotMastered.length === 0 && baseScopeVocab.length > 0) {
          confetti({ particleCount: 110, spread: 75, origin: { y: 0.6 } });
        }
      }
    },
    [
      vocabStatus,
      filterReviewOnly,
      reviewSessionIds,
      filteredVocab.length,
      safeIndex,
      triggerCardTransition,
      baseScopeVocab,
    ]
  );

  // Bắt đầu vòng ôn lại các từ chưa thuộc (tùy chọn tráo ngẫu nhiên luôn)
  const handleStartReviewUnmastered = (shouldShuffle = false) => {
    const ids = scopeStats.unmasteredList.map((item) => item.id);
    if (ids.length === 0) return;
    setShuffleNotice('');
    setFilterReviewOnly(false);
    setShuffleSessionIds(null);
    setReviewSessionIds(ids);
    if (shouldShuffle) {
      setShuffleSeed(createRandomSeed());
    } else {
      setShuffleSeed(null);
    }
    setIsFlashcardCompleted(false);
    setCurrentIndex(0);
    triggerCardTransition('next');
  };

  // Học lại toàn bộ danh sách hiện tại từ đầu
  const handleRestartFlashcardDeck = (shouldShuffle = false) => {
    setShuffleNotice('');
    setReviewSessionIds(null);
    setFilterReviewOnly(false);

    if (shouldShuffle) {
      const untouchedIds = baseScopeVocab
        .filter((item) => !vocabStatus[item.id])
        .map((item) => item.id);
      if (untouchedIds.length === 0) {
        setShuffleSessionIds(null);
        setShuffleSeed(null);
        setIsFlashcardCompleted(false);
        setCurrentIndex(0);
        setShuffleNotice(
          'Tất cả các từ trong phần này đều đã được đánh dấu (Đã nhớ hoặc Cần ôn lại), không còn từ chưa thao tác để tráo.'
        );
        return;
      }
      setShuffleSessionIds(untouchedIds);
      setShuffleSeed(createRandomSeed());
    } else {
      setShuffleSessionIds(null);
      setShuffleSeed(null);
    }

    setIsFlashcardCompleted(false);
    setCurrentIndex(0);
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
    handleRestartFlashcardDeck(false);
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

  useEffect(() => {
    if (subMode !== 'flashcard' || isFlashcardCompleted || editingWord) return;

    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextCard();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevCard();
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key.toLowerCase() === 's' && currentWord) {
        e.preventDefault();
        speech.speak(currentWord.reading || currentWord.word_jp, speed);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleToggleFurigana();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    subMode,
    isFlashcardCompleted,
    editingWord,
    handleNextCard,
    handlePrevCard,
    handleToggleFurigana,
    currentWord,
    speed,
    speech,
  ]);

  // ==========================================
  // EXERCISES STATE
  // ==========================================
  const [exerciseViewMode, setExerciseViewMode] = useState('quiz'); // 'quiz' | 'answer-key'
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isRevealedOnly, setIsRevealedOnly] = useState(false);
  const [userScore, setUserScore] = useState({ correct: 0, wrong: 0 });
  const [wrongAnswersList, setWrongAnswersList] = useState([]);
  const [exerciseHistory, setExerciseHistory] = useState({}); // { [exerciseId]: { selectedOption, isCorrect, revealed } }
  const [isCompleted, setIsCompleted] = useState(false);
  const [onlyWrongMode, setOnlyWrongMode] = useState(false);
  const [exerciseShuffleSeed, setExerciseShuffleSeed] = useState(null);
  const [exerciseOptionSeed, setExerciseOptionSeed] = useState(() => createRandomSeed());
  const [answerSearchQuery, setAnswerSearchQuery] = useState('');
  const [reviewFilter, setReviewFilter] = useState('all'); // 'all' | 'wrong'
  const [zoomedImage, setZoomedImage] = useState(null); // null | { src, title }

  const resetFlashcardSession = () => {
    setShuffleNotice('');
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsFlashcardCompleted(false);
    setReviewSessionIds(null);
    setShuffleSessionIds(null);
    setShuffleSeed(null);
    setCardAnimKey((k) => k + 1);
  };

  const resetExerciseProgress = (keepWrongList = false) => {
    setExerciseIndex(0);
    setSelectedAnswer(null);
    setIsAnswered(false);
    setIsRevealedOnly(false);
    setUserScore({ correct: 0, wrong: 0 });
    setExerciseHistory({});
    setIsCompleted(false);
    setOnlyWrongMode(false);
    setReviewFilter('all');
    if (!keepWrongList) {
      setWrongAnswersList([]);
    }
  };

  const handleSelectLesson = (lessonVal) => {
    setSelectedLesson(lessonVal);
    resetFlashcardSession();
    resetExerciseProgress();
  };

  const handleSwitchSubMode = (mode) => {
    setSubMode(mode);
    if (mode === 'exercise' && selectedLesson === 'custom') {
      setSelectedLesson('all');
      resetExerciseProgress();
    }
  };

  const filteredExercises = useMemo(() => {
    let list = exercisesData;
    if (onlyWrongMode) {
      list = wrongAnswersList;
    } else if (selectedLesson !== 'all') {
      const lessonNum = Number(selectedLesson);
      list = list.filter((item) => item.lesson === lessonNum);
    }
    if (exerciseShuffleSeed !== null && !onlyWrongMode) {
      return sortWithSeed(list, exerciseShuffleSeed, (item) => item.id);
    }
    return list;
  }, [exercisesData, selectedLesson, onlyWrongMode, wrongAnswersList, exerciseShuffleSeed]);

  const answerKeyExercises = useMemo(() => {
    let list =
      selectedLesson === 'all'
        ? exercisesData
        : exercisesData.filter((item) => item.lesson === Number(selectedLesson));

    if (answerSearchQuery.trim()) {
      const q = answerSearchQuery.toLowerCase().trim();
      list = list.filter(
        (item) =>
          (item.title && item.title.toLowerCase().includes(q)) ||
          (item.question && item.question.toLowerCase().includes(q)) ||
          (item.correct_answer && item.correct_answer.toLowerCase().includes(q)) ||
          (item.full_sentence_jp && item.full_sentence_jp.toLowerCase().includes(q)) ||
          (item.explanation && item.explanation.toLowerCase().includes(q))
      );
    }
    return list;
  }, [exercisesData, selectedLesson, answerSearchQuery]);

  const filteredExamples = useMemo(() => {
    if (selectedLesson === 'all') return exerciseExamplesData;
    return exerciseExamplesData.filter((ex) => ex.lesson === Number(selectedLesson));
  }, [exerciseExamplesData, selectedLesson]);

  const safeExerciseIndex =
    filteredExercises.length === 0 ? 0 : Math.min(exerciseIndex, filteredExercises.length - 1);
  const currentExercise = filteredExercises[safeExerciseIndex] || null;

  const shuffledCurrentOptions = useMemo(() => {
    if (!currentExercise || !currentExercise.options) return [];
    return sortWithSeed(
      currentExercise.options,
      exerciseOptionSeed + currentExercise.id * 31,
      (opt) => opt
    );
  }, [currentExercise, exerciseOptionSeed]);

  const handleJumpToExercise = (idx) => {
    if (idx < 0 || idx >= filteredExercises.length) return;
    const target = filteredExercises[idx];
    const saved = target ? exerciseHistory[target.id] : null;
    setExerciseIndex(idx);
    if (saved) {
      setSelectedAnswer(saved.selectedOption);
      setIsAnswered(true);
      setIsRevealedOnly(Boolean(saved.revealed));
    } else {
      setSelectedAnswer(null);
      setIsAnswered(false);
      setIsRevealedOnly(false);
    }
  };

  const handleSelectOption = (option) => {
    if (isAnswered || !currentExercise) return;
    setSelectedAnswer(option);
    setIsAnswered(true);
    setIsRevealedOnly(false);

    const isCorrect = option === currentExercise.correct_answer;
    setExerciseHistory((prev) => ({
      ...prev,
      [currentExercise.id]: { selectedOption: option, isCorrect, revealed: false },
    }));

    if (isCorrect) {
      setUserScore((prev) => ({ ...prev, correct: prev.correct + 1 }));
    } else {
      setUserScore((prev) => ({ ...prev, wrong: prev.wrong + 1 }));
      setWrongAnswersList((prev) => {
        if (!prev.some((x) => x.id === currentExercise.id)) {
          return [...prev, currentExercise];
        }
        return prev;
      });
    }
  };

  const handleRevealCurrentAnswer = () => {
    if (isAnswered || !currentExercise) return;
    setSelectedAnswer(currentExercise.correct_answer);
    setIsAnswered(true);
    setIsRevealedOnly(true);
    setUserScore((prev) => ({ ...prev, wrong: prev.wrong + 1 }));
    setExerciseHistory((prev) => ({
      ...prev,
      [currentExercise.id]: {
        selectedOption: null,
        isCorrect: false,
        revealed: true,
      },
    }));
    setWrongAnswersList((prev) => {
      if (!prev.some((x) => x.id === currentExercise.id)) {
        return [...prev, currentExercise];
      }
      return prev;
    });
  };

  const handleNextExercise = () => {
    if (safeExerciseIndex + 1 < filteredExercises.length) {
      handleJumpToExercise(safeExerciseIndex + 1);
    } else {
      setIsCompleted(true);
      if (userScore.correct >= filteredExercises.length * 0.7) {
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
      }
    }
  };

  const handlePrevExercise = () => {
    if (safeExerciseIndex > 0) {
      handleJumpToExercise(safeExerciseIndex - 1);
    }
  };

  const handleRestartExercises = (shouldShuffle = false) => {
    setExerciseIndex(0);
    setSelectedAnswer(null);
    setIsAnswered(false);
    setIsRevealedOnly(false);
    setUserScore({ correct: 0, wrong: 0 });
    setExerciseHistory({});
    setIsCompleted(false);
    setOnlyWrongMode(false);
    setReviewFilter('all');
    setExerciseOptionSeed(createRandomSeed());
    if (shouldShuffle) {
      setExerciseShuffleSeed(createRandomSeed());
    } else {
      setExerciseShuffleSeed(null);
    }
  };

  const handleRetryWrongExercises = () => {
    if (wrongAnswersList.length === 0) return;
    setOnlyWrongMode(true);
    setExerciseIndex(0);
    setSelectedAnswer(null);
    setIsAnswered(false);
    setIsRevealedOnly(false);
    setUserScore({ correct: 0, wrong: 0 });
    setExerciseHistory({});
    setIsCompleted(false);
    setReviewFilter('all');
    setExerciseOptionSeed(createRandomSeed());
  };

  const lessonNumber = Number(selectedLesson);
  const currentLessonPos = lessons.indexOf(lessonNumber);
  const hasNextLesson = !Number.isNaN(lessonNumber) && currentLessonPos !== -1 && currentLessonPos < lessons.length - 1;

  if (vocabData.length === 0 && exercisesData.length === 0 && customVocab.length === 0) {
    return (
      <EmptyLevelState
        level={level}
        tabLabel="Từ vựng & Bài tập"
        filePaths={[
          levelData.filePaths.vocabulary,
          levelData.filePaths.vocabExercises,
          levelData.filePaths.exerciseExamples,
        ]}
        onSwitchToN5={onSwitchToN5}
      />
    );
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto animate-fadeIn">
      {/* Top Controller Bar */}
      <div className="bg-white/95 dark:bg-slate-900/90 backdrop-blur-md p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100/90 dark:bg-slate-800 rounded-2xl border border-slate-200/70 dark:border-slate-700">
            <button
              onClick={() => handleSwitchSubMode('flashcard')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                subMode === 'flashcard'
                  ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Flashcard Từ Vựng</span>
            </button>

            <button
              onClick={() => handleSwitchSubMode('exercise')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                subMode === 'exercise'
                  ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Bài Tập Từ Vựng &amp; Đáp Án</span>
            </button>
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

            {subMode === 'flashcard' && customVocab.length > 0 && (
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

          {subMode === 'flashcard' && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    resetFlashcardSession();
                  }}
                  placeholder="Tìm Kanji, Kana, Tiếng Việt..."
                  className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-violet-500 focus:bg-white dark:focus:bg-slate-800"
                />
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      resetFlashcardSession();
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                onClick={() => {
                  setFilterKanjiOnly((prev) => !prev);
                  resetFlashcardSession();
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
                  setFilterReviewOnly((prev) => !prev);
                  resetFlashcardSession();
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
          )}
        </div>
      </div>

      {/* CHẾ ĐỘ 1: FLASHCARD 3D */}
      {subMode === 'flashcard' && (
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
                    onClick={() => handleSelectLesson(String(lessonNumber + 1))}
                    className="flex items-center gap-2 px-5 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-2xl text-sm font-bold shadow-sm transition-all active:scale-95"
                  >
                    <span>Học tiếp Bài {lessonNumber + 1}</span>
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

                {scopeStats.unseen > 0 && (
                  <button
                    onClick={() => handleRestartFlashcardDeck(true)}
                    className="flex items-center gap-2 px-5 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-violet-50 dark:hover:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-bold transition-all active:scale-95"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Tráo {scopeStats.unseen} từ chưa thao tác</span>
                  </button>
                )}

                {selectedLesson !== 'custom' && (
                  <button
                    onClick={() => {
                      setSubMode('exercise');
                      resetExerciseProgress();
                    }}
                    className="flex items-center gap-2 px-5 py-3 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-2xl text-sm font-bold transition-all"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Làm bài tập trắc nghiệm</span>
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
                  setFilterReviewOnly(false);
                  resetFlashcardSession();
                }}
                className="px-4 py-2 bg-violet-600 text-white rounded-xl text-xs font-bold hover:bg-violet-700"
              >
                Xem tất cả {activeBaseVocab.length} từ vựng
              </button>
            </div>
          ) : (
            <>
              {/* Thông báo khi không còn từ chưa thao tác để tráo */}
              {shuffleNotice && (
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/70 rounded-2xl text-xs text-indigo-900 dark:text-indigo-200 animate-fadeIn">
                  <div className="flex items-center gap-2 font-medium">
                    <AlertCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>{shuffleNotice}</span>
                  </div>
                  <button
                    onClick={() => setShuffleNotice('')}
                    className="p-1 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Banner thông báo khi đang trong chế độ tráo các từ chưa thao tác */}
              {shuffleSessionIds && !reviewSessionIds && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800/70 rounded-2xl text-xs text-violet-900 dark:text-violet-200 animate-fadeIn">
                  <div className="flex items-center gap-2 font-semibold">
                    <Shuffle className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                    <span>
                      Đang tráo <b>{filteredVocab.length} từ chưa có thao tác</b> (đã loại bỏ các từ Đã nhớ &amp; Cần ôn)
                    </span>
                  </div>
                  <button
                    onClick={handleResetOrder}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-violet-200 dark:border-violet-700 text-violet-800 dark:text-violet-200 font-bold hover:bg-violet-100 transition-colors"
                  >
                    Thoát tráo thẻ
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
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-all active:scale-95"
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
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-all active:scale-95"
                    title="Từ sau (Phím →)"
                  >
                    <span className="hidden sm:inline">Sau</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <button
                    onClick={handleShuffleDeck}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition-all active:scale-95 ${
                      shuffleSeed !== null
                        ? 'bg-violet-600 text-white shadow-xs hover:bg-violet-700'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-violet-50 dark:hover:bg-violet-950/70 hover:text-violet-600 dark:hover:text-violet-300 text-slate-600 dark:text-slate-300'
                    }`}
                    title={
                      reviewSessionIds
                        ? 'Tráo ngẫu nhiên các từ đang ôn'
                        : 'Tráo ngẫu nhiên chỉ những từ chưa có thao tác gì'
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
                      !shuffleSessionIds &&
                      !reviewSessionIds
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
                          {effectiveShowFurigana &&
                            currentWord.reading &&
                            currentWord.reading !== currentWord.word_jp && (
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
                Phát âm •{' '}
                <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded font-mono text-[10px]">
                  F
                </kbd>{' '}
                Ẩn/Hiện Hira
              </p>
            </>
          )}
        </div>
      )}

      {/* CHẾ ĐỘ 2: BÀI TẬP TỪ VỰNG & ĐÁP ÁN */}
      {subMode === 'exercise' && (
        <div className="space-y-4">
          {/* Thanh chuyển đổi Làm trắc nghiệm / Bảng đáp án + Tráo câu */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white/95 dark:bg-slate-900/90 px-4 py-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700">
              <button
                onClick={() => setExerciseViewMode('quiz')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  exerciseViewMode === 'quiz'
                    ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Làm bài ({filteredExercises.length} câu)</span>
              </button>
              <button
                onClick={() => setExerciseViewMode('answer-key')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  exerciseViewMode === 'answer-key'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Bảng Đáp Án &amp; Câu Mẫu</span>
              </button>
            </div>

            {exerciseViewMode === 'quiz' ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 font-bold tabular-nums">
                  Đúng: {userScore.correct}
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 font-bold tabular-nums">
                  Sai: {userScore.wrong}
                </span>
                {!onlyWrongMode && (
                  <button
                    onClick={() => handleRestartExercises(exerciseShuffleSeed === null)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold border transition-all ${
                      exerciseShuffleSeed !== null
                        ? 'bg-violet-600 text-white border-violet-600 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-violet-50 dark:hover:bg-violet-950/50'
                    }`}
                    title="Tráo thứ tự câu hỏi và làm lại"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>{exerciseShuffleSeed !== null ? 'Đang tráo câu' : 'Tráo câu hỏi'}</span>
                  </button>
                )}
                <button
                  onClick={() => handleRestartExercises(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold transition-all"
                  title="Làm lại bài từ câu 1"
                >
                  <RefreshCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Làm lại</span>
                </button>
              </div>
            ) : (
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={answerSearchQuery}
                  onChange={(e) => setAnswerSearchQuery(e.target.value)}
                  placeholder="Tìm câu hỏi, đáp án, giải thích..."
                  className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-emerald-500"
                />
                {answerSearchQuery && (
                  <button
                    onClick={() => setAnswerSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {exerciseViewMode === 'answer-key' ? (
            <div className="space-y-4 animate-fadeIn">
              {/* Khối [解答例] Câu mẫu giao tiếp từ Đáp án gốc */}
              {!answerSearchQuery.trim() && filteredExamples.length > 0 && (
                <div className="bg-gradient-to-br from-emerald-50/80 via-white to-indigo-50/70 dark:from-emerald-950/30 dark:via-slate-900 dark:to-indigo-950/30 rounded-3xl border border-emerald-200/80 dark:border-emerald-800/60 p-5 sm:p-6 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                        解答例
                      </span>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                        Câu mẫu tham khảo theo sách Đáp án
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Bấm vào biểu tượng loa để nghe phát âm
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredExamples.map((group) => (
                      <div
                        key={group.lesson}
                        className="bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 text-xs font-bold">
                            Bài {group.lesson}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {group.section}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {group.items.map((item, i) => (
                            <div
                              key={i}
                              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/70 flex items-start justify-between gap-2"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                  {item.label}
                                </span>
                                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white font-japanese">
                                  {item.jp}
                                </p>
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                  {item.vi}
                                </p>
                              </div>
                              <button
                                onClick={() => speech.speak(item.jp, speed)}
                                className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 shrink-0 transition-colors"
                                title="Nghe phát âm"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Danh sách đầy đủ câu hỏi + đáp án + giải thích */}
              {answerKeyExercises.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800 space-y-2">
                  <Search className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Không tìm thấy câu bài tập nào khớp với &ldquo;{answerSearchQuery}&rdquo;
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    <span>
                      Hiển thị <b>{answerKeyExercises.length}</b> câu bài tập kèm đáp án &amp; giải thích
                    </span>
                    <span>{levelData.sourceLabel} ({lessonRangeLabel})</span>
                  </div>

                  {answerKeyExercises.map((item, idx) => (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-lg bg-violet-600 text-white text-xs font-bold">
                            Bài {item.lesson}
                          </span>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {item.title}
                          </span>
                        </div>
                        <button
                          onClick={() => speech.speak(item.full_sentence_jp, speed)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 text-xs font-bold transition-colors"
                          title="Nghe câu đáp án hoàn chỉnh"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Nghe đáp án</span>
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3 items-start">
                        {item.image && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedImage({
                                src: resolveExerciseImage(item.image),
                                title: `Bài ${item.lesson} • ${item.title}`,
                              })
                            }
                            className="shrink-0 w-full sm:w-44 bg-white text-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 p-1.5 hover:border-violet-400 transition-colors cursor-zoom-in group"
                            title="Bấm để phóng to tranh"
                          >
                            <img
                              src={resolveExerciseImage(item.image)}
                              alt={item.title}
                              loading="lazy"
                              className="w-full h-28 object-contain rounded-lg"
                            />
                            <span className="block text-[10px] text-slate-500 group-hover:text-violet-600 mt-1 font-medium text-center">
                              Phóng to tranh
                            </span>
                          </button>
                        )}
                        <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white font-japanese whitespace-pre-line flex-1">
                          {item.question}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>Đáp án đúng</span>
                          </span>
                          <p className="text-sm font-black text-emerald-800 dark:text-emerald-200 font-japanese">
                            {item.correct_answer}
                          </p>
                        </div>

                        <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-800/50 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            Câu / Đáp án hoàn chỉnh
                          </span>
                          <p className="text-sm font-bold text-indigo-950 dark:text-indigo-100 font-japanese">
                            {item.full_sentence_jp}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                        <b className="text-slate-800 dark:text-slate-100">Giải thích:</b> {item.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : filteredExercises.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800 space-y-3">
              <Award className="w-12 h-12 text-violet-500 mx-auto" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Không có bài tập cho bài này
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hãy chọn một bài học khác từ thanh chọn phía trên hoặc chọn &ldquo;Tất cả ({lessonRangeLabel})&rdquo;.
              </p>
            </div>
          ) : isCompleted ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 border border-slate-200 dark:border-slate-800 space-y-6 shadow-sm animate-fadeIn">
              <div className="text-center space-y-4">
                <div className="w-20 h-20 bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 rounded-3xl flex items-center justify-center mx-auto text-violet-600 dark:text-violet-300">
                  <Award className="w-10 h-10" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                    Hoàn Thành Bài Tập!
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {onlyWrongMode
                      ? 'Bạn đã làm lại các câu bị sai'
                      : `Kết quả ôn tập: ${selectedLesson === 'all' ? lessonRangeLabel : `Bài ${selectedLesson}`}`}
                  </p>
                </div>

                <div className="flex justify-center gap-6">
                  <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl min-w-[120px]">
                    <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase">Đúng</p>
                    <p className="text-3xl font-black text-emerald-700 dark:text-emerald-300">
                      {userScore.correct}
                    </p>
                  </div>
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 rounded-2xl min-w-[120px]">
                    <p className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase">Sai</p>
                    <p className="text-3xl font-black text-rose-700 dark:text-rose-300">
                      {userScore.wrong}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button
                    onClick={() => handleRestartExercises(false)}
                    className="flex items-center gap-2 px-5 py-2.5 bg-violet-600 text-white rounded-2xl text-sm font-bold hover:bg-violet-700 shadow-md transition-all"
                  >
                    <RefreshCcw className="w-4 h-4" />
                    <span>Làm lại từ đầu</span>
                  </button>

                  {wrongAnswersList.length > 0 && !onlyWrongMode && (
                    <button
                      onClick={handleRetryWrongExercises}
                      className="flex items-center gap-2 px-5 py-2.5 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 rounded-2xl text-sm font-bold hover:bg-rose-100 transition-all"
                    >
                      <AlertCircle className="w-4 h-4" />
                      <span>Làm lại {wrongAnswersList.length} câu sai</span>
                    </button>
                  )}

                  <button
                    onClick={() => setExerciseViewMode('answer-key')}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl text-sm font-bold hover:bg-emerald-100 transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Xem Bảng Đáp Án</span>
                  </button>
                </div>
              </div>

              {/* Chi tiết đáp án các câu vừa làm */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Chi tiết đáp án bài vừa làm
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      onClick={() => setReviewFilter('all')}
                      className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                        reviewFilter === 'all'
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Tất cả ({filteredExercises.length})
                    </button>
                    <button
                      onClick={() => setReviewFilter('wrong')}
                      className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                        reviewFilter === 'wrong'
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Câu sai ({filteredExercises.filter((ex) => exerciseHistory[ex.id] && !exerciseHistory[ex.id].isCorrect).length})
                    </button>
                  </div>
                </div>

                <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
                  {filteredExercises
                    .map((ex, i) => ({ ex, idx: i, record: exerciseHistory[ex.id] }))
                    .filter(({ record }) =>
                      reviewFilter === 'wrong' ? record && !record.isCorrect : true
                    )
                    .map(({ ex, idx, record }) => (
                      <div
                        key={ex.id}
                        className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                          record?.isCorrect
                            ? 'bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-800/50'
                            : 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-200/80 dark:border-rose-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            Câu {idx + 1} • {ex.title}
                          </span>
                          <button
                            onClick={() => speech.speak(ex.full_sentence_jp, speed)}
                            className="p-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600"
                            title="Nghe câu mẫu"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="font-bold text-slate-900 dark:text-white font-japanese whitespace-pre-line">
                          {ex.question}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          <span className="text-emerald-700 dark:text-emerald-300 font-bold font-japanese">
                            Đáp án đúng: {ex.correct_answer}
                          </span>
                          {record && !record.isCorrect && (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold font-japanese">
                              {record.revealed
                                ? '(Đã bấm xem đáp án)'
                                : `Bạn chọn: ${record.selectedOption}`}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{ex.explanation}</p>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-8 space-y-5 animate-fadeIn">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1 bg-violet-600 text-white rounded-xl font-bold shadow-2xs">
                      Bài {currentExercise.lesson}
                    </span>
                    <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-semibold">
                      {currentExercise.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handlePrevExercise}
                      disabled={safeExerciseIndex === 0}
                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                      title="Câu trước"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-bold text-slate-600 dark:text-slate-400 tabular-nums">
                      Câu {safeExerciseIndex + 1} / {filteredExercises.length}
                    </span>
                    <button
                      onClick={() => handleJumpToExercise(safeExerciseIndex + 1)}
                      disabled={safeExerciseIndex + 1 >= filteredExercises.length}
                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                      title="Câu sau"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-violet-600 to-indigo-500 h-full transition-all duration-300"
                    style={{ width: `${((safeExerciseIndex + 1) / filteredExercises.length) * 100}%` }}
                  />
                </div>

                {/* Thanh nhảy nhanh câu hỏi */}
                {filteredExercises.length <= 60 && (
                  <div className="flex flex-wrap items-center gap-1 max-h-24 overflow-y-auto py-1">
                    {filteredExercises.map((ex, idx) => {
                      const rec = exerciseHistory[ex.id];
                      const isCurrent = idx === safeExerciseIndex;
                      let pillCls =
                        'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700';
                      if (rec?.isCorrect) {
                        pillCls =
                          'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700';
                      } else if (rec && !rec.isCorrect) {
                        pillCls =
                          'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700';
                      }
                      if (isCurrent) {
                        pillCls =
                          'bg-violet-600 text-white ring-2 ring-violet-300 dark:ring-violet-700 font-extrabold';
                      }
                      return (
                        <button
                          key={ex.id}
                          onClick={() => handleJumpToExercise(idx)}
                          className={`min-w-[28px] h-7 px-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-all ${pillCls}`}
                          title={`Câu ${idx + 1}: ${ex.title}`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-7 bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl space-y-4">
                {currentExercise.image && (
                  <div className="bg-white text-slate-700 rounded-2xl border border-slate-200/90 dark:border-slate-700 p-2.5 sm:p-3 shadow-2xs">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedImage({
                          src: resolveExerciseImage(currentExercise.image),
                          title: `Bài ${currentExercise.lesson} • ${currentExercise.title}`,
                        })
                      }
                      className="w-full flex flex-col items-center cursor-zoom-in group"
                      title="Bấm để xem tranh kích thước lớn"
                    >
                      <img
                        src={resolveExerciseImage(currentExercise.image)}
                        alt={currentExercise.title}
                        className="max-h-72 sm:max-h-80 w-auto max-w-full object-contain rounded-xl"
                      />
                      <span className="mt-2 text-[11px] font-semibold text-slate-500 group-hover:text-violet-600 transition-colors">
                        Bấm vào tranh để phóng to
                      </span>
                    </button>
                  </div>
                )}

                <p className="text-base sm:text-xl font-bold text-slate-900 dark:text-white leading-relaxed font-japanese whitespace-pre-line">
                  {currentExercise.question}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4" />
                    <span>Chọn 1 trong các phương án bên dưới để điền vào chỗ trống</span>
                  </div>
                  {!isAnswered && (
                    <button
                      onClick={handleRevealCurrentAnswer}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 font-semibold transition-colors"
                      title="Xem đáp án câu này ngay"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem đáp án</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {shuffledCurrentOptions.map((option, idx) => {
                  const isChosen = selectedAnswer === option && !isRevealedOnly;
                  const isCorrect = option === currentExercise.correct_answer;

                  let btnStyle =
                    'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-violet-400 dark:hover:border-violet-500 hover:bg-violet-50/40 dark:hover:bg-violet-950/30 text-slate-800 dark:text-slate-100';

                  if (isAnswered) {
                    if (isCorrect) {
                      btnStyle =
                        'bg-emerald-500 text-white border-emerald-500 shadow-sm font-bold';
                    } else if (isChosen && !isCorrect) {
                      btnStyle =
                        'bg-rose-500 text-white border-rose-500 shadow-sm line-through';
                    } else {
                      btnStyle =
                        'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 opacity-60';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(option)}
                      className={`p-4 rounded-2xl border-2 text-left font-japanese font-bold text-base transition-all flex items-center justify-between ${btnStyle}`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-sans shrink-0 ${
                            isAnswered && (isCorrect || isChosen)
                              ? 'bg-white/25 text-white'
                              : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{option}</span>
                      </div>
                      {isAnswered && isCorrect && <Check className="w-5 h-5 text-white shrink-0" />}
                      {isAnswered && isChosen && !isCorrect && <X className="w-5 h-5 text-white shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div className="p-4 sm:p-5 bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 rounded-2xl space-y-3 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>
                        {isRevealedOnly ? 'Đáp án & Giải thích chi tiết' : 'Giải thích chi tiết'}
                      </span>
                    </span>

                    <button
                      onClick={() => speech.speak(currentExercise.full_sentence_jp, speed)}
                      className="flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-slate-700 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all shadow-2xs"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Nghe câu mẫu ({speed}x)</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-indigo-950 dark:text-indigo-100 font-japanese">
                    {currentExercise.full_sentence_jp}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {currentExercise.explanation}
                  </p>

                  <div className="pt-2 border-t border-indigo-100 dark:border-indigo-900/60 flex justify-end">
                    <button
                      onClick={handleNextExercise}
                      className="flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all"
                    >
                      <span>
                        {safeExerciseIndex + 1 === filteredExercises.length
                          ? 'Xem kết quả'
                          : 'Câu tiếp theo'}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL PHÓNG TO TRANH MINH HỌA BÀI TẬP */}
      {zoomedImage && (
        <div
          onClick={() => setZoomedImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 max-w-4xl w-full rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                {zoomedImage.title}
              </h3>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-white overflow-auto flex items-center justify-center">
              <img
                src={zoomedImage.src}
                alt={zoomedImage.title}
                className="max-h-[78vh] w-auto max-w-full object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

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
