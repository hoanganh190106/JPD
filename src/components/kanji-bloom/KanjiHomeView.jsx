import React from 'react';
import {
  Flame,
  Zap,
  Flower2,
  Pencil,
  Check,
  PenTool,
  Puzzle,
  Search,
  Layers,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { computeMetrics } from './kanjiBloomStore';
import { HeroCatSakuraArt, SakuraGardenTree } from './SakuraArt';

const LEVEL_SUBTITLES = {
  5: 'JLPT N5 · NỀN TẢNG',
  4: 'JLPT N4 · SƠ TRUNG CẤP',
  3: 'JLPT N3 · TRUNG CẤP',
};

export default function KanjiHomeView({
  state,
  dataset,
  dueItems,
  onNavigate,
  onOpenStudyKanji,
  onStartDueReview,
  onOpenSettings,
  onOpenXpRules,
  onOpenProgress,
  onOpenWriting,
  onLaunchQuickGame,
  onOpenFlashcards,
}) {
  const metrics = computeMetrics(state, dataset);
  const lv = state.settings.level || 5;
  const levelList = dataset.byLevel[lv] || dataset.byLevel[5];

  // Pick today's target kanji (first `dailyGoal` unlearned in current level, or first N if all learned)
  const unlearned = levelList.filter((c) => !state.learned[c.k]);
  const todayKanji = (unlearned.length >= metrics.dailyGoal
    ? unlearned.slice(0, metrics.dailyGoal)
    : [...unlearned, ...levelList.filter((c) => state.learned[c.k])].slice(0, metrics.dailyGoal));

  const pctGoal = Math.min(100, Math.round((metrics.todayUnits / metrics.dailyGoal) * 100));
  const remGoal = Math.max(0, metrics.dailyGoal - metrics.todayUnits);

  const gardenSpan = Math.max(1, metrics.stageInfo.nextFlowers - metrics.stageInfo.prevFlowers);
  const gardenPct = Math.min(
    100,
    Math.round(((metrics.flowers - metrics.stageInfo.prevFlowers) / gardenSpan) * 100)
  );

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Conditional Due-Review Banner (.miniReview #e7f1e8) */}
      {dueItems.length > 0 && (
        <div
          className="rounded-2xl px-4 sm:px-5 py-3.5 border border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'var(--kb-sage)' }}
        >
          <div className="flex items-center gap-2.5 text-sm">
            <Clock className="w-4 h-4 text-[var(--kb-green)] shrink-0" />
            <span className="font-bold text-[var(--kb-text)]">
              {dueItems.length} câu đến hạn ôn tập
            </span>
            <span className="text-[var(--kb-muted)] hidden sm:inline">
              · Ôn ngay để giữ trí nhớ bền vững.
            </span>
          </div>
          <div className="flex items-center gap-2">
            {dueItems.length >= 20 && (
              <button
                type="button"
                onClick={() => onNavigate('learn')}
                className="kb-btn-outline px-3 py-1.5 text-xs"
              >
                Học 3 chữ
              </button>
            )}
            <button
              type="button"
              onClick={onStartDueReview}
              className="kb-btn-primary px-4 py-1.5 text-xs sm:text-sm"
            >
              Ôn ngay
            </button>
          </div>
        </div>
      )}

      {/* Hero Banner (.hero.dash #faebd4) */}
      <div
        className="relative rounded-[22px] border border-[var(--kb-border)] overflow-hidden p-6 sm:p-8"
        style={{ background: 'var(--kb-peach)' }}
      >
        <div className="relative z-10 max-w-lg">
          <div className="text-xs font-bold uppercase tracking-widest text-[#a34742]">
            {LEVEL_SUBTITLES[lv] || 'JLPT N5 · NỀN TẢNG'}
          </div>
          <h1 className="kb-serif text-3xl sm:text-4xl font-bold text-[var(--kb-text)] mt-1.5">
            Học Kanji mỗi ngày
          </h1>
          <p className="text-sm sm:text-base text-[var(--kb-muted)] mt-2">
            Học qua liên tưởng, luyện viết và đọc từ trong câu.
          </p>
          <div className="flex flex-wrap items-center gap-4 mt-5">
            <button
              type="button"
              onClick={() => {
                if (todayKanji[0]) onOpenStudyKanji(todayKanji[0].k);
                else onNavigate('learn');
              }}
              className="kb-btn-primary px-6 py-2.5 text-sm sm:text-base shadow-xs"
            >
              {metrics.learnedCount > 0 ? 'Tiếp tục học' : 'Bắt đầu học'}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-sm font-semibold underline text-[var(--kb-green)] hover:opacity-80"
            >
              Đổi mục tiêu
            </button>
          </div>
        </div>
        {/* Decorative right illustration */}
        <div className="hidden md:block absolute right-2 bottom-0 w-72 lg:w-80 pointer-events-none opacity-95">
          <HeroCatSakuraArt />
        </div>
      </div>

      {/* Growth Stats Strip (.growthStrip) */}
      <div className="kb-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5 sm:gap-8">
          <button
            type="button"
            onClick={onOpenProgress}
            className="flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
          >
            <span className="w-10 h-10 rounded-full bg-[#ffedda] text-[#bd5b26] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </span>
            <div>
              <div className="text-xs text-[var(--kb-muted)]">Chuỗi hiện tại</div>
              <div className="text-base font-bold text-[var(--kb-text)]">{metrics.currentStreak} ngày</div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenXpRules}
            className="flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
          >
            <span className="w-10 h-10 rounded-full bg-[#fff1c9] text-[#a16910] flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </span>
            <div>
              <div className="text-xs text-[var(--kb-muted)]">XP</div>
              <div className="text-base font-bold text-[var(--kb-text)]">
                {metrics.totalXp} XP{' '}
                <span className="text-xs font-normal text-[var(--kb-muted)]">
                  · Hôm nay +{metrics.todayXp}
                </span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenProgress}
            className="flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
          >
            <span className="w-10 h-10 rounded-full bg-[#fde7e6] text-[#dd777a] flex items-center justify-center shrink-0">
              <Flower2 className="w-5 h-5" />
            </span>
            <div>
              <div className="text-xs text-[var(--kb-muted)]">Vườn Sakura</div>
              <div className="text-base font-bold text-[var(--kb-text)]">{metrics.flowers} hoa</div>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenProgress}
          className="kb-btn-outline px-4 py-2 text-sm inline-flex items-center gap-1"
        >
          <span>Xem tiến độ</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 2-Column Row: Kanji hôm nay + Mục tiêu ngày */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.9fr_1fr] gap-5">
        {/* Kanji hôm nay */}
        <div className="kb-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Kanji hôm nay</h2>
            <button
              type="button"
              onClick={() => onNavigate('learn')}
              className="text-sm font-semibold text-[var(--kb-green)] hover:underline inline-flex items-center gap-0.5"
            >
              <span>Lộ trình</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {todayKanji.map((c) => {
              const learned = Boolean(state.learned[c.k]);
              return (
                <button
                  key={c.k}
                  type="button"
                  onClick={() => onOpenStudyKanji(c.k)}
                  className={`p-3.5 rounded-2xl border text-center transition-all kb-card-hover ${
                    learned
                      ? 'bg-[var(--kb-green-soft)] border-[var(--kb-ok-border)]'
                      : 'bg-[var(--kb-tile-bg)] border-[var(--kb-border)]'
                  }`}
                >
                  <div className="kb-kanji-font text-4xl text-[var(--kb-text)] leading-tight">
                    {c.k}
                  </div>
                  <div className="text-xs font-bold text-[var(--kb-text)] mt-1.5 truncate">
                    {c.hv}
                  </div>
                  <div className="text-[11px] text-[var(--kb-muted)] truncate">{c.vi}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mục tiêu ngày */}
        <div className="kb-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Mục tiêu ngày</h2>
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 rounded-lg hover:bg-[var(--kb-green-soft)] text-[var(--kb-muted)]"
              title="Đổi mục tiêu ngày"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-4 my-auto">
            <div
              className="w-[88px] h-[88px] rounded-full flex items-center justify-center shrink-0"
              style={{
                background: `conic-gradient(#43826c ${pctGoal * 3.6}deg, #e7efe9 0deg)`,
              }}
            >
              <div className="w-[68px] h-[68px] rounded-full bg-[var(--kb-surface)] flex items-center justify-center font-bold text-base text-[var(--kb-text)]">
                {pctGoal}%
              </div>
            </div>
            <div>
              <div className="text-lg font-bold text-[var(--kb-text)]">
                {metrics.todayUnits} / {metrics.dailyGoal} chữ
              </div>
              <p className="text-xs text-[var(--kb-muted)] mt-1">
                {remGoal > 0
                  ? `${remGoal} chữ nữa để đạt mục tiêu hôm nay.`
                  : 'Tuyệt vời! Bạn đã đạt mục tiêu hôm nay.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Gamification Row: Nhiệm vụ hôm nay + Vườn Sakura */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.12fr] gap-5">
        {/* Nhiệm vụ hôm nay */}
        <div className="kb-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Nhiệm vụ hôm nay</h2>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
              {metrics.questsDone}/3 xong
            </span>
          </div>
          <div className="space-y-3">
            {metrics.quests.map((q) => {
              const done = q.cur >= q.target;
              const pct = Math.min(100, Math.round((q.cur / q.target) * 100));
              return (
                <div
                  key={q.id}
                  className="p-3 rounded-2xl border border-[var(--kb-border)] bg-[var(--kb-tile-bg)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-sm font-semibold text-[var(--kb-text)] mb-1.5">
                      <span className="truncate">{q.title}</span>
                      <span className="text-xs text-[var(--kb-muted)] ml-2 shrink-0">
                        {q.cur}/{q.target}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--kb-green)] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  {done ? (
                    <span className="px-3 py-1.5 rounded-xl bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)] text-xs font-bold inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" /> Xong
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate(q.tab)}
                      className="kb-btn-outline px-3.5 py-1.5 text-xs shrink-0"
                    >
                      {q.actionLabel}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Vườn Sakura Compact */}
        <div
          className="rounded-[20px] p-5 border border-[var(--kb-border)] flex flex-col justify-between"
          style={{ background: 'var(--kb-peach-2)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#a34742]">
                {metrics.stageInfo.stage} · {metrics.flowers} HOA
              </div>
              <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)] mt-0.5">
                Vườn Sakura
              </h2>
              <p className="text-xs text-[var(--kb-muted)] mt-1">
                {metrics.flowers < 630
                  ? `Nhớ vững thêm ${Math.max(1, metrics.stageInfo.nextFlowers - metrics.flowers)} chữ để đạt mốc ${metrics.stageInfo.nextFlowers} hoa.`
                  : 'Vườn hoa đã mãn khai trọn bộ 630 chữ!'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenProgress}
              className="kb-btn-outline px-3.5 py-1.5 text-xs shrink-0 bg-white/80 dark:bg-black/30"
            >
              Ghé thăm vườn
            </button>
          </div>

          <SakuraGardenTree flowers={metrics.flowers} compact />

          <div className="mt-2">
            <div className="h-2 rounded-full bg-white/70 dark:bg-black/30 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${gardenPct}%`, backgroundColor: '#c1615c' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Luyện tập nhanh */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Luyện tập nhanh</h2>
          <button
            type="button"
            onClick={() => onNavigate('games')}
            className="text-sm font-semibold text-[var(--kb-green)] hover:underline inline-flex items-center gap-0.5"
          >
            <span>Chơi 7 trò</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              title: 'Luyện viết',
              sub: 'Thứ tự nét',
              icon: PenTool,
              bg: '#e7f2e9',
              fg: '#265a48',
              onClick: () => onOpenWriting(todayKanji[0]?.k || '日', false),
            },
            {
              title: 'Ghép thành phần',
              sub: 'Thử ghép nét',
              icon: Puzzle,
              bg: '#fff3e8',
              fg: '#a05139',
              onClick: () => onLaunchQuickGame('parts'),
            },
            {
              title: 'Thám tử Kanji',
              sub: 'Tìm biển báo',
              icon: Search,
              bg: '#e6f0f4',
              fg: '#145044',
              onClick: () => onLaunchQuickGame('detective'),
            },
            {
              title: 'Thẻ ghi nhớ',
              sub: 'Ôn theo cấp độ',
              icon: Layers,
              bg: '#fde7e6',
              fg: '#b44245',
              onClick: onOpenFlashcards,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.title}
                type="button"
                onClick={card.onClick}
                className="kb-card kb-card-hover p-4 flex items-center gap-3.5 text-left"
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: card.bg, color: card.fg }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[var(--kb-text)] truncate">{card.title}</div>
                  <div className="text-xs text-[var(--kb-muted)] truncate">{card.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
