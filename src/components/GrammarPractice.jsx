import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  BookOpen,
  Volume2,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCcw,
  HelpCircle,
  Eye,
  X,
  Trophy,
  Sparkles,
  Table2,
  ZoomIn,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { getLevelData, getLessonNumbers, getLessonRangeLabel } from '../data/levelRegistry';
import EmptyLevelState from './EmptyLevelState';

const SECTION_FILTERS = [
  { id: 'all', label: 'Tất cả dạng' },
  { id: 'point-check', label: 'ポイントチェック' },
  { id: 'drill', label: 'Luyện mẫu câu & chia thể' },
  { id: 'applied', label: 'Ứng dụng & điền từ' },
];

const GRAMMAR_IMAGE_ASSETS = import.meta.glob('../assets/grammar/*.jpg', {
  eager: true,
  import: 'default',
});

function resolveGrammarImage(imagePath) {
  if (!imagePath) return null;
  const fileName = imagePath.split('/').pop();
  return GRAMMAR_IMAGE_ASSETS[`../assets/grammar/${fileName}`] || null;
}

function hashWithSeed(str, seed) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sortWithSeed(list, seed, getKey) {
  return [...list].sort((a, b) => hashWithSeed(getKey(a), seed) - hashWithSeed(getKey(b), seed));
}

function createRandomSeed() {
  return Math.floor(Math.random() * 1000000) + 1;
}

function getSectionCategory(section = '') {
  if (section === 'ポイントチェック') return 'point-check';
  if (
    section.includes('Ứng dụng') ||
    section.includes('Điền từ vào đoạn văn') ||
    section.includes('Điền vào đoạn văn') ||
    section.includes('Điền trợ từ') ||
    section.includes('Hoàn thành hội thoại') ||
    section.includes('Hoàn thành câu hỏi') ||
    section.includes('Đặt câu hỏi') ||
    section.includes('Chia động từ trong hội thoại') ||
    section.includes('Chia dạng') ||
    section.includes('Phân biệt các mẫu') ||
    section.includes('Từ nghi vấn') ||
    section.includes('Nhìn tranh nói quy tắc')
  ) {
    return 'applied';
  }
  return 'drill';
}

