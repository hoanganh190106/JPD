/**
 * Kanji Bloom — Data loader, SRS engine, XP/Streak/Quest/Sakura Garden state,
 * Kana/Romaji/Vietnamese normalizers, and Backup/Restore helpers.
 * Dataset license: CC BY-SA 4.0 (Kanji Bloom v1.1.0, jlpt247.com/hoc-kanji/)
 */

import { getUserStorageKey } from '../../utils/auth';

export const KB_STORAGE_BASE = 'jpd_kanji_bloom_state_v1';

export const SRS_INTERVAL_DAYS = [1, 3, 7, 14, 30];
export const TEN_MIN_MS = 10 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

export const SKILL_META = {
  form: { id: 'form', label: 'Nhận mặt chữ', short: 'Mặt chữ' },
  hv: { id: 'hv', label: 'Âm Hán Việt', short: 'Hán Việt' },
  meaning: { id: 'meaning', label: 'Ý nghĩa', short: 'Ý nghĩa' },
  reading: { id: 'reading', label: 'Cách đọc', short: 'Cách đọc' },
  context: { id: 'context', label: 'Dùng từ trong câu', short: 'Ngữ cảnh' },
};

export const SKILL_IDS = ['form', 'hv', 'meaning', 'reading', 'context'];

export const MASTERY_TIERS = [
  { id: 'unseen', label: 'Chưa học', color: '#65756d', bg: '#f1f3ee' },
  { id: 'learning', label: 'Đang học', color: '#9a5a18', bg: '#fff3d9' },
  { id: 'remembered', label: 'Đã nhớ', color: '#1d5e48', bg: '#e7f2e9' },
  { id: 'solid', label: 'Nhớ vững', color: '#15543e', bg: '#d6ecdc' },
  { id: 'mastered', label: 'Thành thạo', color: '#9d3e42', bg: '#fde7e6' },
];

export const SAKURA_MILESTONES = [
  { flowers: 1, stage: 'MẦM HOA ĐẦU TIÊN', desc: 'Bông hoa đầu tiên nở trên cành!' },
  { flowers: 5, stage: 'CHỒI XUÂN', desc: 'Cây bắt đầu lấm tấm sắc hồng.' },
  { flowers: 15, stage: 'NỤ NỞ RỘ', desc: 'Nhánh non bung hoa đều đặn.' },
  { flowers: 30, stage: 'SẮC HỒNG ĐẦU MÙA', desc: 'Một góc vườn đã rực rỡ.' },
  { flowers: 60, stage: 'VƯỜN HOA N5', desc: 'Nền tảng vững chắc đang tỏa hương.' },
  { flowers: 103, stage: 'TRỌN VẸN N5', desc: 'Hoàn thành mốc hoa 103 chữ N5!' },
  { flowers: 160, stage: 'TÁN RỘNG ĐẦU HÈ', desc: 'Cành lá sum suê sắc sakura.' },
  { flowers: 220, stage: 'RỪNG HOA N4', desc: 'Tán hoa phủ rộng khắp khu vườn.' },
  { flowers: 288, stage: 'TRỌN VẸN N5–N4', desc: 'Đạt mốc 288 chữ N5 + N4!' },
  { flowers: 400, stage: 'ĐẠI THỤ SAKURA', desc: 'Vườn sakura bừng sáng rực rỡ.' },
  { flowers: 520, stage: 'MÙA HOA MÃN KHAI', desc: 'Sắp chinh phục toàn bộ 630 chữ.' },
  { flowers: 630, stage: 'MÃN KHAI 630 HOA', desc: 'Chinh phục toàn bộ 630 chữ N5–N3!' },
];

export const ACHIEVEMENTS = [
  { id: 'first', title: 'Trang đầu', desc: 'Học xong 1 chữ Kanji đầu tiên', check: (m) => m.learnedCount >= 1 },
  { id: 'streak3', title: 'Đều đặn', desc: 'Giữ chuỗi học 3 ngày liên tiếp', check: (m) => m.bestStreak >= 3 },
  { id: 'xp100', title: 'Năng lượng', desc: 'Tích lũy 100 XP trở lên', check: (m) => m.totalXp >= 100 },
  { id: 'recall50', title: 'Tự nhớ', desc: 'Tự trả lời đúng 50 mục ôn tập', check: (m) => m.totalRecallOk >= 50 },
  { id: 'game20', title: 'Vui học', desc: 'Trả lời đúng 20 mục khi chơi trò chơi', check: (m) => m.totalGameOk >= 20 },
  { id: 'streak7', title: 'Bền bỉ', desc: 'Giữ chuỗi học 7 ngày liên tiếp', check: (m) => m.bestStreak >= 7 },
];

