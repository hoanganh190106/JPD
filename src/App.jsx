import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useSpeech } from './hooks/useSpeech';
import Header from './components/Header';
import { LEVELS, DEFAULT_LEVEL, LEVEL_STORAGE_KEY } from './data/levelRegistry';

// Code-splitting: chỉ tải code & dữ liệu các tab khi người dùng chuyển sang
const VocabPractice = lazy(() => import('./components/VocabPractice'));
const KanjiPractice = lazy(() => import('./components/KanjiPractice'));
const GrammarPractice = lazy(() => import('./components/GrammarPractice'));
const AiLookupView = lazy(() => import('./components/AiLookupView'));
const GeneralDrawer = lazy(() => import('./components/GeneralDrawer'));
const AiSettingsModal = lazy(() => import('./components/AiSettingsModal'));

const SPEED_KEY = 'jpd133_speed_v1';
const FURIGANA_KEY = 'jpd133_furigana_v1';
const THEME_KEY = 'jpd133_theme_v1';

function TabLoadingFallback({ label = 'Đang tải nội dung...' }) {
  return (
    <div className="max-w-4xl mx-auto bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center text-slate-500 dark:text-slate-400 text-sm shadow-sm animate-fadeIn">
      <div className="w-8 h-8 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
      <p className="font-medium">{label}</p>
    </div>
  );
}

export default function App() {
  // Tabs: 'vocabulary' | 'kanji' | 'grammar' | 'ai-lookup'
  const [activeTab, setActiveTab] = useState('vocabulary');

  // JLPT Level: 'N5' | 'N4' | 'N3'
  const [level, setLevel] = useState(() => {
    try {
      const saved = localStorage.getItem(LEVEL_STORAGE_KEY);
      return LEVELS.includes(saved) ? saved : DEFAULT_LEVEL;
    } catch {
      return DEFAULT_LEVEL;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(LEVEL_STORAGE_KEY, level);
    } catch {
      // ignore storage errors
    }
  }, [level]);

  const handleSwitchToN5 = useCallback(() => {
    setLevel('N5');
  }, []);

  const [isGeneralDrawerOpen, setIsGeneralDrawerOpen] = useState(false);
  const [isAiSettingsOpen, setIsAiSettingsOpen] = useState(false);

  // Settings
  const [speed, setSpeed] = useState(() => {
    const saved = localStorage.getItem(SPEED_KEY);
    return saved ? Number(saved) : 1.0;
  });

  const [showFurigana, setShowFurigana] = useState(() => {
    const saved = localStorage.getItem(FURIGANA_KEY);
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(THEME_KEY) === 'dark';
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  }, [isDark]);

  // Speech Controller
  const speech = useSpeech(speed);

  // Save Settings to localStorage
  useEffect(() => {
    localStorage.setItem(SPEED_KEY, String(speed));
  }, [speed]);

  useEffect(() => {
    localStorage.setItem(FURIGANA_KEY, JSON.stringify(showFurigana));
  }, [showFurigana]);

  const handleToggleSidebar = useCallback(() => {
    setIsGeneralDrawerOpen((prev) => !prev);
  }, []);

  return (
    <div className="min-h-screen flex flex-col font-sans text-slate-800 dark:text-slate-100">
      {/* Top Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        level={level}
        setLevel={setLevel}
        speed={speed}
        setSpeed={setSpeed}
        showFurigana={showFurigana}
        setShowFurigana={setShowFurigana}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        toggleSidebar={handleToggleSidebar}
        isSidebarOpen={isGeneralDrawerOpen}
        onOpenAiSettings={() => setIsAiSettingsOpen(true)}
      />

      {/* Main Layout Area */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        {/* General Navigation Drawer */}
        {isGeneralDrawerOpen && (
          <Suspense fallback={null}>
            <GeneralDrawer
              isOpen={isGeneralDrawerOpen}
              onClose={() => setIsGeneralDrawerOpen(false)}
              activeTab={activeTab}
              level={level}
              onSwitchToN5={handleSwitchToN5}
              onOpenAiSettings={() => setIsAiSettingsOpen(true)}
            />
          </Suspense>
        )}

        {/* Center Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {activeTab === 'vocabulary' && (
            <Suspense fallback={<TabLoadingFallback label="Đang tải kho từ vựng & bài tập..." />}>
              <VocabPractice
                key={`vocab-${level}`}
                level={level}
                onSwitchToN5={handleSwitchToN5}
                showFurigana={showFurigana}
                setShowFurigana={setShowFurigana}
                speech={speech}
                speed={speed}
                setSpeed={setSpeed}
              />
            </Suspense>
          )}

          {activeTab === 'kanji' && (
            <Suspense fallback={<TabLoadingFallback label={`Đang tải bộ Kanji ${level}...`} />}>
              <KanjiPractice
                key={`kanji-${level}`}
                level={level}
                onSwitchToN5={handleSwitchToN5}
                speech={speech}
                speed={speed}
              />
            </Suspense>
          )}

          {activeTab === 'grammar' && (
            <Suspense fallback={<TabLoadingFallback label="Đang tải bài tập ngữ pháp & đáp án..." />}>
              <GrammarPractice
                key={`grammar-${level}`}
                level={level}
                onSwitchToN5={handleSwitchToN5}
                speech={speech}
                speed={speed}
              />
            </Suspense>
          )}

          {activeTab === 'ai-lookup' && (
            <Suspense fallback={<TabLoadingFallback label="Đang tải trợ lý dịch AI..." />}>
              <AiLookupView
                speech={speech}
                speed={speed}
                onOpenAiSettings={() => setIsAiSettingsOpen(true)}
              />
            </Suspense>
          )}
        </main>
      </div>

      {/* AI Settings Modal (lazy-mount khi mở) */}
      {isAiSettingsOpen && (
        <Suspense fallback={null}>
          <AiSettingsModal
            isOpen={isAiSettingsOpen}
            onClose={() => setIsAiSettingsOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
