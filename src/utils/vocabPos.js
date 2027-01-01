export const POS_SCOPES = [
  { key: 'noun', pos: 'noun', label: 'Danh từ', fullLabel: 'Tổng hợp Danh từ' },
  { key: 'adj', pos: 'adj', label: 'Tính từ', fullLabel: 'Tổng hợp Tính từ' },
  { key: 'verb', pos: 'verb', label: 'Động từ', fullLabel: 'Tổng hợp Động từ' },
];

const POS_SCOPE_MAP = new Map(POS_SCOPES.map((item) => [item.key, item]));

export function isPosScope(lessonKey) {
  return POS_SCOPE_MAP.has(String(lessonKey || ''));
}

export function getPosScopeMeta(lessonKey) {
  return POS_SCOPE_MAP.get(String(lessonKey || '')) || null;
}

const VALID_POS = new Set(['noun', 'adj', 'verb', 'other']);

/**
 * Returns normalized part-of-speech for a vocabulary item:
 * 'noun' | 'adj' | 'verb' | 'other'.
 * Uses pre-verified `word.pos` when available, with a safe heuristic fallback
 * for user-added custom vocabulary items.
 */
export function inferWordPos(word) {
  if (!word || typeof word !== 'object') return 'other';
  if (VALID_POS.has(word.pos)) return word.pos;

  const jp = String(word.word_jp || '').trim();
  if (!jp) return 'other';

  if (
    jp.endsWith('。') ||
    jp.endsWith('？') ||
    jp.endsWith('?') ||
    jp.endsWith('…') ||
    jp.startsWith('～') ||
    jp.startsWith('〜')
  ) {
    return 'other';
  }

  if (
    jp.includes('ます［') ||
    jp.includes('ます[') ||
    /(・?する|[（(]する[）)])$/.test(jp)
  ) {
    return 'verb';
  }

  if (/[（(]な[）)]/.test(jp)) {
    return 'adj';
  }

  const base = jp
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[［[][^］\]]*[］\]]/g, '')
    .trim();

  if (base.endsWith('い') && !/[\u30a0-\u30ff]$/.test(base)) {
    return 'adj';
  }

  if (/[\u4e00-\u9fff々][ぁ-ん]+[うくぐすつぬぶむる]$/.test(base)) {
    return 'verb';
  }

  return 'noun';
}