// ---- Cached dataset loader ----
let cachedDatasetPromise = null;

export function loadKanjiBloomDataset() {
  if (!cachedDatasetPromise) {
    const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
    const dir = `${base}kanji-bloom/`;
    cachedDatasetPromise = Promise.all([
      fetch(`${dir}Kanji-Bloom-R1.json`).then((r) => {
        if (!r.ok) throw new Error('Không tải được Kanji-Bloom-R1.json');
        return r.json();
      }),
      fetch(`${dir}ruby.json`).then((r) => (r.ok ? r.json() : {})),
      fetch(`${dir}strokes.json`).then((r) => (r.ok ? r.json() : {})),
    ])
      .then(([main, ruby, strokes]) => {
        const byKanji = {};
        const chars = main.chars || [];
        chars.forEach((c) => {
          byKanji[c.k] = c;
        });
        const pilot = (main.pilot || chars.map((c) => c.k)).filter((k) => byKanji[k]);
        const n5 = pilot.filter((k) => byKanji[k].lv === 5).map((k) => byKanji[k]);
        const n4 = pilot.filter((k) => byKanji[k].lv === 4).map((k) => byKanji[k]);
        const n3New = pilot.filter((k) => byKanji[k].lv === 3).map((k) => byKanji[k]);
        const n3Overlap = pilot
          .filter((k) => byKanji[k].lv !== 3 && byKanji[k].ref === 3)
          .map((k) => byKanji[k]);
        const n3All = [...n3New, ...n3Overlap];

        const allTopics = Array.from(new Set(chars.map((c) => c.topic).filter(Boolean)));

        return {
          version: main.version || '1.1.0',
          date: main.date || '',
          license: main.license || 'CC BY-SA 4.0',
          sources: main.sources || [],
          pilot,
          chars: pilot.map((k) => byKanji[k]),
          byKanji,
          byLevel: { 5: n5, 4: n4, 3: n3New },
          n3Overlap,
          n3All,
          ruby,
          strokes,
          allTopics,
        };
      })
      .catch((err) => {
        cachedDatasetPromise = null;
        throw err;
      });
  }
  return cachedDatasetPromise;
}

