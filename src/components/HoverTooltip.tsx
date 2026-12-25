import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

interface HoverTooltipProps {
  content: string;
  children: ReactNode;
  placement?: 'top' | 'bottom';
  className?: string;
  disabled?: boolean;
}

interface TooltipPosition {
  top: number;
  left: number;
  arrowLeft: number;
  side: 'top' | 'bottom';
}

const VIEWPORT_PADDING = 10;
const GAP = 8;

export function HoverTooltip({
  content,
  children,
  placement = 'top',
  className = 'inline-flex',
  disabled = false,
}: HoverTooltipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tooltipId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [pos, setPos] = useState<TooltipPosition | null>(null);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tipEl = tooltipRef.current;
    if (!triggerEl || !tipEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const tipWidth = tipEl.offsetWidth || 220;
    const tipHeight = tipEl.offsetHeight || 48;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let side: 'top' | 'bottom' = placement;
    if (side === 'top' && rect.top < tipHeight + GAP + VIEWPORT_PADDING) {
      if (vh - rect.bottom > rect.top) {
        side = 'bottom';
      }
    } else if (
      side === 'bottom' &&
      vh - rect.bottom < tipHeight + GAP + VIEWPORT_PADDING
    ) {
      if (rect.top > vh - rect.bottom) {
        side = 'top';
      }
    }

    const anchorCenterX = rect.left + rect.width / 2;
    const rawLeft = anchorCenterX - tipWidth / 2;
    const clampedLeft = Math.max(
      VIEWPORT_PADDING,
      Math.min(vw - tipWidth - VIEWPORT_PADDING, rawLeft),
    );
    const arrowLeft = Math.max(
      14,
      Math.min(tipWidth - 14, anchorCenterX - clampedLeft),
    );
    const top = side === 'top' ? rect.top - tipHeight - GAP : rect.bottom + GAP;

    setPos({
      top: Math.max(VIEWPORT_PADDING, Math.min(vh - tipHeight - VIEWPORT_PADDING, top)),
      left: clampedLeft,
      arrowLeft,
      side,
    });
  }, [placement]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const rafId = window.requestAnimationFrame(() => {
      updatePosition();
      setIsVisible(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, content, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const close = () => {
      setIsOpen(false);
      setIsVisible(false);
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [isOpen]);

  const handleOpen = () => {
    if (disabled || !content.trim()) return;
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
    setIsVisible(false);
  };

  const handlePointerEnter = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType === 'touch') return;
    handleOpen();
  };

  const handleFocusCapture = (e: FocusEvent<HTMLSpanElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && typeof target.matches === 'function' && target.matches(':focus-visible')) {
      handleOpen();
    }
  };

  return (
    <span
      ref={triggerRef}
      className={className}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handleClose}
      onPointerDown={handleClose}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleClose}
    >
      {children}
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={
              pos
                ? { top: `${pos.top}px`, left: `${pos.left}px` }
                : { top: '-9999px', left: '-9999px' }
            }
            className={`pointer-events-none fixed z-[100] w-max max-w-[min(256px,calc(100vw-20px))] rounded-xl bg-[#2C2A29] text-[#FAF8F5] px-3 py-2 text-[11px] font-normal leading-relaxed shadow-lg transition-all duration-150 ease-out ${
              isVisible
                ? 'opacity-100 translate-y-0'
                : pos?.side === 'bottom'
                  ? 'opacity-0 -translate-y-1'
                  : 'opacity-0 translate-y-1'
            }`}
          >
            {content}
            {pos && (
              <span
                aria-hidden="true"
                style={{ left: `${pos.arrowLeft}px` }}
                className={
                  pos.side === 'top'
                    ? 'absolute top-full -translate-x-1/2 w-0 h-0 border-x-[6px] border-x-transparent border-t-[6px] border-t-[#2C2A29]'
                    : 'absolute bottom-full -translate-x-1/2 w-0 h-0 border-x-[6px] border-x-transparent border-b-[6px] border-b-[#2C2A29]'
                }
              />
            )}
          </div>,
          document.body,
        )}
    </span>
  );
}
