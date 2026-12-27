import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

export async function readFareAccount(key) {
  try {
    const response = await fetch('https://serpapi.com/account.json?' + new URLSearchParams({ api_key: key }), { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return null;
    const { searches_per_month, plan_searches_left, total_searches_left, this_month_usage, plan_renewal_date } = await response.json();
    return { searches_per_month, plan_searches_left, total_searches_left, this_month_usage, plan_renewal_date };
  } catch { return null; }
}

export async function fareReservations(usagePath, month) {
  try { return (await readdir(join(usagePath, month), { withFileTypes: true })).filter(entry => entry.isDirectory() && /^\d+$/.test(entry.name)).length; }
  catch (error) { if (error.code === 'ENOENT') return 0; throw error; }
}

export function creditReconciliation(before, after, startReservations, endReservations) {
  const localAttempts = endReservations - startReservations;
  const valid = before && after && Number.isFinite(before.total_searches_left) && Number.isFinite(after.total_searches_left) &&
    before.plan_renewal_date === after.plan_renewal_date && before.total_searches_left >= after.total_searches_left;
  const providerCredits = valid ? before.total_searches_left - after.total_searches_left : null;
  return { localAttempts, providerCredits, difference: providerCredits === null ? null : localAttempts - providerCredits,
    before, after, scope: 'account-level interval', reconciled: providerCredits !== null };
}

// Account balances are global and may settle asynchronously. Keep evidence at the interval level rather than refunding attempt reservations.
const activeIntervals = new Map();

export async function measureFareCredits(usagePath, account, operation) {
  const interval = { overlapping: false };
  const active = activeIntervals.get(usagePath) ?? new Set();
  for (const other of active) { other.overlapping = true; interval.overlapping = true; }
  active.add(interval);
  activeIntervals.set(usagePath, active);
  const snapshot = async () => {
    try {
      const data = await account();
      return data ? Object.fromEntries(['searches_per_month', 'plan_searches_left', 'total_searches_left', 'this_month_usage', 'plan_renewal_date']
        .filter(key => data[key] !== undefined).map(key => [key, data[key]])) : null;
    } catch { return null; }
  };
  const startedAt = new Date().toISOString();
  const month = startedAt.slice(0, 7);
  let result;
  try {
    const startReservations = await fareReservations(usagePath, month);
    const before = await snapshot();
    try { result = await operation(before); }
    finally {
      try {
        const after = await snapshot();
        const endedAt = new Date().toISOString();
        const endReservations = await fareReservations(usagePath, month);
        const report = { startedAt, endedAt, ...interval, ...creditReconciliation(before, after, startReservations, endReservations) };
        if (endedAt.slice(0, 7) !== month) Object.assign(report, { providerCredits: null, difference: null, reconciled: false });
        if (result) result.creditAccounting = report;
        const directory = join(usagePath, 'accounting');
        await mkdir(directory, { recursive: true, mode: 0o700 });
        await writeFile(join(directory, `${startedAt.replaceAll(':', '-')}-${randomUUID()}.json`), JSON.stringify(report, null, 2), { mode: 0o600, flag: 'wx' });
      } catch (error) {
        if (result) result.creditAccounting = { ...result.creditAccounting, recordingError: error.code ?? 'ACCOUNTING_ERROR' };
      }
    }
  } finally {
    active.delete(interval);
    if (!active.size) activeIntervals.delete(usagePath);
  }
  return result;
}
