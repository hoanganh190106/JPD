import React, { useMemo, useState, useEffect } from 'react';
import {
  Menu,
  Settings,
  Languages,
  Layers,
  Sparkles,
  Sun,
  Moon,
  BookOpen,
  LogOut,
  ShieldCheck,
  User,
  Flame,
} from 'lucide-react';
import { LEVELS, getLevelSummary, prefetchLevelVocabulary } from '../data/levelRegistry';
import { SakuraLogo } from './kanji-bloom/SakuraArt';
import { getUnifiedStudySummary, PROGRESS_EVENT_NAME } from '../utils/studyProgress';

export default function Header({
  activeTab,
  setActiveTab,
  level = 'N5',
  setLevel,
  showFurigana,
  setShowFurigana,
  isDark,
  onToggleTheme,
  toggleSidebar,
  isSidebarOpen,
  onOpenAiSettings,
  onOpenProgressGarden,
  currentUser,
  onLogout,
}) {
  const username = currentUser?.username;
  const [studySummary, setStudySummary] = useState(() => getUnifiedStudySummary(username));

  useEffect(() => {
    const refresh = () => setStudySummary(getUnifiedStudySummary(username));
    window.addEventListener(PROGRESS_EVENT_NAME, refresh);
    return () => window.removeEventListener(PROGRESS_EVENT_NAME, refresh);
  }, [username]);

  const levelSummaries = useMemo(
    () => Object.fromEntries(LEVELS.map((lv) => [lv, getLevelSummary(lv)])),
    []
  );

  const activeSummary = levelSummaries[level] || levelSummaries.N5;

  const modeTabs = useMemo(
    () => [
      {
        id: 'vocabulary',
        label: 'Từ vựng',
        count: activeSummary.vocabBadge,
        Icon: Layers,
      },
      {
        id: 'kanji',
        label: 'Kanji',
        count: activeSummary.kanjiBadge,
        Icon: BookOpen,
      },
      {
        id: 'ai-lookup',
        label: 'Dịch AI',
        count: 'AI',
        Icon: Sparkles,
      },
    ],
    [activeSummary]
  );

  return (
    <header
      className="sticky top-0 z-30 backdrop-blur-xl border-b border-[var(--kb-border)] transition-colors"
      style={{ background: 'var(--kb-header)' }}
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-7">
        <div className="flex items-center justify-between h-15 sm:h-16 gap-2 sm:gap-3">
          {/* Left: Drawer Button + Washi Brand + JLPT Level + 3 Primary Tabs */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={toggleSidebar}
              className={`p-2 rounded-xl border transition-all flex items-center justify-center shrink-0 active:scale-95 ${
                isSidebarOpen
                  ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
              }`}
              title={isSidebarOpen ? 'Thu gọn bảng tiến độ' : 'Mở bảng tổng quan tiến độ'}
              aria-label="Toggle Menu"
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {/* Unified Sakura Brand */}
            <button
              type="button"
              onClick={() => setActiveTab('vocabulary')}
              className="hidden xl:flex items-center gap-2 shrink-0 pr-1"
              title="JPD Nihongo Studio"
            >
              <SakuraLogo size={26} />
              <span className="jpd-serif text-xl font-bold tracking-tight text-[var(--kb-text)]">
                JPD <span className="italic font-normal text-[#bc5452]">Nihongo</span>
              </span>
            </button>

            {/* JLPT Level Switcher */}
            <div
              role="group"
              aria-label="Chọn bậc JLPT"
              className="flex items-center gap-0.5 p-1 bg-[var(--kb-bg)] rounded-2xl border border-[var(--kb-border)] shrink-0"
            >
              {LEVELS.map((lv) => {
                const isActive = level === lv;
                const sum = levelSummaries[lv];
                return (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setLevel && setLevel(lv)}
                    onMouseEnter={() => prefetchLevelVocabulary(lv)}
                    onFocus={() => prefetchLevelVocabulary(lv)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--kb-green)] text-white shadow-2xs'
                        : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)] hover:bg-[var(--kb-surface)]'
                    }`}
                    title={`JLPT ${lv} — ${sum.vocabCount} từ vựng, ${sum.kanjiCount} Kanji`}
                  >
                    {lv}
                  </button>
                );
              })}
            </div>

            {/* Primary Mode Tabs */}
            <nav
              aria-label="Chế độ học"
              className="flex items-center gap-1 p-1 bg-[var(--kb-bg)] rounded-2xl border border-[var(--kb-border)] overflow-x-auto no-scrollbar max-w-full"
            >
              {modeTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                const TabIcon = tab.Icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-[13px] whitespace-nowrap transition-all ${
                      isActive
                        ? 'bg-[var(--kb-surface)] text-[var(--kb-green)] font-bold shadow-2xs border border-[var(--kb-border)]'
                        : 'text-[var(--kb-muted)] font-semibold hover:text-[var(--kb-text)]'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    <span
                      className={`hidden sm:inline text-[10px] px-1.5 py-0.5 rounded-md font-bold leading-none ${
                        isActive
                          ? 'bg-[var(--kb-green-soft)] text-[var(--kb-green)]'
                          : 'bg-black/5 dark:bg-white/10 text-[var(--kb-muted)]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right: Unified Streak & XP + Furigana + Theme + AI Settings + User */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Unified Streak & Daily XP Badge (Vocab + Kanji combined) */}
            {onOpenProgressGarden && (
              <button
                type="button"
                onClick={onOpenProgressGarden}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--kb-hint-bg)] border border-[var(--kb-border)] text-xs font-bold text-[var(--kb-hint-text)] hover:border-[#bc5452] transition-all"
                title={`Chuỗi học chung (Từ vựng + Kanji): ${studySummary.streak} ngày · Hôm nay +${studySummary.todayXp} XP (Tổng ${studySummary.totalXp} XP)`}
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    studySummary.todayActive ? 'text-[#bc5452] fill-[#bc5452]' : 'text-[var(--kb-subtle)]'
                  }`}
                />
                <span>{studySummary.streak} ngày</span>
                <span className="text-[var(--kb-border-strong)]">·</span>
                <span className="text-[var(--kb-green)]">+{studySummary.todayXp} XP</span>
              </button>
            )}

            {/* Global Furigana Toggle */}
            {activeTab !== 'kanji' && (
              <button
                type="button"
                onClick={() => setShowFurigana(!showFurigana)}
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  showFurigana
                    ? 'bg-[var(--kb-green-soft)] border-[var(--kb-border-strong)] text-[var(--kb-green)]'
                    : 'bg-[var(--kb-warn-bg)] border-[#d4a359] text-[var(--kb-warn-text)]'
                }`}
                title={showFurigana ? 'Đang hiện Hiragana — Bấm để ẩn' : 'Đang ẩn Hiragana — Bấm để hiện'}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>Hira: {showFurigana ? 'Hiện' : 'Ẩn'}</span>
              </button>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl bg-[var(--kb-surface)] text-[var(--kb-text)] border border-[var(--kb-border)] hover:border-[var(--kb-green)] transition-all"
              title={isDark ? 'Chuyển sang giao diện Giấy Washi Sáng' : 'Chuyển sang giao diện Rừng Tối'}
              aria-label="Đổi giao diện Sáng/Tối"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* AI Settings */}
            <button
              type="button"
              onClick={onOpenAiSettings}
              className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl text-xs font-semibold bg-[var(--kb-surface)] border border-[var(--kb-border)] text-[var(--kb-text)] hover:border-[var(--kb-green)] flex items-center gap-1.5 transition-all"
              title="Cài đặt API Key AI (Gemini / DeepSeek)"
            >
              <Settings className="w-3.5 h-3.5 text-[var(--kb-green)]" />
              <span className="hidden lg:inline">AI</span>
            </button>

            {/* User & Logout */}
            {currentUser && (
              <div className="flex items-center gap-1 pl-1.5 border-l border-[var(--kb-border)]">
                <div
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--kb-bg)] border border-[var(--kb-border)] text-xs font-bold text-[var(--kb-text)]"
                  title={`Tài khoản: ${currentUser.username}`}
                >
                  {currentUser.role === 'admin' ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--kb-green)]" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-[var(--kb-muted)]" />
                  )}
                  <span className="max-w-[84px] truncate">{currentUser.username}</span>
                </div>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="p-2 rounded-xl bg-[var(--kb-surface)] text-[var(--kb-muted)] hover:bg-[var(--kb-err-bg)] hover:text-[var(--kb-err-text)] border border-[var(--kb-border)] transition-all"
                    title="Đăng xuất tài khoản"
                    aria-label="Đăng xuất"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
