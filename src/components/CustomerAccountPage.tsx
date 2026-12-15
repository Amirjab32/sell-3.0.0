import {
  AlertCircle,
  ArrowRight,
  Ban,
  Check,
  ClipboardCheck,
  Copy,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  PackageCheck,
  Plus,
  Save,
  Star,
  Trash2,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  formatSyncTimestamp,
  formatTomanNumber,
  getOrderStatusMeta,
  toPersianDigits,
} from '../lib/format';
import {
  getCitiesForProvince,
  IRAN_PROVINCES,
  isValidIranMobile,
  isValidPostalCode,
  normalizeMobileInput,
  normalizePostalCodeInput,
} from '../lib/iran-locations';
import type {
  CustomerAddress,
  CustomerProfile,
  OrderRecord,
  OrderStatus,
} from '../types/catalog';
import { AddressConfirmModal, type AddressConfirmSummary } from './AddressConfirmModal';
import { SearchableSelect } from './SearchableSelect';

interface CustomerAccountPageProps {
  customer: CustomerProfile | null;
  customerSessionToken: string | null;
  customerAuthLoading: boolean;
  onCustomerUpdated: (customer: CustomerProfile) => void;
  onLogout: () => void;
  onNavigateHome: () => void;
  onNavigatePath: (path: string) => void;
}

type AccountSection = 'orders' | 'addresses' | 'profile';

type StepVisualState = 'completed' | 'current' | 'next' | 'upcoming';

interface OrderStepDef {
  key: 'placed' | 'paid' | 'packing' | 'shipped';
  title: string;
  icon: typeof ClipboardCheck;
}

const ORDER_PROGRESS_STEPS: readonly OrderStepDef[] = [
  { key: 'placed', title: 'ثبت سفارش', icon: ClipboardCheck },
  { key: 'paid', title: 'تایید پرداخت', icon: CreditCard },
  { key: 'packing', title: 'در حال پردازش و بسته‌بندی', icon: PackageCheck },
  { key: 'shipped', title: 'ارسال شده', icon: Truck },
] as const;

function getOrderStepStates(status: OrderStatus): StepVisualState[] {
  switch (status) {
    case 'pending_payment':
      return ['completed', 'current', 'next', 'upcoming'];
    case 'paid':
      return ['completed', 'completed', 'current', 'next'];
    case 'packing':
      return ['completed', 'completed', 'current', 'next'];
    case 'shipped':
      return ['completed', 'completed', 'completed', 'completed'];
    default:
      return ['upcoming', 'upcoming', 'upcoming', 'upcoming'];
  }
}

function getOrderStepHint(
  status: OrderStatus,
  stepKey: OrderStepDef['key'],
  visualState: StepVisualState
): string {
  if (visualState === 'completed') return 'تکمیل شده';
  if (visualState === 'current') {
    if (status === 'pending_payment' && stepKey === 'paid') return 'در انتظار پرداخت';
    if (status === 'paid' && stepKey === 'packing') return 'مرحله جاری · در صف پردازش';
    return 'مرحله جاری · در حال انجام';
  }
  if (visualState === 'next') return 'مرحله بعدی';
  return 'در انتظار';
}

