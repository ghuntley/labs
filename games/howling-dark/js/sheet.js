// The character screen: rank, virtues, talents and arts.
import { TALENTS, SCHOOLS, ARTS, MAX_RANK, rankAt, rankOf, titleOf, points, spent, open, learn, autoBuild, perks, inSchool } from './rpg.js';
import { VIRTUES, VIRTUE_INFO, leading } from './campaign.js';
import { T } from './tuning.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fmt = n => Math.round(n).toLocaleString('en-US');

export const rankFrac = xp => { const r = rankOf(xp); return r >= MAX_RANK ? 1 : (xp - rankAt(r)) / (rankAt(r + 1) - rankAt(r)); };
export const rankLine = d => { const n = points(d.total, d.tal); return `Rank ${rankOf(d.total)} · ${n ? `${n} talent${n > 1 ? 's' : ''} to learn` : titleOf(rankOf(d.total))}`; };

// d is the save; v the virtues in force. change(patch, sound) stores an edit.
export function drawSheet(root, d, v, change) {
  const keep = document.activeElement?.dataset?.k, top = root.scrollTop;
  const xp = d.total, r = rankOf(xp), left = points(xp, d.tal), K = perks(d.tal, v, r);
  const btn = (cls, k, f) => { const b = el('button', cls); b.dataset.k = k; b.onclick = f; return b; };

  const head = el('div', 'sheethead'), no = el('div', 'rankno'), bar = el('div', 'bar'), fill = el('i');
  no.append(el('span', '', String(r))); fill.style.setProperty('--v', rankFrac(xp)); bar.append(fill);
  head.append(no, el('h3', '', `${titleOf(r)} · Rank ${r}`), bar, el('div', 'note', r >= MAX_RANK ? `${fmt(xp)} renown · the highest rank` : `${fmt(xp)} / ${fmt(rankAt(r + 1))} renown to the next rank`));

  const stats = el('div', 'sheetstats');
  for (const [k, val] of [['Health', Math.round(K.hp)], ['Shield', Math.round(K.shield)], ['Damage', `${Math.round(K.dmg * 100)}%`], ['Parry window', `${Math.round((T.parryWindowS + K.window) * 1000)} ms`]]) { const s = el('span', '', k + ' '); s.append(el('b', '', String(val))); stats.append(s); }
  for (const g of VIRTUES) stats.append(el('span', 'v-' + g, `${VIRTUE_INFO[g].icon} ${VIRTUE_INFO[g].name} ${v[g] || 0}`));

  const tools = el('div', 'sheetbar'), row = el('div', 'row');
  const auto = btn('', 'auto', () => change({ tal: autoBuild(xp, d.tal, leading(v) || 'valor') }, 'right')); auto.textContent = 'Choose for me'; auto.disabled = !left;
  const reset = btn('', 'reset', () => change({ tal: 0 }, 'page')); reset.textContent = 'Unlearn all'; reset.disabled = !spent(d.tal);
  row.append(auto, reset);
  tools.append(el(left ? 'strong' : 'span', left ? '' : 'note', left ? `${left} talent point${left > 1 ? 's' : ''} to spend` : r >= MAX_RANK ? 'Every talent is learned.' : 'Earn renown in each chapter to rise in rank.'), row);

  const arts = el('div', 'arts');
  ARTS.forEach((a, i) => {
    const b = btn('art', 'art' + i, () => change({ art: i }, 'draw')); b.setAttribute('aria-pressed', String(d.art === i));
    b.append(el('b', 'v-' + a.g, `${VIRTUE_INFO[a.g].icon} ${a.name}`), el('small', '', a.text)); arts.append(b);
  });

  const schools = el('div', 'schools');
  for (const g of VIRTUES) {
    const s = el('section', 'school'), list = el('div', 'list');
    s.append(el('h3', 'v-' + g, `${VIRTUE_INFO[g].icon} ${SCHOOLS[g].name}`), el('p', '', SCHOOLS[g].text), list);
    for (const t of TALENTS.filter(t => t.g === g)) {
      const have = !!(d.tal & t.bit), ok = open(d.tal, t), can = !have && ok && left > 0;
      const b = btn('talent ' + (have ? 'have' : can ? 'can' : ''), t.id, () => { const m = learn(xp, d.tal, t.id); if (m !== d.tal) change({ tal: m }, 'virtue'); });
      b.disabled = !can;
      const name = el('b', '', t.name), need = t.tier - inSchool(d.tal, g);
      name.append(el('i', '', have ? '✓ Learned' : can ? 'Learn' : ok ? '' : `${need} more here`));
      b.append(name, el('small', '', t.text)); list.append(b);
    }
    schools.append(s);
  }
  root.replaceChildren(head, stats, el('h3', '', 'Art'), el('p', 'note', 'Spend a full measure of resolve in battle.'), arts, el('h3', '', 'Talents'), tools, schools);
  root.scrollTop = top;
  if (keep) { const f = root.querySelector(`[data-k="${keep}"]`); (f && !f.disabled ? f : root.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true }); }
}
