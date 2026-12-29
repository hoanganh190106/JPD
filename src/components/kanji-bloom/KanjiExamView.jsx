import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Flag,
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  History,
  X,
  RotateCcw,
} from 'lucide-react';
import { makeSrsKey, shuffleArr } from './kanjiBloomStore';

const MONDAI_TYPES = [
  { id: 'reading', label: 'Đọc Kanji · 漢字読み', n5: true },
  { id: 'spelling', label: 'Chọn cách viết · 表記', n5: true },
  { id: 'context', label: 'Từ trong ngữ cảnh · 文脈規定', n5: true },
  { id: 'paraphrase', label: 'Diễn đạt tương đương · 言い換え類義', n5: true },
  { id: 'usage', label: 'Cách dùng từ · 用法', n5: false },
];

function buildExamQuestions(poolKanji, selectedTypes, count, dataset) {
  const allWords = [];
  poolKanji.forEach((c) => {
    (c.words || []).forEach((w, wi) => {
      allWords.push({ c, w, wi });
    });
  });
  const globalWords = [];
  dataset.chars.forEach((c) => {
    (c.words || []).forEach((w, wi) => globalWords.push({ c, w, wi }));
  });

  const pickDistractors = (correctVal, filterFn, extractFn) => {
    const set = new Set([correctVal]);
    const out = [];
    const candidates = shuffleArr(allWords.length >= 20 ? allWords : globalWords);
    for (const item of candidates) {
      if (!filterFn(item)) continue;
      const v = extractFn(item);
      if (v && !set.has(v)) {
        set.add(v);
        out.push(v);
        if (out.length === 3) break;
      }
    }
    return shuffleArr([correctVal, ...out]);
  };

  const generated = [];
  const shuffledWords = shuffleArr(allWords);
  let idx = 0;

  while (generated.length < count && idx < shuffledWords.length * 2) {
    const entry = shuffledWords[idx % shuffledWords.length];
    const type = selectedTypes[generated.length % selectedTypes.length];
    idx++;
    const { c, w, wi } = entry;

    if (type === 'reading') {
      const options = pickDistractors(w.kana, (x) => x.w.w !== w.w, (x) => x.w.kana);
      generated.push({
        qKey: `ex:${c.k}:${wi}:reading`,
        type,
        typeLabel: 'Đọc Kanji · 漢字読み',
        lv: c.lv,
        k: c.k,
        wordIdx: wi,
        prompt: 'Chọn cách đọc đúng của phần gạch chân:',
        stemBefore: w.jp.includes(w.w) ? w.jp.split(w.w)[0] : '',
        stemMark: w.w,
        stemAfter: w.jp.includes(w.w) ? w.jp.split(w.w).slice(1).join(w.w) : ` (${w.jp})`,
        options,
        answer: w.kana,
        shortOptions: true,
        explanation: `${w.w} đọc là ${w.kana} (${w.vi}). Dịch câu: ${w.vn}`,
      });
    } else if (type === 'spelling') {
      const options = pickDistractors(w.w, (x) => x.w.w !== w.w, (x) => x.w.w);
      const sentenceWithKana = w.jp.includes(w.w) ? w.jp : `${w.w}：${w.jp}`;
      const parts = sentenceWithKana.includes(w.w) ? sentenceWithKana.split(w.w) : ['', ` — ${w.jp}`];
      generated.push({
        qKey: `ex:${c.k}:${wi}:spelling`,
        type,
        typeLabel: 'Chọn cách viết · 表記',
        lv: c.lv,
        k: c.k,
        wordIdx: wi,
        prompt: 'Chọn cách viết Kanji đúng của phần gạch chân:',
        stemBefore: parts[0],
        stemMark: w.kana,
        stemAfter: parts.slice(1).join(w.kana),
        options,
        answer: w.w,
        shortOptions: true,
        explanation: `${w.kana} viết bằng Kanji là ${w.w} (${w.hv ? `${w.hv} · ` : ''}${w.vi}).`,
      });
    } else if (type === 'context') {
      const blank = w.jp.includes(w.w) ? w.jp.replace(w.w, '（　　　）') : `（　　　）：${w.jp}`;
      const options = pickDistractors(w.w, (x) => x.w.w !== w.w, (x) => x.w.w);
      generated.push({
        qKey: `ex:${c.k}:${wi}:context`,
        type,
        typeLabel: 'Từ trong ngữ cảnh · 文脈規定',
        lv: c.lv,
        k: c.k,
        wordIdx: wi,
        prompt: 'Chọn từ thích hợp điền vào chỗ trống:',
        stemBefore: blank,
        stemMark: '',
        stemAfter: '',
        options,
        answer: w.w,
        shortOptions: true,
        explanation: `Điền ${w.w} (${w.kana} · ${w.vi}). Nghĩa câu: ${w.vn}`,
      });
    } else if (type === 'paraphrase') {
      const options = pickDistractors(w.vi, (x) => x.w.w !== w.w, (x) => x.w.vi);
      generated.push({
        qKey: `ex:${c.k}:${wi}:paraphrase`,
        type,
        typeLabel: 'Diễn đạt tương đương · 言い換え類義',
        lv: c.lv,
        k: c.k,
        wordIdx: wi,
        prompt: 'Chọn nghĩa gần nhất với từ được gạch chân trong câu:',
        stemBefore: w.jp.includes(w.w) ? w.jp.split(w.w)[0] : '',
        stemMark: w.w,
        stemAfter: w.jp.includes(w.w) ? w.jp.split(w.w).slice(1).join(w.w) : ` — ${w.jp}`,
        options,
        answer: w.vi,
        shortOptions: false,
        explanation: `${w.w} (${w.kana}) nghĩa là "${w.vi}". Câu ví dụ: ${w.vn}`,
      });
    } else {
      // usage (N4/N3): pick sentence that uses target word properly
      const wrongSents = pickDistractors(w.jp, (x) => x.w.w !== w.w && x.w.jp.includes(x.w.w), (x) =>
        x.w.jp.replace(x.w.w, w.w)
      );
      generated.push({
        qKey: `ex:${c.k}:${wi}:usage`,
        type,
        typeLabel: 'Cách dùng từ · 用法',
        lv: c.lv,
        k: c.k,
        wordIdx: wi,
        prompt: 'Chọn câu sử dụng đúng từ sau:',
        stemBefore: '',
        stemMark: `${w.w}（${w.kana}）`,
        stemAfter: '',
        options: wrongSents,
        answer: w.jp,
        shortOptions: false,
        explanation: `Câu dùng đúng: ${w.jp} (${w.vn}) — ${w.w} có nghĩa là "${w.vi}".`,
      });
    }
  }
  return generated;
}

