import n5Vocabulary from './vocabulary_b1_11.json';
import n5VocabExercises from './vocab_exercises.json';
import n5ExerciseExamples from './exercise_examples.json';
import n5GrammarExercises from './grammar_exercises.json';
import n5GrammarReference from './grammar_reference.json';
import n5Kanji from './kanji_n5.json';

import n4Vocabulary from './n4/vocabulary.json';
import n4VocabExercises from './n4/vocab_exercises.json';
import n4ExerciseExamples from './n4/exercise_examples.json';
import n4GrammarExercises from './n4/grammar_exercises.json';
import n4GrammarReference from './n4/grammar_reference.json';
import n4Kanji from './n4/kanji.json';

import n3Vocabulary from './n3/vocabulary.json';
import n3VocabExercises from './n3/vocab_exercises.json';
import n3ExerciseExamples from './n3/exercise_examples.json';
import n3GrammarExercises from './n3/grammar_exercises.json';
import n3GrammarReference from './n3/grammar_reference.json';
import n3Kanji from './n3/kanji.json';

export const LEVELS = ['N5', 'N4', 'N3'];
export const DEFAULT_LEVEL = 'N5';
export const LEVEL_STORAGE_KEY = 'jpd_selected_level_v1';

export const LEVEL_REGISTRY = {
  N5: {
    id: 'N5',
    label: 'JLPT N5',
    description: 'Sơ cấp — Dekiru Nihongo & Tổng hợp Kanji N5',
    sourceLabel: 'Sách できる日本語 初級',
    vocabulary: n5Vocabulary,
    vocabExercises: n5VocabExercises,
    exerciseExamples: n5ExerciseExamples,
    grammarExercises: n5GrammarExercises,
    grammarReference: n5GrammarReference,
    kanji: n5Kanji,
    storageKeys: {
      vocabStatus: 'jpd133_vocab_status_v2',
      vocabDirection: 'jpd133_vocab_direction_v1',
      kanjiStatus: 'jpd_kanji_n5_status_v1',
    },
    filePaths: {
      vocabulary: 'src/data/vocabulary_b1_11.json',
      vocabExercises: 'src/data/vocab_exercises.json',
      exerciseExamples: 'src/data/exercise_examples.json',
      grammarExercises: 'src/data/grammar_exercises.json',
      grammarReference: 'src/data/grammar_reference.json',
      kanji: 'src/data/kanji_n5.json',
    },
  },
  N4: {
    id: 'N4',
    label: 'JLPT N4',
    description: 'Sơ – Trung cấp — Khung sẵn sàng nạp dữ liệu',
    sourceLabel: 'Dữ liệu JLPT N4',
    vocabulary: n4Vocabulary,
    vocabExercises: n4VocabExercises,
    exerciseExamples: n4ExerciseExamples,
    grammarExercises: n4GrammarExercises,
    grammarReference: n4GrammarReference,
    kanji: n4Kanji,
    storageKeys: {
      vocabStatus: 'jpd_vocab_status_n4',
      vocabDirection: 'jpd_vocab_direction_n4',
      kanjiStatus: 'jpd_kanji_status_n4',
    },
    filePaths: {
      vocabulary: 'src/data/n4/vocabulary.json',
      vocabExercises: 'src/data/n4/vocab_exercises.json',
      exerciseExamples: 'src/data/n4/exercise_examples.json',
      grammarExercises: 'src/data/n4/grammar_exercises.json',
      grammarReference: 'src/data/n4/grammar_reference.json',
      kanji: 'src/data/n4/kanji.json',
    },
  },
  N3: {
    id: 'N3',
    label: 'JLPT N3',
    description: 'Trung cấp — Khung sẵn sàng nạp dữ liệu',
    sourceLabel: 'Dữ liệu JLPT N3',
    vocabulary: n3Vocabulary,
    vocabExercises: n3VocabExercises,
    exerciseExamples: n3ExerciseExamples,
    grammarExercises: n3GrammarExercises,
    grammarReference: n3GrammarReference,
    kanji: n3Kanji,
    storageKeys: {
      vocabStatus: 'jpd_vocab_status_n3',
      vocabDirection: 'jpd_vocab_direction_n3',
      kanjiStatus: 'jpd_kanji_status_n3',
    },
    filePaths: {
      vocabulary: 'src/data/n3/vocabulary.json',
      vocabExercises: 'src/data/n3/vocab_exercises.json',
      exerciseExamples: 'src/data/n3/exercise_examples.json',
      grammarExercises: 'src/data/n3/grammar_exercises.json',
      grammarReference: 'src/data/n3/grammar_reference.json',
      kanji: 'src/data/n3/kanji.json',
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
  const vocabExCount = data.vocabExercises.length;
  const grammarExCount = data.grammarExercises.length;
  const grammarRefCount = data.grammarReference.length;
  const kanjiCount = data.kanji.length;
  const totalItems = vocabCount + vocabExCount + grammarExCount + kanjiCount;

  const vocabLessons = getLessonNumbers(data.vocabulary, data.vocabExercises, data.exerciseExamples);
  const grammarLessons = getLessonNumbers(data.grammarExercises, data.grammarReference);

  return {
    id: data.id,
    vocabCount,
    vocabExCount,
    grammarExCount,
    grammarRefCount,
    kanjiCount,
    totalItems,
    hasAnyData: totalItems > 0,
    vocabLessons,
    grammarLessons,
    vocabBadge: getLessonRangeLabel(vocabLessons),
    grammarBadge: getLessonRangeLabel(grammarLessons),
    kanjiBadge: kanjiCount > 0 ? `${kanjiCount}` : 'Trống',
  };
}
