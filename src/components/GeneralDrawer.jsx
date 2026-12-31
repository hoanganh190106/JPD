import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  Layers,
  Bot,
  Sparkles,
  KeyRound,
  BookOpen,
  FolderOpen,
  ArrowLeft,
  LogOut,
  ShieldCheck,
  User,
  Flame,
} from 'lucide-react';
import {
  getLevelData,
  getVocabStatusBaseKey,
  getLessonNumbers,
  getLessonRangeLabel,
  getCachedLevelVocabulary,
  loadLevelVocabulary,
  getCachedLevelKanji,
  loadLevelKanji,
} from '../data/levelRegistry';
import { getUserStorageKey } from '../utils/auth';
import { getDeletedVocabIds } from '../utils/aiClient';
import { getUnifiedStudySummary } from '../utils/studyProgress';

export default function GeneralDrawer({
  isOpen,
  onClose,
  activeTab,
  level = 'N5',
  currentUser,
  onLogout,
  onSwitchToN5,
  onOpenAiSettings,
  onOpenProgressGarden,
}) {
  const levelData = useMemo(() => getLevelData(level), [level]);
  const username = currentUser?.username;
  const [loadedVocab, setLoadedVocab] = useState(() => getCachedLevelVocabulary(level));
  const [loadedKanji, setLoadedKanji] = useState(() => getCachedLevelKanji(level));
  const vocabList = useMemo(() => loadedVocab || [], [loadedVocab]);
  const kanjiList = useMemo(() => loadedKanji || [], [loadedKanji]);
  const isTabDataLoading =
    (activeTab === 'vocabulary' && loadedVocab === null) ||
    (activeTab === 'kanji' && loadedKanji === null);

  useEffect(() => {
    let alive = true;
    if (activeTab === 'vocabulary' && loadedVocab === null) {
      loadLevelVocabulary(level)
        .then((data) => {
          if (alive) setLoadedVocab(data);
        })
        .catch(() => {
          if (alive) setLoadedVocab([]);
        });
    } else if (activeTab === 'kanji' && loadedKanji === null) {
      loadLevelKanji(level)
        .then((data) => {
          if (alive) setLoadedKanji(data);
        })
        .catch(() => {
          if (alive) setLoadedKanji([]);
        });
    }
    return () => {
      alive = false;
    };
  }, [activeTab, level, loadedVocab, loadedKanji]);

  const activeVocab = useMemo(() => {
    const deletedIds = getDeletedVocabIds(level);
    return vocabList.filter((v) => !deletedIds.has(v.id));
  }, [level, vocabList]);

  const vocabStats = useMemo(() => {
    const activeIds = new Set(activeVocab.map((v) => v.id));
    const computeDirStats = (direction) => {
      try {
        const saved = localStorage.getItem(
          getUserStorageKey(getVocabStatusBaseKey(levelData, direction), username)
        );
        const statusMap = saved ? JSON.parse(saved) : {};
        let mastered = 0;
        let review = 0;
        Object.entries(statusMap).forEach(([id, st]) => {
          if (!activeIds.has(Number(id)) && !activeIds.has(id)) return;
          if (st === 'mastered') mastered++;
          else if (st === 'review' || st === 'unsure') review++;
        });
        return {
          total: activeVocab.length,
          mastered,
          review,
          unseen: Math.max(0, activeVocab.length - mastered - review),
        };
      } catch {
        return { total: activeVocab.length, mastered: 0, review: 0, unseen: activeVocab.length };
      }
    };

    const jpVi = computeDirStats('jp-vi');
    const viJp = computeDirStats('vi-jp');
    return {
      total: activeVocab.length,
      jpVi,
      viJp,
    };
  }, [activeVocab, levelData, username]);

  const vocabLessons = useMemo(() => getLessonNumbers(activeVocab), [activeVocab]);
  const vocabRangeLabel = useMemo(() => getLessonRangeLabel(vocabLessons), [vocabLessons]);

  const lessonCounts = useMemo(() => {
    const counts = {};
    activeVocab.forEach((v) => {
      counts[v.lesson] = (counts[v.lesson] || 0) + 1;
    });
    return counts;
  }, [activeVocab]);

  const [openedAt] = useState(() => Date.now());
  const studySummary = useMemo(
    () => getUnifiedStudySummary(username, openedAt),
    [username, openedAt]
  );

  const kanjiStats = useMemo(() => {
    try {
      const kbRaw = localStorage.getItem(getUserStorageKey('jpd_kanji_bloom_state_v1', username));
      const kbState = kbRaw ? JSON.parse(kbRaw) : null;
      const learnedMap =
        kbState?.learned && typeof kbState.learned === 'object' ? kbState.learned : {};
      const srsMap = kbState?.srs && typeof kbState.srs === 'object' ? kbState.srs : {};

      const legacyRaw = localStorage.getItem(
        getUserStorageKey(levelData.storageKeys.kanjiStatus, username)
      );
      const legacyMap = legacyRaw ? JSON.parse(legacyRaw) : {};

      const dueOrWeakSet = new Set();
      Object.values(srsMap).forEach((rec) => {
        if (
          rec &&
          rec.k &&
          (rec.dueAt <= openedAt || (rec.wrongCount || 0) > 0 || (rec.assistedCount || 0) > 0)
        ) {
          dueOrWeakSet.add(rec.k);
        }
      });

      let mastered = 0;
      let review = 0;

      kanjiList.forEach((item) => {
        const ch = item.kanji || item.k;
        const hasDueOrWeakSrs = ch ? dueOrWeakSet.has(ch) : false;

        if ((ch && learnedMap[ch]) || legacyMap[item.id] === 'mastered') {
          if (hasDueOrWeakSrs) review++;
          else mastered++;
        } else if (hasDueOrWeakSrs || legacyMap[item.id] === 'review') {
          review++;
        }
      });

      return {
        total: kanjiList.length,
        mastered,
        review,
      };
    } catch {
      return { total: kanjiList.length, mastered: 0, review: 0 };
    }
  }, [kanjiList, levelData.storageKeys.kanjiStatus, username, openedAt]);

  const kanjiTopics = useMemo(() => {
    const map = {};
    kanjiList.forEach((k) => {
      if (!map[k.topic_id]) map[k.topic_id] = { id: k.topic_id, name: k.topic, count: 0 };
      map[k.topic_id].count++;
    });
    return Object.values(map).sort((a, b) => a.id.localeCompare(b.id));
  }, [kanjiList]);

  if (!isOpen) return null;

  const pctVocabJpVi =
    vocabStats.total > 0 ? Math.round((vocabStats.jpVi.mastered / vocabStats.total) * 100) : 0;
  const pctVocabViJp =
    vocabStats.total > 0 ? Math.round((vocabStats.viJp.mastered / vocabStats.total) * 100) : 0;
  const pctKanji =
    kanjiStats.total > 0
      ? Math.round(((kanjiStats.mastered + kanjiStats.review) / kanjiStats.total) * 100)
      : 0;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-xs z-40 transition-opacity animate-fadeIn"
      />

      <aside className="fixed top-0 bottom-0 left-0 z-50 w-84 sm:w-92 bg-[var(--kb-surface)] border-r border-[var(--kb-border)] shadow-2xl flex flex-col animate-slideIn">
        <div className="p-4 border-b border-[var(--kb-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center">
              {activeTab === 'vocabulary' ? (
                <Layers className="w-4 h-4" />
              ) : activeTab === 'kanji' ? (
                <BookOpen className="w-4 h-4" />
              ) : (
                <Bot className="w-4 h-4" />
              )}
            </div>
            <h2 className="jpd-serif font-bold text-[var(--kb-text)] text-base">
              {activeTab === 'vocabulary'
                ? `Từ vựng ${level} (${vocabRangeLabel})`
                : activeTab === 'kanji'
                  ? `Tiến độ Kanji ${level}`
                  : 'Trợ lý AI JPD'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-green-soft)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-4 space-y-4">
          {/* User + Unified Streak & XP Card */}
          {currentUser && (
            <div className="p-3.5 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center shrink-0">
                    {currentUser.role === 'admin' ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <User className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[var(--kb-text)] truncate">
                        {currentUser.username}
                      </span>
                      {currentUser.role === 'admin' && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--kb-green)] text-white font-black uppercase">
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[var(--kb-muted)]">
                      Lưu tiến độ riêng theo tài khoản
                    </p>
                  </div>
                </div>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="jpd-btn-outline px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 text-[var(--kb-err-text)]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Thoát</span>
                  </button>
                )}
              </div>

              <div className="pt-2.5 border-t border-[var(--kb-border)] flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[var(--kb-hint-text)]">
                  <Flame className="w-4 h-4 text-[#bc5452]" />
                  <span>Chuỗi {studySummary.streak} ngày</span>
                  <span className="text-[var(--kb-muted)] font-normal">
                    · +{studySummary.todayXp} XP hôm nay
                  </span>
                </div>
                {onOpenProgressGarden && (
                  <button
                    type="button"
                    onClick={onOpenProgressGarden}
                    className="text-[11px] font-bold text-[var(--kb-green)] hover:underline"
                  >
                    Vườn Sakura →
                  </button>
                )}
              </div>
            </div>
          )}

          {isTabDataLoading && (
            <div className="p-6 text-center text-xs text-[var(--kb-muted)]">
              <div className="w-6 h-6 border-2 border-[var(--kb-green)] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <span>Đang tải thống kê {level}...</span>
            </div>
          )}

          {!isTabDataLoading &&
            activeTab === 'vocabulary' &&
            (vocabStats.total === 0 ? (
              <div className="p-5 rounded-2xl bg-[var(--kb-tile-bg)] border border-dashed border-[var(--kb-border-strong)] text-center space-y-3">
                <FolderOpen className="w-8 h-8 text-[var(--kb-muted)] mx-auto" />
                <p className="text-xs font-bold text-[var(--kb-text)]">
                  Chưa có từ vựng cho {level}
                </p>
                {onSwitchToN5 && (
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchToN5();
                      onClose();
                    }}
                    className="jpd-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Về N5</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="p-3.5 bg-[var(--kb-green-soft)] border border-[var(--kb-border-strong)] rounded-2xl space-y-3">
                  <div className="text-xs font-bold text-[var(--kb-text)]">
                    Tiến độ học thuộc ({level}) · {vocabStats.total} từ
                  </div>

                  {/* Nhật → Việt */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--kb-text)]">
                      <span>Nhật – Việt</span>
                      <span className="font-bold text-[var(--kb-green)]">{pctVocabJpVi}%</span>
                    </div>
                    <div className="w-full bg-[var(--kb-border)] h-1.5 rounded-full overflow-hidden flex">
                      <div
                        style={{ width: `${(vocabStats.jpVi.mastered / vocabStats.total) * 100}%` }}
                        className="bg-[var(--kb-green)] h-full transition-all duration-300"
                      />
                      <div
                        style={{ width: `${(vocabStats.jpVi.review / vocabStats.total) * 100}%` }}
                        className="bg-[#d97706] h-full transition-all duration-300"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--kb-muted)]">
                      <span>
                        Đã thuộc: <b className="text-[var(--kb-green)]">{vocabStats.jpVi.mastered}</b>
                      </span>
                      <span>
                        Cần ôn: <b className="text-[var(--kb-warn-text)]">{vocabStats.jpVi.review}</b>
                      </span>
                    </div>
                  </div>

                  {/* Việt → Nhật */}
                  <div className="space-y-1 pt-2 border-t border-[var(--kb-border)]">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--kb-text)]">
                      <span>Việt – Nhật</span>
                      <span className="font-bold text-[var(--kb-warn-text)]">{pctVocabViJp}%</span>
                    </div>
                    <div className="w-full bg-[var(--kb-border)] h-1.5 rounded-full overflow-hidden flex">
                      <div
                        style={{ width: `${(vocabStats.viJp.mastered / vocabStats.total) * 100}%` }}
                        className="bg-[var(--kb-green)] h-full transition-all duration-300"
                      />
                      <div
                        style={{ width: `${(vocabStats.viJp.review / vocabStats.total) * 100}%` }}
                        className="bg-[#d97706] h-full transition-all duration-300"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--kb-muted)]">
                      <span>
                        Đã thuộc: <b className="text-[var(--kb-green)]">{vocabStats.viJp.mastered}</b>
                      </span>
                      <span>
                        Cần ôn: <b className="text-[var(--kb-warn-text)]">{vocabStats.viJp.review}</b>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-[var(--kb-muted)] uppercase tracking-wider px-1">
                    Phân bố từ vựng theo bài
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {vocabLessons.map((lesson) => (
                      <div
                        key={lesson}
                        className="flex items-center justify-between p-2 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)]"
                      >
                        <span className="font-semibold text-[var(--kb-text)]">Bài {lesson}</span>
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--kb-surface)] border border-[var(--kb-border)] text-[var(--kb-muted)]">
                          {lessonCounts[lesson] || 0} từ
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ))}

          {!isTabDataLoading &&
            activeTab === 'kanji' &&
            (kanjiStats.total === 0 ? (
              <div className="p-5 rounded-2xl bg-[var(--kb-tile-bg)] border border-dashed border-[var(--kb-border-strong)] text-center space-y-3">
                <FolderOpen className="w-8 h-8 text-[var(--kb-muted)] mx-auto" />
                <p className="text-xs font-bold text-[var(--kb-text)]">
                  Chưa có Kanji cho {level}
                </p>
              </div>
            ) : (
              <>
                <div className="p-3.5 bg-[var(--kb-green-soft)] border border-[var(--kb-border-strong)] rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--kb-text)]">
                    <span>Đã học Kanji {level}</span>
                    <span className="font-bold text-[var(--kb-green)]">{pctKanji}%</span>
                  </div>
                  <div className="w-full bg-[var(--kb-border)] h-2 rounded-full overflow-hidden flex">
                    <div
                      style={{ width: `${(kanjiStats.mastered / kanjiStats.total) * 100}%` }}
                      className="bg-[var(--kb-green)] h-full transition-all duration-300"
                    />
                    <div
                      style={{ width: `${(kanjiStats.review / kanjiStats.total) * 100}%` }}
                      className="bg-[#bc5452] h-full transition-all duration-300"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--kb-muted)] pt-1">
                    <span>
                      Vững: <b className="text-[var(--kb-green)]">{kanjiStats.mastered}</b>
                    </span>
                    <span>
                      Đến hạn/Ôn: <b className="text-[#bc5452]">{kanjiStats.review}</b>
                    </span>
                    <span>
                      Tổng: <b className="text-[var(--kb-text)]">{kanjiStats.total}</b>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-[var(--kb-muted)] uppercase tracking-wider px-1">
                    {kanjiTopics.length} chủ đề Kanji {level}
                  </h3>
                  <div className="space-y-1.5 text-xs">
                    {kanjiTopics.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between p-2 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] gap-2"
                      >
                        <span className="font-semibold text-[var(--kb-text)] truncate">
                          {t.id} {t.name}
                        </span>
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--kb-surface)] border border-[var(--kb-border)] text-[var(--kb-muted)] shrink-0">
                          {t.count} chữ
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ))}

          {activeTab === 'ai-lookup' && (
            <>
              <div className="p-4 bg-[var(--kb-green-soft)] border border-[var(--kb-border-strong)] rounded-2xl space-y-2">
                <div className="flex items-center gap-2 text-[var(--kb-green)] font-bold text-xs">
                  <Sparkles className="w-4 h-4 text-[#bc5452]" />
                  <span>Cơ chế ưu tiên 2 tầng</span>
                </div>
                <p className="text-xs text-[var(--kb-text)] leading-relaxed">
                  <b>Tầng 1:</b> Tra cứu tức thì trong kho từ vựng &amp; Kanji giáo trình có sẵn (0ms, miễn phí).
                </p>
                <p className="text-xs text-[var(--kb-text)] leading-relaxed">
                  <b>Tầng 2:</b> Câu/từ ngoài giáo trình sẽ được AI gắn Furigana, dịch tự nhiên và bóc tách từ mới.
                </p>
              </div>

              {onOpenAiSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAiSettings();
                  }}
                  className="w-full jpd-btn-primary p-3 text-xs flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Cài đặt API Key (Gemini / DeepSeek)</span>
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}
