import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, Play, RotateCcw, Undo2 } from 'lucide-react';

/**
 * Exact Kanji Bloom "Luyện viết" & "Thứ tự nét" Modal:
 * - Kanji dropdown selector (all 630 kanji)
 * - "Mẫu mờ" checkbox toggle (KanjiVG guide)
 * - 320x320 crosshair board with KanjiVG SVG under HTML5 Canvas
 * - Stroke stepper < Nét X / N > + "Xem nét" animated playback
 * - "Hoàn tác", "Viết lại", "Xong"
 */
export default function WritingModal({
  isOpen,
  initialKanji,
  autoPlay = false,
  dataset,
  onClose,
}) {
  const [selectedK, setSelectedK] = useState(initialKanji || '日');
  const [showGuide, setShowGuide] = useState(true);
  const [activeStroke, setActiveStroke] = useState(() => (autoPlay ? 1 : 0));
  const [isPlaying, setIsPlaying] = useState(autoPlay);

  const canvasRef = useRef(null);
  const strokesHistoryRef = useRef([]); // array of arrays of {x, y}
  const drawingRef = useRef(false);
  const playTimerRef = useRef(null);

  const kanjiObj = dataset?.byKanji?.[selectedK] || dataset?.chars?.[0];
  const paths = dataset?.strokes?.[kanjiObj?.k] || [];
  const totalStrokes = paths.length;

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1b3b30';
    ctx.lineWidth = 7.5;

    for (const stroke of strokesHistoryRef.current) {
      if (!stroke.length) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i].x, stroke[i].y);
      }
      if (stroke.length === 1) {
        ctx.lineTo(stroke[0].x + 0.5, stroke[0].y + 0.5);
      }
      ctx.stroke();
    }
  }, []);

  const clearCanvas = useCallback(() => {
    strokesHistoryRef.current = [];
    redrawCanvas();
  }, [redrawCanvas]);

  const undoCanvas = useCallback(() => {
    strokesHistoryRef.current.pop();
    redrawCanvas();
  }, [redrawCanvas]);

  const stopPlayback = useCallback(() => {
    if (playTimerRef.current) {
      clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  const startPlayback = useCallback(() => {
    if (playTimerRef.current) {
      clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
    if (!totalStrokes) return;
    setIsPlaying(true);
    setActiveStroke(1);
    let step = 1;
    playTimerRef.current = setInterval(() => {
      step += 1;
      if (step > totalStrokes) {
        clearInterval(playTimerRef.current);
        playTimerRef.current = null;
        setIsPlaying(false);
      } else {
        setActiveStroke(step);
      }
    }, 680);
  }, [totalStrokes]);

  // Manage interval timer for initial autoPlay and cleanup on unmount
  useEffect(() => {
    if (!autoPlay || !totalStrokes) return undefined;
    let step = 1;
    playTimerRef.current = setInterval(() => {
      step += 1;
      if (step > totalStrokes) {
        clearInterval(playTimerRef.current);
        playTimerRef.current = null;
        setIsPlaying(false);
      } else {
        setActiveStroke(step);
      }
    }, 680);
    return () => {
      if (playTimerRef.current) {
        clearInterval(playTimerRef.current);
        playTimerRef.current = null;
      }
    };
  }, [autoPlay, totalStrokes]);

  const handleSelectKanji = (nextK) => {
    stopPlayback();
    setSelectedK(nextK);
    setActiveStroke(0);
    clearCanvas();
  };

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    strokesHistoryRef.current.push([getPoint(e)]);
    redrawCanvas();
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const current = strokesHistoryRef.current[strokesHistoryRef.current.length - 1];
    if (current) {
      current.push(getPoint(e));
      redrawCanvas();
    }
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  if (!isOpen || !kanjiObj) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="kb-card w-full max-w-md p-5 sm:p-6 relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="kb-serif text-xl font-bold text-[var(--kb-text)]">
              Luyện viết · <span className="kb-kanji-font">{kanjiObj.k}</span> {kanjiObj.hv}
            </h3>
            <p className="text-xs text-[var(--kb-muted)] mt-0.5">
              {kanjiObj.vi} · Bộ {kanjiObj.rad} · {totalStrokes} nét
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--kb-green-soft)] text-[var(--kb-muted)]"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector + Mẫu mờ */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <select
            value={kanjiObj.k}
            onChange={(e) => handleSelectKanji(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-sm font-medium text-[var(--kb-text)] max-w-[220px]"
          >
            {dataset.chars.map((c) => (
              <option key={c.k} value={c.k}>
                N{c.lv} · {c.k} ({c.hv} — {c.vi})
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-[var(--kb-text)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showGuide}
              onChange={(e) => setShowGuide(e.target.checked)}
              className="w-4 h-4 accent-[#265a48] rounded"
            />
            <span>Mẫu mờ</span>
          </label>
        </div>

        {/* Crosshair Writing Board (320x320) */}
        <div className="kb-crosshair w-full max-w-[320px] aspect-square mx-auto relative overflow-hidden select-none">
          {/* KanjiVG SVG layer underneath */}
          <svg
            viewBox="0 0 109 109"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* Faint guide for all strokes */}
            {showGuide &&
              paths.map((d, idx) => (
                <path
                  key={`guide-${idx}`}
                  d={d}
                  fill="none"
                  stroke="#94a39c"
                  strokeOpacity="0.26"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

            {/* Animated / stepped stroke overlay */}
            {activeStroke > 0 &&
              paths.slice(0, activeStroke).map((d, idx) => {
                const isCurrent = idx === activeStroke - 1;
                return (
                  <path
                    key={`step-${kanjiObj.k}-${idx}-${isCurrent ? 'cur' : 'past'}`}
                    d={d}
                    fill="none"
                    stroke={isCurrent ? '#e06c62' : '#265a48'}
                    strokeWidth={isCurrent ? '4.8' : '4.0'}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={isCurrent ? '300' : undefined}
                    className={isCurrent ? 'kb-stroke-anim' : ''}
                  />
                );
              })}
          </svg>

          {/* Interactive HTML5 Canvas on top */}
          <canvas
            ref={canvasRef}
            width={320}
            height={320}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute inset-0 w-full h-full touch-none cursor-crosshair"
          />
        </div>

        {/* Stroke Stepper & Animation */}
        <div className="flex items-center justify-between gap-2 mt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                setActiveStroke((s) => Math.max(0, s - 1));
              }}
              disabled={activeStroke <= 0}
              className="kb-btn-outline p-2 disabled:opacity-40"
              title="Nét trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-[var(--kb-text)] min-w-[82px] text-center">
              Nét {activeStroke} / {totalStrokes}
            </span>
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                setActiveStroke((s) => Math.min(totalStrokes, s + 1));
              }}
              disabled={activeStroke >= totalStrokes}
              className="kb-btn-outline p-2 disabled:opacity-40"
              title="Nét sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={startPlayback}
            className="kb-btn-primary px-3.5 py-2 text-sm inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4" />
            <span>{isPlaying ? 'Đang chạy...' : 'Xem nét'}</span>
          </button>
        </div>

        {/* Canvas Actions */}
        <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-[var(--kb-border)]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={undoCanvas}
              className="kb-btn-outline px-3 py-1.5 text-sm inline-flex items-center gap-1.5"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Hoàn tác</span>
            </button>
            <button
              type="button"
              onClick={clearCanvas}
              className="kb-btn-outline px-3 py-1.5 text-sm inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Viết lại</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="kb-btn-primary px-4 py-1.5 text-sm"
          >
            Xong
          </button>
        </div>

        <p className="text-[11px] text-[var(--kb-subtle)] mt-3 text-center">
          Tự luyện viết và đối chiếu mẫu nét · Dữ liệu nét vẽ từ KanjiVG (CC BY-SA 3.0)
        </p>
      </div>
    </div>
  );
}
