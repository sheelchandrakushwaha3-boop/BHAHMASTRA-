import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Send,
  Share2,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  shareUrl?: string;
  compact?: boolean;
  iconOnlyOnMobile?: boolean;
  isDevPreview?: boolean;
  showShareControls?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  shareUrl = '',
  compact = false,
  iconOnlyOnMobile = false,
  isDevPreview = false,
  showShareControls = false,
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
                <p>1. Open this app in your phone or desktop Chrome/Edge browser.</p>
                <p>2. Tap the browser menu (<strong>⋮</strong>) and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                <p>3. Open BRAHMASTRA from your home screen for instant live call alerts.</p>
              </div>
            )}

            {showShareControls && shareUrl && (
              <>
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Client App Share &amp; Install Link</div>
                  {isDevPreview && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-950 flex items-start gap-2 leading-relaxed">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        Make sure the app is <strong>Published</strong> in AI Studio before sharing so clients can open this link directly on any phone without Google sign-in.
                      </span>
                    </div>
                  )}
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

                <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 text-[11px] text-slate-700 space-y-1.5 leading-relaxed">
                  <div className="font-bold text-[#0F3D8A]">Need an Android .APK file for WhatsApp/Telegram?</div>
                  <p>
                    Copy your live <strong>Published</strong> link above and paste it on <strong>PWABuilder</strong> to package BRAHMASTRA into an installable Android <code className="font-mono">.apk</code> file in 1 minute.
                  </p>
                  <a
                    href="https://www.pwabuilder.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 font-semibold text-[#155EEF] hover:underline"
                  >
                    <span>Copy Link &amp; Open PWABuilder (.APK Generator)</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {showShareControls && shareUrl ? (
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
              ) : (
                <div />
              )}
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
  isDevPreview?: boolean;
}

export const ClientDownloadLinkBar: React.FC<ClientDownloadLinkBarProps> = ({
  shareUrl,
  selectedBlockName,
  highlightInstall = false,
  isDevPreview = false,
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
              : 'Share Client App Link & Mobile Install'}
          </div>
          <p className={`text-xs leading-relaxed ${highlightInstall ? 'text-blue-100' : 'text-slate-500'}`}>
            Send this link to clients on WhatsApp or Telegram. On mobile, clients open it, install the app (or use <strong>Make .APK</strong>), and log in with <strong>Mobile Number + Email ID</strong> to read live Admin Calls.
            {isDevPreview ? ' Publish the app first so clients can open it without Google sign-in.' : ''}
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
          href={`https://wa.me/?text=${encodeURIComponent(`BRAHMASTRA Live Trade Calls App\nOpen link on mobile, install the app, and login with your Mobile Number & Email ID to get live Admin calls:\n${shareUrl}`)}`}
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

        <a
          href="https://www.pwabuilder.com/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleCopy}
          className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#155EEF]" />
          <span>Make .APK</span>
        </a>

        <PWAInstallButton shareUrl={shareUrl} compact isDevPreview={isDevPreview} showShareControls />
      </div>
    </section>
  );
};

interface ClientMobileInstallBannerProps {
  visible: boolean;
}

export const ClientMobileInstallBanner: React.FC<ClientMobileInstallBannerProps> = ({ visible }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  if (!visible || isInstalled || dismissed) {
    return null;
  }

  const handleInstallTap = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowSteps((prev) => !prev);
  };

  return (
    <section
      aria-label="Download mobile app"
      className="rounded-2xl bg-[#07142B] text-white border border-amber-400/60 p-4 sm:p-5 space-y-3 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl overflow-hidden border border-amber-400/60 bg-[#0A1E46] shrink-0">
            <img
              src="/assets/aistudio/10_ba6263f1.jpeg"
              alt="BRAHMASTRA"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold text-white">
              Download BRAHMASTRA Mobile App
            </div>
            <p className="text-xs text-blue-100 mt-0.5 leading-relaxed">
              Step 1: Install this app on your phone (if opened inside WhatsApp, tap <strong>⋮ → Open in Chrome</strong>). Step 2: Login below using your <strong>Mobile Number</strong> &amp; <strong>Email ID</strong>.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss mobile download prompt"
          className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleInstallTap}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isInstallable ? 'Install Mobile App Now' : 'Download / Install Mobile App'}</span>
        </button>
        {!isInstallable && (
          <span className="text-[11px] text-blue-200">
            {isIOS ? 'Tap Safari Share → Add to Home Screen' : 'Or tap Chrome menu (⋮) → Install app'}
          </span>
        )}
      </div>

      {showSteps && (
        <div className="rounded-xl bg-white/10 border border-white/15 p-3 text-xs text-blue-50 space-y-1 leading-relaxed">
          {isIOS ? (
            <>
              <div className="font-bold text-amber-300">iPhone / iPad Install Steps:</div>
              <p>1. Tap the <strong>Share</strong> icon at the bottom of Safari.</p>
              <p>2. Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</p>
              <p>3. Open the BRAHMASTRA icon from your home screen and login with Mobile Number + Email ID.</p>
            </>
          ) : (
            <>
              <div className="font-bold text-amber-300">Android Mobile Install Steps:</div>
              <p>1. If opened inside WhatsApp, tap <strong>⋮</strong> → <strong>Open in Chrome</strong>.</p>
              <p>2. Tap Chrome menu (<strong>⋮</strong>) → <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
              <p>3. Open BRAHMASTRA from your phone home screen and login with Mobile Number + Email ID.</p>
            </>
          )}
        </div>
      )}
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
