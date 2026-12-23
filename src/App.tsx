/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  IndianRupee,
  KeyRound,
  LayoutGrid,
  LineChart,
  LogOut,
  Megaphone,
  Menu as MenuIcon,
  PiggyBank,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { BrahmastraAiView } from './components/BrahmastraAiView';
import { ClientLoginPanel } from './components/ClientLoginPanel';
import { ExploreDetailView } from './components/ExploreDetailView';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { MarketOverview } from './components/MarketOverview';
import { MenuView } from './components/MenuView';
import { MutualFundsView } from './components/MutualFundsView';
import { MySpaceView } from './components/MySpaceView';
import { StockDetailModal } from './components/StockDetailModal';
import { TradeCallsView } from './components/TradeCallsView';
import { ClientMobileInstallBanner, OfflineIndicator, PWAInstallButton } from './components/PWAInstallControls';
import { FII_DII_HISTORY, INDICES_DATA, SECTORS_LIST, STOCKS_DATA } from './data/marketData';
import type {
  AuthSession,
  CallBlock,
  ClientAccount,
  ClientPresenceSnapshot,
  ExploreModuleId,
  LiveMarketSnapshot,
  MainTab,
  StockItem,
  TradeCall,
  TradeCallAction,
  TradeCallKind,
  TradeCallSegment,
  TradeCallStatus,
} from './types/market';
import { normalizeClientId } from './utils/authLogic';
import {
  formatCrores,
  formatINR,
  formatNumberIN,
  formatSignedChange,
  loadWatchlist,
  saveWatchlist,
  toggleWatchlistSymbol,
} from './utils/marketLogic';
import { buildClientAppLink, formatCallTime, mergeTradeCallEvent } from './utils/tradeCallLogic';

const NAV_ITEMS: { id: MainTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'market', label: 'Market', shortLabel: 'Market', icon: BarChart3 },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Scans', icon: LineChart },
  { id: 'calls', label: 'Trade Calls', shortLabel: 'Calls', icon: Megaphone },
  { id: 'ai', label: 'Brahmastra AI', shortLabel: 'AI', icon: Sparkles },
  { id: 'my_space', label: 'My Space', shortLabel: 'Watch', icon: UserCheck },
  { id: 'mf', label: 'Mutual Funds', shortLabel: 'MF', icon: PiggyBank },
  { id: 'menu', label: 'Menu', shortLabel: 'Menu', icon: LayoutGrid },
];

function playCallAlertTone(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.setValueAtTime(987.77, now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Browser autoplay policies can block audio prior to user gesture
  }
}

