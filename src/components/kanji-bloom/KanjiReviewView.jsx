import React, { useState, useMemo } from 'react';
import { Clock, Layers, Play, HelpCircle, RotateCcw } from 'lucide-react';
import {
  SKILL_META,
  SKILL_IDS,
  MASTERY_TIERS,
  getAllSrsItemsForKanji,
  getKanjiMasteryTier,
  getWordsRememberedCount,
  formatRelativeDue,
  buildSrsQuestion,
  shuffleArr,
} from './kanjiBloomStore';

export default function KanjiReviewView({
  state,
  dataset,
  dueItems,
  onStartQuiz,
  onStartFlashcards,
  onOpenSchedule,
  onOpenSrsRules,
}) {
  const [preset, setPreset] = useState('all'); // 'all' | 'due' | 'weak' | 'saved' | 'confusable'
  const [lvFilter, setLvFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('all');
  const [skillFilter, setSkillFilter] = useState('all');

  const [now] = useState(() => Date.now());

  const filteredKanji = useMemo(() => {
    return dataset.chars.filter((c) => {
      if (lvFilter !== 'all' && String(c.lv) !== lvFilter) return false;
      if (topicFilter !== 'all' && c.topic !== topicFilter) return false;
      if (preset === 'saved' && !state.savedKanji.includes(c.k)) return false;
      if (preset === 'confusable' && !c.other) return false;

      const items = getAllSrsItemsForKanji(c.k);
      if (preset === 'due') {
        const hasDue = items.some((it) => {
          const rec = state.srs[it.key];
          return rec && rec.dueAt <= now;
        });
        if (!hasDue) return false;
      }
      if (preset === 'weak') {
        const hasWeak = items.some((it) => {
          const rec = state.srs[it.key];
          return rec && ((rec.wrongCount || 0) > 0 || (rec.assistedCount || 0) > 0);
        });
        if (!hasWeak) return false;
      }
      return true;
    });
  }, [dataset.chars, lvFilter, topicFilter, preset, state.savedKanji, state.srs, now]);

  const filteredSrsItems = useMemo(() => {
    const out = [];
    filteredKanji.forEach((c) => {
      const items = getAllSrsItemsForKanji(c.k);
      items.forEach((it) => {
        if (skillFilter !== 'all' && it.skill !== skillFilter) return;
        const rec = state.srs[it.key];
        if (preset === 'due' && (!rec || rec.dueAt > now)) return;
        if (preset === 'weak' && (!rec || (!(rec.wrongCount > 0) && !(rec.assistedCount > 0)))) return;
        out.push({ ...it, rec });
      });
    });
    return out;
  }, [filteredKanji, skillFilter, preset, state.srs, now]);

  const handleLaunchDueOrSample = () => {
    if (dueItems.length > 0) {
      const batch = dueItems.slice(0, 10);
      const qs = batch.map((it) => buildSrsQuestion(it, dataset)).filter(Boolean);
      onStartQuiz(qs, `Ôn tập đến hạn · ${qs.length} câu`);
    } else {
      // Sample 5 N5 items
      const sample = shuffleArr(dataset.byLevel[5]).slice(0, 5);
      const qs = sample
        .map((c, idx) =>
          buildSrsQuestion(
            { key: `${c.k}:${idx % 2 === 0 ? 'hv' : 'meaning'}`, k: c.k, skill: idx % 2 === 0 ? 'hv' : 'meaning', wordIdx: null },
            dataset
          )
        )
        .filter(Boolean);
      onStartQuiz(qs, 'Ôn thử 5 câu N5');
    }
  };

  const handleLaunchGroupQuiz = () => {
    const batch = shuffleArr(filteredSrsItems).slice(0, 10);
    const qs = batch.map((it) => buildSrsQuestion(it, dataset)).filter(Boolean);
    if (qs.length) onStartQuiz(qs, `Luyện nhóm · ${qs.length} câu`);
  };

  const handleLaunchFlashcards = () => {
    const batch = shuffleArr(filteredSrsItems).slice(0, 20);
    const cards = batch.map((it) => buildSrsQuestion(it, dataset)).filter(Boolean);
    if (cards.length) onStartFlashcards(cards);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Hero Banner (.revHero #e4f0df) */}
      <div
        className="rounded-[22px] p-6 sm:p-7 border border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-4"
        style={{ background: 'var(--kb-sage)' }}
      >
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--kb-green)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>HỆ THỐNG LẶP LẠI NGẮT QUÃNG (SRS)</span>
          </div>
          <h1 className="kb-serif text-2xl sm:text-3xl font-bold text-[var(--kb-text)] mt-1">
            {dueItems.length > 0 ? `${dueItems.length} câu đến hạn ôn tập` : 'Chưa có câu đến hạn'}
          </h1>
          <p className="text-sm text-[var(--kb-muted)] mt-1">
            {dueItems.length > 0
              ? 'Mỗi lượt tối đa 10 câu kiểm tra chủ động theo 5 kỹ năng.'
              : 'Bạn có thể thử 5 câu N5 mẫu hoặc chọn bộ lọc ôn theo nhóm bên dưới.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleLaunchDueOrSample}
            className="kb-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4" />
            <span>
              {dueItems.length > 0 ? `Ôn ${Math.min(10, dueItems.length)} câu` : 'Thử 5 câu N5'}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenSrsRules}
            className="kb-btn-outline px-4 py-2.5 text-sm inline-flex items-center gap-1.5 bg-white/75 dark:bg-black/25"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Cách tính lịch</span>
          </button>
        </div>
      </div>

      {/* Ôn theo nhóm (Filtered Review Hub) */}
      <div className="kb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Ôn theo nhóm</h2>
          <span className="text-xs text-[var(--kb-muted)]">
            Khớp <b>{filteredKanji.length}</b> chữ · <b>{filteredSrsItems.length}</b> mục kỹ năng
          </span>
        </div>

        {/* 5 Preset Pills */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'due', label: 'Đến hạn' },
            { id: 'weak', label: 'Sai hoặc cần gợi ý' },
            { id: 'saved', label: 'Đã lưu' },
            { id: 'confusable', label: 'Dễ nhầm' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
                preset === p.id
                  ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* 3 Dropdowns + Xóa lọc */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={lvFilter}
            onChange={(e) => setLvFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)]"
          >
            <option value="all">Mọi cấp độ</option>
            <option value="5">N5</option>
            <option value="4">N4</option>
            <option value="3">N3</option>
          </select>

          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)] max-w-[200px]"
          >
            <option value="all">Mọi chủ đề</option>
            {dataset.allTopics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)]"
          >
            <option value="all">Mọi kỹ năng</option>
            {SKILL_IDS.map((sid) => (
              <option key={sid} value={sid}>
                {SKILL_META[sid].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setPreset('all');
              setLvFilter('all');
              setTopicFilter('all');
              setSkillFilter('all');
            }}
            className="kb-btn-outline px-3 py-2 text-xs inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Xóa lọc</span>
          </button>
        </div>

        {/* Launch Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--kb-border)]">
          <button
            type="button"
            disabled={!filteredSrsItems.length}
            onClick={handleLaunchFlashcards}
            className="kb-btn-outline px-4 py-2 text-sm inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Layers className="w-4 h-4" />
            <span>Lật thẻ ({Math.min(20, filteredSrsItems.length)})</span>
          </button>
          <button
            type="button"
            disabled={!filteredSrsItems.length}
            onClick={handleLaunchGroupQuiz}
            className="kb-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4" />
            <span>Luyện nhóm · {Math.min(10, filteredSrsItems.length)} câu</span>
          </button>
        </div>
      </div>

      {/* Kanji Status Grid (4-col desktop, 2-col mobile) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
            Trạng thái ghi nhớ ({filteredKanji.length} chữ)
          </h3>
          <span className="text-xs text-[var(--kb-muted)]">Nhấn vào chữ để xem chi tiết 11 mục SRS</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {filteredKanji.slice(0, 60).map((c) => {
            const tierId = getKanjiMasteryTier(c.k, state, now);
            const tier = MASTERY_TIERS.find((t) => t.id === tierId) || MASTERY_TIERS[0];
            const wordsOk = getWordsRememberedCount(c.k, state);
            const items = getAllSrsItemsForKanji(c.k);
            let dueCnt = 0;
            let earliest = Infinity;
            items.forEach((it) => {
              const rec = state.srs[it.key];
              if (rec) {
                if (rec.dueAt <= now) dueCnt++;
                if (rec.dueAt < earliest) earliest = rec.dueAt;
              }
            });

            return (
              <button
                key={c.k}
                type="button"
                onClick={() => onOpenSchedule(c.k)}
                className="kb-card kb-card-hover p-3.5 text-left flex items-center gap-3"
              >
                <div className="w-12 h-12 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] flex items-center justify-center kb-kanji-font text-2xl text-[var(--kb-text)] shrink-0">
                  {c.k}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-sm text-[var(--kb-text)] truncate">{c.hv}</span>
                    <span className="text-[10px] font-bold text-[var(--kb-muted)]">N{c.lv}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: tier.bg, color: tier.color }}
                    >
                      {tier.label}
                    </span>
                    <span className="text-[10px] text-[var(--kb-muted)]">{wordsOk}/4 từ</span>
                  </div>
                  <div
                    className={`text-[10px] mt-1 truncate ${
                      dueCnt > 0 ? 'text-[#b35043] font-bold' : 'text-[var(--kb-subtle)]'
                    }`}
                  >
                    {dueCnt > 0
                      ? `${dueCnt} mục đến hạn`
                      : earliest < Infinity
                      ? formatRelativeDue(earliest, now)
                      : 'Chưa lên lịch'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        {filteredKanji.length > 60 && (
          <p className="text-xs text-center text-[var(--kb-muted)] mt-3">
            Đang hiển thị 60 / {filteredKanji.length} chữ đầu tiên. Dùng bộ lọc cấp độ/chủ đề để thu hẹp.
          </p>
        )}
      </div>
    </div>
  );
}
