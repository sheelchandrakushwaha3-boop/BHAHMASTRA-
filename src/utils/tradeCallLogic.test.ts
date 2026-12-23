import test from 'node:test';
import assert from 'node:assert/strict';
import type { TradeCall } from '../types/market';
import {
  buildClientAppLink,
  computeCallOutcomePct,
  computeTradeRecordStats,
  filterTradeCalls,
  mergeTradeCallEvent,
  validateTradeCallDraft,
} from './tradeCallLogic';

test('validateTradeCallDraft enforces BUY and SELL price direction rules', () => {
  const validBuy = validateTradeCallDraft({
    blockId: 'swing-positional',
    blockName: 'Swing & Positional Block',
    symbol: 'hal',
    action: 'BUY',
    segment: 'Cash',
    entryPrice: 4500,
    targetPrice: 4725,
    stopLoss: 4380,
    message: 'Breakout setup',
  });
  assert.equal(validBuy.valid, true);
  if (validBuy.valid) {
    assert.equal(validBuy.data.symbol, 'HAL');
    assert.equal(validBuy.data.blockId, 'swing-positional');
  }

  const invalidBuy = validateTradeCallDraft({
    symbol: 'HAL',
    action: 'BUY',
    entryPrice: 4500,
    targetPrice: 4400,
    stopLoss: 4300,
  });
  assert.equal(invalidBuy.valid, false);

  const validSell = validateTradeCallDraft({
    symbol: 'TATAMOTORS',
    action: 'SELL',
    segment: 'Intraday',
    entryPrice: 820,
    targetPrice: 790,
    stopLoss: 835,
  });
  assert.equal(validSell.valid, true);

  const invalidSell = validateTradeCallDraft({
    symbol: 'TATAMOTORS',
    action: 'SELL',
    entryPrice: 820,
    targetPrice: 850,
    stopLoss: 835,
  });
  assert.equal(invalidSell.valid, false);
});

const SAMPLE_CALLS: TradeCall[] = [
  {
    id: 'c1',
    blockId: 'nifty-fno',
    blockName: 'NIFTY & BankNifty F&O',
    symbol: 'NIFTY 25950 CE',
    segment: 'F&O',
    action: 'BUY',
    entryPrice: 140,
    targetPrice: 185,
    stopLoss: 115,
    status: 'Target Hit',
    exitPrice: 185,
    message: 'Strong banking momentum',
    advisorName: 'Brahmastra Desk',
    createdAt: '2026-12-15T05:00:00.000Z',
    updatedAt: '2026-12-15T06:00:00.000Z',
  },
  {
    id: 'c2',
    blockId: 'intraday-cash',
    blockName: 'Intraday Equity Block',
    symbol: 'TATAMOTORS',
    segment: 'Intraday',
    action: 'SELL',
    entryPrice: 820,
    targetPrice: 795,
    stopLoss: 832,
    status: 'SL Hit',
    exitPrice: 832,
    message: 'Weak EU auto sales',
    advisorName: 'Brahmastra Desk',
    createdAt: '2026-12-15T04:00:00.000Z',
    updatedAt: '2026-12-15T04:45:00.000Z',
  },
  {
    id: 'c3',
    blockId: 'swing-positional',
    blockName: 'Swing & Positional Block',
    symbol: 'HAL',
    segment: 'Positional',
    action: 'BUY',
    entryPrice: 4510,
    targetPrice: 4820,
    stopLoss: 4360,
    status: 'Active',
    message: 'Defence order catalyst',
    advisorName: 'Brahmastra Desk',
    createdAt: '2026-12-15T06:15:00.000Z',
    updatedAt: '2026-12-15T06:15:00.000Z',
  },
];

test('computeTradeRecordStats calculates accuracy and status counts', () => {
  const stats = computeTradeRecordStats(SAMPLE_CALLS);
  assert.equal(stats.totalCalls, 3);
  assert.equal(stats.activeCount, 1);
  assert.equal(stats.targetHitCount, 1);
  assert.equal(stats.slHitCount, 1);
  assert.equal(stats.accuracyPct, 50);
});

test('computeCallOutcomePct computes directional returns accurately', () => {
  assert.equal(computeCallOutcomePct(SAMPLE_CALLS[0]), 32.14);
  assert.equal(computeCallOutcomePct(SAMPLE_CALLS[1]), -1.46);
  assert.equal(computeCallOutcomePct(SAMPLE_CALLS[2]), null);
});

