const prefix = 'tax-advisor.';

export function load(key) {
  try { return JSON.parse(localStorage.getItem(prefix + key)); } catch { return null; }
}
export function save(key, data) {
  try { localStorage.setItem(prefix + key, JSON.stringify(data)); } catch { /* Memory only. */ }
}

export function readBest() {
  const data = load('best-v1');
  if (!data || !Number.isInteger(data.best) || data.best < 0 || data.best > 20_000) return { best: 0, days: 0 };
  const days = Number.isInteger(data.days) && data.days >= 0 && data.days <= 1_000_000 ? data.days : 0;
  return { best: data.best, days };
}

export function writeBest(score) {
  const prev = readBest();
  const next = { best: Math.max(prev.best, score), days: prev.days + 1 };
  save('best-v1', next);
  return next;
}
