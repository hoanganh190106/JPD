import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Shuffle,
  Volume2,
  VolumeX,
  MoreVertical,
  Check,
  Clock,
  RotateCcw,
  RefreshCcw,
  Trophy,
  Copy,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  ListChecks,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { formatVocabNextReview } from '../utils/studyProgress';
import { buildBoundaryShuffleOrder } from '../utils/vocabShuffle';

const FILTER_TABS = [
  { id: 'today', label: 'Hôm nay', withClock: true },
  { id: 'dont_know', label: 'Chưa thuộc', withClock: false },
  { id: 'know', label: 'Đã thuộc', withClock: false },
  { id: 'all', label: 'Tất cả', withClock: false },
];

const SWIPE_THRESHOLD = 96;
const SWIPE_EXIT_MS = 230;

export default function VocabFlashcardSession({
  title,
  subtitle,
  words = [],
  direction = 'vi-jp',
  initialShuffle = false,
  vocabStatus = {},
  vocabSrs = {},
  srsTick = 0,
  showFurigana = true,
  onToggleFurigana,
  speech,
  speed = 1.0,
  isModalOpen = false,
  onDirectionChange,
  onRateWord,
  onEditWord,
  onDeleteWord,
  onResetDeckProgress,
  onSwitchToQuiz,
  onClose,
}) {
  const [initialShufflePlan] = useState(() =>
    initialShuffle && words.length > 0 ? buildBoundaryShuffleOrder(words, vocabStatus, 0) : null
  );

  const [activeFilter, setActiveFilter] = useState('today');
  const [currentIndex, setCurrentIndex] = useState(() => initialShufflePlan?.nextIndex ?? 0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [customOrderIds, setCustomOrderIds] = useState(() =>
    initialShufflePlan?.changed ? initialShufflePlan.orderIds : null
  );
  const [shuffleMeta, setShuffleMeta] = useState(() =>
    initialShufflePlan?.changed
      ? {
          scope: initialShufflePlan.scope,
          shuffledCount: initialShufflePlan.shuffledCount,
          lockedCount: initialShufflePlan.lockedCount,
        }
      : null
  );
  const [shuffleNotice, setShuffleNotice] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [showCardMenu, setShowCardMenu] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);

  // Mouse & Touch swipe-drag state
  const [dragDx, setDragDx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitSwipe, setExitSwipe] = useState(null); // null | 'right' | 'left'

  const headerMenuRef = useRef(null);
  const cardMenuRef = useRef(null);
  const copyTimerRef = useRef(null);
  const swipeTimerRef = useRef(null);
  const shuffleNoticeTimerRef = useRef(null);
  const isExitingRef = useRef(false);
  const pointerStateRef = useRef(null);

  // Snapshot IDs for the current filter so rating a word doesn't unexpectedly jump cards out of order mid-session
  const [filterSnapshotIds, setFilterSnapshotIds] = useState(null);

  const wordMap = useMemo(() => {
    const map = new Map();
    words.forEach((w) => map.set(w.id, w));
    return map;
  }, [words]);

  const counts = useMemo(() => {
    let know = 0;
    let dontKnow = 0;
    let unsure = 0;
    for (const w of words) {
      const st = vocabStatus[w.id];
      if (st === 'mastered') {
        know++;
      } else if (st === 'review') {
        dontKnow++;
      } else if (st === 'unsure') {
        unsure++;
      }
    }
    return {
      today: words.length,
      dontKnow: dontKnow + unsure,
      reviewOnly: dontKnow,
      unsureOnly: unsure,
      know,
      all: words.length,
    };
  }, [words, vocabStatus]);

  const baseWords = useMemo(() => {
    if (filterSnapshotIds) {
      return filterSnapshotIds.map((id) => wordMap.get(id)).filter(Boolean);
    }
    if (activeFilter === 'dont_know') {
      return words.filter((w) => {
        const st = vocabStatus[w.id];
        return st === 'review' || st === 'unsure';
      });
    }
    if (activeFilter === 'know') {
      return words.filter((w) => vocabStatus[w.id] === 'mastered');
    }
    return words;
  }, [words, wordMap, filterSnapshotIds, activeFilter, vocabStatus]);

  const activeWords = useMemo(() => {
    if (!customOrderIds) {
      return baseWords;
    }
    const allowedIds = new Set(baseWords.map((w) => w.id));
    const ordered = [];
    const seen = new Set();
    for (const id of customOrderIds) {
      if (!allowedIds.has(id) || seen.has(id)) continue;
      const item = wordMap.get(id);
      if (item) {
        ordered.push(item);
        seen.add(id);
      }
    }
    for (const w of baseWords) {
      if (!seen.has(w.id)) {
        ordered.push(w);
      }
    }
    return ordered;
  }, [baseWords, customOrderIds, wordMap]);

  const safeIndex = activeWords.length === 0 ? 0 : Math.min(currentIndex, activeWords.length - 1);
  const currentWord = activeWords[safeIndex] || null;
  const nextWord = safeIndex + 1 < activeWords.length ? activeWords[safeIndex + 1] : null;
  const currentStatus = currentWord ? vocabStatus[currentWord.id] || null : null;
  const currentSrsRec = currentWord ? vocabSrs[String(currentWord.id)] : null;
  const currentSrsLabel = currentSrsRec ? formatVocabNextReview(currentSrsRec, srsTick) : null;

  // Lock body scroll while Focus Session is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (swipeTimerRef.current) clearTimeout(swipeTimerRef.current);
      if (shuffleNoticeTimerRef.current) clearTimeout(shuffleNoticeTimerRef.current);
      speech?.stop?.();
    };
  }, [speech]);

  // Close menus on outside click
  useEffect(() => {
    if (!showHeaderMenu && !showCardMenu) return undefined;
    const onDocClick = (e) => {
      if (showHeaderMenu && headerMenuRef.current && !headerMenuRef.current.contains(e.target)) {
        setShowHeaderMenu(false);
      }
      if (showCardMenu && cardMenuRef.current && !cardMenuRef.current.contains(e.target)) {
        setShowCardMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showHeaderMenu, showCardMenu]);

  // Auto-speak Japanese when enabled
  useEffect(() => {
    if (!autoSpeak || !currentWord || isCompleted) return;
    const shouldSpeakNow = (direction === 'jp-vi' && !isFlipped) || (direction === 'vi-jp' && isFlipped);
    if (shouldSpeakNow) {
      speech?.speak?.(currentWord.reading || currentWord.word_jp, speed);
    }
  }, [autoSpeak, currentWord, direction, isFlipped, isCompleted, speech, speed]);

  const resetCardInteraction = useCallback(() => {
    if (swipeTimerRef.current) {
      clearTimeout(swipeTimerRef.current);
      swipeTimerRef.current = null;
    }
    isExitingRef.current = false;
    pointerStateRef.current = null;
    setDragDx(0);
    setIsDragging(false);
    setExitSwipe(null);
    setIsFlipped(false);
    setShowCardMenu(false);
  }, []);

  const showTemporaryShuffleNotice = useCallback((message) => {
    setShuffleNotice(message);
    if (shuffleNoticeTimerRef.current) clearTimeout(shuffleNoticeTimerRef.current);
    shuffleNoticeTimerRef.current = setTimeout(() => {
      shuffleNoticeTimerRef.current = null;
      setShuffleNotice(null);
    }, 3200);
  }, []);

  const handleSelectFilter = useCallback(
    (nextFilter) => {
      setActiveFilter(nextFilter);
      if (nextFilter === 'dont_know') {
        const ids = words
          .filter((w) => vocabStatus[w.id] === 'review' || vocabStatus[w.id] === 'unsure')
          .map((w) => w.id);
        setFilterSnapshotIds(ids);
      } else if (nextFilter === 'know') {
        const ids = words.filter((w) => vocabStatus[w.id] === 'mastered').map((w) => w.id);
        setFilterSnapshotIds(ids);
      } else {
        setFilterSnapshotIds(null);
      }
      setCustomOrderIds(null);
      setShuffleMeta(null);
      setShuffleNotice(null);
      setCurrentIndex(0);
      setIsCompleted(false);
      resetCardInteraction();
    },
    [words, vocabStatus, resetCardInteraction]
  );

  // Arrow navigation (← / →): plain instant switch, NO swipe/overlay animation
  const handleNextCard = useCallback(() => {
    if (activeWords.length === 0 || safeIndex + 1 >= activeWords.length) return;
    resetCardInteraction();
    setCurrentIndex(safeIndex + 1);
  }, [activeWords.length, safeIndex, resetCardInteraction]);

  const handlePrevCard = useCallback(() => {
    if (activeWords.length === 0 || safeIndex <= 0) return;
    resetCardInteraction();
    setCurrentIndex(safeIndex - 1);
  }, [activeWords.length, safeIndex, resetCardInteraction]);

  const handleShuffleDeck = useCallback(() => {
    if (activeWords.length === 0) return;
    const plan = buildBoundaryShuffleOrder(activeWords, vocabStatus, safeIndex);
    setIsCompleted(false);
    resetCardInteraction();

    if (!plan.changed) {
      if (plan.scope === 'unmarked' && plan.shuffledCount === 1) {
        setCustomOrderIds(plan.orderIds);
        setCurrentIndex(plan.nextIndex);
        showTemporaryShuffleNotice(
          `Chỉ còn 1 từ chưa đánh dấu (giữ nguyên ${plan.lockedCount} từ đã học)`
        );
      } else {
        showTemporaryShuffleNotice('Cần ít nhất 2 thẻ để xáo trộn');
      }
      return;
    }

    setCustomOrderIds(plan.orderIds);
    setShuffleMeta({
      scope: plan.scope,
      shuffledCount: plan.shuffledCount,
      lockedCount: plan.lockedCount,
    });
    setCurrentIndex(plan.nextIndex);

    if (plan.scope === 'unmarked') {
      showTemporaryShuffleNotice(
        `Đã tráo ${plan.shuffledCount} từ chưa đánh dấu · Giữ nguyên ${plan.lockedCount} từ đã học`
      );
    } else if (plan.scope === 'remaining') {
      showTemporaryShuffleNotice(
        `Đã tráo ${plan.shuffledCount} thẻ còn lại · Giữ nguyên ${plan.lockedCount} thẻ đã qua`
      );
    } else {
      showTemporaryShuffleNotice(`Đã tráo ngẫu nhiên toàn bộ ${plan.shuffledCount} thẻ`);
    }
  }, [activeWords, vocabStatus, safeIndex, resetCardInteraction, showTemporaryShuffleNotice]);

  const handleResetShuffleOrder = useCallback(() => {
    const anchorId = currentWord?.id;
    setCustomOrderIds(null);
    setShuffleMeta(null);
    setIsCompleted(false);
    resetCardInteraction();
    if (anchorId !== undefined) {
      const naturalIdx = baseWords.findIndex((w) => w.id === anchorId);
      if (naturalIdx >= 0) {
        setCurrentIndex(naturalIdx);
      }
    }
    showTemporaryShuffleNotice('Đã khôi phục thứ tự gốc');
  }, [currentWord, baseWords, resetCardInteraction, showTemporaryShuffleNotice]);

  const handleToggleDirection = useCallback(() => {
    const nextDir = direction === 'vi-jp' ? 'jp-vi' : 'vi-jp';
    onDirectionChange?.(nextDir);
    setIsFlipped(false);
  }, [direction, onDirectionChange]);

  const handleCopyText = useCallback(async (text, key) => {
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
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

  const commitRateImmediate = useCallback(
    (rating, wordToRate, indexAtRate) => {
      if (!wordToRate) return;
      onRateWord?.(wordToRate.id, rating);
      setIsFlipped(false);
      setDragDx(0);
      setIsDragging(false);
      setExitSwipe(null);
      setShowCardMenu(false);
      isExitingRef.current = false;

      if (indexAtRate + 1 < activeWords.length) {
        setCurrentIndex(indexAtRate + 1);
      } else {
        setIsCompleted(true);
        const updatedStatus = {
          ...vocabStatus,
          [wordToRate.id]: rating,
        };
        const allMastered =
          activeWords.length > 0 && activeWords.every((w) => updatedStatus[w.id] === 'mastered');
        if (allMastered) {
          confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
        }
      }
    },
    [onRateWord, activeWords, vocabStatus]
  );

  const handleRate = useCallback(
    (rating) => {
      if (!currentWord || isExitingRef.current) return;

      // 'mastered' (Đã thuộc) & 'review' (Chưa thuộc) fly out with full-card swipe overlay
      if (rating === 'mastered' || rating === 'review') {
        const wordSnapshot = currentWord;
        const idxSnapshot = safeIndex;
        isExitingRef.current = true;
        setIsDragging(false);
        setShowCardMenu(false);
        setExitSwipe(rating === 'mastered' ? 'right' : 'left');

        if (swipeTimerRef.current) clearTimeout(swipeTimerRef.current);
        swipeTimerRef.current = setTimeout(() => {
          swipeTimerRef.current = null;
          commitRateImmediate(rating, wordSnapshot, idxSnapshot);
        }, SWIPE_EXIT_MS);
        return;
      }

      // 'unsure' (Chưa chắc): immediate switch without green/red swipe flyout
      commitRateImmediate(rating, currentWord, safeIndex);
    },
    [currentWord, safeIndex, commitRateImmediate]
  );

  const handleRestartDeck = useCallback(
    (shouldShuffle = false) => {
      setFilterSnapshotIds(null);
      setActiveFilter('today');
      if (shouldShuffle && words.length > 1) {
        const plan = buildBoundaryShuffleOrder(words, vocabStatus, 0);
        setCustomOrderIds(plan.changed ? plan.orderIds : null);
        setShuffleMeta(
          plan.changed
            ? {
                scope: plan.scope,
                shuffledCount: plan.shuffledCount,
                lockedCount: plan.lockedCount,
              }
            : null
        );
        setCurrentIndex(plan.nextIndex);
      } else {
        setCustomOrderIds(null);
        setShuffleMeta(null);
        setCurrentIndex(0);
      }
      setShuffleNotice(null);
      setIsCompleted(false);
      resetCardInteraction();
    },
    [words, vocabStatus, resetCardInteraction]
  );

  const handleReviewUnmastered = useCallback(() => {
    const ids = words
      .filter((w) => vocabStatus[w.id] !== 'mastered')
      .map((w) => w.id);
    if (ids.length === 0) return;
    setActiveFilter('dont_know');
    setFilterSnapshotIds(ids);
    setCustomOrderIds(null);
    setShuffleMeta(null);
    setShuffleNotice(null);
    setCurrentIndex(0);
    setIsCompleted(false);
    resetCardInteraction();
  }, [words, vocabStatus, resetCardInteraction]);

  // Keyboard shortcuts
  const keyCtxRef = useRef(null);
  useEffect(() => {
    keyCtxRef.current = {
      isModalOpen,
      isCompleted,
      currentWord,
      handleNextCard,
      handlePrevCard,
      handleRate,
      onToggleFurigana,
      onClose,
      speech,
      speed,
    };
  });

  useEffect(() => {
    const onKeyDown = (e) => {
      const ctx = keyCtxRef.current;
      if (!ctx || ctx.isModalOpen) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.target.tagName === 'INPUT' ||
        e.target.tagName === 'TEXTAREA' ||
        e.target.tagName === 'SELECT'
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        ctx.onClose?.();
        return;
      }

      if (ctx.isCompleted || !ctx.currentWord) return;

      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        ctx.handleNextCard();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        ctx.handlePrevCard();
      } else if (e.key === '1') {
        e.preventDefault();
        ctx.handleRate('review');
      } else if (e.key === '2') {
        e.preventDefault();
        ctx.handleRate('unsure');
      } else if (e.key === '3') {
        e.preventDefault();
        ctx.handleRate('mastered');
      } else if (e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'a') {
        e.preventDefault();
        ctx.speech?.speak?.(ctx.currentWord.reading || ctx.currentWord.word_jp, ctx.speed);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        ctx.onToggleFurigana?.();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Unified Mouse + Touch Pointer Swipe Handlers
  const handlePointerDown = (e) => {
    if (!currentWord || isExitingRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('button, a, input, textarea, [data-no-swipe="true"]')) return;

    pointerStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lockedAxis: null,
      hasDragged: false,
      lastDx: 0,
    };
  };

  const handlePointerMove = (e) => {
    const st = pointerStateRef.current;
    if (!st || st.pointerId !== e.pointerId || isExitingRef.current) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (!st.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      st.lockedAxis = Math.abs(dx) >= Math.abs(dy) * 1.1 ? 'x' : 'y';
      if (st.lockedAxis === 'x') {
        st.hasDragged = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors
        }
      }
    }

    if (st.lockedAxis === 'x') {
      st.lastDx = dx;
      setDragDx(dx);
    }
  };

  const handlePointerUp = (e) => {
    const st = pointerStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    pointerStateRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (!st.hasDragged) {
      setIsDragging(false);
      setDragDx(0);
      if (window.getSelection?.()?.toString().trim()) {
        return;
      }
      setIsFlipped((prev) => !prev);
      return;
    }

    setIsDragging(false);
    if (st.lastDx >= SWIPE_THRESHOLD) {
      handleRate('mastered');
    } else if (st.lastDx <= -SWIPE_THRESHOLD) {
      handleRate('review');
    } else {
      setDragDx(0);
    }
  };

  const handlePointerCancel = (e) => {
    const st = pointerStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    pointerStateRef.current = null;
    setIsDragging(false);
    setDragDx(0);
  };

  const directionLabel = direction === 'vi-jp' ? 'Việt - Nhật' : 'Nhật - Việt';
  const unmasteredCount = words.length - counts.know;

  const getTabCount = (tabId) => {
    if (tabId === 'today') return counts.today;
    if (tabId === 'dont_know') return counts.dontKnow;
    if (tabId === 'know') return counts.know;
    return counts.all;
  };

  // Compute live drag/exit visual transform & overlay
  const activeSwipeSide =
    exitSwipe || (dragDx > 14 ? 'right' : dragDx < -14 ? 'left' : null);
  const swipeProgress = exitSwipe
    ? 1
    : Math.min(1, Math.max(0, (Math.abs(dragDx) - 14) / (SWIPE_THRESHOLD + 24)));
  const showBackCardPeek = Boolean(nextWord) && (Math.abs(dragDx) > 4 || exitSwipe !== null);

  let cardTransform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
  let cardTransition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease';
  let cardOpacity = 1;

  if (exitSwipe === 'right') {
    cardTransform = 'translate3d(118%, 18px, 0px) rotate(11deg)';
    cardTransition = `transform ${SWIPE_EXIT_MS}ms cubic-bezier(0.2, 0.9, 0.25, 1), opacity ${SWIPE_EXIT_MS}ms ease`;
    cardOpacity = 0.85;
  } else if (exitSwipe === 'left') {
    cardTransform = 'translate3d(-118%, 18px, 0px) rotate(-11deg)';
    cardTransition = `transform ${SWIPE_EXIT_MS}ms cubic-bezier(0.2, 0.9, 0.25, 1), opacity ${SWIPE_EXIT_MS}ms ease`;
    cardOpacity = 0.85;
  } else if (isDragging || dragDx !== 0) {
    const clampedRot = Math.max(-12, Math.min(12, dragDx * 0.045));
    cardTransform = `translate3d(${dragDx}px, ${Math.min(14, Math.abs(dragDx) * 0.04)}px, 0px) rotate(${clampedRot}deg)`;
    cardTransition = isDragging ? 'none' : 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)';
  }

  const sessionContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Học thẻ lật: ${title} (${directionLabel})`}
      className="fixed inset-0 z-50 h-dvh w-screen bg-[var(--kb-bg)] text-[var(--kb-text)] flex flex-col overflow-hidden"
    >
      {/* ==================== TOP FOCUS HEADER ==================== */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0 space-y-1.5">
          <h1 className="jpd-serif text-lg sm:text-xl font-bold text-[var(--kb-text)] truncate leading-snug">
            {title} ({directionLabel})
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--kb-surface)] border border-[var(--kb-border-strong)] text-[var(--kb-muted)]">
              <span>{subtitle}</span>
            </span>
            {shuffleMeta !== null && (
              <span className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
                <Shuffle className="w-3 h-3 shrink-0" />
                <span>
                  {shuffleMeta.scope === 'unmarked'
                    ? `Đã tráo ${shuffleMeta.shuffledCount} từ chưa học`
                    : shuffleMeta.scope === 'remaining'
                      ? `Đã tráo ${shuffleMeta.shuffledCount} thẻ còn lại`
                      : 'Đã tráo'}
                </span>
                <button
                  type="button"
                  onClick={handleResetShuffleOrder}
                  className="ml-0.5 p-0.5 rounded-full hover:bg-[var(--kb-green)]/15 transition-colors"
                  title="Tắt xáo trộn (về thứ tự gốc)"
                  aria-label="Về thứ tự gốc"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
        </div>

        {/* Right Header Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleDirection}
            className="p-2 rounded-xl text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] border border-transparent hover:border-[var(--kb-border)] transition-all"
            title={`Đổi chiều học (hiện tại: ${directionLabel})`}
          >
            <ArrowLeftRight className="w-4.5 h-4.5" />
          </button>

          <button
            type="button"
            onClick={handleShuffleDeck}
            className={`p-2 rounded-xl border transition-all ${
              shuffleMeta !== null
                ? 'bg-[var(--kb-green-soft)] text-[var(--kb-green)] border-[var(--kb-green)]/30'
                : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] border-transparent hover:border-[var(--kb-border)]'
            }`}
            title="Tráo các từ chưa đánh dấu (giữ nguyên vị trí các từ đã học)"
          >
            <Shuffle className="w-4.5 h-4.5" />
          </button>

          <button
            type="button"
            onClick={() => setAutoSpeak((prev) => !prev)}
            className={`p-2 rounded-xl border transition-all ${
              autoSpeak
                ? 'bg-[var(--kb-green-soft)] text-[var(--kb-green)] border-[var(--kb-green)]/30'
                : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] border-transparent hover:border-[var(--kb-border)]'
            }`}
            title={autoSpeak ? 'Tắt tự động phát âm tiếng Nhật' : 'Bật tự động phát âm tiếng Nhật'}
          >
            {autoSpeak ? <Volume2 className="w-4.5 h-4.5" /> : <VolumeX className="w-4.5 h-4.5" />}
          </button>

          {/* Header More Menu */}
          <div className="relative" ref={headerMenuRef}>
            <button
              type="button"
              onClick={() => setShowHeaderMenu((prev) => !prev)}
              className="p-2 rounded-xl text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] border border-transparent hover:border-[var(--kb-border)] transition-all"
              title="Tùy chọn phiên học"
            >
              <MoreVertical className="w-4.5 h-4.5" />
            </button>

            {showHeaderMenu && (
              <div className="absolute right-0 mt-1.5 w-56 jpd-card p-1.5 shadow-xl z-50 text-xs space-y-0.5 animate-fadeIn">
                <button
                  type="button"
                  onClick={() => {
                    onToggleFurigana?.();
                    setShowHeaderMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)] font-medium transition-colors"
                >
                  {showFurigana ? (
                    <EyeOff className="w-4 h-4 text-[var(--kb-muted)]" />
                  ) : (
                    <Eye className="w-4 h-4 text-[var(--kb-muted)]" />
                  )}
                  <span>{showFurigana ? 'Ẩn phiên âm Furigana' : 'Hiện phiên âm Furigana'}</span>
                </button>

                {shuffleMeta !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderMenu(false);
                      handleResetShuffleOrder();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)] font-medium transition-colors"
                  >
                    <Shuffle className="w-4 h-4 text-[var(--kb-muted)]" />
                    <span>Về thứ tự gốc</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowHeaderMenu(false);
                    handleRestartDeck(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)] font-medium transition-colors"
                >
                  <RefreshCcw className="w-4 h-4 text-[var(--kb-muted)]" />
                  <span>Học lại từ thẻ đầu</span>
                </button>

                {onSwitchToQuiz && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderMenu(false);
                      onSwitchToQuiz();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)] font-medium transition-colors"
                  >
                    <ListChecks className="w-4 h-4 text-[var(--kb-green)]" />
                    <span>Chuyển sang Trắc nghiệm</span>
                  </button>
                )}

                {onResetDeckProgress && (
                  <>
                    <div className="my-1 border-t border-[var(--kb-border)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowHeaderMenu(false);
                        onResetDeckProgress();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-err-bg)] text-[var(--kb-err-text)] font-semibold transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Đặt lại tiến độ bộ thẻ</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] border border-transparent hover:border-[var(--kb-border)] transition-all"
            title="Đóng trang học (Phím Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* ==================== MAIN CENTER STUDY STAGE ==================== */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 pb-6 pt-2 overflow-y-auto overflow-x-hidden">
        <div className="w-full max-w-[660px] my-auto flex flex-col items-center space-y-4">
          {/* Shortcut Hint */}
          <p className="text-xs text-[var(--kb-subtle)] text-center hidden sm:block">
            Bôi trực tiếp lên chữ để copy · Bấm/kéo vùng trống ngoài chữ để lật hoặc chuyển thẻ · &apos;← / →&apos; để chuyển
          </p>

          {shuffleNotice && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--kb-green-soft)] text-[var(--kb-green)] border border-[var(--kb-green)]/25 animate-fadeIn"
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              <span>{shuffleNotice}</span>
            </div>
          )}

          {/* Segmented Status Filter Pill Bar */}
          <div
            role="tablist"
            aria-label="Lọc trạng thái thẻ"
            className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-full bg-[var(--kb-surface)] border border-[var(--kb-border)] shadow-2xs"
          >
            {FILTER_TABS.map(({ id, label, withClock }) => {
              const active = activeFilter === id;
              const count = getTabCount(id);
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectFilter(id)}
                  className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[var(--kb-green)] text-white shadow-2xs'
                      : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-bg)]'
                  }`}
                >
                  {withClock && <Clock className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    {label} ({count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* ==================== CARD STAGE / COMPLETION / EMPTY ==================== */}
          {isCompleted ? (
            <div className="w-full jpd-card p-6 sm:p-8 text-center space-y-5 animate-fadeIn">
              <div
                className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
                  unmasteredCount === 0
                    ? 'bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)]'
                    : 'bg-[var(--kb-peach)] text-[var(--kb-hint-text)]'
                }`}
              >
                {unmasteredCount === 0 ? (
                  <Trophy className="w-7 h-7" />
                ) : (
                  <RotateCcw className="w-7 h-7" />
                )}
              </div>

              <div className="space-y-1.5">
                <h2 className="jpd-serif text-xl sm:text-2xl font-bold text-[var(--kb-text)]">
                  {unmasteredCount === 0
                    ? 'Xuất sắc! Bạn đã thuộc hết bộ thẻ này'
                    : 'Hoàn thành lượt học!'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--kb-muted)]">
                  {unmasteredCount === 0
                    ? `Toàn bộ ${words.length} từ đã được đánh dấu Đã thuộc và lên lịch ôn SRS.`
                    : `Đã thuộc ${counts.know}/${words.length} từ · Còn ${unmasteredCount} từ chưa thuộc.`}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 max-w-md mx-auto">
                <div className="p-3 rounded-2xl bg-[var(--kb-ok-bg)] border border-[var(--kb-ok-border)]/30">
                  <p className="text-[11px] font-bold text-[var(--kb-ok-text)]">Đã thuộc</p>
                  <p className="jpd-serif text-xl font-bold text-[var(--kb-ok-text)] mt-0.5 tabular-nums">
                    {counts.know}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-[var(--kb-warn-bg)] border border-[#d4a359]/30">
                  <p className="text-[11px] font-bold text-[var(--kb-warn-text)]">Chưa chắc</p>
                  <p className="jpd-serif text-xl font-bold text-[var(--kb-warn-text)] mt-0.5 tabular-nums">
                    {counts.unsureOnly}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-[var(--kb-err-bg)] border border-[var(--kb-coral)]/25">
                  <p className="text-[11px] font-bold text-[var(--kb-err-text)]">Chưa thuộc</p>
                  <p className="jpd-serif text-xl font-bold text-[var(--kb-err-text)] mt-0.5 tabular-nums">
                    {counts.reviewOnly}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {unmasteredCount > 0 && (
                  <button
                    type="button"
                    onClick={handleReviewUnmastered}
                    className="jpd-btn-primary px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Ôn {unmasteredCount} từ chưa thuộc</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleRestartDeck(false)}
                  className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <RefreshCcw className="w-4 h-4" />
                  <span>Học lại từ đầu</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleDirection}
                  className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>Đổi chiều {direction === 'vi-jp' ? 'Nhật - Việt' : 'Việt - Nhật'}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="jpd-btn-outline px-4 py-2.5 text-xs sm:text-sm"
                >
                  Về danh sách
                </button>
              </div>
            </div>
          ) : activeWords.length === 0 || !currentWord ? (
            <div className="w-full jpd-card p-8 sm:p-10 text-center space-y-3 animate-fadeIn">
              <p className="jpd-serif text-lg font-bold text-[var(--kb-text)]">
                {activeFilter === 'dont_know'
                  ? 'Không có từ nào trong mục Chưa thuộc'
                  : activeFilter === 'know'
                    ? 'Chưa có từ nào được đánh dấu Đã thuộc'
                    : 'Bộ thẻ này hiện chưa có từ vựng'}
              </p>
              <p className="text-xs text-[var(--kb-muted)]">
                Chuyển sang mục &ldquo;Tất cả&rdquo; để xem toàn bộ {words.length} từ trong bộ thẻ.
              </p>
              <button
                type="button"
                onClick={() => handleSelectFilter('all')}
                className="jpd-btn-primary px-4 py-2 text-xs"
              >
                Xem tất cả ({words.length})
              </button>
            </div>
          ) : (
            <>
              {/* FLASHCARD STACK (Underlying Next Card + Draggable Active Card) */}
              <div className="relative w-full min-h-[340px] sm:min-h-[400px]">
                {/* Underlying Next Card Preview (revealed when dragging/swiping like NotebookLM) */}
                {showBackCardPeek && nextWord && (
                  <div
                    aria-hidden="true"
                    style={{
                      transform: `scale(${0.96 + swipeProgress * 0.04})`,
                      opacity: 0.65 + swipeProgress * 0.35,
                      transition: isDragging ? 'none' : 'transform 0.22s ease, opacity 0.22s ease',
                    }}
                    className="pointer-events-none absolute inset-0 rounded-[28px] bg-[var(--kb-surface)] border border-[var(--kb-border-strong)] shadow-md p-6 sm:p-8 flex flex-col justify-between select-none"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--kb-muted)] tabular-nums">
                        {safeIndex + 2}/{activeWords.length}
                      </span>
                    </div>

                    <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-2">
                      {direction === 'vi-jp' ? (
                        <p className="text-3xl sm:text-4xl font-bold text-[var(--kb-text)] leading-snug">
                          {nextWord.meaning_vi}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {showFurigana &&
                            nextWord.reading &&
                            nextWord.reading !== nextWord.word_jp && (
                              <p className="text-sm sm:text-base font-bold text-[var(--kb-green)] font-japanese">
                                {nextWord.reading}
                              </p>
                            )}
                          <h2 className="jpd-kanji text-4xl sm:text-5xl font-bold text-[var(--kb-text)] tracking-wide">
                            {nextWord.word_jp}
                          </h2>
                        </div>
                      )}
                    </div>

                    <div className="text-center pt-1">
                      <span className="text-xs font-medium text-[var(--kb-subtle)]">
                        Xem đáp án
                      </span>
                    </div>
                  </div>
                )}

                {/* ACTIVE DRAGGABLE FLASHCARD */}
                <div
                  key={currentWord.id}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerCancel}
                  style={{
                    transform: cardTransform,
                    transition: cardTransition,
                    opacity: cardOpacity,
                    touchAction: 'pan-y',
                  }}
                  className={`relative z-10 w-full min-h-[340px] sm:min-h-[400px] rounded-[28px] bg-[var(--kb-surface)] border border-[var(--kb-border-strong)] shadow-[0_12px_36px_rgba(19,47,33,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.38)] p-6 sm:p-8 flex flex-col justify-between select-none overflow-hidden ${
                    isDragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  {/* FULL-CARD SWIPE OVERLAY (Green = Đã thuộc, Red = Chưa thuộc) */}
                  {activeSwipeSide && swipeProgress > 0.02 && (
                    <div
                      aria-hidden="true"
                      style={{ opacity: Math.min(0.96, swipeProgress * 1.15) }}
                      className={`pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 rounded-[28px] text-white ${
                        activeSwipeSide === 'right'
                          ? 'bg-[#2b7fff] dark:bg-[#2563eb]'
                          : 'bg-[#d94848] dark:bg-[#c53a3a]'
                      }`}
                    >
                      <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center">
                        {activeSwipeSide === 'right' ? (
                          <Check className="w-8 h-8 stroke-[2.75]" />
                        ) : (
                          <X className="w-8 h-8 stroke-[2.75]" />
                        )}
                      </div>
                      <span className="text-3xl sm:text-4xl font-bold tracking-tight">
                        {activeSwipeSide === 'right' ? 'Tôi đã biết' : 'Chưa thuộc'}
                      </span>
                    </div>
                  )}

                  {/* Card Top Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[var(--kb-muted)] tabular-nums">
                        {safeIndex + 1}/{activeWords.length}
                      </span>

                      {currentStatus === 'mastered' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)]">
                          Đã thuộc
                        </span>
                      )}
                      {currentStatus === 'unsure' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)]">
                          Chưa chắc
                        </span>
                      )}
                      {currentStatus === 'review' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--kb-err-bg)] text-[var(--kb-err-text)]">
                          Chưa thuộc
                        </span>
                      )}

                      {currentSrsLabel && (
                        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--kb-subtle)]">
                          <Clock className="w-3 h-3" />
                          <span>{currentSrsLabel}</span>
                        </span>
                      )}
                    </div>

                    {/* Card Top-Right Actions */}
                    <div className="flex items-center gap-1" data-no-swipe="true">
                      <button
                        type="button"
                        onClick={() =>
                          speech?.speak?.(currentWord.reading || currentWord.word_jp, speed)
                        }
                        className="p-2 rounded-xl text-[var(--kb-muted)] hover:text-[var(--kb-green)] hover:bg-[var(--kb-green-soft-2)] transition-colors"
                        title="Phát âm tiếng Nhật (Phím S)"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>

                      <div className="relative" ref={cardMenuRef}>
                        <button
                          type="button"
                          onClick={() => setShowCardMenu((prev) => !prev)}
                          className="p-2 rounded-xl text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-bg)] transition-colors"
                          title="Tùy chọn thẻ này"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {showCardMenu && (
                          <div className="absolute right-0 mt-1 w-48 jpd-card p-1.5 shadow-xl z-40 text-xs space-y-0.5 animate-fadeIn">
                            <button
                              type="button"
                              onClick={() => {
                                handleCopyText(
                                  `${currentWord.word_jp}${
                                    currentWord.reading && currentWord.reading !== currentWord.word_jp
                                      ? ` (${currentWord.reading})`
                                      : ''
                                  } - ${currentWord.meaning_vi}`,
                                  'card_word'
                                );
                                setShowCardMenu(false);
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)] font-medium"
                            >
                              {copiedKey === 'card_word' ? (
                                <Check className="w-3.5 h-3.5 text-[var(--kb-ok-text)]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-[var(--kb-muted)]" />
                              )}
                              <span>
                                {copiedKey === 'card_word' ? 'Đã sao chép' : 'Sao chép từ này'}
                              </span>
                            </button>

                            {onEditWord && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowCardMenu(false);
                                  onEditWord(currentWord);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-green-soft-2)] text-[var(--kb-text)] font-medium"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[var(--kb-muted)]" />
                                <span>Chỉnh sửa thẻ</span>
                              </button>
                            )}

                            {onDeleteWord && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowCardMenu(false);
                                  onDeleteWord(currentWord);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left hover:bg-[var(--kb-err-bg)] text-[var(--kb-err-text)] font-semibold"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Xóa thẻ</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Center Body */}
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-5 px-2 space-y-4">
                    {!isFlipped ? (
                      /* FRONT FACE: Clean, NO example */
                      direction === 'vi-jp' ? (
                        <div className="space-y-2.5 max-w-lg w-full flex flex-col items-center">
                          <p
                            data-no-swipe="true"
                            className="inline-block max-w-full px-2 py-0.5 rounded-lg text-3xl sm:text-4xl font-bold text-[var(--kb-text)] leading-snug select-text cursor-text"
                          >
                            {currentWord.meaning_vi}
                          </p>
                          {currentWord.topic && (
                            <span
                              data-no-swipe="true"
                              className="inline-block px-3 py-0.5 rounded-full text-xs font-medium bg-[var(--kb-bg)] text-[var(--kb-subtle)] border border-[var(--kb-border)] select-text cursor-text"
                            >
                              {currentWord.topic}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2 max-w-lg w-full flex flex-col items-center">
                          {showFurigana &&
                            currentWord.reading &&
                            currentWord.reading !== currentWord.word_jp && (
                              <p
                                data-no-swipe="true"
                                className="inline-block max-w-full px-2 py-0.5 rounded-lg text-base sm:text-lg font-bold text-[var(--kb-green)] font-japanese select-text cursor-text"
                              >
                                {currentWord.reading}
                              </p>
                            )}
                          <h2
                            data-no-swipe="true"
                            className="inline-block max-w-full px-3 py-1 rounded-xl jpd-kanji text-4xl sm:text-6xl font-bold text-[var(--kb-text)] tracking-wide select-text cursor-text"
                          >
                            {currentWord.word_jp}
                          </h2>
                        </div>
                      )
                    ) : (
                      /* BACK FACE: Full Answer + Large Example JP & Meaning VI */
                      <div className="w-full space-y-4 animate-fadeIn">
                        <div className="space-y-1.5 flex flex-col items-center">
                          {currentWord.han_viet && (
                            <span
                              data-no-swipe="true"
                              className="inline-block px-2.5 py-0.5 rounded-lg text-xs font-bold bg-[var(--kb-peach)] text-[var(--kb-hint-text)] select-text cursor-text"
                            >
                              Âm Hán: {currentWord.han_viet}
                            </span>
                          )}

                          {currentWord.reading && currentWord.reading !== currentWord.word_jp && (
                            <p
                              data-no-swipe="true"
                              className="inline-block max-w-full px-2 py-0.5 rounded-lg text-base sm:text-lg font-bold text-[var(--kb-green)] font-japanese select-text cursor-text"
                            >
                              {currentWord.reading}
                            </p>
                          )}

                          <h3
                            data-no-swipe="true"
                            className="inline-block max-w-full px-3 py-0.5 rounded-xl jpd-kanji text-3xl sm:text-5xl font-bold text-[var(--kb-text)] tracking-wide select-text cursor-text"
                          >
                            {currentWord.word_jp}
                          </h3>

                          <p
                            data-no-swipe="true"
                            className="inline-block max-w-full px-2 py-0.5 rounded-lg jpd-serif text-xl sm:text-2xl font-bold text-[var(--kb-muted)] pt-0.5 select-text cursor-text"
                          >
                            {currentWord.meaning_vi}
                          </p>
                        </div>

                        {(currentWord.example_jp || currentWord.example_vi) && (
                          <div
                            data-no-swipe="true"
                            className="w-full max-w-xl mx-auto p-4 sm:p-5 rounded-2xl bg-[var(--kb-bg)] border border-[var(--kb-border-strong)] text-left space-y-2 select-text cursor-text"
                          >
                            <div className="flex items-center justify-between gap-2 select-none">
                              <span className="text-xs font-bold uppercase tracking-wider text-[var(--kb-green)]">
                                Ví dụ ngữ cảnh
                              </span>
                              {currentWord.example_jp && (
                                <button
                                  type="button"
                                  onClick={() => speech?.speak?.(currentWord.example_jp, speed)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--kb-muted)] hover:text-[var(--kb-green)] hover:bg-[var(--kb-surface)] border border-transparent hover:border-[var(--kb-border)] transition-colors"
                                  title="Nghe câu ví dụ"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>Nghe</span>
                                </button>
                              )}
                            </div>

                            {currentWord.example_jp && (
                              <p className="text-base sm:text-lg font-bold text-[var(--kb-text)] font-japanese leading-relaxed select-text cursor-text">
                                {currentWord.example_jp}
                              </p>
                            )}

                            {currentWord.example_vi && (
                              <p className="text-sm sm:text-base font-medium text-[var(--kb-muted)] leading-relaxed select-text cursor-text">
                                {currentWord.example_vi}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Bottom Prompt */}
                  <div className="text-center pt-1">
                    <span className="text-xs font-medium text-[var(--kb-subtle)]">
                      {isFlipped ? 'Nhấn để xem mặt trước' : 'Xem đáp án'}
                    </span>
                  </div>
                </div>
              </div>

              {/* ==================== BOTTOM RATING & NAVIGATION BAR ==================== */}
              <div className="w-full flex items-center justify-center gap-2 sm:gap-3 pt-1">
                <button
                  type="button"
                  onClick={handlePrevCard}
                  disabled={safeIndex <= 0}
                  className="p-2.5 sm:p-3 rounded-full text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  title="Thẻ trước (←)"
                >
                  <ArrowLeft className="w-4.5 h-4.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('review')}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-semibold border transition-all active:scale-95 ${
                    currentStatus === 'review'
                      ? 'bg-[var(--kb-err-bg)] text-[var(--kb-err-text)] border-[var(--kb-coral)]/50'
                      : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border-strong)] hover:border-[var(--kb-coral)] hover:text-[var(--kb-err-text)]'
                  }`}
                  title="Đánh dấu Chưa thuộc (Phím 1 hoặc kéo thẻ sang trái)"
                >
                  <X className="w-4 h-4 shrink-0" />
                  <span>Chưa thuộc</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('unsure')}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-semibold border transition-all active:scale-95 ${
                    currentStatus === 'unsure'
                      ? 'bg-[var(--kb-warn-bg)] text-[var(--kb-warn-text)] border-[#d4a359]'
                      : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border-strong)] hover:border-[#d4a359] hover:text-[var(--kb-warn-text)]'
                  }`}
                  title="Đánh dấu Chưa chắc (Phím 2)"
                >
                  <span>Chưa chắc</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate('mastered')}
                  className="inline-flex items-center justify-center gap-1.5 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm font-bold bg-[var(--kb-green)] hover:bg-[var(--kb-green-hover)] text-white shadow-sm transition-all active:scale-95"
                  title="Đánh dấu Đã thuộc (Phím 3 hoặc kéo thẻ sang phải)"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Đã thuộc</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextCard}
                  disabled={safeIndex + 1 >= activeWords.length}
                  className="p-2.5 sm:p-3 rounded-full text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  title="Thẻ tiếp theo (→)"
                >
                  <ArrowRight className="w-4.5 h-4.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(sessionContent, document.body)
    : sessionContent;
}
