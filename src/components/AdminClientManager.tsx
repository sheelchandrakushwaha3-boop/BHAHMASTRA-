import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import type { ClientAccount, PendingOtpRequest } from '../types/market';
import { buildClientInviteLink } from '../utils/authLogic';
import { formatCallTime } from '../utils/tradeCallLogic';

interface AdminClientManagerProps {
  clients: ClientAccount[];
  pendingOtps: PendingOtpRequest[];
  smsConfigured: boolean;
  publicOrigin: string;
  onRefreshPendingOtps: () => void;
  onCreateClient: (payload: {
    name: string;
    phone: string;
    email?: string;
    clientId?: string;
  }) => Promise<{ ok: boolean; client?: ClientAccount; error?: string }>;
  onToggleClientActive: (id: string, active: boolean) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
}

export const AdminClientManager: React.FC<AdminClientManagerProps> = ({
  clients,
  pendingOtps,
  smsConfigured,
  publicOrigin,
  onRefreshPendingOtps,
  onCreateClient,
  onToggleClientActive,
  onDeleteClient,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [customClientId, setCustomClientId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedOtpPhone, setCopiedOtpPhone] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    const res = await onCreateClient({
      name,
      phone,
      email: email.trim() || undefined,
      clientId: customClientId.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.ok || !res.client) {
      setError(res.error ?? 'Could not create client account.');
      return;
    }
    setSuccess(`Client "${res.client.name}" created with Login ID ${res.client.clientId}.`);
    setName('');
    setPhone('');
    setEmail('');
    setCustomClientId('');
  };

  const handleCopyInvite = async (client: ClientAccount) => {
    const link = buildClientInviteLink(publicOrigin, { clientId: client.clientId });
    try {
      await navigator.clipboard.writeText(
        `BRAHMASTRA Live Trade Calls App\nClient ID: ${client.clientId}\nMobile: ${client.phone}\nOpen & Login with OTP: ${link}`,
      );
      setCopiedId(client.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCopyOtp = async (phoneKey: string, otpCode: string) => {
    try {
      await navigator.clipboard.writeText(otpCode);
      setCopiedOtpPhone(phoneKey);
      window.setTimeout(() => setCopiedOtpPhone(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section
      aria-label="Client ID and OTP Manager"
      className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#155EEF]" />
          <h3 className="text-base font-bold text-slate-900">
            Client Login IDs &amp; OTP Desk ({clients.length})
          </h3>
        </div>
        <span
          className={`text-xs font-semibold ${
            smsConfigured ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {smsConfigured ? 'SMS OTP Active' : 'WhatsApp OTP Mode (add FAST2SMS_API_KEY for SMS)'}
        </span>
      </div>

      {/* Live Pending Client OTP Requests (for 1-click WhatsApp OTP sending) */}
      <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
            <KeyRound className="w-4 h-4 text-amber-700" />
            <span>Pending Client OTP Requests ({pendingOtps.length})</span>
          </div>
          <button
            type="button"
            onClick={onRefreshPendingOtps}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-amber-200 hover:bg-amber-100 text-[11px] font-semibold text-amber-900 inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        </div>

        {pendingOtps.length === 0 ? (
          <p className="text-xs text-amber-900/80">
            When a client enters their mobile number and taps <strong>Send OTP</strong>, their 6-digit OTP appears here instantly so you can send it on WhatsApp in one tap.
          </p>
        ) : (
          <div className="space-y-2">
            {pendingOtps.map((req) => {
              const otpMsg = `BRAHMASTRA Login OTP\nYour 6-digit OTP is: ${req.otp}\nValid for 5 minutes. Do not share this code with anyone.`;
              return (
                <div
                  key={req.phone}
                  className="bg-white rounded-xl border border-amber-200 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        +91 {req.phone}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        {req.clientName}
                      </span>
                      {req.clientId && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
                          {req.clientId}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Requested {formatCallTime(req.createdAt)} · Expires {formatCallTime(req.expiresAt)}
                      {req.delivery === 'sms' ? ' · Sent via SMS' : ' · Ready for WhatsApp'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="px-3 py-1 rounded-lg bg-[#0F3D8A] text-white font-mono text-base font-extrabold tracking-[0.18em]">
                      {req.otp}
                    </span>

                    <button
                      type="button"
                      onClick={() => void handleCopyOtp(req.phone, req.otp)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      {copiedOtpPhone === req.phone ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedOtpPhone === req.phone ? 'Copied' : 'Copy'}</span>
                    </button>

                    <a
                      href={`https://wa.me/91${req.phone}?text=${encodeURIComponent(otpMsg)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Send OTP on WhatsApp</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Client ID Form */}
      <form onSubmit={handleSubmit} className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <UserPlus className="w-3.5 h-3.5 text-[#155EEF]" />
          <span>Create Client Login ID</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-3">
            <label htmlFor="admin-client-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Client Name
            </label>
            <input
              id="admin-client-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amit Verma"
              className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="admin-client-phone" className="block text-xs font-semibold text-slate-700 mb-1">
              Mobile Number
            </label>
            <input
              id="admin-client-phone"
              type="tel"
              inputMode="numeric"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="w-full min-h-[38px] px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="admin-client-email" className="block text-xs font-semibold text-slate-700 mb-1">
              Email (Optional)
            </label>
            <input
              id="admin-client-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="admin-client-id" className="block text-xs font-semibold text-slate-700 mb-1">
              Client ID (Opt)
            </label>
            <input
              id="admin-client-id"
              type="text"
              value={customClientId}
              onChange={(e) => setCustomClientId(e.target.value.toUpperCase())}
              placeholder="Auto"
              className="w-full min-h-[38px] px-3 py-1.5 text-sm font-mono uppercase bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              {submitting ? 'Adding...' : 'Add Client'}
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="text-xs font-medium text-emerald-700">
            {success}
          </div>
        )}
      </form>

      {/* Registered Clients List */}
      {clients.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500">
          No clients added yet. Create a Client ID above or share the WhatsApp app link so clients can log in with Mobile Number &amp; OTP.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {clients.map((client) => {
            const inviteUrl = buildClientInviteLink(publicOrigin, { clientId: client.clientId });
            const shareMsg = `BRAHMASTRA Live Trade Calls App\nClient ID: ${client.clientId}\nMobile: ${client.phone}\nOpen & Login with OTP: ${inviteUrl}`;
            return (
              <div
                key={client.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-xs font-bold text-slate-900">
                      {client.clientId}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{client.name}</span>
                    <span
                      className={`text-[11px] font-semibold ${
                        client.active ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {client.active ? 'Active' : 'Blocked'}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500 truncate">
                    Mobile: {client.phone}{client.email ? ` · ${client.email}` : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyInvite(client)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    {copiedId === client.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === client.id ? 'Copied' : 'Invite'}</span>
                  </button>

                  <a
                    href={`https://wa.me/91${client.phone}?text=${encodeURIComponent(shareMsg)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(`BRAHMASTRA Client ID: ${client.clientId} | Open & Login with Mobile OTP:`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Telegram</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onToggleClientActive(client.id, !client.active)}
                    aria-label={client.active ? `Block ${client.clientId}` : `Activate ${client.clientId}`}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    {client.active ? (
                      <>
                        <UserX className="w-3.5 h-3.5 text-rose-600" />
                        <span>Block</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Activate</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteClient(client.id)}
                    aria-label={`Delete client ${client.clientId}`}
                    className="min-h-[32px] p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
