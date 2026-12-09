import assert from 'node:assert/strict';
import test from 'node:test';
import { demoSnapshot } from '../lib/demo.ts';
import { assess, SECONDS_PER_DAY } from '../lib/risk.ts';

test('fixture metrics drive the score and each check cites its evidence', () => {
  const snapshot = demoSnapshot();
  const risk = assess(snapshot);
  const byId = Object.fromEntries(risk.checks.map(check => [check.id, check]));
  assert.equal(risk.score, 33);
  assert.equal(risk.checked, 9);
  assert.equal(risk.level, 'medium');
  assert.equal(byId.valuation.figure, '323.1627×');
  assert.equal(byId.mint.level, 'high');
  assert.equal(byId.freeze.figure, 'Revoked');
  assert.equal(byId.concentration.figure, '47.8571%');
  assert.equal(byId.volatility.figure, '6.8464%');
  assert.equal(byId.volatility.level, 'low');
  assert.deepEqual(byId.concentration.sources, ['holders', 'mint']);
  assert.ok(risk.checks.every(check => check.sources.every(key => snapshot.sources[key]?.fetchedAt)));
});

test('missing inputs remain unknown while zero liquidity is a high-risk observation', () => {
  const snapshot = demoSnapshot();
  snapshot.token.liquidity = 0;
  snapshot.pools = null;
  snapshot.history = null;
  snapshot.account = null;
  snapshot.largestAccounts = null;
  const risk = assess(snapshot);
  assert.equal(risk.checked, 1);
  assert.equal(risk.score, 100);
  assert.equal(risk.checks.find(check => check.id === 'liquidity')?.figure, '$0');
  assert.equal(risk.checks.find(check => check.id === 'valuation')?.level, 'unknown');
  snapshot.token.liquidity = null;
  assert.equal(assess(snapshot).score, null);
  assert.equal(assess(snapshot).level, 'unknown');
});

test('pool samples, concentration boundaries, and nonadjacent price dates are handled explicitly', () => {
  const snapshot = demoSnapshot();
  snapshot.token.liquidity = 250_000;
  snapshot.token.fdv = 6_250_000;
  snapshot.token.volume = 0;
  snapshot.pools = [];
  snapshot.account!.supply = '18446744073709551614';
  snapshot.largestAccounts = ['9223372036854775807'];
  snapshot.history!.closes = snapshot.history!.closes.map((close, index) => ({
    ...close, timestamp: close.timestamp + index * SECONDS_PER_DAY,
  }));
  const find = (id: string) => assess(snapshot).checks.find(check => check.id === id);
  assert.equal(find('liquidity')?.level, 'low');
  assert.equal(find('valuation')?.level, 'medium');
  assert.equal(find('turnover')?.level, 'medium');
  assert.equal(find('pools')?.level, 'high');
  assert.equal(find('age')?.level, 'unknown');
  assert.equal(find('concentration')?.figure, '50%');
  assert.equal(find('concentration')?.level, 'high');
  snapshot.account!.supply = '18446744073709551615';
  assert.equal(find('concentration')?.level, 'medium');
  assert.equal(find('volatility')?.level, 'unknown');
  snapshot.account!.supply = '1';
  assert.equal(find('concentration')?.level, 'unknown');
});
