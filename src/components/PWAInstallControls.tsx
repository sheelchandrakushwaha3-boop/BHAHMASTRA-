import React, { useState } from 'react';
import { Check, Copy, Download, Send, Share2, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  shareUrl: string;
  compact?: boolean;
  iconOnlyOnMobile?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  shareUrl,
  compact = false,
  iconOnlyOnMobile = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setGuideOpen(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Download or install BRAHMASTRA app"
        className={
          iconOnlyOnMobile
            ? 'min-h-[38px] min-w-[38px] sm:px-3 py-1.5 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap'
            : compact
              ? 'min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap'
              : 'min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className={iconOnlyOnMobile ? 'hidden sm:inline' : ''}>
          {compact ? 'Install App' : 'Download / Install App'}
        </span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Download and Install BRAHMASTRA App"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl overflow-hidden border border-amber-400/60 bg-[#07142B] shrink-0">
                  <img
                    src="/assets/aistudio/10_ba6263f1.jpeg"
                    alt="BRAHMASTRA"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Install BRAHMASTRA App
                  </h3>
                  <p className="text-xs text-slate-500">
                    One-tap mobile & desktop install for live trade call alerts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                <div className="font-bold text-slate-900">iPhone / iPad (Safari)</div>
                <p>1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</p>
                <p>2. Scroll down and select <strong>Add to Home Screen</strong>.</p>
                <p>3. Tap <strong>Add</strong> to open BRAHMASTRA like a native app.</p>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
                <div className="font-bold text-slate-900">Android Chrome & Desktop</div>
                <p>1. Open the client link in your phone or desktop Chrome/Edge browser.</p>
                <p>2. Tap the browser menu (<strong>⋮</strong>) and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                <p>3. Clients receive live call alerts and full Trade Record access.</p>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">Client App Download Link</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Client app download link"
                  className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Join BRAHMASTRA Live Trade Calls App — open & install on your phone: ${shareUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent('Join BRAHMASTRA Live Trade Calls App — open & install on your phone:')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Telegram</span>
                </a>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

interface ClientDownloadLinkBarProps {
  shareUrl: string;
  selectedBlockName: string | null;
  highlightInstall?: boolean;
}

export const ClientDownloadLinkBar: React.FC<ClientDownloadLinkBarProps> = ({
  shareUrl,
  selectedBlockName,
  highlightInstall = false,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section
      className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
        highlightInstall
          ? 'bg-[#07142B] text-white border-amber-400/60'
          : 'bg-white text-slate-900 border-slate-200/90'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            highlightInstall ? 'bg-amber-400/20 text-amber-300' : 'bg-blue-50 text-[#155EEF]'
          }`}
        >
          <Smartphone className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="text-sm font-bold">
            {selectedBlockName
              ? `Client App Link · ${selectedBlockName}`
              : 'Share Client App Link & Download'}
          </div>
          <p className={`text-xs leading-relaxed ${highlightInstall ? 'text-blue-100' : 'text-slate-500'}`}>
            Send this link to multiple clients so they can open and install BRAHMASTRA on Android, iPhone, or Desktop and receive instant call notifications.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <div
          className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 max-w-full ${
            highlightInstall
              ? 'bg-white/10 border-white/20 text-white'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <span className="text-xs font-mono truncate max-w-[190px] sm:max-w-[240px]">
            {shareUrl}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="px-2.5 py-1 rounded-lg bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>

        <a
          href={`https://wa.me/?text=${encodeURIComponent(`Join BRAHMASTRA Trade Calls App — open & install on your phone: ${shareUrl}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>WhatsApp</span>
        </a>

        <a
          href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent('Join BRAHMASTRA Trade Calls App — open & install on your phone:')}`}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Telegram</span>
        </a>

        <PWAInstallButton shareUrl={shareUrl} compact />
      </div>
    </section>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[72px] lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Showing cached view</span>
    </div>
  );
};