export default function App() {
  const initialParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialTabParam = initialParams?.get('tab');
  const validInitialTab: MainTab =
    initialTabParam === 'calls' ||
    initialTabParam === 'analytics' ||
    initialTabParam === 'ai' ||
    initialTabParam === 'my_space' ||
    initialTabParam === 'mf' ||
    initialTabParam === 'menu'
      ? initialTabParam
      : 'market';

  const [activeTab, setActiveTab] = useState<MainTab>(validInitialTab);
  const [activeExplore, setActiveExplore] = useState<ExploreModuleId | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>(() => loadWatchlist());
  const [selectedStock, setSelectedStock] = useState<StockItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);

  const [initialClientId] = useState<string>(() =>
    normalizeClientId(initialParams?.get('clientId') || ''),
  );

  // Auth & Client Access state (persisted across reloads via HttpOnly server session cookie)
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [clients, setClients] = useState<ClientAccount[]>([]);
  const [clientPresence, setClientPresence] = useState<ClientPresenceSnapshot>({
    onlineClientIds: [],
    onlineCount: 0,
    totalActiveClients: 0,
  });

  // Live Call Blocks, Trade Calls & Client Notifications state
  const [callBlocks, setCallBlocks] = useState<CallBlock[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState<string>(
    () => initialParams?.get('block')?.trim() || 'all',
  );
  const [highlightInstallPrompt] = useState<boolean>(
    () => initialParams?.get('install') === '1',
  );
  const [publicOrigin, setPublicOrigin] = useState<string>(() =>
    typeof window !== 'undefined'
      ? window.location.origin.replace('://ais-dev-', '://ais-pre-')
      : '',
  );
  const [isDevPreview, setIsDevPreview] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.location.origin.includes('ais-dev-') : false,
  );
  const [tradeCalls, setTradeCalls] = useState<TradeCall[]>([]);
  const [callsLoading, setCallsLoading] = useState(true);
  const [unreadCallsCount, setUnreadCallsCount] = useState(0);
  const [liveCallToast, setLiveCallToast] = useState<{ call: TradeCall; kind: 'new' | 'update' } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported',
  );

  // Live NSE/BSE + FII/DII Market Feed state
  const [liveMarket, setLiveMarket] = useState<LiveMarketSnapshot>(() => ({
    indices: INDICES_DATA,
    stocks: STOCKS_DATA,
    fiiDiiHistory: FII_DII_HISTORY,
    sectors: SECTORS_LIST,
    sourceSummary: 'Cached NSE Baseline',
    isLive: false,
    lastUpdated: new Date().toISOString(),
  }));
  const [refreshingMarket, setRefreshingMarket] = useState(false);

  const activeTabRef = useRef<MainTab>(activeTab);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const ackedCallIdsRef = useRef<Set<string>>(new Set());
  const sessionKeyRef = useRef<string | null>(null);

  const applyLiveMarketSnapshot = (snapshot: LiveMarketSnapshot | null | undefined) => {
    if (!snapshot || !Array.isArray(snapshot.indices) || !Array.isArray(snapshot.stocks)) return;
    setLiveMarket(snapshot);
    setSelectedStock((prev) =>
      prev ? snapshot.stocks.find((s) => s.symbol === prev.symbol) ?? prev : null,
    );
  };

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (activeTab === 'calls') {
      setUnreadCallsCount(0);
    }
  }, [activeTab]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    saveWatchlist(watchlist);
  }, [watchlist]);

  const clearClientAuthState = () => {
    setAuthSession(null);
    setTradeCalls([]);
    setClients([]);
    setClientPresence({ onlineClientIds: [], onlineCount: 0, totalActiveClients: 0 });
    ackedCallIdsRef.current.clear();
    setUnreadCallsCount(0);
    setLiveCallToast(null);
    setLoginNotice(null);
  };

  const handleLogout = () => {
    clearClientAuthState();
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'BRAHMASTRA' },
    }).catch(() => {
      // Ignore transient logout network errors
    });
  };

  const ackCallsBatch = async (ids: string[], token?: string) => {
    const freshIds = ids.filter((id) => id && !ackedCallIdsRef.current.has(id));
    if (freshIds.length === 0) return;
    for (const id of freshIds) {
      ackedCallIdsRef.current.add(id);
    }
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'BRAHMASTRA',
        'Content-Type': 'application/json',
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/calls/ack-batch', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ ids: freshIds.slice(0, 100) }),
      });
      if (!res.ok) {
        for (const id of freshIds) ackedCallIdsRef.current.delete(id);
      }
    } catch {
      for (const id of freshIds) ackedCallIdsRef.current.delete(id);
    }
  };

  const fetchProtectedData = async (session: AuthSession) => {
    setCallsLoading(true);
    try {
      const headers: Record<string, string> = { 'X-Requested-With': 'BRAHMASTRA' };
      if (session.token) headers.Authorization = `Bearer ${session.token}`;
      const [blocksRes, callsRes, clientsRes, presenceRes] = await Promise.all([
        fetch('/api/blocks', { credentials: 'same-origin', headers }),
        fetch('/api/calls', { credentials: 'same-origin', headers }),
        session.role === 'admin'
          ? fetch('/api/clients', { credentials: 'same-origin', headers })
          : Promise.resolve(null),
        session.role === 'admin'
          ? fetch('/api/clients/presence', { credentials: 'same-origin', headers })
          : Promise.resolve(null),
      ]);

      if (callsRes.status === 401) {
        clearClientAuthState();
        return;
      }

      if (blocksRes.ok) {
        const blocksData = (await blocksRes.json()) as { blocks?: CallBlock[] };
        if (Array.isArray(blocksData.blocks)) {
          setCallBlocks(blocksData.blocks);
        }
      }

      if (callsRes.ok) {
        const callsData = (await callsRes.json()) as { calls?: TradeCall[] };
        if (Array.isArray(callsData.calls)) {
          setTradeCalls(callsData.calls);
          if (session.role === 'client' && callsData.calls.length > 0) {
            void ackCallsBatch(
              callsData.calls.map((c) => c.id),
              session.token,
            );
          }
        }
      }

      if (clientsRes && clientsRes.ok) {
        const clientData = (await clientsRes.json()) as {
          clients?: ClientAccount[];
        };
        if (Array.isArray(clientData.clients)) setClients(clientData.clients);
      }

      if (presenceRes && presenceRes.ok) {
        const presenceData = (await presenceRes.json()) as {
          presence?: ClientPresenceSnapshot;
        };
        if (presenceData.presence) setClientPresence(presenceData.presence);
      }
    } catch {
      // Keep existing state if offline
    } finally {
      setCallsLoading(false);
    }
  };

  const handleAuthenticated = (session: AuthSession, meta?: { isNewClient?: boolean }) => {
    setAuthSession(session);
    setLoginModalOpen(false);
    if (meta?.isNewClient && session.clientId) {
      setLoginNotice(
        `Welcome ${session.name}! Your Client Login ID is ${session.clientId}.`,
      );
    } else {
      setLoginNotice(null);
    }
    void fetchProtectedData(session);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/auth/session', { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : { session: null }))
        .catch(() => ({ session: null })),
      fetch('/api/blocks', { credentials: 'same-origin' }).then((res) =>
        res.ok ? res.json() : { blocks: [] },
      ),
      fetch('/api/app-info').then((res) => (res.ok ? res.json() : { appUrl: null })),
      fetch('/api/market/live').then((res) => (res.ok ? res.json() : null)),
    ])
      .then(
        ([sessionData, blocksData, appInfo, marketData]: [
          { session?: AuthSession | null },
          { blocks?: CallBlock[] },
          { appUrl?: string | null; isDevPreview?: boolean },
          { snapshot?: LiveMarketSnapshot } | null,
        ]) => {
          if (!active) return;
          if (Array.isArray(blocksData.blocks)) {
            setCallBlocks(blocksData.blocks);
          }
          if (appInfo.appUrl) {
            setPublicOrigin(appInfo.appUrl);
          }
          if (typeof appInfo.isDevPreview === 'boolean') {
            setIsDevPreview(appInfo.isDevPreview);
          }
          if (marketData?.snapshot) {
            applyLiveMarketSnapshot(marketData.snapshot);
          }
          if (sessionData.session) {
            setAuthSession(sessionData.session);
            void fetchProtectedData(sessionData.session);
          } else {
            setCallsLoading(false);
          }
        },
      )
      .catch(() => {
        if (active) setCallsLoading(false);
      })
      .finally(() => {
        if (active) setSessionReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Public Live NSE/BSE + FII/DII SSE stream
  useEffect(() => {
    const marketStream = new EventSource('/api/market/stream');

    marketStream.addEventListener('market:snapshot', (event) => {
      try {
        const snapshot = JSON.parse((event as MessageEvent<string>).data) as LiveMarketSnapshot;
        applyLiveMarketSnapshot(snapshot);
      } catch {
        // Ignore malformed SSE payload
      }
    });

    return () => {
      marketStream.close();
    };
  }, []);

  // Authenticated Trade Call & Admin SSE stream (uses HttpOnly session cookie or Bearer header)
  const sessionKey = authSession ? `${authSession.role}:${authSession.clientId ?? 'admin'}` : null;
  useEffect(() => {
    if (sessionKeyRef.current !== sessionKey) {
      ackedCallIdsRef.current.clear();
      sessionKeyRef.current = sessionKey;
    }
    if (!sessionKey) return;
    const token = authSession?.token;
    const isClientRole = authSession?.role === 'client';

    let cancelled = false;
    let hasConnectedOnce = false;
    let reconnectTimer: number | null = null;
    const controller = new AbortController();

    const syncCallsAndAck = async () => {
      try {
        const headers: Record<string, string> = { 'X-Requested-With': 'BRAHMASTRA' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const callsRes = await fetch('/api/calls', {
          credentials: 'same-origin',
          headers,
          signal: controller.signal,
        });
        if (callsRes.status === 401) {
          clearClientAuthState();
          return;
        }
        if (callsRes.ok) {
          const data = (await callsRes.json()) as { calls?: TradeCall[] };
          if (Array.isArray(data.calls)) {
            const syncedCalls = data.calls;
            setTradeCalls((prev) => {
              let next = prev;
              for (const item of [...syncedCalls].reverse()) {
                next = mergeTradeCallEvent(next, item);
              }
              return next.sort(
                (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
              );
            });
            if (isClientRole && syncedCalls.length > 0) {
              void ackCallsBatch(
                syncedCalls.map((c) => c.id),
                token,
              );
            }
          }
        }
        if (!isClientRole) {
          const presenceRes = await fetch('/api/clients/presence', {
            credentials: 'same-origin',
            headers,
            signal: controller.signal,
          });
          if (presenceRes.ok) {
            const pData = (await presenceRes.json()) as { presence?: ClientPresenceSnapshot };
            if (pData.presence) setClientPresence(pData.presence);
          }
        }
      } catch {
        // Ignore offline/aborted sync attempts
      }
    };

    const notifyIncoming = (call: TradeCall, kind: 'new' | 'update') => {
      setLiveCallToast({ call, kind });
      if (activeTabRef.current !== 'calls') {
        setUnreadCallsCount((c) => c + 1);
      }
      if (soundEnabledRef.current) {
        playCallAlertTone();
      }
      if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
        try {
          const isInfo = call.kind === 'info';
          const title = isInfo
            ? `Brahmastra Info: ${call.symbol}`
            : kind === 'new'
              ? `New ${call.action} Call: ${call.symbol}`
              : `Call Update (${call.status}): ${call.symbol}`;
          const body = isInfo
            ? call.message.slice(0, 140)
            : `Entry ₹${call.entryPrice} · Target ₹${call.targetPrice} · SL ₹${call.stopLoss}`;
          new window.Notification(title, { body, tag: `brahmastra-call-${call.id}` });
        } catch {
          // Ignore environments disallowing direct Notification constructor
        }
      }
    };

    const handleSseEvent = (eventName: string, rawData: string) => {
      try {
        if (eventName === 'connected') {
          if (hasConnectedOnce) {
            void syncCallsAndAck();
          }
          hasConnectedOnce = true;
        } else if (eventName === 'call:created') {
          const call = JSON.parse(rawData) as TradeCall;
          setTradeCalls((prev) => mergeTradeCallEvent(prev, call));
          notifyIncoming(call, 'new');
          if (isClientRole) {
            void ackCallsBatch([call.id], token);
          }
        } else if (eventName === 'call:updated') {
          const call = JSON.parse(rawData) as TradeCall;
          setTradeCalls((prev) => mergeTradeCallEvent(prev, call));
          notifyIncoming(call, 'update');
          if (isClientRole) {
            void ackCallsBatch([call.id], token);
          }
        } else if (eventName === 'call:delivery') {
          const payload = JSON.parse(rawData) as {
            id?: string;
            deliveredClientIds?: string[];
            targetClientCount?: number;
          };
          if (payload.id && Array.isArray(payload.deliveredClientIds)) {
            setTradeCalls((prev) =>
              prev.map((c) =>
                c.id === payload.id
                  ? {
                      ...c,
                      deliveredClientIds: payload.deliveredClientIds,
                      targetClientCount:
                        typeof payload.targetClientCount === 'number'
                          ? payload.targetClientCount
                          : c.targetClientCount,
                    }
                  : c,
              ),
            );
          }
        } else if (eventName === 'presence:clients') {
          const presence = JSON.parse(rawData) as ClientPresenceSnapshot;
          if (typeof presence.onlineCount === 'number') {
            setClientPresence(presence);
          }
        } else if (eventName === 'call:deleted') {
          const payload = JSON.parse(rawData) as { id?: string };
          if (payload.id) {
            setTradeCalls((prev) => prev.filter((c) => c.id !== payload.id));
          }
        } else if (eventName === 'block:created') {
          const block = JSON.parse(rawData) as CallBlock;
          setCallBlocks((prev) => (prev.some((b) => b.id === block.id) ? prev : [...prev, block]));
        } else if (eventName === 'block:deleted') {
          const payload = JSON.parse(rawData) as { id?: string };
          if (payload.id) {
            setCallBlocks((prev) => prev.filter((b) => b.id !== payload.id));
            setSelectedBlockId((prev) => (prev === payload.id ? 'all' : prev));
          }
        } else if (eventName === 'client:created') {
          const client = JSON.parse(rawData) as ClientAccount;
          setClients((prev) => (prev.some((c) => c.id === client.id) ? prev : [client, ...prev]));
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };

    const connectStream = async () => {
      try {
        const headers: Record<string, string> = { 'X-Requested-With': 'BRAHMASTRA' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/calls/stream', {
          credentials: 'same-origin',
          headers,
          signal: controller.signal,
        });
        if (res.status === 401) {
          clearClientAuthState();
          return;
        }
        if (!res.ok || !res.body) {
          throw new Error('Stream unavailable');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf('\n\n');

            if (!frame.trim() || frame.startsWith(':')) continue;
            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of frame.split('\n')) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trimStart());
              }
            }
            if (dataLines.length > 0) {
              handleSseEvent(eventName, dataLines.join('\n'));
            }
          }
        }
      } catch {
        // Reconnect below unless unmounted or signed out
      }

      if (!cancelled && !controller.signal.aborted) {
        reconnectTimer = window.setTimeout(() => {
          void connectStream();
        }, 3000);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncCallsAndAck();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    void connectStream();

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      controller.abort();
    };
  }, [sessionKey]);

  useEffect(() => {
    if (!liveCallToast) return;
    const timer = window.setTimeout(() => {
      setLiveCallToast(null);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [liveCallToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleWatch = (symbol: string) => {
    setWatchlist((prev) => toggleWatchlistSymbol(prev, symbol));
  };

  const handleNavigateTab = (tab: MainTab) => {
    setActiveTab(tab);
    setActiveExplore(null);
    setMobileDrawerOpen(false);
    setAlertsOpen(false);
    setPulseOpen(false);
    if (tab === 'calls') {
      setUnreadCallsCount(0);
    }
  };

  const handleOpenExplore = (moduleId: ExploreModuleId) => {
    setActiveTab('market');
    setActiveExplore(moduleId);
    setMobileDrawerOpen(false);
    setAlertsOpen(false);
    setPulseOpen(false);
  };

  const handleSubmitAiQuery = (prompt: string) => {
    setPendingAiPrompt(prompt);
    setActiveExplore(null);
    setActiveTab('ai');
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      setNotificationPermission(window.Notification.permission);
    }
  };

  const authHeaders = (json = false): Record<string, string> => {
    const headers: Record<string, string> = { 'X-Requested-With': 'BRAHMASTRA' };
    if (json) headers['Content-Type'] = 'application/json';
    if (authSession?.token) headers.Authorization = `Bearer ${authSession.token}`;
    return headers;
  };

  const handleCreateBlock = async (payload: {
    name: string;
    description: string;
  }): Promise<{ ok: boolean; block?: CallBlock; error?: string }> => {
    try {
      const res = await fetch('/api/blocks', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return { ok: false, error: 'Admin sign-in expired.' };
      }
      const data = (await res.json()) as { block?: CallBlock; error?: string };
      if (!res.ok || !data.block) {
        return { ok: false, error: data.error ?? 'Failed to create call block.' };
      }
      setCallBlocks((prev) =>
        prev.some((b) => b.id === data.block!.id) ? prev : [...prev, data.block!],
      );
      return { ok: true, block: data.block };
    } catch {
      return { ok: false, error: 'Network error while creating call block.' };
    }
  };

  const handleDeleteBlock = async (id: string) => {
    try {
      const res = await fetch(`/api/blocks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return;
      }
      if (res.ok) {
        setCallBlocks((prev) => prev.filter((b) => b.id !== id));
        setSelectedBlockId((prev) => (prev === id ? 'all' : prev));
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleCreateCall = async (payload: {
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
  }): Promise<{
    ok: boolean;
    error?: string;
    call?: TradeCall;
    onlineClientsCount?: number;
    totalActiveClients?: number;
  }> => {
    try {
      const res = await fetch('/api/calls', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return { ok: false, error: 'Admin sign-in expired.' };
      }
      const data = (await res.json()) as {
        call?: TradeCall;
        error?: string;
        onlineClientsCount?: number;
        totalActiveClients?: number;
      };
      if (!res.ok || !data.call) {
        return { ok: false, error: data.error ?? 'Failed to send trade call.' };
      }
      setTradeCalls((prev) => mergeTradeCallEvent(prev, data.call!));
      return {
        ok: true,
        call: data.call,
        onlineClientsCount: data.onlineClientsCount,
        totalActiveClients: data.totalActiveClients,
      };
    } catch {
      return { ok: false, error: 'Network error while sending call.' };
    }
  };

  const handleRefreshMarket = async () => {
    if (refreshingMarket) return;
    setRefreshingMarket(true);
    try {
      const res = await fetch('/api/market/refresh', { method: 'POST' });
      const data = (await res.json()) as { snapshot?: LiveMarketSnapshot };
      if (res.ok && data.snapshot) {
        applyLiveMarketSnapshot(data.snapshot);
      }
    } catch {
      // Keep existing market snapshot if offline
    } finally {
      setRefreshingMarket(false);
    }
  };

  const handleUpdateCallStatus = async (id: string, status: TradeCallStatus) => {
    try {
      const res = await fetch(`/api/calls/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return;
      }
      const data = (await res.json()) as { call?: TradeCall };
      if (res.ok && data.call) {
        setTradeCalls((prev) => mergeTradeCallEvent(prev, data.call!));
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleDeleteCall = async (id: string) => {
    try {
      const res = await fetch(`/api/calls/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return;
      }
      if (res.ok) {
        setTradeCalls((prev) => prev.filter((c) => c.id !== id));
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleCreateClient = async (payload: {
    name: string;
    phone: string;
    email?: string;
    clientId?: string;
  }): Promise<{ ok: boolean; client?: ClientAccount; error?: string }> => {
    try {
      const res = await fetch('/api/clients', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return { ok: false, error: 'Admin sign-in expired.' };
      }
      const data = (await res.json()) as { client?: ClientAccount; error?: string };
      if (!res.ok || !data.client) {
        return { ok: false, error: data.error ?? 'Could not create client.' };
      }
      setClients((prev) =>
        prev.some((c) => c.id === data.client!.id) ? prev : [data.client!, ...prev],
      );
      return { ok: true, client: data.client };
    } catch {
      return { ok: false, error: 'Network error while creating client.' };
    }
  };

  const handleToggleClientActive = async (id: string, active: boolean) => {
    try {
      const res = await fetch(`/api/clients/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: authHeaders(true),
        body: JSON.stringify({ active }),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return;
      }
      const data = (await res.json()) as { client?: ClientAccount };
      if (res.ok && data.client) {
        setClients((prev) => prev.map((c) => (c.id === id ? data.client! : c)));
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleDeleteClient = async (id: string) => {
    try {
      const res = await fetch(`/api/clients/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: authHeaders(false),
      });
      if (res.status === 401) {
        clearClientAuthState();
        return;
      }
      if (res.ok) {
        setClients((prev) => prev.filter((c) => c.id !== id));
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const currentHeading =
    activeTab === 'market' && activeExplore
      ? 'Market'
      : NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? 'Market';

  const nifty = liveMarket.indices[0] ?? INDICES_DATA[0];
  const latestFlow =
    liveMarket.fiiDiiHistory[liveMarket.fiiDiiHistory.length - 1] ??
    FII_DII_HISTORY[FII_DII_HISTORY.length - 1];
  const clientShareUrl = buildClientAppLink(publicOrigin || 'https://brahmastra.app', {
    blockId: selectedBlockId !== 'all' ? selectedBlockId : undefined,
    installPrompt: true,
  });

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/90 z-30">
        <div className="px-5 py-4 border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleNavigateTab('market')}
            className="flex items-center gap-3 w-full text-left group"
          >
            <div className="w-11 h-11 rounded-xl overflow-hidden border border-amber-400/60 bg-[#07142B] shrink-0 shadow-xs">
              <img
                src="/assets/aistudio/10_ba6263f1.jpeg"
                alt="BRAHMASTRA Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="font-display text-base font-extrabold tracking-wide text-slate-950 truncate">
                BRAHMASTRA
              </div>
              <div className="text-xs text-slate-500 truncate">Market Intelligence</div>
            </div>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showCallsBadge = item.id === 'calls' && unreadCallsCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigateTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-between gap-3 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0F3D8A] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-300' : ''}`} />
                  <span>{item.label}</span>
                </span>
                {showCallsBadge && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[11px] font-bold font-mono tabular-nums leading-none">
                    {unreadCallsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <PWAInstallButton
            shareUrl={clientShareUrl}
            isDevPreview={isDevPreview}
            showShareControls={authSession?.role === 'admin'}
          />
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>NIFTY 50</span>
              <span className={liveMarket.isLive ? 'text-emerald-600' : 'text-slate-400'}>
                {liveMarket.isLive ? 'Live NSE' : 'Cached'}
              </span>
            </div>
            <div className="flex items-baseline justify-between font-mono tabular-nums">
              <span className="text-sm font-bold text-slate-900">
                {formatNumberIN(nifty.price)}
              </span>
              <span
                className={`text-xs font-semibold ${
                  nifty.changePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {formatSignedChange(nifty.changePct)}%
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs font-mono tabular-nums text-slate-500">
              <span>FII Cash</span>
              <span className={latestFlow.fiiCashCr >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                {formatCrores(latestFlow.fiiCashCr, true)}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top App Bar */}
        <header className="sticky top-0 z-30 h-[52px] sm:h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <MenuIcon className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => handleNavigateTab('market')}
              className="lg:hidden shrink-0"
              aria-label="BRAHMASTRA Home"
            >
              <div className="w-8 h-8 rounded-lg overflow-hidden border border-amber-400/60 bg-[#07142B] shrink-0">
                <img
                  src="/assets/aistudio/10_ba6263f1.jpeg"
                  alt="BRAHMASTRA Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </button>

            <div className="min-w-0 flex flex-col">
              <span className="lg:hidden font-display text-[10px] font-extrabold tracking-wider text-[#0F3D8A] leading-none">
                BRAHMASTRA
              </span>
              <h1 className="text-sm sm:text-lg font-bold text-slate-900 leading-tight truncate">
                {currentHeading}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0 relative">
            {/* Client / Admin Login or Active Badge */}
            {!authSession ? (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="min-h-[36px] px-2.5 sm:px-3 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>Login</span>
              </button>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleNavigateTab('calls')}
                  title={`Signed in as ${authSession.clientId ?? 'Admin'}`}
                  className="min-h-[36px] px-2 sm:px-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  {authSession.role === 'admin' ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="font-mono">{authSession.clientId ?? 'Admin'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  title="Sign Out"
                  className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Install App CTA on Mobile/Tablet Header */}
            <div className="lg:hidden">
              <PWAInstallButton
                shareUrl={clientShareUrl}
                compact
                iconOnlyOnMobile
                isDevPreview={isDevPreview}
                showShareControls={authSession?.role === 'admin'}
              />
            </div>

            {/* Rupee Market Pulse Trigger */}
            <button
              type="button"
              onClick={() => {
                setPulseOpen((prev) => !prev);
                setAlertsOpen(false);
              }}
              aria-label="Market rupee snapshot"
              aria-expanded={pulseOpen}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-amber-400 hover:bg-amber-500 text-amber-950 transition-colors shadow-xs"
            >
              <IndianRupee className="w-4 h-4 stroke-[2.5]" />
            </button>

            {/* Search Button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search stocks and indices"
              className="min-h-[40px] min-w-[40px] sm:px-3 flex items-center justify-center gap-2 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <Search className="w-5 h-5" />
              <span className="hidden md:inline text-xs font-medium text-slate-500">
                Search stocks...
              </span>
            </button>

            {/* Alerts Bell */}
            <button
              type="button"
              onClick={() => {
                setAlertsOpen((prev) => !prev);
                setPulseOpen(false);
              }}
              aria-label="Market and call notifications"
              aria-expanded={alertsOpen}
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadCallsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#155EEF] text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center leading-none">
                  {unreadCallsCount > 9 ? '9+' : unreadCallsCount}
                </span>
              )}
            </button>

            {/* Rupee Market Pulse Popover */}
            {pulseOpen && (
              <div className="absolute right-0 top-12 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl p-4 z-40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Rupee & Institutional Pulse</span>
                  <button
                    type="button"
                    onClick={() => setPulseOpen(false)}
                    className="text-xs text-slate-400 hover:text-slate-700"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-2 text-xs font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">NIFTY 50</span>
                    <span
                      className={`font-semibold ${
                        nifty.changePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatNumberIN(nifty.price)} ({formatSignedChange(nifty.changePct)}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">FII Cash ({latestFlow.dayLabel})</span>
                    <span
                      className={`font-semibold ${
                        latestFlow.fiiCashCr >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatCrores(latestFlow.fiiCashCr, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">DII Cash ({latestFlow.dayLabel})</span>
                    <span
                      className={`font-semibold ${
                        latestFlow.diiCashCr >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatCrores(latestFlow.diiCashCr, true)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenExplore('fii_dii')}
                  className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 transition-colors"
                >
                  Open FII / DII Activity
                </button>
              </div>
            )}

            {/* Notifications Popover */}
            {alertsOpen && (
              <div className="absolute right-0 top-12 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl p-4 z-40 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Trade Call &amp; Info Alerts</span>
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(false)}
                    className="text-xs text-slate-400 hover:text-slate-700"
                  >
                    Close
                  </button>
                </div>

                {!authSession ? (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-2">
                    <p>Sign in with your Mobile Number and Email ID to view live Trade Calls and alerts.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        setLoginModalOpen(true);
                      }}
                      className="w-full py-1.5 rounded-lg bg-[#155EEF] hover:bg-[#1049BE] text-white font-semibold"
                    >
                      Client Login
                    </button>
                  </div>
                ) : (
                  tradeCalls.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                        <span>Latest Calls &amp; Info</span>
                        <button
                          type="button"
                          onClick={() => handleNavigateTab('calls')}
                          className="text-[#155EEF] hover:underline"
                        >
                          Open All
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100 text-xs">
                        {tradeCalls.slice(0, 3).map((call) => (
                          <button
                            key={call.id}
                            type="button"
                            onClick={() => handleNavigateTab('calls')}
                            className="w-full py-2 text-left hover:bg-slate-50 rounded-lg px-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 truncate">
                                {call.kind === 'info' ? `INFO · ${call.symbol}` : `${call.action} ${call.symbol}`}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                                {call.kind === 'info' ? call.advisorName : formatINR(call.entryPrice)}
                              </span>
                            </div>
                            <div className="text-slate-500 mt-0.5 truncate">
                              {call.kind === 'info' ? call.message : call.status} · {formatCallTime(call.createdAt)}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                )}

                <div className="border-t border-slate-100 pt-2 divide-y divide-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsOpen(false);
                      const hal = liveMarket.stocks.find((s) => s.symbol === 'HAL');
                      if (hal) setSelectedStock(hal);
                    }}
                    className="w-full py-2 text-left hover:bg-slate-50 rounded-lg px-1"
                  >
                    <div className="font-semibold text-slate-900">HAL +3.16% Volume Surge (2.48x)</div>
                    <div className="text-slate-500 mt-0.5">₹14,200 Cr defence support contract</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsOpen(false);
                      handleOpenExplore('results');
                    }}
                    className="w-full py-2 text-left hover:bg-slate-50 rounded-lg px-1"
                  >
                    <div className="font-semibold text-slate-900">Q2 FY27 Results Tracker Updated</div>
                    <div className="text-slate-500 mt-0.5">TCS, HDFCBANK, TRENT beat estimates</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAlertsOpen(false);
                      handleOpenExplore('ipo');
                    }}
                    className="w-full py-2 text-left hover:bg-slate-50 rounded-lg px-1"
                  >
                    <div className="font-semibold text-slate-900">Vikram Solar IPO Open (14.8x)</div>
                    <div className="text-slate-500 mt-0.5">Closes 12 Dec 2026</div>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10">
          {loginNotice && (
            <div
              role="status"
              className="mb-4 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-900 flex items-center justify-between gap-3"
            >
              <span className="font-semibold">{loginNotice}</span>
              <button
                type="button"
                onClick={() => setLoginNotice(null)}
                aria-label="Dismiss registration notice"
                className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-100 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab !== 'calls' && highlightInstallPrompt && (
            <div className="mb-4">
              <ClientMobileInstallBanner visible />
            </div>
          )}

          {activeTab === 'market' && !activeExplore && (
            <MarketOverview
              indices={liveMarket.indices}
              stocks={liveMarket.stocks}
              fiiDiiHistory={liveMarket.fiiDiiHistory}
              sectors={liveMarket.sectors}
              marketSourceSummary={liveMarket.sourceSummary}
              marketIsLive={liveMarket.isLive}
              marketLastUpdated={liveMarket.lastUpdated}
              refreshingMarket={refreshingMarket}
              onRefreshMarket={handleRefreshMarket}
              recentCalls={tradeCalls}
              unreadCallsCount={unreadCallsCount}
              isAuthenticated={Boolean(authSession)}
              clientLabel={
                authSession
                  ? authSession.role === 'admin'
                    ? 'Admin Desk'
                    : `${authSession.clientId} · Verified`
                  : null
              }
              onOpenLogin={() => setLoginModalOpen(true)}
              onOpenCalls={() => handleNavigateTab('calls')}
              onOpenExplore={handleOpenExplore}
              onSelectStock={setSelectedStock}
              onSubmitAiQuery={handleSubmitAiQuery}
            />
          )}

          {activeTab === 'market' && activeExplore && (
            <ExploreDetailView
              moduleId={activeExplore}
              indices={liveMarket.indices}
              stocks={liveMarket.stocks}
              fiiDiiHistory={liveMarket.fiiDiiHistory}
              sectors={liveMarket.sectors}
              watchlist={watchlist}
              onBack={() => setActiveExplore(null)}
              onSelectStock={setSelectedStock}
              onToggleWatch={handleToggleWatch}
              onAskAi={handleSubmitAiQuery}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              stocks={liveMarket.stocks}
              watchlist={watchlist}
              onSelectStock={setSelectedStock}
              onToggleWatch={handleToggleWatch}
            />
          )}

          {activeTab === 'calls' && (
            !sessionReady ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-8 text-center text-sm text-slate-500">
                Restoring your session...
              </div>
            ) : (
            <TradeCallsView
              blocks={callBlocks}
              calls={tradeCalls}
              loading={callsLoading}
              selectedBlockId={selectedBlockId}
              onSelectBlock={setSelectedBlockId}
              highlightInstallPrompt={highlightInstallPrompt}
              publicOrigin={publicOrigin}
              isDevPreview={isDevPreview}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((prev) => !prev)}
              notificationPermission={notificationPermission}
              onRequestNotifications={handleRequestNotifications}
              authSession={authSession}
              initialClientId={initialClientId}
              onAuthenticated={handleAuthenticated}
              onLogout={handleLogout}
              clients={clients}
              clientPresence={clientPresence}
              onCreateClient={handleCreateClient}
              onToggleClientActive={handleToggleClientActive}
              onDeleteClient={handleDeleteClient}
              onCreateBlock={handleCreateBlock}
              onDeleteBlock={handleDeleteBlock}
              onCreateCall={handleCreateCall}
              onUpdateCallStatus={handleUpdateCallStatus}
              onDeleteCall={handleDeleteCall}
            />
            )
          )}

          {activeTab === 'ai' && (
            <BrahmastraAiView
              indices={liveMarket.indices}
              stocks={liveMarket.stocks}
              latestFlow={latestFlow}
              initialPrompt={pendingAiPrompt}
              onClearInitialPrompt={() => setPendingAiPrompt(null)}
            />
          )}

          {activeTab === 'my_space' && (
            <MySpaceView
              stocks={liveMarket.stocks}
              watchlist={watchlist}
              onSelectStock={setSelectedStock}
              onToggleWatch={handleToggleWatch}
            />
          )}

          {activeTab === 'mf' && <MutualFundsView />}

          {activeTab === 'menu' && (
            <MenuView
              onOpenExplore={handleOpenExplore}
              onNavigateTab={handleNavigateTab}
            />
          )}
        </main>
      </div>

      {/* Live Trade Call Toast Notification */}
      {liveCallToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[72px] lg:bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-40 bg-[#0A1E46] text-white rounded-2xl border border-amber-400/50 shadow-2xl p-4 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wide text-amber-300">
                {liveCallToast.call.kind === 'info'
                  ? 'Market Update'
                  : liveCallToast.kind === 'new'
                    ? 'New Trade Call Alert'
                    : `Call Update · ${liveCallToast.call.status}`}
              </div>
              <div className="text-sm font-bold text-white truncate mt-0.5">
                {liveCallToast.call.kind === 'info'
                  ? liveCallToast.call.symbol
                  : `${liveCallToast.call.action} ${liveCallToast.call.symbol}`}
              </div>
              <div className="text-xs font-mono tabular-nums text-blue-100 mt-0.5 line-clamp-2">
                {liveCallToast.call.kind === 'info'
                  ? liveCallToast.call.message
                  : `Entry ${formatINR(liveCallToast.call.entryPrice)} · TGT ${formatINR(liveCallToast.call.targetPrice)} · SL ${formatINR(liveCallToast.call.stopLoss)}`}
              </div>
              <button
                type="button"
                onClick={() => {
                  handleNavigateTab('calls');
                  setLiveCallToast(null);
                }}
                className="mt-2 inline-flex items-center text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2"
              >
                {liveCallToast.call.kind === 'info' ? 'View Message' : 'View Call'}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiveCallToast(null)}
            aria-label="Dismiss call notification"
            className="p-1 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (Compact 60px height) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-7 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const showCallsBadge = item.id === 'calls' && unreadCallsCount > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigateTab(item.id)}
              className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-[#0F3D8A]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-2 right-2 h-0.5 bg-[#0F3D8A] rounded-b-full"
                />
              )}
              <div className="relative">
                <Icon className={`w-5 h-5 ${item.id === 'ai' ? 'text-violet-600' : ''}`} />
                {showCallsBadge && (
                  <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#155EEF] text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center leading-none">
                    {unreadCallsCount > 9 ? '9+' : unreadCallsCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Out Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-slate-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="BRAHMASTRA navigation drawer"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-72 bg-white h-full p-5 flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl overflow-hidden border border-amber-400/60 bg-[#07142B]">
                    <img
                      src="/assets/aistudio/10_ba6263f1.jpeg"
                      alt="BRAHMASTRA Logo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-sm text-slate-950">
                      BRAHMASTRA
                    </div>
                    <div className="text-xs text-slate-500">Market Intelligence</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigateTab(item.id)}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 ${
                        isActive ? 'bg-[#0F3D8A] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="text-xs text-slate-500 border-t border-slate-100 pt-3">
              BRAHMASTRA Equity & Institutional Analytics
            </div>
          </div>
        </div>
      )}

      {/* Global Search Modal */}
      <GlobalSearchModal
        open={searchOpen}
        indices={liveMarket.indices}
        stocks={liveMarket.stocks}
        onClose={() => setSearchOpen(false)}
        onSelectStock={setSelectedStock}
        onOpenIndices={() => handleOpenExplore('indices')}
      />

      {/* Stock Detail Modal */}
      <StockDetailModal
        stock={selectedStock}
        isWatched={selectedStock ? watchlist.includes(selectedStock.symbol) : false}
        onToggleWatch={handleToggleWatch}
        onAskAi={handleSubmitAiQuery}
        onClose={() => setSelectedStock(null)}
      />

      {/* Client Verification Login Modal */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Client Verification Login"
          onClick={() => setLoginModalOpen(false)}
        >
          <div
            className="w-full max-w-lg relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLoginModalOpen(false)}
              aria-label="Close login modal"
              className="absolute top-4 right-4 z-10 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            <ClientLoginPanel
              initialClientId={initialClientId}
              defaultTab="login"
              onAuthenticated={handleAuthenticated}
            />
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
