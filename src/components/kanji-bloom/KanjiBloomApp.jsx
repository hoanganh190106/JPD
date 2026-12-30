import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Home,
  BookOpen,
  Clock,
  LayoutGrid,
  Star,
  ClipboardList,
  Bookmark,
  Settings,
} from 'lucide-react';
import './kanjiBloom.css';
import {
  loadKanjiBloomDataset,
  loadUserState,
  saveUserState,
  getDueSrsItems,
  markKanjiLearned,
  recordSrsResult,
  makeSrsKey,
  buildSrsQuestion,
  buildRecallItems,
  shuffleArr,
} from './kanjiBloomStore';
import { SakuraLogo } from './SakuraArt';
import KanjiHomeView from './KanjiHomeView';
import KanjiLearnView from './KanjiLearnView';
import KanjiReviewView from './KanjiReviewView';
import KanjiLibraryView from './KanjiLibraryView';
import KanjiGamesView from './KanjiGamesView';
import KanjiExamView from './KanjiExamView';
import KanjiNotebookView from './KanjiNotebookView';
import WritingModal from './WritingModal';
import RecallModal from './RecallModal';
import {
  SrsQuizModal,
  FlashcardModal,
  KanjiScheduleModal,
  QuickPreviewModal,
  NoteModal,
  FeedbackModal,
  SettingsBackupModal,
  ProgressView,
} from './KanjiModals';

const LEVEL_STR_TO_NUM = { N5: 5, N4: 4, N3: 3 };
const LEVEL_NUM_TO_STR = { 5: 'N5', 4: 'N4', 3: 'N3' };