// ---- Date & Normalization Utilities ----
export function getDateKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeVN(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function katakanaToHiragana(str = '') {
  return String(str).replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

// Comprehensive Romaji -> Hiragana table for "Gõ để nhớ"
const ROMAJI_MAP = {
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  sha: 'しゃ', shu: 'しゅ', sho: 'しょ', sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ', zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', si: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', ti: 'ち', tu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wo: 'を', nn: 'ん', "n'": 'ん',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  '-': 'ー',
};

const HIRA_TO_ROMAJI = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'di', づ: 'du', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ー: '-',
};

export function romajiToHiragana(input = '') {
  const s = katakanaToHiragana(String(input).trim().toLowerCase().replace(/\s+/g, ''));
  let out = '';
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    // Already kana or non-ascii
    if (ch.charCodeAt(0) > 127) {
      out += ch;
      i++;
      continue;
    }
    // Double consonant (sokuon) e.g. kk, tt, pp, ss, gg, cc, dd, bb
    if (
      i + 1 < s.length &&
      s[i] === s[i + 1] &&
      'bcdfghjklmpqrstvwxz'.includes(s[i])
    ) {
      out += 'っ';
      i++;
      continue;
    }
    // Try 3, 2, 1 char matches
    if (i + 3 <= s.length && ROMAJI_MAP[s.slice(i, i + 3)]) {
      out += ROMAJI_MAP[s.slice(i, i + 3)];
      i += 3;
      continue;
    }
    if (i + 2 <= s.length && ROMAJI_MAP[s.slice(i, i + 2)]) {
      out += ROMAJI_MAP[s.slice(i, i + 2)];
      i += 2;
      continue;
    }
    // Standalone 'n' before consonant or end
    if (ch === 'n') {
      const next = s[i + 1];
      if (!next || !'aiueoy'.includes(next)) {
        out += 'ん';
        i++;
        continue;
      }
    }
    if (ROMAJI_MAP[ch]) {
      out += ROMAJI_MAP[ch];
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

export function hiraganaToRomaji(hira = '') {
  const s = katakanaToHiragana(hira);
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === 'っ' && i + 1 < s.length) {
      const next2 = HIRA_TO_ROMAJI[s.slice(i + 1, i + 3)] || HIRA_TO_ROMAJI[s[i + 1]] || '';
      if (next2) out += next2[0];
      i++;
      continue;
    }
    if (i + 2 <= s.length && HIRA_TO_ROMAJI[s.slice(i, i + 2)]) {
      out += HIRA_TO_ROMAJI[s.slice(i, i + 2)];
      i += 2;
      continue;
    }
    out += HIRA_TO_ROMAJI[s[i]] || s[i];
    i++;
  }
  return out;
}

export function normalizeReadingInput(str = '') {
  const cleaned = String(str)
    .trim()
    .replace(/[・.\-ー\s]/g, (m) => (m === 'ー' ? 'ー' : ''));
  return romajiToHiragana(cleaned).replace(/\s+/g, '');
}

// Parse sentence into segments with ruby readings (100% aligned with ruby.json)
const KANJI_RUN_RE = /[\u4e00-\u9faf\u3400-\u4dbf々〆ヵヶ]+/g;

export function tokenizeSentenceWithRuby(sentence = '', rubyArr = []) {
  const segments = [];
  let lastIdx = 0;
  let runIdx = 0;
  KANJI_RUN_RE.lastIndex = 0;
  let m;
  while ((m = KANJI_RUN_RE.exec(sentence)) !== null) {
    if (m.index > lastIdx) {
      segments.push({ text: sentence.slice(lastIdx, m.index), ruby: null });
    }
    segments.push({
      text: m[0],
      ruby: rubyArr && rubyArr[runIdx] ? rubyArr[runIdx] : null,
    });
    runIdx++;
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < sentence.length) {
    segments.push({ text: sentence.slice(lastIdx), ruby: null });
  }
  return segments;
}

// ---- Default & Persistent State ----
export function createInitialState() {
  return {
    version: 1,
    settings: {
      level: 5,
      dailyGoal: 5,
      showFurigana: true,
      showTranslation: true,
    },
    learned: {}, // { [kanji]: { learnedAt: ts } }
    srs: {}, // { [itemKey]: { k, skill, wordIdx, stage, dueAt, firstOkAt, lastOkAt, okCount, wrongCount, assistedCount, unlockedAt } }
    savedKanji: [],
    savedWords: [], // array of "kanji::wordIdx"
    notes: {}, // { [kanji]: string }
    feedbacks: [], // { id, k, text, createdAt }
    dailyLog: {}, // { 'YYYY-MM-DD': { xp, learnedCount, recallOk, gameOk, events: [] } }
    xpAwardedKeys: {}, // { [uniqueKey]: true }
    totalXp: 0,
    totalRecallOk: 0,
    totalGameOk: 0,
    examHistory: [], // up to 100 attempts
    gameHistory: [], // up to 100 plays
    quizHistory: [], // up to 50 quizzes
    unresolvedExamWrong: [], // array of question keys
    activeGroupIdx: { 5: 0, 4: 0, 3: 0, '3_bu': 0, '3_all': 0 },
  };
}

export function loadUserState(username) {
  const key = getUserStorageKey(KB_STORAGE_BASE, username);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      activeGroupIdx: { ...base.activeGroupIdx, ...(parsed.activeGroupIdx || {}) },
    };
  } catch {
    return createInitialState();
  }
}

export function saveUserState(username, state) {
  const key = getUserStorageKey(KB_STORAGE_BASE, username);
  try {
    localStorage.setItem(key, JSON.stringify(state));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('jpd-progress-updated'));
    }
  } catch {
    // ignore quota errors
  }
}

// ---- SRS Item Keys & Helpers ----
export function makeSrsKey(k, skill, wordIdx = null) {
  return wordIdx === null || wordIdx === undefined ? `${k}:${skill}` : `${k}:${skill}:${wordIdx}`;
}

export function getAllSrsItemsForKanji(k) {
  const items = [
    { key: makeSrsKey(k, 'form'), k, skill: 'form', wordIdx: null },
    { key: makeSrsKey(k, 'hv'), k, skill: 'hv', wordIdx: null },
    { key: makeSrsKey(k, 'meaning'), k, skill: 'meaning', wordIdx: null },
  ];
  for (let wi = 0; wi < 4; wi++) {
    items.push({ key: makeSrsKey(k, 'reading', wi), k, skill: 'reading', wordIdx: wi });
    items.push({ key: makeSrsKey(k, 'context', wi), k, skill: 'context', wordIdx: wi });
  }
  return items;
}

export function isItemUnlocked(item, learnedAt, now = Date.now()) {
  if (!learnedAt) return false;
  if (item.wordIdx === null || item.wordIdx === undefined || item.wordIdx === 0) return true;
  // Trickle-in: word 1 unlocked Day 0, word 2 Day +1, word 3 Day +2, word 4 Day +3
  return now >= learnedAt + item.wordIdx * DAY_MS;
}

