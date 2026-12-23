import type {
  TradeCall,
  TradeCallAction,
  TradeCallKind,
  TradeCallSegment,
  TradeCallStatus,
} from '../types/market';

export interface TradeCallDraft {
  blockId?: string;
  blockName?: string;
  broadcastToAll?: boolean;
  kind?: TradeCallKind;
  symbol: string;
  segment: TradeCallSegment;
  action: TradeCallAction;
  entryPrice: number;
  targetPrice: number;
  stopLoss: number;
  message: string;
  advisorName?: string;
}

export interface TradeRecordStats {
  totalCalls: number;
  activeCount: number;
  targetHitCount: number;
  slHitCount: number;
  closedCount: number;
  infoCount: number;
  resolvedCount: number;
  accuracyPct: number | null;
}

export function validateTradeCallDraft(
  draft: Partial<TradeCallDraft>,
): { valid: true; data: TradeCallDraft } | { valid: false; error: string } {
  const kind: TradeCallKind = draft.kind === 'info' ? 'info' : 'call';
  const segment: TradeCallSegment = draft.segment ?? 'Intraday';
  const action: TradeCallAction = draft.action ?? 'BUY';
  const message = (draft.message ?? '').trim().slice(0, 500);
  const advisorName = (draft.advisorName ?? 'Brahmastra Admin').trim().slice(0, 48) || 'Brahmastra Admin';
  const blockId = draft.blockId?.trim() || undefined;
  const blockName = draft.blockName?.trim() || undefined;

  if (kind === 'info') {
    if (message.length < 2) {
      return { valid: false, error: 'Type a message or market information (at least 2 characters).' };
    }
    const headline = (draft.symbol ?? '').trim().toUpperCase().slice(0, 40) || 'MARKET UPDATE';
    return {
      valid: true,
      data: {
        blockId,
        blockName,
        kind: 'info',
        symbol: headline,
        segment,
        action,
        entryPrice: 0,
        targetPrice: 0,
        stopLoss: 0,
        message,
        advisorName,
      },
    };
  }

  const symbol = (draft.symbol ?? '').trim().toUpperCase();
  if (!symbol || symbol.length < 2 || symbol.length > 32) {
    return { valid: false, error: 'Enter a valid stock or contract symbol (2–32 chars).' };
  }

  const entryPrice = Number(draft.entryPrice);
  const targetPrice = Number(draft.targetPrice);
  const stopLoss = Number(draft.stopLoss);

  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    return { valid: false, error: 'Entry price must be greater than 0.' };
  }
  if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
    return { valid: false, error: 'Target price must be greater than 0.' };
  }
  if (!Number.isFinite(stopLoss) || stopLoss <= 0) {
    return { valid: false, error: 'Stop loss must be greater than 0.' };
  }

  if (action === 'BUY') {
    if (targetPrice <= entryPrice) {
      return { valid: false, error: 'For a BUY call, Target must be higher than Entry price.' };
    }
    if (stopLoss >= entryPrice) {
      return { valid: false, error: 'For a BUY call, Stop Loss must be lower than Entry price.' };
    }
  } else {
    if (targetPrice >= entryPrice) {
      return { valid: false, error: 'For a SELL call, Target must be lower than Entry price.' };
    }
    if (stopLoss <= entryPrice) {
      return { valid: false, error: 'For a SELL call, Stop Loss must be higher than Entry price.' };
    }
  }

  return {
    valid: true,
    data: {
      blockId,
      blockName,
      kind: 'call',
      symbol,
      segment,
      action,
      entryPrice: Number(entryPrice.toFixed(2)),
      targetPrice: Number(targetPrice.toFixed(2)),
      stopLoss: Number(stopLoss.toFixed(2)),
      message,
      advisorName,
    },
  };
}

export function computeTradeRecordStats(calls: TradeCall[]): TradeRecordStats {
  const tradeOnly = calls.filter((c) => (c.kind ?? 'call') === 'call');
  const infoCount = calls.filter((c) => c.kind === 'info').length;
  const totalCalls = tradeOnly.length;
  const activeCount = tradeOnly.filter((c) => c.status === 'Active').length;
  const targetHitCount = tradeOnly.filter((c) => c.status === 'Target Hit').length;
  const slHitCount = tradeOnly.filter((c) => c.status === 'SL Hit').length;
  const closedCount = tradeOnly.filter((c) => c.status === 'Closed').length;
  const resolvedCount = targetHitCount + slHitCount;
  const accuracyPct =
    resolvedCount > 0 ? Math.round((targetHitCount / resolvedCount) * 100) : null;

  return {
    totalCalls,
    activeCount,
    targetHitCount,
    slHitCount,
    closedCount,
    infoCount,
    resolvedCount,
    accuracyPct,
  };
}

export function computeCallOutcomePct(call: TradeCall): number | null {
  if ((call.kind ?? 'call') === 'info' || call.status === 'Info') return null;
  if (call.status === 'Active' || call.entryPrice <= 0) return null;
  const exit =
    call.exitPrice ??
    (call.status === 'Target Hit'
      ? call.targetPrice
      : call.status === 'SL Hit'
        ? call.stopLoss
        : call.entryPrice);

  const rawPct =
    call.action === 'BUY'
      ? ((exit - call.entryPrice) / call.entryPrice) * 100
      : ((call.entryPrice - exit) / call.entryPrice) * 100;

  return Number(rawPct.toFixed(2));
}

export function mergeTradeCallEvent(existing: TradeCall[], incoming: TradeCall): TradeCall[] {
  const index = existing.findIndex((c) => c.id === incoming.id);
  if (index === -1) {
    return [incoming, ...existing];
  }
  const next = [...existing];
  next[index] = incoming;
  return next;
}

export function filterTradeCalls(
  calls: TradeCall[],
  options: { status?: 'All' | TradeCallStatus; search?: string; blockId?: string; kind?: 'all' | TradeCallKind },
): TradeCall[] {
  const status = options.status ?? 'All';
  const blockId = options.blockId ?? 'all';
  const kindFilter = options.kind ?? 'all';
  const q = (options.search ?? '').trim().toLowerCase();

  return calls.filter((c) => {
    const itemKind: TradeCallKind = c.kind ?? 'call';
    if (kindFilter !== 'all' && itemKind !== kindFilter) return false;
    if (status !== 'All' && c.status !== status) return false;
    if (blockId !== 'all' && !c.broadcastToAll && c.blockId !== blockId) return false;
    if (q) {
      const hay = `${c.symbol} ${c.segment} ${c.blockName ?? ''} ${c.message} ${c.advisorName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildClientAppLink(
  baseOrigin: string,
  options?: { blockId?: string; installPrompt?: boolean },
): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const params = new URLSearchParams();
  params.set('tab', 'calls');
  if (options?.blockId && options.blockId !== 'all') {
    params.set('block', options.blockId);
  }
  if (options?.installPrompt !== false) {
    params.set('install', '1');
  }
  return `${cleanOrigin}/?${params.toString()}`;
}

export function formatCallTime(isoTimestamp: string): string {
  try {
    const date = new Date(isoTimestamp);
    if (Number.isNaN(date.getTime())) return isoTimestamp;
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return isoTimestamp;
  }
}
