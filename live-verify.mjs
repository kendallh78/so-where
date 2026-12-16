import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { quoteTrip, serpSearch } from './serpapi.mjs';

export const checkLimit = 5;
export const monthLimit = 25;

export function createLiveVerifier(key, usagePath, search = serpSearch) {
  const recent = new Map();
  return async (draft, options) => {
    const selection = JSON.stringify([draft.legs.map(({ from, to, depart }) => [from, to, depart]), options.bag,
      options.duration, options.flex, options.maxHours, options.minStay, options.deadline, options.overnight, options.selectedAreas]);
    const now = Date.now();
    for (const [id, saved] of recent) {
      if (saved.expires <= now) recent.delete(id);
    }
    if (recent.has(selection)) return recent.get(selection).result;

    let calls = 0;
    const result = quoteTrip(draft, options, async (parameters) => {
      if (calls >= checkLimit) throw Object.assign(new Error('This check reached its five-request limit.'), { code: 'FARE_LIMIT' });
      calls++;
      const month = join(usagePath, new Date().toISOString().slice(0, 7));
      await mkdir(month, { recursive: true, mode: 0o700 });
      for (let slot = 1; slot <= monthLimit; slot++) {
        try {
          await mkdir(join(month, String(slot)), { mode: 0o700 });
        } catch (error) {
          if (error.code === 'EEXIST') continue;
          throw error;
        }
        return search(key, parameters);
      }
      throw Object.assign(new Error('The private monthly limit of 25 fare requests has been reached.'), { code: 'FARE_LIMIT' });
    });

    recent.set(selection, { result, expires: now + 10 * 60_000 });
    try {
      return await result;
    } catch (error) {
      recent.delete(selection);
      throw error;
    }
  };
}
