import { createHash, randomBytes } from 'node:crypto';

export const DAY = 86_400_000;
export const random = (bytes = 16) => randomBytes(bytes).toString('hex');
export const hash = value => createHash('sha256').update(value).digest('hex');
export const name = id => `Guest-${id.slice(0, 8).toUpperCase()}`;
export const slug = s => typeof s === 'string' && /^[a-z0-9-]{1,40}$/.test(s);
export const lookup = (table, id) => slug(id) && table && Object.hasOwn(table, id) ? table[id] : fail(404, 'not_found');

export class Problem extends Error {
  constructor(status, code, extra) {
    super(code);
    this.status = status;
    this.code = code;
    Object.assign(this, extra);
  }
}
export function fail(status, code, extra) { throw new Problem(status, code, extra); }
export function check(ok, status = 422, code = 'invalid', extra) { if (!ok) fail(status, code, extra); }

// Use the same bounded token buckets for HTTP, upgrades and invite guesses.
export function limiter(now) {
  const buckets = new Map();
  function take(key, max, window = 60_000) {
    const time = now();
    const last = buckets.get(key);
    if (!last && buckets.size >= 8192) fail(503, 'busy');
    const left = last ? Math.min(max, last.left + Math.max(0, time - last.time) * max / window) : max;
    if (left < 1) fail(429, 'rate_limited', { retryAfterMs: Math.ceil((1 - left) * window / max) });
    buckets.set(key, { left: left - 1, time });
  }
  take.prune = () => {
    const cutoff = now() - 60_000;
    for (const [key, bucket] of buckets) if (bucket.time < cutoff) buckets.delete(key);
  };
  return take;
}
