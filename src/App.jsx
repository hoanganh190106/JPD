import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { useSpeech } from './hooks/useSpeech';
import Header from './components/Header';
import LoginScreen from './components/LoginScreen';
import { LEVELS, DEFAULT_LEVEL, LEVEL_STORAGE_KEY } from './data/levelRegistry';
import { getCurrentUser, logoutUser } from './utils/auth';
import { parseHashRoute, buildHashRoute, syncHashRoute } from './utils/hashRouter';

const VocabPractice = lazy(() => import('./components/VocabPractice'));
const KanjiBloomApp = lazy(() => import('./components/kanji-bloom/KanjiBloomApp'));
const AiLookupView = lazy(() => import('./components/AiLookupView'));
const GeneralDrawer = lazy(() => import('./components/GeneralDrawer'));
const AiSettingsModal = lazy(() => import('./components/AiSettingsModal'));

const SPEED_KEY = 'jpd133_speed_v1';
const FURIGANA_KEY = 'jpd133_furigana_v1';
const THEME_KEY = 'jpd133_theme_v1';
const TAB_KEY = 'jpd_active_tab_v1';

function TabLoadingFallback({ label = 'Đang tải nội dung...' }) {
  return (
    <div className="max-w-4xl mx-auto jpd-card p-12 text-center text-[var(--kb-muted)] text-sm animate-fadeIn">
      <div className="w-8 h-8 border-2 border-[var(--kb-green)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
      <p className="font-medium">{label}</p>
    </div>
  );
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser());
  const [initialHash] = useState(() => parseHashRoute());

  const [activeTab, setActiveTabState] = useState(() => {
    if (initialHash?.tab) return initialHash.tab;
    try {
      const saved = localStorage.getItem(TAB_KEY);
      return ['vocabulary', 'kanji', 'ai-lookup'].includes(saved) ? saved : 'vocabulary';
    } catch {
      return 'vocabulary';
    }
  });

  const [level, setLevelState] = useState(() => {
    if (initialHash?.level) return initialHash.level;
    try {
      const saved = localStorage.getItem(LEVEL_STORAGE_KEY);
      return LEVELS.includes(saved) ? saved : DEFAULT_LEVEL;
    } catch {
      return DEFAULT_LEVEL;
    }
  });

  const [kanjiSubTab, setKanjiSubTabState] = useState(
    () => initialHash?.kanjiSubTab || 'learn'
  );
  const [vocabRoute, setVocabRoute] = useState(() => ({
    lesson: initialHash?.lesson || null,
    studyMode: initialHash?.studyMode || null,
    flashcardDir: initialHash?.flashcardDir || null,
  }));
  const [externalRouteEpoch, setExternalRouteEpoch] = useState(0);

  const lastWrittenHashRef = useRef('');
  const latestRouteRef = useRef({
    tab: activeTab,
    level,
    lesson: vocabRoute.lesson || 'all',
    studyMode: vocabRoute.studyMode || 'flashcard',
    flashcardDir: vocabRoute.flashcardDir || null,
    kanjiSubTab,
  });

  useEffect(() => {
    latestRouteRef.current = {
      ...latestRouteRef.current,
      tab: activeTab,
      level,
      kanjiSubTab,
    };
  }, [activeTab, level, kanjiSubTab]);

  useEffect(() => {
    try {
      localStorage.setItem(TAB_KEY, activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem(LEVEL_STORAGE_KEY, level);
    } catch {
      // ignore storage errors
    }
  }, [level]);

  // Write initial hash URL if empty and listen to Browser Back / Forward
  useEffect(() => {
    if (!currentUser) return undefined;
    if (!window.location.hash) {
      const h = buildHashRoute(latestRouteRef.current);
      lastWrittenHashRef.current = h;
      syncHashRoute(latestRouteRef.current, { replace: true });
    }

    const onHashChange = () => {
      if (window.location.hash === lastWrittenHashRef.current) return;
      const parsed = parseHashRoute(window.location.hash);
      if (!parsed) return;

      setActiveTabState(parsed.tab);
      if (parsed.level) setLevelState(parsed.level);
      if (parsed.tab === 'kanji' && parsed.kanjiSubTab) {
        setKanjiSubTabState(parsed.kanjiSubTab);
      }
      if (parsed.tab === 'vocabulary') {
        setVocabRoute({
          lesson: parsed.lesson || 'all',
          studyMode: parsed.studyMode || 'flashcard',
          flashcardDir: parsed.flashcardDir || null,
        });
        setExternalRouteEpoch((n) => n + 1);
      }
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [currentUser]);

  const pushRoute = useCallback((nextPartial, replace = false) => {
    const merged = { ...latestRouteRef.current, ...nextPartial };
    latestRouteRef.current = merged;
    const h = buildHashRoute(merged);
    lastWrittenHashRef.current = h;
    syncHashRoute(merged, { replace });
  }, []);

  const setActiveTab = useCallback(
    (nextTab) => {
      setActiveTabState(nextTab);
      pushRoute({ tab: nextTab }, false);
    },
    [pushRoute]
  );

  const setLevel = useCallback(
    (nextLv) => {
      setLevelState(nextLv);
      setVocabRoute({ lesson: null, studyMode: null, flashcardDir: null });
      pushRoute({ level: nextLv, flashcardDir: null }, false);
    },
    [pushRoute]
  );

  const setKanjiSubTab = useCallback(
    (nextSub) => {
      setKanjiSubTabState(nextSub);
      pushRoute({ tab: 'kanji', kanjiSubTab: nextSub }, false);
    },
    [pushRoute]
  );

  const handleVocabRouteChange = useCallback(
    ({ lesson, studyMode, flashcardDir = null, pushHistory = false }) => {
      latestRouteRef.current = {
        ...latestRouteRef.current,
        lesson: lesson || 'all',
        studyMode: studyMode || 'flashcard',
        flashcardDir: studyMode === 'flashcard' ? flashcardDir : null,
      };
      if (latestRouteRef.current.tab === 'vocabulary') {
        const h = buildHashRoute(latestRouteRef.current);
        lastWrittenHashRef.current = h;
        syncHashRoute(latestRouteRef.current, { replace: !pushHistory });
      }
    },
    []
  );

  const handleOpenProgressGarden = useCallback(() => {
    setActiveTabState('kanji');
    setKanjiSubTabState('progress');
    pushRoute({ tab: 'kanji', kanjiSubTab: 'progress' }, false);
  }, [pushRoute]);

  const handleSwitchToN5 = useCallback(() => {
    setLevel('N5');
  }, [setLevel]);

  const [isGeneralDrawerOpen, setIsGeneralDrawerOpen] = useState(false);
  const [isAiSettingsOpen, setIsAiSettingsOpen] = useState(false);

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

  const speech = useSpeech(speed);

  useEffect(() => {
    localStorage.setItem(SPEED_KEY, String(speed));
  }, [speed]);

  useEffect(() => {
    localStorage.setItem(FURIGANA_KEY, JSON.stringify(showFurigana));
  }, [showFurigana]);

  const handleToggleSidebar = useCallback(() => {
    setIsGeneralDrawerOpen((prev) => !prev);
  }, []);

  const handleLogout = useCallback(() => {
    logoutUser();
    setIsGeneralDrawerOpen(false);
    setCurrentUser(null);
  }, []);

  if (!currentUser) {
    return (
      <LoginScreen
        onLoginSuccess={(user) => setCurrentUser(user)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans text-[var(--kb-text)]">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        level={level}
        setLevel={setLevel}
        showFurigana={showFurigana}
        setShowFurigana={setShowFurigana}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        toggleSidebar={handleToggleSidebar}
        isSidebarOpen={isGeneralDrawerOpen}
        onOpenAiSettings={() => setIsAiSettingsOpen(true)}
        onOpenProgressGarden={handleOpenProgressGarden}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {isGeneralDrawerOpen && (
          <Suspense fallback={null}>
            <GeneralDrawer
              isOpen={isGeneralDrawerOpen}
              onClose={() => setIsGeneralDrawerOpen(false)}
              activeTab={activeTab}
              level={level}
              currentUser={currentUser}
              onLogout={handleLogout}
              onSwitchToN5={handleSwitchToN5}
              onOpenAiSettings={() => setIsAiSettingsOpen(true)}
              onOpenProgressGarden={() => {
                setIsGeneralDrawerOpen(false);
                handleOpenProgressGarden();
              }}
            />
          </Suspense>
        )}

        <main className="flex-1 p-3.5 sm:p-6 lg:p-7 overflow-y-auto">
          {activeTab === 'vocabulary' && (
            <Suspense fallback={<TabLoadingFallback label="Đang tải kho từ vựng..." />}>
              <VocabPractice
                key={`vocab-${currentUser.username}-${level}-${externalRouteEpoch}`}
                level={level}
                username={currentUser.username}
                routeLesson={vocabRoute.lesson}
                routeStudyMode={vocabRoute.studyMode}
                routeFlashcardDir={vocabRoute.flashcardDir}
                onRouteChange={handleVocabRouteChange}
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
            <Suspense fallback={<TabLoadingFallback label={`Đang tải Kanji ${level}...`} />}>
              <KanjiBloomApp
                key={`kanji-${currentUser.username}`}
                level={level}
                setLevel={setLevel}
                subTab={kanjiSubTab}
                setSubTab={setKanjiSubTab}
                username={currentUser.username}
                speech={speech}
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
