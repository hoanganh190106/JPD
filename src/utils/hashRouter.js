import { LEVELS } from '../data/levelRegistry';

const VALID_TABS = new Set(['vocabulary', 'kanji', 'ai-lookup']);
const VALID_VOCAB_MODES = new Set(['flashcard', 'quiz', 'listen', 'typing']);
const VALID_FLASHCARD_DIRS = new Set(['vi-jp', 'jp-vi']);
const VALID_KANJI_SUBTABS = new Set([
  'home',
  'learn',
  'review',
  'library',
  'games',
  'exam',
  'notebook',
  'progress',
]);

function normalizeFlashcardDir(rawDir) {
  const dir = String(rawDir || '').toLowerCase();
  if (dir === 'vi-jp' || dir === 'vi-ja') return 'vi-jp';
  if (dir === 'jp-vi' || dir === 'ja-vi') return 'jp-vi';
  return null;
}

/**
 * Parse window.location.hash into structured app route state.
 * Supported hash formats (100% compatible with GitHub Pages /JPD/):
 *   #/vocabulary/N5/6/flashcard           (danh sách bộ thẻ)
 *   #/vocab/N5/6/flashcard/vi-jp          (trang học flashcard Việt - Nhật)
 *   #/vocab/N5/6/flashcard/jp-vi          (trang học flashcard Nhật - Việt)
 *   #/kanji/N5/learn
 *   #/ai-lookup
 */
export function parseHashRoute(hashStr = typeof window !== 'undefined' ? window.location.hash : '') {
  const raw = String(hashStr || '').replace(/^#\/?/, '').trim();
  if (!raw) return null;

  const parts = raw.split('/').map((p) => decodeURIComponent(p.trim())).filter(Boolean);
  if (parts.length === 0) return null;

  const first = parts[0].toLowerCase();
  const tab = first === 'vocab' ? 'vocabulary' : first === 'ai' ? 'ai-lookup' : first;
  if (!VALID_TABS.has(tab)) return null;

  if (tab === 'ai-lookup') {
    return { tab: 'ai-lookup' };
  }

  const maybeLevel = (parts[1] || '').toUpperCase();
  const level = LEVELS.includes(maybeLevel) ? maybeLevel : null;

  if (tab === 'vocabulary') {
    const lesson = parts[2] || null;
    const rawMode = (parts[3] || '').toLowerCase();
    const studyMode = VALID_VOCAB_MODES.has(rawMode) ? rawMode : null;
    const flashcardDir = studyMode === 'flashcard' ? normalizeFlashcardDir(parts[4]) : null;
    return flashcardDir
      ? { tab: 'vocabulary', level, lesson, studyMode, flashcardDir }
      : { tab: 'vocabulary', level, lesson, studyMode };
  }

  // tab === 'kanji'
  const rawSub = (parts[2] || '').toLowerCase();
  const kanjiSubTab = VALID_KANJI_SUBTABS.has(rawSub) ? rawSub : null;
  return { tab: 'kanji', level, kanjiSubTab };
}

export function buildHashRoute({
  tab = 'vocabulary',
  level = 'N5',
  lesson = 'all',
  studyMode = 'flashcard',
  flashcardDir = null,
  kanjiSubTab = 'learn',
}) {
  if (tab === 'ai-lookup') {
    return '#/ai-lookup';
  }
  if (tab === 'kanji') {
    const sub = VALID_KANJI_SUBTABS.has(kanjiSubTab) ? kanjiSubTab : 'learn';
    return `#/kanji/${level}/${sub}`;
  }
  const mode = VALID_VOCAB_MODES.has(studyMode) ? studyMode : 'flashcard';
  const safeLesson = encodeURIComponent(String(lesson || 'all'));
  if (mode === 'flashcard' && flashcardDir && VALID_FLASHCARD_DIRS.has(flashcardDir)) {
    return `#/vocab/${level}/${safeLesson}/flashcard/${flashcardDir}`;
  }
  return `#/vocab/${level}/${safeLesson}/${mode}`;
}

export function syncHashRoute(routeObj, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const nextHash = buildHashRoute(routeObj);
  if (window.location.hash === nextHash) return;
  if (replace && window.history?.replaceState) {
    window.history.replaceState(null, '', nextHash);
  } else {
    window.location.hash = nextHash;
  }
}
