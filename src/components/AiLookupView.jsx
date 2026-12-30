import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Volume2,
  ClipboardPaste,
  Trash2,
  BookmarkPlus,
  Check,
  Clock,
  Languages,
  BookOpen,
  Loader2,
  AlertCircle,
  Settings,
  HelpCircle,
  Lightbulb,
  XCircle,
  Zap,
  RefreshCw,
} from 'lucide-react';
import {
  getAiConfig,
  translateAndAnalyzeWithAi,
  getAiLookupHistory,
  saveAiLookupHistory,
  clearAiLookupHistory,
  saveCustomVocab,
  getCustomVocab,
  searchInCurriculum,
  getCachedAiResult,
} from '../utils/aiService';
import { renderJapaneseWithFurigana } from '../utils/japanese';

export default function AiLookupView({ speech, speed, onOpenAiSettings }) {
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [history, setHistory] = useState(() => getAiLookupHistory());
  const [savedWordIds, setSavedWordIds] = useState(
    () => new Set(getCustomVocab().map((item) => item.word_jp))
  );

  const abortControllerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInputText(text.trim());
      }
    } catch {
      // Ignore
    }
  };

  const handleClear = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setInputText('');
    setAnalysisResult(null);
    setErrorMessage('');
    setIsLoading(false);
  };

  const handleCancelRequest = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setErrorMessage('Đã hủy yêu cầu phân tích AI.');
  };

  const handleLookup = async (textToSearch, forceAi = false) => {
    const target = (textToSearch || inputText).trim();
    if (!target) return;

    setErrorMessage('');

    if (!forceAi) {
      const curriculumMatch = searchInCurriculum(target);
      if (curriculumMatch) {
        setAnalysisResult(curriculumMatch);
        const historyItem = {
          id: 'hist_' + Date.now(),
          query: target,
          timestamp: new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
          }),
          result: curriculumMatch,
        };
        setHistory(saveAiLookupHistory(historyItem));
        return;
      }

      const cached = getCachedAiResult(target);
      if (cached) {
        setAnalysisResult({ ...cached, isCached: true });
        const historyItem = {
          id: 'hist_' + Date.now(),
          query: target,
          timestamp: new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
          }),
          result: cached,
        };
        setHistory(saveAiLookupHistory(historyItem));
        return;
      }
    }

    const config = getAiConfig();
    if (!config.apiKey || !config.apiKey.trim()) {
      setErrorMessage('Bạn chưa cài đặt API Key. Hãy bấm nút "Cài đặt AI" bên dưới để nhập Key.');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);

    try {
      const result = await translateAndAnalyzeWithAi(target, controller.signal, forceAi);
      setAnalysisResult(result);

      const historyItem = {
        id: 'hist_' + Date.now(),
        query: target,
        timestamp: new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
        }),
        result,
      };
      setHistory(saveAiLookupHistory(historyItem));
    } catch (error) {
      if (error.name === 'AbortError' || error.message?.includes('hủy')) {
        setErrorMessage('Đã hủy yêu cầu tra cứu AI.');
      } else {
        console.error(error);
        setErrorMessage(
          error.message || 'Lỗi khi gọi AI. Vui lòng kiểm tra lại kết nối mạng hoặc API Key.'
        );
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleSelectHistory = (item) => {
    setInputText(item.query);
    setAnalysisResult(item.result);
    setErrorMessage('');
  };

  const handleSaveToFlashcard = (vocab) => {
    const saved = saveCustomVocab({
      word: vocab.word,
      reading: vocab.reading,
      han_viet: vocab.han_viet,
      meaning: vocab.meaning,
      grammar: analysisResult?.grammar_explanation || '',
    });

    if (saved) {
      setSavedWordIds((prev) => new Set([...prev, vocab.word]));
    }
  };

  const sampleQueries = [
    '図書館',
    'nhà ga',
    'これはいくらですか。',
    '週末、友達と映画を見に行きます。',
    'お腹が痛いですから、病院へ行きます。',
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fadeIn">
      {/* Washi Hero Banner */}
      <div
        className="rounded-3xl p-6 sm:p-7 border border-[var(--kb-border)] flex flex-col sm:flex-row sm:items-start justify-between gap-4"
        style={{ background: 'var(--kb-sage)' }}
      >
        <div className="max-w-2xl space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--kb-green)]">
            <Sparkles className="w-3.5 h-3.5 text-[#bc5452]" />
            <span>TRỢ LÝ DỊCH THUẬT &amp; PHÂN TÍCH NGỮ PHÁP</span>
          </div>
          <h1 className="jpd-serif text-2xl sm:text-3xl font-bold text-[var(--kb-text)]">
            Tra cứu &amp; Dịch Nhật ↔ Việt
          </h1>
          <p className="text-xs sm:text-sm text-[var(--kb-muted)] leading-relaxed">
            Ưu tiên tra cứu 0ms miễn phí trong giáo trình trước; câu hoặc từ ngoài giáo trình sẽ được AI gắn Furigana, giải thích ngữ pháp và bóc tách từng từ để lưu vào Flashcard.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAiSettings}
          className="jpd-btn-outline px-3.5 py-2 text-xs inline-flex items-center gap-1.5 shrink-0 self-start"
        >
          <Settings className="w-3.5 h-3.5 text-[var(--kb-green)]" />
          <span>Cài đặt AI</span>
        </button>
      </div>

      {/* Input Card */}
      <div className="jpd-card p-5 sm:p-7 space-y-4">
        <div className="flex items-center justify-between text-xs text-[var(--kb-muted)]">
          <div className="flex items-center gap-1.5 font-bold text-[var(--kb-text)]">
            <Languages className="w-4 h-4 text-[var(--kb-green)]" />
            <span>Nhập từ hoặc câu tiếng Nhật / tiếng Việt</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePaste}
              className="jpd-btn-outline px-2.5 py-1 text-xs inline-flex items-center gap-1"
              title="Dán văn bản từ clipboard"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Dán nhanh</span>
            </button>

            {inputText && (
              <button
                type="button"
                onClick={handleClear}
                className="jpd-btn-outline px-2.5 py-1 text-xs inline-flex items-center gap-1 hover:text-[var(--kb-err-text)]"
                title="Xóa nội dung"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa</span>
              </button>
            )}
          </div>
        </div>

        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              handleLookup();
            }
          }}
          placeholder="Ví dụ: 図書館, nhà ga, 駅までの道を教えてください..."
          rows={3}
          className="w-full p-4 bg-[var(--kb-bg)] border border-[var(--kb-border-strong)] rounded-2xl text-sm sm:text-base font-japanese text-[var(--kb-text)] placeholder:text-[var(--kb-subtle)] focus:outline-none focus:border-[var(--kb-green)] focus:bg-[var(--kb-surface)] resize-none transition-all"
        />

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[var(--kb-muted)] flex items-center gap-1 mr-1">
            <Lightbulb className="w-3.5 h-3.5 text-[#bc5452]" />
            <span>Thử nhanh:</span>
          </span>
          {sampleQueries.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setInputText(sample);
                handleLookup(sample);
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--kb-bg)] border border-[var(--kb-border)] hover:border-[var(--kb-green)] text-[var(--kb-text)] text-[11px] font-japanese transition-colors"
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="pt-1 flex items-center justify-between gap-3">
          <span className="text-[11px] text-[var(--kb-subtle)] hidden sm:inline">
            Mẹo: Nhấn{' '}
            <kbd className="px-1.5 py-0.5 bg-[var(--kb-bg)] border border-[var(--kb-border)] rounded font-mono">
              Ctrl + Enter
            </kbd>{' '}
            để phân tích nhanh
          </span>

          <div className="flex items-center gap-2 ml-auto">
            {isLoading ? (
              <>
                <button
                  type="button"
                  onClick={handleCancelRequest}
                  className="px-4 py-2.5 bg-[var(--kb-err-bg)] text-[var(--kb-err-text)] border border-[#d9847b] rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Hủy</span>
                </button>

                <div className="flex items-center gap-2 px-5 py-2.5 bg-[var(--kb-green)] text-white rounded-xl text-xs sm:text-sm font-bold opacity-90 cursor-wait">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang phân tích...</span>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleLookup()}
                disabled={!inputText.trim()}
                className="jpd-btn-primary px-6 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>Tra cứu &amp; Phân tích</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 bg-[var(--kb-err-bg)] border border-[#d9847b] rounded-2xl text-[var(--kb-err-text)] text-xs sm:text-sm flex items-start gap-3 animate-fadeIn">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <p className="font-bold">Thông báo</p>
            <p>{errorMessage}</p>
            {errorMessage.includes('API Key') && (
              <button
                type="button"
                onClick={onOpenAiSettings}
                className="mt-1 inline-flex items-center gap-1.5 jpd-btn-primary px-3.5 py-1.5 text-xs"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Mở Cài đặt AI ngay</span>
              </button>
            )}
          </div>
        </div>
      )}

      {analysisResult && (
        <div className="jpd-card p-6 sm:p-8 space-y-5 animate-fadeIn">
          {analysisResult.isFromCurriculum && (
            <div className="p-4 bg-[var(--kb-ok-bg)] border border-[var(--kb-ok-border)]/45 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-[var(--kb-ok-text)]">
                <div className="w-9 h-9 rounded-xl bg-[var(--kb-green)] text-white flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs sm:text-sm">
                      Tìm thấy trong giáo trình JPD
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/70 dark:bg-black/25 font-extrabold">
                      0ms · Miễn phí
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90 font-medium mt-0.5">
                    Nguồn: {analysisResult.source}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleLookup(inputText || analysisResult.input_text, true)}
                disabled={isLoading}
                className="jpd-btn-outline px-3.5 py-2 text-xs inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#bc5452]" />
                <span>Nhờ AI phân tích sâu hơn</span>
              </button>
            </div>
          )}

          {analysisResult.isCached && !analysisResult.isFromCurriculum && (
            <div className="p-3.5 bg-[var(--kb-green-soft)] border border-[var(--kb-border-strong)] rounded-2xl flex items-center justify-between gap-3 text-xs text-[var(--kb-text)]">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#bc5452] shrink-0" />
                <span>
                  <b>Bộ nhớ đệm (0ms):</b> Tải tức thì kết quả đã phân tích từ trước.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleLookup(inputText || analysisResult.input_text, true)}
                disabled={isLoading}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--kb-green)] underline shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Phân tích lại</span>
              </button>
            </div>
          )}

          {/* 1. Ruby & Reading */}
          <div className="space-y-3 p-5 sm:p-6 bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] rounded-2xl">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-green)] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Câu tiếng Nhật chuẩn &amp; Furigana</span>
              </span>

              <button
                type="button"
                onClick={() =>
                  speech.speak(
                    analysisResult.japanese_plain || analysisResult.reading_hiragana,
                    speed
                  )
                }
                className="jpd-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Phát âm ({speed}x)</span>
              </button>
            </div>

            <div className="jpd-kanji text-2xl sm:text-3xl font-bold text-[var(--kb-text)] leading-loose py-1.5 tracking-wide">
              {renderJapaneseWithFurigana(
                analysisResult.japanese_ruby_html || analysisResult.japanese_plain,
                true
              )}
            </div>

            {analysisResult.reading_hiragana && (
              <p className="text-xs sm:text-sm text-[var(--kb-green)] font-bold font-japanese border-t border-[var(--kb-border)] pt-2">
                Cách đọc: {analysisResult.reading_hiragana}
              </p>
            )}
          </div>

          {/* 2. Meaning */}
          <div className="p-4 sm:p-5 bg-[var(--kb-green-soft)] border border-[var(--kb-border-strong)] rounded-2xl space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-green)]">
              Bản dịch tiếng Việt
            </span>
            <p className="jpd-serif text-base sm:text-xl font-bold text-[var(--kb-text)]">
              {analysisResult.vietnamese_translation}
            </p>
          </div>

          {analysisResult.example_jp && (
            <div className="p-4 bg-[var(--kb-tile-bg)] border border-[var(--kb-border)] rounded-2xl space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-muted)]">
                Câu ví dụ trong giáo trình
              </span>
              <p className="text-sm sm:text-base font-japanese font-bold text-[var(--kb-text)]">
                {analysisResult.example_jp}
              </p>
              {analysisResult.example_vi && (
                <p className="text-xs sm:text-sm text-[var(--kb-muted)]">
                  {analysisResult.example_vi}
                </p>
              )}
            </div>
          )}

          {/* 4. Breakdown */}
          {analysisResult.breakdown && analysisResult.breakdown.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--kb-text)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#bc5452]" />
                  <span>Bóc tách từ vựng ({analysisResult.breakdown.length})</span>
                </span>
                <span className="text-[11px] text-[var(--kb-muted)]">
                  Bấm <b className="text-[var(--kb-green)]">+ Lưu</b> để đưa vào kho Tự thêm của Từ vựng N5
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {analysisResult.breakdown.map((item, idx) => {
                  const isSaved = savedWordIds.has(item.word);
                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl border border-[var(--kb-border)] bg-[var(--kb-tile-bg)] flex items-center justify-between gap-3 hover:border-[var(--kb-green)] transition-colors"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="jpd-kanji text-base sm:text-lg font-bold text-[var(--kb-text)]">
                            {item.word}
                          </span>
                          <span className="text-xs font-semibold text-[var(--kb-green)] font-japanese">
                            {item.reading}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--kb-muted)]">
                          {item.han_viet && (
                            <span className="px-1.5 py-0.5 bg-[var(--kb-peach)] text-[var(--kb-hint-text)] rounded font-semibold text-[10px]">
                              {item.han_viet}
                            </span>
                          )}
                          <span>{item.meaning}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => speech.speak(item.reading || item.word, speed)}
                          className="jpd-btn-outline p-1.5"
                          title="Nghe phát âm từ này"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSaveToFlashcard(item)}
                          disabled={isSaved}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            isSaved
                              ? 'bg-[var(--kb-ok-bg)] text-[var(--kb-ok-text)] border border-[var(--kb-ok-border)]/40'
                              : 'jpd-btn-primary'
                          }`}
                        >
                          {isSaved ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span className="text-[11px]">Đã lưu</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3 h-3" />
                              <span className="text-[11px]">+ Lưu</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {analysisResult.grammar_explanation && (
            <div className="p-4 sm:p-5 bg-[var(--kb-hint-bg)] border border-[var(--kb-border-strong)] rounded-2xl space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-hint-text)] flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Giải thích ngữ pháp &amp; Cấu trúc câu</span>
              </span>
              <p className="text-xs sm:text-sm text-[var(--kb-text)] leading-relaxed">
                {analysisResult.grammar_explanation}
              </p>
            </div>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="jpd-card p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--kb-text)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[var(--kb-muted)]" />
              <span>Lịch sử tra cứu gần đây ({history.length}/20)</span>
            </span>

            <button
              type="button"
              onClick={() => {
                clearAiLookupHistory();
                setHistory([]);
              }}
              className="text-[11px] text-[var(--kb-muted)] hover:text-[var(--kb-err-text)] font-semibold"
            >
              Xóa lịch sử
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectHistory(item)}
                className="px-3 py-1.5 rounded-xl border border-[var(--kb-border)] bg-[var(--kb-tile-bg)] hover:border-[var(--kb-green)] text-xs text-[var(--kb-text)] font-japanese transition-all flex items-center gap-2"
                title={`Tra lại: ${item.query}`}
              >
                <span className="truncate max-w-[200px]">{item.query}</span>
                <span className="text-[10px] text-[var(--kb-subtle)] font-sans">{item.timestamp}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