export default function GrammarPractice({ level = 'N5', onSwitchToN5, speech, speed = 1 }) {
  const levelData = useMemo(() => getLevelData(level), [level]);
  const grammarExercisesData = levelData.grammarExercises;
  const grammarReferenceData = levelData.grammarReference;
  const lessons = useMemo(
    () => getLessonNumbers(grammarExercisesData, grammarReferenceData),
    [grammarExercisesData, grammarReferenceData]
  );
  const lessonRangeLabel = useMemo(() => getLessonRangeLabel(lessons), [lessons]);

  const [selectedLesson, setSelectedLesson] = useState('all');
  const [selectedSection, setSelectedSection] = useState('all');
  const [viewMode, setViewMode] = useState('quiz'); // 'quiz' | 'reference'

  // Quiz state
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [answersMap, setAnswersMap] = useState({});
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [optionSeed, setOptionSeed] = useState(1);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [zoomedImage, setZoomedImage] = useState(null);

  // Reference & Answer Key search
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!zoomedImage) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setZoomedImage(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [zoomedImage]);

  const baseFilteredExercises = useMemo(() => {
    return grammarExercisesData.filter((ex) => {
      if (selectedLesson !== 'all' && ex.lesson !== Number(selectedLesson)) return false;
      if (selectedSection !== 'all' && getSectionCategory(ex.section) !== selectedSection) {
        return false;
      }
      return true;
    });
  }, [grammarExercisesData, selectedLesson, selectedSection]);

  const activeExercises = useMemo(() => {
    if (shuffleSeed === 0) return baseFilteredExercises;
    return sortWithSeed(baseFilteredExercises, shuffleSeed, (ex) => ex.id);
  }, [baseFilteredExercises, shuffleSeed]);

  const currentExercise = activeExercises[currentIdx] || null;

  const shuffledOptions = useMemo(() => {
    if (!currentExercise) return [];
    const keySeed = optionSeed + hashWithSeed(currentExercise.id, 137);
    return sortWithSeed(currentExercise.options, keySeed, (opt) => `${currentExercise.id}:${opt}`);
  }, [currentExercise, optionSeed]);

  const syncQuestionState = useCallback((exercise, map) => {
    if (!exercise) {
      setSelectedOption(null);
      setIsRevealed(false);
      return;
    }
    const prev = map[exercise.id];
    setSelectedOption(prev ? prev.selected : null);
    setIsRevealed(Boolean(prev?.revealed));
  }, []);

  const handleLessonChange = (lesson) => {
    setSelectedLesson(lesson);
    setCurrentIdx(0);
    setAnswersMap({});
    setSelectedOption(null);
    setIsRevealed(false);
    setQuizCompleted(false);
  };

  const handleSectionChange = (sectionId) => {
    setSelectedSection(sectionId);
    setCurrentIdx(0);
    setAnswersMap({});
    setSelectedOption(null);
    setIsRevealed(false);
    setQuizCompleted(false);
  };

  const handleSelectOption = (option) => {
    if (!currentExercise || selectedOption !== null) return;
    const isCorrect = option === currentExercise.correct_answer;
    setSelectedOption(option);
    setIsRevealed(true);
    setAnswersMap((prev) => ({
      ...prev,
      [currentExercise.id]: { selected: option, isCorrect, revealed: false },
    }));
  };

  const handleRevealAnswer = () => {
    if (!currentExercise || selectedOption !== null) return;
    setSelectedOption(currentExercise.correct_answer);
    setIsRevealed(true);
    setAnswersMap((prev) => ({
      ...prev,
      [currentExercise.id]: {
        selected: currentExercise.correct_answer,
        isCorrect: false,
        revealed: true,
      },
    }));
  };

  const handleJump = (idx) => {
    if (idx < 0 || idx >= activeExercises.length) return;
    setCurrentIdx(idx);
    syncQuestionState(activeExercises[idx], answersMap);
  };

  const handleNext = () => {
    if (currentIdx + 1 < activeExercises.length) {
      handleJump(currentIdx + 1);
    } else {
      setQuizCompleted(true);
      const score = Object.values(answersMap).filter((a) => a.isCorrect).length;
      if (score >= Math.ceil(activeExercises.length * 0.6)) {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.65 } });
      }
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) handleJump(currentIdx - 1);
  };

  const handleShuffle = () => {
    setShuffleSeed(createRandomSeed());
    setOptionSeed(createRandomSeed());
    setCurrentIdx(0);
    setAnswersMap({});
    setSelectedOption(null);
    setIsRevealed(false);
    setQuizCompleted(false);
  };

  const handleReset = () => {
    setShuffleSeed(0);
    setOptionSeed(createRandomSeed());
    setCurrentIdx(0);
    setAnswersMap({});
    setSelectedOption(null);
    setIsRevealed(false);
    setQuizCompleted(false);
  };

  const stats = useMemo(() => {
    const entries = Object.values(answersMap);
    const correct = entries.filter((e) => e.isCorrect).length;
    const wrong = entries.filter((e) => !e.isCorrect).length;
    return { totalAnswered: entries.length, correct, wrong };
  }, [answersMap]);

  const filteredReferences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return grammarReferenceData.filter((ref) => {
      if (selectedLesson !== 'all' && ref.lesson !== Number(selectedLesson)) return false;
      if (!q) return true;
      const haystack = [
        ref.title,
        ref.category,
        ref.description,
        ref.jp,
        ref.vi,
        ...(ref.tableRows ? ref.tableRows.flat() : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [grammarReferenceData, selectedLesson, searchQuery]);

  const filteredAnswerKey = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseFilteredExercises.filter((ex) => {
      if (!q) return true;
      const haystack = [
        ex.title,
        ex.section,
        ex.question,
        ex.correct_answer,
        ex.explanation,
        ex.full_sentence_jp,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [baseFilteredExercises, searchQuery]);

  const lessonCountBadge = useCallback(
    (lesson) => grammarExercisesData.filter((ex) => ex.lesson === lesson).length,
    [grammarExercisesData]
  );

  const currentImageUrl = currentExercise ? resolveGrammarImage(currentExercise.image) : null;

  if (grammarExercisesData.length === 0 && grammarReferenceData.length === 0) {
    return (
      <EmptyLevelState
        level={level}
        tabLabel="Ngữ pháp & Đáp án"
        filePaths={[levelData.filePaths.grammarExercises, levelData.filePaths.grammarReference]}
        onSwitchToN5={onSwitchToN5}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Thanh lọc Bài học & Chế độ */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                Bài Tập Ngữ Pháp &amp; Đáp Án ({level} • {lessonRangeLabel})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {grammarExercisesData.length} câu hỏi trắc nghiệm &amp; {grammarReferenceData.length} bảng chia thể / bài mẫu [解答例]
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
            <button
              onClick={() => setViewMode('quiz')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                viewMode === 'quiz'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Làm bài ({activeExercises.length})
            </button>
            <button
              onClick={() => setViewMode('reference')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                viewMode === 'reference'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Bảng Đáp Án, Chia Thể &amp; Mẫu Câu
            </button>
          </div>
        </div>

        {/* Bộ lọc bài học động */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => handleLessonChange('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all border ${
              selectedLesson === 'all'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            Tất cả ({lessonRangeLabel})
          </button>
          {lessons.map((lesson) => (
            <button
              key={lesson}
              onClick={() => handleLessonChange(String(lesson))}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all border flex items-center gap-1.5 ${
                Number(selectedLesson) === lesson
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <span>Bài {lesson}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  Number(selectedLesson) === lesson
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lessonCountBadge(lesson)}
              </span>
            </button>
          ))}
        </div>

        {/* Bộ lọc dạng bài & Thanh điều khiển */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            {SECTION_FILTERS.map((sec) => (
              <button
                key={sec.id}
                onClick={() => handleSectionChange(sec.id)}
                className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-all ${
                  selectedSection === sec.id
                    ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                    : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {viewMode === 'quiz' ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Đúng: {stats.correct}
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                  Sai: {stats.wrong}
                </span>
              </div>
              <button
                onClick={handleShuffle}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                title="Tráo thứ tự câu hỏi và đáp án"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Tráo câu hỏi
              </button>
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                title="Làm lại từ đầu"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                Làm lại
              </button>
            </div>
          ) : (
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mẫu câu, chia thể, đáp án..."
                className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* CHẾ ĐỘ 1: LÀM BÀI TRẮC NGHIỆM NGỮ PHÁP */}
      {viewMode === 'quiz' ? (
        activeExercises.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Không có câu hỏi nào khớp với bộ lọc hiện tại.
            </p>
          </div>
        ) : quizCompleted ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 shadow-xs animate-fadeIn">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Trophy className="w-8 h-8" />
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                Hoàn thành phần luyện tập!
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Bạn đạt{' '}
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  {stats.correct} / {activeExercises.length}
                </span>{' '}
                câu chính xác ({Math.round((stats.correct / activeExercises.length) * 100)}%).
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <button
                  onClick={handleReset}
                  className="px-4 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  <RefreshCcw className="w-4 h-4" />
                  Làm lại từ câu 1
                </button>
                <button
                  onClick={() => setViewMode('reference')}
                  className="px-4 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  <Table2 className="w-4 h-4" />
                  Xem Bảng Đáp Án &amp; Chia Thể
                </button>
              </div>
            </div>

            {/* Danh sách ôn lại câu vừa làm */}
            <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-5">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Chi tiết từng câu đã làm:
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
                {activeExercises.map((ex, idx) => {
                  const rec = answersMap[ex.id];
                  return (
                    <div
                      key={ex.id}
                      className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                        rec?.isCorrect
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70'
                          : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 dark:text-white">
                          Câu {idx + 1} · Bài {ex.lesson}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rec?.isCorrect
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {rec?.isCorrect ? 'Đúng' : rec?.revealed ? 'Xem đáp án' : 'Sai'}
                        </span>
                      </div>
                      <p className="font-japanese text-slate-800 dark:text-slate-200 whitespace-pre-line">
                        {ex.question}
                      </p>
                      <p className="font-bold text-emerald-700 dark:text-emerald-300 font-japanese whitespace-pre-line">
                        Đáp án: {ex.correct_answer}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">{ex.explanation}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-5">
            {/* Thanh tiến độ & chuyển nhanh câu hỏi */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                    Bài {currentExercise.lesson}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                    {currentExercise.section}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {currentExercise.title}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handlePrev}
                    disabled={currentIdx === 0}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
                    title="Câu trước"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 px-2 tabular-nums">
                    Câu {currentIdx + 1} / {activeExercises.length}
                  </span>
                  <button
                    onClick={handleNext}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    title="Câu tiếp theo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{
                    width: `${Math.round(((currentIdx + 1) / activeExercises.length) * 100)}%`,
                  }}
                />
              </div>

              {/* Thanh chọn nhanh số câu */}
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pt-1">
                {activeExercises.map((ex, idx) => {
                  const rec = answersMap[ex.id];
                  const isActive = idx === currentIdx;
                  let pillClass =
                    'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700';
                  if (rec) {
                    pillClass = rec.isCorrect
                      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                      : 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700';
                  }
                  if (isActive) {
                    pillClass = 'bg-emerald-600 text-white shadow-xs';
                  }
                  return (
                    <button
                      key={ex.id}
                      onClick={() => handleJump(idx)}
                      className={`w-7 h-7 rounded-lg text-[11px] font-bold transition-all ${pillClass}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Khung câu hỏi + Tranh minh họa */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-4">
              {currentImageUrl && (
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setZoomedImage({ src: currentImageUrl, title: currentExercise.title })
                    }
                    className="group relative rounded-2xl overflow-hidden bg-white border border-slate-200 dark:border-slate-700 p-2 shadow-xs hover:border-emerald-400 transition-all max-w-full"
                    title="Bấm để phóng to hình"
                  >
                    <img
                      src={currentImageUrl}
                      alt={currentExercise.title}
                      className="max-h-56 w-auto object-contain rounded-xl mx-auto"
                    />
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 group-hover:text-emerald-600">
                      <ZoomIn className="w-3.5 h-3.5" />
                      Bấm vào tranh để phóng to
                    </span>
                  </button>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-japanese leading-relaxed whitespace-pre-line">
                    {currentExercise.question}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    Chọn đáp án ngữ pháp đúng bên dưới
                  </p>
                </div>

                {selectedOption === null && (
                  <button
                    onClick={handleRevealAnswer}
                    className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xem đáp án
                  </button>
                )}
              </div>
            </div>

            {/* 4 phương án trả lời */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {shuffledOptions.map((option, idx) => {
                const label = String.fromCharCode(65 + idx);
                const isSelected = selectedOption === option;
                const isCorrectOpt = option === currentExercise.correct_answer;

                let btnClass =
                  'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-400 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30';
                let badgeClass =
                  'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-200 border border-slate-200 dark:border-slate-600';

                if (selectedOption !== null) {
                  if (isCorrectOpt) {
                    btnClass =
                      'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-100 shadow-xs';
                    badgeClass = 'bg-emerald-600 text-white border-emerald-600';
                  } else if (isSelected) {
                    btnClass =
                      'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-100';
                    badgeClass = 'bg-rose-600 text-white border-rose-600';
                  } else {
                    btnClass =
                      'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200/60 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-75';
                  }
                }

                return (
                  <button
                    key={option}
                    onClick={() => handleSelectOption(option)}
                    disabled={selectedOption !== null}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-start gap-3 ${btnClass}`}
                  >
                    <span
                      className={`w-7 h-7 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${badgeClass}`}
                    >
                      {label}
                    </span>
                    <span className="text-sm font-bold font-japanese leading-relaxed whitespace-pre-line">
                      {option}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Khối đáp án + Giải thích ngữ pháp + Loa đọc câu hoàn chỉnh */}
            {isRevealed && (
              <div
                className={`p-4 sm:p-5 rounded-2xl border space-y-3 animate-fadeIn ${
                  answersMap[currentExercise.id]?.isCorrect
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {answersMap[currentExercise.id]?.isCorrect ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200">
                          Chính xác!
                        </span>
                      </>
                    ) : answersMap[currentExercise.id]?.revealed ? (
                      <>
                        <Eye className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                        <span className="text-sm font-extrabold text-amber-800 dark:text-amber-200">
                          Đáp án tham khảo
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                        <span className="text-sm font-extrabold text-rose-800 dark:text-rose-200">
                          Chưa chính xác
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    onClick={handleNext}
                    className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-1"
                  >
                    {currentIdx + 1 < activeExercises.length ? 'Câu tiếp theo' : 'Xem tổng kết'}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {currentExercise.full_sentence_jp && (
                  <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Câu hoàn chỉnh
                      </span>
                      <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white font-japanese">
                        {currentExercise.full_sentence_jp}
                      </p>
                    </div>
                    <button
                      onClick={() => speech.speak(currentExercise.full_sentence_jp, speed)}
                      className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900 shrink-0 transition-colors"
                      title="Nghe phát âm câu hoàn chỉnh"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  <span className="font-bold">Giải thích: </span>
                  {currentExercise.explanation}
                </p>
              </div>
            )}
          </div>
        )
      ) : (
        /* CHẾ ĐỘ 2: BẢNG CHIA THỂ, ĐÁP ÁN & MẪU CÂU [解答例] */
        <div className="space-y-5 animate-fadeIn">
          {/* Phần 1: Bảng chia thể & Đoạn văn/Hội thoại mẫu [解答例] */}
          {filteredReferences.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 px-1">
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  Bảng Chia Thể (活用表) &amp; Đoạn Văn / Hội Thoại Mẫu [解答例]
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {filteredReferences.map((ref) => {
                  const refImgUrl = resolveGrammarImage(ref.image);
                  return (
                    <div
                      key={ref.id}
                      className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                            Bài {ref.lesson}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                            {ref.category}
                          </span>
                        </div>
                        {ref.jp && (
                          <button
                            onClick={() => speech.speak(ref.jp, speed)}
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 text-xs font-bold transition-colors"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            Nghe đoạn mẫu
                          </button>
                        )}
                      </div>

                      <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                        {ref.title}
                      </h4>

                      {ref.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {ref.description}
                        </p>
                      )}

                      {refImgUrl && (
                        <button
                          type="button"
                          onClick={() => setZoomedImage({ src: refImgUrl, title: ref.title })}
                          className="block rounded-2xl bg-white border border-slate-200 dark:border-slate-700 p-2 hover:border-emerald-400 transition-colors"
                          title="Phóng to hình minh họa"
                        >
                          <img
                            src={refImgUrl}
                            alt={ref.title}
                            className="max-h-60 w-auto object-contain rounded-xl"
                          />
                        </button>
                      )}

                      {ref.tableHeaders && ref.tableRows && (
                        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                          <table className="w-full text-left border-collapse text-xs sm:text-sm">
                            <thead>
                              <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                {ref.tableHeaders.map((h) => (
                                  <th key={h} className="px-3 py-2 font-bold border-b border-slate-200 dark:border-slate-700">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {ref.tableRows.map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className={`px-3 py-2 font-japanese ${
                                        cIdx === 0
                                          ? 'font-bold text-slate-900 dark:text-white'
                                          : 'text-slate-700 dark:text-slate-200'
                                      }`}
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {ref.jp && (
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                          <p className="text-xs sm:text-sm font-japanese font-semibold text-slate-900 dark:text-white whitespace-pre-line leading-relaxed">
                            {ref.jp}
                          </p>
                          {ref.vi && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200/70 dark:border-slate-700 pt-2">
                              {ref.vi}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Phần 2: Toàn bộ Đáp án chi tiết 237 câu */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                Đáp Án &amp; Giải Thích Chi Tiết ({filteredAnswerKey.length} câu)
              </h3>
            </div>

            {filteredAnswerKey.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Không tìm thấy câu hỏi nào khớp với từ khóa &ldquo;{searchQuery}&rdquo;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredAnswerKey.map((ex, idx) => {
                  const thumb = resolveGrammarImage(ex.image);
                  return (
                    <div
                      key={ex.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">
                            #{idx + 1} · Bài {ex.lesson}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {ex.section}
                          </span>
                        </div>
                        {ex.full_sentence_jp && (
                          <button
                            onClick={() => speech.speak(ex.full_sentence_jp, speed)}
                            className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 shrink-0 transition-colors"
                            title="Nghe câu hoàn chỉnh"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {thumb && (
                        <button
                          type="button"
                          onClick={() => setZoomedImage({ src: thumb, title: ex.title })}
                          className="rounded-xl bg-white border border-slate-200 dark:border-slate-700 p-1.5 hover:border-emerald-400 transition-colors"
                        >
                          <img
                            src={thumb}
                            alt={ex.title}
                            className="max-h-28 w-auto object-contain rounded-lg"
                          />
                        </button>
                      )}

                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white font-japanese whitespace-pre-line">
                        {ex.question}
                      </p>

                      <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-1">
                        <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 font-japanese whitespace-pre-line">
                          Đáp án: {ex.correct_answer}
                        </p>
                        {ex.full_sentence_jp && (
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 font-japanese">
                            {ex.full_sentence_jp}
                          </p>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {ex.explanation}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightbox phóng to hình minh họa */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                {zoomedImage.title}
              </h4>
              <button
                onClick={() => setZoomedImage(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white rounded-2xl p-2 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={zoomedImage.src}
                alt={zoomedImage.title}
                className="max-h-[70vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
