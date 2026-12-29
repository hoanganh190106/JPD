import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  ChevronLeft,
  Bookmark,
  PenTool,
  StickyNote,
  Volume2,
  CheckCircle2,
  Eye,
  CalendarClock,
  MessageSquare,
} from 'lucide-react';
import {
  MASTERY_TIERS,
  getKanjiMasteryTier,
  makeSrsKey,
  buildSrsQuestion,
  shuffleArr,
} from './kanjiBloomStore';
import { RubySentence } from './SakuraArt';

/**
 * Exact Kanji Bloom "Học Kanji" View:
 * - Mode A: Lộ trình học (Matches User Screenshot #1: N5/N4/N3 + N3 sub-tabs Học mới 342 / Học bù 28 / Xem đủ 370,
 *   active group card with progress bar, Học nhóm này, 2-col kanji tiles, 4 group actions, Chọn nhóm grid)
 * - Mode B: Study Card (Matches User Screenshot #2: top bar < Lộ trình / N5 · Chữ X/Y / Cài đặt học / Kiểm tra,
 *   10-kanji horizontal strip, 2-col study card 1fr 1.36fr, Luyện viết / Thứ tự nét / Gõ để nhớ / Ghi chú,
 *   4 từ trọng tâm with Học/Tự nhớ toggle, Furigana & Nghĩa câu checkboxes, inline kanji lookup, Lưu ý khi dùng)
 */
