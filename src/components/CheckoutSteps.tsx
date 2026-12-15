import { Check, CreditCard, MapPin, ShoppingCart } from 'lucide-react';
import { toPersianDigits } from '../lib/format';

interface CheckoutStepsProps {
  currentStep: 1 | 2 | 3;
  onNavigateCart?: () => void;
  onNavigateCheckout?: () => void;
  canNavigateCheckout?: boolean;
}

export function CheckoutSteps({
  currentStep,
  onNavigateCart,
  onNavigateCheckout,
  canNavigateCheckout = false,
}: CheckoutStepsProps) {
  const steps = [
    {
      number: 1 as const,
      label: '۱. سبد خرید',
      icon: ShoppingCart,
      clickable: currentStep === 2 && Boolean(onNavigateCart),
      onClick: onNavigateCart,
    },
    {
      number: 2 as const,
      label: '۲. آدرس و ارسال',
      icon: MapPin,
      clickable: currentStep === 1 && canNavigateCheckout && Boolean(onNavigateCheckout),
      onClick: onNavigateCheckout,
    },
    {
      number: 3 as const,
      label: '۳. پرداخت',
      icon: CreditCard,
      clickable: false,
      onClick: undefined,
    },
  ];

  return (
    <nav
      aria-label="مراحل ثبت سفارش"
      className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] px-4 sm:px-6 py-4"
    >
      <ol className="flex items-center justify-between gap-2 sm:gap-4">
        {steps.map((step, index) => {
          const isCompleted = currentStep > step.number;
          const isActive = currentStep === step.number;
          const Icon = step.icon;

          const circleClass = isCompleted
            ? 'bg-[var(--exo-accent)] border-[var(--exo-accent)] text-white'
            : isActive
              ? 'bg-[var(--exo-accent-soft)] border-[var(--exo-accent)] text-[var(--exo-accent-text)]'
              : 'bg-[var(--exo-surface-2)] border-[var(--exo-border)] text-[var(--exo-text-muted)]';

          const labelClass = isCompleted || isActive
            ? 'text-[var(--exo-text-primary)] font-bold'
            : 'text-[var(--exo-text-muted)] font-medium';

          const content = (
            <span className="inline-flex items-center gap-2 sm:gap-2.5">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition-colors duration-150 ${circleClass}`}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Icon className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
              <span className={`text-xs sm:text-sm whitespace-nowrap ${labelClass}`}>
                {step.label}
              </span>
            </span>
          );

          return (
            <li
              key={step.number}
              aria-current={isActive ? 'step' : undefined}
              className="flex flex-1 items-center last:flex-none"
            >
              {step.clickable && step.onClick ? (
                <button
                  type="button"
                  onClick={step.onClick}
                  className="rounded-xl px-1.5 py-1 hover:bg-[var(--exo-surface-2)] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--exo-accent)]"
                >
                  {content}
                </button>
              ) : (
                <div className="px-1.5 py-1">
                  <span className="sr-only">مرحله {toPersianDigits(step.number)} </span>
                  {content}
                </div>
              )}

              {index < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`mx-2 sm:mx-4 h-px flex-1 min-w-4 transition-colors duration-150 ${
                    currentStep > step.number ? 'bg-[var(--exo-accent)]' : 'bg-[var(--exo-border)]'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
