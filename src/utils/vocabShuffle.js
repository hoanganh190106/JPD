/**
 * Fisher-Yates shuffle returning a new array.
 * When length > 1, retries up to a few times so the resulting order
 * (and preferably the first card) visibly changes from the input order.
 */
export function shuffleDistinct(items, randomFn = Math.random) {
  if (!Array.isArray(items) || items.length <= 1) {
    return Array.isArray(items) ? [...items] : [];
  }

  const originalIds = items.map((item) => item.id);
  const firstOriginalId = originalIds[0];
  let best = null;

  for (let attempt = 0; attempt < 6; attempt++) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(randomFn() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }

    const sameOrder = copy.every((item, idx) => item.id === originalIds[idx]);
    if (!sameOrder) {
      best = copy;
      if (copy[0].id !== firstOriginalId) {
        return copy;
      }
    }
  }

  if (best) return best;

  // Deterministic fallback when RNG happened to produce the same order every time
  return [...items.slice(1), items[0]];
}

/**
 * Build a boundary-preserving shuffled deck order for flashcard sessions.
 *
 * Rules:
 * 1. If the deck has BOTH marked cards (`Boolean(vocabStatus[w.id])`) AND unmarked cards:
 *    - Marked cards stay locked in the prefix `[0 .. markedCount - 1]` in their existing order.
 *    - ONLY unmarked cards are shuffled strictly inside `[markedCount .. N - 1]`.
 *    - Unmarked cards NEVER cross into the marked boundary, and marked cards NEVER mix into unmarked.
 *    - `nextIndex` lands at `markedCount` (the start of the unmarked boundary).
 * 2. If NO cards are marked (`markedCount === 0`):
 *    - All cards are shuffled and `nextIndex` is `0`.
 * 3. If ALL cards are already marked (`unmarkedCount === 0`, e.g. in "Chưa thuộc" / "Đã thuộc" tabs):
 *    - If mid-deck (`0 < safeIndex < N - 1`), cards `[0 .. safeIndex - 1]` stay locked and ONLY
 *      `[safeIndex .. N - 1]` are shuffled in place, keeping `nextIndex = safeIndex`.
 *    - Otherwise (at card 0 or last card), all cards are shuffled and `nextIndex = 0`.
 */
export function buildBoundaryShuffleOrder(
  currentWords = [],
  vocabStatus = {},
  currentIndex = 0,
  randomFn = Math.random
) {
  if (!Array.isArray(currentWords) || currentWords.length === 0) {
    return {
      orderIds: [],
      nextIndex: 0,
      scope: 'all',
      shuffledCount: 0,
      lockedCount: 0,
      changed: false,
    };
  }

  const safeIndex = Math.max(0, Math.min(currentIndex, currentWords.length - 1));
  const marked = [];
  const unmarked = [];

  for (const word of currentWords) {
    if (vocabStatus && vocabStatus[word.id]) {
      marked.push(word);
    } else {
      unmarked.push(word);
    }
  }

  // Case 1: Mixed deck — preserve marked prefix, shuffle ONLY unmarked suffix
  if (marked.length > 0 && unmarked.length > 0) {
    const shuffledUnmarked =
      unmarked.length > 1 ? shuffleDistinct(unmarked, randomFn) : [...unmarked];
    const combined = [...marked, ...shuffledUnmarked];
    return {
      orderIds: combined.map((w) => w.id),
      nextIndex: marked.length,
      scope: 'unmarked',
      shuffledCount: unmarked.length,
      lockedCount: marked.length,
      changed: unmarked.length > 1,
    };
  }

  // Case 2: Fresh deck — no cards marked yet
  if (marked.length === 0) {
    const shuffledAll =
      currentWords.length > 1 ? shuffleDistinct(currentWords, randomFn) : [...currentWords];
    return {
      orderIds: shuffledAll.map((w) => w.id),
      nextIndex: 0,
      scope: 'all',
      shuffledCount: currentWords.length,
      lockedCount: 0,
      changed: currentWords.length > 1,
    };
  }

  // Case 3: All cards already have a status (e.g., review tab or second pass)
  if (safeIndex > 0 && safeIndex < currentWords.length - 1) {
    const lockedPrefix = currentWords.slice(0, safeIndex);
    const remainingSuffix = currentWords.slice(safeIndex);
    const shuffledSuffix = shuffleDistinct(remainingSuffix, randomFn);
    const combined = [...lockedPrefix, ...shuffledSuffix];
    return {
      orderIds: combined.map((w) => w.id),
      nextIndex: safeIndex,
      scope: 'remaining',
      shuffledCount: remainingSuffix.length,
      lockedCount: lockedPrefix.length,
      changed: remainingSuffix.length > 1,
    };
  }

  const shuffledAll =
    currentWords.length > 1 ? shuffleDistinct(currentWords, randomFn) : [...currentWords];
  return {
    orderIds: shuffledAll.map((w) => w.id),
    nextIndex: 0,
    scope: 'all',
    shuffledCount: currentWords.length,
    lockedCount: 0,
    changed: currentWords.length > 1,
  };
}