export function getKanjiMasteryTier(k, state) {
  const learnedInfo = state.learned[k];
  if (!learnedInfo) return 'unseen';
  const srs = state.srs || {};
  const mItem = srs[makeSrsKey(k, 'meaning')];
  const fItem = srs[makeSrsKey(k, 'form')];
  const hvItem = srs[makeSrsKey(k, 'hv')];

  let wordsReadOk = 0;
  let wordsCtxOk = 0;
  let minFirstOk = Infinity;
  let maxLastOk = 0;

  for (let wi = 0; wi < 4; wi++) {
    const r = srs[makeSrsKey(k, 'reading', wi)];
    const c = srs[makeSrsKey(k, 'context', wi)];
    if (r?.okCount > 0) {
      wordsReadOk++;
      if (r.firstOkAt) minFirstOk = Math.min(minFirstOk, r.firstOkAt);
      if (r.lastOkAt) maxLastOk = Math.max(maxLastOk, r.lastOkAt);
    }
    if (c?.okCount > 0) {
      wordsCtxOk++;
      if (c.firstOkAt) minFirstOk = Math.min(minFirstOk, c.firstOkAt);
      if (c.lastOkAt) maxLastOk = Math.max(maxLastOk, c.lastOkAt);
    }
  }
  [mItem, fItem, hvItem].forEach((it) => {
    if (it?.okCount > 0) {
      if (it.firstOkAt) minFirstOk = Math.min(minFirstOk, it.firstOkAt);
      if (it.lastOkAt) maxLastOk = Math.max(maxLastOk, it.lastOkAt);
    }
  });

  const spanDays = minFirstOk < Infinity && maxLastOk > 0 ? (maxLastOk - minFirstOk) / DAY_MS : 0;

  // Thành thạo: all 5 skills across all 4 words + >=14-day gap
  if (
    fItem?.okCount > 0 &&
    hvItem?.okCount > 0 &&
    mItem?.okCount > 0 &&
    wordsReadOk === 4 &&
    wordsCtxOk === 4 &&
    spanDays >= 14
  ) {
    return 'mastered';
  }
  // Nhớ vững: meaning + reading>=1 + context>=1 + >=7-day gap (or stage >= 2)
  if (
    mItem?.okCount > 0 &&
    wordsReadOk >= 1 &&
    wordsCtxOk >= 1 &&
    (spanDays >= 7 || (mItem.stage || 0) >= 2)
  ) {
    return 'solid';
  }
  // Đã nhớ: self-recalled meaning + reading of >=1 word (or hv + reading>=1)
  if ((mItem?.okCount > 0 || hvItem?.okCount > 0) && wordsReadOk >= 1) {
    return 'remembered';
  }
  return 'learning';
}

export function getWordsRememberedCount(k, state) {
  let count = 0;
  for (let wi = 0; wi < 4; wi++) {
    const r = state.srs[makeSrsKey(k, 'reading', wi)];
    const c = state.srs[makeSrsKey(k, 'context', wi)];
    if ((r?.okCount || 0) > 0 || (c?.okCount || 0) > 0) count++;
  }
  return count;
}

export function getDueSrsItems(state, dataset, now = Date.now()) {
  if (!dataset) return [];
  const due = [];
  const learnedKeys = Object.keys(state.learned || {});
  learnedKeys.forEach((k) => {
    if (!dataset.byKanji[k]) return;
    const learnedAt = state.learned[k].learnedAt || now;
    const items = getAllSrsItemsForKanji(k);
    items.forEach((it) => {
      if (!isItemUnlocked(it, learnedAt, now)) return;
      const rec = state.srs[it.key];
      const dueAt = rec?.dueAt ?? learnedAt;
      if (dueAt <= now) {
        due.push({ ...it, rec, dueAt });
      }
    });
  });
  due.sort((a, b) => a.dueAt - b.dueAt);
  return due;
}

// ---- State Mutations (Pure Reducers) ----
function touchDaily(state, today, updater) {
  const prevDay = state.dailyLog[today] || { xp: 0, learnedCount: 0, recallOk: 0, gameOk: 0 };
  const nextDay = updater({ ...prevDay });
  return {
    ...state.dailyLog,
    [today]: nextDay,
  };
}