export default function KanjiExamView({
  state,
  dataset,
  prefillConfig, // optional { level, n3SubTab, groupIdx } from Lộ trình
  onClearPrefill,
  onSubmitExam,
}) {
  const [examLevel, setExamLevel] = useState('5'); // '5' | '4' | '3' | 'all'
  const [selectedTypes, setSelectedTypes] = useState(['reading', 'spelling', 'context', 'paraphrase']);
  const [scope, setScope] = useState('all'); // 'all' | 'ch1' | 'ch2' | 'learned' | 'wrong' | 'g:N' | 'bu:N'
  const [length, setLength] = useState(10); // 10 | 20
  const [secPerQ, setSecPerQ] = useState(0); // 0 | 45 | 60

  const [session, setSession] = useState(null); // { questions, answers, flagged, curIdx, endAt, submitted }
  const [reviewFilter, setReviewFilter] = useState('all'); // 'all' | 'wrong' | 'blank'
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [nowTs, setNowTs] = useState(Date.now());

  useEffect(() => {
    if (!prefillConfig) return;
    setExamLevel(String(prefillConfig.level || 5));
    if (prefillConfig.groupIdx !== null && prefillConfig.groupIdx !== undefined) {
      setScope(prefillConfig.n3SubTab === 'bu' ? `bu:${prefillConfig.groupIdx}` : `g:${prefillConfig.groupIdx}`);
    } else {
      setScope('all');
    }
    onClearPrefill?.();
  }, [prefillConfig, onClearPrefill]);

  // Adjust available types when level switches to N5
  const availableTypes = useMemo(
    () => (examLevel === '5' ? MONDAI_TYPES.filter((t) => t.n5) : MONDAI_TYPES),
    [examLevel]
  );

  useEffect(() => {
    const validIds = new Set(availableTypes.map((t) => t.id));
    setSelectedTypes((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length ? next : availableTypes.map((t) => t.id);
    });
  }, [availableTypes]);

  const baseLevelList = useMemo(() => {
    if (examLevel === 'all') return dataset.chars;
    return dataset.byLevel[Number(examLevel)] || dataset.byLevel[5];
  }, [examLevel, dataset]);

  const groupCount = Math.ceil(baseLevelList.length / 10);

  const scopedKanji = useMemo(() => {
    if (scope === 'all') return baseLevelList;
    if (scope === 'ch1') return baseLevelList.slice(0, Math.ceil(baseLevelList.length / 2));
    if (scope === 'ch2') return baseLevelList.slice(Math.ceil(baseLevelList.length / 2));
    if (scope === 'learned') {
      const l = baseLevelList.filter((c) => state.learned[c.k]);
      return l.length ? l : baseLevelList;
    }
    if (scope === 'wrong') {
      const wrongSet = new Set(state.unresolvedExamWrong || []);
      const w = baseLevelList.filter((c) => wrongSet.has(c.k));
      return w.length ? w : baseLevelList;
    }
    if (scope.startsWith('g:')) {
      const gi = Number(scope.slice(2));
      return baseLevelList.slice(gi * 10, gi * 10 + 10);
    }
    if (scope.startsWith('bu:')) {
      const gi = Number(scope.slice(3));
      return dataset.n3Overlap.slice(gi * 10, gi * 10 + 10);
    }
    return baseLevelList;
  }, [scope, baseLevelList, state.learned, state.unresolvedExamWrong, dataset.n3Overlap]);

  // Countdown tick
  const timerRef = useRef(null);
  useEffect(() => {
    if (session && !session.submitted && session.endAt) {
      timerRef.current = setInterval(() => {
        const t = Date.now();
        setNowTs(t);
        if (t >= session.endAt) {
          clearInterval(timerRef.current);
          handleFinalizeExam(session);
        }
      }, 500);
      return () => clearInterval(timerRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.submitted, session?.endAt]);

  const startExam = (customQuestions = null) => {
    const qs =
      customQuestions ||
      buildExamQuestions(scopedKanji, selectedTypes, length, dataset);
    if (!qs.length) return;
    const totalSec = secPerQ > 0 ? secPerQ * qs.length : 0;
    const endAt = totalSec > 0 ? Date.now() + totalSec * 1000 : null;
    setNowTs(Date.now());
    setReviewFilter('all');
    setSession({
      questions: qs,
      answers: {},
      flagged: {},
      curIdx: 0,
      endAt,
      startedAt: Date.now(),
      submitted: false,
    });
  };

  const handleFinalizeExam = (curSession) => {
    if (!curSession || curSession.submitted) return;
    setShowSubmitConfirm(false);
    const qs = curSession.questions;
    let correct = 0;
    const srsUpdates = [];
    const wrongKanji = [];
    const byType = {};
    const byLevel = {};

    qs.forEach((q, i) => {
      const ans = curSession.answers[i];
      const ok = ans === q.answer;
      if (ok) correct++;
      else wrongKanji.push(q.k);

      if (!byType[q.typeLabel]) byType[q.typeLabel] = { ok: 0, total: 0 };
      byType[q.typeLabel].total++;
      if (ok) byType[q.typeLabel].ok++;

      const lvKey = `N${q.lv}`;
      if (!byLevel[lvKey]) byLevel[lvKey] = { ok: 0, total: 0 };
      byLevel[lvKey].total++;
      if (ok) byLevel[lvKey].ok++;

      if (ans !== undefined) {
        const skill = q.type === 'reading' ? 'reading' : q.type === 'context' ? 'context' : 'meaning';
        const wordIdx = skill === 'reading' || skill === 'context' ? q.wordIdx : null;
        srsUpdates.push({
          item: { key: makeSrsKey(q.k, skill, wordIdx), k: q.k, skill, wordIdx },
          correct: ok,
        });
      }
    });

    const record = {
      id: Date.now(),
      level: examLevel === 'all' ? 'N5–N3' : `N${examLevel}`,
      score: correct,
      total: qs.length,
      pct: Math.round((correct / qs.length) * 100),
      byType,
      byLevel,
      wrongKanji: Array.from(new Set(wrongKanji)),
      submittedAt: Date.now(),
    };

    onSubmitExam?.(record, srsUpdates);
    setSession({ ...curSession, submitted: true, summary: record });
  };

  const formatTimer = (ms) => {
    const totalS = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalS / 60);
    const s = totalS % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // ==================== RESULTS SCREEN ====================
  if (session?.submitted) {
    const sum = session.summary;
    const filteredReview = session.questions
      .map((q, i) => ({ q, i, userAns: session.answers[i], ok: session.answers[i] === q.answer }))
      .filter((row) => {
        if (reviewFilter === 'wrong') return row.userAns !== undefined && !row.ok;
        if (reviewFilter === 'blank') return row.userAns === undefined;
        return true;
      });

    const wrongQuestionsOnly = session.questions.filter((q, i) => session.answers[i] !== q.answer);

    return (
      <div className="space-y-5 animate-fadeIn">
        <div className="kb-card p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center shrink-0"
              style={{ background: `conic-gradient(#265a48 ${sum.pct * 3.6}deg, #e7efe9 0deg)` }}
            >
              <div className="w-15 h-15 rounded-full bg-[var(--kb-surface)] flex items-center justify-center font-bold text-lg text-[var(--kb-text)]">
                {sum.pct}%
              </div>
            </div>
            <div>
              <h2 className="kb-serif text-2xl font-bold text-[var(--kb-text)]">
                Kết quả luyện thi · {sum.level}
              </h2>
              <p className="text-sm text-[var(--kb-muted)] mt-0.5">
                Đúng <b>{sum.score} / {sum.total}</b> câu · Đã tự động cập nhật lịch ôn SRS cho các câu bạn đã làm.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {wrongQuestionsOnly.length > 0 && (
              <button
                type="button"
                onClick={() => startExam(wrongQuestionsOnly)}
                className="kb-btn-outline px-4 py-2 text-sm inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Làm lại câu sai ({wrongQuestionsOnly.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSession(null)}
              className="kb-btn-primary px-5 py-2 text-sm"
            >
              Tạo đề mới
            </button>
          </div>
        </div>

        {/* Breakdown by Type & Level */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="kb-card p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-[var(--kb-text)]">Theo dạng câu hỏi</h3>
            {Object.entries(sum.byType).map(([label, st]) => (
              <div key={label} className="text-xs">
                <div className="flex justify-between mb-1">
                  <span>{label}</span>
                  <b>{st.ok}/{st.total}</b>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden">
                  <div className="h-full bg-[var(--kb-green)]" style={{ width: `${Math.round((st.ok / st.total) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="kb-card p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-[var(--kb-text)]">Theo cấp độ</h3>
            {Object.entries(sum.byLevel).map(([label, st]) => (
              <div key={label} className="text-xs">
                <div className="flex justify-between mb-1">
                  <span>{label}</span>
                  <b>{st.ok}/{st.total}</b>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden">
                  <div className="h-full bg-[#b44245]" style={{ width: `${Math.round((st.ok / st.total) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Filterable Solution Review */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {[
              { id: 'all', label: `Tất cả (${session.questions.length})` },
              { id: 'wrong', label: `Câu sai (${session.questions.filter((q, i) => session.answers[i] !== undefined && session.answers[i] !== q.answer).length})` },
              { id: 'blank', label: `Bỏ trống (${session.questions.filter((_, i) => session.answers[i] === undefined).length})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setReviewFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
                  reviewFilter === f.id
                    ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)]'
                    : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredReview.map(({ q, i, userAns, ok }) => (
            <div key={i} className="kb-card p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--kb-green)]">
                  Câu {i + 1} · N{q.lv} · {q.typeLabel}
                </span>
                {ok ? (
                  <span className="text-[var(--kb-ok-text)] font-bold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Đúng
                  </span>
                ) : (
                  <span className="text-[var(--kb-err-text)] font-bold inline-flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {userAns === undefined ? 'Bỏ trống' : 'Sai'}
                  </span>
                )}
              </div>
              <div className="kb-jp-sans text-lg text-[var(--kb-text)]">
                {q.stemBefore}
                {q.stemMark && <mark className="kb-exam-mark">{q.stemMark}</mark>}
                {q.stemAfter}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                {q.options.map((opt, oi) => {
                  const isRight = opt === q.answer;
                  const isPicked = opt === userAns;
                  return (
                    <div
                      key={oi}
                      className={`px-3 py-2 rounded-xl border ${
                        isRight
                          ? 'bg-[var(--kb-ok-bg)] border-[var(--kb-ok-border)] text-[var(--kb-ok-text)] font-bold'
                          : isPicked
                          ? 'bg-[var(--kb-err-bg)] border-rose-400 text-[var(--kb-err-text)]'
                          : 'border-[var(--kb-border)] opacity-75'
                      }`}
                    >
                      {oi + 1}. {opt}
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-[var(--kb-muted)] pt-1">{q.explanation}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ==================== ACTIVE EXAM DESK ====================
  if (session) {
    const q = session.questions[session.curIdx];
    const answeredCount = Object.keys(session.answers).length;
    const flaggedCount = Object.values(session.flagged).filter(Boolean).length;
    const remainingMs = session.endAt ? Math.max(0, session.endAt - nowTs) : null;
    const isUrgent = remainingMs !== null && remainingMs <= 60000;

    return (
      <>
      <div className="space-y-4 animate-fadeIn">
        {/* Exam Top Bar */}
        <div className="kb-card px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
              {examLevel === 'all' ? 'N5–N3' : `JLPT N${examLevel}`}
            </span>
            <span className="text-sm font-bold text-[var(--kb-text)]">
              Câu {session.curIdx + 1} / {session.questions.length}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            {remainingMs !== null && (
              <span
                className={`px-3 py-1 rounded-xl text-sm font-bold inline-flex items-center gap-1.5 ${
                  isUrgent ? 'bg-[#fbe6e1] text-[#aa392f] animate-pulse' : 'bg-[var(--kb-tile-bg)] text-[var(--kb-text)]'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{formatTimer(remainingMs)}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setSession(null)}
              className="kb-btn-outline px-3 py-1.5 text-xs"
            >
              Thoát đề
            </button>
          </div>
        </div>

        {/* 2-Column Desk: Question + Phiếu trả lời */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.8fr_1fr] gap-5 items-start">
          {/* Question Card */}
          <div className="kb-card p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--kb-green-soft)] text-[var(--kb-green)]">
                N{q.lv} · {q.typeLabel}
              </span>
              <button
                type="button"
                onClick={() =>
                  setSession((p) => ({
                    ...p,
                    flagged: { ...p.flagged, [p.curIdx]: !p.flagged[p.curIdx] },
                  }))
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 ${
                  session.flagged[session.curIdx]
                    ? 'bg-[#fff2df] border-[#d4733e] text-[#d4733e]'
                    : 'bg-[var(--kb-surface)] border-[var(--kb-border)] text-[var(--kb-muted)]'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{session.flagged[session.curIdx] ? 'Đã đánh dấu' : 'Đánh dấu'}</span>
              </button>
            </div>

            <p className="text-sm text-[var(--kb-muted)]">{q.prompt}</p>

            <div className="p-5 rounded-2xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] kb-jp-sans text-[22px] sm:text-[25px] leading-[1.85] text-[var(--kb-text)]">
              {q.stemBefore}
              {q.stemMark && <mark className="kb-exam-mark">{q.stemMark}</mark>}
              {q.stemAfter}
            </div>

            <div className={`grid gap-2.5 ${q.shortOptions ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
              {q.options.map((opt, oi) => {
                const picked = session.answers[session.curIdx] === opt;
                return (
                  <button
                    key={oi}
                    type="button"
                    onClick={() =>
                      setSession((p) => ({
                        ...p,
                        answers: { ...p.answers, [p.curIdx]: opt },
                      }))
                    }
                    className={`px-4 py-3.5 rounded-xl border text-left flex items-center gap-3 transition-all ${
                      picked
                        ? 'bg-[var(--kb-green)] text-white border-[var(--kb-green)] font-bold'
                        : 'bg-[var(--kb-surface)] border-[var(--kb-border-strong)] hover:border-[var(--kb-green)] text-[var(--kb-text)]'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-black/10 text-xs font-bold flex items-center justify-center shrink-0">
                      {oi + 1}
                    </span>
                    <span className="kb-jp-sans text-base">{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--kb-border)]">
              <button
                type="button"
                disabled={session.curIdx === 0}
                onClick={() => setSession((p) => ({ ...p, curIdx: p.curIdx - 1 }))}
                className="kb-btn-outline px-3.5 py-2 text-sm inline-flex items-center gap-1 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Câu trước</span>
              </button>

              {session.answers[session.curIdx] !== undefined && (
                <button
                  type="button"
                  onClick={() =>
                    setSession((p) => {
                      const next = { ...p.answers };
                      delete next[p.curIdx];
                      return { ...p, answers: next };
                    })
                  }
                  className="text-xs font-semibold text-[var(--kb-muted)] hover:underline"
                >
                  Bỏ chọn
                </button>
              )}

              {session.curIdx + 1 < session.questions.length ? (
                <button
                  type="button"
                  onClick={() => setSession((p) => ({ ...p, curIdx: p.curIdx + 1 }))}
                  className="kb-btn-primary px-4 py-2 text-sm inline-flex items-center gap-1"
                >
                  <span>Câu tiếp</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(true)}
                  className="kb-btn-primary px-5 py-2 text-sm"
                >
                  Xem lại và nộp
                </button>
              )}
            </div>
          </div>

          {/* Phiếu trả lời (Answer Sheet) */}
          <div className="kb-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Phiếu trả lời</h3>
              <span className="text-xs font-bold text-[var(--kb-green)]">
                {answeredCount}/{session.questions.length} đã làm
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--kb-border)] overflow-hidden">
              <div
                className="h-full bg-[var(--kb-green)] transition-all"
                style={{ width: `${Math.round((answeredCount / session.questions.length) * 100)}%` }}
              />
            </div>

            <div className="grid grid-cols-5 gap-2">
              {session.questions.map((_, i) => {
                const isCur = i === session.curIdx;
                const isAns = session.answers[i] !== undefined;
                const isFlag = Boolean(session.flagged[i]);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSession((p) => ({ ...p, curIdx: i }))}
                    className={`relative h-10 rounded-xl text-sm font-bold border transition-all ${
                      isAns
                        ? 'bg-[#265a48] text-white border-[#265a48]'
                        : 'bg-[var(--kb-tile-bg)] text-[var(--kb-text)] border-[var(--kb-border)]'
                    } ${isCur ? 'ring-2 ring-[#b44245]' : ''}`}
                  >
                    {i + 1}
                    {isFlag && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#d4733e] absolute -top-1 -right-1 border border-white" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const firstBlank = session.questions.findIndex((_, i) => session.answers[i] === undefined);
                  if (firstBlank >= 0) setSession((p) => ({ ...p, curIdx: firstBlank }));
                }}
                className="kb-btn-outline px-3 py-1.5 flex-1"
              >
                Tới câu trống
              </button>
              <span className="px-3 py-1.5 rounded-xl bg-[#fff2df] text-[#d4733e] font-bold">
                Đánh dấu · {flaggedCount}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="kb-btn-primary w-full py-2.5 text-sm"
            >
              Nộp bài
            </button>
          </div>
        </div>
      </div>

        {/* Submit Confirmation Modal */}
        {showSubmitConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3">
            <div className="kb-card w-full max-w-sm p-5 space-y-4">
              <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Xác nhận nộp bài?</h3>
              <p className="text-sm text-[var(--kb-muted)]">
                Bạn đã trả lời <b>{answeredCount}/{session.questions.length}</b> câu
                {flaggedCount > 0 ? ` (${flaggedCount} câu đang đánh dấu)` : ''}.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowSubmitConfirm(false)} className="kb-btn-outline px-4 py-2 text-sm">
                  Kiểm tra lại
                </button>
                <button type="button" onClick={() => handleFinalizeExam(session)} className="kb-btn-primary px-4 py-2 text-sm">
                  Nộp ngay
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // ==================== LOBBY VIEW ====================
  return (
    <>
    <div className="space-y-6 animate-fadeIn">
      <div>
        <h1 className="kb-serif text-3xl font-bold text-[var(--kb-text)]">Luyện thi JLPT · 文字・語彙</h1>
        <p className="text-sm text-[var(--kb-muted)] mt-1">
          Tạo đề chuẩn JLPT 5 dạng câu hỏi với phiếu trả lời, đánh dấu câu khó và chấm điểm chi tiết.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.8fr_1fr] gap-5 items-start">
        {/* Left: Tạo đề luyện tập */}
        <div className="kb-card p-5 sm:p-6 space-y-5">
          <h2 className="kb-serif text-xl font-bold text-[var(--kb-text)]">Tạo đề luyện tập</h2>

          {/* Cấp độ */}
          <div>
            <div className="text-xs font-bold text-[var(--kb-muted)] mb-2">Cấp độ</div>
            <div className="flex flex-wrap gap-2">
              {[
                { id: '5', label: 'N5' },
                { id: '4', label: 'N4' },
                { id: '3', label: 'N3' },
                { id: 'all', label: 'Tổng hợp (N5–N3)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setExamLevel(opt.id);
                    setScope('all');
                  }}
                  className={`px-4 py-2 rounded-xl text-sm font-bold border ${
                    examLevel === opt.id
                      ? 'bg-[#265a48] text-white border-[#265a48]'
                      : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dạng câu hỏi */}
          <div>
            <div className="text-xs font-bold text-[var(--kb-muted)] mb-2">Dạng câu hỏi</div>
            <div className="flex flex-wrap gap-2">
              {availableTypes.map((t) => {
                const on = selectedTypes.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setSelectedTypes((prev) =>
                        prev.includes(t.id)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== t.id)
                            : prev
                          : [...prev, t.id]
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border ${
                      on
                        ? 'bg-[var(--kb-green-soft)] text-[var(--kb-green)] border-[var(--kb-green)]'
                        : 'bg-[var(--kb-surface)] text-[var(--kb-muted)] border-[var(--kb-border)]'
                    }`}
                  >
                    {on ? '✓ ' : ''}{t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phạm vi */}
          <div>
            <div className="text-xs font-bold text-[var(--kb-muted)] mb-2">Phạm vi</div>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="w-full sm:w-72 px-3.5 py-2 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm text-[var(--kb-text)]"
            >
              <option value="all">Toàn bộ ({baseLevelList.length} chữ)</option>
              <option value="ch1">Chương 1 (Nửa đầu)</option>
              <option value="ch2">Chương 2 (Nửa sau)</option>
              <option value="learned">Chữ đã học</option>
              <option value="wrong">Câu còn sai</option>
              {Array.from({ length: groupCount }, (_, gi) => (
                <option key={`g:${gi}`} value={`g:${gi}`}>
                  Nhóm {gi + 1}
                </option>
              ))}
              {examLevel === '3' &&
                [0, 1, 2].map((bi) => (
                  <option key={`bu:${bi}`} value={`bu:${bi}`}>
                    Học bù N3 · Nhóm {bi + 1}/3
                  </option>
                ))}
            </select>
          </div>

          {/* Độ dài & Thời gian */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-bold text-[var(--kb-muted)] mb-2">Độ dài</div>
              <div className="flex gap-2">
                {[10, 20].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setLength(n)}
                    className={`flex-1 py-2 rounded-xl text-xs sm:text-sm font-bold border ${
                      length === n
                        ? 'bg-[#265a48] text-white border-[#265a48]'
                        : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
                    }`}
                  >
                    {n === 10 ? 'Đề nhanh · 10 câu' : 'Tiêu chuẩn · 20 câu'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-[var(--kb-muted)] mb-2">Thời gian</div>
              <div className="flex gap-1.5">
                {[
                  { s: 0, label: 'Không giới hạn' },
                  { s: 45, label: '45s / câu' },
                  { s: 60, label: '60s / câu' },
                ].map((opt) => (
                  <button
                    key={opt.s}
                    type="button"
                    onClick={() => setSecPerQ(opt.s)}
                    className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold border ${
                      secPerQ === opt.s
                        ? 'bg-[#265a48] text-white border-[#265a48]'
                        : 'bg-[var(--kb-surface)] text-[var(--kb-text)] border-[var(--kb-border)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Start Bar */}
          <div className="pt-4 border-t border-[var(--kb-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[var(--kb-muted)]">
              Ngân hàng khớp: <b>{scopedKanji.length * 4} câu</b> · <b>{scopedKanji.length} chữ</b>
              {secPerQ > 0 && ` · Thời lượng ${formatTimer(secPerQ * length * 1000)}`}
            </div>
            <button
              type="button"
              onClick={() => startExam()}
              className="kb-btn-primary px-6 py-2.5 text-sm sm:text-base"
            >
              Bắt đầu làm đề
            </button>
          </div>
        </div>

        {/* Right Aside: Ngân hàng đề & Kết quả gần đây */}
        <div className="space-y-4">
          <div
            className="rounded-[20px] p-5 border border-[var(--kb-border)]"
            style={{ background: 'var(--kb-peach)' }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#a34742]">NGÂN HÀNG ĐỀ</div>
            <h3 className="kb-serif text-xl font-bold text-[var(--kb-text)] mt-1">
              630 chữ · 2.520 từ vựng N5–N3
            </h3>
            <p className="text-xs text-[var(--kb-muted)] mt-1.5 leading-relaxed">
              Câu hỏi tự sinh trực tiếp từ từ vựng trọng tâm và câu ví dụ Nhật–Việt chuẩn theo 5 dạng Mondai JLPT.
            </p>
          </div>

          <div className="kb-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Kết quả gần đây</h3>
              {(state.examHistory || []).length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistoryModal(true)}
                  className="text-xs font-semibold text-[var(--kb-green)] hover:underline inline-flex items-center gap-1"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Xem hết</span>
                </button>
              )}
            </div>
            {(state.examHistory || []).length === 0 ? (
              <p className="text-xs text-[var(--kb-muted)]">Chưa có bài thi nào. Hãy bắt đầu làm đề đầu tiên!</p>
            ) : (
              <div className="space-y-2">
                {state.examHistory.slice(0, 5).map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-[var(--kb-text)]">{h.level}</div>
                      <div className="text-[var(--kb-muted)]">{new Date(h.submittedAt).toLocaleDateString('vi-VN')}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[var(--kb-green)]">{h.score}/{h.total}</div>
                      <div className="text-[11px] text-[var(--kb-muted)]">{h.pct}%</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

      {/* Exam History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3" onClick={() => setShowHistoryModal(false)}>
          <div className="kb-card w-full max-w-lg p-5 max-h-[85vh] overflow-y-auto space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="kb-serif text-lg font-bold text-[var(--kb-text)]">Lịch sử làm đề ({state.examHistory.length})</h3>
              <button type="button" onClick={() => setShowHistoryModal(false)} className="p-1"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-2">
              {state.examHistory.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] flex justify-between text-xs">
                  <div>
                    <div className="font-bold text-[var(--kb-text)]">{h.level} · {h.score}/{h.total} câu ({h.pct}%)</div>
                    <div className="text-[var(--kb-muted)]">{new Date(h.submittedAt).toLocaleString('vi-VN')}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
