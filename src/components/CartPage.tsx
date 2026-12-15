import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react';
import { getCartSubtotalToman, getCartTotalCount, MAX_ITEM_QUANTITY } from '../lib/cart';
import { calculateShippingToman, formatTomanNumber, toPersianDigits } from '../lib/format';
import type { CartItem, CheckoutSettings, CustomerProfile } from '../types/catalog';
import { CheckoutSteps } from './CheckoutSteps';
import { ProductImage } from './ProductImage';

interface CartPageProps {
  cartItems: CartItem[];
  checkoutSettings: CheckoutSettings;
  customer: CustomerProfile | null;
  customerAuthLoading: boolean;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onNavigateProduct: (slug: string) => void;
  onNavigateHome: () => void;
  onNavigatePath: (path: string) => void;
}

export function CartPage({
  cartItems,
  checkoutSettings,
  customer,
  customerAuthLoading,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onNavigateProduct,
  onNavigateHome,
  onNavigatePath,
}: CartPageProps) {
  const totalCount = getCartTotalCount(cartItems);
  const subtotalToman = getCartSubtotalToman(cartItems);
  const shippingToman =
    cartItems.length > 0 ? calculateShippingToman(subtotalToman, checkoutSettings) : 0;
  const totalPayableToman = subtotalToman + shippingToman;

  const hasFreeShippingThreshold =
    checkoutSettings.shippingCostToman > 0 && checkoutSettings.freeShippingThresholdToman > 0;
  const remainingForFreeShipping =
    hasFreeShippingThreshold && subtotalToman < checkoutSettings.freeShippingThresholdToman
      ? checkoutSettings.freeShippingThresholdToman - subtotalToman
      : 0;

  const handleConfirmOrder = () => {
    if (cartItems.length === 0 || customerAuthLoading) return;
    if (!customer) {
      onNavigatePath('/login?redirect=/checkout');
      return;
    }
    onNavigatePath('/checkout');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <CheckoutSteps
        currentStep={1}
        canNavigateCheckout={cartItems.length > 0 && Boolean(customer)}
        onNavigateCheckout={() => {
          if (cartItems.length > 0) {
            handleConfirmOrder();
          }
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--exo-divider)] pb-4">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[var(--exo-text-primary)]">
            سبد خرید شما
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--exo-text-muted)] tabular-nums">
            {cartItems.length > 0
              ? `${toPersianDigits(totalCount)} کالا آماده بررسی و ثبت سفارش`
              : 'هنوز کالایی به سبد خرید اضافه نشده است'}
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--exo-text-muted)] hover:text-[var(--exo-accent-text)] transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
          <span>بازگشت به فروشگاه</span>
        </button>
      </div>

      {cartItems.length === 0 ? (
        <section className="mx-auto max-w-2xl rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--exo-surface-2)] border border-[var(--exo-border)] text-[var(--exo-text-muted)]">
            <ShoppingBag className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-[var(--exo-text-primary)]">
            سبد خرید شما خالی است
          </h2>
          <p className="text-xs sm:text-sm text-[var(--exo-text-muted)] max-w-md mx-auto leading-relaxed">
            قطعات سخت‌افزار، لپ‌تاپ یا تجهیزات گیمینگ مورد نظر خود را از کاتالوگ انتخاب کنید تا برای ثبت سفارش آماده شوند.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--exo-accent)] px-6 py-3 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              <span>مشاهده محصولات فروشگاه</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Right Column (RTL): Cart Items List */}
          <div className="lg:col-span-8 space-y-4">
            {hasFreeShippingThreshold && (
              <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--exo-accent-text)] flex items-center gap-2.5 tabular-nums">
                <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                {remainingForFreeShipping > 0 ? (
                  <span>
                    تا ارسال رایگان،{' '}
                    <strong>{formatTomanNumber(remainingForFreeShipping)} تومان</strong> دیگر به سبد
                    خرید خود اضافه کنید.
                  </span>
                ) : (
                  <span className="font-semibold">
                    تبریک! سفارش شما شامل ارسال رایگان شده است.
                  </span>
                )}
              </div>
            )}

            <section className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--exo-divider)] bg-[var(--exo-surface-2)]">
                <span className="text-xs sm:text-sm font-bold text-[var(--exo-text-primary)] tabular-nums">
                  اقلام انتخاب‌شده ({toPersianDigits(cartItems.length)} ردیف)
                </span>
                <button
                  type="button"
                  onClick={onClearCart}
                  className="text-xs font-medium text-[var(--exo-text-muted)] hover:text-[var(--exo-danger-text)] transition-colors cursor-pointer"
                >
                  پاک کردن سبد
                </button>
              </div>

              <div className="divide-y divide-[var(--exo-divider)]">
                {cartItems.map((item) => (
                  <article
                    key={item.productId}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center justify-between"
                  >
                    <div className="flex items-start gap-4 flex-1 min-w-0">
                      <a
                        href={`/product/${encodeURIComponent(item.slug)}`}
                        onClick={(e) => {
                          if (
                            e.button === 0 &&
                            !e.metaKey &&
                            !e.ctrlKey &&
                            !e.shiftKey &&
                            !e.altKey
                          ) {
                            e.preventDefault();
                            onNavigateProduct(item.slug);
                          }
                        }}
                        className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-image-bg)] p-2 flex items-center justify-center overflow-hidden"
                      >
                        <ProductImage
                          src={item.image_url}
                          alt={item.name}
                          className="h-full w-full object-contain"
                        />
                      </a>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <a
                          href={`/product/${encodeURIComponent(item.slug)}`}
                          onClick={(e) => {
                            if (
                              e.button === 0 &&
                              !e.metaKey &&
                              !e.ctrlKey &&
                              !e.shiftKey &&
                              !e.altKey
                            ) {
                              e.preventDefault();
                              onNavigateProduct(item.slug);
                            }
                          }}
                          dir="auto"
                          className="block text-sm sm:text-base font-bold text-[var(--exo-text-primary)] hover:text-[var(--exo-accent-text)] transition-colors leading-6"
                        >
                          {item.name}
                        </a>

                        {(item.brand || item.category) && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--exo-text-muted)]">
                            {item.brand && <span>{item.brand}</span>}
                            {item.brand && item.category && <span aria-hidden="true">·</span>}
                            {item.category && <span>{item.category}</span>}
                          </div>
                        )}

                        <div className="text-xs text-[var(--exo-text-muted)] tabular-nums">
                          قیمت واحد: {formatTomanNumber(item.price_toman)} تومان
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--exo-divider)] shrink-0">
                      <div className="inline-flex items-center rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)]">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.productId, item.quantity + 1)}
                          disabled={item.quantity >= MAX_ITEM_QUANTITY}
                          aria-label={`افزایش تعداد ${item.name}`}
                          className="flex h-10 w-10 items-center justify-center text-[var(--exo-text-body)] hover:text-[var(--exo-accent-text)] disabled:opacity-40 cursor-pointer transition-colors"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="min-w-8 text-center text-sm font-bold text-[var(--exo-text-primary)] tabular-nums">
                          {toPersianDigits(item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.productId, item.quantity - 1)}
                          aria-label={`کاهش تعداد ${item.name}`}
                          className="flex h-10 w-10 items-center justify-center text-[var(--exo-text-body)] hover:text-[var(--exo-danger-text)] cursor-pointer transition-colors"
                        >
                          {item.quantity <= 1 ? (
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Minus className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <div className="text-left min-w-[115px] tabular-nums">
                        <div className="text-sm sm:text-base font-extrabold text-[var(--exo-text-primary)]">
                          {formatTomanNumber(item.price_toman * item.quantity)}
                          <span className="text-xs font-normal text-[var(--exo-text-muted)] mr-1">
                            تومان
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.productId)}
                        aria-label={`حذف ${item.name} از سبد خرید`}
                        className="rounded-xl p-2 text-[var(--exo-text-muted)] hover:bg-[var(--exo-danger-bg)] hover:text-[var(--exo-danger-text)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>

          {/* Left Sticky Column (RTL): Order Totals & CTA */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20">
            <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-5 sm:p-6 space-y-5">
              <h2 className="text-base font-bold text-[var(--exo-text-primary)] border-b border-[var(--exo-divider)] pb-3.5">
                خلاصه سبد خرید
              </h2>

              <div className="space-y-3 text-xs sm:text-sm">
                <div className="flex items-center justify-between text-[var(--exo-text-body)]">
                  <span>تعداد کالاها</span>
                  <span className="font-semibold tabular-nums">
                    {toPersianDigits(totalCount)} عدد
                  </span>
                </div>

                <div className="flex items-center justify-between text-[var(--exo-text-body)]">
                  <span>جمع کل کالاها</span>
                  <span className="font-semibold tabular-nums">
                    {formatTomanNumber(subtotalToman)} تومان
                  </span>
                </div>

                <div className="flex items-center justify-between text-[var(--exo-text-body)]">
                  <span>هزینه ارسال برآوردی</span>
                  <span className="font-semibold tabular-nums text-[var(--exo-accent-text)]">
                    {shippingToman === 0
                      ? 'رایگان'
                      : `${formatTomanNumber(shippingToman)} تومان`}
                  </span>
                </div>

                {hasFreeShippingThreshold && (
                  <div className="text-[11px] text-[var(--exo-text-muted)] tabular-nums">
                    ارسال رایگان برای سفارش‌های بالای{' '}
                    {formatTomanNumber(checkoutSettings.freeShippingThresholdToman)} تومان
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-[var(--exo-divider)] pt-3.5 text-sm sm:text-base font-extrabold text-[var(--exo-text-primary)]">
                  <span>جمع کل قابل پرداخت</span>
                  <span className="tabular-nums text-[var(--exo-accent-text)]">
                    {formatTomanNumber(totalPayableToman)} تومان
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={customerAuthLoading}
                onClick={handleConfirmOrder}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-4 py-3.5 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {customerAuthLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {customerAuthLoading ? 'در حال بررسی حساب کاربری...' : 'تایید و تکمیل سفارش'}
                </span>
              </button>

              {!customerAuthLoading && !customer && (
                <p className="text-[11px] text-[var(--exo-text-muted)] leading-relaxed">
                  در صورت نداشتن حساب یا خروج از سیستم، ابتدا به صفحه ورود منتقل می‌شوید و پس از ورود مستقیماً به انتخاب آدرس برمی‌گردید.
                </p>
              )}

              <div className="flex items-center gap-2 text-[11px] text-[var(--exo-text-muted)] pt-1 border-t border-[var(--exo-divider)]">
                <ShieldCheck className="w-4 h-4 text-[var(--exo-accent)] shrink-0" aria-hidden="true" />
                <span>تضمین اصالت کالا، گارانتی معتبر و محاسبه دقیق قیمت در لحظه ثبت سفارش.</span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