export function markKanjiLearned(state, k, now = Date.now()) {
  const today = getDateKey(now);
  const alreadyLearned = Boolean(state.learned[k]);
  const nextLearned = alreadyLearned
    ? state.learned
    : { ...state.learned, [k]: { learnedAt: now } };

  const nextSrs = { ...state.srs };
  const learnedAt = nextLearned[k].learnedAt;
  // Initialize core items + word #0 due in 1 day (or immediately reviewable via manual review)
  const coreAndFirst = [
    { skill: 'form', wordIdx: null },
    { skill: 'hv', wordIdx: null },
    { skill: 'meaning', wordIdx: null },
    { skill: 'reading', wordIdx: 0 },
    { skill: 'context', wordIdx: 0 },
  ];
  coreAndFirst.forEach(({ skill, wordIdx }) => {
    const key = makeSrsKey(k, skill, wordIdx);
    if (!nextSrs[key]) {
      nextSrs[key] = {
        k,
        skill,
        wordIdx,
        stage: 0,
        dueAt: learnedAt + DAY_MS,
        firstOkAt: null,
        lastOkAt: null,
        okCount: 0,
        wrongCount: 0,
        assistedCount: 0,
        unlockedAt: now,
      };
    }
  });

  const xpKey = `learn:${k}`;
  const grantXp = !state.xpAwardedKeys[xpKey] ? 5 : 0;
  const nextXpAwarded = grantXp ? { ...state.xpAwardedKeys, [xpKey]: true } : state.xpAwardedKeys;
  const nextDaily = touchDaily(state, today, (d) => ({
    ...d,
    xp: d.xp + grantXp,
    learnedCount: d.learnedCount + (alreadyLearned ? 0 : 1),
  }));

  return {
    ...state,
    learned: nextLearned,
    srs: nextSrs,
    xpAwardedKeys: nextXpAwarded,
    totalXp: state.totalXp + grantXp,
    dailyLog: nextDaily,
  };
}

export function recordSrsResult(state, item, { correct, assisted = false, isGame = false }, now = Date.now()) {
  const today = getDateKey(now);
  const key = item.key || makeSrsKey(item.k, item.skill, item.wordIdx);
  const prev = state.srs[key] || {
    k: item.k,
    skill: item.skill,
    wordIdx: item.wordIdx ?? null,
    stage: 0,
    dueAt: now,
    firstOkAt: null,
    lastOkAt: null,
    okCount: 0,
    wrongCount: 0,
    assistedCount: 0,
    unlockedAt: now,
  };

  let nextRec = { ...prev };
  let nextLearned = state.learned;
  if (!nextLearned[item.k]) {
    nextLearned = { ...nextLearned, [item.k]: { learnedAt: now } };
  }

  let xpGain = 0;
  let nextXpAwarded = state.xpAwardedKeys;
  let recallInc = 0;
  let gameInc = 0;

  if (isGame) {
    if (correct) {
      gameInc = 1;
      const gKey = `game:${today}:${key}`;
      if (!nextXpAwarded[gKey]) {
        xpGain = 1;
        nextXpAwarded = { ...nextXpAwarded, [gKey]: true };
      }
      // Game correct does NOT advance SRS mastery
    } else {
      // Wrong in game schedules a 10-min SRS review
      nextRec.wrongCount = (nextRec.wrongCount || 0) + 1;
      nextRec.stage = 0;
      nextRec.dueAt = now + TEN_MIN_MS;
    }
  } else {
    if (correct && !assisted) {
      const wasDue = (prev.dueAt || 0) <= now || prev.okCount === 0;
      const nextStage = wasDue ? Math.min(SRS_INTERVAL_DAYS.length - 1, (prev.stage || 0) + (prev.okCount > 0 ? 1 : 0)) : prev.stage || 0;
      const intervalDays = SRS_INTERVAL_DAYS[nextStage];
      nextRec.stage = nextStage;
      nextRec.dueAt = wasDue ? now + intervalDays * DAY_MS : prev.dueAt;
      nextRec.okCount = (prev.okCount || 0) + 1;
      nextRec.firstOkAt = prev.firstOkAt || now;
      nextRec.lastOkAt = now;
      recallInc = 1;

      const rKey = `srs:${today}:${key}`;
      if (!nextXpAwarded[rKey]) {
        xpGain = 2;
        nextXpAwarded = { ...nextXpAwarded, [rKey]: true };
      }
    } else {
      // Wrong or assisted -> re-queue in 10 minutes, stage resets to 0
      if (!correct) nextRec.wrongCount = (nextRec.wrongCount || 0) + 1;
      if (assisted) nextRec.assistedCount = (nextRec.assistedCount || 0) + 1;
      nextRec.stage = 0;
      nextRec.dueAt = now + TEN_MIN_MS;
    }
  }

  const nextDaily = touchDaily(state, today, (d) => ({
    ...d,
    xp: d.xp + xpGain,
    recallOk: d.recallOk + recallInc,
    gameOk: d.gameOk + gameInc,
    learnedCount: d.learnedCount + (recallInc > 0 && d.learnedCount < state.settings.dailyGoal ? 0 : 0),
  }));

  return {
    ...state,
    learned: nextLearned,
    srs: { ...state.srs, [key]: nextRec },
    xpAwardedKeys: nextXpAwarded,
    totalXp: state.totalXp + xpGain,
    totalRecallOk: state.totalRecallOk + recallInc,
    totalGameOk: state.totalGameOk + gameInc,
    dailyLog: nextDaily,
  };
}

