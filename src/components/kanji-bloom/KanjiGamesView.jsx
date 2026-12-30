import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Shuffle,
  Timer,
  Eye,
  Puzzle,
  Grid,
  Compass,
  Trophy,
  History,
  Layers,
  ClipboardCheck,
  PenTool,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import {
  SKILL_IDS,
  makeSrsKey,
  buildSrsQuestion,
  shuffleArr,
} from './kanjiBloomStore';

// Real-world Japanese signbank for "Thám tử Kanji" across 3 scenes
const DETECTIVE_SCENES = [
  {
    scene: 'Nhà ga',
    bg: '#e6f0f4',
    items: [
      { sign: '休憩室', kana: 'きゅうけいしつ', task: 'Bạn cần một chỗ nghỉ giải lao khi chờ tàu.' },
      { sign: '北口', kana: 'きたぐち', task: 'Bạn cần đi ra cửa phía Bắc của nhà ga.' },
      { sign: '切符売場', kana: 'きっぷうりば', task: 'Bạn muốn mua vé tàu trước khi qua cổng.' },
      { sign: '乗車口', kana: 'じょうしゃぐち', task: 'Bạn tìm đúng cửa xếp hàng để lên tàu.' },
      { sign: '非常口', kana: 'ひじょうぐち', task: 'Bạn cần nhận diện lối thoát hiểm khẩn cấp.' },
      { sign: '禁煙', kana: 'きんえん', task: 'Biển báo khu vực cấm hút thuốc.' },
      { sign: '出口', kana: 'でぐち', task: 'Bạn đã tới nơi và muốn tìm lối ra khỏi ga.' },
      { sign: '待合室', kana: 'まちあいしつ', task: 'Bạn muốn ngồi trong phòng chờ có ghế.' },
    ],
  },
  {
    scene: 'Quán ăn',
    bg: '#fff3e8',
    items: [
      { sign: '営業中', kana: 'えいぎょうちゅう', task: 'Kiểm tra xem quán ăn hiện đang mở cửa phục vụ không.' },
      { sign: '定休日', kana: 'ていきゅうび', task: 'Biển báo ngày nghỉ định kỳ của quán.' },
      { sign: '満席', kana: 'まんせき', task: 'Quán đã hết bàn trống.' },
      { sign: '会計', kana: 'かいけい', task: 'Bạn ăn xong và muốn đi ra quầy thanh toán.' },
      { sign: '予約席', kana: 'よやくせき', task: 'Bàn này đã được khách đặt trước.' },
      { sign: '半額', kana: 'はんがく', task: 'Món ăn đang được giảm một nửa giá.' },
      { sign: '新発売', kana: 'しんはつばい', task: 'Biển giới thiệu món mới ra mắt.' },
      { sign: '手洗', kana: 'てあらい', task: 'Bạn cần tìm chỗ rửa tay / nhà vệ sinh.' },
    ],
  },
  {
    scene: 'Văn phòng',
    bg: '#e7f2e9',
    items: [
      { sign: '会議室', kana: 'かいぎしつ', task: 'Bạn cần vào phòng họp cho buổi báo cáo.' },
      { sign: '受付', kana: 'うけつけ', task: 'Khách mới đến cần liên hệ ở quầy lễ tân.' },
      { sign: '立入禁止', kana: 'たちいりきんし', task: 'Khu vực cấm người không phận sự đi vào.' },
      { sign: '使用中', kana: 'しようちゅう', task: 'Phòng này hiện đang có người sử dụng.' },
      { sign: '書類', kana: 'しょるい', task: 'Kệ đựng hồ sơ và tài liệu văn phòng.' },
      { sign: '資料室', kana: 'しりょうしつ', task: 'Phòng lưu trữ tư liệu tham khảo.' },
      { sign: '社外秘', kana: 'しゃがいひ', task: 'Tài liệu bảo mật nội bộ công ty.' },
      { sign: '出入口', kana: 'でいりぐち', task: 'Cửa ra vào chung của tòa nhà.' },
    ],
  },
];

// Helper to split KanjiVG strokes into 2 visual halves for "Ghép thành phần"
function splitStrokeParts(paths = []) {
  if (!paths || paths.length < 3) return null;
  const mid = Math.max(1, Math.floor(paths.length / 2));
  return {
    partA: paths.slice(0, mid),
    partB: paths.slice(mid),
  };
}

