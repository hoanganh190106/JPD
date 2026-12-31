import React, { useCallback, useEffect, useRef, useState } from 'react';

const DRAG_THRESHOLD_PX = 5;
const MIN_THUMB_RATIO = 0.16;

export default function HorizontalScrollStrip({ children, className = '', activeKey, ariaLabel }) {
  const containerRef = useRef(null);
  const trackRef = useRef(null);
  const suppressClickRef = useRef(false);
  const dragCleanupRef = useRef(null);

  const [isDraggingStrip, setIsDraggingStrip] = useState(false);
  const [isDraggingThumb, setIsDraggingThumb] = useState(false);
  const [scrollMetrics, setScrollMetrics] = useState({
    canScroll: false,
    thumbWidthPct: 100,
    thumbLeftPct: 0,
  });

  const syncMetrics = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const { clientWidth, scrollWidth, scrollLeft } = el;
    const maxScroll = scrollWidth - clientWidth;

    if (maxScroll <= 1 || clientWidth <= 0) {
      setScrollMetrics((prev) =>
        prev.canScroll ? { canScroll: false, thumbWidthPct: 100, thumbLeftPct: 0 } : prev
      );
      return;
    }

    const thumbRatio = Math.max(MIN_THUMB_RATIO, Math.min(1, clientWidth / scrollWidth));
    const thumbWidthPct = thumbRatio * 100;
    const progress = Math.max(0, Math.min(1, scrollLeft / maxScroll));
    const thumbLeftPct = progress * (100 - thumbWidthPct);

    setScrollMetrics((prev) => {
      if (
        prev.canScroll &&
        Math.abs(prev.thumbWidthPct - thumbWidthPct) < 0.05 &&
        Math.abs(prev.thumbLeftPct - thumbLeftPct) < 0.05
      ) {
        return prev;
      }
      return { canScroll: true, thumbWidthPct, thumbLeftPct };
    });
  }, []);

  // Sync thumb position and size on scroll, resize, and content updates
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    syncMetrics();
    const rafId = window.requestAnimationFrame(syncMetrics);

    el.addEventListener('scroll', syncMetrics, { passive: true });
    window.addEventListener('resize', syncMetrics);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncMetrics);
      resizeObserver.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', syncMetrics);
      window.removeEventListener('resize', syncMetrics);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [children, syncMetrics]);

  // Convert vertical mouse wheel into horizontal scrolling when hovering over the strip
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const handleWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.deltaY === 0) return;

      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Keep the active pill comfortably inside view when selection changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || activeKey === undefined || activeKey === null) return;

    const activeEl = el.querySelector('[data-active="true"]');
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [activeKey]);

  // Cleanup any in-flight drag listeners on unmount
  useEffect(() => {
    return () => {
      if (dragCleanupRef.current) {
        dragCleanupRef.current();
        dragCleanupRef.current = null;
      }
    };
  }, []);

  // Drag directly on the pill strip with mouse
  const handleStripMouseDown = (e) => {
    if (e.button !== 0) return;
    const el = containerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;

    const startX = e.clientX;
    const startScrollLeft = el.scrollLeft;
    let moved = false;

    const cleanup = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
      dragCleanupRef.current = null;
    };

    const handleMouseMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      if (!moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
        moved = true;
        setIsDraggingStrip(true);
      }
      if (moved) {
        moveEvent.preventDefault();
        el.scrollLeft = startScrollLeft - dx;
      }
    };

    const handleMouseUp = () => {
      cleanup();
      if (moved) {
        suppressClickRef.current = true;
        setIsDraggingStrip(false);
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
    };

    if (dragCleanupRef.current) dragCleanupRef.current();
    dragCleanupRef.current = cleanup;
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
  };

  const handleClickCapture = (e) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  // Drag the visible custom scrollbar thumb (supports both mouse and touch via Pointer Events)
  const handleThumbPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = containerRef.current;
    const track = trackRef.current;
    if (!el || !track) return;

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 1) return;

    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startScrollLeft = el.scrollLeft;
    const trackWidth = track.clientWidth;
    const thumbRatio = Math.max(MIN_THUMB_RATIO, Math.min(1, el.clientWidth / el.scrollWidth));
    const availableTrackPx = Math.max(1, trackWidth * (1 - thumbRatio));

    setIsDraggingThumb(true);

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handlePointerUp);
      dragCleanupRef.current = null;
      setIsDraggingThumb(false);
    };

    const handlePointerMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      el.scrollLeft = startScrollLeft + (dx / availableTrackPx) * maxScroll;
    };

    const handlePointerUp = () => {
      cleanup();
    };

    if (dragCleanupRef.current) dragCleanupRef.current();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handlePointerUp);
  };

  // Click anywhere on the scrollbar track to jump smoothly
  const handleTrackPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = containerRef.current;
    const track = trackRef.current;
    if (!el || !track) return;

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 1) return;

    const rect = track.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const thumbRatio = Math.max(MIN_THUMB_RATIO, Math.min(1, el.clientWidth / el.scrollWidth));
    const thumbWidthPx = rect.width * thumbRatio;
    const availableTrackPx = Math.max(1, rect.width - thumbWidthPx);
    const targetProgress = Math.max(0, Math.min(1, (clickX - thumbWidthPx / 2) / availableTrackPx));

    el.scrollTo({ left: targetProgress * maxScroll, behavior: 'smooth' });
  };

  const cursorClass = isDraggingStrip
    ? 'cursor-grabbing select-none'
    : scrollMetrics.canScroll
      ? 'cursor-grab'
      : '';

  return (
    <div className="flex-1 min-w-0">
      <div
        ref={containerRef}
        role={ariaLabel ? 'region' : undefined}
        aria-label={ariaLabel}
        onMouseDown={handleStripMouseDown}
        onClickCapture={handleClickCapture}
        className={`overflow-x-auto no-scrollbar ${cursorClass} ${className}`.trim()}
      >
        {children}
      </div>

      {scrollMetrics.canScroll && (
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          role="scrollbar"
          aria-orientation="horizontal"
          aria-label="Thanh kéo ngang danh sách bài học"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(
            scrollMetrics.thumbWidthPct < 100
              ? (scrollMetrics.thumbLeftPct / (100 - scrollMetrics.thumbWidthPct)) * 100
              : 0
          )}
          className="relative mt-2 h-2.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] cursor-pointer select-none touch-none"
        >
          <div
            onPointerDown={handleThumbPointerDown}
            style={{
              width: `${scrollMetrics.thumbWidthPct}%`,
              left: `${scrollMetrics.thumbLeftPct}%`,
            }}
            className={`absolute top-0 bottom-0 rounded-full transition-colors ${
              isDraggingThumb
                ? 'bg-[var(--kb-green)] cursor-grabbing'
                : 'bg-[#bcc3ba] hover:bg-[#9aa598] dark:bg-[#49665a] dark:hover:bg-[#5e8273] cursor-grab'
            }`}
          />
        </div>
      )}
    </div>
  );
}
