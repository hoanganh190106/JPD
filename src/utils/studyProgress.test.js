import { describe, it, expect } from 'vitest';
import { parseHashRoute, buildHashRoute } from './hashRouter';
import {
  updateVocabSrsEntry,
  getDueVocabIds,
  formatVocabNextReview,
  getVocabSrsStorageKey,
} from './studyProgress';
import { getLevelData, getVocabStatusBaseKey } from '../data/levelRegistry';

describe('hashRouter', () => {
  it('parses and builds vocabulary routes cleanly', () => {
    const parsed = parseHashRoute('#/vocab/N5/6/quiz');
    expect(parsed).toEqual({
      tab: 'vocabulary',
      level: 'N5',
      lesson: '6',
      studyMode: 'quiz',
    });

    expect(buildHashRoute({ tab: 'vocabulary', level: 'N4', lesson: '3', studyMode: 'listen' })).toBe(
      '#/vocab/N4/3/listen'
    );

    expect(parseHashRoute('#/vocab/N5/11/flashcard/vi-jp')).toEqual({
      tab: 'vocabulary',
      level: 'N5',
      lesson: '11',
      studyMode: 'flashcard',
      flashcardDir: 'vi-jp',
    });

    expect(
      buildHashRoute({
        tab: 'vocabulary',
        level: 'N5',
        lesson: '11',
        studyMode: 'flashcard',
        flashcardDir: 'jp-vi',
      })
    ).toBe('#/vocab/N5/11/flashcard/jp-vi');
  });

  it('parses kanji and ai-lookup routes', () => {
    expect(parseHashRoute('#/kanji/N3/exam')).toEqual({
      tab: 'kanji',
      level: 'N3',
      kanjiSubTab: 'exam',
    });
    expect(parseHashRoute('#/ai-lookup')).toEqual({ tab: 'ai-lookup' });
  });
});

describe('vocabulary SRS engine', () => {
  it('advances SRS stage on clean correct answers and resets to 10m on wrong/review', () => {
    const t0 = 1_700_000_000_000;
    const afterOk1 = updateVocabSrsEntry({}, 42, { correct: true, assisted: false }, t0);
    expect(afterOk1['42'].stage).toBe(0);
    expect(afterOk1['42'].okCount).toBe(1);
    expect(afterOk1['42'].dueAt).toBeGreaterThan(t0);

    const afterWrong = updateVocabSrsEntry(afterOk1, 42, { correct: false, assisted: false }, t0);
    expect(afterWrong['42'].stage).toBe(0);
    expect(afterWrong['42'].dueAt).toBe(t0 + 10 * 60 * 1000);
    expect(formatVocabNextReview(afterWrong['42'], t0)).toBe('Ôn sau 10p');

    const dueLater = getDueVocabIds(afterWrong, [{ id: 42 }], {}, t0 + 11 * 60 * 1000);
    expect(dueLater).toEqual([42]);
  });

  it('uses completely separate storage keys for jp-vi and vi-jp directions across all levels', () => {
    for (const lv of ['N5', 'N4', 'N3']) {
      const data = getLevelData(lv);
      const statusJpVi = getVocabStatusBaseKey(data, 'jp-vi');
      const statusViJp = getVocabStatusBaseKey(data, 'vi-jp');
      expect(statusJpVi).toBeTruthy();
      expect(statusViJp).toBeTruthy();
      expect(statusJpVi).not.toBe(statusViJp);
      // jp-vi preserves legacy key so existing progress stays under Nhật - Việt
      expect(statusJpVi).toBe(data.storageKeys.vocabStatus);

      const srsJpVi = getVocabSrsStorageKey(lv, 'alice', 'jp-vi');
      const srsViJp = getVocabSrsStorageKey(lv, 'alice', 'vi-jp');
      expect(srsJpVi).not.toBe(srsViJp);
      expect(srsJpVi).toBe(getVocabSrsStorageKey(lv, 'alice'));
    }
  });
});