function OrderProgressSection({ status }: { status: OrderStatus }) {
  const normalizedStatus = status as string;
  if (normalizedStatus === 'failed' || normalizedStatus === 'payment_failed') {
    return (
      <div
        role="status"
        className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-4 py-3 flex items-start gap-2.5 text-xs"
      >
        <XCircle className="w-4 h-4 text-[var(--exo-danger-text)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5">
          <div className="font-bold text-[var(--exo-danger-text)]">
            پرداخت این سفارش ناموفق بوده است
          </div>
          <p className="text-[var(--exo-text-body)] leading-relaxed">
            در صورت کسر وجه از حساب بانکی، مبلغ به‌صورت خودکار ظرف ۷۲ ساعت به حساب شما بازگشت داده می‌شود.
          </p>
        </div>
      </div>
    );
  }

  if (normalizedStatus === 'cancelled') {
    return (
      <div
        role="status"
        className="rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-3 flex items-start gap-2.5 text-xs"
      >
        <Ban className="w-4 h-4 text-[var(--exo-danger-text)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5">
          <div className="font-bold text-[var(--exo-text-primary)]">
            این سفارش لغو شده است
          </div>
          <p className="text-[var(--exo-text-muted)] leading-relaxed">
            فرآیند پردازش و ارسال این سفارش متوقف شده است.
          </p>
        </div>
      </div>
    );
  }

  const stepStates = getOrderStepStates(status);

  return (
    <div
      aria-label="روند پردازش و ارسال سفارش"
      className="rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] p-3.5 sm:p-4"
    >
      <ol className="grid grid-cols-4 gap-1.5 sm:gap-3">
        {ORDER_PROGRESS_STEPS.map((step, idx) => {
          const visualState = stepStates[idx];
          const nextState = stepStates[idx + 1];
          const Icon = step.icon;
          const hasConnector = idx < ORDER_PROGRESS_STEPS.length - 1;
          const isConnectorCompleted =
            visualState === 'completed' && (nextState === 'completed' || nextState === 'current');
          const hint = getOrderStepHint(status, step.key, visualState);

          return (
            <li
              key={step.key}
              aria-current={visualState === 'current' ? 'step' : undefined}
              className="relative flex flex-col items-center text-center"
            >
              {hasConnector && (
                <div
                  aria-hidden="true"
                  className={`absolute top-4 sm:top-[18px] start-1/2 w-full h-[3px] -translate-y-1/2 transition-colors duration-200 ${
                    isConnectorCompleted ? 'bg-[var(--exo-accent)]' : 'bg-[var(--exo-border)]'
                  }`}
                />
              )}

              <div
                className={`relative z-10 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-colors duration-200 ${
                  visualState === 'completed'
                    ? 'bg-[var(--exo-accent)] text-white shadow-sm'
                    : visualState === 'current'
                      ? 'bg-[var(--exo-surface)] border-2 border-[var(--exo-accent)] text-[var(--exo-accent-text)] ring-4 ring-[var(--exo-accent-soft)]'
                      : visualState === 'next'
                        ? 'bg-[var(--exo-surface)] border-2 border-dashed border-[var(--exo-text-muted)]/60 text-[var(--exo-text-body)]'
                        : 'bg-[var(--exo-surface)] border border-[var(--exo-border)] text-[var(--exo-text-muted)] opacity-75'
                }`}
              >
                {visualState === 'completed' ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Icon className="w-4 h-4" aria-hidden="true" />
                )}
              </div>

              <div className="mt-2 space-y-0.5 px-0.5">
                <div
                  className={`text-[11px] sm:text-xs leading-snug ${
                    visualState === 'current'
                      ? 'font-extrabold text-[var(--exo-text-primary)]'
                      : visualState === 'completed'
                        ? 'font-bold text-[var(--exo-text-primary)]'
                        : visualState === 'next'
                          ? 'font-semibold text-[var(--exo-text-body)]'
                          : 'font-medium text-[var(--exo-text-muted)]'
                  }`}
                >
                  {step.title}
                </div>
                <div
                  className={`text-[10px] sm:text-[11px] leading-tight ${
                    visualState === 'completed' || visualState === 'current'
                      ? 'font-semibold text-[var(--exo-accent-text)]'
                      : visualState === 'next'
                        ? 'font-semibold text-[var(--exo-text-body)]'
                        : 'text-[var(--exo-text-muted)]'
                  }`}
                >
                  {hint}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function getStatusColorClass(status: OrderStatus): string {
  const meta = getOrderStatusMeta(status);
  if (meta.tone === 'emerald') return 'text-[var(--exo-accent-text)]';
  if (meta.tone === 'amber') return 'text-[var(--exo-amber-text)]';
  if (meta.tone === 'rose') return 'text-[var(--exo-danger-text)]';
  return 'text-[var(--exo-text-muted)]';
}

export function CustomerAccountPage({
  customer,
  customerSessionToken,
  customerAuthLoading,
  onCustomerUpdated,
  onLogout,
  onNavigateHome,
  onNavigatePath,
}: CustomerAccountPageProps) {
  const [activeSection, setActiveSection] = useState<AccountSection>('orders');
  const [copiedTrackingOrderId, setCopiedTrackingOrderId] = useState<string | null>(null);

  // Orders state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Addresses state
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [addressesError, setAddressesError] = useState<string | null>(null);
  const [addressActionMsg, setAddressActionMsg] = useState<string | null>(null);
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrTitle, setAddrTitle] = useState('');
  const [addrRecipientName, setAddrRecipientName] = useState('');
  const [addrRecipientPhone, setAddrRecipientPhone] = useState('');
  const [addrProvince, setAddrProvince] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrPostalCode, setAddrPostalCode] = useState('');
  const [addrText, setAddrText] = useState('');
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [addrSaving, setAddrSaving] = useState(false);
  const [addrFormError, setAddrFormError] = useState<string | null>(null);
  const [pendingAddressConfirm, setPendingAddressConfirm] = useState<
    (AddressConfirmSummary & { isDefault: boolean }) | null
  >(null);
  const [addrConfirmError, setAddrConfirmError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addrBusyId, setAddrBusyId] = useState<string | null>(null);

  // Editable profile state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [address, setAddress] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [passSaving, setPassSaving] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);

  const authHeaders = useCallback(
    (withJson = false): Record<string, string> => {
      const headers: Record<string, string> = {};
      if (withJson) {
        headers['Content-Type'] = 'application/json';
        headers['X-Requested-With'] = 'XMLHttpRequest';
      }
      if (customerSessionToken) {
        headers['X-Customer-Session'] = customerSessionToken;
      }
      return headers;
    },
    [customerSessionToken]
  );

  useEffect(() => {
    if (!customer) {
      setFullName('');
      setPhone('');
      setProvince('');
      setCity('');
      setPostalCode('');
      setAddress('');
      return;
    }
    setFullName(customer.full_name || '');
    setPhone(customer.phone || '');
    setProvince(customer.province || '');
    setCity(customer.city || '');
    setPostalCode(customer.postal_code || '');
    setAddress(customer.address || '');
  }, [customer]);

  const fetchMyOrders = useCallback(async () => {
    if (!customer) return;
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const res = await fetch('/api/orders/my', {
        credentials: 'same-origin',
        headers: authHeaders(),
      });
      if (!res.ok) {
        throw new Error('خطا در دریافت لیست سفارش‌ها.');
      }
      const json = (await res.json()) as { orders?: OrderRecord[] };
      setOrders(Array.isArray(json.orders) ? json.orders : []);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'خطای ارتباط با سرور');
    } finally {
      setOrdersLoading(false);
    }
  }, [customer, authHeaders]);

  const fetchAddresses = useCallback(async () => {
    if (!customer) return;
    setAddressesLoading(true);
    setAddressesError(null);
    try {
      const res = await fetch('/api/account/addresses', {
        credentials: 'same-origin',
        headers: authHeaders(),
      });
      if (!res.ok) {
        throw new Error('خطا در دریافت لیست آدرس‌ها.');
      }
      const json = (await res.json()) as { items?: CustomerAddress[] };
      setAddresses(Array.isArray(json.items) ? json.items : []);
    } catch (err) {
      setAddressesError(err instanceof Error ? err.message : 'خطای ارتباط با سرور');
    } finally {
      setAddressesLoading(false);
    }
  }, [customer, authHeaders]);

  useEffect(() => {
    if (customer) {
      fetchMyOrders();
      fetchAddresses();
    } else {
      setOrders([]);
      setAddresses([]);
    }
  }, [customer, fetchMyOrders, fetchAddresses]);

  const handleCopyTrackingCode = async (orderId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTrackingOrderId(orderId);
      setTimeout(() => {
        setCopiedTrackingOrderId((prev) => (prev === orderId ? null : prev));
      }, 2000);
    } catch {
      setCopiedTrackingOrderId(null);
    }
  };

  const openNewAddressForm = () => {
    setEditingAddressId(null);
    setAddrTitle('');
    setAddrRecipientName(customer?.full_name || '');
    setAddrRecipientPhone(normalizeMobileInput(customer?.phone || ''));
    setAddrProvince(customer?.province || '');
    setAddrCity(customer?.city || '');
    setAddrPostalCode(normalizePostalCodeInput(customer?.postal_code || ''));
    setAddrText(customer?.address || '');
    setAddrIsDefault(addresses.length === 0);
    setAddrFormError(null);
    setAddrConfirmError(null);
    setPendingAddressConfirm(null);
    setAddressActionMsg(null);
    setAddressFormOpen(true);
  };

  const openEditAddressForm = (addr: CustomerAddress) => {
    setEditingAddressId(addr.id);
    setAddrTitle(addr.title || '');
    setAddrRecipientName(addr.recipient_name);
    setAddrRecipientPhone(normalizeMobileInput(addr.recipient_phone));
    setAddrProvince(addr.province);
    setAddrCity(addr.city);
    setAddrPostalCode(normalizePostalCodeInput(addr.postal_code));
    setAddrText(addr.address);
    setAddrIsDefault(addr.is_default);
    setAddrFormError(null);
    setAddrConfirmError(null);
    setPendingAddressConfirm(null);
    setAddressActionMsg(null);
    setAddressFormOpen(true);
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setAddrFormError(null);
    setAddrConfirmError(null);
    setAddressActionMsg(null);

    const cleanPhone = normalizeMobileInput(addrRecipientPhone);
    const cleanPostal = normalizePostalCodeInput(addrPostalCode);
    setAddrRecipientPhone(cleanPhone);
    setAddrPostalCode(cleanPostal);

    if (addrRecipientName.trim().length < 2) {
      setAddrFormError('نام و نام خانوادگی گیرنده باید حداقل ۲ کاراکتر باشد.');
      return;
    }
    if (!isValidIranMobile(cleanPhone)) {
      setAddrFormError('شماره موبایل معتبر ایرانی (مانند 09123456789) وارد کنید.');
      return;
    }
    if (!addrProvince.trim()) {
      setAddrFormError('لطفاً استان را انتخاب کنید.');
      return;
    }
    if (!addrCity.trim()) {
      setAddrFormError('لطفاً شهر را انتخاب کنید.');
      return;
    }
    if (!isValidPostalCode(cleanPostal)) {
      setAddrFormError('کد پستی باید دقیقاً ۱۰ رقم بدون خط تیره باشد.');
      return;
    }
    if (addrText.trim().length < 8) {
      setAddrFormError('نشانی دقیق پستی (حداقل ۸ کاراکتر) را وارد کنید.');
      return;
    }

    setPendingAddressConfirm({
      title: addrTitle.trim() || undefined,
      recipientName: addrRecipientName.trim(),
      recipientPhone: cleanPhone,
      province: addrProvince.trim(),
      city: addrCity.trim(),
      postalCode: cleanPostal,
      address: addrText.trim(),
      isDefault: addrIsDefault,
    });
  };

  const handleConfirmSaveAddress = async () => {
    if (!customer || !pendingAddressConfirm) return;
    setAddrConfirmError(null);
    setAddrSaving(true);
    try {
      const targetUrl = editingAddressId
        ? `/api/account/addresses/${encodeURIComponent(editingAddressId)}`
        : '/api/account/addresses';
      const res = await fetch(targetUrl, {
        method: editingAddressId ? 'PUT' : 'POST',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify({
          title: pendingAddressConfirm.title || '',
          recipient_name: pendingAddressConfirm.recipientName,
          recipient_phone: pendingAddressConfirm.recipientPhone,
          province: pendingAddressConfirm.province,
          city: pendingAddressConfirm.city,
          postal_code: pendingAddressConfirm.postalCode,
          address: pendingAddressConfirm.address,
          is_default: pendingAddressConfirm.isDefault,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        item?: CustomerAddress;
        error?: string;
      };
      if (!res.ok || !json.item) {
        setAddrConfirmError(json.error || 'خطا در ذخیره آدرس.');
        return;
      }

      setPendingAddressConfirm(null);
      setAddressFormOpen(false);
      setEditingAddressId(null);
      setAddressActionMsg(
        editingAddressId ? 'آدرس با موفقیت ویرایش شد.' : 'آدرس جدید به دفترچه آدرس اضافه شد.'
      );
      await fetchAddresses();
    } catch {
      setAddrConfirmError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setAddrSaving(false);
    }
  };

  const handleSetDefaultAddress = async (addr: CustomerAddress) => {
    if (!customer || addr.is_default) return;
    setAddrBusyId(addr.id);
    setAddressesError(null);
    setAddressActionMsg(null);
    try {
      const res = await fetch(`/api/account/addresses/${encodeURIComponent(addr.id)}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify({ is_default: true }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setAddressesError(json.error || 'تغییر آدرس پیش‌فرض انجام نشد.');
        return;
      }
      setAddressActionMsg('آدرس پیش‌فرض با موفقیت به‌روزرسانی شد.');
      await fetchAddresses();
    } catch {
      setAddressesError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setAddrBusyId(null);
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!customer) return;
    setAddrBusyId(addressId);
    setAddressesError(null);
    setAddressActionMsg(null);
    try {
      const res = await fetch(`/api/account/addresses/${encodeURIComponent(addressId)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: authHeaders(true),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setAddressesError(json.error || 'حذف آدرس انجام نشد.');
        return;
      }
      setConfirmDeleteId(null);
      if (editingAddressId === addressId) {
        setAddressFormOpen(false);
        setEditingAddressId(null);
      }
      setAddressActionMsg('آدرس انتخاب‌شده حذف شد.');
      await fetchAddresses();
    } catch {
      setAddressesError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setAddrBusyId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setProfileError(null);
    setProfileSuccess(null);

    const cleanPhone = normalizeMobileInput(phone);
    const cleanPostal = normalizePostalCodeInput(postalCode);

    if (cleanPhone && !isValidIranMobile(cleanPhone)) {
      setProfileError('شماره موبایل معتبر ایرانی (مانند 09123456789) وارد کنید.');
      return;
    }
    if (cleanPostal && !isValidPostalCode(cleanPostal)) {
      setProfileError('کد پستی باید دقیقاً ۱۰ رقم بدون خط تیره باشد.');
      return;
    }

    setProfileSaving(true);
    try {
      const res = await fetch('/api/customer/profile', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: cleanPhone,
          province: province.trim(),
          city: city.trim(),
          postal_code: cleanPostal,
          address: address.trim(),
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        customer?: CustomerProfile;
        error?: string;
      };
      if (!res.ok || !json.customer) {
        setProfileError(json.error || 'خطا در بروزرسانی اطلاعات پروفایل.');
        return;
      }

      onCustomerUpdated(json.customer);
      setProfileSuccess('اطلاعات حساب کاربری با موفقیت ذخیره شد.');
    } catch {
      setProfileError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setPassError(null);
    setPassSuccess(null);

    if (customer.has_password && !currentPassword) {
      setPassError('لطفاً رمز عبور فعلی خود را وارد کنید.');
      return;
    }
    if (newPassword.length < 8) {
      setPassError('رمز عبور جدید باید حداقل ۸ کاراکتر باشد.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('رمز عبور جدید و تکرار آن یکسان نیستند.');
      return;
    }

    setPassSaving(true);
    try {
      const payload: Record<string, string> = { newPassword };
      if (customer.has_password) {
        payload.currentPassword = currentPassword;
      }

      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => ({}))) as {
        customer?: CustomerProfile;
        error?: string;
      };
      if (!res.ok || !json.customer) {
        setPassError(json.error || 'تغییر رمز عبور انجام نشد.');
        return;
      }

      onCustomerUpdated(json.customer);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPassSuccess(
        customer.has_password
          ? 'رمز عبور شما با موفقیت تغییر یافت.'
          : 'رمز عبور حساب کاربری شما با موفقیت تنظیم شد.'
      );
    } catch {
      setPassError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setPassSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--exo-divider)] pb-4">
        <div className="flex items-center gap-2.5">
          <User className="w-5 h-5 text-[var(--exo-accent)]" aria-hidden="true" />
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[var(--exo-text-primary)]">
              پروفایل کاربری و سفارش‌ها
            </h1>
            {customer && (
              <p dir="ltr" className="text-xs text-[var(--exo-text-muted)] text-right">
                {customer.email}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--exo-accent-text)] hover:underline cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            <span>بازگشت به فروشگاه</span>
          </button>
        </div>
      </div>

      {customerAuthLoading ? (
        <div className="h-64 rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] animate-pulse" />
      ) : !customer ? (
        <section className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-6 sm:p-8 max-w-md mx-auto text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--exo-accent-soft)] text-[var(--exo-accent)]">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[var(--exo-text-primary)]">
              ورود به حساب کاربری اگزو تک
            </h2>
            <p className="text-xs sm:text-sm text-[var(--exo-text-muted)] leading-relaxed">
              برای مشاهده سفارش‌ها، مدیریت دفترچه آدرس و تغییر اطلاعات حساب، وارد حساب کاربری خود شوید.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigatePath('/login?redirect=/account')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-5 py-3 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] transition-colors cursor-pointer"
          >
            <span>ورود یا ثبت‌نام</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Professional Sidebar Menu */}
          <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20">
            <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] overflow-hidden">
              <div className="p-5 border-b border-[var(--exo-divider)] bg-[var(--exo-surface-2)] flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--exo-accent-soft)] border border-[var(--exo-accent-border)] text-[var(--exo-accent)]">
                  <User className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[var(--exo-text-primary)] truncate">
                    {customer.full_name?.trim() || 'کاربر اگزو تک'}
                  </div>
                  <div
                    dir="ltr"
                    className="text-xs text-[var(--exo-text-muted)] truncate text-right mt-0.5"
                  >
                    {customer.email}
                  </div>
                </div>
              </div>

              <nav aria-label="بخش‌های حساب کاربری" className="p-2.5 space-y-1">
                <button
                  type="button"
                  onClick={() => setActiveSection('orders')}
                  aria-current={activeSection === 'orders' ? 'page' : undefined}
                  className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm transition-colors duration-150 cursor-pointer ${
                    activeSection === 'orders'
                      ? 'bg-[var(--exo-accent-soft)] text-[var(--exo-accent-text)] font-bold border border-[var(--exo-accent-border)]'
                      : 'text-[var(--exo-text-body)] hover:bg-[var(--exo-surface-2)] hover:text-[var(--exo-text-primary)] font-medium border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>سفارش‌های من</span>
                  </span>
                  <span className="text-xs tabular-nums text-[var(--exo-text-muted)]">
                    {toPersianDigits(orders.length)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('addresses')}
                  aria-current={activeSection === 'addresses' ? 'page' : undefined}
                  className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm transition-colors duration-150 cursor-pointer ${
                    activeSection === 'addresses'
                      ? 'bg-[var(--exo-accent-soft)] text-[var(--exo-accent-text)] font-bold border border-[var(--exo-accent-border)]'
                      : 'text-[var(--exo-text-body)] hover:bg-[var(--exo-surface-2)] hover:text-[var(--exo-text-primary)] font-medium border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>آدرس‌های من</span>
                  </span>
                  <span className="text-xs tabular-nums text-[var(--exo-text-muted)]">
                    {toPersianDigits(addresses.length)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('profile')}
                  aria-current={activeSection === 'profile' ? 'page' : undefined}
                  className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm transition-colors duration-150 cursor-pointer ${
                    activeSection === 'profile'
                      ? 'bg-[var(--exo-accent-soft)] text-[var(--exo-accent-text)] font-bold border border-[var(--exo-accent-border)]'
                      : 'text-[var(--exo-text-body)] hover:bg-[var(--exo-surface-2)] hover:text-[var(--exo-text-primary)] font-medium border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>اطلاعات حساب و تغییر رمز عبور</span>
                  </span>
                </button>

                <div className="my-1.5 border-t border-[var(--exo-divider)]" />

                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--exo-danger-text)] hover:bg-[var(--exo-danger-bg)] transition-colors duration-150 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>خروج</span>
                </button>
              </nav>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-6">
            {/* SECTION 1: ORDERS */}
            {activeSection === 'orders' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-[var(--exo-text-primary)] flex items-center gap-2">
                    <Package className="w-5 h-5 text-[var(--exo-accent)]" aria-hidden="true" />
                    <span>سفارش‌های من ({toPersianDigits(orders.length)})</span>
                  </h2>
                </div>

                {ordersLoading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 2 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-36 rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] animate-pulse"
                      />
                    ))}
                  </div>
                ) : ordersError ? (
                  <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] p-4 text-xs sm:text-sm text-[var(--exo-danger-text)] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{ordersError}</span>
                  </div>
                ) : orders.length === 0 ? (
                  <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-[var(--exo-text-primary)]">
                      هنوز سفارشی در حساب شما ثبت نشده است.
                    </p>
                    <button
                      type="button"
                      onClick={onNavigateHome}
                      className="rounded-xl bg-[var(--exo-accent)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--exo-accent-hover)] transition-colors cursor-pointer"
                    >
                      مشاهده محصولات فروشگاه
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {orders.map((order) => {
                      const statusMeta = getOrderStatusMeta(order.status);
                      const isCopied = copiedTrackingOrderId === order.id;
                      const showTrackingCode =
                        order.status === 'shipped' &&
                        Boolean(order.shipping_tracking_code?.trim());
                      return (
                        <article
                          key={order.id}
                          className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--exo-divider)] pb-3 text-xs sm:text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong dir="ltr" className="text-[var(--exo-text-primary)] tabular-nums">
                                {order.order_code}
                              </strong>
                              <span aria-hidden="true" className="text-[var(--exo-text-muted)]">·</span>
                              <span className={`font-bold ${getStatusColorClass(order.status)}`}>
                                {statusMeta.label}
                              </span>
                              {order.ref_id && (
                                <>
                                  <span aria-hidden="true" className="text-[var(--exo-text-muted)]">·</span>
                                  <span className="text-xs text-[var(--exo-text-muted)] tabular-nums">
                                    رهگیری درگاه: <span dir="ltr">{order.ref_id}</span>
                                  </span>
                                </>
                              )}
                            </div>
                            <span className="text-xs text-[var(--exo-text-muted)] tabular-nums">
                              {formatSyncTimestamp(order.created_at)}
                            </span>
                          </div>

                          <OrderProgressSection status={order.status} />

                          {showTrackingCode && order.shipping_tracking_code && (
                            <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--exo-accent-text)]">
                                <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>کد رهگیری مرسوله پستی / تیپاکس:</span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2.5">
                                <strong
                                  dir="ltr"
                                  className="text-sm sm:text-base font-extrabold text-[var(--exo-text-primary)] tabular-nums tracking-wide"
                                >
                                  {order.shipping_tracking_code}
                                </strong>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyTrackingCode(order.id, order.shipping_tracking_code)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--exo-accent-border)] bg-[var(--exo-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--exo-accent-text)] hover:bg-[var(--exo-accent)] hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap"
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>{isCopied ? 'کپی شد' : 'کپی کد رهگیری'}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="divide-y divide-[var(--exo-divider)]">
                            {order.items.map((item) => (
                              <div
                                key={`${order.id}-${item.productId}`}
                                className="py-2 flex items-center justify-between gap-3 text-xs"
                              >
                                <span dir="auto" className="text-[var(--exo-text-primary)] font-medium truncate">
                                  {item.name} ({toPersianDigits(item.quantity)} عدد)
                                </span>
                                <span className="font-semibold text-[var(--exo-text-body)] tabular-nums shrink-0">
                                  {formatTomanNumber(item.lineTotalToman)} تومان
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--exo-divider)] pt-3 text-xs">
                            <div className="text-[var(--exo-text-muted)]">
                              ارسال به: {order.province}، {order.city} — {order.recipient_name}
                            </div>

                            <strong className="text-sm font-extrabold text-[var(--exo-accent-text)] tabular-nums">
                              جمع کل: {formatTomanNumber(order.total_toman)} تومان
                            </strong>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* SECTION 2: ADDRESSES */}
            {activeSection === 'addresses' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-[var(--exo-text-primary)] flex items-center gap-2">
                      <MapPin className="w-5 h-5 text-[var(--exo-accent)]" aria-hidden="true" />
                      <span>آدرس‌های من ({toPersianDigits(addresses.length)})</span>
                    </h2>
                    <p className="mt-1 text-xs text-[var(--exo-text-muted)]">
                      آدرس‌های ذخیره‌شده در مرحله تسویه حساب برای انتخاب سریع نمایش داده می‌شوند.
                    </p>
                  </div>

                  {!addressFormOpen && (
                    <button
                      type="button"
                      onClick={openNewAddressForm}
                      className="inline-flex items-center gap-2 rounded-xl bg-[var(--exo-accent)] px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>افزودن آدرس جدید</span>
                    </button>
                  )}
                </div>

                {addressActionMsg && (
                  <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-4 py-3 text-xs text-[var(--exo-accent-text)] flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{addressActionMsg}</span>
                  </div>
                )}

                {addressesError && (
                  <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-4 py-3 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{addressesError}</span>
                  </div>
                )}

                {/* Add / Edit Address Form */}
                {addressFormOpen && (
                  <form
                    onSubmit={handleSaveAddress}
                    className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-accent-border)] shadow-[var(--exo-card-shadow)] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--exo-divider)] pb-3">
                      <h3 className="text-sm sm:text-base font-bold text-[var(--exo-text-primary)]">
                        {editingAddressId ? 'ویرایش آدرس' : 'ثبت آدرس جدید'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setAddressFormOpen(false);
                          setEditingAddressId(null);
                          setAddrFormError(null);
                        }}
                        className="text-xs font-semibold text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] cursor-pointer"
                      >
                        انصراف
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="addr-title"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          عنوان آدرس (اختیاری)
                        </label>
                        <input
                          id="addr-title"
                          type="text"
                          value={addrTitle}
                          onChange={(e) => setAddrTitle(e.target.value)}
                          placeholder="مثلاً: منزل، محل کار"
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="addr-name"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          نام و نام خانوادگی گیرنده
                        </label>
                        <input
                          id="addr-name"
                          type="text"
                          required
                          value={addrRecipientName}
                          onChange={(e) => setAddrRecipientName(e.target.value)}
                          placeholder="مثلاً: علی رضایی"
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="addr-phone"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          شماره موبایل گیرنده
                        </label>
                        <input
                          id="addr-phone"
                          type="tel"
                          dir="ltr"
                          inputMode="tel"
                          maxLength={11}
                          required
                          value={addrRecipientPhone}
                          onChange={(e) => setAddrRecipientPhone(normalizeMobileInput(e.target.value))}
                          placeholder="09123456789"
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="addr-province"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          استان
                        </label>
                        <SearchableSelect
                          id="addr-province"
                          value={addrProvince}
                          onChange={(nextProvince) => {
                            setAddrProvince(nextProvince);
                            if (nextProvince !== addrProvince) {
                              setAddrCity('');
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
                          htmlFor="addr-city"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          شهر
                        </label>
                        <SearchableSelect
                          id="addr-city"
                          value={addrCity}
                          onChange={setAddrCity}
                          options={getCitiesForProvince(addrProvince)}
                          disabled={!addrProvince}
                          placeholder="انتخاب شهر"
                          disabledPlaceholder="ابتدا استان را انتخاب کنید"
                          searchPlaceholder="جستجوی نام شهر..."
                          ariaLabel="انتخاب شهر"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="addr-postal"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          کد پستی ۱۰ رقمی
                        </label>
                        <input
                          id="addr-postal"
                          type="text"
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={10}
                          required
                          value={addrPostalCode}
                          onChange={(e) => setAddrPostalCode(normalizePostalCodeInput(e.target.value))}
                          placeholder="1234567890"
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="addr-full"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          نشانی کامل پستی
                        </label>
                        <textarea
                          id="addr-full"
                          rows={3}
                          required
                          value={addrText}
                          onChange={(e) => setAddrText(e.target.value)}
                          placeholder="خیابان، کوچه، پلاک، طبقه و واحد..."
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] leading-6 focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[var(--exo-text-body)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={addrIsDefault}
                            onChange={(e) => setAddrIsDefault(e.target.checked)}
                            className="h-4 w-4 rounded border-[var(--exo-border)] text-[var(--exo-accent)] focus:ring-[var(--exo-accent)]"
                          />
                          <span>تنظیم به عنوان آدرس پیش‌فرض</span>
                        </label>
                      </div>
                    </div>

                    {addrFormError && (
                      <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{addrFormError}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={addrSaving}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {addrSaving ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>ثبت آدرس</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAddressFormOpen(false);
                          setEditingAddressId(null);
                          setAddrFormError(null);
                        }}
                        className="rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-xs sm:text-sm font-medium text-[var(--exo-text-body)] hover:border-[var(--exo-accent)] transition-colors cursor-pointer"
                      >
                        انصراف
                      </button>
                    </div>
                  </form>
                )}

                {addressesLoading ? (
                  <div className="space-y-3">
                    <div className="h-28 rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] animate-pulse" />
                    <div className="h-28 rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] animate-pulse" />
                  </div>
                ) : addresses.length === 0 ? (
                  <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-[var(--exo-text-primary)]">
                      هنوز آدرسی در دفترچه آدرس شما ثبت نشده است.
                    </p>
                    <p className="text-xs text-[var(--exo-text-muted)]">
                      با افزودن آدرس، در تسویه حساب‌های بعدی تنها با یک کلیک آدرس تحویل را انتخاب کنید.
                    </p>
                    {!addressFormOpen && (
                      <button
                        type="button"
                        onClick={openNewAddressForm}
                        className="inline-flex items-center gap-2 rounded-xl bg-[var(--exo-accent)] px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>افزودن اولین آدرس</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {addresses.map((addr) => {
                      const isBusy = addrBusyId === addr.id;
                      const isConfirmingDelete = confirmDeleteId === addr.id;
                      return (
                        <article
                          key={addr.id}
                          className={`rounded-2xl bg-[var(--exo-surface)] border shadow-[var(--exo-card-shadow)] p-5 space-y-3 transition-colors ${
                            addr.is_default
                              ? 'border-[var(--exo-accent-border)]'
                              : 'border-[var(--exo-border)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="font-bold text-[var(--exo-text-primary)]">
                                  {addr.title?.trim() || 'آدرس ذخیره‌شده'}
                                </span>
                                {addr.is_default && (
                                  <>
                                    <span aria-hidden="true" className="text-[var(--exo-text-muted)]">·</span>
                                    <span className="text-xs font-semibold text-[var(--exo-accent-text)]">
                                      آدرس پیش‌فرض
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className="text-xs sm:text-sm text-[var(--exo-text-body)] leading-6">
                                {addr.province}، {addr.city} — {addr.address}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {!addr.is_default && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSetDefaultAddress(addr)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--exo-text-body)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-accent-text)] disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  <Star className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>انتخاب پیش‌فرض</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openEditAddressForm(addr)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--exo-text-body)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-accent-text)] disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>ویرایش</span>
                              </button>

                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteAddress(addr.id)}
                                    className="rounded-xl bg-[var(--exo-danger-text)] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isBusy ? 'در حال حذف...' : 'تایید حذف'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-xl border border-[var(--exo-border)] px-2.5 py-1.5 text-xs text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] cursor-pointer"
                                  >
                                    لغو
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(addr.id)}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--exo-danger-text)] hover:border-[var(--exo-danger-border)] hover:bg-[var(--exo-danger-bg)] disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>حذف</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--exo-divider)] pt-3 text-xs text-[var(--exo-text-muted)] tabular-nums">
                            <span>گیرنده: {addr.recipient_name}</span>
                            <span aria-hidden="true">·</span>
                            <span dir="ltr">{addr.recipient_phone}</span>
                            <span aria-hidden="true">·</span>
                            <span>کد پستی: {addr.postal_code}</span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* SECTION 3: PROFILE & PASSWORD */}
            {activeSection === 'profile' && (
              <div className="space-y-6">
                {/* Account Information Form */}
                <section className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-5 sm:p-6 space-y-5">
                  <div className="border-b border-[var(--exo-divider)] pb-3.5">
                    <h2 className="text-base font-bold text-[var(--exo-text-primary)]">
                      اطلاعات حساب کاربری
                    </h2>
                    <p className="mt-1 text-xs text-[var(--exo-text-muted)]">
                      مشخصات پایه حساب و نشانی پیش‌فرض شما برای تکمیل سریع‌تر فرم‌ها استفاده می‌شود.
                    </p>
                  </div>

                  <form onSubmit={handleSaveProfile} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="account-email-readonly"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          نشانی ایمیل (غیرقابل تغییر)
                        </label>
                        <input
                          id="account-email-readonly"
                          type="email"
                          dir="ltr"
                          readOnly
                          value={customer.email}
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-muted)] cursor-not-allowed focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="account-fullname"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          نام و نام خانوادگی
                        </label>
                        <input
                          id="account-fullname"
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="مثلاً: علی رضایی"
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="account-phone"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          شماره موبایل
                        </label>
                        <input
                          id="account-phone"
                          type="tel"
                          dir="ltr"
                          inputMode="tel"
                          maxLength={11}
                          value={phone}
                          onChange={(e) => setPhone(normalizeMobileInput(e.target.value))}
                          placeholder="09123456789"
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="account-postal"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          کد پستی ۱۰ رقمی
                        </label>
                        <input
                          id="account-postal"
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

                      <div>
                        <label
                          htmlFor="account-province"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          استان
                        </label>
                        <SearchableSelect
                          id="account-province"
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
                          htmlFor="account-city"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          شهر
                        </label>
                        <SearchableSelect
                          id="account-city"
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
                          htmlFor="account-address"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          نشانی پستی پیش‌فرض
                        </label>
                        <textarea
                          id="account-address"
                          rows={2}
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="خیابان، کوچه، پلاک، طبقه و واحد..."
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] leading-6 focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                      </div>
                    </div>

                    {profileError && (
                      <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{profileError}</span>
                      </div>
                    )}

                    {profileSuccess && (
                      <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-3.5 py-2.5 text-xs text-[var(--exo-accent-text)] flex items-center gap-2">
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{profileSuccess}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] px-6 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {profileSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{profileSaving ? 'در حال ذخیره...' : 'ذخیره اطلاعات حساب'}</span>
                    </button>
                  </form>
                </section>

                {/* Change / Set Password Form */}
                <section className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-5 sm:p-6 space-y-5">
                  <div className="border-b border-[var(--exo-divider)] pb-3.5">
                    <h2 className="text-base font-bold text-[var(--exo-text-primary)] flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[var(--exo-accent)]" aria-hidden="true" />
                      <span>{customer.has_password ? 'تغییر رمز عبور' : 'تنظیم رمز عبور حساب'}</span>
                    </h2>
                    <p className="mt-1 text-xs text-[var(--exo-text-muted)]">
                      {customer.has_password
                        ? 'برای امنیت بیشتر، پس از تغییر رمز عبور سایر نشست‌های فعال در دستگاه‌های دیگر بسته می‌شوند.'
                        : 'شما تاکنون رمز عبوری تنظیم نکرده‌اید. با تعیین رمز عبور می‌توانید بدون نیاز به کد ایمیل وارد شوید.'}
                    </p>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg">
                    {customer.has_password && (
                      <div>
                        <label
                          htmlFor="account-current-password"
                          className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                        >
                          رمز عبور فعلی
                        </label>
                        <div className="relative">
                          <input
                            id="account-current-password"
                            type={showCurrentPass ? 'text' : 'password'}
                            dir="ltr"
                            autoComplete="current-password"
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-4 pr-10 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCurrentPass((prev) => !prev)}
                            aria-label={showCurrentPass ? 'مخفی کردن رمز فعلی' : 'نمایش رمز فعلی'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] cursor-pointer"
                          >
                            {showCurrentPass ? (
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Eye className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="account-new-password"
                          className="block text-xs font-semibold text-[var(--exo-text-body)]"
                        >
                          رمز عبور جدید
                        </label>
                        <span className="text-[11px] text-[var(--exo-text-muted)] tabular-nums">
                          حداقل ۸ کاراکتر ({toPersianDigits(newPassword.length)}/۸)
                        </span>
                      </div>
                      <div className="relative">
                        <input
                          id="account-new-password"
                          type={showNewPass ? 'text' : 'password'}
                          dir="ltr"
                          autoComplete="new-password"
                          minLength={8}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="حداقل ۸ کاراکتر"
                          className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-4 pr-10 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass((prev) => !prev)}
                          aria-label={showNewPass ? 'مخفی کردن رمز جدید' : 'نمایش رمز جدید'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] cursor-pointer"
                        >
                          {showNewPass ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="account-confirm-password"
                        className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                      >
                        تکرار رمز عبور جدید
                      </label>
                      <input
                        id="account-confirm-password"
                        type={showNewPass ? 'text' : 'password'}
                        dir="ltr"
                        autoComplete="new-password"
                        minLength={8}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="تکرار رمز عبور جدید"
                        className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-sm text-[var(--exo-text-primary)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none"
                      />
                    </div>

                    {passError && (
                      <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--exo-danger-text)] flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{passError}</span>
                      </div>
                    )}

                    {passSuccess && (
                      <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-3.5 py-2.5 text-xs text-[var(--exo-accent-text)] flex items-center gap-2">
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{passSuccess}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={passSaving}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--exo-accent)] bg-[var(--exo-accent-soft)] px-6 py-2.5 text-xs sm:text-sm font-bold text-[var(--exo-accent-text)] hover:bg-[var(--exo-accent)] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {passSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <KeyRound className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {passSaving
                          ? 'در حال ثبت...'
                          : customer.has_password
                            ? 'به‌روزرسانی رمز عبور'
                            : 'ثبت رمز عبور'}
                      </span>
                    </button>
                  </form>
                </section>
              </div>
            )}
          </div>

        </div>
      )}

      <AddressConfirmModal
        isOpen={Boolean(pendingAddressConfirm)}
        summary={pendingAddressConfirm}
        saving={addrSaving}
        error={addrConfirmError}
        onConfirm={handleConfirmSaveAddress}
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
