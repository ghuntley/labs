// The crawler menu: stats, gear, skills, awards, party, ratings, map, codex.
import { STATS, STAT_NAMES, STAT_HELP, ITEMS, SKILLS, DSKILLS, ABILITIES, FEATS, CAST } from '../core/data.js';
import * as S from '../core/state.js';
import * as N from '../core/net.js';
import { CHAPTERS } from '../story/chapters.js';
import { icon } from './icons.js';
import { drawMap } from './hud.js';
import { $, esc, el, btn, show, cls, boxName, tierCol, itemIcon, speaker } from './dom.js';
import { spokenChoice } from '../core/spoken.js';

const TABS = [['stats', 'Stats'], ['gear', 'Inventory', 'inventory'], ['skills', 'Skills'], ['awards', 'Awards'], ['party', 'Party'], ['ratings', 'Ratings', 'style'], ['map', 'Map'], ['codex', 'Codex'], ['recap', 'Story so far'], ['accounts', 'Accounts', 'accounts'], ['history', 'History', 'history']];
const GROUPS = [['gear', 'Equipment'], ['use', 'Consumables'], ['ammo', 'Ammunition'], ['tome', 'Tomes'], ['pass', 'Passes'], ['quest', 'Quest items'], ['junk', 'Miscellaneous']];
const kv = rows => `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const pct = v => Math.round(v * 100) + '%';

// Every item the story has handed over so far.
function history(g) {
  const got = new Map();
  const add = (id, n, ch) => { if (!ITEMS[id]) return; const h = got.get(id) || { id, n: 0, ch }; h.n += n; got.set(id, h); };
  for (const c of CHAPTERS) {
    if (c.n > g.ch.n) break;
    c.beats.forEach((b, i) => { if (c.n === g.ch.n && i >= g.bi) return; for (const x of S.allCmds(b)) { if (x[0] === 'give') add(x[1], x[2] ?? 1, c.n); const bx = x[0] === 'ach' ? x[3] : ['box', 'dbox', 'fill'].includes(x[0]) ? x[1] : null; if (bx) for (const [id, n] of bx.items) add(id, n, c.n); } });
  }
  return [...got.values()];
}

export class Menu {
  constructor(o) { this.o = o; $('menuclose').onclick = () => this.close(); }
  open(g, coop) { this.g = g; this.coop = coop; this.tab = g.menuTab || 'stats'; this.render(); $('menubody').scrollTop = 0; }
  close() { this.g?.closeMenu(); }
  tabs() { const g = this.g, q = g.goal; return TABS.filter(([id, , f]) => !f || S.has(g.s, f) || (q?.kind === 'menu' && q.tab === id) || this.tab === id); }
  go(id) { this.tab = id; this.o.sound('click'); this.render(); $('menubody').scrollTop = 0; }
  step(d) { const t = this.tabs(), i = t.findIndex(x => x[0] === this.tab); this.go(t[(i + d + t.length) % t.length][0]); }
  act(fn) { const y = $('menubody').scrollTop, f = document.activeElement?.dataset?.k; fn(); this.render(); $('menubody').scrollTop = y; if (f) $('menubody').querySelector(`[data-k="${f}"]`)?.focus({ preventScroll: true }); }

  render() {
    const g = this.g, q = g.goal, goal = q?.kind === 'menu' && !q.done ? q : null;
    $('tabs').replaceChildren(...this.tabs().map(([id, name]) => { const b = btn(name, () => this.go(id), goal?.tab === id && this.tab !== id ? 'want' : ''); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === this.tab)); b.dataset.tab = id; return b; }));
    $('tabs').querySelector('[aria-selected=true]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    const ok = g.menuReady();
    show($('menugoal'), !!goal); cls($('menugoal'), 'ok', ok);
    if (goal) $('menugoal').textContent = ok ? (goal.want.length ? 'Equipped. Close the menu to continue.' : 'Take a look around, then close the menu to continue.') : `${goal.text}: ${goal.want.filter(id => !S.worn(g.s, id)).map(id => ITEMS[id].name).join(', ')}`;
    $('menuclose').textContent = goal && ok ? 'Continue' : 'Close';
    const body = $('menubody'); body.replaceChildren(); body.dataset.tab = this.tab;
    (this[this.tab] || this.stats).call(this, body, g, g.s);
  }
  add(body, h) { body.insertAdjacentHTML('beforeend', h); }

  stats(body, g, s) {
    const D = g.D, free = S.freePts(s), cols = el('div', 'cols'), L = el('div'), R = el('div');
    this.add(L, `<h3>Carl · Level ${s.lvl}</h3><p class="note">${free ? `<b style="color:var(--green)">${free} point${free > 1 ? 's' : ''} to spend.</b> ` : ''}${S.banked(s)} more points are banked until race and class selection on floor three.</p>`);
    for (const k of STATS) {
      const r = el('div', 'stat', `<div>${STAT_NAMES[k]}<small>${STAT_HELP[k]}</small></div><b class="${D.st[k] > S.BASE[k] ? 'up' : ''}">${D.st[k]}</b>`);
      const b = btn('+', () => this.act(() => { if (g.assign(k)) this.o.sound('select'); })); b.disabled = !free; b.dataset.k = k; b.setAttribute('aria-label', `Add a point to ${STAT_NAMES[k]}`);
      r.append(b); L.append(r);
    }
    if (S.spent(s)) { const b = btn('Refund points', () => this.act(() => { g.respec(); this.o.sound('click'); })); b.style.marginTop = '12px'; L.append(b); }
    this.add(R, '<h3>Condition</h3>' + kv([['Health', `${Math.ceil(g.carl.hp)} / ${D.hp}`], ['Mana', D.mana], ['Experience', `${Math.floor(s.xp)} / ${S.xpNeed(s.lvl)}`], ['Punch', Math.round(D.punch)], ['Powerful Strike', Math.round(D.heavy)], ['Kick and stomp', Math.round(D.kick)], ['Explosives', Math.round(D.bomb)], ['Critical chance', pct(D.crit)], ['Armor', pct(D.armor)], ['Regeneration', (D.regen * 100).toFixed(1) + '% / s'], ['Hype gain', pct(D.hypeK)], ['Kills', s.kills], ['Boss stars', `${s.stars.bronze} bronze · ${s.stars.silver} silver`]]));
    cols.append(L, R); body.append(cols);
  }

  gear(body, g, s) {
    const free = g.freeBoxes();
    if (s.boxes.length) {
      this.add(body, '<h3>Loot boxes</h3>');
      const grid = el('div', 'grid');
      for (const b of s.boxes) { const d = el('div', 'item', `${icon('chest', tierCol(b.tier))}<div><b>${esc(boxName(b))}</b><small>${b.who === 'donut' ? "Donut's · " : ''}${b.x ? (g.safe ? 'Ready to open' : 'Opens in any safe room') : 'Opens when the story reaches a safe room'}</small></div>`); d.style.setProperty('--i', tierCol(b.tier)); grid.append(d); }
      body.append(grid);
      if (free) { const b = btn(`Open ${free} bonus box${free > 1 ? 'es' : ''}`, () => g.openFree(), 'primary'); b.style.marginTop = '10px'; b.id = 'menuopen'; body.append(b); }
    }
    const want = g.goal?.kind === 'menu' && !g.goal.done ? g.goal.want : [];
    for (const [kind, name] of GROUPS) {
      const ids = Object.keys(s.inv).filter(id => ITEMS[id]?.kind === kind);
      if (!ids.length) continue;
      if (s.skills.value) ids.sort((a, b) => ITEMS[b].val - ITEMS[a].val);
      ids.sort((a, b) => (want.includes(b) && !S.worn(s, b)) - (want.includes(a) && !S.worn(s, a)));
      this.add(body, `<h3>${name}</h3>`);
      const grid = el('div', 'grid');
      for (const id of ids) {
        const it = ITEMS[id], worn = S.worn(s, id), n = s.inv[id];
        const d = el('div', `item${worn ? ' worn' : ''}${want.includes(id) && !worn ? ' want' : ''}`, `${itemIcon(id)}<div><b>${esc(it.name)}${n > 1 ? ` ×${n}` : ''}</b><small>${it.who === 'donut' ? 'Donut · ' : ''}${esc(it.desc)}</small></div>`);
        d.style.setProperty('--i', tierCol(it.tier));
        let b;
        if (it.slot && !(worn && it.who === 'donut')) b = btn(worn ? 'Remove' : 'Equip', () => this.act(() => g.toggleGear(id)), worn ? '' : want.includes(id) ? 'primary' : '');
        else if (it.slot) d.append(el('small', '', 'Worn'));
        else if (it.use) b = btn('Use', () => this.act(() => { if (!g.useItem(id)) this.o.sound('refuse'); }));
        if (b) { b.dataset.k = id; d.append(b); }
        grid.append(d);
      }
      body.append(grid);
    }
    if (!Object.keys(s.inv).length) this.add(body, '<p class="note">Empty pockets.</p>');
  }

  skills(body, g, s) {
    const row = (ic, n, d, v) => `<div class="item">${icon(ic)}<div><b>${esc(n)}</b><small>${esc(d)}</small></div>${v !== undefined ? `<b>${v}</b>` : ''}</div>`;
    this.add(body, '<h3>Skills</h3><div class="grid">' + Object.entries(s.skills).filter(([k]) => SKILLS[k]).sort((a, b) => b[1] - a[1]).map(([k, v]) => row('star2', SKILLS[k][0], SKILLS[k][1], v)).join('') + '</div>');
    const ab = [...s.learned, ...(S.has(s, 'style') ? ['taunt'] : [])].filter(a => ABILITIES[a]);
    if (ab.length) this.add(body, '<h3>Abilities</h3><div class="grid">' + ab.map(a => { const A = ABILITIES[a]; return row(A.icon, A.name, A.desc + (A.mana ? ` ${A.mana} mana.` : '') + (A.donut ? ' Cast by Donut.' : '')); }).join('') + '</div>');
    this.add(body, '<h3>Moves</h3><div class="grid">' + row('fist', 'Combo', 'Punch, punch, kick. The third hit lands hardest.') + row('heavy', 'Powerful Strike', 'A heavy blow that interrupts most wind-ups.') + row('foot', 'Stomp', 'Hits and stuns everything around you. Extra damage to small mobs.') + row('roll', 'Dodge roll', 'Roll through an attack at the last moment for hype and double damage.') + '</div>');
  }

  awards(body, g, s) {
    const feats = Object.keys(FEATS);
    this.add(body, `<h3>Achievements · ${s.ach.length + s.feats.length} of ${S.ACH.length + feats.length}</h3>`);
    const entry = (t, d, tier, kind) => { const e = el('div', 'entry', `<b>${esc(t)}</b><p>${esc(d)}</p>${tier ? `<em>${esc(boxName({ tier, kind }))}</em>` : ''}`); e.style.setProperty('--i', tierCol(tier)); if (this.o.canPlay?.('ach', d)) { const b = btn('▶ Listen', () => this.o.play('ach', d), 'listen'); b.setAttribute('aria-label', `Listen to ${t}`); e.append(b); } body.append(e); };
    for (const f of [...s.feats].reverse()) if (FEATS[f]) entry(...FEATS[f]);
    for (const i of [...s.ach].reverse()) { const a = S.ACH[i]; if (a) entry(a.title, a.text, a.box?.tier, a.box?.kind); }
    const left = feats.filter(f => !s.feats.includes(f));
    if (left.length) this.add(body, `<h3>Still out there</h3><p class="note">${left.length} hidden achievements reward the way you fight. Experiment.</p>`);
  }

  party(body, g, s) {
    this.add(body, `<h3>${S.has(s, 'court') ? 'The Royal Court of Princess Donut' : 'Party'}</h3>`);
    const cols = el('div', 'cols'), st = o => kv(STATS.map(k => [STAT_NAMES[k], o[k]]));
    const card = (who, h) => { const m = el('div', 'member', `<h3>${esc(CAST[who]?.[0] || who)}</h3>${h}`); m.style.setProperty('--c', CAST[who]?.[1] || '#fff'); cols.append(m); };
    if (S.has(s, 'awake') || S.knows(s, 'missile')) card('donut', `<p class="note">Party leader · Level ${s.lvl} · Enhanced Growth assigns her points</p>${st(g.DD.st)}<br>${kv([['Health', g.DD.hp], ['Mana', g.DD.mana], ...Object.entries(s.dskills).filter(([k]) => DSKILLS[k]).map(([k, v]) => [DSKILLS[k][0], v])])}`);
    else card('donut', '<p class="note">Pet. Tortoiseshell Persian. Unimpressed.</p>');
    card('carl', `<p class="note">${S.has(s, 'court') ? 'Royal Bodyguard' : 'Crawler #4,122'} · Level ${s.lvl}</p>${st(g.D.st)}`);
    if (S.has(s, 'mongo')) card('mongo', `<p class="note">${S.has(s, 'bonded') ? 'Royal Steed. Bonded to Donut and fighting at your side.' : 'Unbonded pet. Bites.'}</p>`);
    for (const e of g.ents) if (e.ally && e.nid && e.nid !== 'mongo') card(e.nid, '<p class="note">Fighting alongside you.</p>');
    body.append(cols);
    const co = this.coop;
    if (co && co.peers.size) {
      this.add(body, `<h3>Other crawlers${co.live ? ' · live' : ''}</h3>` + kv([...co.peers.values()].map(p => [esc(p.name) + (p.ai ? ' <small>(AI)</small>' : ''), `Chapter ${p.ch} · Level ${p.lvl}`])));
      this.add(body, `<p class="note">${co.w.kills} kills across the crawl. Shared hype ${Math.round(co.w.hype / N.R.hypeGoal * 100)}%.</p>`);
    }
  }

  ratings(body, g, s) {
    const v = s.views;
    this.add(body, '<h3>Ratings</h3><div class="big3">' + [['eye', 'Views', v[0]], ['user', 'Followers', v[1]], ['heart', 'Favorites', v[2]]].map(([i, n, x]) => `<div>${icon(i)}<b>${S.fmt(x)}</b><span class="lbl">${n}</span></div>`).join('') + '</div>');
    if (!v[0]) this.add(body, '<p>No live audience yet. Build hype for the highlight reel and the numbers will follow once the show airs.</p>');
    this.add(body, kv([['Hype', Math.round(g.hype) + '%'], ['Hype gain', pct(g.D.hypeK)], ['Crawl score', s.score.toLocaleString('en-US')]]) + '<h3>How to play to the crowd</h3><ul><li>Kills, critical hits and multi-kills build hype.</li><li>Perfect dodges and showboating build it faster.</li><li>Bold answers in conversation pay off too.</li><li>Fill the meter to become a Fan Favorite: bonus damage, a heal and a sponsor box.</li></ul>');
  }

  map(body, g, s) {
    this.add(body, `<h3>Floor ${g.ch.floor} · ${esc(g.ch.title)}</h3>`);
    const c = el('canvas'); c.id = 'bigmap'; c.width = 640; c.height = 400; body.append(c); drawMap(c, g, 0, 0);
    this.add(body, '<div class="legend">' + [['#50f080', '▲ You'], ['#ff9a30', '● Donut'], ['#5aa0ff', '● Crawlers'], ['#f0f0f0', '● NPCs'], ['#ff4040', '● Mobs'], ['#ffc94a', '◆ Objective']].map(([c, t]) => `<span style="color:${c}">${t}</span>`).join('') + '</div>');
    if (S.count(s, 'fieldguide')) this.add(body, '<p class="note">Your Borough Field Guide lists the neighbors: mostly things with teeth.</p>');
  }

  codex(body, g, s) {
    this.add(body, `<h3>Codex · ${s.codex.length} of ${S.CODEX.length}</h3>` + [...s.codex].reverse().map(i => S.CODEX[i]).filter(Boolean).map(c => `<div class="entry"><b>${esc(c.title)}</b> <small style="display:inline">Chapter ${c.ch}</small><p>${esc(c.text)}</p></div>`).join(''));
  }

  /** Everything said in this chapter so far, including lines that were skipped. */
  recap(body, g) {
    this.add(body, `<h3>Chapter ${g.ch.n} · ${esc(g.ch.title)}</h3>`);
    const lines = [];
    g.ch.beats.forEach((b, i) => {
      if (i > g.bi) return;
      const over = i < g.bi || (g.goal?.done && g.mode !== 'talk');
      const add = x => { if (x[0] === 'say') lines.push([x[1], x[2]]); else if (x[0] === 'card' || x[0] === 'ach') lines.push([x[0], x[2], x[1]]); };
      for (const x of [...(b.start || []), ...(b.pre || [])]) add(x);
      if (!over) return;
      for (const t of b.tg || []) add(t[1]);
      const ch = b.ch?.[g.chose[i] ?? 0];
      if (ch) { const s = spokenChoice(ch); if (s) lines.push(s); add(ch[2]); }
      for (const x of [...(b.mid || []), ...(b.post || [])]) add(x);
    });
    if (!lines.length) this.add(body, '<p class="note">Nothing has been said yet.</p>');
    for (const [who, t, title] of lines.reverse()) {
      const [name, col] = speaker(who), e = el('div', 'entry', `${name || title ? `<b style="color:${col}">${esc(title || name)}</b>` : ''}<p>${who === 'n' ? `<i>${esc(t)}</i>` : esc(t)}</p>`);
      if (this.o.canPlay?.(who, t)) { const b = btn('▶ Listen', () => this.o.play(who, t), 'listen'); b.setAttribute('aria-label', `Listen to ${title || name || 'narration'}`); e.append(b); }
      body.append(e);
    }
  }

  accounts(body, g, s) {
    const k = s.tally.jug || 4, fee = Math.ceil(2 + k * 0.25);
    this.add(body, "<h3>Creator's Fee</h3>" + kv([["Carl's Jug O' Boom", '1 gold per kill'], ['Licensed kills', k], ['Gross earnings', k + ' gold'], ['Cash-out fee', fee + ' gold'], ['Net', Math.max(0, k - fee) + ' gold'], ['Wallet', s.gold + ' gold']]) + '<p class="note">The Syndicate thanks you for your entrepreneurial spirit.</p>');
  }

  history(body, g) {
    const h = history(g).sort((a, b) => ITEMS[b.id].val - ITEMS[a.id].val);
    this.add(body, '<h3>Inventory history, by value</h3><div class="grid">' + h.map(o => { const it = ITEMS[o.id]; return `<div class="item" style="--i:${tierCol(it.tier)}">${itemIcon(o.id)}<div><b>${esc(it.name)}</b><small>Chapter ${o.ch}${o.n > 1 ? ` · ×${o.n}` : ''}${S.count(g.s, o.id) ? '' : ' · gone'}</small></div><b>${it.val}</b></div>`; }).join('') + '</div>');
  }
}
