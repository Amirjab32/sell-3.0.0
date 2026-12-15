import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  Save,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getCartSubtotalToman, getCartTotalCount } from '../lib/cart';
import { calculateShippingToman, formatTomanNumber, toPersianDigits } from '../lib/format';
import {
  getCitiesForProvince,
  IRAN_PROVINCES,
  isValidIranMobile,
  isValidPostalCode,
  normalizeMobileInput,
  normalizePostalCodeInput,
} from '../lib/iran-locations';
import type {
  CartItem,
  CheckoutSettings,
  CustomerAddress,
  CustomerProfile,
} from '../types/catalog';
import { AddressConfirmModal, type AddressConfirmSummary } from './AddressConfirmModal';
import { CheckoutSteps } from './CheckoutSteps';
import { ProductImage } from './ProductImage';
import { SearchableSelect } from './SearchableSelect';

interface CheckoutPageProps {
  cartItems: CartItem[];
  checkoutSettings: CheckoutSettings;
  customer: CustomerProfile | null;
  customerSessionToken: string | null;
  customerAuthLoading: boolean;
  onCustomerUpdated: (customer: CustomerProfile) => void;
  onLogout: () => void;
  onNavigateHome: () => void;
  onNavigateOrders: () => void;
  onNavigatePath: (path: string) => void;
}

