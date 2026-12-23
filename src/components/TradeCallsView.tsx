import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  FolderPlus,
  Info,
  Layers,
  LogOut,
  Megaphone,
  MessageSquarePlus,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  AuthSession,
  CallBlock,
  ClientAccount,
  ClientPresenceSnapshot,
  TradeCall,
  TradeCallAction,
  TradeCallKind,
  TradeCallSegment,
  TradeCallStatus,
} from '../types/market';
import { formatINR, formatSignedChange } from '../utils/marketLogic';
import {
  buildClientAppLink,
  computeCallOutcomePct,
  computeTradeRecordStats,
  filterTradeCalls,
  formatCallTime,
  validateTradeCallDraft,
} from '../utils/tradeCallLogic';
import { AdminClientManager } from './AdminClientManager';
import { ClientLoginPanel } from './ClientLoginPanel';
import { ClientDownloadLinkBar, ClientMobileInstallBanner } from './PWAInstallControls';

const ALL_CLIENTS_TARGET = '__all_clients__';

interface TradeCallsViewProps {
  blocks: CallBlock[];
  calls: TradeCall[];
  loading: boolean;
  selectedBlockId: string;
  onSelectBlock: (blockId: string) => void;
  highlightInstallPrompt?: boolean;
  publicOrigin: string;
  isDevPreview?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotifications: () => void;
  authSession: AuthSession | null;
  initialClientId?: string;
  onAuthenticated: (session: AuthSession, meta?: { isNewClient?: boolean }) => void;
  onLogout: () => void;
  clients: ClientAccount[];
  clientPresence?: ClientPresenceSnapshot;
  onCreateClient: (payload: {
    name: string;
    phone: string;
    email?: string;
    clientId?: string;
  }) => Promise<{ ok: boolean; client?: ClientAccount; error?: string }>;
  onToggleClientActive: (id: string, active: boolean) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
  onCreateBlock: (payload: { name: string; description: string }) => Promise<{ ok: boolean; block?: CallBlock; error?: string }>;
  onDeleteBlock: (id: string) => Promise<void>;
  onCreateCall: (payload: {
    blockId: string;
    broadcastToAll?: boolean;
    kind?: TradeCallKind;
    symbol: string;
    segment: TradeCallSegment;
    action: TradeCallAction;
    entryPrice: number;
    targetPrice: number;
    stopLoss: number;
    message: string;
    advisorName: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    call?: TradeCall;
    onlineClientsCount?: number;
    totalActiveClients?: number;
  }>;
  onUpdateCallStatus: (id: string, status: TradeCallStatus) => Promise<void>;
  onDeleteCall: (id: string) => Promise<void>;
}

const QUICK_PRESETS: {
  label: string;
  blockId: string;
  symbol: string;
  segment: TradeCallSegment;
  action: TradeCallAction;
  entry: string;
  target: string;
  sl: string;
  msg: string;
}[] = [
  {
    label: 'NIFTY 26000 CE',
    blockId: 'nifty-fno',
    symbol: 'NIFTY 26000 CE',
    segment: 'F&O',
    action: 'BUY',
    entry: '145',
    target: '195',
    sl: '115',
    msg: 'Breakout above 25,950 spot resistance; trail SL to cost above 170.',
  },
  {
    label: 'RELIANCE',
    blockId: 'swing-positional',
    symbol: 'RELIANCE',
    segment: 'Cash',
    action: 'BUY',
    entry: '1385',
    target: '1445',
    sl: '1355',
    msg: 'Strong accumulation near 20-EMA with rising delivery volume.',
  },
  {
    label: 'TCS',
    blockId: 'intraday-cash',
    symbol: 'TCS',
    segment: 'Intraday',
    action: 'BUY',
    entry: '4285',
    target: '4360',
    sl: '4245',
    msg: 'IT index leadership; momentum buy above VWAP.',
  },
  {
    label: 'TATAMOTORS',
    blockId: 'intraday-cash',
    symbol: 'TATAMOTORS',
    segment: 'Intraday',
    action: 'SELL',
    entry: '815',
    target: '790',
    sl: '828',
    msg: 'Below intraday support on elevated selling volume.',
  },
];

export const TradeCallsView: React.FC<TradeCallsViewProps> = ({
  blocks,
  calls,
  loading,
  selectedBlockId,
  onSelectBlock,
  highlightInstallPrompt = false,
  publicOrigin,
  isDevPreview = false,
  soundEnabled,
  onToggleSound,
  notificationPermission,
  onRequestNotifications,
  authSession,
  initialClientId = '',
  onAuthenticated,
  onLogout,
  clients,
  clientPresence,
  onCreateClient,
  onToggleClientActive,
  onDeleteClient,
  onCreateBlock,
  onDeleteBlock,
  onCreateCall,
  onUpdateCallStatus,
  onDeleteCall,
}) => {
  const [roleView, setRoleView] = useState<'client' | 'admin'>(() =>
    authSession?.role === 'admin' ? 'admin' : 'client',
  );
  const isAdminAuthenticated = authSession?.role === 'admin';
  const canViewPrivateFeed = Boolean(authSession);

  useEffect(() => {
    if (authSession?.role === 'admin') {
      setRoleView('admin');
    } else if (authSession?.role === 'client') {
      setRoleView('client');
    }
  }, [authSession?.role]);
  const [kindFilter, setKindFilter] = useState<'all' | TradeCallKind>('all');
  const [statusFilter, setStatusFilter] = useState<'All' | TradeCallStatus>('All');
  const [search, setSearch] = useState('');
  const [copiedCallId, setCopiedCallId] = useState<string | null>(null);

  const handleCopyCall = async (call: TradeCall) => {
    const isInfo = (call.kind ?? 'call') === 'info' || call.status === 'Info';
    const text = isInfo
      ? `BRAHMASTRA INFO · ${call.symbol}\n${call.message}`
      : `BRAHMASTRA ${call.action} CALL: ${call.symbol} (${call.segment})\nEntry: ${formatINR(call.entryPrice)} | Target: ${formatINR(call.targetPrice)} | SL: ${formatINR(call.stopLoss)}${call.message ? `\nNote: ${call.message}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCallId(call.id);
      window.setTimeout(() => setCopiedCallId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  // Admin Quick Message & Info Bar state (defaults to ALL active clients)
  const [quickTitle, setQuickTitle] = useState('');
  const [quickMessage, setQuickMessage] = useState('');
  const [quickBlockId, setQuickBlockId] = useState<string>(ALL_CLIENTS_TARGET);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickSuccess, setQuickSuccess] = useState<string | null>(null);
  const [sendingQuick, setSendingQuick] = useState(false);
  const [expandedDeliveryCallId, setExpandedDeliveryCallId] = useState<string | null>(null);

  // Admin new block state
  const [showNewBlockForm, setShowNewBlockForm] = useState(false);
  const [newBlockName, setNewBlockName] = useState('');
  const [newBlockDesc, setNewBlockDesc] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [creatingBlock, setCreatingBlock] = useState(false);

  // Admin send structured trade call form state
  const [targetBlockId, setTargetBlockId] = useState<string>(() =>
    selectedBlockId !== 'all' ? selectedBlockId : blocks[0]?.id ?? 'nifty-fno',
  );
  const [callBroadcastAll, setCallBroadcastAll] = useState(false);
  const [symbol, setSymbol] = useState('');
  const [segment, setSegment] = useState<TradeCallSegment>('Intraday');
  const [action, setAction] = useState<TradeCallAction>('BUY');
  const [entryPrice, setEntryPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [message, setMessage] = useState('');
  const [advisorName, setAdvisorName] = useState('Brahmastra Admin');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeClientsTotal =
    clientPresence?.totalActiveClients ?? clients.filter((c) => c.active).length;
  const onlineClientsNow = clientPresence?.onlineCount ?? 0;

  useEffect(() => {
    if (selectedBlockId !== 'all' && blocks.some((b) => b.id === selectedBlockId)) {
      setTargetBlockId(selectedBlockId);
    } else if (!blocks.some((b) => b.id === targetBlockId) && blocks[0]) {
      setTargetBlockId(blocks[0].id);
    }
    if (
      quickBlockId !== ALL_CLIENTS_TARGET &&
      !blocks.some((b) => b.id === quickBlockId)
    ) {
      setQuickBlockId(ALL_CLIENTS_TARGET);
    }
  }, [selectedBlockId, blocks, targetBlockId, quickBlockId]);

  const scopedCalls = useMemo(
    () =>
      selectedBlockId === 'all'
        ? calls
        : calls.filter((c) => c.broadcastToAll || c.blockId === selectedBlockId),
    [calls, selectedBlockId],
  );

  const stats = useMemo(() => computeTradeRecordStats(scopedCalls), [scopedCalls]);

  const filteredCalls = useMemo(
    () =>
      filterTradeCalls(calls, {
        status: statusFilter,
        search,
        blockId: selectedBlockId,
        kind: kindFilter,
      }),
    [calls, statusFilter, search, selectedBlockId, kindFilter],
  );

  const selectedBlockObj = useMemo(
    () => blocks.find((b) => b.id === selectedBlockId) ?? null,
    [blocks, selectedBlockId],
  );

  const shareUrl = useMemo(
    () =>
      buildClientAppLink(publicOrigin, {
        blockId: selectedBlockId !== 'all' ? selectedBlockId : undefined,
        installPrompt: true,
      }),
    [publicOrigin, selectedBlockId],
  );

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    if (blocks.some((b) => b.id === preset.blockId)) {
      setTargetBlockId(preset.blockId);
    }
    setSymbol(preset.symbol);
    setSegment(preset.segment);
    setAction(preset.action);
    setEntryPrice(preset.entry);
    setTargetPrice(preset.target);
    setStopLoss(preset.sl);
    setMessage(preset.msg);
    setFormError(null);
    setFormSuccess(null);
  };

  const handleSendQuickInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    setQuickSuccess(null);

    const isAllClients = quickBlockId === ALL_CLIENTS_TARGET;
    const chosenBlock = isAllClients
      ? blocks.find((b) => b.id === 'client-inbox') ?? blocks[0]
      : blocks.find((b) => b.id === quickBlockId) ?? blocks[0];
    const validated = validateTradeCallDraft({
      kind: 'info',
      blockId: chosenBlock?.id,
      blockName: isAllClients ? 'All Clients Broadcast' : chosenBlock?.name,
      broadcastToAll: isAllClients,
      symbol: quickTitle || 'MARKET UPDATE',
      segment: 'Cash',
      action: 'BUY',
      entryPrice: 0,
      targetPrice: 0,
      stopLoss: 0,
      message: quickMessage,
      advisorName,
    });

    if (!validated.valid) {
      setQuickError(validated.error);
      return;
    }

    setSendingQuick(true);
    const result = await onCreateCall({
      blockId: chosenBlock?.id ?? 'client-inbox',
      broadcastToAll: isAllClients,
      kind: 'info',
      symbol: validated.data.symbol,
      segment: 'Cash',
      action: 'BUY',
      entryPrice: 0,
      targetPrice: 0,
      stopLoss: 0,
      message: validated.data.message,
      advisorName: validated.data.advisorName ?? 'Brahmastra Admin',
    });
    setSendingQuick(false);

    if (!result.ok) {
      setQuickError(result.error ?? 'Could not broadcast message.');
      return;
    }

    const total = result.totalActiveClients ?? activeClientsTotal;
    const online = result.onlineClientsCount ?? onlineClientsNow;
    if (isAllClients) {
      setQuickSuccess(
        total > 0
          ? `Sent "${validated.data.symbol}" to ALL ${total} active clients (${online} online now · offline clients receive automatically on open).`
          : `Broadcast "${validated.data.symbol}" saved — it will deliver automatically to every client as soon as they sign in.`,
      );
    } else {
      setQuickSuccess(
        `Broadcasted "${validated.data.symbol}" to clients in "${chosenBlock?.name ?? 'Inbox'}" (${online} online).`,
      );
    }
    setQuickTitle('');
    setQuickMessage('');
  };

  const handleCreateNewBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlockError(null);
    const trimmed = newBlockName.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setBlockError('Block name must be 2–40 characters.');
      return;
    }
    setCreatingBlock(true);
    const res = await onCreateBlock({
      name: trimmed,
      description: newBlockDesc.trim(),
    });
    setCreatingBlock(false);
    if (!res.ok) {
      setBlockError(res.error ?? 'Could not create block.');
      return;
    }
    setNewBlockName('');
    setNewBlockDesc('');
    setShowNewBlockForm(false);
    if (res.block) {
      onSelectBlock(res.block.id);
      setTargetBlockId(res.block.id);
      setQuickBlockId(res.block.id);
    }
  };

  const handleSendCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const chosenBlock = blocks.find((b) => b.id === targetBlockId) ?? blocks[0];
    const validated = validateTradeCallDraft({
      kind: 'call',
      blockId: chosenBlock?.id,
      blockName: chosenBlock?.name,
      symbol,
      segment,
      action,
      entryPrice: Number(entryPrice),
      targetPrice: Number(targetPrice),
      stopLoss: Number(stopLoss),
      message,
      advisorName,
    });

    if (!validated.valid) {
      setFormError(validated.error);
      return;
    }

    setSubmitting(true);
    const result = await onCreateCall({
      blockId: chosenBlock?.id ?? targetBlockId,
      broadcastToAll: callBroadcastAll,
      kind: 'call',
      symbol: validated.data.symbol,
      segment: validated.data.segment,
      action: validated.data.action,
      entryPrice: validated.data.entryPrice,
      targetPrice: validated.data.targetPrice,
      stopLoss: validated.data.stopLoss,
      message: validated.data.message,
      advisorName: validated.data.advisorName ?? 'Brahmastra Admin',
    });
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? 'Could not send trade call.');
      return;
    }

    const total = result.totalActiveClients ?? activeClientsTotal;
    const online = result.onlineClientsCount ?? onlineClientsNow;
    setFormSuccess(
      callBroadcastAll
        ? `Sent ${validated.data.action} call for ${validated.data.symbol} to ALL ${total} active clients (${online} online now).`
        : `Sent ${validated.data.action} call for ${validated.data.symbol} in "${chosenBlock?.name ?? 'Block'}" to clients.`,
    );
    setSymbol('');
    setEntryPrice('');
    setTargetPrice('');
    setStopLoss('');
    setMessage('');
  };

  return (
    <div className="space-y-5">
      {/* Header + Role Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {authSession?.role === 'client' ? 'Live Trade Calls & Updates' : 'Trade Call Blocks & Live Record'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {authSession?.role === 'client'
              ? 'Real-time trade calls and market updates delivered directly to your account.'
              : 'Send live trade calls or instant market updates from Admin Desk directly to client blocks.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {authSession?.role !== 'client' && (
            <div
              className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl"
              role="tablist"
              aria-label="Trade calls view mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleView === 'client'}
                onClick={() => setRoleView('client')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  roleView === 'client'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Client Feed
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleView === 'admin'}
                onClick={() => setRoleView('admin')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  roleView === 'admin'
                    ? 'bg-[#0F3D8A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Desk</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute call alert sound' : 'Enable call alert sound'}
            title={soundEnabled ? 'Alert Sound On' : 'Alert Sound Muted'}
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 text-xs font-medium"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#155EEF]" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            <span className="hidden md:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
        </div>
      </div>

      {/* Signed-In Client / Admin Session Status Bar */}
      {authSession && (
        <div className="bg-white rounded-2xl border border-emerald-200/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              {authSession.role === 'admin' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )}
            </div>
            <div>
              <div className="font-bold text-slate-900">
                {authSession.role === 'admin'
                  ? 'Admin Desk Authenticated'
                  : `Client ID: ${authSession.clientId} · ${authSession.name}`}
              </div>
              <div className="text-xs text-slate-500">
                {authSession.role === 'admin'
                  ? 'Full broadcast & Client ID management unlocked'
                  : `Mobile: ${authSession.phone}${authSession.email ? ` · ${authSession.email}` : ''} · Live Trade Calls active`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      )}

      {/* Automatic Mobile App Download Banner when unauthenticated client opens shared link */}
      {roleView === 'client' && !authSession && (
        <ClientMobileInstallBanner visible />
      )}

      {/* Share Client App Link bar is strictly Admin-only */}
      {isAdminAuthenticated && (
        <ClientDownloadLinkBar
          shareUrl={shareUrl}
          selectedBlockName={selectedBlockObj?.name ?? null}
          highlightInstall={highlightInstallPrompt}
          isDevPreview={isDevPreview}
        />
      )}

      {/* Gate Client Feed when unauthenticated */}
      {roleView === 'client' && !canViewPrivateFeed && (
        <ClientLoginPanel
          initialClientId={initialClientId}
          defaultTab="login"
          onAuthenticated={onAuthenticated}
        />
      )}

      {/* Gate Admin Desk when Admin password is not verified */}
      {roleView === 'admin' && !isAdminAuthenticated && (
        <ClientLoginPanel
          initialClientId={initialClientId}
          defaultTab="admin"
          onAuthenticated={onAuthenticated}
        />
      )}

      {/* Admin Quick Message & Market Information Bar */}
      {roleView === 'admin' && isAdminAuthenticated && (
        <section
          aria-label="Admin Quick Message Bar"
          className="bg-white rounded-2xl border border-blue-200/90 shadow-xs p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[#155EEF]" />
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Admin Broadcast Message &amp; Info Bar
              </h3>
            </div>
            <span className="text-xs font-semibold font-mono tabular-nums text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
              {onlineClientsNow} / {activeClientsTotal} Clients Online
            </span>
          </div>

          <form onSubmit={handleSendQuickInfo} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-3">
                <label htmlFor="quick-block" className="sr-only">
                  Broadcast Target
                </label>
                <select
                  id="quick-block"
                  value={quickBlockId}
                  onChange={(e) => setQuickBlockId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                >
                  <option value={ALL_CLIENTS_TARGET}>All Clients (Broadcast to All)</option>
                  {blocks.map((block) => (
                    <option key={block.id} value={block.id}>
                      {block.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="quick-title" className="sr-only">
                  Headline or Stock Tag
                </label>
                <input
                  id="quick-title"
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Headline (e.g. NIFTY ALERT)"
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="admin-quick-message" className="sr-only">
                  Type message or call information for clients
                </label>
                <input
                  id="admin-quick-message"
                  type="text"
                  value={quickMessage}
                  onChange={(e) => setQuickMessage(e.target.value)}
                  placeholder="Type message to send to ALL clients..."
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={sendingQuick}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingQuick ? 'Sending...' : 'Send to All'}</span>
                </button>
              </div>
            </div>

            {quickError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {quickError}
              </div>
            )}
            {quickSuccess && (
              <div role="status" className="text-xs font-medium text-emerald-700">
                {quickSuccess}
              </div>
            )}
          </form>
        </section>
      )}

      {/* Protected Trade Calls, Blocks, Stats & Admin Client Roster */}
      {((roleView === 'client' && canViewPrivateFeed) ||
        (roleView === 'admin' && isAdminAuthenticated)) && (
        <>
          {/* Browser Push Notification Permission Prompt (Client Feed) */}
          {roleView === 'client' && notificationPermission === 'default' && (
            <div className="bg-white rounded-2xl border border-blue-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#155EEF] flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Get Instant Client Call Notifications
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Allow browser alerts so you receive immediate pop-up notifications whenever a new trade call or update arrives.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestNotifications}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Enable Alerts
              </button>
            </div>
          )}

          {/* Call Blocks Section */}
          <section className="space-y-3" aria-label="Call Blocks">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0F3D8A]" />
                <h3 className="text-sm font-bold text-slate-900">Call &amp; Info Blocks</h3>
                <span className="text-xs text-slate-500">
                  ({blocks.length} active channels)
                </span>
              </div>

              {roleView === 'admin' && isAdminAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNewBlockForm((prev) => !prev);
                    setBlockError(null);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0F3D8A] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showNewBlockForm ? 'Cancel' : 'New Block'}</span>
                </button>
              )}
            </div>

            {/* Admin New Block Inline Creator */}
            {roleView === 'admin' && isAdminAuthenticated && showNewBlockForm && (
              <form
                onSubmit={handleCreateNewBlock}
                className="bg-white rounded-2xl border border-blue-200 p-4 space-y-3"
              >
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <FolderPlus className="w-4 h-4 text-[#155EEF]" />
              <span>Create New Call Block</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label htmlFor="new-block-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Block Name
                </label>
                <input
                  id="new-block-name"
                  type="text"
                  value={newBlockName}
                  onChange={(e) => setNewBlockName(e.target.value)}
                  placeholder="e.g. BankNifty Scalping"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
              <div>
                <label htmlFor="new-block-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <input
                  id="new-block-desc"
                  type="text"
                  value={newBlockDesc}
                  onChange={(e) => setNewBlockDesc(e.target.value)}
                  placeholder="Short description for clients"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
              <button
                type="submit"
                disabled={creatingBlock}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {creatingBlock ? 'Creating...' : 'Create Block'}
              </button>
            </div>
            {blockError && (
              <div role="alert" className="text-xs font-medium text-rose-700">
                {blockError}
              </div>
            )}
          </form>
        )}

        {/* Interactive Block Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onSelectBlock('all')}
            className={`text-left rounded-2xl border p-4 transition-all ${
              selectedBlockId === 'all'
                ? 'bg-[#0F3D8A] text-white border-[#0F3D8A] shadow-sm'
                : 'bg-white text-slate-900 border-slate-200/90 hover:border-blue-300'
            }`}
          >
            <div className="text-xs font-semibold opacity-80">All Channels</div>
            <div className="text-sm font-bold mt-0.5">All Call &amp; Info Blocks</div>
            <div className="mt-3 flex items-baseline justify-between text-xs font-mono tabular-nums">
              <span>{calls.length} updates</span>
              <span className={selectedBlockId === 'all' ? 'text-amber-300 font-semibold' : 'text-[#155EEF] font-semibold'}>
                {calls.filter((c) => c.status === 'Active').length} active calls
              </span>
            </div>
          </button>

          {blocks.map((block) => {
            const blockCalls = calls.filter((c) => c.blockId === block.id);
            const activeCount = blockCalls.filter((c) => c.status === 'Active').length;
            const infoUpdates = blockCalls.filter((c) => c.kind === 'info').length;
            const isSelected = selectedBlockId === block.id;

            return (
              <div
                key={block.id}
                className={`relative rounded-2xl border p-4 transition-all ${
                  isSelected
                    ? 'bg-[#0F3D8A] text-white border-[#0F3D8A] shadow-sm'
                    : 'bg-white text-slate-900 border-slate-200/90 hover:border-blue-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectBlock(block.id);
                    setTargetBlockId(block.id);
                  }}
                  className="w-full text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold leading-snug pr-5">{block.name}</div>
                  </div>
                  <p
                    className={`text-xs mt-1 line-clamp-2 ${
                      isSelected ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {block.description}
                  </p>
                  <div className="mt-3 flex items-baseline justify-between text-xs font-mono tabular-nums">
                    <span>{blockCalls.length} items</span>
                    <span className={isSelected ? 'text-amber-300 font-semibold' : 'text-[#155EEF] font-semibold'}>
                      {activeCount > 0 ? `${activeCount} active` : `${infoUpdates} info`}
                    </span>
                  </div>
                </button>

                {roleView === 'admin' && isAdminAuthenticated && blocks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteBlock(block.id)}
                    aria-label={`Delete ${block.name} block`}
                    title={`Remove ${block.name}`}
                    className={`absolute top-3 right-3 p-1 rounded-lg transition-colors ${
                      isSelected
                        ? 'text-blue-200 hover:text-white hover:bg-white/10'
                        : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Trade Record Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">
            {selectedBlockObj ? `${selectedBlockObj.name} Calls` : 'Total Calls Sent'}
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.totalCalls}
          </div>
          {stats.infoCount > 0 && (
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              + {stats.infoCount} info updates
            </div>
          )}
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">Active Calls</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#155EEF] mt-1">
            {stats.activeCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">Targets Hit / SL Hit</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            <span className="text-emerald-600">{stats.targetHitCount}</span>
            <span className="text-slate-400 mx-1">/</span>
            <span className="text-rose-600">{stats.slHitCount}</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4">
          <div className="text-xs text-slate-500">Call Accuracy</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {stats.accuracyPct !== null ? `${stats.accuracyPct}%` : '—'}
          </div>
        </div>
      </div>

      {/* Admin Desk: Structured Trade Call Form */}
      {roleView === 'admin' && isAdminAuthenticated && (
        <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#0F3D8A]" />
              <h3 className="text-base font-bold text-slate-900">Admin: Send Tracked Trade Call</h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 mr-1">Quick Fill:</span>
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSendCall} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="call-block" className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Block
                </label>
                <select
                  id="call-block"
                  value={targetBlockId}
                  onChange={(e) => setTargetBlockId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                >
                  {blocks.map((block) => (
                    <option key={block.id} value={block.id}>
                      {block.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="call-symbol" className="block text-xs font-semibold text-slate-700 mb-1">
                  Symbol / Strike
                </label>
                <input
                  id="call-symbol"
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="e.g. NIFTY 26000 CE"
                  className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>

              <div>
                <label htmlFor="call-segment" className="block text-xs font-semibold text-slate-700 mb-1">
                  Segment
                </label>
                <select
                  id="call-segment"
                  value={segment}
                  onChange={(e) => setSegment(e.target.value as TradeCallSegment)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                >
                  <option value="Intraday">Intraday</option>
                  <option value="F&O">F&amp;O</option>
                  <option value="Cash">Cash</option>
                  <option value="Positional">Positional</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1">Action</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setAction('BUY')}
                    className={`min-h-[34px] rounded-lg text-xs font-bold transition-colors ${
                      action === 'BUY'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    BUY
                  </button>
                  <button
                    type="button"
                    onClick={() => setAction('SELL')}
                    className={`min-h-[34px] rounded-lg text-xs font-bold transition-colors ${
                      action === 'SELL'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    SELL
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="call-advisor" className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Name
                </label>
                <input
                  id="call-advisor"
                  type="text"
                  value={advisorName}
                  onChange={(e) => setAdvisorName(e.target.value)}
                  placeholder="Brahmastra Admin"
                  className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="call-entry" className="block text-xs font-semibold text-slate-700 mb-1">
                  Entry Price (₹)
                </label>
                <input
                  id="call-entry"
                  type="number"
                  step="0.05"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  placeholder="4500.00"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
              <div>
                <label htmlFor="call-target" className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Price (₹)
                </label>
                <input
                  id="call-target"
                  type="number"
                  step="0.05"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="4720.00"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
              <div>
                <label htmlFor="call-sl" className="block text-xs font-semibold text-slate-700 mb-1">
                  Stop Loss (₹)
                </label>
                <input
                  id="call-sl"
                  type="number"
                  step="0.05"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  placeholder="4380.00"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label htmlFor="call-message" className="block text-xs font-semibold text-slate-700 mb-1">
                  Call Message / Note for Clients
                </label>
                <input
                  id="call-message"
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="e.g. Breakout above VWAP, maintain strict SL and trail above Target 1"
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Sending...' : 'Send Call'}</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={callBroadcastAll}
                onChange={(e) => setCallBroadcastAll(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0F3D8A] focus:ring-[#155EEF]"
              />
              <span>Also broadcast this trade call to ALL {activeClientsTotal} active clients</span>
            </label>

            {formError && (
              <div
                role="alert"
                className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
              >
                {formError}
              </div>
            )}
            {formSuccess && (
              <div
                role="status"
                className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5"
              >
                {formSuccess}
              </div>
            )}
          </form>
        </section>
      )}

      {/* Admin Desk: Client Login IDs Manager */}
      {roleView === 'admin' && isAdminAuthenticated && (
        <AdminClientManager
          clients={clients}
          publicOrigin={publicOrigin}
          onCreateClient={onCreateClient}
          onToggleClientActive={onToggleClientActive}
          onDeleteClient={onDeleteClient}
        />
      )}

      {/* Client Received Calls & Info Block Feed */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {([
                { id: 'all', label: 'All Feed' },
                { id: 'call', label: 'Calls' },
                { id: 'info', label: 'Info' },
              ] as const).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setKindFilter(k.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    kindFilter === k.id
                      ? 'bg-[#0F3D8A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(['All', 'Active', 'Target Hit', 'SL Hit', 'Closed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search call, block, or note..."
              aria-label="Search trade calls"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#155EEF]"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading trade calls...</div>
        ) : filteredCalls.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm text-slate-500">No calls or information updates match this filter.</p>
            {roleView === 'client' && isAdminAuthenticated && (
              <button
                type="button"
                onClick={() => setRoleView('admin')}
                className="text-xs font-semibold text-[#155EEF] hover:underline"
              >
                Switch to Admin Desk to send a call or message
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredCalls.map((call) => {
              const isInfo = (call.kind ?? 'call') === 'info' || call.status === 'Info';
              const isBuy = call.action === 'BUY';
              const outcomePct = computeCallOutcomePct(call);

              return (
                <article key={call.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {isInfo ? (
                          <span className="font-bold inline-flex items-center gap-1 text-[#155EEF]">
                            <Info className="w-3.5 h-3.5" />
                            <span>INFO</span>
                          </span>
                        ) : (
                          <span
                            className={`font-bold inline-flex items-center gap-1 ${
                              isBuy ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {isBuy ? (
                              <TrendingUp className="w-3.5 h-3.5" />
                            ) : (
                              <TrendingDown className="w-3.5 h-3.5" />
                            )}
                            <span>{call.action}</span>
                          </span>
                        )}
                        {call.broadcastToAll && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-700">
                              {isAdminAuthenticated ? 'All Clients' : 'Broadcast'}
                            </span>
                          </>
                        )}
                        {call.blockName && !call.broadcastToAll && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#0F3D8A]">{call.blockName}</span>
                          </>
                        )}
                        {!isInfo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">{call.segment}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          {!isAdminAuthenticated && call.advisorName === 'Brahmastra Admin'
                            ? 'Brahmastra Desk'
                            : call.advisorName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatCallTime(call.createdAt)}</span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">{call.symbol}</h3>
                      {call.message && (
                        <p className="text-sm text-slate-600 leading-relaxed">{call.message}</p>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      {!isInfo && (
                        <>
                          <span
                            className={`text-xs font-bold ${
                              call.status === 'Active'
                                ? 'text-[#155EEF]'
                                : call.status === 'Target Hit'
                                  ? 'text-emerald-700'
                                  : call.status === 'SL Hit'
                                    ? 'text-rose-700'
                                    : 'text-slate-600'
                            }`}
                          >
                            Status: {call.status}
                          </span>
                          {outcomePct !== null && (
                            <span
                              className={`text-sm font-bold font-mono tabular-nums ${
                                outcomePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {formatSignedChange(outcomePct)}%
                            </span>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyCall(call)}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        {copiedCallId === call.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>
                          {copiedCallId === call.id ? 'Copied' : isInfo ? 'Copy Message' : 'Copy Call'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Price Levels (Trade Calls only) */}
                  {!isInfo && (
                    <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-100 rounded-xl p-3 font-mono tabular-nums text-xs sm:text-sm">
                      <div>
                        <div className="text-slate-500 font-sans text-xs">Entry</div>
                        <div className="font-bold text-slate-900 mt-0.5 text-sm sm:text-base">{formatINR(call.entryPrice)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 font-sans text-xs">Target</div>
                        <div className="font-bold text-emerald-700 mt-0.5 text-sm sm:text-base">{formatINR(call.targetPrice)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 font-sans text-xs">Stop Loss</div>
                        <div className="font-bold text-rose-700 mt-0.5 text-sm sm:text-base">{formatINR(call.stopLoss)}</div>
                      </div>
                    </div>
                  )}

                  {/* Admin Record Controls & Delivery Receipt */}
                  {roleView === 'admin' && isAdminAuthenticated && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDeliveryCallId((prev) =>
                                prev === call.id ? null : call.id,
                              )
                            }
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              Delivered: {call.deliveredClientIds?.length ?? 0}
                              {typeof call.targetClientCount === 'number'
                                ? `/${Math.max(call.targetClientCount, call.deliveredClientIds?.length ?? 0)}`
                                : ''}
                            </span>
                          </button>

                          {!isInfo && call.status !== 'Target Hit' && (
                            <button
                              type="button"
                              onClick={() => onUpdateCallStatus(call.id, 'Target Hit')}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Target Hit</span>
                            </button>
                          )}
                          {!isInfo && call.status !== 'SL Hit' && (
                            <button
                              type="button"
                              onClick={() => onUpdateCallStatus(call.id, 'SL Hit')}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>SL Hit</span>
                            </button>
                          )}
                          {!isInfo && call.status === 'Active' && (
                            <button
                              type="button"
                              onClick={() => onUpdateCallStatus(call.id, 'Closed')}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                            >
                              Close Call
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteCall(call.id)}
                          aria-label={`Delete ${call.symbol} item`}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 text-xs font-medium transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>

                      {expandedDeliveryCallId === call.id && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                          {call.deliveredClientIds && call.deliveredClientIds.length > 0 ? (
                            <span className="font-mono">
                              Delivered to: {call.deliveredClientIds.join(', ')}
                            </span>
                          ) : (
                            <span>Waiting for active clients to connect and acknowledge receipt.</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
        <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
          Educational market calls from BRAHMASTRA Desk. Always maintain your Stop Loss and manage position size according to your risk.
        </p>
      </section>
        </>
      )}
    </div>
  );
};