test('mergeTradeCallEvent is idempotent and prevents duplicates', () => {
  const merged = mergeTradeCallEvent(SAMPLE_CALLS, SAMPLE_CALLS[0]);
  assert.equal(merged.length, 3);

  const updated = mergeTradeCallEvent(SAMPLE_CALLS, {
    ...SAMPLE_CALLS[2],
    status: 'Target Hit',
    exitPrice: 4820,
  });
  assert.equal(updated.length, 3);
  assert.equal(updated.find((c) => c.id === 'c3')?.status, 'Target Hit');
});

test('filterTradeCalls filters by status, blockId, and search text', () => {
  const activeOnly = filterTradeCalls(SAMPLE_CALLS, { status: 'Active' });
  assert.equal(activeOnly.length, 1);
  assert.equal(activeOnly[0].symbol, 'HAL');

  const fnoBlockOnly = filterTradeCalls(SAMPLE_CALLS, { blockId: 'nifty-fno' });
  assert.equal(fnoBlockOnly.length, 1);
  assert.equal(fnoBlockOnly[0].symbol, 'NIFTY 25950 CE');

  const searchNifty = filterTradeCalls(SAMPLE_CALLS, { search: 'nifty' });
  assert.equal(searchNifty.length, 1);
  assert.equal(searchNifty[0].id, 'c1');
});

test('buildClientAppLink constructs clean client install and block URLs', () => {
  assert.equal(
    buildClientAppLink('https://brahmastra.app/'),
    'https://brahmastra.app/?tab=calls&install=1',
  );
  assert.equal(
    buildClientAppLink('https://brahmastra.app', { blockId: 'nifty-fno', installPrompt: true }),
    'https://brahmastra.app/?tab=calls&block=nifty-fno&install=1',
  );
});

test('info broadcasts validate without prices and exclude themselves from trade accuracy stats', () => {
  const validInfo = validateTradeCallDraft({
    kind: 'info',
    blockId: 'client-inbox',
    symbol: 'FII FLOW ALERT',
    message: 'FII Cash net buyers +1,741.99 Cr today.',
  });
  assert.equal(validInfo.valid, true);
  if (validInfo.valid) {
    assert.equal(validInfo.data.kind, 'info');
    assert.equal(validInfo.data.entryPrice, 0);
  }

  const infoEntry: TradeCall = {
    id: 'info-1',
    blockId: 'client-inbox',
    blockName: 'Client Calls & Info Inbox',
    kind: 'info',
    symbol: 'FII FLOW ALERT',
    segment: 'Cash',
    action: 'BUY',
    entryPrice: 0,
    targetPrice: 0,
    stopLoss: 0,
    status: 'Info',
    message: 'FII Cash net buyers +1,741.99 Cr today.',
    advisorName: 'Brahmastra Admin',
    createdAt: '2026-12-15T06:20:00.000Z',
    updatedAt: '2026-12-15T06:20:00.000Z',
  };

  const withInfo = [infoEntry, ...SAMPLE_CALLS];
  const stats = computeTradeRecordStats(withInfo);
  assert.equal(stats.totalCalls, 3);
  assert.equal(stats.infoCount, 1);
  assert.equal(stats.accuracyPct, 50);
  assert.equal(computeCallOutcomePct(infoEntry), null);

  assert.equal(filterTradeCalls(withInfo, { kind: 'info' }).length, 1);
  assert.equal(filterTradeCalls(withInfo, { kind: 'call' }).length, 3);
});

test('broadcastToAll admin messages stay visible regardless of selected block filter', () => {
  const globalBroadcast: TradeCall = {
    id: 'bcast-1',
    blockId: 'client-inbox',
    blockName: 'All Clients Broadcast',
    broadcastToAll: true,
    kind: 'info',
    symbol: 'URGENT UPDATE',
    segment: 'Cash',
    action: 'BUY',
    entryPrice: 0,
    targetPrice: 0,
    stopLoss: 0,
    status: 'Info',
    message: 'Market volatile — trail SL on all active positions.',
    advisorName: 'Brahmastra Admin',
    createdAt: '2026-12-15T07:00:00.000Z',
    updatedAt: '2026-12-15T07:00:00.000Z',
  };

  const combined = [globalBroadcast, ...SAMPLE_CALLS];
  const fnoView = filterTradeCalls(combined, { blockId: 'nifty-fno' });
  assert.equal(fnoView.some((c) => c.id === 'bcast-1'), true);
  assert.equal(fnoView.some((c) => c.id === 'c1'), true);
  assert.equal(fnoView.some((c) => c.id === 'c2'), false);
});
