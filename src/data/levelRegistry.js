import n5Vocabulary from './vocabulary_b1_11.json';
import n5Kanji from './kanji_n5.json';
import n5KanjiExercises from './kanji_n5_exercises.json';

import n4Vocabulary from './n4/vocabulary.json';
import n4Kanji from './n4/kanji.json';

import n3Vocabulary from './n3/vocabulary.json';
import n3Kanji from './n3/kanji.json';

export const LEVELS = ['N5', 'N4', 'N3'];
export const DEFAULT_LEVEL = 'N5';
export const LEVEL_STORAGE_KEY = 'jpd_selected_level_v1';

export const LEVEL_REGISTRY = {
  N5: {
    id: 'N5',
    label: 'JLPT N5',
    description: 'Sơ cấp — Dekiru Nihongo & Tổng hợp Kanji N5 (103 chữ + Đề 130 câu)',
    sourceLabel: 'Sách できる日本語 初級',
    vocabulary: n5Vocabulary,
    kanji: n5Kanji,
    kanjiExercises: n5KanjiExercises,
    storageKeys: {
      vocabStatus: 'jpd133_vocab_status_v2',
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
    vocabulary: n4Vocabulary,
    kanji: n4Kanji,
    kanjiExercises: null,
    storageKeys: {
      vocabStatus: 'jpd_vocab_status_n4',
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
    vocabulary: n3Vocabulary,
    kanji: n3Kanji,
    kanjiExercises: null,
    storageKeys: {
      vocabStatus: 'jpd_vocab_status_n3',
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

export function getLevelData(level) {
  return LEVEL_REGISTRY[level] || LEVEL_REGISTRY[DEFAULT_LEVEL];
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
  const vocabCount = data.vocabulary.length;
  const kanjiCount = data.kanji.length;
  const kanjiExCount = data.kanjiExercises?.questions?.length || 0;
  const totalItems = vocabCount + kanjiCount + kanjiExCount;

  const vocabLessons = getLessonNumbers(data.vocabulary);

  return {
    id: data.id,
    vocabCount,
    kanjiCount,
    kanjiExCount,
    totalItems,
    hasAnyData: totalItems > 0,
    vocabLessons,
    vocabBadge: getLessonRangeLabel(vocabLessons),
    kanjiBadge: kanjiCount > 0 ? `${kanjiCount}` : 'Trống',
  };
}
