import React, { useEffect, useRef, useState } from 'react';

const DRAG_THRESHOLD_PX = 5;

export default function HorizontalScrollStrip({ children, className = '', activeKey, ariaLabel }) {
  const containerRef = useRef(null);
  const suppressClickRef = useRef(false);
  const dragCleanupRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [canScroll, setCanScroll] = useState(false);

  // Track whether content overflows horizontally so grab cursor only appears when scrollable
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const updateOverflow = () => {
      setCanScroll(el.scrollWidth > el.clientWidth + 1);
    };

    updateOverflow();

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateOverflow);
      resizeObserver.observe(el);
    }
    window.addEventListener('resize', updateOverflow);

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', updateOverflow);
    };
  }, [children]);

  // Convert vertical mouse wheel into smooth horizontal scrolling when hovering over the strip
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

  // Cleanup any in-flight drag listeners if component unmounts mid-drag
  useEffect(() => {
    return () => {
      if (dragCleanupRef.current) {
        dragCleanupRef.current();
        dragCleanupRef.current = null;
      }
    };
  }, []);

  const handleMouseDown = (e) => {
    // Primary button only
    if (e.button !== 0) return;
    const el = containerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;

    // Ignore clicks on the native horizontal scrollbar so native scrollbar dragging works seamlessly
    const rect = el.getBoundingClientRect();
    if (e.clientY >= rect.top + el.clientTop + el.clientHeight) {
      return;
    }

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
        setIsDragging(true);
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
        setIsDragging(false);
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
    };

    if (dragCleanupRef.current) {
      dragCleanupRef.current();
    }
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

  const cursorClass = isDragging ? 'cursor-grabbing select-none' : canScroll ? 'cursor-grab' : '';

  return (
    <div
      ref={containerRef}
      role={ariaLabel ? 'region' : undefined}
      aria-label={ariaLabel}
      onMouseDown={handleMouseDown}
      onClickCapture={handleClickCapture}
      className={`jpd-h-scrollbar ${cursorClass} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
