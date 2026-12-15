import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toAsciiDigits, toPersianDigits } from '../lib/format';
import type {
  CustomerAuthMode,
  CustomerAuthResponse,
  CustomerOtpRequestResponse,
  CustomerProfile,
} from '../types/catalog';

interface CustomerLoginPageProps {
  customer: CustomerProfile | null;
  customerAuthLoading: boolean;
  locationSearch: string;
  onAuthenticated: (token: string, customer: CustomerProfile) => void;
  onNavigatePath: (path: string) => void;
  onNavigateHome: () => void;
}

const RESEND_COOLDOWN_SECONDS = 120;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeEmailInput(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizeIranMobileClient(raw: string): string | null {
  const digits = toAsciiDigits(raw).replace(/[\s\-().]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^\+989\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return null;
}

function getSafeRedirectPath(rawRedirect: string | null): string {
  if (!rawRedirect) return '/account';
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/account';
  }
  if (trimmed === '/login' || trimmed.startsWith('/login?') || trimmed.startsWith('/login/')) {
    return '/account';
  }
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return '/account';
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/account';
  }
}

export function CustomerLoginPage({
  customer,
  customerAuthLoading,
  locationSearch,
  onAuthenticated,
  onNavigatePath,
  onNavigateHome,
}: CustomerLoginPageProps) {
  const { initialMode, redirectPath, isCheckoutRedirect } = useMemo(() => {
    const params = new URLSearchParams(locationSearch);
    const modeParam = params.get('mode')?.trim().toLowerCase();
    const safeRedirect = getSafeRedirectPath(params.get('redirect'));
    return {
      initialMode: (modeParam === 'register' ? 'register' : 'login') as CustomerAuthMode,
      redirectPath: safeRedirect,
      isCheckoutRedirect: safeRedirect === '/checkout' || safeRedirect.startsWith('/checkout?'),
    };
  }, [locationSearch]);

  const [mode, setMode] = useState<CustomerAuthMode>(initialMode);

  // Shared fields (email persists smoothly across mode switches)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);

  // Password recovery fields
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Shared OTP verification state (used by register, otp_login, and reset_password)
  const [otpCode, setOtpCode] = useState('');
  const [otpSentToEmail, setOtpSentToEmail] = useState<string | null>(null);
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpRequestBusy, setOtpRequestBusy] = useState(false);

  // Form feedback & submission state
  const [submitBusy, setSubmitBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [emailNotFoundOffer, setEmailNotFoundOffer] = useState(false);
  const [noPasswordOffer, setNoPasswordOffer] = useState(false);
  const [existingAccountOffer, setExistingAccountOffer] = useState(false);

  const registerOtpInputRef = useRef<HTMLInputElement | null>(null);
  const otpLoginInputRef = useRef<HTMLInputElement | null>(null);
  const resetOtpInputRef = useRef<HTMLInputElement | null>(null);

  // Sync mode if URL query changes (e.g. ?mode=register)
  useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
    setInfoMsg(null);
    setEmailNotFoundOffer(false);
    setNoPasswordOffer(false);
    setExistingAccountOffer(false);
  }, [initialMode]);

  // Redirect automatically if already authenticated
  useEffect(() => {
    if (!customerAuthLoading && customer) {
      onNavigatePath(redirectPath);
    }
  }, [customerAuthLoading, customer, onNavigatePath, redirectPath]);

  // Countdown timer (120 seconds)
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const switchMode = (nextMode: CustomerAuthMode, preserveInfo?: string | null) => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(preserveInfo ?? null);
    setEmailNotFoundOffer(false);
    setNoPasswordOffer(false);
    setExistingAccountOffer(false);
    setOtpCode('');
    setDevPreviewCode(null);
    if (nextMode === 'login') {
      setOtpSentToEmail(null);
    }
  };

  const handleEmailChange = (nextVal: string) => {
    setEmail(nextVal);
    if (emailNotFoundOffer) setEmailNotFoundOffer(false);
    if (noPasswordOffer) setNoPasswordOffer(false);
    if (existingAccountOffer) setExistingAccountOffer(false);
    if (otpSentToEmail && normalizeEmailInput(nextVal) !== otpSentToEmail) {
      setOtpSentToEmail(null);
      setDevPreviewCode(null);
      setOtpCode('');
    }
  };

  const handleRequestOtp = async (purpose: 'login' | 'register' | 'reset_password') => {
    setErrorMsg(null);
    setInfoMsg(null);
    setEmailNotFoundOffer(false);
    setNoPasswordOffer(false);
    setExistingAccountOffer(false);

    const normalizedEmail = normalizeEmailInput(email);
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMsg('لطفاً یک نشانی ایمیل معتبر وارد کنید.');
      return;
    }

    setOtpRequestBusy(true);
    try {
      const res = await fetch('/api/customer/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, purpose }),
      });
      const json = (await res.json().catch(() => ({}))) as CustomerOtpRequestResponse;

      if (!res.ok) {
        setErrorMsg(json.error || 'ارسال کد تایید انجام نشد. لطفاً دوباره تلاش کنید.');
        return;
      }

      setOtpSentToEmail(normalizedEmail);
      setDevPreviewCode(json.devCode || null);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setInfoMsg(`کد تایید ۶ رقمی به ایمیل ${normalizedEmail} ارسال شد.`);

      setTimeout(() => {
        if (purpose === 'register') {
          registerOtpInputRef.current?.focus();
        } else if (purpose === 'login') {
          otpLoginInputRef.current?.focus();
        } else {
          resetOtpInputRef.current?.focus();
        }
      }, 60);
    } catch {
      setErrorMsg('خطا در برقراری ارتباط با سرور.');
    } finally {
      setOtpRequestBusy(false);
    }
  };

  const handlePasswordLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setEmailNotFoundOffer(false);
    setNoPasswordOffer(false);

    const normalizedEmail = normalizeEmailInput(email);
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMsg('لطفاً یک نشانی ایمیل معتبر وارد کنید.');
      return;
    }
    if (!password) {
      setErrorMsg('لطفاً رمز عبور خود را وارد کنید.');
      return;
    }

    setSubmitBusy(true);
    try {
      const res = await fetch('/api/auth/login-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as CustomerAuthResponse;

      if (!res.ok || !json.sessionToken || !json.customer) {
        if (res.status === 404) {
          setEmailNotFoundOffer(true);
          setErrorMsg(json.error || 'حسابی با این ایمیل یافت نشد.');
        } else if (res.status === 400 && json.error?.includes('رمز عبور')) {
          setNoPasswordOffer(true);
          setErrorMsg(json.error);
        } else {
          setErrorMsg(json.error || 'ورود ناموفق بود. لطفاً اطلاعات خود را بررسی کنید.');
        }
        return;
      }

      onAuthenticated(json.sessionToken, json.customer);
      onNavigatePath(redirectPath);
    } catch {
      setErrorMsg('خطا در برقراری ارتباط با سرور.');
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleOtpLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const normalizedEmail = normalizeEmailInput(email);
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMsg('لطفاً یک نشانی ایمیل معتبر وارد کنید.');
      return;
    }

    const cleanCode = toAsciiDigits(otpCode).replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('لطفاً کد تایید ۶ رقمی ارسال‌شده به ایمیل را وارد کنید.');
      return;
    }

    setSubmitBusy(true);
    try {
      const res = await fetch('/api/customer/auth/verify-otp', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          code: cleanCode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as CustomerAuthResponse;

      if (!res.ok || !json.sessionToken || !json.customer) {
        setErrorMsg(json.error || 'کد تایید نامعتبر یا منقضی شده است.');
        return;
      }

      onAuthenticated(json.sessionToken, json.customer);
      onNavigatePath(redirectPath);
    } catch {
      setErrorMsg('خطا در تایید کد یک‌بارمصرف.');
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setExistingAccountOffer(false);

    const normalizedEmail = normalizeEmailInput(email);
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMsg('لطفاً یک نشانی ایمیل معتبر وارد کنید.');
      return;
    }

    const cleanCode = toAsciiDigits(otpCode).replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('لطفاً ابتدا کد تایید ۶ رقمی را دریافت و وارد کنید.');
      return;
    }

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('نام و نام خانوادگی باید حداقل ۲ کاراکتر باشد.');
      return;
    }

    const normalizedPhone = normalizeIranMobileClient(phone);
    if (!normalizedPhone) {
      setErrorMsg('شماره موبایل معتبر ایرانی (مانند 09123456789) وارد کنید.');
      return;
    }

    if (registerPassword.length < 8) {
      setErrorMsg('رمز عبور باید حداقل ۸ کاراکتر باشد.');
      return;
    }

    setSubmitBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          code: cleanCode,
          fullName: trimmedName,
          phone: normalizedPhone,
          password: registerPassword,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as CustomerAuthResponse;

      if (!res.ok || !json.sessionToken || !json.customer) {
        if (res.status === 409) {
          setExistingAccountOffer(true);
        }
        setErrorMsg(json.error || 'تکمیل ثبت‌نام انجام نشد.');
        return;
      }

      onAuthenticated(json.sessionToken, json.customer);
      onNavigatePath(redirectPath);
    } catch {
      setErrorMsg('خطا در برقراری ارتباط با سرور.');
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setEmailNotFoundOffer(false);

    const normalizedEmail = normalizeEmailInput(email);
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMsg('لطفاً یک نشانی ایمیل معتبر وارد کنید.');
      return;
    }

    const cleanCode = toAsciiDigits(otpCode).replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('لطفاً کد تایید ۶ رقمی ارسال‌شده به ایمیل را وارد کنید.');
      return;
    }

    if (newPassword.length < 8) {
      setErrorMsg('رمز عبور جدید باید حداقل ۸ کاراکتر باشد.');
      return;
    }

    setSubmitBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          code: cleanCode,
          newPassword,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as CustomerAuthResponse;

      if (!res.ok || !json.sessionToken || !json.customer) {
        if (res.status === 404) {
          setEmailNotFoundOffer(true);
        }
        setErrorMsg(json.error || 'بازیابی رمز عبور انجام نشد.');
        return;
      }

      onAuthenticated(json.sessionToken, json.customer);
      onNavigatePath(redirectPath);
    } catch {
      setErrorMsg('خطا در برقراری ارتباط با سرور.');
    } finally {
      setSubmitBusy(false);
    }
  };

  const isLoginTabActive = mode === 'login' || mode === 'otp_login' || mode === 'reset_password';
  const normalizedCurrentEmail = normalizeEmailInput(email);
  const otpSentForCurrentEmail = Boolean(
    otpSentToEmail && normalizedCurrentEmail && otpSentToEmail === normalizedCurrentEmail
  );

  if (customerAuthLoading || customer) {
    return (
      <div className="mx-auto max-w-md px-4 sm:px-6 py-16">
        <div className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-8 text-center space-y-3">
          <Loader2
            className="w-6 h-6 animate-spin text-[var(--exo-accent)] mx-auto"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-[var(--exo-text-primary)]">
            {customer ? 'در حال انتقال به حساب کاربری...' : 'در حال بررسی وضعیت ورود...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 sm:px-6 py-8 sm:py-12 space-y-5">
      {/* Top Back Navigation */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--exo-text-muted)] hover:text-[var(--exo-accent-text)] transition-colors duration-150 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
          <span>بازگشت به فروشگاه اگزو تک</span>
        </button>

        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--exo-text-muted)]">
          <ShieldCheck className="w-4 h-4 text-[var(--exo-accent)]" aria-hidden="true" />
          <span>احراز هویت امن</span>
        </span>
      </div>

      {/* Redirect Context Banner (e.g. when redirected from /checkout) */}
      {isCheckoutRedirect && (
        <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--exo-accent-text)] font-medium leading-relaxed">
          برای تکمیل خرید و ثبت نهایی سفارش، وارد حساب کاربری خود شوید یا یک حساب جدید بسازید.
        </div>
      )}

      {/* Main Central Card */}
      <section className="rounded-2xl bg-[var(--exo-surface)] border border-[var(--exo-border)] shadow-[var(--exo-card-shadow)] p-6 sm:p-8 space-y-6">
        {/* Card Header */}
        <div className="space-y-1.5 text-center">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--exo-text-primary)] tracking-tight">
            {mode === 'register'
              ? 'ایجاد حساب کاربری'
              : mode === 'reset_password'
                ? 'بازیابی رمز عبور'
                : mode === 'otp_login'
                  ? 'ورود با کد یک‌بارمصرف'
                  : 'ورود به حساب کاربری'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--exo-text-muted)] leading-relaxed">
            {mode === 'register'
              ? 'اطلاعات خود را وارد کنید و ایمیلتان را با کد ۶ رقمی تایید نمایید.'
              : mode === 'reset_password'
                ? 'کد تایید به ایمیل شما ارسال می‌شود تا رمز عبور جدید تعیین کنید.'
                : mode === 'otp_login'
                  ? 'بدون نیاز به رمز عبور، تنها با کد ۶ رقمی ایمیل وارد شوید.'
                  : 'برای پیگیری سفارش‌ها و خرید سریع‌تر وارد حساب خود شوید.'}
          </p>
        </div>

        {/* Clear 2-Mode Switch: ورود (پیش‌فرض) | ثبت‌نام */}
        <div
          role="tablist"
          aria-label="انتخاب نوع عملیات حساب کاربری"
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--exo-surface-2)] border border-[var(--exo-border)] p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isLoginTabActive}
            onClick={() => switchMode('login')}
            className={`rounded-lg py-2.5 px-3 text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer ${
              isLoginTabActive
                ? 'bg-[var(--exo-surface)] text-[var(--exo-text-primary)] font-bold shadow-sm border border-[var(--exo-border)]'
                : 'text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] font-medium border border-transparent'
            }`}
          >
            ورود
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`rounded-lg py-2.5 px-3 text-sm transition-colors duration-150 whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'bg-[var(--exo-surface)] text-[var(--exo-text-primary)] font-bold shadow-sm border border-[var(--exo-border)]'
                : 'text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] font-medium border border-transparent'
            }`}
          >
            ثبت‌نام
          </button>
        </div>

        {/* Status Feedback Messages */}
        {infoMsg && (
          <div className="rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-3.5 py-2.5 text-xs text-[var(--exo-accent-text)] flex items-start gap-2 leading-relaxed">
            <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{infoMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-[var(--exo-danger-border)] bg-[var(--exo-danger-bg)] px-3.5 py-3 text-xs text-[var(--exo-danger-text)] space-y-2.5">
            <div className="flex items-start gap-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>

            {emailNotFoundOffer && (
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="w-full rounded-lg bg-[var(--exo-surface)] border border-[var(--exo-border)] px-3 py-2 text-xs font-bold text-[var(--exo-accent-text)] hover:border-[var(--exo-accent)] transition-colors duration-150 cursor-pointer"
              >
                ثبت‌نام با همین ایمیل ({normalizedCurrentEmail})
              </button>
            )}

            {noPasswordOffer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => switchMode('otp_login')}
                  className="rounded-lg bg-[var(--exo-surface)] border border-[var(--exo-border)] px-3 py-2 text-xs font-bold text-[var(--exo-accent-text)] hover:border-[var(--exo-accent)] transition-colors duration-150 cursor-pointer"
                >
                  ورود با کد یک‌بارمصرف
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('reset_password')}
                  className="rounded-lg bg-[var(--exo-surface)] border border-[var(--exo-border)] px-3 py-2 text-xs font-bold text-[var(--exo-text-primary)] hover:border-[var(--exo-accent)] transition-colors duration-150 cursor-pointer"
                >
                  تعیین رمز عبور جدید
                </button>
              </div>
            )}

            {existingAccountOffer && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full rounded-lg bg-[var(--exo-surface)] border border-[var(--exo-border)] px-3 py-2 text-xs font-bold text-[var(--exo-accent-text)] hover:border-[var(--exo-accent)] transition-colors duration-150 cursor-pointer"
              >
                ورود با همین ایمیل ({normalizedCurrentEmail})
              </button>
            )}
          </div>
        )}

        {/* Dev Preview Code Quick-Fill Banner (Non-Production Only) */}
        {devPreviewCode && mode !== 'login' && (
          <div className="rounded-xl bg-[var(--exo-accent-soft)] border border-[var(--exo-accent-border)] p-3 text-xs text-[var(--exo-accent-text)] flex items-center justify-between gap-2">
            <span>
              کد پیش‌نمایش:{' '}
              <strong dir="ltr" className="tabular-nums text-sm">
                {devPreviewCode}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setOtpCode(devPreviewCode)}
              className="rounded-lg border border-[var(--exo-accent-border)] bg-[var(--exo-surface)] px-2.5 py-1 text-[11px] font-bold hover:border-[var(--exo-accent)] transition-colors cursor-pointer"
            >
              جایگذاری
            </button>
          </div>
        )}

        {/* MODE 1: Default Login (Email + Password) */}
        {mode === 'login' && (
          <div className="space-y-5">
            <form onSubmit={handlePasswordLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  نشانی ایمیل
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-10 pr-4 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[var(--exo-text-body)]"
                  >
                    رمز عبور
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('reset_password')}
                    className="text-xs font-semibold text-[var(--exo-accent-text)] hover:underline cursor-pointer"
                  >
                    فراموشی رمز عبور
                  </button>
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-10 pr-10 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] py-3 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
              >
                {submitBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitBusy ? 'در حال ورود...' : 'ورود به حساب کاربری'}</span>
              </button>
            </form>

            {/* Clear Divider + OTP Alternative */}
            <div className="relative flex items-center justify-center">
              <div className="w-full border-t border-[var(--exo-divider)]" />
              <span className="bg-[var(--exo-surface)] px-3 text-[11px] font-medium text-[var(--exo-text-muted)]">
                یا
              </span>
            </div>

            <button
              type="button"
              onClick={() => switchMode('otp_login')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] py-2.5 px-4 text-xs sm:text-sm font-semibold text-[var(--exo-text-primary)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-accent-text)] transition-colors duration-150 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[var(--exo-accent)]" aria-hidden="true" />
              <span>ورود با کد یک‌بارمصرف به ایمیل</span>
            </button>

            {/* Prominent Registration Prompt */}
            <div className="border-t border-[var(--exo-divider)] pt-4 text-center">
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--exo-accent-text)] hover:underline cursor-pointer"
              >
                <span>حساب کاربری ندارید؟ ثبت‌نام کنید</span>
              </button>
            </div>
          </div>
        )}

        {/* MODE 2: OTP Login */}
        {mode === 'otp_login' && (
          <div className="space-y-4">
            <form onSubmit={handleOtpLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="otp-login-email"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  نشانی ایمیل
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="otp-login-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-10 pr-4 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={otpRequestBusy || (otpSentForCurrentEmail && resendCooldown > 0)}
                    onClick={() => handleRequestOtp('login')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-xs font-bold text-[var(--exo-text-primary)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-accent-text)] disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 tabular-nums cursor-pointer disabled:cursor-not-allowed"
                  >
                    {otpRequestBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>
                      {otpSentForCurrentEmail && resendCooldown > 0
                        ? `ارسال مجدد (${toPersianDigits(resendCooldown)})`
                        : otpSentForCurrentEmail
                          ? 'ارسال مجدد کد'
                          : 'ارسال کد ۶ رقمی'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="otp-login-code"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  کد تایید ۶ رقمی ایمیل
                </label>
                <input
                  ref={otpLoginInputRef}
                  id="otp-login-code"
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-center text-lg font-bold tracking-[0.3em] text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={submitBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] py-3 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
              >
                {submitBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitBusy ? 'در حال بررسی کد...' : 'تایید و ورود به حساب'}</span>
              </button>
            </form>

            <div className="border-t border-[var(--exo-divider)] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] transition-colors cursor-pointer"
              >
                بازگشت به ورود با رمز عبور
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="font-bold text-[var(--exo-accent-text)] hover:underline cursor-pointer"
              >
                حساب کاربری ندارید؟ ثبت‌نام کنید
              </button>
            </div>
          </div>
        )}

        {/* MODE 3: Registration */}
        {mode === 'register' && (
          <div className="space-y-4">
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              {/* Email + 6-digit OTP Request Button (120s cooldown) */}
              <div>
                <label
                  htmlFor="register-email"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  نشانی ایمیل
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="register-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-10 pr-4 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={otpRequestBusy || (otpSentForCurrentEmail && resendCooldown > 0)}
                    onClick={() => handleRequestOtp('register')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--exo-accent-border)] bg-[var(--exo-accent-soft)] px-4 py-2.5 text-xs font-bold text-[var(--exo-accent-text)] hover:bg-[var(--exo-accent)] hover:text-white disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 tabular-nums cursor-pointer disabled:cursor-not-allowed"
                  >
                    {otpRequestBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>
                      {otpSentForCurrentEmail && resendCooldown > 0
                        ? `ارسال مجدد (${toPersianDigits(resendCooldown)} ثانیه)`
                        : otpSentForCurrentEmail
                          ? 'ارسال مجدد کد تایید'
                          : 'ارسال کد تایید ۶ رقمی'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Verification Code */}
              <div>
                <label
                  htmlFor="register-otp"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  کد تایید ۶ رقمی
                </label>
                <input
                  ref={registerOtpInputRef}
                  id="register-otp"
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-center text-base font-bold tracking-[0.3em] text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                />
              </div>

              {/* Full Name & Mobile Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="register-fullname"
                    className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                  >
                    نام و نام خانوادگی
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="register-fullname"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثلاً: علی رضایی"
                      className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pr-9 pl-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="register-phone"
                    className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                  >
                    شماره موبایل
                  </label>
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="register-phone"
                      type="tel"
                      dir="ltr"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09123456789"
                      className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-9 pr-3.5 py-2.5 text-sm text-[var(--exo-text-primary)] tabular-nums placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </div>

              {/* Password (min 8 characters) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="register-password"
                    className="block text-xs font-semibold text-[var(--exo-text-body)]"
                  >
                    تعیین رمز عبور
                  </label>
                  <span
                    className={`text-[11px] tabular-nums ${
                      registerPassword.length >= 8
                        ? 'text-[var(--exo-accent-text)] font-semibold'
                        : 'text-[var(--exo-text-muted)]'
                    }`}
                  >
                    حداقل ۸ کاراکتر ({toPersianDigits(registerPassword.length)}/۸)
                  </span>
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="register-password"
                    type={showRegisterPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={registerPassword}
                    onChange={(e) => setRegisterPassword(e.target.value)}
                    placeholder="حداقل ۸ کاراکتر"
                    className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-10 pr-10 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegisterPassword((prev) => !prev)}
                    aria-label={showRegisterPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] transition-colors cursor-pointer"
                  >
                    {showRegisterPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] py-3 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
              >
                {submitBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitBusy ? 'در حال ثبت‌نام...' : 'ثبت‌نام و ورود به حساب'}</span>
              </button>
            </form>

            <div className="border-t border-[var(--exo-divider)] pt-4 text-center">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-xs sm:text-sm font-semibold text-[var(--exo-accent-text)] hover:underline cursor-pointer"
              >
                قبلاً ثبت‌نام کرده‌اید؟ وارد حساب خود شوید
              </button>
            </div>
          </div>
        )}

        {/* MODE 4: Password Recovery */}
        {mode === 'reset_password' && (
          <div className="space-y-4">
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  نشانی ایمیل حساب کاربری
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="reset-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-10 pr-4 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={otpRequestBusy || (otpSentForCurrentEmail && resendCooldown > 0)}
                    onClick={() => handleRequestOtp('reset_password')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-xs font-bold text-[var(--exo-text-primary)] hover:border-[var(--exo-accent)] hover:text-[var(--exo-accent-text)] disabled:opacity-50 transition-colors duration-150 whitespace-nowrap shrink-0 tabular-nums cursor-pointer disabled:cursor-not-allowed"
                  >
                    {otpRequestBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>
                      {otpSentForCurrentEmail && resendCooldown > 0
                        ? `ارسال مجدد (${toPersianDigits(resendCooldown)})`
                        : otpSentForCurrentEmail
                          ? 'ارسال مجدد کد'
                          : 'ارسال کد تایید'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-otp"
                  className="block text-xs font-semibold text-[var(--exo-text-body)] mb-1.5"
                >
                  کد تایید ایمیل
                </label>
                <input
                  ref={resetOtpInputRef}
                  id="reset-otp"
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] px-4 py-2.5 text-center text-lg font-bold tracking-[0.3em] text-[var(--exo-text-primary)] tabular-nums focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="reset-new-password"
                    className="block text-xs font-semibold text-[var(--exo-text-body)]"
                  >
                    رمز عبور جدید
                  </label>
                  <span
                    className={`text-[11px] tabular-nums ${
                      newPassword.length >= 8
                        ? 'text-[var(--exo-accent-text)] font-semibold'
                        : 'text-[var(--exo-text-muted)]'
                    }`}
                  >
                    حداقل ۸ کاراکتر ({toPersianDigits(newPassword.length)}/۸)
                  </span>
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--exo-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="reset-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="حداقل ۸ کاراکتر"
                    className="w-full rounded-xl border border-[var(--exo-border)] bg-[var(--exo-surface-2)] pl-10 pr-10 py-2.5 text-sm text-[var(--exo-text-primary)] placeholder:text-[var(--exo-text-muted)] focus:bg-[var(--exo-surface)] focus:border-[var(--exo-accent)] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] transition-colors cursor-pointer"
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--exo-accent)] py-3 text-sm font-bold text-white hover:bg-[var(--exo-accent-hover)] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
              >
                {submitBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitBusy ? 'در حال ثبت رمز جدید...' : 'تغییر رمز عبور و ورود'}</span>
              </button>
            </form>

            <div className="border-t border-[var(--exo-divider)] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-[var(--exo-text-muted)] hover:text-[var(--exo-text-primary)] transition-colors cursor-pointer"
              >
                بازگشت به صفحه ورود
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="font-bold text-[var(--exo-accent-text)] hover:underline cursor-pointer"
              >
                ثبت‌نام حساب جدید
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
