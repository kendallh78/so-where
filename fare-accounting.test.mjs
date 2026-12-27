import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createBudgetedSearch } from './live-verify.mjs';
import { creditReconciliation, measureFareCredits } from './fare-accounting.mjs';

test('credit reconciliation preserves reservations and detects unknown or reset account balances', () => {
  const before = { total_searches_left: 199, plan_renewal_date: '2027-01-16' };
  const after = { total_searches_left: 186, plan_renewal_date: '2027-01-16' };
  const result = creditReconciliation(before, after, 39, 55);
  assert.equal(result.localAttempts, 16);
  assert.equal(result.providerCredits, 13);
  assert.equal(result.difference, 3);
  assert.equal(creditReconciliation(before, null, 39, 55).providerCredits, null);
  assert.equal(creditReconciliation(before, { ...after, plan_renewal_date: '2027-02-16' }, 39, 55).providerCredits, null);
  assert.equal(creditReconciliation(before, { ...after, total_searches_left: 200 }, 39, 55).providerCredits, null);
});

test('concurrent reconciliations indicate overlapping account intervals and deduplicate actual provider reservations', async t => {
  const path = await mkdtemp(join(tmpdir(), 'so-where-accounting-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  let calls = 0;
  const search = createBudgetedSearch('fixture', path, 16, async () => { calls++; return {}; });
  const account = async () => ({ total_searches_left: 100 - calls, plan_renewal_date: 'fixture' });
  const run = () => measureFareCredits(path, account, () => search({ engine: 'google_flights_deals', departure_id: 'BOS' }));
  const [a,b] = await Promise.all([run(),run()]);
  assert.equal(calls, 1);
  assert.ok(a.creditAccounting.overlapping && b.creditAccounting.overlapping);
  assert.equal(a.creditAccounting.scope, 'account-level interval');
  assert.equal(b.creditAccounting.scope, 'account-level interval');
});
