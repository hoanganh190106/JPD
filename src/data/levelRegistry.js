export const LEVELS = ['N5', 'N4', 'N3'];
export const DEFAULT_LEVEL = 'N5';
export const LEVEL_STORAGE_KEY = 'jpd_selected_level_v1';

export const LEVEL_REGISTRY = {
  N5: {
    id: 'N5',
    label: 'JLPT N5',
    description: 'Sơ cấp — Dekiru Nihongo & Tổng hợp Kanji N5 (103 chữ)',
    sourceLabel: 'Sách できる日本語 初級',
    meta: {
      vocabCount: 971,
      kanjiCount: 103,
      vocabBadge: 'B1–15',
      kanjiBadge: '103',
    },
    storageKeys: {
      vocabStatus: 'jpd133_vocab_status_v2',
      vocabStatusViJp: 'jpd133_vocab_status_vi_jp_v2',
      vocabDirection: 'jpd133_vocab_direction_v1',
      vocabSession: 'jpd_vocab_session_n5_v1',
      kanjiStatus: 'jpd_kanji_n5_status_v1',
      kanjiSession: 'jpd_kanji_session_n5_v1',
      kanjiQuiz: 'jpd_kanji_quiz_n5_v1',
    },
    filePaths: {
      vocabulary: 'src/data/vocabulary_b1_11.json',
      kanji: 'src/data/kanji_n5.json',
      kanjiExercises: 'src/data/kanji_n5_exercises.json',
    },
  },
  N4: {
    id: 'N4',
    label: 'JLPT N4',
    description: 'Sơ – Trung cấp — Dekiru Nihongo N4 (B1–15) & 181 Kanji',
    sourceLabel: 'Dữ liệu JLPT N4',
    meta: {
      vocabCount: 927,
      kanjiCount: 181,
      vocabBadge: 'B1–15',
      kanjiBadge: '181',
    },
    storageKeys: {
      vocabStatus: 'jpd_vocab_status_n4',
      vocabStatusViJp: 'jpd_vocab_status_n4_vi_jp',
      vocabDirection: 'jpd_vocab_direction_n4',
      vocabSession: 'jpd_vocab_session_n4_v1',
      kanjiStatus: 'jpd_kanji_status_n4',
      kanjiSession: 'jpd_kanji_session_n4_v1',
      kanjiQuiz: 'jpd_kanji_quiz_n4_v1',
    },
    filePaths: {
      vocabulary: 'src/data/n4/vocabulary.json',
      kanji: 'src/data/n4/kanji.json',
      kanjiExercises: 'src/data/n4/kanji_exercises.json',
    },
  },
  N3: {
    id: 'N3',
    label: 'JLPT N3',
    description: 'Trung cấp — Dekiru Nihongo N3 (B1–20) & 370 Kanji',
    sourceLabel: 'Dữ liệu JLPT N3',
    meta: {
      vocabCount: 2188,
      kanjiCount: 370,
      vocabBadge: 'B1–20',
      kanjiBadge: '370',
    },
    storageKeys: {
      vocabStatus: 'jpd_vocab_status_n3',
      vocabStatusViJp: 'jpd_vocab_status_n3_vi_jp',
      vocabDirection: 'jpd_vocab_direction_n3',
      vocabSession: 'jpd_vocab_session_n3_v1',
      kanjiStatus: 'jpd_kanji_status_n3',
      kanjiSession: 'jpd_kanji_session_n3_v1',
      kanjiQuiz: 'jpd_kanji_quiz_n3_v1',
    },
    filePaths: {
      vocabulary: 'src/data/n3/vocabulary.json',
      kanji: 'src/data/n3/kanji.json',
      kanjiExercises: 'src/data/n3/kanji_exercises.json',
    },
  },
};

const vocabLoaders = {
  N5: () => import('./vocabulary_b1_11.json').then((m) => m.default || []),
  N4: () => import('./n4/vocabulary.json').then((m) => m.default || []),
  N3: () => import('./n3/vocabulary.json').then((m) => m.default || []),
};

const kanjiLoaders = {
  N5: () => import('./kanji_n5.json').then((m) => m.default || []),
  N4: () => import('./n4/kanji.json').then((m) => m.default || []),
  N3: () => import('./n3/kanji.json').then((m) => m.default || []),
};

const vocabCache = new Map();
const vocabPromiseCache = new Map();
const kanjiCache = new Map();
const kanjiPromiseCache = new Map();

function normalizeLevel(level) {
  return LEVELS.includes(level) ? level : DEFAULT_LEVEL;
}

export function getLevelData(level) {
  return LEVEL_REGISTRY[normalizeLevel(level)];
}

export function getVocabStatusBaseKey(levelData, direction = 'jp-vi') {
  if (direction === 'vi-jp') {
    return levelData?.storageKeys?.vocabStatusViJp || `${levelData?.storageKeys?.vocabStatus}_vi_jp`;
  }
  return levelData?.storageKeys?.vocabStatus;
}

export function getCachedLevelVocabulary(level) {
  return vocabCache.get(normalizeLevel(level)) || null;
}

export function loadLevelVocabulary(level) {
  const id = normalizeLevel(level);
  if (vocabCache.has(id)) return Promise.resolve(vocabCache.get(id));
  if (!vocabPromiseCache.has(id)) {
    const promise = vocabLoaders[id]()
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        vocabCache.set(id, list);
        return list;
      })
      .catch((err) => {
        vocabPromiseCache.delete(id);
        throw err;
      });
    vocabPromiseCache.set(id, promise);
  }
  return vocabPromiseCache.get(id);
}

export function prefetchLevelVocabulary(level) {
  loadLevelVocabulary(level).catch(() => {});
}

export function getCachedLevelKanji(level) {
  return kanjiCache.get(normalizeLevel(level)) || null;
}

export function loadLevelKanji(level) {
  const id = normalizeLevel(level);
  if (kanjiCache.has(id)) return Promise.resolve(kanjiCache.get(id));
  if (!kanjiPromiseCache.has(id)) {
    const promise = kanjiLoaders[id]()
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        kanjiCache.set(id, list);
        return list;
      })
      .catch((err) => {
        kanjiPromiseCache.delete(id);
        throw err;
      });
    kanjiPromiseCache.set(id, promise);
  }
  return kanjiPromiseCache.get(id);
}

export function getLessonNumbers(...arrays) {
  const set = new Set();
  arrays.forEach((arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach((item) => {
      const num = Number(item?.lesson);
      if (Number.isInteger(num) && num > 0) set.add(num);
    });
  });
  return Array.from(set).sort((a, b) => a - b);
}

export function getLessonRangeLabel(lessons = []) {
  if (!lessons || lessons.length === 0) return 'Trống';
  if (lessons.length === 1) return `B${lessons[0]}`;
  const isContiguous = lessons.every((n, i) => i === 0 || n === lessons[i - 1] + 1);
  if (isContiguous) return `B${lessons[0]}–${lessons[lessons.length - 1]}`;
  return `B${lessons[0]}–${lessons[lessons.length - 1]} (${lessons.length})`;
}

export function getLevelSummary(level) {
  const data = getLevelData(level);
  const { vocabCount, kanjiCount, vocabBadge, kanjiBadge } = data.meta;
  const totalItems = vocabCount + kanjiCount;

  return {
    id: data.id,
    vocabCount,
    kanjiCount,
    totalItems,
    hasAnyData: totalItems > 0,
    vocabBadge,
    kanjiBadge,
  };
}
