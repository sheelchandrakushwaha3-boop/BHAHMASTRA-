import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AuthSession } from '../types/market';

interface ClientLoginPanelProps {
  initialClientId?: string;
  defaultTab?: 'login' | 'register' | 'admin';
  compactHeader?: boolean;
  onAuthenticated: (session: AuthSession, meta?: { isNewClient?: boolean }) => void;
}

export const ClientLoginPanel: React.FC<ClientLoginPanelProps> = ({
  initialClientId = '',
  defaultTab = 'login',
  compactHeader = false,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'admin'>(defaultTab);
  const [clientId, setClientId] = useState(initialClientId);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<'sms' | 'preview' | null>(null);
  const [clientIdHint, setClientIdHint] = useState<string | null>(null);
  const [smsFallbackReason, setSmsFallbackReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Admin auth state
  const [adminStatus, setAdminStatus] = useState<{ configured: boolean; usingEnv: boolean } | null>(null);
  const [adminPassword, setAdminPassword] = useState('');

  useEffect(() => {
    if (initialClientId) {
      setClientId(initialClientId);
    }
  }, [initialClientId]);

  useEffect(() => {
    if (tab !== 'admin') return;
    fetch('/api/auth/admin/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured: boolean; usingEnv: boolean } | null) => {
        if (data) setAdminStatus(data);
      })
      .catch(() => {
        setAdminStatus({ configured: true, usingEnv: false });
      });
  }, [tab]);

  const resetOtpFlow = (nextTab: 'login' | 'register' | 'admin') => {
    setTab(nextTab);
    setOtp('');
    setOtpSent(false);
    setPreviewOtp(null);
    setDeliveryMode(null);
    setClientIdHint(null);
    setSmsFallbackReason(null);
    setError(null);
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/client/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: tab === 'register' ? 'register' : 'login',
          clientId: tab === 'login' ? clientId : undefined,
          name: tab === 'register' ? name : undefined,
          phone,
        }),
      });
      const rawText = await res.text();
      let data: {
        sent?: boolean;
        deliveryMode?: 'sms' | 'preview';
        previewOtp?: string;
        clientIdHint?: string;
        smsFallbackReason?: string;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText) as typeof data;
      } catch {
        setError(`Server error (${res.status}). Please refresh and try again.`);
        return;
      }
      if (!res.ok || !data.sent) {
        setError(data.error ?? 'Could not send OTP.');
        return;
      }
      setOtpSent(true);
      setDeliveryMode(data.deliveryMode ?? 'preview');
      setPreviewOtp(data.previewOtp ?? null);
      setClientIdHint(data.clientIdHint ?? null);
      setSmsFallbackReason(data.smsFallbackReason ?? null);
    } catch {
      setError('Network error while requesting OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/client/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: tab === 'register' ? 'register' : 'login',
          clientId: tab === 'login' ? clientId : undefined,
          phone,
          otp,
        }),
      });
      const rawText = await res.text();
      let data: {
        session?: AuthSession;
        isNewClient?: boolean;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText) as typeof data;
      } catch {
        setError(`Server error (${res.status}). Please refresh and try again.`);
        return;
      }
      if (!res.ok || !data.session) {
        setError(data.error ?? 'OTP verification failed.');
        return;
      }
      onAuthenticated(data.session, { isNewClient: data.isNewClient });
    } catch {
      setError('Network error while verifying OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const endpoint =
      adminStatus && !adminStatus.configured ? '/api/auth/admin/setup' : '/api/auth/admin/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPassword }),
      });
      const data = (await res.json()) as { session?: AuthSession; error?: string };
      if (!res.ok || !data.session) {
        setError(data.error ?? 'Admin authentication failed.');
        return;
      }
      setAdminPassword('');
      onAuthenticated(data.session);
    } catch {
      setError('Network error while signing into Admin Desk.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4">
      {!compactHeader && (
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F3D8A]/10 text-[#0F3D8A] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Client Verification Login
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your 10-digit Indian Mobile Number (and Client ID if you have one) to receive a 6-digit OTP.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Mode Selector Tabs */}
      <div
        role="tablist"
        aria-label="Login mode"
        className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'login'}
          onClick={() => resetOtpFlow('login')}
          className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Mobile / ID</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'register'}
          onClick={() => resetOtpFlow('register')}
          className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'register'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>New Client</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'admin'}
          onClick={() => resetOtpFlow('admin')}
          className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'admin'
              ? 'bg-[#0F3D8A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Admin</span>
        </button>
      </div>

      {/* CLIENT LOGIN / NEW REGISTRATION WITH OTP */}
      {tab !== 'admin' && !otpSent && (
        <form onSubmit={handleRequestOtp} className="space-y-3">
          {tab === 'login' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="login-client-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-client-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile (6-9...)"
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-client-id" className="block text-xs font-semibold text-slate-700 mb-1">
                  Client Login ID <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="login-client-id"
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value.toUpperCase())}
                  placeholder="BRH-1001 (leave blank if new)"
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-client-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-client-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile (6-9...)"
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-client-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Client Full Name <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="reg-client-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {loading ? 'Sending OTP...' : 'Send Verification OTP'}
          </button>
        </form>
      )}

      {/* STEP 2: ENTER OTP TO VERIFY */}
      {tab !== 'admin' && otpSent && (
        <form onSubmit={handleVerifyOtp} className="space-y-3">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="font-semibold">
                OTP Generated for {phone}
                {clientIdHint ? ` (${clientIdHint})` : ''}
              </div>
              <div className="text-emerald-800 mt-0.5">
                {deliveryMode === 'sms'
                  ? 'Enter the 6-digit SMS OTP sent to your mobile number.'
                  : smsFallbackReason
                    ? `SMS Gateway note: ${smsFallbackReason}. Use Instant Verification OTP below:`
                    : 'Instant Verification OTP (Add FAST2SMS_API_KEY in Secrets to also send via SMS).'}
              </div>
              {previewOtp && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-white border border-emerald-300 px-2.5 py-1 font-mono text-sm font-bold text-slate-900">
                    <span>OTP:</span>
                    <span data-testid="preview-otp-code">{previewOtp}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtp(previewOtp)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
                  >
                    Use OTP
                  </button>
                </div>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="client-otp-input" className="block text-xs font-semibold text-slate-700 mb-1">
              Enter 6-Digit Verification OTP
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="client-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit OTP"
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-base font-mono tracking-widest border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtp('');
                setPreviewOtp(null);
                setError(null);
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Change Number / Resend
            </button>

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {loading ? 'Verifying...' : 'Verify OTP & Login'}
            </button>
          </div>
        </form>
      )}

      {/* ADMIN AUTHENTICATION TAB */}
      {tab === 'admin' && (
        <form onSubmit={handleAdminSubmit} className="space-y-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
            {adminStatus && !adminStatus.configured ? (
              <div>
                <div className="font-bold text-slate-900">First-Time Admin Password Setup</div>
                <p className="mt-0.5">
                  Create an Admin password (min 6 characters) to protect Trade Call broadcasting and Client ID management.
                </p>
              </div>
            ) : (
              <div>
                <div className="font-bold text-slate-900">Admin Desk Sign In</div>
                <p className="mt-0.5">
                  Enter your Admin password to send Trade Calls, broadcast messages, and manage Client IDs.
                </p>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="admin-passcode-input" className="block text-xs font-semibold text-slate-700 mb-1">
              {adminStatus && !adminStatus.configured ? 'Create Admin Password' : 'Admin Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="admin-passcode-input"
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter Admin password..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !adminPassword.trim()}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {loading
              ? 'Authenticating...'
              : adminStatus && !adminStatus.configured
                ? 'Save Admin Password & Open Desk'
                : 'Sign In to Admin Desk'}
          </button>
        </form>
      )}
    </div>
  );
};