// ---- Derived Metrics (Streak, Flowers, Quests) ----
export function computeMetrics(state, dataset, now = Date.now()) {
  const today = getDateKey(now);
  const todayLog = state.dailyLog[today] || { xp: 0, learnedCount: 0, recallOk: 0, gameOk: 0 };

  // Streak calculation: days with xp > 0 or learnedCount > 0 or recallOk > 0 or gameOk > 0
  const activeDates = Object.keys(state.dailyLog || {})
    .filter((dk) => {
      const d = state.dailyLog[dk];
      return d && (d.xp > 0 || d.learnedCount > 0 || d.recallOk > 0 || d.gameOk > 0);
    })
    .sort();

  let currentStreak = 0;
  let checkTs = now;
  const todayActive = activeDates.includes(today);
  if (!todayActive) {
    checkTs = now - DAY_MS;
  }
  while (activeDates.includes(getDateKey(checkTs))) {
    currentStreak++;
    checkTs -= DAY_MS;
  }

  // Best streak
  let bestStreak = currentStreak;
  let run = 0;
  let prevDayNum = null;
  activeDates.forEach((dk) => {
    const num = Math.floor(new Date(`${dk}T00:00:00`).getTime() / DAY_MS);
    if (prevDayNum !== null && num === prevDayNum + 1) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDayNum = num;
  });

  // Mastery distribution & Sakura flowers (1 flower = 1 Kanji at Nhớ vững or Thành thạo)
  const tierCounts = { unseen: 0, learning: 0, remembered: 0, solid: 0, mastered: 0 };
  let flowers = 0;
  if (dataset) {
    dataset.chars.forEach((c) => {
      const t = getKanjiMasteryTier(c.k, state, now);
      tierCounts[t]++;
      if (t === 'solid' || t === 'mastered') flowers++;
    });
  }

  // Current sakura stage & next milestone
  let stageInfo = { stage: 'CHỒI NON', nextFlowers: 1, prevFlowers: 0 };
  for (let i = 0; i < SAKURA_MILESTONES.length; i++) {
    const m = SAKURA_MILESTONES[i];
    if (flowers < m.flowers) {
      stageInfo = {
        stage: i === 0 ? 'CHỒI NON' : SAKURA_MILESTONES[i - 1].stage,
        nextFlowers: m.flowers,
        prevFlowers: i === 0 ? 0 : SAKURA_MILESTONES[i - 1].flowers,
      };
      break;
    }
    if (i === SAKURA_MILESTONES.length - 1) {
      stageInfo = {
        stage: m.stage,
        nextFlowers: 630,
        prevFlowers: 520,
      };
    }
  }

  const dailyGoal = Math.max(1, Number(state.settings?.dailyGoal) || 5);
  const todayUnits = (todayLog.learnedCount || 0) + Math.floor((todayLog.recallOk || 0) / 2);
  const quests = [
    {
      id: 'q_learn',
      title: `Học hoặc ôn đúng ${dailyGoal} chữ`,
      cur: Math.min(dailyGoal, todayUnits),
      target: dailyGoal,
      actionLabel: 'Học',
      tab: 'learn',
    },
    {
      id: 'q_recall',
      title: 'Tự trả lời đúng 5 mục',
      cur: Math.min(5, todayLog.recallOk || 0),
      target: 5,
      actionLabel: 'Ôn',
      tab: 'review',
    },
    {
      id: 'q_game',
      title: 'Trả lời đúng 3 mục khi chơi',
      cur: Math.min(3, todayLog.gameOk || 0),
      target: 3,
      actionLabel: 'Chơi',
      tab: 'games',
    },
  ];
  const questsDone = quests.filter((q) => q.cur >= q.target).length;

  return {
    today,
    todayXp: todayLog.xp || 0,
    todayUnits,
    dailyGoal,
    currentStreak,
    bestStreak,
    totalXp: state.totalXp || 0,
    learnedCount: Object.keys(state.learned || {}).length,
    totalRecallOk: state.totalRecallOk || 0,
    totalGameOk: state.totalGameOk || 0,
    flowers,
    stageInfo,
    tierCounts,
    quests,
    questsDone,
  };
}