export default function KanjiLearnView({
  state,
  dataset,
  activeLevel, // 5 | 4 | 3
  onChangeLevel,
  studyTarget, // null (roadmap) OR { k, listKey, groupIdx, isSession }
  onOpenStudy,
  onCloseStudy,
  onSelectGroupIdx,
  onMarkLearned,
  onToggleSaveKanji,
  onToggleSaveWord,
  onUpdateDisplaySettings,
  onOpenSettings,
  onOpenWriting,
  onOpenRecall,
  onOpenGroupQuiz,
  onOpenSchedule,
  onOpenNote,
  onOpenQuickPreview,
  onOpenFeedback,
  onStartGroupExam,
  onStartGroupReview,
  speech,
}) {
  const [n3SubTab, setN3SubTab] = useState('new'); // 'new' (342) | 'bu' (28) | 'all' (370)
  const [wordMode, setWordMode] = useState('learn'); // 'learn' ('Học') | 'recall' ('Tự nhớ')
  const [revealedWords, setRevealedWords] = useState({}); // { wordIdx: true } in Tự nhớ mode

  const listKey = activeLevel === 3 ? (n3SubTab === 'bu' ? '3_bu' : n3SubTab === 'all' ? '3_all' : 3) : activeLevel;

  const currentList = useMemo(() => {
    if (activeLevel === 5) return dataset.byLevel[5];
    if (activeLevel === 4) return dataset.byLevel[4];
    if (n3SubTab === 'bu') return dataset.n3Overlap;
    if (n3SubTab === 'all') return dataset.n3All;
    return dataset.byLevel[3];
  }, [activeLevel, n3SubTab, dataset]);

  const groups = useMemo(() => {
    const out = [];
    for (let i = 0; i < currentList.length; i += 10) {
      out.push(currentList.slice(i, i + 10));
    }
    return out;
  }, [currentList]);

  const activeGroupIdx = Math.min(
    Math.max(0, state.activeGroupIdx?.[listKey] || 0),
    Math.max(0, groups.length - 1)
  );
  const activeGroup = groups[activeGroupIdx] || [];

  const handleLaunchGroupQuiz = (grp, label) => {
    const qs = [];
    grp.forEach((c) => {
      const q1 = buildSrsQuestion({ key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null }, dataset);
      const q2 = buildSrsQuestion({ key: makeSrsKey(c.k, 'reading', 0), k: c.k, skill: 'reading', wordIdx: 0 }, dataset);
      if (q1) qs.push(q1);
      if (q2) qs.push(q2);
    });
    onOpenGroupQuiz(shuffleArr(qs), label);
  };

  // ==================== STUDY CARD VIEW (Screenshot #2) ====================
  if (studyTarget && dataset.byKanji[studyTarget.k]) {
    const c = dataset.byKanji[studyTarget.k];
    // Find which group contains c (or fallback to current activeGroup)
    let studyList = currentList;
    let gIdx = groups.findIndex((g) => g.some((item) => item.k === c.k));
    if (gIdx === -1) {
      // Kanji from another level
      studyList = dataset.byLevel[c.lv] || dataset.chars;
      const altGroups = [];
      for (let i = 0; i < studyList.length; i += 10) altGroups.push(studyList.slice(i, i + 10));
      gIdx = Math.max(0, altGroups.findIndex((g) => g.some((item) => item.k === c.k)));
      var stripGroup = altGroups[gIdx] || [c];
    } else {
      var stripGroup = groups[gIdx];
    }

    const posInAll = studyList.findIndex((item) => item.k === c.k);
    const posInGroup = stripGroup.findIndex((item) => item.k === c.k);
    const isSaved = state.savedKanji.includes(c.k);
    const isLearned = Boolean(state.learned[c.k]);
    const tierId = getKanjiMasteryTier(c.k, state);
    const tier = MASTERY_TIERS.find((t) => t.id === tierId) || MASTERY_TIERS[0];
    const rubySentArr = dataset.ruby?.[c.k] || [];
    const personalNote = state.notes?.[c.k] || '';
    const otherKanjiObj = c.other ? dataset.byKanji[c.other] : null;
    const relatedObjs = Array.from(c.related || '')
      .map((rk) => dataset.byKanji[rk])
      .filter((x) => x && x.k !== c.k);

    const handleSelectChar = (nextK) => {
      setRevealedWords({});
      onOpenStudy({ ...studyTarget, k: nextK });
    };

    const handleFinishAndNext = () => {
      onMarkLearned(c.k);
      if (posInGroup >= 0 && posInGroup + 1 < stripGroup.length) {
        handleSelectChar(stripGroup[posInGroup + 1].k);
      }
    };

    // Render word with target kanji highlighted coral and OTHER kanji clickable for quick preview
    const renderWordInteractive = (wordStr) =>
      Array.from(wordStr).map((ch, idx) => {
        if (ch === c.k) {
          return (
            <span key={idx} className="kb-hl">
              {ch}
            </span>
          );
        }
        if (dataset.byKanji[ch]) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onOpenQuickPreview(ch)}
              className="kb-inline-k"
              title={`Tra chữ ${ch} (${dataset.byKanji[ch].hv})`}
            >
              {ch}
            </button>
          );
        }
        return <React.Fragment key={idx}>{ch}</React.Fragment>;
      });

    return (
      <div className="space-y-4 animate-fadeIn">
        {/* Session Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCloseStudy}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--kb-text)] hover:text-[var(--kb-green)]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Lộ trình</span>
            </button>
            <span className="text-sm text-[var(--kb-muted)]">
              N{c.lv} · Chữ {studyTarget.isSession ? `${posInGroup + 1}/${stripGroup.length}` : `${posInAll + 1}/${studyList.length}`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="kb-btn-outline px-3.5 py-1.5 text-sm"
            >
              Cài đặt học
            </button>
            {studyTarget.isSession ? (
              <button
                type="button"
                onClick={onCloseStudy}
                className="kb-btn-outline px-3.5 py-1.5 text-sm"
              >
                Tạm nghỉ
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLaunchGroupQuiz(stripGroup, `Kiểm tra · Nhóm ${gIdx + 1}`)}
                className="kb-btn-outline px-3.5 py-1.5 text-sm"
              >
                Kiểm tra
              </button>
            )}
          </div>
        </div>

        {/* Top Horizontal 10-Kanji Strip (.pick) */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {stripGroup.map((item) => {
            const active = item.k === c.k;
            const done = Boolean(state.learned[item.k]);
            return (
              <button
                key={item.k}
                type="button"
                onClick={() => handleSelectChar(item.k)}
                className={`relative h-12 sm:h-13 rounded-[13px] kb-kanji-font text-[24px] sm:text-[26px] border transition-all flex items-center justify-center ${
                  active
                    ? 'bg-[#285c48] text-white border-[#285c48] shadow-md'
                    : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
                }`}
              >
                <span>{item.k}</span>
                {done && <span className="kb-dot absolute top-1.5 right-1.5" title="Đã học" />}
              </button>
            );
          })}
        </div>

        {/* Main 2-Column Study Layout (1fr 1.36fr) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.36fr] gap-5 items-start">
          {/* LEFT CARD: Kanji Detail */}
          <div className="kb-card p-5 sm:p-6 space-y-4">
            {/* Level Badge + Topic + Bookmark */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
                  N{c.lv}
                </span>
                <span className="text-sm text-[var(--kb-muted)]">{c.topic}</span>
              </div>
              <button
                type="button"
                onClick={() => onToggleSaveKanji(c.k)}
                className="w-9 h-9 rounded-full border border-[var(--kb-border)] flex items-center justify-center hover:bg-[var(--kb-green-soft)] transition-colors"
                title={isSaved ? 'Bỏ lưu chữ này' : 'Lưu chữ vào Sổ tay'}
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? 'fill-[#cf6d62] text-[#cf6d62]' : 'text-[var(--kb-muted)]'}`}
                />
              </button>
            </div>

            {/* Hero Kanji Box + Hán Việt + Readings */}
            <div className="flex items-start gap-5 pt-1">
              <div className="kb-crosshair w-[124px] h-[124px] sm:w-[136px] sm:h-[136px] shrink-0 flex items-center justify-center">
                <span className="kb-kanji-font text-[82px] sm:text-[94px] leading-none text-[var(--kb-text)] select-all">
                  {c.k}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="kb-serif text-3xl font-bold text-[var(--kb-text)] leading-tight">
                  {c.hv}
                </h2>
                <p className="text-base text-[var(--kb-muted)] mt-1">{c.vi}</p>
                <p className="text-xs text-[var(--kb-subtle)] mt-2">
                  Bộ <span className="kb-jp-sans font-semibold">{c.rad}</span> · {c.strokes} nét
                </p>

                <div className="mt-3 space-y-1.5 text-sm">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-xs font-bold text-[var(--kb-coral)] w-7 shrink-0">On</span>
                    <span className="kb-jp-sans font-medium text-[var(--kb-text)]">
                      {c.focusOn || (c.on || []).join('・') || '—'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-xs font-bold text-[var(--kb-coral)] w-7 shrink-0">Kun</span>
                    <span className="kb-jp-sans font-medium text-[var(--kb-text)]">
                      {c.focusKun || (c.kun || []).join('・') || '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Interactive Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => onOpenWriting(c.k, false)}
                className="kb-btn-outline px-3.5 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <PenTool className="w-4 h-4" />
                <span>Luyện viết</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWriting(c.k, true)}
                className="kb-btn-outline px-3.5 py-2 text-sm"
              >
                Thứ tự nét
              </button>
              <button
                type="button"
                onClick={() => onOpenRecall([c], `Gõ để nhớ · ${c.k} ${c.hv}`)}
                className="kb-btn-primary px-4 py-2 text-sm"
              >
                Gõ để nhớ
              </button>
              <button
                type="button"
                onClick={() => onOpenNote(c.k)}
                className="kb-btn-outline px-3 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <StickyNote className="w-4 h-4" />
                <span>Ghi chú</span>
              </button>
            </div>

            {/* Personal Note preview if present */}
            {personalNote && (
              <div className="p-3 rounded-xl bg-[var(--kb-warn-bg)] border border-amber-300/60 text-xs text-[var(--kb-text)]">
                <span className="font-bold text-[var(--kb-warn-text)]">Ghi chú của bạn: </span>
                {personalNote}
              </div>
            )}

            {/* Gợi nhớ callout (#fff3e8) */}
            <div
              className="p-4 rounded-2xl text-sm leading-relaxed"
              style={{ background: 'var(--kb-hint-bg)' }}
            >
              <div className="font-bold text-[var(--kb-hint-text)] mb-1">
                Gợi nhớ · <span className="kb-jp-sans">{c.parts}</span>
              </div>
              <p className="text-[var(--kb-text)]">{c.story}</p>
            </div>

            {/* SRS Mastery Row + Lịch ôn chữ */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)]">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--kb-muted)]">Trạng thái:</span>
                <span
                  className="font-bold px-2 py-0.5 rounded-md"
                  style={{ backgroundColor: tier.bg, color: tier.color }}
                >
                  {tier.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenSchedule(c.k)}
                className="text-xs font-semibold text-[var(--kb-green)] hover:underline inline-flex items-center gap-1"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Lịch ôn chữ {c.k}</span>
              </button>
            </div>

            {/* Collapsible: Dễ nhầm với */}
            {c.diff && (
              <details open className="rounded-xl border border-[var(--kb-border)] p-3.5 text-sm">
                <summary className="font-bold text-[var(--kb-text)] cursor-pointer select-none">
                  Dễ nhầm với <span className="kb-kanji-font">{c.other}</span>
                </summary>
                <p className="text-xs text-[var(--kb-muted)] mt-2 leading-relaxed">{c.diff}</p>
                {otherKanjiObj && (
                  <button
                    type="button"
                    onClick={() => handleSelectChar(otherKanjiObj.k)}
                    className="mt-2.5 kb-btn-outline px-3 py-1 text-xs inline-flex items-center gap-1.5"
                  >
                    <span className="kb-kanji-font text-base">{otherKanjiObj.k}</span>
                    <span>· {otherKanjiObj.hv}</span>
                  </button>
                )}
              </details>
            )}

            {/* Collapsible: Chữ liên quan và cách đọc khác */}
            <details className="rounded-xl border border-[var(--kb-border)] p-3.5 text-sm">
              <summary className="font-bold text-[var(--kb-text)] cursor-pointer select-none">
                Chữ liên quan và cách đọc khác
              </summary>
              <div className="mt-2.5 space-y-2.5 text-xs">
                {relatedObjs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {relatedObjs.map((rc) => (
                      <button
                        key={rc.k}
                        type="button"
                        onClick={() => handleSelectChar(rc.k)}
                        className="kb-btn-outline px-2.5 py-1 text-xs inline-flex items-center gap-1"
                      >
                        <span className="kb-kanji-font text-sm">{rc.k}</span>
                        <span>· {rc.hv}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="text-[var(--kb-muted)] space-y-1">
                  <div>
                    <b>Tất cả On (KANJIDIC2):</b>{' '}
                    <span className="kb-jp-sans">{(c.on || []).join('、') || '—'}</span>
                  </div>
                  <div>
                    <b>Tất cả Kun (KANJIDIC2):</b>{' '}
                    <span className="kb-jp-sans">{(c.kun || []).join('、') || '—'}</span>
                  </div>
                </div>
              </div>
            </details>

            {/* Footer row */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--kb-border)]">
              <button
                type="button"
                onClick={() => onOpenFeedback(c.k)}
                className="text-xs text-[var(--kb-muted)] hover:text-[var(--kb-text)] inline-flex items-center gap-1"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Góp ý chữ này</span>
              </button>
              <button
                type="button"
                onClick={handleFinishAndNext}
                className="kb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isLearned ? 'Đã học · Chữ tiếp' : 'Xong, học tiếp'}</span>
              </button>
            </div>
          </div>

          {/* RIGHT CARD: 4 từ trọng tâm */}
          <div className="kb-card p-5 sm:p-6 space-y-4">
            {/* Header + Học / Tự nhớ toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-bold text-[var(--kb-text)]">4 từ trọng tâm</h3>
              <div className="inline-flex p-1 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border)] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setWordMode('learn');
                    setRevealedWords({});
                  }}
                  className={`px-3.5 py-1.5 rounded-lg transition-all ${
                    wordMode === 'learn'
                      ? 'bg-[var(--kb-green)] text-white shadow-2xs'
                      : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]'
                  }`}
                >
                  Học
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWordMode('recall');
                    setRevealedWords({});
                  }}
                  className={`px-3.5 py-1.5 rounded-lg transition-all ${
                    wordMode === 'recall'
                      ? 'bg-[var(--kb-green)] text-white shadow-2xs'
                      : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]'
                  }`}
                >
                  Tự nhớ
                </button>
              </div>
            </div>

            {/* Checkboxes: Furigana & Nghĩa câu */}
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[var(--kb-border)] text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[var(--kb-text)]">
                <input
                  type="checkbox"
                  checked={state.settings.showFurigana}
                  onChange={(e) => onUpdateDisplaySettings({ showFurigana: e.target.checked })}
                  className="w-4 h-4 accent-[#265a48]"
                />
                <span>Furigana</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[var(--kb-text)]">
                <input
                  type="checkbox"
                  checked={state.settings.showTranslation}
                  onChange={(e) => onUpdateDisplaySettings({ showTranslation: e.target.checked })}
                  className="w-4 h-4 accent-[#265a48]"
                />
                <span>Nghĩa câu</span>
              </label>
            </div>

            {/* 4 Focus Words List */}
            <div className="divide-y divide-[var(--kb-border)]">
              {(c.words || []).map((w, wi) => {
                const wordKey = `${c.k}::${wi}`;
                const wordSaved = state.savedWords.includes(wordKey);
                const hideDetails = wordMode === 'recall' && !revealedWords[wi];

                return (
                  <div key={wi} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="kb-jp-sans text-xl font-bold text-[var(--kb-text)]">
                          {renderWordInteractive(w.w)}
                        </span>
                        {!hideDetails && (
                          <>
                            <span className="kb-jp-sans text-sm text-[var(--kb-muted)]">{w.kana}</span>
                            <span className="text-sm font-bold text-[var(--kb-text)]">{w.vi}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {speech && (
                          <button
                            type="button"
                            onClick={() => speech.speak(w.w)}
                            className="w-8 h-8 rounded-full bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] flex items-center justify-center text-[var(--kb-muted)] hover:text-[var(--kb-green)]"
                            title="Nghe phát âm từ này"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleSaveWord(wordKey)}
                          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                            wordSaved
                              ? 'bg-[#fde7e6] text-[#cf6d62]'
                              : 'bg-[var(--kb-green-soft)] text-[var(--kb-green)] hover:opacity-85'
                          }`}
                          title={wordSaved ? `Bỏ lưu từ ${w.w}` : `Lưu từ ${w.w}`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${wordSaved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {!hideDetails && w.hv && (
                      <div className="text-xs text-[var(--kb-muted)]">Hán Việt · {w.hv}</div>
                    )}

                    {/* Example Sentence */}
                    <div className="pt-1 flex items-start justify-between gap-2">
                      <div className="text-base text-[var(--kb-text)]">
                        <RubySentence
                          sentence={w.jp}
                          rubyArr={rubySentArr[wi]}
                          targetKanji={c.k}
                          showFurigana={state.settings.showFurigana && !hideDetails}
                        />
                      </div>
                      {speech && (
                        <button
                          type="button"
                          onClick={() => speech.speak(w.jp)}
                          className="p-1.5 rounded-lg text-[var(--kb-muted)] hover:text-[var(--kb-green)] shrink-0 mt-0.5"
                          title="Nghe câu ví dụ"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {!hideDetails && state.settings.showTranslation && (
                      <p className="text-sm text-[var(--kb-muted)]">{w.vn}</p>
                    )}

                    {hideDetails && (
                      <button
                        type="button"
                        onClick={() => setRevealedWords((prev) => ({ ...prev, [wi]: true }))}
                        className="mt-1 kb-btn-outline px-3 py-1 text-xs inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem cách đọc và nghĩa</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Lưu ý khi dùng (hidden in Tự nhớ mode) */}
            {wordMode === 'learn' && c.note && (
              <div
                className="p-4 rounded-2xl text-sm"
                style={{ background: 'var(--kb-green-soft-2)' }}
              >
                <div className="font-bold text-[var(--kb-green)] mb-1">Lưu ý khi dùng</div>
                <p className="text-[var(--kb-text)] text-xs sm:text-sm leading-relaxed">{c.note}</p>
              </div>
            )}

            {/* Bottom Mark Learned Prompt */}
            <div className="pt-3 border-t border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium text-[var(--kb-muted)]">
                Đã học xong chữ <b className="kb-kanji-font text-[var(--kb-text)]">{c.k}</b>?
              </span>
              <button
                type="button"
                onClick={handleFinishAndNext}
                className="kb-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isLearned ? 'Đã học xong ✓' : 'Xong, học tiếp'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ROADMAP VIEW (Screenshot #1) ====================
  const learnedInLevel = currentList.filter((c) => state.learned[c.k]).length;
  const learnedInGroup = activeGroup.filter((c) => state.learned[c.k]).length;
  const groupPct = activeGroup.length ? Math.round((learnedInGroup / activeGroup.length) * 100) : 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Row: Lộ trình học + N5 / N4 / N3 */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="kb-serif text-3xl sm:text-4xl font-bold text-[var(--kb-text)]">
            Lộ trình học
          </h1>
          <p className="text-sm text-[var(--kb-muted)] mt-1.5">
            N{activeLevel} · {learnedInLevel}/{currentList.length} chữ đã học · Mỗi chữ có 4 từ và ví dụ Nhật–Việt.
          </p>
        </div>

        {/* Level Switcher Buttons */}
        <div className="flex items-center gap-2">
          {[5, 4, 3].map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => onChangeLevel(lv)}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
                activeLevel === lv
                  ? 'bg-[#265a48] text-white border-[#265a48] shadow-xs'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
              }`}
            >
              N{lv}
            </button>
          ))}
        </div>
      </div>

      {/* N3 Extra Sub-tabs (Học mới · 342 chữ / Học bù · 28 chữ / Xem đủ 370 chữ) */}
      {activeLevel === 3 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setN3SubTab('new')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${
                n3SubTab === 'new'
                  ? 'bg-[#265a48] text-white border-[#265a48]'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
              }`}
            >
              Học mới · {dataset.byLevel[3].length} chữ
            </button>
            <button
              type="button"
              onClick={() => setN3SubTab('bu')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${
                n3SubTab === 'bu'
                  ? 'bg-[#265a48] text-white border-[#265a48]'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
              }`}
            >
              Học bù · {dataset.n3Overlap.length} chữ
            </button>
            <button
              type="button"
              onClick={() => setN3SubTab('all')}
              className={`px-3 py-2 text-sm font-semibold transition-colors ${
                n3SubTab === 'all'
                  ? 'text-[var(--kb-green)] underline'
                  : 'text-[var(--kb-green)] hover:underline opacity-80'
              }`}
            >
              Xem đủ {dataset.n3All.length} chữ
            </button>
          </div>
          {n3SubTab === 'bu' && (
            <p className="text-sm text-[var(--kb-muted)]">
              Các chữ thuộc danh sách tham khảo N3 đã xếp ở N5 hoặc N4. Tiến độ được dùng chung.
            </p>
          )}
        </div>
      )}

      {/* Active Group Card (Matches Screenshot #1) */}
      <div className="kb-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#a34742]">
              NHÓM {activeGroupIdx + 1} / {groups.length}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--kb-text)] mt-0.5">
              {learnedInGroup} / {activeGroup.length} chữ đã học
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              const firstUnlearned = activeGroup.find((c) => !state.learned[c.k]) || activeGroup[0];
              if (firstUnlearned) {
                onOpenStudy({ k: firstUnlearned.k, listKey, groupIdx: activeGroupIdx, isSession: true });
              }
            }}
            className="kb-btn-primary px-5 py-2.5 text-sm sm:text-base"
          >
            Học nhóm này
          </button>
        </div>

        {/* Group Progress Bar */}
        <div className="h-2 rounded-full bg-[var(--kb-bg)] border border-[var(--kb-border)] overflow-hidden">
          <div
            className="h-full bg-[var(--kb-green)] transition-all duration-300"
            style={{ width: `${groupPct}%` }}
          />
        </div>

        {/* 2-Column Kanji Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeGroup.map((c) => {
            const passed = Boolean(state.learned[c.k]);
            return (
              <button
                key={c.k}
                type="button"
                onClick={() => onOpenStudy({ k: c.k, listKey, groupIdx: activeGroupIdx, isSession: false })}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all kb-card-hover ${
                  passed
                    ? 'bg-[var(--kb-green-soft)] border-[var(--kb-ok-border)]'
                    : 'bg-[var(--kb-surface)] border-[var(--kb-border)]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-14 h-14 rounded-xl flex items-center justify-center kb-kanji-font text-3xl text-[var(--kb-text)] shrink-0"
                    style={{ background: passed ? 'var(--kb-surface)' : 'var(--kb-tile-warm)' }}
                  >
                    {c.k}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-base text-[var(--kb-text)]">{c.hv}</div>
                    <div className="text-sm text-[var(--kb-muted)] truncate">{c.vi}</div>
                  </div>
                </div>
                <BookOpen className="w-4 h-4 text-[var(--kb-muted)] shrink-0 mr-1" />
              </button>
            );
          })}
        </div>

        {/* 4 Group Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--kb-border)]">
          <button
            type="button"
            onClick={() => onOpenRecall(activeGroup, `Gõ để nhớ · N${activeLevel} Nhóm ${activeGroupIdx + 1}`)}
            className="kb-btn-outline px-4 py-2 text-sm"
          >
            Gõ để nhớ
          </button>
          <button
            type="button"
            onClick={() =>
              handleLaunchGroupQuiz(activeGroup, `Kiểm tra · N${activeLevel} Nhóm ${activeGroupIdx + 1}`)
            }
            className="kb-btn-outline px-4 py-2 text-sm"
          >
            Kiểm tra · {activeGroup.length * 2} câu
          </button>
          <button
            type="button"
            onClick={() => onStartGroupExam(activeLevel, n3SubTab, activeGroupIdx)}
            className="kb-btn-outline px-4 py-2 text-sm"
          >
            Luyện thi nhóm này
          </button>
          <button
            type="button"
            onClick={() => onStartGroupReview(activeGroup, `Ôn N${activeLevel} · Nhóm ${activeGroupIdx + 1}`)}
            className="kb-btn-outline px-4 py-2 text-sm"
          >
            Ôn nhóm này
          </button>
        </div>
      </div>

      {/* Chọn nhóm (Group Selector Grid) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Chọn nhóm</h3>
          <button
            type="button"
            onClick={() => onStartGroupExam(activeLevel, n3SubTab, null)}
            className="kb-btn-outline px-3.5 py-1.5 text-xs sm:text-sm"
          >
            Luyện thi N{activeLevel}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {groups.map((grp, gi) => {
            const doneCount = grp.filter((c) => state.learned[c.k]).length;
            const isSelected = gi === activeGroupIdx;
            const isComplete = doneCount === grp.length && grp.length > 0;
            return (
              <button
                key={gi}
                type="button"
                onClick={() => onSelectGroupIdx(listKey, gi)}
                className={`p-3.5 rounded-2xl border text-left transition-all ${
                  isSelected
                    ? 'bg-[var(--kb-green-soft)] border-[#30624e] ring-1 ring-[#30624e]'
                    : isComplete
                    ? 'bg-[#f1f5e7] dark:bg-emerald-950/30 border-[var(--kb-border)]'
                    : 'bg-[var(--kb-surface)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="text-[var(--kb-text)]">Nhóm {gi + 1}</span>
                  <span className="text-[var(--kb-muted)]">
                    {doneCount}/{grp.length}
                  </span>
                </div>
                <div className="kb-kanji-font text-sm tracking-wider text-[var(--kb-muted)] truncate">
                  {grp.map((c) => c.k).join('')}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
