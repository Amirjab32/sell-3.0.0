import { ArrowLeft, CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicProduct } from '../types/catalog';
import { ProductImage } from './ProductImage';

export interface CartToastItem {
  product: PublicProduct;
  triggerId: number;
}

interface CartToastProps {
  toast: CartToastItem | null;
  onDismiss: () => void;
  onNavigateCart: () => void;
}

const AUTO_DISMISS_MS = 4000;
const EXIT_TRANSITION_MS = 180;

export function CartToast({ toast, onDismiss, onNavigateCart }: CartToastProps) {
  const [renderedToast, setRenderedToast] = useState<CartToastItem | null>(toast);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  const remainingMsRef = useRef(AUTO_DISMISS_MS);
  const startedAtRef = useRef(0);
  const autoDismissTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearAutoDismissTimer = useCallback(() => {
    if (autoDismissTimerRef.current !== null) {
      window.clearTimeout(autoDismissTimerRef.current);
      autoDismissTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (toast) {
      remainingMsRef.current = AUTO_DISMISS_MS;
      startedAtRef.current = 0;
      setRenderedToast(toast);
      rafRef.current = window.requestAnimationFrame(() => {
        setVisible(true);
      });
    } else {
      clearAutoDismissTimer();
      setVisible(false);
      setPaused(false);
      exitTimerRef.current = window.setTimeout(() => {
        setRenderedToast(null);
      }, EXIT_TRANSITION_MS);
    }

    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [toast, clearAutoDismissTimer]);

  useEffect(() => {
    clearAutoDismissTimer();
    if (!renderedToast || !toast || !visible || paused) return;

    const delay = Math.max(0, remainingMsRef.current);
    if (delay === 0) {
      onDismiss();
      return;
    }

    startedAtRef.current = Date.now();
    autoDismissTimerRef.current = window.setTimeout(() => {
      remainingMsRef.current = 0;
      onDismiss();
    }, delay);

    return clearAutoDismissTimer;
  }, [renderedToast, toast, visible, paused, onDismiss, clearAutoDismissTimer]);

  const handlePause = () => {
    if (!paused) {
      if (startedAtRef.current > 0) {
        const elapsed = Date.now() - startedAtRef.current;
        remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
        startedAtRef.current = 0;
      }
      clearAutoDismissTimer();
      setPaused(true);
    }
  };

  const handleResume = () => {
    if (paused) {
      setPaused(false);
    }
  };

  if (!renderedToast) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed z-50 pointer-events-none inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] flex justify-center sm:inset-x-auto sm:left-5 sm:bottom-5 sm:justify-start"
    >
      <div
        role="status"
        dir="rtl"
        onMouseEnter={handlePause}
        onMouseLeave={handleResume}
        onFocus={handlePause}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            handleResume();
          }
        }}
        className={`w-full max-w-sm sm:w-[376px] rounded-2xl border border-[var(--exo-border)] bg-[var(--exo-surface)] shadow-[var(--exo-card-shadow)] p-3.5 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
          visible
            ? 'pointer-events-auto opacity-100 translate-y-0'
            : 'pointer-events-none opacity-0 translate-y-2'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 shrink-0 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-image-bg)] p-1 flex items-center justify-center overflow-hidden">
            <ProductImage
              src={renderedToast.product.image_url}
              alt={renderedToast.product.image_alt || renderedToast.product.name}
              className="h-full w-full object-contain"
            />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <CheckCircle2
                  className="w-4 h-4 shrink-0 text-[var(--exo-accent)]"
                  aria-hidden="true"
                />
                <span className="text-xs font-bold text-[var(--exo-accent-text)] whitespace-nowrap">
                  به سبد خرید اضافه شد
                </span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="بستن اعلان سبد خرید"
                className="shrink-0 -mt-0.5 -ml-0.5 rounded-lg p-1 text-[var(--exo-text-muted)] hover:bg-[var(--exo-surface-2)] hover:text-[var(--exo-text-primary)] transition-colors duration-150 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p
              dir="auto"
              title={renderedToast.product.name}
              className="mt-1 text-xs font-semibold text-[var(--exo-text-primary)] truncate leading-5"
            >
              {renderedToast.product.name}
            </p>

            <div className="mt-2.5 flex items-center justify-end">
              <a
                href="/cart"
                onClick={(e) => {
                  if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    onDismiss();
                    onNavigateCart();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--exo-accent-text)] hover:bg-[var(--exo-accent)] hover:text-white hover:border-[var(--exo-accent)] transition-colors duration-150 cursor-pointer"
              >
                <span>رفتن به سبد خرید</span>
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