function StrokeFragmentSvg({ paths = [], color = '#233e35', size = 76 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 109 109" className="mx-auto">
      <rect x="2" y="2" width="105" height="105" rx="8" fill="#fffcf6" stroke="#e4e5dc" strokeWidth="2" />
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          fill="none"
          stroke={color}
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

export default function KanjiGamesView({
  state,
  dataset,
  activeLevel,
  onChangeLevel,
  initialQuickGame,
  onClearQuickGame,
  onRecordGameResult,
  onSaveGameHistory,
  onOpenWriting,
  onStartFlashcards,
  onStartGroupQuiz,
}) {
  const [scope, setScope] = useState('all'); // 'all' | 'learned' | 'saved' | 'weak' | 'custom'
  const [customSet, setCustomSet] = useState([]);
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Active game session state
  const [activeGame, setActiveGame] = useState(null); // { id, mode, ... }
  const [modePrompt, setModePrompt] = useState(null); // 'pairs' | 'reflex'

  const levelChars = useMemo(() => dataset.byLevel[activeLevel] || dataset.byLevel[5], [dataset, activeLevel]);

  const weakKanjiSet = useMemo(() => {
    const set = new Set();
    Object.values(state.srs || {}).forEach((r) => {
      if (r && r.k && ((r.wrongCount || 0) > 0 || (r.assistedCount || 0) > 0)) {
        set.add(r.k);
      }
    });
    return set;
  }, [state.srs]);

  const scopedPool = useMemo(() => {
    if (scope === 'learned') {
      const f = levelChars.filter((c) => state.learned[c.k]);
      return f.length >= 5 ? f : levelChars;
    }
    if (scope === 'saved') {
      const f = levelChars.filter((c) => state.savedKanji.includes(c.k));
      return f.length >= 5 ? f : levelChars;
    }
    if (scope === 'weak') {
      const f = levelChars.filter((c) => weakKanjiSet.has(c.k));
      return f.length >= 5 ? f : levelChars;
    }
    if (scope === 'custom' && customSet.length >= 4) {
      return customSet.map((k) => dataset.byKanji[k]).filter(Boolean);
    }
    return levelChars;
  }, [scope, levelChars, state.learned, state.savedKanji, weakKanjiSet, customSet, dataset.byKanji]);

  // Launch quick game from Home shortcuts
  useEffect(() => {
    if (!initialQuickGame) return;
    if (initialQuickGame === 'parts') startPartsGame();
    else if (initialQuickGame === 'detective') startDetectiveGame();
    onClearQuickGame?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuickGame]);

  // ---- Game Starters ----
  const startPairsGame = (mode = 'hv') => {
    setModePrompt(null);
    const chosen = shuffleArr(scopedPool).slice(0, 5);
    const rightCol = shuffleArr(
      chosen.map((c) => ({ k: c.k, label: mode === 'hv' ? c.hv : c.vi }))
    );
    setActiveGame({
      id: 'pairs',
      title: mode === 'hv' ? 'Ghép cặp · Âm Hán Việt' : 'Ghép cặp · Nghĩa tiếng Việt',
      mode,
      left: chosen,
      right: rightCol,
      selectedLeft: null,
      matched: [],
      firstTryFailed: {},
      wrongItems: [],
      hintMsg: 'Chọn 1 chữ Kanji bên trái rồi chọn ô tương ứng bên phải.',
      done: false,
    });
  };

  const startReflexGame = (timed = true) => {
    setModePrompt(null);
    const baseKanji = shuffleArr(scopedPool).slice(0, 10);
    const qs = [];
    baseKanji.forEach((c) => {
      SKILL_IDS.forEach((sk) => {
        const q = buildSrsQuestion(
          { key: makeSrsKey(c.k, sk, sk === 'reading' || sk === 'context' ? 0 : null), k: c.k, skill: sk, wordIdx: sk === 'reading' || sk === 'context' ? 0 : null },
          dataset
        );
        if (q) qs.push(q);
      });
    });
    const finalQs = shuffleArr(qs).slice(0, timed ? 70 : 10);
    setActiveGame({
      id: 'reflex',
      title: timed ? 'Phản xạ 60 giây' : 'Phản xạ · Không đếm giờ',
      timed,
      timeLeft: timed ? 60 : null,
      questions: finalQs,
      idx: 0,
      selected: null,
      score: 0,
      answeredCount: 0,
      wrongItems: [],
      done: false,
    });
  };

  const startConfusableGame = () => {
    const cands = shuffleArr(scopedPool.filter((c) => c.other && c.other !== c.k)).slice(0, 5);
    const qs = cands.map((c) => ({
      c,
      options: shuffleArr([c.k, c.other]),
    }));
    setActiveGame({
      id: 'confusable',
      title: 'Chữ dễ nhầm',
      questions: qs,
      idx: 0,
      selected: null,
      score: 0,
      wrongItems: [],
      done: false,
    });
  };

  const startPartsGame = () => {
    const valid = shuffleArr(
      scopedPool.filter((c) => (dataset.strokes?.[c.k]?.length || 0) >= 4)
    ).slice(0, 5);
    const qs = valid.map((c) => {
      const sp = splitStrokeParts(dataset.strokes[c.k]);
      const decoyCand = scopedPool.find((x) => x.k !== c.k && (dataset.strokes?.[x.k]?.length || 0) >= 4) || dataset.chars[0];
      const decoySp = splitStrokeParts(dataset.strokes[decoyCand.k]) || { partA: dataset.strokes[decoyCand.k] || [] };
      const options = shuffleArr([
        { id: 'A', paths: sp.partA },
        { id: 'B', paths: sp.partB },
        { id: 'D', paths: decoySp.partA },
      ]);
      return { c, options };
    });
    setActiveGame({
      id: 'parts',
      title: 'Ghép thành phần',
      questions: qs,
      idx: 0,
      picked: [], // ['A', 'B']
      result: null, // 'ok' | 'wrong'
      score: 0,
      wrongItems: [],
      done: false,
    });
  };

  const startOddOneGame = () => {
    const cands = shuffleArr(scopedPool.filter((c) => c.other && c.other !== c.k)).slice(0, 5);
    const qs = cands.map((c) => {
      const targetPos = Math.floor(Math.random() * 16);
      const grid = Array.from({ length: 16 }, (_, i) => (i === targetPos ? c.k : c.other));
      return { c, targetPos, grid };
    });
    setActiveGame({
      id: 'odd',
      title: 'Tìm chữ khác biệt',
      questions: qs,
      idx: 0,
      pickedIdx: null,
      score: 0,
      wrongItems: [],
      done: false,
    });
  };

  const startDetectiveGame = () => {
    const qs = [];
    for (let r = 0; r < 2; r++) {
      DETECTIVE_SCENES.forEach((sc) => {
        const shuffled = shuffleArr(sc.items);
        const target = shuffled[0];
        const choices = shuffleArr(shuffled.slice(0, 4));
        qs.push({ scene: sc.scene, bg: sc.bg, target, choices });
      });
    }
    setActiveGame({
      id: 'detective',
      title: 'Thám tử Kanji',
      questions: qs.slice(0, 6),
      idx: 0,
      selected: null,
      score: 0,
      wrongItems: [],
      done: false,
    });
  };

  const startBossGame = () => {
    const picked = shuffleArr(scopedPool).slice(0, 10);
    const qs = picked
      .map((c, i) => {
        const sk = SKILL_IDS[i % SKILL_IDS.length];
        return buildSrsQuestion(
          { key: makeSrsKey(c.k, sk, sk === 'reading' || sk === 'context' ? 0 : null), k: c.k, skill: sk, wordIdx: sk === 'reading' || sk === 'context' ? 0 : null },
          dataset
        );
      })
      .filter(Boolean);
    setActiveGame({
      id: 'boss',
      title: 'Thử thách cuối chương',
      questions: qs,
      idx: 0,
      selected: null,
      score: 0,
      wrongItems: [],
      done: false,
    });
  };

  // Timer for Phản xạ 60 giây
  const timerRef = useRef(null);
  useEffect(() => {
    if (activeGame?.id === 'reflex' && activeGame.timed && !activeGame.done) {
      timerRef.current = setInterval(() => {
        setActiveGame((prev) => {
          if (!prev || prev.done) return prev;
          if (prev.timeLeft <= 1) {
            clearInterval(timerRef.current);
            onSaveGameHistory?.({
              gameId: 'reflex',
              title: prev.title,
              level: activeLevel,
              score: prev.score,
              total: Math.max(1, prev.answeredCount),
              wrongKanji: prev.wrongItems,
              playedAt: Date.now(),
            });
            return { ...prev, timeLeft: 0, done: true };
          }
          return { ...prev, timeLeft: prev.timeLeft - 1 };
        });
      }, 1000);
      return () => clearInterval(timerRef.current);
    }
  }, [activeGame?.id, activeGame?.timed, activeGame?.done, activeLevel, onSaveGameHistory]);

  const finishAndRecordGame = (gameObj, finalScore, finalTotal, wrongList) => {
    onSaveGameHistory?.({
      gameId: gameObj.id,
      title: gameObj.title,
      level: activeLevel,
      score: finalScore,
      total: finalTotal,
      wrongKanji: wrongList,
      playedAt: Date.now(),
    });
  };

  // ==================== ACTIVE GAME MODAL ====================
  const renderActiveGameModal = () => {
    if (!activeGame) return null;

    if (activeGame.done) {
      const total =
        activeGame.id === 'pairs'
          ? activeGame.left.length
          : activeGame.id === 'reflex' && activeGame.timed
          ? activeGame.answeredCount
          : activeGame.questions?.length || 1;
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn">
          <div className="kb-card w-full max-w-md p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center mx-auto text-2xl font-bold">
              {activeGame.score}/{total}
            </div>
            <h3 className="kb-serif text-2xl font-bold text-[var(--kb-text)]">{activeGame.title}</h3>
            <p className="text-sm text-[var(--kb-muted)]">
              Bạn trả lời đúng <b>{activeGame.score}</b> / {total} câu (+1 XP cho mỗi mục đúng mới trong ngày; các câu sai đã tự động xếp lịch ôn sau 10 phút).
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {activeGame.wrongItems?.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const qs = activeGame.wrongItems
                      .map((k) => buildSrsQuestion({ key: makeSrsKey(k, 'hv'), k, skill: 'hv', wordIdx: null }, dataset))
                      .filter(Boolean);
                    setActiveGame(null);
                    if (qs.length) onStartGroupQuiz(qs, 'Ôn câu sai từ trò chơi');
                  }}
                  className="kb-btn-outline px-4 py-2 text-sm"
                >
                  Ôn câu sai ({activeGame.wrongItems.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="kb-btn-primary px-5 py-2 text-sm"
              >
                Về Sân chơi
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn">
        <div className="kb-card w-full max-w-xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
          {/* Top Game Header */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">{activeGame.title}</h3>
              {activeGame.id !== 'pairs' && (
                <p className="text-xs text-[var(--kb-muted)]">
                  Câu {activeGame.idx + 1} / {activeGame.questions.length} · Điểm: <b>{activeGame.score}</b>
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activeGame.id === 'reflex' && activeGame.timed && (
                <span
                  className={`px-3 py-1 rounded-xl text-sm font-bold ${
                    activeGame.timeLeft <= 10
                      ? 'bg-[#fbe6e1] text-[#aa392f] animate-pulse'
                      : 'bg-[var(--kb-green-soft)] text-[var(--kb-green)]'
                  }`}
                >
                  {activeGame.timeLeft}s
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)]"
              >
                <X className="w-5 h-5 text-[var(--kb-muted)]" />
              </button>
            </div>
          </div>

          {/* 1. GHÉP CẶP */}
          {activeGame.id === 'pairs' && (
            <div className="space-y-4">
              <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--kb-green)] transition-all"
                  style={{ width: `${(activeGame.matched.length / activeGame.left.length) * 100}%` }}
                />
              </div>
              <p className="text-xs text-[var(--kb-muted)]">{activeGame.hintMsg}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  {activeGame.left.map((c) => {
                    const isMatched = activeGame.matched.includes(c.k);
                    const isSel = activeGame.selectedLeft === c.k;
                    return (
                      <button
                        key={c.k}
                        type="button"
                        disabled={isMatched}
                        onClick={() => setActiveGame((p) => ({ ...p, selectedLeft: c.k }))}
                        className={`w-full py-3 rounded-xl border kb-kanji-font text-3xl transition-all ${
                          isMatched
                            ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] opacity-60'
                            : isSel
                            ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                            : 'bg-[var(--kb-tile-bg)] border-[var(--kb-border-strong)] text-[var(--kb-text)]'
                        }`}
                      >
                        {c.k}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  {activeGame.right.map((r) => {
                    const isMatched = activeGame.matched.includes(r.k);
                    return (
                      <button
                        key={r.k}
                        type="button"
                        disabled={isMatched || !activeGame.selectedLeft}
                        onClick={() => {
                          if (!activeGame.selectedLeft) return;
                          const ok = activeGame.selectedLeft === r.k;
                          const targetK = activeGame.selectedLeft;
                          if (ok) {
                            const nextMatched = [...activeGame.matched, targetK];
                            const counted = !activeGame.firstTryFailed[targetK];
                            onRecordGameResult({ key: makeSrsKey(targetK, activeGame.mode === 'hv' ? 'hv' : 'meaning'), k: targetK, skill: activeGame.mode === 'hv' ? 'hv' : 'meaning', wordIdx: null }, { correct: true, isGame: true });
                            const isDone = nextMatched.length >= activeGame.left.length;
                            const finalScore = nextMatched.filter((mk) => !activeGame.firstTryFailed[mk]).length;
                            if (isDone) finishAndRecordGame(activeGame, finalScore, activeGame.left.length, activeGame.wrongItems);
                            setActiveGame((p) => ({
                              ...p,
                              matched: nextMatched,
                              selectedLeft: null,
                              score: finalScore,
                              hintMsg: counted ? `Chính xác! ${targetK} — ${r.label}` : `Đúng rồi! ${targetK} — ${r.label}`,
                              done: isDone,
                            }));
                          } else {
                            onRecordGameResult({ key: makeSrsKey(targetK, activeGame.mode === 'hv' ? 'hv' : 'meaning'), k: targetK, skill: activeGame.mode === 'hv' ? 'hv' : 'meaning', wordIdx: null }, { correct: false, isGame: true });
                            setActiveGame((p) => ({
                              ...p,
                              firstTryFailed: { ...p.firstTryFailed, [targetK]: true },
                              wrongItems: p.wrongItems.includes(targetK) ? p.wrongItems : [...p.wrongItems, targetK],
                              hintMsg: `Chưa khớp giữa ${targetK} và "${r.label}". Thử lại nhé!`,
                            }));
                          }
                        }}
                        className={`w-full py-3.5 px-3 rounded-xl border text-sm font-semibold transition-all ${
                          isMatched
                            ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] opacity-60'
                            : 'bg-[var(--kb-surface)] border-[var(--kb-border-strong)] hover:border-[var(--kb-green)] text-[var(--kb-text)]'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 2. PHẢN XẠ 60 GIÂY & 7. THỬ THÁCH CUỐI CHƯƠNG */}
          {(activeGame.id === 'reflex' || activeGame.id === 'boss') && (() => {
            const q = activeGame.questions[activeGame.idx];
            const answered = activeGame.selected !== null;
            return (
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--kb-green)]">{q.skillLabel}</p>
                <div className="p-5 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] text-center">
                  {q.stemKanji && <div className="kb-kanji-font text-6xl text-[var(--kb-text)]">{q.stemKanji}</div>}
                  {q.stem && <div className="text-xl font-bold text-[var(--kb-text)]">{q.stem}</div>}
                  {q.stemWord && <div className="kb-kanji-font text-3xl font-bold text-[var(--kb-text)] mb-1">{q.stemWord}</div>}
                  {q.stemSentence && <div className="kb-jp-sans text-base text-[var(--kb-text)]">{q.stemSentence}</div>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, oi) => {
                    let cls = 'bg-[var(--kb-surface)] border-[var(--kb-border-strong)] hover:border-[var(--kb-green)]';
                    if (answered) {
                      if (opt === q.answer) cls = 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] font-bold';
                      else if (opt === activeGame.selected) cls = 'bg-[var(--kb-err-bg)] border-rose-400 text-[var(--kb-err-text)]';
                      else cls = 'opacity-50 border-[var(--kb-border)]';
                    }
                    return (
                      <button
                        key={oi}
                        type="button"
                        disabled={answered}
                        onClick={() => {
                          const ok = opt === q.answer;
                          onRecordGameResult(q.item, { correct: ok, isGame: true });
                          const nextScore = activeGame.score + (ok ? 1 : 0);
                          const nextWrong = ok || activeGame.wrongItems.includes(q.kanjiObj.k) ? activeGame.wrongItems : [...activeGame.wrongItems, q.kanjiObj.k];
                          const nextAnsCnt = (activeGame.answeredCount || 0) + 1;

                          setActiveGame((p) => ({
                            ...p,
                            selected: opt,
                            score: nextScore,
                            answeredCount: nextAnsCnt,
                            wrongItems: nextWrong,
                          }));

                          if (activeGame.id === 'reflex' && activeGame.timed) {
                            setTimeout(() => {
                              setActiveGame((p) => {
                                if (!p || p.done) return p;
                                if (p.idx + 1 >= p.questions.length) {
                                  finishAndRecordGame(p, p.score, p.answeredCount, p.wrongItems);
                                  return { ...p, done: true };
                                }
                                return { ...p, idx: p.idx + 1, selected: null };
                              });
                            }, 750);
                          }
                        }}
                        className={`px-4 py-3 rounded-xl border text-left transition-all ${cls} ${q.isKanjiOptions ? 'kb-kanji-font text-2xl text-center' : 'kb-jp-sans text-sm font-medium'}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {answered && !(activeGame.id === 'reflex' && activeGame.timed) && (
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <p className="text-xs text-[var(--kb-muted)]">{q.explanation}</p>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeGame.idx + 1 >= activeGame.questions.length) {
                          finishAndRecordGame(activeGame, activeGame.score, activeGame.questions.length, activeGame.wrongItems);
                          setActiveGame((p) => ({ ...p, done: true }));
                        } else {
                          setActiveGame((p) => ({ ...p, idx: p.idx + 1, selected: null }));
                        }
                      }}
                      className="kb-btn-primary px-4 py-2 text-sm shrink-0"
                    >
                      Tiếp
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 3. CHỮ DỄ NHẦM */}
          {activeGame.id === 'confusable' && (() => {
            const q = activeGame.questions[activeGame.idx];
            const answered = activeGame.selected !== null;
            return (
              <div className="space-y-4 text-center">
                <p className="text-sm text-[var(--kb-muted)]">Chọn đúng chữ Kanji ứng với:</p>
                <div className="text-2xl font-bold text-[var(--kb-text)]">
                  {q.c.hv.toUpperCase()} · {q.c.vi}
                </div>
                <div className="grid grid-cols-2 gap-4 py-2">
                  {q.options.map((opt) => {
                    let cls = 'bg-[var(--kb-tile-bg)] border-[var(--kb-border-strong)] hover:border-[var(--kb-green)]';
                    if (answered) {
                      if (opt === q.c.k) cls = 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)]';
                      else if (opt === activeGame.selected) cls = 'bg-[var(--kb-err-bg)] border-rose-400 text-[var(--kb-err-text)]';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={answered}
                        onClick={() => {
                          const ok = opt === q.c.k;
                          onRecordGameResult({ key: makeSrsKey(q.c.k, 'form'), k: q.c.k, skill: 'form', wordIdx: null }, { correct: ok, isGame: true });
                          setActiveGame((p) => ({
                            ...p,
                            selected: opt,
                            score: p.score + (ok ? 1 : 0),
                            wrongItems: ok || p.wrongItems.includes(q.c.k) ? p.wrongItems : [...p.wrongItems, q.c.k],
                          }));
                        }}
                        className={`py-7 rounded-2xl border kb-kanji-font text-6xl transition-all ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {answered && (
                  <div className="p-4 rounded-xl bg-[var(--kb-hint-bg)] text-left text-xs text-[var(--kb-text)] space-y-2">
                    <div className="font-bold text-[var(--kb-hint-text)]">Phân biệt {q.c.k} và {q.c.other}:</div>
                    <p>{q.c.diff}</p>
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (activeGame.idx + 1 >= activeGame.questions.length) {
                            finishAndRecordGame(activeGame, activeGame.score, activeGame.questions.length, activeGame.wrongItems);
                            setActiveGame((p) => ({ ...p, done: true }));
                          } else {
                            setActiveGame((p) => ({ ...p, idx: p.idx + 1, selected: null }));
                          }
                        }}
                        className="kb-btn-primary px-4 py-1.5 text-xs"
                      >
                        Câu tiếp
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 4. GHÉP THÀNH PHẦN */}
          {activeGame.id === 'parts' && (() => {
            const q = activeGame.questions[activeGame.idx];
            return (
              <div className="space-y-4 text-center">
                <p className="text-sm text-[var(--kb-muted)]">
                  Chọn <b>2 mảnh nét theo đúng thứ tự viết</b> (nửa đầu → nửa sau) để ghép thành chữ:
                </p>
                <div className="text-2xl font-bold text-[var(--kb-text)]">
                  {q.c.hv.toUpperCase()} · {q.c.vi}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {q.options.map((opt) => {
                    const pickPos = activeGame.picked.indexOf(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={Boolean(activeGame.result) || pickPos !== -1}
                        onClick={() => {
                          const nextPicked = [...activeGame.picked, opt.id];
                          if (nextPicked.length === 2) {
                            const ok = nextPicked[0] === 'A' && nextPicked[1] === 'B';
                            onRecordGameResult({ key: makeSrsKey(q.c.k, 'form'), k: q.c.k, skill: 'form', wordIdx: null }, { correct: ok, isGame: true });
                            setActiveGame((p) => ({
                              ...p,
                              picked: nextPicked,
                              result: ok ? 'ok' : 'wrong',
                              score: p.score + (ok ? 1 : 0),
                              wrongItems: ok || p.wrongItems.includes(q.c.k) ? p.wrongItems : [...p.wrongItems, q.c.k],
                            }));
                          } else {
                            setActiveGame((p) => ({ ...p, picked: nextPicked }));
                          }
                        }}
                        className={`p-3 rounded-2xl border relative transition-all ${
                          pickPos !== -1
                            ? 'border-[var(--kb-green)] ring-2 ring-[var(--kb-green)]/30 bg-[var(--kb-green-soft)]'
                            : 'border-[var(--kb-border-strong)] bg-[var(--kb-surface)] hover:border-[var(--kb-green)]'
                        }`}
                      >
                        {pickPos !== -1 && (
                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[var(--kb-green)] text-white text-xs font-bold flex items-center justify-center">
                            {pickPos + 1}
                          </span>
                        )}
                        <StrokeFragmentSvg paths={opt.paths} />
                      </button>
                    );
                  })}
                </div>
                {activeGame.result && (
                  <div
                    className={`p-3.5 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                      activeGame.result === 'ok'
                        ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)]'
                        : 'bg-[var(--kb-err-bg)] border-rose-300 text-[var(--kb-err-text)]'
                    }`}
                  >
                    <div className="text-left">
                      <b>{activeGame.result === 'ok' ? 'Ghép chính xác!' : 'Chưa đúng thứ tự mảnh nét.'}</b> Chữ hoàn chỉnh: <span className="kb-kanji-font text-xl font-bold">{q.c.k}</span> ({q.c.parts})
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeGame.idx + 1 >= activeGame.questions.length) {
                          finishAndRecordGame(activeGame, activeGame.score, activeGame.questions.length, activeGame.wrongItems);
                          setActiveGame((p) => ({ ...p, done: true }));
                        } else {
                          setActiveGame((p) => ({ ...p, idx: p.idx + 1, picked: [], result: null }));
                        }
                      }}
                      className="kb-btn-primary px-4 py-1.5 text-xs shrink-0"
                    >
                      Tiếp
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 5. TÌM CHỮ KHÁC BIỆT (4x4 grid) */}
          {activeGame.id === 'odd' && (() => {
            const q = activeGame.questions[activeGame.idx];
            const answered = activeGame.pickedIdx !== null;
            return (
              <div className="space-y-4 text-center">
                <p className="text-sm text-[var(--kb-muted)]">
                  Tìm chữ <b>{q.c.hv} ({q.c.vi})</b> ẩn trong lưới 16 chữ dưới đây:
                </p>
                <div className="grid grid-cols-4 gap-2 max-w-xs mx-auto">
                  {q.grid.map((ch, gi) => {
                    let cls = 'bg-[var(--kb-tile-bg)] border-[var(--kb-border)] hover:border-[var(--kb-green)]';
                    if (answered) {
                      if (gi === q.targetPos) cls = 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] font-bold';
                      else if (gi === activeGame.pickedIdx) cls = 'bg-[var(--kb-err-bg)] border-rose-400 text-[var(--kb-err-text)]';
                    }
                    return (
                      <button
                        key={gi}
                        type="button"
                        disabled={answered}
                        onClick={() => {
                          const ok = gi === q.targetPos;
                          onRecordGameResult({ key: makeSrsKey(q.c.k, 'form'), k: q.c.k, skill: 'form', wordIdx: null }, { correct: ok, isGame: true });
                          setActiveGame((p) => ({
                            ...p,
                            pickedIdx: gi,
                            score: p.score + (ok ? 1 : 0),
                            wrongItems: ok || p.wrongItems.includes(q.c.k) ? p.wrongItems : [...p.wrongItems, q.c.k],
                          }));
                        }}
                        className={`h-14 rounded-xl border kb-kanji-font text-3xl flex items-center justify-center transition-all ${cls}`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
                {answered && (
                  <div className="flex items-center justify-between pt-2 text-xs text-[var(--kb-muted)]">
                    <span>{q.c.k} ({q.c.hv}) khác với {q.c.other}.</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeGame.idx + 1 >= activeGame.questions.length) {
                          finishAndRecordGame(activeGame, activeGame.score, activeGame.questions.length, activeGame.wrongItems);
                          setActiveGame((p) => ({ ...p, done: true }));
                        } else {
                          setActiveGame((p) => ({ ...p, idx: p.idx + 1, pickedIdx: null }));
                        }
                      }}
                      className="kb-btn-primary px-4 py-1.5 text-xs"
                    >
                      Tiếp
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 6. THÁM TỬ KANJI (Biển báo thực tế) */}
          {activeGame.id === 'detective' && (() => {
            const q = activeGame.questions[activeGame.idx];
            const answered = activeGame.selected !== null;
            return (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-[var(--kb-border)]" style={{ background: q.bg }}>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#145044]">
                    BỐI CẢNH: {q.scene}
                  </span>
                  <p className="text-base font-bold text-[#233e35] mt-1">{q.target.task}</p>
                </div>
                <div className="grid grid-cols-2 gap-3.5">
                  {q.choices.map((ch) => {
                    const isRight = ch.sign === q.target.sign;
                    const isPicked = activeGame.selected === ch.sign;
                    return (
                      <button
                        key={ch.sign}
                        type="button"
                        disabled={answered}
                        onClick={() => {
                          const ok = isRight;
                          setActiveGame((p) => ({
                            ...p,
                            selected: ch.sign,
                            score: p.score + (ok ? 1 : 0),
                          }));
                        }}
                        className={`kb-jp-sign py-5 px-3 text-center transition-all ${
                          answered && isRight ? 'ring-4 ring-emerald-400' : answered && isPicked ? 'ring-4 ring-rose-400 opacity-80' : ''
                        }`}
                      >
                        <div className="kb-jp-sans text-2xl font-bold tracking-widest">{ch.sign}</div>
                        {answered && <div className="text-xs opacity-90 mt-1">{ch.kana}</div>}
                      </button>
                    );
                  })}
                </div>
                {answered && (
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <span className="text-xs font-semibold text-[var(--kb-text)]">
                      {activeGame.selected === q.target.sign ? (
                        <span className="text-[var(--kb-ok-text)] inline-flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> Đúng biển báo: {q.target.sign} ({q.target.kana})</span>
                      ) : (
                        <span className="text-[var(--kb-err-text)] inline-flex items-center gap-1"><AlertCircle className="w-4 h-4" /> Biển đúng là: {q.target.sign} ({q.target.kana})</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeGame.idx + 1 >= activeGame.questions.length) {
                          finishAndRecordGame(activeGame, activeGame.score, activeGame.questions.length, []);
                          setActiveGame((p) => ({ ...p, done: true }));
                        } else {
                          setActiveGame((p) => ({ ...p, idx: p.idx + 1, selected: null }));
                        }
                      }}
                      className="kb-btn-primary px-4 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <span>Tiếp</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    );
  };

  const GAMES = [
    { id: 'pairs', name: 'Ghép cặp', desc: 'Ghép 5 chữ Kanji với âm Hán Việt hoặc nghĩa tương ứng.', icon: Shuffle, onClick: () => setModePrompt('pairs') },
    { id: 'reflex', name: 'Phản xạ 60 giây', desc: 'Trả lời nhanh liên tục trong 60 giây hoặc không giới hạn thời gian.', icon: Timer, onClick: () => setModePrompt('reflex') },
    { id: 'confusable', name: 'Chữ dễ nhầm', desc: 'Phân biệt nhanh cặp chữ có hình dáng gần giống nhau.', icon: Eye, onClick: startConfusableGame },
    { id: 'parts', name: 'Ghép thành phần', desc: 'Chọn 2 mảnh nét vẽ theo đúng thứ tự để ghép thành chữ hoàn chỉnh.', icon: Puzzle, onClick: startPartsGame },
    { id: 'odd', name: 'Tìm chữ khác biệt', desc: 'Tìm 1 chữ Kanji duy nhất ẩn giữa lưới 4×4 chữ dễ nhầm.', icon: Grid, onClick: startOddOneGame },
    { id: 'detective', name: 'Thám tử Kanji', desc: 'Đọc biển báo thực tế tại Nhà ga, Quán ăn và Văn phòng Nhật Bản.', icon: Compass, onClick: startDetectiveGame },
    { id: 'boss', name: 'Thử thách cuối chương', desc: '10 câu hỗn hợp luân phiên qua đủ cả 5 kỹ năng Kanji.', icon: Trophy, onClick: startBossGame },
  ];

  return (
    <>
    <div className="space-y-6 animate-fadeIn">
      {/* Header + Level & Scope */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="kb-serif text-3xl font-bold text-[var(--kb-text)]">Sân chơi Kanji</h1>
          <p className="text-sm text-[var(--kb-muted)] mt-1">
            7 trò chơi luyện phản xạ mặt chữ, ghép nét và biển báo thực tế · Đang dùng <b>{scopedPool.length} chữ N{activeLevel}</b>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {[5, 4, 3].map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => onChangeLevel(lv)}
              className={`px-3.5 py-1.5 rounded-xl text-sm font-bold border ${
                activeLevel === lv
                  ? 'bg-[#265a48] text-white border-[#265a48]'
                  : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
              }`}
            >
              N{lv}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="kb-btn-outline px-3 py-1.5 text-xs inline-flex items-center gap-1"
          >
            <History className="w-3.5 h-3.5" />
            <span>Lịch sử chơi</span>
          </button>
        </div>
      </div>

      {/* 5 Scope Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: 'Cả cấp' },
          { id: 'learned', label: 'Đã học' },
          { id: 'saved', label: 'Đã lưu' },
          { id: 'weak', label: 'Cần củng cố' },
          { id: 'custom', label: `Tự chọn (${customSet.length})` },
        ].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setScope(s.id);
              if (s.id === 'custom') setShowCustomPicker(true);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
              scope === s.id
                ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)] hover:border-[var(--kb-green)]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* 7 Mini-Games Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {GAMES.map((g) => {
          const Icon = g.icon;
          return (
            <button
              key={g.id}
              type="button"
              onClick={g.onClick}
              className="kb-card kb-card-hover p-5 text-left flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[var(--kb-green-soft)] text-[var(--kb-green)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">{g.name}</h3>
                  <p className="text-xs text-[var(--kb-muted)] mt-1 leading-relaxed">{g.desc}</p>
                </div>
              </div>
              <div className="text-xs font-bold text-[var(--kb-green)] flex items-center gap-1">
                <span>Chơi ngay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Luyện thêm (Bottom Section) */}
      <div className="kb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Luyện thêm · N{activeLevel}</h2>
            <p className="text-xs text-[var(--kb-muted)]">Mở nhanh thẻ ghi nhớ, kiểm tra 20 câu hoặc nhấn chữ bất kỳ để luyện viết.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const cards = shuffleArr(scopedPool)
                  .slice(0, 20)
                  .map((c) => buildSrsQuestion({ key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null }, dataset))
                  .filter(Boolean);
                onStartFlashcards(cards);
              }}
              className="kb-btn-outline px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <Layers className="w-4 h-4" />
              <span>Thẻ ghi nhớ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const picked = shuffleArr(scopedPool).slice(0, 10);
                const qs = [];
                picked.forEach((c) => {
                  const q1 = buildSrsQuestion({ key: makeSrsKey(c.k, 'hv'), k: c.k, skill: 'hv', wordIdx: null }, dataset);
                  const q2 = buildSrsQuestion({ key: makeSrsKey(c.k, 'reading', 0), k: c.k, skill: 'reading', wordIdx: 0 }, dataset);
                  if (q1) qs.push(q1);
                  if (q2) qs.push(q2);
                });
                onStartGroupQuiz(shuffleArr(qs), `Kiểm tra 20 câu · N${activeLevel}`);
              }}
              className="kb-btn-primary px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Kiểm tra 20 câu</span>
            </button>
          </div>
        </div>

        {/* Full-level Kanji Grid -> Click opens Luyện viết directly */}
        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-12 gap-1.5 max-h-56 overflow-y-auto p-1">
          {levelChars.map((c) => (
            <button
              key={c.k}
              type="button"
              onClick={() => onOpenWriting(c.k, false)}
              className="p-2 rounded-xl border border-[var(--kb-border)] bg-[var(--kb-tile-bg)] hover:border-[var(--kb-green)] hover:bg-[var(--kb-green-soft)] text-center transition-all"
              title={`Luyện viết ${c.k} (${c.hv})`}
            >
              <div className="kb-kanji-font text-xl text-[var(--kb-text)]">{c.k}</div>
              <div className="text-[9px] text-[var(--kb-muted)] truncate flex items-center justify-center gap-0.5">
                <PenTool className="w-2.5 h-2.5 shrink-0" />
                <span>{c.hv}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
      </div>

      {/* Mode Selection Modal for Ghép cặp & Phản xạ */}
      {modePrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3"
          onClick={() => setModePrompt(null)}
        >
          <div className="kb-card w-full max-w-sm p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
              {modePrompt === 'pairs' ? 'Chọn chế độ Ghép cặp' : 'Chọn chế độ Phản xạ'}
            </h3>
            {modePrompt === 'pairs' ? (
              <div className="space-y-2">
                <button type="button" onClick={() => startPairsGame('hv')} className="kb-btn-primary w-full py-2.5 text-sm">
                  Ghép âm Hán Việt
                </button>
                <button type="button" onClick={() => startPairsGame('meaning')} className="kb-btn-outline w-full py-2.5 text-sm">
                  Ghép nghĩa tiếng Việt
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button type="button" onClick={() => startReflexGame(true)} className="kb-btn-primary w-full py-2.5 text-sm">
                  Chơi 60 giây (đếm ngược)
                </button>
                <button type="button" onClick={() => startReflexGame(false)} className="kb-btn-outline w-full py-2.5 text-sm">
                  Không đếm giờ (10 câu)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Custom Kanji Chip Picker Modal */}
      {showCustomPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3"
          onClick={() => setShowCustomPicker(false)}
        >
          <div className="kb-card w-full max-w-lg p-5 max-h-[85vh] overflow-y-auto space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">
                Tự chọn chữ chơi (chọn ít nhất 4 chữ · đã chọn {customSet.length})
              </h3>
              <button type="button" onClick={() => setShowCustomPicker(false)} className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {levelChars.map((c) => {
                const picked = customSet.includes(c.k);
                return (
                  <button
                    key={c.k}
                    type="button"
                    onClick={() =>
                      setCustomSet((prev) =>
                        prev.includes(c.k) ? prev.filter((x) => x !== c.k) : [...prev, c.k]
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-xl border kb-kanji-font text-lg ${
                      picked
                        ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                        : 'bg-[var(--kb-tile-bg)] border-[var(--kb-border)] text-[var(--kb-text)]'
                    }`}
                  >
                    {c.k}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between pt-2 border-t border-[var(--kb-border)]">
              <button type="button" onClick={() => setCustomSet([])} className="kb-btn-outline px-3 py-1.5 text-xs inline-flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5" /> Xóa chọn
              </button>
              <button type="button" onClick={() => setShowCustomPicker(false)} className="kb-btn-primary px-4 py-1.5 text-sm">
                Xong
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game History Modal */}
      {showHistory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3"
          onClick={() => setShowHistory(false)}
        >
          <div className="kb-card w-full max-w-lg p-5 max-h-[85vh] overflow-y-auto space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Lịch sử chơi (30 lượt gần nhất)</h3>
              <button type="button" onClick={() => setShowHistory(false)} className="p-1"><X className="w-5 h-5" /></button>
            </div>
            {(state.gameHistory || []).length === 0 ? (
              <p className="text-sm text-[var(--kb-muted)] py-6 text-center">Chưa có lượt chơi nào.</p>
            ) : (
              <div className="space-y-2">
                {state.gameHistory.slice(0, 30).map((h, i) => (
                  <div key={i} className="p-3 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-[var(--kb-text)]">{h.title} · N{h.level}</div>
                      <div className="text-[var(--kb-muted)]">{new Date(h.playedAt).toLocaleString('vi-VN')}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--kb-green)]">{h.score}/{h.total}</span>
                      {h.wrongKanji?.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const qs = h.wrongKanji
                              .map((k) => buildSrsQuestion({ key: makeSrsKey(k, 'hv'), k, skill: 'hv', wordIdx: null }, dataset))
                              .filter(Boolean);
                            setShowHistory(false);
                            if (qs.length) onStartGroupQuiz(qs, `Ôn câu sai · ${h.title}`);
                          }}
                          className="kb-btn-outline px-2.5 py-1 text-[11px]"
                        >
                          Ôn câu sai
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {renderActiveGameModal()}
    </>
  );
}