// ---- Distractor & Question Builders (MCQ for Quiz / SRS / Games / Exam) ----
export function shuffleArr(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildSrsQuestion(item, dataset) {
  const c = dataset.byKanji[item.k];
  if (!c) return null;
  const sameLv = dataset.byLevel[c.lv] || dataset.chars;
  const pool = sameLv.length >= 12 ? sameLv : dataset.chars;

  const pickDistractors = (correctVal, extractor) => {
    const set = new Set([correctVal]);
    const dists = [];
    for (const cand of shuffleArr(pool)) {
      if (cand.k === c.k) continue;
      const v = extractor(cand);
      if (v && !set.has(v)) {
        set.add(v);
        dists.push(v);
        if (dists.length === 3) break;
      }
    }
    return shuffleArr([correctVal, ...dists]);
  };

  if (item.skill === 'form') {
    const options = pickDistractors(c.k, (x) => x.k);
    return {
      item,
      kanjiObj: c,
      skillLabel: SKILL_META.form.label,
      prompt: 'Chọn chữ Kanji đúng với âm Hán Việt và nghĩa:',
      stem: `${c.hv.toUpperCase()} — ${c.vi}`,
      hint: c.parts ? `Cấu tạo: ${c.parts}` : c.story,
      answer: c.k,
      options,
      isKanjiOptions: true,
      explanation: `${c.k} (${c.hv} · ${c.vi}). ${c.story || ''}`,
    };
  }

  if (item.skill === 'hv') {
    const options = pickDistractors(c.hv, (x) => x.hv);
    return {
      item,
      kanjiObj: c,
      skillLabel: SKILL_META.hv.label,
      prompt: 'Âm Hán Việt của chữ Kanji này là gì?',
      stemKanji: c.k,
      hint: `Nghĩa: ${c.vi}`,
      answer: c.hv,
      options,
      explanation: `${c.k} đọc Hán Việt là ${c.hv} (${c.vi}). ${c.story || ''}`,
    };
  }

  if (item.skill === 'meaning') {
    const options = pickDistractors(c.vi, (x) => x.vi);
    return {
      item,
      kanjiObj: c,
      skillLabel: SKILL_META.meaning.label,
      prompt: 'Nghĩa tiếng Việt của chữ Kanji này là gì?',
      stemKanji: c.k,
      hint: `Âm Hán Việt: ${c.hv}`,
      answer: c.vi,
      options,
      explanation: `${c.k} (${c.hv}) nghĩa là "${c.vi}". ${c.story || ''}`,
    };
  }

  const wi = Math.min((c.words?.length || 1) - 1, Math.max(0, item.wordIdx || 0));
  const w = c.words?.[wi];
  if (!w) return buildSrsQuestion({ ...item, skill: 'meaning', wordIdx: null }, dataset);

  if (item.skill === 'reading') {
    const options = pickDistractors(w.kana, (x) => {
      const rw = x.words?.[Math.floor(Math.random() * (x.words?.length || 1))];
      return rw?.kana;
    });
    return {
      item,
      kanjiObj: c,
      wordObj: w,
      skillLabel: SKILL_META.reading.label,
      prompt: 'Chọn cách đọc đúng của từ sau:',
      stemWord: w.w,
      stemSentence: w.jp,
      hint: `${w.hv ? `${w.hv} · ` : ''}${w.vi}`,
      answer: w.kana,
      options,
      explanation: `${w.w} (${w.kana} · ${hiraganaToRomaji(w.kana)}) = ${w.vi}. Ví dụ: ${w.jp} (${w.vn})`,
    };
  }

  // context
  const blankSentence = w.jp.includes(w.w) ? w.jp.replace(w.w, '（　　　）') : `${w.jp}`;
  const options = pickDistractors(w.w, (x) => {
    const rw = x.words?.[Math.floor(Math.random() * (x.words?.length || 1))];
    return rw?.w;
  });
  return {
    item,
    kanjiObj: c,
    wordObj: w,
    skillLabel: SKILL_META.context.label,
    prompt: 'Chọn từ phù hợp điền vào chỗ trống:',
    stemSentence: blankSentence,
    stemSub: w.vn,
    hint: `Nghĩa từ cần điền: ${w.vi} (${w.kana})`,
    answer: w.w,
    options,
    explanation: `${w.w} (${w.kana}) = ${w.vi}. Câu hoàn chỉnh: ${w.jp}`,
  };
}

export function formatRelativeDue(dueAt, now = Date.now()) {
  if (!dueAt) return 'Chưa có lịch';
  const diff = dueAt - now;
  if (diff <= 0) return 'Đến hạn ngay';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `Sau ${mins} phút`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `Sau ${hrs} giờ`;
  const days = Math.round(diff / DAY_MS);
  return `Sau ${days} ngày`;
}

// ---- Backup Export / Import ----
export function exportBackupJson(state) {
  const payload = {
    app: 'KanjiBloom-JPD',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kanji-bloom-backup-${getDateKey()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseAndValidateBackup(jsonText) {
  const parsed = JSON.parse(jsonText);
  const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!data || typeof data !== 'object' || (!data.learned && !data.srs && !data.settings)) {
    throw new Error('File sao lưu không đúng định dạng Kanji Bloom.');
  }
  const base = createInitialState();
  return {
    ...base,
    ...data,
    settings: { ...base.settings, ...(data.settings || {}) },
    activeGroupIdx: { ...base.activeGroupIdx, ...(data.activeGroupIdx || {}) },
  };
}

/**
 * Build typing questions for "Gõ để nhớ":
 * - Single kanji mode: 1 Hán Việt + 4 focus word readings = 5 questions
 * - Group mode: 10 Hán Việt + 10 word readings = 20 questions
 */
export function buildRecallItems(kanjiList, state) {
  if (!kanjiList || !kanjiList.length) return [];
  if (kanjiList.length === 1) {
    const c = kanjiList[0];
    const qs = [
      {
        id: `${c.k}:hv`,
        kind: 'hv',
        kanjiObj: c,
        srsItem: { key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null },
        prompt: 'Gõ âm Hán Việt của chữ Kanji này:',
        answer: c.hv,
        altAnswers: (c.rawHan || []).filter(Boolean),
        hint: `Nghĩa: ${c.vi} · Bắt đầu bằng "${c.hv.slice(0, 1)}..."`,
      },
    ];
    (c.words || []).forEach((w, wi) => {
      qs.push({
        id: `${c.k}:reading:${wi}`,
        kind: 'reading',
        kanjiObj: c,
        wordObj: w,
        srsItem: { key: makeSrsKey(c.k, 'reading', wi), k: c.k, skill: 'reading', wordIdx: wi },
        prompt: 'Gõ cách đọc (Hiragana hoặc Romaji) của từ sau:',
        answer: w.kana,
        romaji: hiraganaToRomaji(w.kana),
        hint: `Nghĩa: ${w.vi} · Bắt đầu bằng "${w.kana.slice(0, 1)}" (${hiraganaToRomaji(w.kana).slice(0, 2)}...)`,
      });
    });
    return qs;
  }

  const qs = [];
  kanjiList.forEach((c) => {
    qs.push({
      id: `${c.k}:hv`,
      kind: 'hv',
      kanjiObj: c,
      srsItem: { key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null },
      prompt: 'Gõ âm Hán Việt của chữ Kanji này:',
      answer: c.hv,
      altAnswers: (c.rawHan || []).filter(Boolean),
      hint: `Nghĩa: ${c.vi} · Bắt đầu bằng "${c.hv.slice(0, 1)}..."`,
    });
  });
  kanjiList.forEach((c) => {
    const words = c.words || [];
    if (!words.length) return;
    let bestWi = 0;
    let earliestDue = Infinity;
    words.forEach((_, wi) => {
      const rec = state?.srs?.[makeSrsKey(c.k, 'reading', wi)];
      const due = rec?.dueAt ?? 0;
      if (due < earliestDue) {
        earliestDue = due;
        bestWi = wi;
      }
    });
    const w = words[bestWi];
    qs.push({
      id: `${c.k}:reading:${bestWi}`,
      kind: 'reading',
      kanjiObj: c,
      wordObj: w,
      srsItem: { key: makeSrsKey(c.k, 'reading', bestWi), k: c.k, skill: 'reading', wordIdx: bestWi },
      prompt: 'Gõ cách đọc (Hiragana hoặc Romaji) của từ sau:',
      answer: w.kana,
      romaji: hiraganaToRomaji(w.kana),
      hint: `Nghĩa: ${w.vi} · Bắt đầu bằng "${w.kana.slice(0, 1)}" (${hiraganaToRomaji(w.kana).slice(0, 2)}...)`,
    });
  });
  return qs;
}