export default function KanjiBloomApp({
  level = 'N5',
  setLevel,
  username,
  speech,
}) {
  const [dataset, setDataset] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [state, setState] = useState(() => loadUserState(username));

  // Sub-navigation: 'home' | 'learn' | 'review' | 'library' | 'games' | 'exam' | 'notebook' | 'progress'
  const [subTab, setSubTab] = useState('learn');
  const [studyTarget, setStudyTarget] = useState(null);
  const [examPrefill, setExamPrefill] = useState(null);
  const [quickGameTrigger, setQuickGameTrigger] = useState(null);

  // Modals
  const [writingModal, setWritingModal] = useState({ open: false, k: '日', autoPlay: false });
  const [recallModal, setRecallModal] = useState({ open: false, title: '', questions: [] });
  const [quizModal, setQuizModal] = useState({ open: false, title: '', questions: [] });
  const [flashcardModal, setFlashcardModal] = useState({ open: false, cards: [] });
  const [scheduleKanji, setScheduleKanji] = useState(null);
  const [previewKanji, setPreviewKanji] = useState(null);
  const [noteKanji, setNoteKanji] = useState(null);
  const [feedbackModal, setFeedbackModal] = useState({ open: false, k: '' });
  const [settingsModal, setSettingsModal] = useState({ open: false, mode: 'settings' });
  const [showSourcesModal, setShowSourcesModal] = useState(false);

  const activeLevelNum = LEVEL_STR_TO_NUM[level] || state.settings.level || 5;
  const effectiveState = useMemo(
    () =>
      state.settings.level === activeLevelNum
        ? state
        : { ...state, settings: { ...state.settings, level: activeLevelNum } },
    [state, activeLevelNum]
  );

  // Load dataset once
  useEffect(() => {
    let alive = true;
    loadKanjiBloomDataset()
      .then((d) => {
        if (alive) setDataset(d);
      })
      .catch((err) => {
        if (alive) setLoadError(err.message || 'Không tải được dữ liệu Kanji.');
      });
    return () => {
      alive = false;
    };
  }, []);

  // Persist state on changes (user switching remounts cleanly via key in App.jsx)
  useEffect(() => {
    saveUserState(username, effectiveState);
  }, [username, effectiveState]);

  const handleChangeLevel = useCallback(
    (lvNum) => {
      setState((prev) => ({ ...prev, settings: { ...prev.settings, level: lvNum } }));
      if (setLevel && LEVEL_NUM_TO_STR[lvNum]) {
        setLevel(LEVEL_NUM_TO_STR[lvNum]);
      }
    },
    [setLevel]
  );

  const dueItems = useMemo(() => getDueSrsItems(state, dataset), [state, dataset]);

  // ---- Handlers ----
  const handleMarkLearned = useCallback((k) => {
    setState((prev) => markKanjiLearned(prev, k));
  }, []);

  const handleRecordSrs = useCallback((item, opts) => {
    setState((prev) => recordSrsResult(prev, item, opts));
  }, []);

  const handleToggleSaveKanji = useCallback((k) => {
    setState((prev) => {
      const exists = prev.savedKanji.includes(k);
      return {
        ...prev,
        savedKanji: exists ? prev.savedKanji.filter((x) => x !== k) : [...prev.savedKanji, k],
      };
    });
  }, []);

  const handleToggleSaveWord = useCallback((wordKey) => {
    setState((prev) => {
      const exists = prev.savedWords.includes(wordKey);
      return {
        ...prev,
        savedWords: exists ? prev.savedWords.filter((x) => x !== wordKey) : [...prev.savedWords, wordKey],
      };
    });
  }, []);

  const handleSaveNote = useCallback((k, text) => {
    setState((prev) => {
      const next = { ...prev.notes };
      if (!text) delete next[k];
      else next[k] = text;
      return { ...prev, notes: next };
    });
  }, []);

  const handleAddFeedback = useCallback((k, text) => {
    setState((prev) => ({
      ...prev,
      feedbacks: [{ id: Date.now(), k, text, createdAt: Date.now() }, ...(prev.feedbacks || [])],
    }));
  }, []);

  const handleDeleteFeedback = useCallback((id) => {
    setState((prev) => ({
      ...prev,
      feedbacks: (prev.feedbacks || []).filter((f) => f.id !== id),
    }));
  }, []);

  const handleOpenStudyByKanji = useCallback(
    (k) => {
      if (!dataset?.byKanji[k]) return;
      const c = dataset.byKanji[k];
      handleChangeLevel(c.lv);
      setSubTab('learn');
      setStudyTarget({ k, listKey: c.lv, groupIdx: 0, isSession: false });
    },
    [dataset, handleChangeLevel]
  );

  const handleOpenRecall = useCallback(
    (kanjiList, title) => {
      const qs = buildRecallItems(kanjiList, state);
      if (qs.length) setRecallModal({ open: true, title, questions: qs });
    },
    [state]
  );

  const handleStartDueReview = useCallback(() => {
    if (!dataset) return;
    const batch = dueItems.slice(0, 10);
    const qs = batch.map((it) => buildSrsQuestion(it, dataset)).filter(Boolean);
    if (qs.length) {
      setQuizModal({ open: true, title: `Ôn tập đến hạn · ${qs.length} câu`, questions: qs });
    } else {
      setSubTab('review');
    }
  }, [dataset, dueItems]);

  const handleStartGroupReview = useCallback(
    (grp, title) => {
      if (!dataset) return;
      const qs = [];
      grp.forEach((c) => {
        const q1 = buildSrsQuestion({ key: makeSrsKey(c.k, 'meaning'), k: c.k, skill: 'meaning', wordIdx: null }, dataset);
        const q2 = buildSrsQuestion({ key: makeSrsKey(c.k, 'reading', 0), k: c.k, skill: 'reading', wordIdx: 0 }, dataset);
        if (q1) qs.push(q1);
        if (q2) qs.push(q2);
      });
      setQuizModal({ open: true, title, questions: shuffleArr(qs).slice(0, 10) });
    },
    [dataset]
  );

  const handleSubmitExam = useCallback((record, srsUpdates) => {
    setState((prev) => {
      let next = prev;
      srsUpdates.forEach(({ item, correct }) => {
        next = recordSrsResult(next, item, { correct, assisted: false });
      });
      const prevWrong = new Set(next.unresolvedExamWrong || []);
      record.wrongKanji.forEach((k) => prevWrong.add(k));
      return {
        ...next,
        examHistory: [record, ...(next.examHistory || [])].slice(0, 100),
        unresolvedExamWrong: Array.from(prevWrong),
      };
    });
  }, []);

  const handleSaveGameHistory = useCallback((entry) => {
    setState((prev) => ({
      ...prev,
      gameHistory: [entry, ...(prev.gameHistory || [])].slice(0, 100),
    }));
  }, []);

  if (loadError) {
    return (
      <div className="kb-root max-w-[1150px] mx-auto p-10 text-center space-y-3">
        <p className="text-base font-bold text-rose-600">{loadError}</p>
        <p className="text-sm text-[var(--kb-muted)]">
          Vui lòng kiểm tra thư mục <code>public/kanji-bloom/</code>.
        </p>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="kb-root max-w-[1150px] mx-auto p-14 text-center space-y-3">
        <div className="w-8 h-8 border-2 border-[#265a48] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-medium text-[var(--kb-muted)]">
          Đang tải trọn bộ 630 chữ Kanji Bloom (N5–N3)…
        </p>
      </div>
    );
  }

  const NAV_ITEMS = [
    { id: 'home', label: 'Trang chủ', Icon: Home },
    { id: 'learn', label: 'Học Kanji', Icon: BookOpen },
    { id: 'review', label: 'Ôn tập', Icon: Clock, badge: dueItems.length },
    { id: 'library', label: 'Thư viện', Icon: LayoutGrid },
    { id: 'games', label: 'Trò chơi', Icon: Star },
    { id: 'exam', label: 'Luyện thi', Icon: ClipboardList },
  ];

  return (
    <div className="kb-root max-w-[1200px] mx-auto">
      {/* Exact Kanji Bloom Header */}
      <header className="kb-header px-4 sm:px-7">
        <div className="flex items-center justify-between gap-3 min-h-[72px]">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setSubTab('home');
              setStudyTarget(null);
            }}
            className="flex items-center gap-2 shrink-0 py-2"
          >
            <SakuraLogo size={28} />
            <span className="kb-serif text-2xl font-bold tracking-tight text-[var(--kb-text)]">
              Kanji <span className="italic font-normal text-[#bc5452]">Bloom</span>
            </span>
          </button>

          {/* Center 6 Navigation Tabs */}
          <nav className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
            {NAV_ITEMS.map(({ id, label, Icon, badge }) => {
              const active = subTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSubTab(id);
                    if (id !== 'learn') setStudyTarget(null);
                  }}
                  className={`kb-nav-btn ${active ? 'active' : ''}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                  {badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold leading-none text-white bg-[var(--kb-badge-due)]">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Circular Utility Buttons (Sổ tay + Cài đặt) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('notebook')}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                subTab === 'notebook'
                  ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
              }`}
              title="Sổ tay (Kanji & Từ đã lưu)"
              aria-label="Sổ tay"
            >
              <Bookmark className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsModal({ open: true, mode: 'settings' })}
              className="w-10 h-10 rounded-full border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)] hover:border-[var(--kb-green)] flex items-center justify-center transition-colors"
              title="Cài đặt học & Sao lưu"
              aria-label="Cài đặt"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Status Strip below Header */}
      <div className="px-5 sm:px-8 pt-3 pb-1 flex items-center justify-between gap-2 text-xs text-[var(--kb-muted)]">
        <span>Học tự do · Tiến độ lưu trên trình duyệt này</span>
        <button
          type="button"
          onClick={() => setSettingsModal({ open: true, mode: 'backup' })}
          className="underline font-semibold text-[var(--kb-text)] hover:text-[var(--kb-green)]"
        >
          Sao lưu
        </button>
      </div>

      {/* Main Content Container */}
      <div className="px-4 sm:px-8 py-5 sm:py-6">
        {subTab === 'home' && (
          <KanjiHomeView
            state={effectiveState}
            dataset={dataset}
            dueItems={dueItems}
            onNavigate={(tab) => {
              setSubTab(tab);
              setStudyTarget(null);
            }}
            onOpenStudyKanji={handleOpenStudyByKanji}
            onStartDueReview={handleStartDueReview}
            onOpenSettings={() => setSettingsModal({ open: true, mode: 'settings' })}
            onOpenXpRules={() => setSettingsModal({ open: true, mode: 'xp' })}
            onOpenProgress={() => setSubTab('progress')}
            onOpenWriting={(k, autoPlay) => setWritingModal({ open: true, k, autoPlay })}
            onLaunchQuickGame={(gid) => {
              setQuickGameTrigger(gid);
              setSubTab('games');
            }}
            onOpenFlashcards={() => {
              const list = dataset.byLevel[activeLevelNum] || dataset.byLevel[5];
              const cards = shuffleArr(list)
                .slice(0, 20)
                .map((c) => buildSrsQuestion({ key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null }, dataset))
                .filter(Boolean);
              setFlashcardModal({ open: true, cards });
            }}
          />
        )}

        {subTab === 'learn' && (
          <KanjiLearnView
            state={state}
            dataset={dataset}
            activeLevel={activeLevelNum}
            onChangeLevel={handleChangeLevel}
            studyTarget={studyTarget}
            onOpenStudy={(target) => setStudyTarget(target)}
            onCloseStudy={() => setStudyTarget(null)}
            onSelectGroupIdx={(listKey, gi) =>
              setState((prev) => ({
                ...prev,
                activeGroupIdx: { ...prev.activeGroupIdx, [listKey]: gi },
              }))
            }
            onMarkLearned={handleMarkLearned}
            onToggleSaveKanji={handleToggleSaveKanji}
            onToggleSaveWord={handleToggleSaveWord}
            onUpdateDisplaySettings={(patch) =>
              setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
            }
            onOpenSettings={() => setSettingsModal({ open: true, mode: 'settings' })}
            onOpenWriting={(k, autoPlay) => setWritingModal({ open: true, k, autoPlay })}
            onOpenRecall={handleOpenRecall}
            onOpenGroupQuiz={(questions, title) => setQuizModal({ open: true, title, questions })}
            onOpenSchedule={(k) => setScheduleKanji(k)}
            onOpenNote={(k) => setNoteKanji(k)}
            onOpenQuickPreview={(k) => setPreviewKanji(k)}
            onOpenFeedback={(k) => setFeedbackModal({ open: true, k })}
            onStartGroupExam={(lvNum, n3Sub, gi) => {
              setExamPrefill({ level: lvNum, n3SubTab: n3Sub, groupIdx: gi });
              setSubTab('exam');
            }}
            onStartGroupReview={handleStartGroupReview}
            speech={speech}
          />
        )}

        {subTab === 'review' && (
          <KanjiReviewView
            state={state}
            dataset={dataset}
            dueItems={dueItems}
            onStartQuiz={(questions, title) => setQuizModal({ open: true, title, questions })}
            onStartFlashcards={(cards) => setFlashcardModal({ open: true, cards })}
            onOpenSchedule={(k) => setScheduleKanji(k)}
            onOpenSrsRules={() => setSettingsModal({ open: true, mode: 'srs' })}
          />
        )}

        {subTab === 'library' && (
          <KanjiLibraryView
            state={state}
            dataset={dataset}
            onOpenQuickPreview={(k) => setPreviewKanji(k)}
          />
        )}

        {subTab === 'games' && (
          <KanjiGamesView
            state={state}
            dataset={dataset}
            activeLevel={activeLevelNum}
            onChangeLevel={handleChangeLevel}
            initialQuickGame={quickGameTrigger}
            onClearQuickGame={() => setQuickGameTrigger(null)}
            onRecordGameResult={handleRecordSrs}
            onSaveGameHistory={handleSaveGameHistory}
            onOpenWriting={(k, autoPlay) => setWritingModal({ open: true, k, autoPlay })}
            onStartFlashcards={(cards) => setFlashcardModal({ open: true, cards })}
            onStartGroupQuiz={(questions, title) => setQuizModal({ open: true, title, questions })}
          />
        )}

        {subTab === 'exam' && (
          <KanjiExamView
            state={state}
            dataset={dataset}
            prefillConfig={examPrefill}
            onClearPrefill={() => setExamPrefill(null)}
            onSubmitExam={handleSubmitExam}
          />
        )}

        {subTab === 'notebook' && (
          <KanjiNotebookView
            state={state}
            dataset={dataset}
            onOpenStudyKanji={handleOpenStudyByKanji}
            onToggleSaveKanji={handleToggleSaveKanji}
            onToggleSaveWord={handleToggleSaveWord}
            onStartQuiz={(questions, title) => setQuizModal({ open: true, title, questions })}
            onOpenFeedback={(k) => setFeedbackModal({ open: true, k })}
          />
        )}

        {subTab === 'progress' && (
          <ProgressView state={state} dataset={dataset} onBack={() => setSubTab('home')} />
        )}
      </div>

      {/* Footer */}
      <footer className="px-5 sm:px-8 py-4 border-t border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--kb-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-[var(--kb-text)]">Kanji Bloom</span>
          <span>·</span>
          <button type="button" onClick={() => setSubTab('progress')} className="hover:underline">
            Tiến độ
          </button>
          <span>·</span>
          <button type="button" onClick={() => setFeedbackModal({ open: true, k: '' })} className="hover:underline">
            Góp ý
          </button>
          <span>·</span>
          <button type="button" onClick={() => setShowSourcesModal(true)} className="hover:underline">
            Nguồn học liệu
          </button>
        </div>
        <span>Dữ liệu Kanji Bloom v{dataset.version} · CC BY-SA 4.0 · KanjiVG CC BY-SA 3.0</span>
      </footer>

      {/* ==================== ALL MODALS (Conditional mount) ==================== */}
      {writingModal.open && (
        <WritingModal
          key={`${writingModal.k}-${writingModal.autoPlay}`}
          isOpen={writingModal.open}
          initialKanji={writingModal.k}
          autoPlay={writingModal.autoPlay}
          dataset={dataset}
          onClose={() => setWritingModal((p) => ({ ...p, open: false }))}
        />
      )}

      {recallModal.open && (
        <RecallModal
          isOpen={recallModal.open}
          title={recallModal.title}
          questions={recallModal.questions}
          onRecordSrs={handleRecordSrs}
          onClose={() => setRecallModal((p) => ({ ...p, open: false }))}
        />
      )}

      {quizModal.open && (
        <SrsQuizModal
          isOpen={quizModal.open}
          title={quizModal.title}
          questions={quizModal.questions}
          onRecordSrs={handleRecordSrs}
          onCompleteSummary={(sum) =>
            setState((prev) => ({
              ...prev,
              quizHistory: [{ ...sum, doneAt: Date.now() }, ...(prev.quizHistory || [])].slice(0, 50),
            }))
          }
          onClose={() => setQuizModal((p) => ({ ...p, open: false }))}
        />
      )}

      {flashcardModal.open && (
        <FlashcardModal
          isOpen={flashcardModal.open}
          cards={flashcardModal.cards}
          onTestSingleItem={(item) => {
            const q = buildSrsQuestion(item, dataset);
            setFlashcardModal({ open: false, cards: [] });
            if (q) setQuizModal({ open: true, title: `Kiểm tra nhanh · ${item.k}`, questions: [q] });
          }}
          onClose={() => setFlashcardModal({ open: false, cards: [] })}
        />
      )}

      {Boolean(scheduleKanji) && (
        <KanjiScheduleModal
          isOpen={Boolean(scheduleKanji)}
          kanjiObj={dataset.byKanji[scheduleKanji]}
          state={effectiveState}
          onTestItems={(items, title) => {
            const qs = items.map((it) => buildSrsQuestion(it, dataset)).filter(Boolean);
            setScheduleKanji(null);
            if (qs.length) setQuizModal({ open: true, title, questions: qs });
          }}
          onClose={() => setScheduleKanji(null)}
        />
      )}

      {Boolean(previewKanji) && (
        <QuickPreviewModal
          kanjiObj={dataset.byKanji[previewKanji]}
          isSaved={state.savedKanji.includes(previewKanji)}
          onToggleSave={handleToggleSaveKanji}
          onStudy={handleOpenStudyByKanji}
          onOpenFeedback={(k) => {
            setPreviewKanji(null);
            setFeedbackModal({ open: true, k });
          }}
          onClose={() => setPreviewKanji(null)}
        />
      )}

      {Boolean(noteKanji) && (
        <NoteModal
          isOpen={Boolean(noteKanji)}
          kanjiObj={dataset.byKanji[noteKanji]}
          initialNote={state.notes?.[noteKanji] || ''}
          onSave={handleSaveNote}
          onClose={() => setNoteKanji(null)}
        />
      )}

      {feedbackModal.open && (
        <FeedbackModal
          isOpen={feedbackModal.open}
          targetKanji={feedbackModal.k}
          feedbacks={state.feedbacks}
          onAddFeedback={handleAddFeedback}
          onDeleteFeedback={handleDeleteFeedback}
          onClose={() => setFeedbackModal({ open: false, k: '' })}
        />
      )}

      {settingsModal.open && (
        <SettingsBackupModal
          isOpen={settingsModal.open}
          mode={settingsModal.mode}
          state={effectiveState}
          onSaveSettings={(patch) => {
            setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
            if (patch.level) handleChangeLevel(patch.level);
          }}
          onImportState={(imported) => {
            setState(imported);
            const importedLv = imported?.settings?.level;
            if (setLevel && LEVEL_NUM_TO_STR[importedLv]) {
              setLevel(LEVEL_NUM_TO_STR[importedLv]);
            }
          }}
          onOpenProgress={() => setSubTab('progress')}
          onOpenFeedback={() => setFeedbackModal({ open: true, k: '' })}
          onClose={() => setSettingsModal((p) => ({ ...p, open: false }))}
        />
      )}

      {/* Nguồn học liệu modal */}
      {showSourcesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3"
          onClick={() => setShowSourcesModal(false)}
        >
          <div className="kb-card w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Nguồn học liệu &amp; Giấy phép</h3>
            <div className="text-xs text-[var(--kb-muted)] space-y-2 leading-relaxed">
              <p>
                • Dữ liệu 630 chữ Kanji N5–N3 &amp; 2.520 từ/ví dụ từ <b>Kanji Bloom v{dataset.version}</b> (jlpt247.com/hoc-kanji/), phát hành theo giấy phép mở <b>CC BY-SA 4.0</b>.
              </p>
              <p>• Dữ liệu thứ tự nét vẽ từ <b>KanjiVG</b> (giấy phép CC BY-SA 3.0).</p>
              <p>• Dữ liệu âm đọc On/Kun &amp; từ điển tham chiếu từ <b>KANJIDIC2 / JMdict (EDRDG)</b>.</p>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setShowSourcesModal(false)} className="kb-btn-primary px-4 py-1.5 text-sm">
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
