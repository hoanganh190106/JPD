import { getUserStorageKey } from './auth';
import {
  KB_STORAGE_BASE,
  SRS_INTERVAL_DAYS,
  TEN_MIN_MS,
  DAY_MS,
  getDateKey,
  loadUserState,
  saveUserState,
} from '../components/kanji-bloom/kanjiBloomStore';

export const PROGRESS_EVENT_NAME = 'jpd-progress-updated';

export function emitStudyProgressUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PROGRESS_EVENT_NAME));
  }
}

/**
 * Đọc nhanh Streak, XP hôm nay và Tổng XP dùng chung cho cả Từ vựng & Kanji.
 */
export function getUnifiedStudySummary(username, now = Date.now()) {
  const state = loadUserState(username);
  const today = getDateKey(now);
  const todayLog = state.dailyLog?.[today] || { xp: 0, learnedCount: 0, recallOk: 0, gameOk: 0 };

  const activeDates = Object.keys(state.dailyLog || {})
    .filter((dk) => {
      const d = state.dailyLog[dk];
      return d && (d.xp > 0 || d.learnedCount > 0 || d.recallOk > 0 || d.gameOk > 0);
    })
    .sort();

  const activeSet = new Set(activeDates);
  let streak = 0;
  let checkTs = activeSet.has(today) ? now : now - DAY_MS;
  while (activeSet.has(getDateKey(checkTs))) {
    streak++;
    checkTs -= DAY_MS;
  }

  return {
    streak,
    todayXp: todayLog.xp || 0,
    totalXp: state.totalXp || 0,
    dailyGoal: Math.max(1, Number(state.settings?.dailyGoal) || 5),
    todayActive: activeSet.has(today),
  };
}

/**
 * Cộng XP & duy trì Streak chung khi học Từ vựng (mỗi từ cộng tối đa 1 lần / ngày / chế độ).
 */
export function awardVocabStudyXp(username, { level = 'N5', wordId, mode = 'flashcard', xp = 2 }, now = Date.now()) {
  if (wordId === undefined || wordId === null) return;
  const state = loadUserState(username);
  const today = getDateKey(now);
  const awardKey = `vocab:${today}:${level}:${mode}:${wordId}`;

  const alreadyAwarded = Boolean(state.xpAwardedKeys?.[awardKey]);
  const gained = alreadyAwarded ? 0 : xp;
  const prevDay = state.dailyLog?.[today] || {
    xp: 0,
    learnedCount: 0,
    recallOk: 0,
    gameOk: 0,
    events: [],
  };

  const nextState = {
    ...state,
    xpAwardedKeys: alreadyAwarded ? state.xpAwardedKeys : { ...state.xpAwardedKeys, [awardKey]: true },
    totalXp: (state.totalXp || 0) + gained,
    totalRecallOk: (state.totalRecallOk || 0) + (mode !== 'flashcard' ? 1 : 0),
    dailyLog: {
      ...(state.dailyLog || {}),
      [today]: {
        ...prevDay,
        xp: (prevDay.xp || 0) + gained,
        recallOk: (prevDay.recallOk || 0) + 1,
      },
    },
  };

  saveUserState(username, nextState);
  return gained;
}

// ====================================================================
// BỘ MÁY LẶP LẠI NGẮT QUÃNG (SRS) CHO TỪ VỰNG (10m -> 1 -> 3 -> 7 -> 14 -> 30 ngày)
// ====================================================================
export function getVocabSrsStorageKey(level = 'N5', username, direction = 'jp-vi') {
  const lv = String(level || 'N5').toLowerCase();
  const baseKey =
    direction === 'vi-jp' ? `jpd_vocab_srs_${lv}_vi_jp_v1` : `jpd_vocab_srs_${lv}_v1`;
  return getUserStorageKey(baseKey, username);
}

export function loadVocabSrsMap(level = 'N5', username, direction = 'jp-vi') {
  const key = getVocabSrsStorageKey(level, username, direction);
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveVocabSrsMap(level = 'N5', username, srsMap, direction = 'jp-vi') {
  const key = getVocabSrsStorageKey(level, username, direction);
  try {
    localStorage.setItem(key, JSON.stringify(srsMap));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Cập nhật lịch ôn SRS của 1 từ vựng:
 * - correct && !assisted: tiến lên bậc tiếp theo (1 -> 3 -> 7 -> 14 -> 30 ngày)
 * - ngược lại (Cần ôn / trả lời sai / dùng gợi ý): xếp lịch ôn lại sau 10 phút
 */
export function updateVocabSrsEntry(srsMap, wordId, { correct, assisted = false }, now = Date.now()) {
  const key = String(wordId);
  const prev = srsMap[key] || {
    stage: 0,
    dueAt: now,
    okCount: 0,
    wrongCount: 0,
    lastReviewedAt: null,
  };

  if (correct && !assisted) {
    const wasDue = (prev.dueAt || 0) <= now || (prev.okCount || 0) === 0;
    const nextStage = wasDue
      ? Math.min(SRS_INTERVAL_DAYS.length - 1, (prev.stage || 0) + ((prev.okCount || 0) > 0 ? 1 : 0))
      : prev.stage || 0;
    const intervalDays = SRS_INTERVAL_DAYS[nextStage];
    return {
      ...srsMap,
      [key]: {
        stage: nextStage,
        dueAt: wasDue ? now + intervalDays * DAY_MS : prev.dueAt,
        okCount: (prev.okCount || 0) + 1,
        wrongCount: prev.wrongCount || 0,
        lastReviewedAt: now,
      },
    };
  }

  return {
    ...srsMap,
    [key]: {
      stage: 0,
      dueAt: now + TEN_MIN_MS,
      okCount: prev.okCount || 0,
      wrongCount: (prev.wrongCount || 0) + 1,
      lastReviewedAt: now,
    },
  };
}

export function getDueVocabIds(srsMap, scopeItems, vocabStatus = {}, now = Date.now()) {
  const dueIds = [];
  for (const item of scopeItems) {
    const rec = srsMap[String(item.id)];
    if (rec && rec.dueAt <= now) {
      dueIds.push(item.id);
    } else if (!rec && vocabStatus[item.id] === 'review') {
      // Các thẻ từng đánh dấu "Cần ôn" trước khi có SRS cũng được đưa vào hàng đợi đến hạn
      dueIds.push(item.id);
    }
  }
  return dueIds;
}

export function formatVocabNextReview(rec, now = Date.now()) {
  if (!rec || !rec.dueAt) return null;
  const diff = rec.dueAt - now;
  if (diff <= 0) return 'Đến hạn ôn';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `Ôn sau ${Math.max(1, mins)}p`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Ôn sau ${hours}h`;
  const days = Math.round(hours / 24);
  return `Ôn sau ${days} ngày`;
}

export { KB_STORAGE_BASE };
