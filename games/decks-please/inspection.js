import { compare, pages, rules } from './rules.js';
import { tuning } from './tuning.js';

// Index the printed locations, not the currently mounted fields. A pin can be
// under another page of the same document or in a different folder on mobile.
export const locations = new Map();
pages.forEach((doc, i) => doc.forEach(([, ...fields], page) => {
  for (const field of fields) locations.set(field, { doc: i, page });
}));
for (const r of rules) locations.set(`r${r.id}`, { doc: 2, page: r.week - 51 });

export function selectEvidence(deal, week, picked, field, questioned, pins = tuning.evidencePins.enabled) {
  if (picked.includes(field)) return { picked: pins ? picked.filter(key => key !== field) : [] };
  if (picked.length !== 1) return { picked: picked.length && !pins ? [] : [field] };

  const pair = [picked[0], field];
  const { rule, kind } = compare(deal, week, ...pair);
  if (rule && !questioned.includes(rule.id)) return { picked: pair, finding: rule, kind };
  return { picked: pins ? picked : [], kind: rule ? 'recorded' : kind };
}
