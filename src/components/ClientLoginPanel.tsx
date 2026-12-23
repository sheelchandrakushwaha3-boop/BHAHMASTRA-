import React, { useEffect, useState } from 'react';
import { Lock, Mail, Phone, ShieldCheck, Smartphone, UserCheck } from 'lucide-react';
import type { AuthSession } from '../types/market';

interface ClientLoginPanelProps {
  initialClientId?: string;
  defaultTab?: 'login' | 'admin';
  compactHeader?: boolean;
  onAuthenticated: (session: AuthSession, meta?: { isNewClient?: boolean }) => void;
}

export const ClientLoginPanel: React.FC<ClientLoginPanelProps> = ({
  initialClientId = '',
  defaultTab = 'login',
  compactHeader = false,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<'login' | 'admin'>(defaultTab);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [clientId, setClientId] = useState(initialClientId);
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

  const switchTab = (nextTab: 'login' | 'admin') => {
    setTab(nextTab);
    setError(null);
  };

  const handleClientLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/client/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BRAHMASTRA',
        },
        body: JSON.stringify({
          phone,
          email,
          clientId: clientId.trim() || undefined,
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
        setError(data.error ?? 'Could not sign in.');
        return;
      }
      onAuthenticated(data.session, { isNewClient: data.isNewClient });
    } catch {
      setError('Network error while signing in.');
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
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BRAHMASTRA',
        },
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
                Client Quick Login
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your Mobile Number and Email ID to read live Trade Calls &amp; Market Updates.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Mode Selector Tabs */}
      <div
        role="tablist"
        aria-label="Login mode"
        className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'login'}
          onClick={() => switchTab('login')}
          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Client Login</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'admin'}
          onClick={() => switchTab('admin')}
          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'admin'
              ? 'bg-[#0F3D8A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Admin</span>
        </button>
      </div>

      {/* DIRECT CLIENT LOGIN: MOBILE NUMBER + EMAIL ID */}
      {tab === 'login' && (
        <form onSubmit={handleClientLogin} className="space-y-3">
          {clientId && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-900 flex items-center justify-between gap-2">
              <span>
                Invite Client ID: <strong className="font-mono">{clientId}</strong>
              </span>
              <button
                type="button"
                onClick={() => setClientId('')}
                className="text-[11px] font-semibold text-blue-700 hover:underline"
              >
                Clear
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="client-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="client-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="client-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Email ID
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="client-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. rahul@gmail.com"
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
            </div>
          </div>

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
            {loading ? 'Logging in...' : 'Login & View Calls'}
          </button>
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
