import { AlertCircle, Check, Loader2, MapPin, X } from 'lucide-react';
import { useEffect } from 'react';

export interface AddressConfirmSummary {
  title?: string;
  recipientName: string;
  recipientPhone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
}

interface AddressConfirmModalProps {
  isOpen: boolean;
  summary: AddressConfirmSummary | null;
  saving?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function AddressConfirmModal({
  isOpen,
  summary,
  saving = false,
  error = null,
  onConfirm,
  onCancel,
}: AddressConfirmModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onCancel]);

  if (!isOpen || !summary) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="address-confirm-modal-title"
      onClick={() => {
        if (!saving) onCancel();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto mini-scrollbar overscroll-contain rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--exo-divider)] pb-3.5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--exo-accent-soft)] border border-[var(--exo-accent-border)] text-[var(--exo-accent)]">
              <MapPin className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="address-confirm-modal-title"
                className="text-sm sm:text-base font-extrabold text-[var(--exo-text-primary)] leading-snug"
              >
                آیا از صحت آدرس و مشخصات واردشده مطمئن هستید؟
              </h2>
              <p className="mt-1 text-xs text-[var(--exo-text-muted)]">
                لطفاً پیش از ذخیره نهایی، نشانی و اطلاعات گیرنده را بررسی کنید.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            aria-label="بستن پنجره تایید آدرس"
            className="rounded-lg p-1.5 text-[var(--exo-text-muted)] hover:bg-[var(--exo-surface-2)] hover:text-[var(--exo-text-primary)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <dl className="rounded-xl bg-[var(--exo-surface-2)] border border-[var(--exo-border)] p-4 space-y-2.5 text-xs sm:text-sm">
          {summary.title && (
            <div className="flex items-baseline justify-between gap-3 border-b border-[var(--exo-divider)] pb-2">
              <dt className="text-[var(--exo-text-muted)] shrink-0">عنوان آدرس</dt>
              <dd className="font-bold text-[var(--exo-text-primary)] text-left">
                {summary.title}
              </dd>
            </div>
          )}

          <div className="flex items-baseline justify-between gap-3 border-b border-[var(--exo-divider)] pb-2">
            <dt className="text-[var(--exo-text-muted)] shrink-0">استان و شهر</dt>
            <dd className="font-bold text-[var(--exo-text-primary)] text-left">
              {summary.province}، {summary.city}
            </dd>
          </div>

          <div className="space-y-1 border-b border-[var(--exo-divider)] pb-2">
            <dt className="text-[var(--exo-text-muted)]">نشانی کامل</dt>
            <dd className="font-medium text-[var(--exo-text-body)] leading-6">
              {summary.address}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-b border-[var(--exo-divider)] pb-2">
            <dt className="text-[var(--exo-text-muted)] shrink-0">کد پستی</dt>
            <dd dir="ltr" className="font-bold text-[var(--exo-text-primary)] tabular-nums">
              {summary.postalCode}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3 border-b border-[var(--exo-divider)] pb-2">
            <dt className="text-[var(--exo-text-muted)] shrink-0">گیرنده</dt>
            <dd className="font-semibold text-[var(--exo-text-primary)] text-left">
              {summary.recipientName}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--exo-text-muted)] shrink-0">شماره موبایل</dt>
            <dd dir="ltr" className="font-bold text-[var(--exo-text-primary)] tabular-nums">
              {summary.recipientPhone}
            </dd>
          </div>
        </dl>

        {error && (
          <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onConfirm}
            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{saving ? 'در حال ثبت آدرس...' : 'تایید و ثبت آدرس'}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="min-h-[42px] rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-xs sm:text-sm font-medium text-[var(--exo-text-body)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-text-primary)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            بازگشت و ویرایش
          </button>
        </div>
      </div>
    </div>
  );
}