export function CheckoutPage({
  cartItems,
  checkoutSettings,
  customer,
  customerSessionToken,
  customerAuthLoading,
  onCustomerUpdated,
  onLogout,
  onNavigateHome,
  onNavigateOrders,
  onNavigatePath,
}: CheckoutPageProps) {
  // Saved address book state
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [addressesError, setAddressesError] = useState<string | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');

  // New address form state
  const [addressTitle, setAddressTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [address, setAddress] = useState('');
  const [addrFormError, setAddrFormError] = useState<string | null>(null);
  const [addrSaving, setAddrSaving] = useState(false);
  const [pendingAddressConfirm, setPendingAddressConfirm] = useState<AddressConfirmSummary | null>(null);
  const [addrConfirmError, setAddrConfirmError] = useState<string | null>(null);
  const [addrSavedSuccess, setAddrSavedSuccess] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const loadAddresses = useCallback(async () => {
    if (!customer) {
      setAddresses([]);
      setSelectedAddressId('new');
      return;
    }

    setAddressesLoading(true);
    setAddressesError(null);
    try {
      const headers: Record<string, string> = {};
      if (customerSessionToken) {
        headers['X-Customer-Session'] = customerSessionToken;
      }
      const res = await fetch('/api/account/addresses', {
        credentials: 'same-origin',
        headers,
      });
      if (!res.ok) {
        throw new Error('خطا در دریافت لیست آدرس‌های ذخیره‌شده.');
      }
      const json = (await res.json()) as { items?: CustomerAddress[] };
      const list = Array.isArray(json.items) ? json.items : [];
      setAddresses(list);
      if (list.length > 0) {
        const defaultAddr = list.find((a) => a.is_default) ?? list[0];
        setSelectedAddressId(defaultAddr.id);
      } else {
        setSelectedAddressId('new');
      }
    } catch (err) {
      setAddressesError(err instanceof Error ? err.message : 'خطای دریافت آدرس‌ها');
      setSelectedAddressId('new');
    } finally {
      setAddressesLoading(false);
    }
  }, [customer, customerSessionToken]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    if (!customer) {
      setAddressTitle('');
      setRecipientName('');
      setRecipientPhone('');
      setProvince('');
      setCity('');
      setPostalCode('');
      setAddress('');
      return;
    }
    setRecipientName((prev) => prev || customer.full_name || '');
    setRecipientPhone((prev) => prev || normalizeMobileInput(customer.phone || ''));
    setProvince((prev) => prev || customer.province || '');
    setCity((prev) => prev || customer.city || '');
    setPostalCode((prev) => prev || normalizePostalCodeInput(customer.postal_code || ''));
    setAddress((prev) => prev || customer.address || '');
  }, [customer]);

  const subtotalToman = getCartSubtotalToman(cartItems);
  const totalCount = getCartTotalCount(cartItems);
  const shippingToman =
    cartItems.length > 0 ? calculateShippingToman(subtotalToman, checkoutSettings) : 0;
  const totalPayableToman = subtotalToman + shippingToman;

  const selectedSavedAddress =
    selectedAddressId !== 'new'
      ? addresses.find((a) => a.id === selectedAddressId) ?? null
      : null;

  const handleOpenAddressConfirm = () => {
    if (!customer) return;
    setAddrFormError(null);
    setAddrConfirmError(null);
    setAddrSavedSuccess(null);
    setCheckoutError(null);

    const cleanPhone = normalizeMobileInput(recipientPhone);
    const cleanPostal = normalizePostalCodeInput(postalCode);
    setRecipientPhone(cleanPhone);
    setPostalCode(cleanPostal);

    if (recipientName.trim().length < 2) {
      setAddrFormError('نام و نام خانوادگی گیرنده باید حداقل ۲ کاراکتر باشد.');
      return;
    }
    if (!isValidIranMobile(cleanPhone)) {
      setAddrFormError('شماره موبایل معتبر ایرانی (مانند 09123456789) وارد کنید.');
      return;
    }
    if (!province.trim()) {
      setAddrFormError('لطفاً استان را انتخاب کنید.');
      return;
    }
    if (!city.trim()) {
      setAddrFormError('لطفاً شهر را انتخاب کنید.');
      return;
    }
    if (!isValidPostalCode(cleanPostal)) {
      setAddrFormError('کد پستی باید دقیقاً ۱۰ رقم بدون خط تیره باشد.');
      return;
    }
    if (address.trim().length < 8) {
      setAddrFormError('نشانی دقیق پستی (حداقل ۸ کاراکتر) را وارد کنید.');
      return;
    }

    setPendingAddressConfirm({
      title: addressTitle.trim() || undefined,
      recipientName: recipientName.trim(),
      recipientPhone: cleanPhone,
      province: province.trim(),
      city: city.trim(),
      postalCode: cleanPostal,
      address: address.trim(),
    });
  };

  const handleConfirmSaveNewAddress = async () => {
    if (!customer || !pendingAddressConfirm) return;
    setAddrConfirmError(null);
    setAddrSaving(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (customerSessionToken) {
        headers['X-Customer-Session'] = customerSessionToken;
      }

      const res = await fetch('/api/account/addresses', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          title: pendingAddressConfirm.title || '',
          recipient_name: pendingAddressConfirm.recipientName,
          recipient_phone: pendingAddressConfirm.recipientPhone,
          province: pendingAddressConfirm.province,
          city: pendingAddressConfirm.city,
          postal_code: pendingAddressConfirm.postalCode,
          address: pendingAddressConfirm.address,
          is_default: addresses.length === 0,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        item?: CustomerAddress;
        error?: string;
      };

      if (!res.ok || !json.item) {
        setAddrConfirmError(json.error || 'خطا در ثبت آدرس.');
        return;
      }

      const createdAddress = json.item;
      setAddresses((prev) => {
        const next = prev.filter((item) => item.id !== createdAddress.id);
        return createdAddress.is_default ? [createdAddress, ...next] : [...next, createdAddress];
      });
      setSelectedAddressId(createdAddress.id);
      setPendingAddressConfirm(null);
      setAddressTitle('');
      setAddrSavedSuccess('آدرس با موفقیت ثبت و برای ارسال این سفارش انتخاب شد.');
      setCheckoutError(null);

      onCustomerUpdated({
        ...customer,
        full_name: createdAddress.recipient_name,
        phone: createdAddress.recipient_phone,
        province: createdAddress.province,
        city: createdAddress.city,
        postal_code: createdAddress.postal_code,
        address: createdAddress.address,
      });
    } catch {
      setAddrConfirmError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setAddrSaving(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!customer) {
      onNavigatePath('/login?redirect=/checkout');
      return;
    }
    if (cartItems.length === 0) {
      setCheckoutError('سبد خرید شما خالی است.');
      return;
    }
    if (!selectedSavedAddress) {
      setCheckoutError('لطفاً ابتدا آدرس تحویل را ثبت یا انتخاب کنید.');
      return;
    }

    setSubmittingOrder(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (customerSessionToken) {
        headers['X-Customer-Session'] = customerSessionToken;
      }

      const res = await fetch('/api/orders/checkout', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          items: cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          addressId: selectedSavedAddress.id,
          notes: notes.trim(),
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        paymentUrl?: string;
        error?: string;
      };

      if (!res.ok || !json.paymentUrl) {
        setCheckoutError(json.error || 'خطا در ثبت سفارش و اتصال به درگاه پرداخت.');
        return;
      }

      onCustomerUpdated({
        ...customer,
        full_name: selectedSavedAddress.recipient_name,
        phone: selectedSavedAddress.recipient_phone,
        province: selectedSavedAddress.province,
        city: selectedSavedAddress.city,
        postal_code: selectedSavedAddress.postal_code,
        address: selectedSavedAddress.address,
      });

      if (json.paymentUrl.startsWith('/')) {
        onNavigatePath(json.paymentUrl);
      } else {
        window.location.assign(json.paymentUrl);
      }
    } catch {
      setCheckoutError('خطا در برقراری ارتباط با سرور تسویه حساب.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (cartItems.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <CheckoutSteps currentStep={2} onNavigateCart={() => onNavigatePath('/cart')} />

        <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--exo-surface-2)] border border-[var(--exo-border)] text-[var(--exo-text-muted)]">
            <ShoppingCart className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[var(--exo-text-primary)]">
            سبد خرید شما برای تسویه حساب خالی است
          </h1>
          <p className="text-xs sm:text-sm text-[var(--exo-text-muted)] max-w-md mx-auto leading-relaxed">
            برای ثبت سفارش آنلاین، ابتدا قطعات و تجهیزات مورد نیاز خود را از فروشگاه به سبد خرید اضافه کنید.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--exo-accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--exo-accent-hover)] transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              <span>بازگشت به فروشگاه</span>
            </button>
            {customer && (
              <button
                type="button"
                onClick={onNavigateOrders}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-5 py-2.5 text-sm font-medium text-[var(--exo-text-body)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-accent-text)] transition-colors cursor-pointer"
              >
                <Package className="w-4 h-4" aria-hidden="true" />
                <span>سفارش‌های من</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <CheckoutSteps currentStep={2} onNavigateCart={() => onNavigatePath('/cart')} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--exo-divider)] pb-4">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[var(--exo-text-primary)]">
            انتخاب آدرس تحویل و پرداخت آنلاین
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--exo-text-muted)]">
            آدرس ذخیره‌شده خود را انتخاب کنید یا یک نشانی جدید ثبت نمایید.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigatePath('/cart')}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--exo-text-muted)] hover:text-[var(--exo-accent-text)] transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
          <span>بازگشت به سبد خرید</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (RTL): Auth Gate or Saved Address Selector + New Address Form */}
        <div className="lg:col-span-7 space-y-6">
          {customerAuthLoading ? (
            <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-6 space-y-4 animate-pulse">
              <div className="h-5 w-48 rounded bg-[var(--exo-surface-2)]" />
              <div className="h-24 w-full rounded-xl bg-[var(--exo-surface-2)]" />
              <div className="h-24 w-full rounded-xl bg-[var(--exo-surface-2)]" />
            </div>
          ) : !customer ? (
            <section className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-6 sm:p-8 space-y-5">
              <div className="flex items-start gap-3 border-b border-[var(--exo-divider)] pb-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--exo-accent-soft)] text-[var(--exo-accent)] shrink-0">
                  <Lock className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[var(--exo-text-primary)]">
                    ورود به حساب کاربری برای انتخاب آدرس
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--exo-text-muted)] leading-relaxed">
                    برای دسترسی به آدرس‌های ذخیره‌شده، ثبت سفارش و پیگیری مرسوله، ابتدا وارد حساب خود شوید یا ثبت‌نام کنید.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigatePath('/login?redirect=/checkout')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-6 py-3 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] transition-colors cursor-pointer"
                >
                  <span>ورود یا ثبت‌نام</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePath('/cart')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-5 py-3 text-xs sm:text-sm font-semibold text-[var(--exo-text-body)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-accent-text)] transition-colors cursor-pointer"
                >
                  <span>بازبینی سبد خرید</span>
                </button>
              </div>
            </section>
          ) : (
            <form
              id="checkout-shipping-form"
              onSubmit={handleCheckoutSubmit}
              className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-5 sm:p-6 space-y-5"
            >
              {/* Logged-in customer bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--exo-divider)] pb-4">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[var(--exo-accent)] shrink-0" aria-hidden="true" />
                  <div className="text-xs sm:text-sm">
                    <span className="text-[var(--exo-text-muted)]">حساب کاربری: </span>
                    <strong dir="ltr" className="text-[var(--exo-text-primary)]">
                      {customer.email}
                    </strong>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={onNavigateOrders}
                    className="font-semibold text-[var(--exo-accent-text)] hover:underline cursor-pointer"
                  >
                    سفارش‌های من و آدرس‌ها
                  </button>
                  <span aria-hidden="true" className="text-[var(--exo-border)]">|</span>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1 text-[var(--exo-text-muted)] hover:text-[var(--exo-danger-text)] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>خروج</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[var(--exo-accent)]" aria-hidden="true" />
                  <h2 className="text-base font-bold text-[var(--exo-text-primary)]">
                    نشانی تحویل سفارش
                  </h2>
                </div>
                {addresses.length > 0 && (
                  <span className="text-xs text-[var(--exo-text-muted)] tabular-nums">
                    {toPersianDigits(addresses.length)} آدرس ذخیره‌شده
                  </span>
                )}
              </div>

              {addressesError && (
                <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-4 py-3 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{addressesError}</span>
                </div>
              )}

              {addrSavedSuccess && (
                <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-4 py-3 text-xs text-[var(--exo-accent-text)] flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{addrSavedSuccess}</span>
                </div>
              )}

              {/* Saved Address Cards */}
              {addressesLoading ? (
                <div className="space-y-3">
                  <div className="h-24 rounded-xl bg-[var(--exo-surface-2)] animate-pulse" />
                  <div className="h-24 rounded-xl bg-[var(--exo-surface-2)] animate-pulse" />
                </div>
              ) : (
                <div role="radiogroup" aria-label="انتخاب آدرس تحویل" className="space-y-3">
                  {addresses.map((addr) => {
                    const isSelected = selectedAddressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSelectedAddressId(addr.id);
                          setCheckoutError(null);
                          setAddrFormError(null);
                        }}
                        className={`w-full text-right rounded-xl border p-4 transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? 'border-[var(--exo-accent)] bg-[var(--exo-accent-soft)]'
                            : 'border-[var(--exo-border)] bg-[var(--exo-surface-2)] hover:border-[var(--exo-accent-border)]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              isSelected
                                ? 'border-[var(--exo-accent)] bg-[var(--exo-accent)] text-white'
                                : 'border-[var(--exo-border)] bg-[var(--exo-surface)]'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" aria-hidden="true" />}
                          </span>

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                              <span className="font-bold text-[var(--exo-text-primary)]">
                                {addr.title?.trim() || 'آدرس ذخیره‌شده'}
                              </span>
                              {addr.is_default && (
                                <>
                                  <span aria-hidden="true" className="text-[var(--exo-text-muted)]">·</span>
                                  <span className="text-xs font-semibold text-[var(--exo-accent-text)]">
                                    پیش‌فرض
                                  </span>
                                </>
                              )}
                            </div>

                            <p className="text-xs sm:text-sm text-[var(--exo-text-body)] leading-6">
                              {addr.province}، {addr.city} — {addr.address}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--exo-text-muted)] tabular-nums">
                              <span>گیرنده: {addr.recipient_name}</span>
                              <span aria-hidden="true">·</span>
                              <span dir="ltr">{addr.recipient_phone}</span>
                              <span aria-hidden="true">·</span>
                              <span>کد پستی: {addr.postal_code}</span>
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {/* Option: Add New Address */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedAddressId === 'new'}
                    onClick={() => {
                      setSelectedAddressId('new');
                      setCheckoutError(null);
                      setAddrSavedSuccess(null);
                    }}
                    className={`w-full text-right rounded-xl border p-4 transition-colors duration-150 cursor-pointer flex items-center gap-3 ${
                      selectedAddressId === 'new'
                        ? 'border-[var(--exo-accent)] bg-[var(--exo-accent-soft)]'
                        : 'border-dashed border-[var(--exo-border)] bg-[var(--exo-surface-2)] hover:border-[var(--exo-accent-border)]'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        selectedAddressId === 'new'
                          ? 'border-[var(--exo-accent)] bg-[var(--exo-accent)] text-white'
                          : 'border-[var(--exo-border)] bg-[var(--exo-surface)] text-[var(--exo-text-muted)]'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-[var(--exo-text-primary)]">
                      افزودن آدرس جدید برای این سفارش
                    </span>
                  </button>
                </div>
              )}

              {/* New Address Form Fields */}
              {selectedAddressId === 'new' && (
                <div className="space-y-4 pt-3 border-t border-[var(--exo-divider)]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="checkout-address-title"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        عنوان آدرس (اختیاری)
                      </label>
                      <input
                        id="checkout-address-title"
                        type="text"
                        value={addressTitle}
                        onChange={(e) => setAddressTitle(e.target.value)}
                        placeholder="مثلاً: منزل، محل کار"
                        className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-name"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        نام و نام خانوادگی گیرنده
                      </label>
                      <input
                        id="checkout-name"
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="مثلاً: علی رضایی"
                        className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-phone"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        شماره موبایل هماهنگی ارسال
                      </label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        dir="ltr"
                        inputMode="tel"
                        maxLength={11}
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(normalizeMobileInput(e.target.value))}
                        placeholder="09123456789"
                        className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-province"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        استان
                      </label>
                      <SearchableSelect
                        id="checkout-province"
                        value={province}
                        onChange={(nextProvince) => {
                          setProvince(nextProvince);
                          if (nextProvince !== province) {
                            setCity('');
                          }
                        }}
                        options={IRAN_PROVINCES}
                        placeholder="انتخاب استان"
                        searchPlaceholder="جستجوی نام استان..."
                        ariaLabel="انتخاب استان"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-city"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        شهر
                      </label>
                      <SearchableSelect
                        id="checkout-city"
                        value={city}
                        onChange={setCity}
                        options={getCitiesForProvince(province)}
                        disabled={!province}
                        placeholder="انتخاب شهر"
                        disabledPlaceholder="ابتدا استان را انتخاب کنید"
                        searchPlaceholder="جستجوی نام شهر..."
                        ariaLabel="انتخاب شهر"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="checkout-postal"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        کد پستی ۱۰ رقمی (بدون خط تیره)
                      </label>
                      <input
                        id="checkout-postal"
                        type="text"
                        dir="ltr"
                        inputMode="numeric"
                        maxLength={10}
                        value={postalCode}
                        onChange={(e) => setPostalCode(normalizePostalCodeInput(e.target.value))}
                        placeholder="1234567890"
                        className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="checkout-address"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        نشانی دقیق پستی
                      </label>
                      <textarea
                        id="checkout-address"
                        rows={3}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="خیابان، کوچه، پلاک، طبقه و واحد..."
                        className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] leading-6 focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {addrFormError && (
                    <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{addrFormError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={addrSaving}
                      onClick={handleOpenAddressConfirm}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {addrSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>ثبت آدرس</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Notes (shared for both saved and new address) */}
              <div className="pt-2 border-t border-[var(--exo-divider)]">
                <label
                  htmlFor="checkout-notes"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  توضیحات تکمیلی سفارش (اختیاری)
                </label>
                <textarea
                  id="checkout-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="زمان مناسب تحویل یا هماهنگی خاص..."
                  className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] leading-6 focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                />
              </div>

              {checkoutError && (
                <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-4 py-3 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{checkoutError}</span>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Left Sticky Column (RTL): Order Invoice Summary & Pay CTA */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20">
          <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--exo-divider)] pb-3.5">
              <h2 className="text-base font-bold text-[var(--exo-text-primary)]">
                خلاصه فاکتور سفارش
              </h2>
              <button
                type="button"
                onClick={() => onNavigatePath('/cart')}
                className="text-xs font-semibold text-[var(--exo-accent-text)] hover:underline cursor-pointer"
              >
                ویرایش سبد ({toPersianDigits(totalCount)} کالا)
              </button>
            </div>

            <div className="divide-y divide-[var(--exo-divider)] max-h-72 overflow-y-auto mini-scrollbar">
              {cartItems.map((item) => (
                <div key={item.productId} className="py-3 flex items-center gap-3">
                  <div className="h-12 w-12 shrink-0 rounded-lg border border-[var(--exo-border)] bg-[var(--exo-image-bg)] p-1 flex items-center justify-center overflow-hidden">
                    <ProductImage
                      src={item.image_url}
                      alt={item.name}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div dir="auto" className="text-xs font-semibold text-[var(--exo-text-primary)] truncate">
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--exo-text-muted)] tabular-nums">
                      {toPersianDigits(item.quantity)} عدد · {formatTomanNumber(item.price_toman)} تومان
                    </div>
                  </div>
                  <div className="text-xs font-bold text-[var(--exo-text-primary)] tabular-nums whitespace-nowrap">
                    {formatTomanNumber(item.price_toman * item.quantity)} تومان
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[var(--exo-divider)] pt-4 space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between text-[var(--exo-text-body)]">
                <span>جمع کل کالاها</span>
                <span className="font-semibold tabular-nums">
                  {formatTomanNumber(subtotalToman)} تومان
                </span>
              </div>

              <div className="flex items-center justify-between text-[var(--exo-text-body)]">
                <span>هزینه ارسال</span>
                <span className="font-semibold tabular-nums text-[var(--exo-accent-text)]">
                  {shippingToman === 0
                    ? 'رایگان'
                    : `${formatTomanNumber(shippingToman)} تومان`}
                </span>
              </div>

              {checkoutSettings.shippingCostToman > 0 &&
                checkoutSettings.freeShippingThresholdToman > 0 && (
                  <div className="text-[11px] text-[var(--exo-text-muted)] tabular-nums">
                    ارسال رایگان برای سفارش‌های بالای{' '}
                    {formatTomanNumber(checkoutSettings.freeShippingThresholdToman)} تومان
                  </div>
                )}

              <div className="flex items-center justify-between border-t border-[var(--exo-divider)] pt-3 text-sm sm:text-base font-extrabold text-[var(--exo-text-primary)]">
                <span>مبلغ قابل پرداخت</span>
                <span className="tabular-nums text-[var(--exo-accent-text)]">
                  {formatTomanNumber(totalPayableToman)} تومان
                </span>
              </div>
            </div>

            <button
              type="submit"
              form="checkout-shipping-form"
              disabled={!customer || submittingOrder || addressesLoading || !selectedSavedAddress}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-4 py-3.5 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {submittingOrder ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <CreditCard className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {submittingOrder
                  ? 'در حال انتقال به درگاه پرداخت...'
                  : 'پرداخت آنلاین و ثبت سفارش'}
              </span>
            </button>

            {customer && !addressesLoading && !selectedSavedAddress && (
              <div className="rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-xs text-[var(--exo-text-body)] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[var(--exo-accent)] shrink-0" aria-hidden="true" />
                <span>برای فعال شدن دکمه پرداخت، ابتدا آدرس تحویل را با دکمه «ثبت آدرس» ذخیره یا انتخاب کنید.</span>
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] text-[var(--exo-text-muted)]">
              <ShieldCheck className="w-4 h-4 text-[var(--exo-accent)] shrink-0" aria-hidden="true" />
              <span>قیمت و موجودی کالاها پیش از انتقال به درگاه به‌صورت لحظه‌ای از سرور تایید می‌شود.</span>
            </div>
          </div>
        </aside>
      </div>

      <AddressConfirmModal
        isOpen={Boolean(pendingAddressConfirm)}
        summary={pendingAddressConfirm}
        saving={addrSaving}
        error={addrConfirmError}
        onConfirm={handleConfirmSaveNewAddress}
        onCancel={() => {
          if (!addrSaving) {
            setPendingAddressConfirm(null);
            setAddrConfirmError(null);
          }
        }}
      />
    </div>
  );
}
