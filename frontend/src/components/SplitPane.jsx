import { useEffect, useRef, useState } from 'react';

/**
 * Resizable split pane supporting horizontal (left/right) and vertical (top/bottom) splits.
 * Renders a transparent full-screen overlay while dragging so iframes never swallow pointer events.
 */
export default function SplitPane({
  direction = 'horizontal',
  initialSize = 260,
  minFirst = 160,
  minSecond = 180,
  first,
  second,
  showFirst = true,
  showSecond = true,
  className = '',
}) {
  const containerRef = useRef(null);
  const [size, setSize] = useState(initialSize);
  const [isDragging, setIsDragging] = useState(false);

  const isHorizontal = direction === 'horizontal';

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e) => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const total = isHorizontal ? rect.width : rect.height;
      const offset = isHorizontal ? e.clientX - rect.left : e.clientY - rect.top;
      const maxFirst = Math.max(minFirst, total - minSecond);
      const clamped = Math.min(Math.max(offset, minFirst), maxFirst);
      setSize(clamped);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging, isHorizontal, minFirst, minSecond]);

  if (!showFirst && !showSecond) {
    return null;
  }

  if (!showFirst) {
    return <div className={`flex flex-1 min-w-0 min-h-0 overflow-hidden ${className}`}>{second}</div>;
  }

  if (!showSecond) {
    return <div className={`flex flex-1 min-w-0 min-h-0 overflow-hidden ${className}`}>{first}</div>;
  }

  return (
    <div
      ref={containerRef}
      className={`flex flex-1 min-w-0 min-h-0 overflow-hidden ${
        isHorizontal ? 'flex-row' : 'flex-col'
      } ${className}`}
    >
      <div
        style={isHorizontal ? { width: `${size}px` } : { height: `${size}px` }}
        className="shrink-0 min-w-0 min-h-0 overflow-hidden flex"
      >
        {first}
      </div>

      <div
        role="separator"
        aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
        onPointerDown={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        className={`group relative shrink-0 z-20 bg-[#2b2b2b] hover:bg-[#007acc] transition-colors ${
          isDragging ? 'bg-[#007acc]' : ''
        } ${
          isHorizontal
            ? 'w-[3px] cursor-col-resize'
            : 'h-[3px] cursor-row-resize'
        }`}
      >
        {/* Larger invisible hit area for effortless grabbing */}
        <div
          className={`absolute ${
            isHorizontal ? 'inset-y-0 -left-1 -right-1' : 'inset-x-0 -top-1 -bottom-1'
          }`}
        />
      </div>

      <div className="flex-1 min-w-0 min-h-0 overflow-hidden flex">{second}</div>

      {isDragging && (
        <div
          className={`fixed inset-0 z-50 ${
            isHorizontal ? 'cursor-col-resize' : 'cursor-row-resize'
          }`}
        />
      )}
    </div>
  );
}
