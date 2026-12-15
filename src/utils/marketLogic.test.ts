import test from 'node:test';
import assert from 'node:assert/strict';
import { INDICES_DATA, FII_DII_HISTORY, STOCKS_DATA } from '../data/marketData';
import {
  buildMarketContextSummary,
  calculateSipProjection,
  calculateWatchlistSummary,
  filterStocks,
  formatCrores,
  formatINR,
  formatSignedChange,
  sortStocks,
  toggleWatchlistSymbol,
} from './marketLogic';

test('formatINR and formatSignedChange format Indian market numbers cleanly', () => {
  assert.equal(formatINR(25921.8), '₹25,921.80');
  assert.equal(formatSignedChange(202.35), '+202.35');
  assert.equal(formatSignedChange(-444.45), '-444.45');
  assert.equal(formatCrores(-444.45), '-444.45 Cr.');
  assert.equal(formatCrores(1182.6, true), '+1,182.60 Cr.');
});

test('filterStocks filters by search, filterTab, sector, and technical scan preset', () => {
  const tcsSearch = filterStocks(STOCKS_DATA, { search: 'tcs' });
  assert.equal(tcsSearch.length, 1);
  assert.equal(tcsSearch[0].symbol, 'TCS');

  const gainers = filterStocks(STOCKS_DATA, { filterTab: 'gainers' });
  assert.ok(gainers.length > 0);
  assert.ok(gainers.every((s) => s.changePct > 0));

  const losers = filterStocks(STOCKS_DATA, { filterTab: 'losers' });
  assert.ok(losers.length > 0);
  assert.ok(losers.every((s) => s.changePct < 0));

  const oversold = filterStocks(STOCKS_DATA, { scanId: 'rsi_oversold' });
  assert.ok(oversold.length > 0);
  assert.ok(oversold.every((s) => s.rsi < 40));

  const highRoe = filterStocks(STOCKS_DATA, { scanId: 'high_roe' });
  assert.ok(highRoe.every((s) => s.roe > 20));
});

test('sortStocks orders stocks accurately ascending and descending', () => {
  const topGainers = sortStocks(STOCKS_DATA, 'changePct', 'desc');
  assert.ok(topGainers[0].changePct >= topGainers[1].changePct);

  const topLosers = sortStocks(STOCKS_DATA, 'changePct', 'asc');
  assert.ok(topLosers[0].changePct <= topLosers[1].changePct);
});

test('calculateSipProjection computes compound SIP maturity accurately', () => {
  const zeroCase = calculateSipProjection(0, 12, 10);
  assert.equal(zeroCase.maturityValue, 0);

  const flatCase = calculateSipProjection(10000, 0, 5);
  assert.equal(flatCase.totalInvested, 600000);
  assert.equal(flatCase.maturityValue, 600000);
  assert.equal(flatCase.estimatedReturns, 0);

  const growthCase = calculateSipProjection(10000, 12, 10);
  assert.equal(growthCase.totalInvested, 1200000);
  assert.ok(growthCase.maturityValue > 2300000 && growthCase.maturityValue < 2350000);
  assert.ok(growthCase.wealthMultiplier > 1.9);
});

test('toggleWatchlistSymbol and calculateWatchlistSummary manage tracked symbols', () => {
  const added = toggleWatchlistSymbol(['RELIANCE'], 'TCS');
  assert.deepEqual(added, ['TCS', 'RELIANCE']);

  const removed = toggleWatchlistSymbol(added, 'RELIANCE');
  assert.deepEqual(removed, ['TCS']);

  const summary = calculateWatchlistSummary(['TCS', 'TATAMOTORS'], STOCKS_DATA);
  assert.equal(summary.count, 2);
  assert.equal(summary.gainersCount, 1);
  assert.equal(summary.losersCount, 1);
});

test('buildMarketContextSummary includes reference NIFTY and FII data', () => {
  const summary = buildMarketContextSummary(
    INDICES_DATA,
    FII_DII_HISTORY[FII_DII_HISTORY.length - 1],
    STOCKS_DATA,
  );
  assert.match(summary, /25921\.8/);
  assert.match(summary, /-444\.45 Cr\./);
});
