import React, { useMemo, useState, useEffect } from 'react';
import { X, Layers, Bot, Sparkles, KeyRound, Languages, FolderOpen, ArrowLeft, LogOut, ShieldCheck, User } from 'lucide-react';
import {
  getLevelData,
  getLessonNumbers,
  getLessonRangeLabel,
  getCachedLevelVocabulary,
  loadLevelVocabulary,
  getCachedLevelKanji,
  loadLevelKanji,
} from '../data/levelRegistry';
import { getUserStorageKey } from '../utils/auth';
import { getDeletedVocabIds } from '../utils/aiClient';

export default function GeneralDrawer({
  isOpen,
  onClose,
  activeTab,
  level = 'N5',
  currentUser,
  onLogout,
  onSwitchToN5,
  onOpenAiSettings,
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
    try {
      const saved = localStorage.getItem(getUserStorageKey(levelData.storageKeys.vocabStatus, username));
      const statusMap = saved ? JSON.parse(saved) : {};
      const activeIds = new Set(activeVocab.map((v) => v.id));
      let mastered = 0;
      let review = 0;
      Object.entries(statusMap).forEach(([id, st]) => {
        if (!activeIds.has(Number(id)) && !activeIds.has(id)) return;
        if (st === 'mastered') mastered++;
        else if (st === 'review') review++;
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
  }, [activeVocab, levelData.storageKeys.vocabStatus, username]);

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

  const kanjiStats = useMemo(() => {
    try {
      const kbRaw = localStorage.getItem(getUserStorageKey('jpd_kanji_bloom_state_v1', username));
      const kbState = kbRaw ? JSON.parse(kbRaw) : null;
      const learnedMap = kbState?.learned && typeof kbState.learned === 'object' ? kbState.learned : {};
      const srsMap = kbState?.srs && typeof kbState.srs === 'object' ? kbState.srs : {};

      const legacyRaw = localStorage.getItem(getUserStorageKey(levelData.storageKeys.kanjiStatus, username));
      const legacyMap = legacyRaw ? JSON.parse(legacyRaw) : {};

      // Chỉ mục O(S) 1 lần thay vì quét O(K * S) bên trong vòng lặp Kanji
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

  const pctVocab = vocabStats.total > 0 ? Math.round((vocabStats.mastered / vocabStats.total) * 100) : 0;
  const pctKanji = kanjiStats.total > 0 ? Math.round((kanjiStats.mastered / kanjiStats.total) * 100) : 0;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-40 transition-opacity animate-fadeIn"
      />

      <aside className="fixed top-0 bottom-0 left-0 z-50 w-84 sm:w-92 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-r border-slate-200/80 dark:border-slate-800 shadow-2xl flex flex-col animate-slideIn">
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {activeTab === 'vocabulary' ? (
              <>
                <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-950/70 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <h2 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                  Từ vựng {level} ({vocabRangeLabel})
                </h2>
              </>
            ) : activeTab === 'kanji' ? (
              <>
                <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Languages className="w-4 h-4" />
                </div>
                <h2 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                  Tiến độ Kanji {level}
                </h2>
              </>
            ) : (
              <>
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Bot className="w-4 h-4" />
                </div>
                <h2 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                  Trợ lý AI JPD
                </h2>
              </>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-4 space-y-4">
          {currentUser && (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  {currentUser.role === 'admin' ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {currentUser.username}
                    </span>
                    {currentUser.role === 'admin' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-600 text-white font-black uppercase">
                        Admin
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Đang lưu tiến độ riêng theo tài khoản
                  </p>
                </div>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-bold shrink-0 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Thoát</span>
                </button>
              )}
            </div>
          )}

          {isTabDataLoading && (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              <div className="w-6 h-6 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <span>Đang tải thống kê {level}...</span>
            </div>
          )}

          {!isTabDataLoading && activeTab === 'vocabulary' &&
            (vocabStats.total === 0 ? (
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
                <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Chưa có từ vựng cho {level}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                  {levelData.filePaths.vocabulary}
                </p>
                {onSwitchToN5 && (
                  <button
                    onClick={() => {
                      onSwitchToN5();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Về N5</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="p-3.5 bg-violet-50/75 dark:bg-violet-950/35 border border-violet-100 dark:border-violet-800/50 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-violet-900 dark:text-violet-200">
                    <span>Tiến độ học thuộc ({level})</span>
                    <span className="font-bold text-violet-700 dark:text-violet-300">{pctVocab}%</span>
                  </div>
                  <div className="w-full bg-violet-200/60 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden flex">
                    <div
                      style={{ width: `${(vocabStats.mastered / vocabStats.total) * 100}%` }}
                      className="bg-emerald-500 h-full transition-all duration-300"
                    />
                    <div
                      style={{ width: `${(vocabStats.review / vocabStats.total) * 100}%` }}
                      className="bg-amber-400 h-full transition-all duration-300"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                    <span>
                      Đã thuộc: <b className="text-emerald-600 dark:text-emerald-400">{vocabStats.mastered}</b>
                    </span>
                    <span>
                      Cần ôn: <b className="text-amber-600 dark:text-amber-400">{vocabStats.review}</b>
                    </span>
                    <span>
                      Tổng từ: <b className="text-slate-800 dark:text-slate-200">{vocabStats.total}</b>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-1">
                    Phân bố từ vựng theo bài
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {vocabLessons.map((lesson) => (
                      <div
                        key={lesson}
                        className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70"
                      >
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Bài {lesson}
                        </span>
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          {lessonCounts[lesson] || 0} từ
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Phím tắt Flashcard</span>
                  </p>
                  <div className="text-[11px] space-y-1.5 text-slate-500 dark:text-slate-400">
                    <div>
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded">
                        Space
                      </kbd>{' '}
                      Lật mặt trước / sau
                    </div>
                    <div>
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded">
                        ←
                      </kbd>{' '}
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded">
                        →
                      </kbd>{' '}
                      Chuyển từ trước / sau
                    </div>
                    <div>
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded">
                        S
                      </kbd>{' '}
                      Nghe phát âm tiếng Nhật
                    </div>
                    <div>
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded">
                        F
                      </kbd>{' '}
                      Ẩn / hiện chữ Hiragana (chỉ xem Hán)
                    </div>
                  </div>
                </div>
              </>
            ))}

          {!isTabDataLoading && activeTab === 'kanji' &&
            (kanjiStats.total === 0 ? (
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
                <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Chưa có Kanji cho {level}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                  {levelData.filePaths.kanji}
                </p>
                {onSwitchToN5 && (
                  <button
                    onClick={() => {
                      onSwitchToN5();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Về N5</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="p-3.5 bg-amber-50/75 dark:bg-amber-950/35 border border-amber-100 dark:border-amber-800/50 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <span>Tiến độ Kanji JLPT {level}</span>
                    <span className="font-bold text-amber-700 dark:text-amber-300">{pctKanji}%</span>
                  </div>
                  <div className="w-full bg-amber-200/60 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden flex">
                    <div
                      style={{ width: `${(kanjiStats.mastered / kanjiStats.total) * 100}%` }}
                      className="bg-emerald-500 h-full transition-all duration-300"
                    />
                    <div
                      style={{ width: `${(kanjiStats.review / kanjiStats.total) * 100}%` }}
                      className="bg-amber-400 h-full transition-all duration-300"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                    <span>
                      Đã thuộc: <b className="text-emerald-600 dark:text-emerald-400">{kanjiStats.mastered}</b>
                    </span>
                    <span>
                      Cần ôn: <b className="text-amber-600 dark:text-amber-400">{kanjiStats.review}</b>
                    </span>
                    <span>
                      Tổng: <b className="text-slate-800 dark:text-slate-200">{kanjiStats.total}</b>
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-1">
                    {kanjiTopics.length} chủ đề Kanji {level}
                  </h3>
                  <div className="space-y-1.5 text-xs">
                    {kanjiTopics.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 gap-2"
                      >
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {t.id} {t.name}
                        </span>
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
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
              <div className="p-4 bg-indigo-50/75 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-800/60 rounded-2xl space-y-2">
                <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-bold text-xs">
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Cơ chế ưu tiên 2 tầng</span>
                </div>
                <p className="text-xs text-indigo-800 dark:text-indigo-200/90 leading-relaxed">
                  <b>Tầng 1:</b> Tự động tra cứu trong kho từ vựng &amp; Kanji giáo trình N5 có sẵn (miễn phí, 0ms).
                </p>
                <p className="text-xs text-indigo-800 dark:text-indigo-200/90 leading-relaxed">
                  <b>Tầng 2:</b> Nếu từ hoặc câu nằm ngoài giáo trình, AI sẽ phân tích Furigana, dịch nghĩa và bóc tách Kanji chi tiết.
                </p>
              </div>

              {onOpenAiSettings && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenAiSettings();
                  }}
                  className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-colors shadow-xs"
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
