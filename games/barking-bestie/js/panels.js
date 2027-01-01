// Every tab of the kennel console.
import * as C from './content.js';
import { E, T } from './tuning.js';
import { B, BARS, ITEMS, TAG, nextTimeJump, zoneKibble } from './sim.js';
import { bossLook } from './combat.js';
import { bossInfo } from './bosses.js';
import { fmt, mult, pct, dur } from './util.js';
import { icon } from './icons.js';
import { esc } from './ui.js';
import { rankText } from './save.js';
import { wornSet } from './view.js';
import { K } from './pack.js';

export const fxText = (fx, k = 1) => Object.entries(fx).map(([s, v]) => `+${pct(v * k)} ${C.STATS[s]}`).join(', ');
export function oddsTag(o) {
  const [c, t] = o >= 8 ? [4, 'Trivial'] : o >= 2 ? [3, 'Easy'] : o >= 1.1 ? [2, 'Fair'] : o >= 0.6 ? [1, 'Risky'] : [0, 'Deadly'];
  return `<span class="odds o${c}">${['✖', '▲', '●', '✔', '✔✔'][c]} ${t}</span>`;
}
const head = (title, col, extra = '') => `<div class="ph" style="--c:${col}"><h2>${title}</h2><span class="sp"></span>${extra}</div>`;
const stat = (u, label, fn, cls = '') => `<div class="stat"><small>${label}</small>${u.t(fn, cls, 'b')}</div>`;
const RES = ['Zoomies', 'Mojo'], RC = ['var(--z)', 'var(--m)'];

// One allocation track.
function track(u, A, id, name, info, o = {}) {
  const g = A.g, s = g.s, b = BARS[id], col = RC[b.res];
  const rate = () => { const e = g.eta(id); if (!isFinite(e)) return s.alloc[id] ? '…' : 'idle'; const per = b.g === 'train' ? g.barRate(id).flat : 0; return per >= 1 ? `${fmt(per)}/s` : dur(e); };
  const stalled = () => { if (!s.alloc[id]) return false; const c = g.levelCost(id); return c > s.kibble; };
  const cls = () => (stalled() ? 'stall' : s.alloc[id] && ((b.g === 'train' && s.alloc[id] >= g.trainCap(b.i)) || g.eta(id) < 0.15 && s.alloc[id]) ? 'max' : '');
  const manual = () => { if (b.g === 'train' && s.auto.train && g.shopN('auto')) { s.auto.train = 0; A.toast('Auto-train paused while you steer.', '', 'Training'); } };
  return `<div class="card trk" style="--c:${col}" data-bar="${b.g}${b.i}">
    <div class="meta"><span class="ttl">${name}</span>${u.t(() => (o.lv ? o.lv() : `Lv ${fmt(s.lv[id])}`), 'num sub')}${u.t(info, 'fx')}</div>
    <div class="ctl">${u.btn('−', () => { manual(); return g.pull(id, A.step(b.res, id, true)) > 0; }, { cls: 'sm', hold: 1, id: `m${id}`, title: `Remove ${RES[b.res]}` })}
      ${u.t(() => fmt(s.alloc[id]), '', 'output')}
      ${u.btn('+', () => { manual(); return g.give(id, A.step(b.res, id)) > 0; }, { cls: 'sm', hold: 1, id: `p${id}`, title: `Add ${RES[b.res]}`, can: () => s.res[b.res] >= 1 && s.alloc[id] < g.barMax(id) })}</div>
    <div class="ln">${u.bar(() => (b.g === 'wish' ? s.wishP : s.pr[id]), col, cls)}${u.t(() => (stalled() ? 'need kibble' : rate()))}${o.right ? u.t(o.right, 'kc') : ''}</div></div>`;
}

function shopGrid(u, A, kind) {
  const g = A.g, s = g.s, [defs, arr, cur, cn] = { shop: [C.SHOP, s.shop, 'treats', 'Treats'], perk: [C.PERKS, s.perks, 'claws', 'Claws'], quirk: [C.QUIRKS, s.quirks, 'qp', 'Fetch Points'] }[kind];
  const n = A.buyN;
  const seg = `<div class="row">${[1, 10, 0].map(k => u.btn(k ? `×${k}` : 'Max', () => { A.buyN = k; }, { cls: 'sm', on: () => A.buyN === k })).join('')}</div>`;
  const cost = i => { const d = defs[i]; if (!n) { const m = g.maxBuy(kind, i); return m.n ? m : { n: 1, tot: g.price(d, arr[i]) }; } let tot = 0, k = 0; while (k < n && arr[i] + k < (d.max ?? 9999)) tot += g.price(d, arr[i] + k++); return { n: k, tot }; };
  return { seg, html: `<div class="grid">${defs.map((d, i) => {
    if (d.req && !g.has(d.req)) return '';
    const maxed = arr[i] >= (d.max ?? 9999);
    return `<div class="card ${maxed ? 'dim' : ''}"><div class="row nw"><span class="ttl grow">${d.name}</span>${u.t(() => `${arr[i]}${d.max ? '/' + d.max : ''}`, 'sub num')}</div>
      <div class="sub">${d.desc || ''}${d.fx && Object.keys(d.fx).length ? `<span class="fx">${d.desc ? ' · ' : ''}${fxText(d.fx)}</span>` : ''}</div>
      ${maxed ? '<span class="pill" style="--c:var(--gold)">Maxed</span>' : u.btn('', () => g.buy(kind, i, n || 500) > 0, { id: `${kind}${i}`, hold: n === 1, can: () => s[cur] >= g.price(d, arr[i]), label: () => { const c = cost(i); return `${c.n > 1 ? `Buy ${c.n} · ` : ''}${fmt(Math.ceil(c.tot))} ${cn}`; } })}</div>`;
  }).join('')}</div>` };
}
const maxedKey = (defs, arr) => defs.map((d, i) => (arr[i] >= (d.max ?? 9999) ? 1 : 0)).join('');

export const GROUPS = [['Fight', ['train', 'invade', 'hunt', 'gear', 'fiend', 'tower']], ['Grow', ['rebirth', 'shop', 'forge', 'stash', 'drool', 'tape', 'hole']], ['Legacy', ['bgu', 'chal', 'grove', 'dig', 'scruff', 'fetch', 'mix', 'wish']], ['Together', ['pack', 'log']]];
export const COLORS = { train: '#ffb86a', invade: '#ff6a7a', hunt: '#7ad88a', gear: '#f0d8a0', fiend: '#ff4a4a', tower: '#6ae8ff', rebirth: '#ffe08a', shop: '#ff8aa8', forge: '#ff9a4a', stash: '#e0a060', drool: '#8ac8ff', tape: '#ff7ad0', hole: '#c8a888', bgu: '#8affc8', chal: '#ffd23a', grove: '#ffb02a', dig: '#d8b080', scruff: '#e8e0d0', fetch: '#c8e85a', mix: '#ff8a6a', wish: '#c8b0ff', pack: '#7af0c0', log: '#c8b8d0' };

export const PANELS = {
  // ------------------------------------------------------------------ training
  train: { alloc: 1,
    key: g => B.train.map((_, i) => +g.trainOpen(i)).join('') + g.shopN('auto'),
    render(u, A) {
      const g = A.g, s = g.s;
      const side = sd => C.TRAINING.map((t, i) => {
        if (t.side !== sd) return '';
        if (!g.trainOpen(i)) return g.trainOpen(i - 2) ? `<div class="card dim sub">${icon('lock')} <b>${t.name}</b> opens at ${fmt(t.need)} levels of ${C.TRAINING[i - 2].name}${t.skill >= 0 && !g.hasSkill(t.skill) ? ` · teaches <b>${C.SKILLS[t.skill].name}</b>` : ''}</div>` : '';
        return track(u, A, B.train[i], t.name, () => `+${fmt(t.base * s.lv[B.train[i]] ** E.trainExp)}`, { lv: () => `Lv ${fmt(s.lv[B.train[i]])} · cap ${fmt(g.trainCap(i))}` });
      }).join('');
      return head('Obedience School', COLORS.train, u.btn('Split evenly', () => { for (const id of B.train) g.pull(id); g.autoTrain(); return true; }, { cls: 'sm', id: 'split' }))
        + `<p class="lede">Pour <b class="zc">Zoomies</b> into training to raise <b>Bite</b> and <b>Grit</b>. Fill a track to its cap for full speed. Each life lowers the caps of tracks you trained hard.</p>
        <div class="stats">${stat(u, 'Bite', () => fmt(g.st.bite), 'gold')}${stat(u, 'Grit', () => fmt(g.st.grit), 'cc')}${stat(u, 'Multiplier', () => mult(g.st.bossMult))}</div>
        ${g.shopN('auto') ? u.tog('Self-Walking Leash (auto-train)', () => s.auto.train, v => { s.auto.train = +v; }) : ''}
        <h3><span>${icon('fang')} Bite</span></h3>${side(0)}<h3><span>${icon('shield')} Grit</span></h3>${side(1)}`;
    } },

  // ------------------------------------------------------------------ invasion
  invade: {
    key: g => `${g.s.boss}|${g.a.mode}|${g.shopN('pounce')}`,
    render(u, A) {
      const g = A.g, s = g.s;
      if (s.boss >= E.maxBoss) return head('The Invasion', COLORS.invade) + '<p class="lede">Every last demon has been bonked. The ladder ends here. For now.</p>';
      const n = s.boss + 1, b = bossInfo(n), st = g.bossStat(n);
      const unlocks = k => [...C.FEATURES.filter(f => f.boss === k).map(f => f.name), ...C.ZONES.filter(z => z.boss === k).map(z => z.name), ...C.FIENDS.filter(f => f.boss === k).map(f => 'Archfiend: ' + f.name), ...C.FORGE.filter((f, i) => i && f.boss === k).map(f => 'Forge: ' + f.name)];
      const next = []; for (let k = n; k <= Math.min(E.maxBoss, n + 40) && next.length < 6; k++) if (k > n && (unlocks(k).length || k < n + 3)) next.push(k);
      const fighting = g.a.mode === 'boss';
      return head('The Invasion', COLORS.invade, `<span class="pill" style="--c:${g.D.col}">${g.D.name}</span>`)
        + `<p class="lede">Climb the ladder of demon bosses. Beaten bosses raise your next <b>WOOF</b>, pay <b class="tc">Treats</b> and open new parts of the island.</p>
        <div class="card hl"><div class="hero">${u.por('cat', bossLook(n), { cls: 'lg', px: 200, hiss: 0.5 })}<div class="grow"><div class="sub">Boss ${n}${n > s.bestD[s.diff] ? ' · <span class="gold">first win pays triple</span>' : ''}</div><div class="ttl" style="font-size:1.3em">${esc(b.name)}</div><p class="quote">${esc(b.taunt)}</p>
        <div class="sub num">Attack ${fmt(st.atk)} · Defence ${fmt(st.def)} · Health ${fmt(st.hp)}</div><div class="sub">${g.bossTreats(n) ? `Reward <span class="tc">${fmt(g.bossTreats(n) * g.st.treat * (n > s.bestD[s.diff] ? 3 : 1))} Treats</span>` : 'No treats. Only glory.'}${unlocks(n).length && n > s.best ? ` · Unlocks <span class="cc">${unlocks(n).join(', ')}</span>` : ''}</div></div></div>
        <div class="row" style="margin-top:10px">${fighting ? u.btn('Retreat', () => { g.leave(); return true; }, { cls: 'danger' }) : u.btn('Fight!', () => g.fightBoss(false), { cls: 'primary', id: 'fight1' }) + u.btn('Fight onward', () => g.fightBoss(true), { id: 'fightN', title: 'Keep fighting until a boss looks too strong' })}
        ${u.btn('', () => g.nuke() > 0, { cls: 'cool', can: () => g.canNuke(), label: () => { let k = 0; while (k < 200 && g.canNuke(s.boss + 1 + k)) k++; return k ? `Zoom through ${k}` : 'Zoom through'; }, title: 'Instantly beat every boss you outclass fourfold' })}
        <span class="sp"></span>${u.h(() => oddsTag(g.bossOdds()))}</div></div>
        <div class="stats">${stat(u, 'Your Bite', () => fmt(g.st.bite), 'gold')}${stat(u, 'Your Grit', () => fmt(g.st.grit), 'cc')}${stat(u, 'Best', () => s.best)}</div>
        ${g.shopN('pounce') ? u.tog('Hair-Trigger Pounce (auto-fight easy bosses)', () => s.auto.pounce, v => { s.auto.pounce = +v; }) : ''}
        <h3><span>Coming up</span></h3><div class="list">${next.map(k => `<div class="card">${u.por('cat', bossLook(k), { px: 96, shadow: k > s.best + 1 })}<div class="grow"><div class="ttl">${k}. ${k > s.best + 1 ? '???' : esc(bossInfo(k).name)}</div><div class="sub">${unlocks(k).length ? `<span class="cc">${esc(unlocks(k).join(', '))}</span>` : `Health ${fmt(g.bossStat(k).hp)}`}</div></div>${u.h(() => oddsTag(g.bossOdds(k)))}</div>`).join('')}</div>`;
    } },

  // ------------------------------------------------------------------ hunt
  hunt: {
    key: g => `${g.s.zone}|${g.a.mode}|${C.ZONES.filter((_, i) => g.zoneOpen(i)).length}`,
    render(u, A) {
      const g = A.g, s = g.s, here = g.a.mode === 'hunt';
      let lockedShown = false;
      return head('The Hunt', COLORS.hunt, g.a.mode === 'rest' ? u.btn('Back to the hunt', () => g.setZone(s.zone), { cls: 'sm good' }) : u.btn('Rest', () => { g.rest(); return true; }, { cls: 'sm' }))
        + `<p class="lede">Chase the Tigress across the island. Hunts use <b>Power</b> and <b>Toughness</b> from your gear. Crowned elites drop set pieces; duplicates merge into levels.</p>
        <div class="stats">${stat(u, 'Power', () => fmt(g.st.power), 'gold')}${stat(u, 'Toughness', () => fmt(g.st.tough), 'cc')}${stat(u, 'Loot', () => mult(g.st.drop), 'gc')}${stat(u, 'Kibble gain', () => mult(g.st.kibble), 'kc')}</div>
        ${u.tog('Use skills automatically', () => s.auto.skills, v => { s.auto.skills = +v; })} ${u.tog('Unleash Frenzy automatically', () => s.auto.frenzy, v => { s.auto.frenzy = +v; })}
        <div class="list" style="margin-top:8px">${C.ZONES.map((z, i) => {
          if (!g.zoneOpen(i)) { if (lockedShown) return ''; lockedShown = true; return `<div class="card dim">${u.por('cat', z.elite, { shadow: 1 })}<div class="grow"><div class="ttl">${icon('lock')} ${z.name}</div><div class="sub">Beat boss ${z.boss} to follow the trail here.</div></div></div>`; }
          const on = here && s.zone === i, S = C.SETS[i];
          return `<div class="card ${on ? 'hl' : ''}">${u.por('cat', z.elite)}<div class="grow"><div class="ttl">${z.name} ${u.h(() => oddsTag(g.zoneOdds(i)))}</div><div class="sub">${z.blurb}</div>
            <div class="sub"><span style="color:${itemCol(i * 6)}">■</span> ${S.name} set · ${u.t(() => `${setLevels(g, i)}/600`)} · <span class="kc">${fmt(zoneKibble(i) * g.st.kibble)} kibble</span>${s.quest.need && s.quest.z === i && g.has('fetch') ? ' · <span class="gc">Fetch quest</span>' : ''}</div></div>
            ${on ? '<span class="pill" style="--c:var(--gold)">Hunting</span>' : u.btn('Hunt', () => g.setZone(i), { cls: 'sm primary', id: 'z' + i })}</div>`;
        }).reverse().join('')}</div>`;
    } },

  // ------------------------------------------------------------------ gear
  gear: {
    key: (g, A) => `${g.s.eq}|${g.s.item.map(v => (v < 0 ? 0 : v >= 100 ? 2 : 1)).join('')}|${A.pick}|${g.s.tag}|${g.s.load.map(l => l.join()).join(';')}|${g.shopN('daycare')}|${g.s.daycare}`,
    render(u, A) {
      const g = A.g, s = g.s, col = id => itemCol(id);
      const slot = i => { const id = s.eq[i]; return id < 0 ? `<div class="slot card" style="margin:0">${icon('s' + i)}<div><b>${C.SLOTS[i]}</b><small>Empty</small></div></div>` : u.btn(`${icon('s' + i)}<div><b>${ITEMS[id].name}</b>${u.h(() => { const st = g.itemStats(id); return `Lv ${s.item[id]} <span class="gold">${fmt(st.pow)}</span> <span class="cc">${fmt(st.tuf)}</span>`; }, '', 'small')}</div>`, () => { A.pick = id; }, { cls: 'slot', style: `--c:${col(id)}`, title: ITEMS[id].name }); };
      const cell = id => { const own = s.item[id] >= 0; return own ? u.btn(`${icon('s' + ITEMS[id].slot)}${u.t(() => s.item[id], '', 'small')}`, () => { A.pick = A.pick === id ? -1 : id; }, { cls: `it ${s.eq.includes(id) ? 'eq' : ''} ${s.item[id] >= 100 ? 'max' : ''} ${A.pick === id ? 'pick' : ''}`, style: `--c:${col(id)}`, title: ITEMS[id].name, id: 'it' + id }) : `<div class="it none" style="--c:${col(id)}">${icon('s' + ITEMS[id].slot)}</div>`; };
      let detail = '';
      if (A.pick >= 0 && s.item[A.pick] >= 0) {
        const id = A.pick, it = ITEMS[id], cur = s.eq[it.slot];
        const nm = it.tag ? `${'Ascended '.repeat(Math.min(s.tag, 3))}${s.tag > 3 ? `×${s.tag} ` : ''}${it.name}` : it.name;
        detail = `<div class="card detail"><div class="row nw"><span style="color:${col(id)};font-size:1.6em">${icon('s' + it.slot)}</span><div class="grow"><div class="ttl">${nm}</div><div class="sub">${C.SLOTS[it.slot]} · ${it.set >= 0 ? C.SETS[it.set].name : it.tag ? 'Grows forever. Mostly.' : 'Relic of ' + C.FIENDS[it.fiend].name}</div></div>${u.btn('✕', () => { A.pick = -1; }, { cls: 'ib', title: 'Close' })}</div>
          ${u.h(() => { const st = g.itemStats(id), o = cur >= 0 && cur !== id ? g.itemStats(cur) : null, d = (a, b) => (o ? ` <span class="${a >= b ? 'gc' : 'rc'}">(${a >= b ? '+' : '−'}${fmt(Math.abs(a - b))})</span>` : ''); return `<div class="num" style="margin:6px 0">Level <b>${s.item[id]}</b>/100 · Polish ${s.polish[id]}%<br><span class="gold">Power ${fmt(st.pow)}</span>${d(st.pow, o?.pow)} · <span class="cc">Toughness ${fmt(st.tuf)}</span>${d(st.tuf, o?.tuf)}<div class="fx">${fxText(st.spec) || (it.tag ? 'Worthless. Suspicious. Keep merging.' : '')}</div></div>`; }, '', 'div')}
          <div class="row">${cur === id ? '<span class="pill" style="--c:var(--green)">Worn</span>' : u.btn('Wear', () => { s.auto.equip = 0; return g.equip(id); }, { cls: 'sm primary', id: 'wear' })}
          ${u.btn('', () => g.polish(id) > 0, { cls: 'sm', hold: 1, id: 'pol', can: () => s.polish[id] < 100 && s.chew >= g.polishCost(id), label: () => (s.polish[id] >= 100 ? 'Fully polished' : `Polish +5% · ${g.polishCost(id)}`) })}
          ${it.tag && s.tag < 9 ? u.btn('Ascend', () => g.ascendTag(), { cls: 'sm magic', can: () => s.item[TAG] >= 100 }) : ''}
          ${g.shopN('daycare') && s.item[id] < 100 ? u.btn(s.daycare.includes(id) ? 'In daycare' : 'Send to daycare', () => { if (s.daycare.includes(id)) return false; const n = g.shopN('daycare'); let k = s.daycare.findIndex((d, j) => j < n && d < 0); if (k < 0) k = n - 1; s.daycare[k] = id; return true; }, { cls: 'sm' }) : ''}</div></div>`;
      }
      const sets = C.SETS.map((S, z) => z).filter(z => [0, 1, 2, 3, 4, 5].some(i => s.item[z * 6 + i] >= 0)).reverse();
      const specials = ITEMS.filter(it => it.set < 0 && s.item[it.id] >= 0);
      return head('Wardrobe', COLORS.gear, u.t(() => `${fmt(s.chew)} polish`, 'pill')) + detail
        + `<div class="doll"><div class="side">${[0, 1, 2].map(slot).join('')}</div>${u.por('dog', s.breed, { full: 1, set: wornSet(g), px: 300, cls: 'dl' })}<div class="side">${[3, 4, 5].map(slot).join('')}</div></div>
        <div class="row">${u.tog('Auto-wear strongest', () => s.auto.equip, v => { s.auto.equip = +v; if (v) { g.autoEquip(); g.calc(); } })}<span class="sp"></span>${u.btn('Polish worn', () => { let n = 0; for (let k = 0; k < 20; k++) for (const e of s.eq) if (e >= 0) n += g.polish(e); return n > 0; }, { cls: 'sm', can: () => s.eq.some(e => e >= 0 && s.polish[e] < 100 && s.chew >= g.polishCost(e)) })}</div>
        <div class="row" style="margin:6px 0">${[0, 1, 2].map(i => `<span class="row nw" style="gap:2px">${u.btn(`Look ${'ABC'[i]}`, () => g.useLoad(i), { cls: 'sm', can: () => s.load[i].some(x => x >= 0), title: `Wear saved look ${'ABC'[i]}` })}${u.btn('Save', () => { g.saveLoad(i); A.toast(`Look ${'ABC'[i]} saved.`); return true; }, { cls: 'sm', title: `Save look ${'ABC'[i]}` })}</span>`).join('')}</div>
        ${g.chal('nogear') ? '<p class="rc">Au Naturel challenge: your gear gives nothing right now.</p>' : ''}
        ${g.shopN('daycare') ? `<p class="sub">Daycare (+1 level every 30 s): ${s.daycare.slice(0, g.shopN('daycare')).map(d => (d >= 0 ? ITEMS[d].name : 'empty')).join(', ')}</p>` : ''}
        ${!sets.length ? '<p class="lede" style="margin-top:14px">Nothing here but audacity. Defeat cats on the Hunt to find your first threads.</p>' : ''}
        ${specials.length ? `<h3><span>Relics &amp; oddities</span></h3><div class="items">${specials.map(it => cell(it.id)).join('')}</div>` : ''}
        ${sets.length ? '<h3><span>Sets</span></h3>' : ''}
        ${sets.map(z => { const S = C.SETS[z], n = g.setCount(z), done = g.mastered(z); return `<div class="card ${n >= 6 ? 'hl' : ''}" style="border-left:5px solid ${S.col}"><div class="row nw"><div class="grow"><div class="ttl">${S.name} ${done ? '<span class="pill" style="--c:var(--gold)">Mastered</span>' : ''}</div><div class="sub"><i>${S.lore}</i></div></div>${n < 6 ? u.btn('Wear set', () => g.equipSet(z) > 0, { cls: 'sm', id: 'set' + z }) : '<span class="pill" style="--c:var(--green)">Full set</span>'}</div>
          <div class="items">${[0, 1, 2, 3, 4, 5].map(i => cell(z * 6 + i)).join('')}</div>
          <div class="fx ${n >= 3 ? '' : 'off'}">${n >= 3 ? '✔' : '○'} 3 worn: ${fxText(S.b3)}</div><div class="fx ${n >= 6 ? '' : 'off'}">${n >= 6 ? '✔' : '○'} 6 worn: ${fxText(S.b6)}</div>
          <div class="fx ${done ? 'gold' : 'off'}">${done ? '★' : '☆'} Mastery (all Lv 100, permanent): ${fxText(S.master)} ${done ? '' : u.t(() => `· ${setLevels(g, z)}/600`)}</div></div>`; }).join('')}`;
    } },

  // ------------------------------------------------------------------ rebirth
  rebirth: {
    key: g => `${g.s.n.rebirths}|${g.s.chal}|${g.s.diff}|${g.diffOpen(1)}|${g.diffOpen(2)}`,
    render(u, A) {
      const g = A.g, s = g.s, f = k => () => mult(g.woofNext()[k]);
      return head('Re-pup', COLORS.rebirth) + `<p class="lede">Curl up, dream of the river, and wake as a puppy with a mightier <b>WOOF</b>. WOOF multiplies all Bite and Grit.</p>
      <div class="card woof"><div class="sub">WOOF now ${u.t(() => mult(s.woof), 'gold', 'b')} → next life</div>${u.t(() => mult(g.woofNext().total), 'n num', 'div')}${u.h(() => { const r = g.woofNext().total / s.woof; return `<span class="${r >= 1 ? 'gc' : 'rc'}">${r >= 1 ? '▲' : '▼'} ${mult(r)} your current WOOF</span>`; }, '', 'div')}
        <div style="margin:12px 0 4px">${u.btn('', () => { if (!g.canRebirth()) return false; A.confirmRebirth(); return true; }, { cls: 'big primary', id: 'reborn', can: () => g.canRebirth(), label: () => (g.chal('onelife') ? 'Locked by challenge' : s.run < E.rebirthMinSec ? `Wait ${dur(E.rebirthMinSec - s.run)}` : 'Re-pup now') })}</div>
        ${u.t(() => { const j = nextTimeJump(s.run); return `This life: ${dur(s.run)}${j ? ` · patience bonus jumps in ${dur(j * 60 - s.run)}` : ''}`; }, 'sub', 'div')}</div>
      <table class="t"><tr><td>Bosses beaten this life (${u.t(() => s.boss)})</td><td>${u.t(f('boss'))}</td></tr><tr><td>Bosses beaten last life (${s.prevBoss})</td><td>${u.t(f('prev'))}</td></tr><tr><td>Patience (length of this life)</td><td>${u.t(f('time'))}</td></tr><tr><td>Patience last life</td><td>${u.t(f('prevTime'))}</td></tr><tr><td>Training this life</td><td>${u.t(f('train'))}</td></tr><tr><td>${s.n.rebirths ? 'Bonuses' : 'Bonuses (incl. first re-pup boost)'}</td><td>${u.t(f('bonus'))}</td></tr></table>
      <div class="grid" style="margin-top:12px"><div class="card"><div class="ttl rc">Left behind</div><div class="sub">Training levels, bosses beaten, kibble, Forge, Time Kennel, Drool, Boombox levels and temporary Scruff.</div></div><div class="card"><div class="ttl gc">Comes with you</div><div class="sub">Gear, Treats and upgrades, skills, unlocked tabs, lower training caps, BGU and every legacy system. Ripe mangoes are picked for you.</div></div></div>
      ${g.diffOpen(1) || s.diff ? `<h3><span>Difficulty</span></h3><p class="sub">Changing difficulty re-pups with WOOF ×1. Harder islands hit back harder, pay far more Treats and amplify the multipliers you earn.</p><div class="grid">${C.DIFFS.map((d, i) => `<div class="card ${s.diff === i ? 'hl' : ''}"><div class="ttl" style="color:${d.col}">${d.name}</div><div class="sub">Best boss ${s.bestD[i]} · Treats ×${d.reward}</div>${s.diff === i ? '<span class="pill">Current</span>' : g.diffOpen(i) ? u.btn('Enter', () => { A.confirm(`Enter ${d.name}?`, 'Your WOOF resets to ×1 and a new life begins.', 'Enter', () => g.rebirth({ diff: i })); }, { cls: 'sm danger' }) : `<span class="sub">${icon('lock')} Beat boss 100 on ${C.DIFFS[i - 1].name}</span>`}</div>`).join('')}</div>` : ''}`;
    } },

  shop: { key: (g, A) => `${A.buyN}|${maxedKey(C.SHOP, g.s.shop)}|${g.has('stash')}`,
    render(u, A) { const g = A.g, { seg, html } = shopGrid(u, A, 'shop'); return head('Treat Shop', COLORS.shop, seg) + `<p class="lede">You have ${u.t(() => fmt(g.s.treats), 'tc', 'b')} Treats. Everything bought here lasts forever. Bosses, elites, Archfiends and mastered sets pay Treats.</p>` + html; } },

  // ------------------------------------------------------------------ per-run systems
  forge: { alloc: 1, key: g => C.FORGE.map((_, i) => +g.forgeOpen(i)).join('') + g.s.chal,
    render(u, A) {
      const g = A.g; let out = '', lock = '';
      if (g.chal('noforge')) out = '<p class="rc">The forge is cold during this challenge.</p>';
      else C.FORGE.forEach((f, i) => {
        if (!g.forgeOpen(i)) { lock ||= `<div class="card dim sub">${icon('lock')} ${f.name} opens after boss ${f.boss} in this life.</div>`; return; }
        const cost = id => () => `${fmt(g.levelCost(id))} kibble`;
        out = track(u, A, B.forge[i], f.name, () => `adds ${mult(g.forgeVal(i))}`, { right: cost(B.forge[i]) }) + track(u, A, B.forgeUp[i], `↳ ${f.up}`, () => '+50% per level', { right: cost(B.forgeUp[i]) }) + out;
      });
      return head('Bone Forge', COLORS.forge) + `<p class="lede">Hammer kibble and Zoomies into ridiculous weaponry. All forge bonuses add up and multiply Bite and Grit: ${u.t(() => mult(g.st.forge), 'gold', 'b')}</p>` + lock + out;
    } },
  stash: { alloc: 1, key: () => 1,
    render(u, A) {
      const g = A.g, s = g.s, cost = id => () => `${fmt(g.levelCost(id))} kibble`;
      return head('Time Kennel', COLORS.stash) + `<p class="lede">A kennel unstuck in time. It fetches the best kibble drop of this life again and again. It also hums with <b class="mc">Mojo</b>, your second resource.</p>
      <div class="stats">${stat(u, 'Kibble / s', () => fmt(g.st.gps), 'kc')}${stat(u, 'Best drop', () => fmt(s.bestDrop))}${stat(u, 'Kibble bonus', () => mult(g.st.kibble))}</div>
      ${track(u, A, B.stash[0], 'Faster Fetching', () => 'Zoomies · more trips', { right: cost(B.stash[0]) })}${track(u, A, B.stash[1], 'Bigger Mouthfuls', () => 'Mojo · more per trip', { right: cost(B.stash[1]) })}
      ${u.t(() => (g.funded ? `Diggers are eating ${fmt(g.drain())} kibble a second.` : ''), 'sub', 'p')}`;
    } },
  drool: { alloc: 1, key: g => C.RITUALS.map((_, i) => +g.ritOpen(i)).join(''),
    render(u, A) {
      const g = A.g, s = g.s;
      return head('Drool Magic', COLORS.drool) + `<p class="lede">Stare at food until the drool flows. Spend drool on spells that last for the rest of this life. You hold ${u.t(() => fmt(s.drool), 'cc', 'b')} drool.</p>
      <div class="grid">${C.SPELLS.map((sp, i) => `<div class="card"><div class="ttl">${sp.name}</div><div class="sub">${sp.desc}</div>${u.t(() => `Now +${pct(g.spellVal(i))} → +${pct(g.spellVal(i, s.spells[i] + s.drool))}`, 'fx')}<div class="row">${u.btn('Cast half', () => g.castSpell(i, 0.5), { cls: 'sm', can: () => s.drool >= 2 })}${u.btn('Cast all', () => g.castSpell(i, 1), { cls: 'sm cool', id: 'cast' + i, can: () => s.drool >= 1 })}</div></div>`).join('')}</div>
      <h3><span>Rituals</span></h3>${C.RITUALS.map((r, i) => i).filter(i => g.ritOpen(i)).reverse().map(i => track(u, A, B.drool[i], C.RITUALS[i].name, () => `+${fmt(C.RITUALS[i].gain * (1 + g.m.drool))} drool`, { lv: () => `${fmt(s.lv[B.drool[i]])} done`, right: () => `${fmt(g.ritCost(i))} kibble` })).join('')}`;
    } },
  tape: { alloc: 1, key: g => g.s.tapeSel + '|' + C.TAPES.map((_, i) => +g.tapeOpen(i)).join(''),
    render(u, A) {
      const g = A.g, s = g.s;
      return head('Boombox', COLORS.tape) + `<p class="lede">A haunted boombox that turns mixtape minutes into raw power. It takes three minutes each life to warm up. Multiplier: ${u.t(() => mult(g.st.tape), 'gold', 'b')}</p>
      <div class="card"><div class="row nw"><span class="sub">Warm-up</span>${u.bar(() => g.tapeBoot(), '#ff7ad0')}${u.t(() => pct(Math.round(g.tapeBoot() * 100) / 100), 'num')}</div></div>
      ${track(u, A, B.tape[0], 'Side A · Zoomies', () => 'Left speaker')}${track(u, A, B.tape[1], 'Side B · Mojo', () => 'Feeds the right speaker')}
      <h3><span>Format</span></h3><div class="grid">${C.TAPES.map((t, i) => `<div class="card ${s.tapeSel === i ? 'hl' : ''} ${g.tapeOpen(i) ? '' : 'dim'}"><div class="ttl">${t.name}</div><div class="sub">${t.desc}</div><div class="fx">${mult(t.mult)} power · ${mult(t.cost)} slower</div>${s.tapeSel === i ? '<span class="pill" style="--c:var(--gold)">Playing</span>' : g.tapeOpen(i) ? u.btn('Switch (resets levels)', () => { g.setTape(i); return true; }, { cls: 'sm' }) : `<span class="sub">${icon('lock')} Defeat ${C.FIENDS[t.need].name}</span>`}</div>`).join('')}</div>`;
    } },
  hole: { key: () => 1,
    render(u, A) {
      const g = A.g, s = g.s;
      return head('The Hole', COLORS.hole) + `<p class="lede">There is a hole behind the kennel. Nobody knows how deep it goes. Throw <b>all</b> your kibble in and see what comes back. Bigger offerings bring bigger prizes.</p>
      <div class="card woof"><div style="font-size:64px;color:#c8a888">${icon('hole')}</div>${u.t(() => `${fmt(s.kibble)} kibble`, 'n num', 'div')}${u.t(() => (s.kibble < g.holeMin() ? `The Hole wants at least ${fmt(g.holeMin())}.` : `Offering tier ${Math.max(1, Math.floor(Math.log10(s.kibble)) - 2)}`), 'sub', 'div')}
      <div style="margin:14px">${u.btn('', () => { const r = g.throwHole(); if (r) A.lastHole = r.text; return !!r; }, { cls: 'big primary', id: 'toss', can: () => !s.holeCd && s.kibble >= g.holeMin(), label: () => (s.holeCd ? `Digesting… ${dur(s.holeCd)}` : 'Throw it all in') })}</div>${u.t(() => (A.lastHole ? `The Hole returns: ${A.lastHole}` : 'The Hole stares back.'), 'gold', 'p')}</div>
      <p class="sub">Possible finds: Treats 35%, polish 20%, gear 15%, Lost Tag levels 10–20%, mango seeds 10% once you have a grove, full Hype 7%, jackpot 3%. Each toss this life lengthens the wait.</p>`;
    } },

  // ------------------------------------------------------------------ fiends & tower
  fiend: { key: g => `${C.FIENDS.map((f, i) => +g.fiendOpen(i) + (g.s.fiendKills[i] > 0) + (g.s.fiendCd[i] > 0) * 4).join()}|${g.a.mode}`,
    render(u, A) {
      const g = A.g, s = g.s; let lock = false;
      return head('Archfiends', COLORS.fiend) + `<p class="lede">The invasion’s middle and upper management. Each first victory unlocks a whole new system and a relic. They use your hunting stats, and they hold grudges on a cooldown.</p>
      ${u.tog('Auto-fight Archfiends you have beaten and can safely beat', () => s.auto.fiend, v => { s.auto.fiend = +v; })}
      ${C.FIENDS.map((f, i) => {
        if (!g.fiendOpen(i)) { if (lock) return ''; lock = true; return `<div class="card dim"><div class="hero">${u.por('cat', f.look, { shadow: 1 })}<div><div class="ttl">${icon('lock')} ???</div><div class="sub">Appears after boss ${f.boss}. Guards: ${f.unlock}.</div></div></div></div>`; }
        const k = s.fiendKills[i], st = g.fiendStats(i);
        return `<div class="card ${!s.fiendCd[i] && !k ? 'hl' : ''}"><div class="hero">${u.por('cat', f.look, { cls: 'lg', px: 200 })}<div class="grow"><div class="sub">${f.title}</div><div class="ttl" style="font-size:1.2em">${f.name}</div><div class="sub">${f.mechText}</div><div class="sub num">Health ${fmt(st.hp)} · Attack ${fmt(st.atk)} · ${u.h(() => oddsTag(g.fiendOdds(i)))}</div><div class="fx">${k ? `Slain ${k}× · ${f.relic}` : `First win unlocks ${f.unlock}`}</div>
          <div class="row" style="margin-top:6px">${g.a.mode === 'fiend' && g.a.fiend === i ? u.btn('Flee', () => { g.leave(); return true; }, { cls: 'sm' }) : s.fiendCd[i] > 0 ? u.t(() => `Returns in ${dur(s.fiendCd[i])}`, 'sub') : u.btn('Challenge', () => g.fightFiend(i), { cls: 'sm danger', id: 'f' + i })}</div></div></div></div>`;
      }).reverse().join('')}`;
    } },
  tower: { key: (g, A) => `${g.a.mode}|${A.buyN}|${maxedKey(C.PERKS, g.s.perks)}`,
    render(u, A) {
      const g = A.g, s = g.s, { seg, html } = shopGrid(u, A, 'perk'), on = g.a.mode === 'tower';
      return head('Endless Cat Tree', COLORS.tower) + `<p class="lede">It goes up forever and every branch has a cat on it. Five wins climb a floor. Kills here pay <b class="cc">Claw Tokens</b> for permanent perks.</p>
      <div class="stats">${stat(u, 'Floor', () => s.tower)}${stat(u, 'Highest', () => s.towerBest, 'gold')}${stat(u, 'Claw Tokens', () => fmt(s.claws), 'cc')}</div>
      <div class="row">${on ? u.btn('Climb down', () => g.setZone(s.zone), { id: 'towOff' }) + `<div class="grow">${u.bar(() => g.a.floorKills / 5, 'var(--cyan)')}</div>` : u.btn('', () => g.enterTower(), { cls: 'primary', id: 'towOn', label: () => `Climb from floor ${Math.min(s.towerBest, g.bestFloor())}` }) + u.btn('From the top', () => g.enterTower(s.towerBest), { can: () => s.towerBest > 0 })}</div>
      <h3><span>Perks</span>${seg}</h3>${html}`;
    } },

  // ------------------------------------------------------------------ legacy
  bgu: { alloc: 1, key: g => g.s.chal,
    render(u, A) {
      const g = A.g, s = g.s;
      const row = r => C.BGU.map((b, i) => (b.res !== r ? '' : track(u, A, B.bgu[i], b.name, () => { const L = s.lv[B.bgu[i]], v = !b.soft || L <= b.soft ? L * b.per : b.soft * b.per + Math.sqrt((L - b.soft) * b.soft) * b.per * 0.5; return `+${pct(v)} ${C.STATS[b.stat]}`; }))).join('');
      return head('BGU', COLORS.bgu) + `<p class="lede"><b>Bark Go Up.</b> Gary’s forbidden ledger. These levels are slow, eternal and survive every re-pup. Speed ${u.t(() => mult(1 + g.m.bgu), 'gc', 'b')}</p>` + (g.chal('nobgu') ? '<p class="rc">Disabled during this challenge.</p>' : `<h3><span class="zc">Zoomies</span></h3>${row(0)}<h3><span class="mc">Mojo</span></h3>${row(1)}`);
    } },
  chal: { key: g => `${g.s.chal}|${g.s.chals}`,
    render(u, A) {
      const g = A.g, s = g.s;
      return head('Challenges', COLORS.chal) + `<p class="lede">Start a fresh life with WOOF ×1 and a handicap. Reach the target boss for a permanent reward. You may re-pup along the way unless the rules say otherwise.</p>
      ${C.CHALLENGES.map((c, i) => { const n = s.chals[i], act = s.chal === i, done = n >= c.max; return `<div class="card ${act ? 'hl' : ''} ${done ? 'dim' : ''}"><div class="row nw"><div class="grow"><div class="ttl">${c.name} <span class="pips">${'★'.repeat(n)}${'☆'.repeat(c.max - n)}</span></div><div class="sub">${c.desc}${done ? '' : ` Goal: <b>boss ${g.chalGoal(i)}</b>.`}</div><div class="fx">Each win: ${c.reward}</div></div>
        ${done ? '<span class="pill" style="--c:var(--gold)">Done</span>' : act ? u.btn('Give up', () => { A.confirm('Give up?', 'The challenge ends. Your current life carries on without its rules.', 'Give up', () => g.quitChal()); }, { cls: 'sm' }) : u.btn('Start', () => { if (s.chal >= 0) return false; A.confirm(`Start ${c.name}?`, `${c.desc} You will re-pup immediately with WOOF ×1. Goal: beat boss ${g.chalGoal(i)}.`, 'Start challenge', () => g.startChal(i)); return true; }, { cls: 'sm primary', can: () => s.chal < 0, id: 'ch' + i })}</div>
        ${act ? `<div class="row nw" style="margin-top:8px">${u.bar(() => s.boss / g.chalGoal(i), 'var(--gold)')}${u.t(() => `${s.boss}/${g.chalGoal(i)}${c.id === 'speed' ? ' · ' + dur(600 - s.chalT) : ''}`, 'num')}</div>` : ''}</div>`; }).join('')}`;
    } },
  grove: { key: g => g.s.fruitTier.join(),
    render(u, A) {
      const g = A.g, s = g.s;
      return head('Mango Grove', COLORS.grove, u.btn('Pick all', () => C.FRUITS.reduce((n, _, i) => n + g.harvest(i), 0) > 0, { cls: 'sm good', can: () => C.FRUITS.some((_, i) => g.fruitYield(i) > 0) })) + `<p class="lede">Mangoes ripen in layers, up to ten. A full harvest of ten gives 50% extra. Seeds: ${u.t(() => fmt(s.seeds), 'gold', 'b')}</p><div class="grid">${C.FRUITS.map((f, i) => { const t = s.fruitTier[i]; return `<div class="card ${t ? '' : 'dim'}"><div class="row nw"><span class="ttl grow">🥭 ${f.name}</span><span class="sub">${t ? `Tier ${t}` : ''}</span></div><div class="sub">${f.desc} ${f.stat ? `<span class="fx">+${pct(f.per)} each</span>` : ''}</div>
        ${f.stat && t ? u.t(() => `Gathered: +${pct(f.per * s.fruitN[i])} ${C.STATS[f.stat]}`, 'fx') : ''}
        ${t ? `<div class="row nw">${u.bar(() => (g.fruitYield(i) >= 10 ? 1 : (s.fruitT[i] % f.grow) / f.grow), '#ffb02a')}${u.t(() => `${g.fruitYield(i)}/10`, 'num')}</div>` + u.btn('', () => g.harvest(i) > 0, { cls: 'sm good', can: () => g.fruitYield(i) > 0, label: () => (g.fruitYield(i) ? `Pick ${g.fruitYield(i)}` : `Ripens in ${dur(f.grow - s.fruitT[i])}`) }) : ''}
        ${t < 24 ? u.btn(`${t ? 'Upgrade' : 'Plant'} · ${fmt(g.fruitCost(i))} seeds`, () => g.growFruit(i), { cls: 'sm', can: () => s.seeds >= g.fruitCost(i) }) : ''}</div>`; }).join('')}</div>`;
    } },
  dig: { key: g => `${g.s.dig}|${g.s.digOn}|${g.slots()}`,
    render(u, A) {
      const g = A.g, s = g.s;
      return head('Diggers', COLORS.dig) + `<p class="lede">Hired moles who dig up bonuses in exchange for a steady cut of your Time Kennel. Slots: <b>${g.bits(s.digOn)}/${g.slots()}</b>.</p>` + u.h(() => `<span class="sub">Kennel output ${fmt(g.gpsGross())}/s · wages ${fmt(g.drain())}/s ${s.digOn && !g.funded ? '<b class="rc">· Unpaid! Diggers are on strike until the kennel can cover them.</b>' : ''}</span><br><br>`, '', 'div')
        + `<div class="grid">${C.DIGGERS.map((d, i) => { const L = s.dig[i], on = (s.digOn >> i) & 1; return `<div class="card ${on ? 'hl' : ''}"><div class="row nw"><span class="ttl grow">${d.name}</span><span class="sub">Lv ${L}</span></div><div class="fx ${on ? '' : 'off'}">+${pct(g.digVal(i, Math.max(1, L)))} ${C.STATS[d.stat]}</div><div class="sub">Eats ${fmt(g.digDrain(i, Math.max(1, L)))} kibble/s</div><div class="row">${u.btn(`${L ? 'Level up' : 'Hire'} · ${fmt(g.digCost(i))}`, () => g.buyDigger(i), { cls: 'sm', can: () => s.kibble >= g.digCost(i) })}${L ? u.btn(on ? 'Working' : 'Resting', () => g.toggleSlot('digOn', i), { cls: 'sm', on: () => on }) : ''}</div></div>`; }).join('')}</div>`;
    } },
  scruff: { key: g => `${g.s.scruffOn}|${g.slots()}`,
    render(u, A) {
      const g = A.g, s = g.s;
      return head('Scruff of Power', COLORS.scruff) + `<p class="lede">Majestic facial fur grows on its own and lends power. When you re-pup, part of each active scruff becomes permanent. Shaving one off loses its temporary growth. Slots: <b>${g.bits(s.scruffOn)}/${g.slots()}</b>.</p><div class="grid">${C.SCRUFFS.map((c, i) => { const on = (s.scruffOn >> i) & 1; return `<div class="card ${on ? 'hl' : ''}"><div class="ttl">${c.name}</div>${u.t(() => `+${pct(g.scruffVal(i))} ${C.STATS[c.stat]}`, 'fx')}${u.t(() => `Growth ${fmt(s.scruffT[i])} · kept ${fmt(s.scruffP[i])}${on ? ` (+${g.scruffGain(i)} on re-pup)` : ''}`, 'sub')}${u.btn(on ? 'Trim' : 'Grow', () => g.toggleSlot('scruffOn', i), { cls: 'sm', can: () => on || g.bits(s.scruffOn) < g.slots() })}</div>`; }).join('')}</div>`;
    } },
  fetch: { key: (g, A) => `${g.s.quest.z}|${g.s.quest.need}|${g.s.n.quests}|${A.buyN}|${maxedKey(C.QUIRKS, g.s.quirks)}`,
    render(u, A) {
      const g = A.g, s = g.s, q = s.quest, { seg, html } = shopGrid(u, A, 'quirk');
      return head('Fetch Quests', COLORS.fetch) + `<p class="lede">Somebody threw something. Somebody always throws something. Hunt in the marked zone, or wait and it trickles in. Fetch Points: ${u.t(() => fmt(s.qp), 'gc', 'b')}</p>
      <div class="card hl"><div class="hero">${u.por('cat', C.ZONES[q.z].mobs[1])}<div class="grow"><div class="sub">${q.major ? '<span class="gold">Major quest</span>' : 'Minor quest'} · reward ${g.questReward()} points</div><div class="ttl">Fetch ${q.need} soggy tennis balls in ${C.ZONES[q.z].name}</div><div class="row nw">${u.bar(() => q.got / q.need, '#c8e85a')}${u.t(() => `${Math.floor(q.got)}/${q.need}`, 'num')}</div></div></div>
      <div class="row" style="margin-top:8px">${u.btn('Claim', () => g.claimQuest(), { cls: 'good', can: () => q.got >= q.need, id: 'claim' })}${u.btn('Go there', () => g.setZone(q.z))}${u.btn('Skip', () => { g.skipQuest(); A.rebuild(); return true; }, { cls: 'sm' })}<span class="sp"></span>${u.t(() => `${s.majors} major stored · next in ${dur(600 - s.majorT)}`, 'sub')}</div></div>
      <h3><span>Quirks</span>${seg}</h3>${html}`;
    } },
  mix: { key: g => g.s.deck.map(c => `${c.k}.${c.r}.${c.n}`).join() + g.s.n.mixes,
    render(u, A) {
      const g = A.g, s = g.s;
      return head('Mixtapes', COLORS.mix) + `<p class="lede">A new tape drops every three minutes, up to eight. Pay kibble to play one and keep its bonus forever. ${u.t(() => (s.deck.length >= 8 ? 'Your deck is full!' : `Next tape in ${dur(180 - s.mixT)}.`), 'gold')}</p>
      <div class="grid">${s.deck.map((c, i) => { const R = C.RARITY[c.r]; return `<div class="card tape" style="--c:${R.col}"><div class="sub" style="color:${R.col}">${icon('mix')} ${R.name}</div><div class="ttl">${C.MIX_NAMES[c.n]}</div><div class="fx">+${pct(g.mixVal(c))} ${C.STATS[C.MIX_STATS[c.k]]}</div><div class="row">${u.btn('', () => g.playMix(i), { cls: 'sm primary', can: () => s.kibble >= g.mixCost(c), label: () => `Play · ${fmt(g.mixCost(c))}` })}${u.btn('Toss', () => { g.tossMix(i); return true; }, { cls: 'sm' })}</div></div>`; }).join('')}</div>
      <h3><span>Greatest hits</span></h3><table class="t">${C.MIX_STATS.map((k, i) => (s.mixB[i] ? `<tr><td>${C.STATS[k]}</td><td class="gc">+${pct(s.mixB[i])}</td></tr>` : '')).join('') || '<tr><td>No tapes played yet.</td><td></td></tr>'}</table>`;
    } },
  wish: { alloc: 1, key: g => `${g.s.wishSel}|${g.s.wish}`,
    render(u, A) {
      const g = A.g, s = g.s, w = C.WISHES[s.wishSel];
      return head('Wishing Well', COLORS.wish) + `<p class="lede">Feed a wish with both Zoomies <b>and</b> Mojo. Balance matters more than bulk, and no wish comes true in under a minute.</p>
      <div class="card hl"><div class="ttl">${w.name}</div><div class="row nw">${u.bar(() => s.wishP, '#c8b0ff')}${u.t(() => { const v = g.wishSpeed(); return v ? dur((1 - s.wishP) / v) : 'needs both'; }, 'num')}</div></div>
      ${track(u, A, B.wish[0], 'Zoomies offering', () => '', { lv: () => '' })}${track(u, A, B.wish[1], 'Mojo offering', () => '', { lv: () => '' })}
      <div class="grid">${C.WISHES.map((w, i) => `<div class="card ${i === s.wishSel ? 'sel' : ''}"><div class="row nw"><span class="ttl grow">${w.name}</span><span class="sub">${s.wish[i]}/${w.max}</span></div><div class="fx">${fxText(w.fx)}</div>${s.wish[i] >= w.max ? '<span class="pill">Granted</span>' : i === s.wishSel ? '<span class="pill" style="--c:var(--cyan)">Wishing</span>' : u.btn('Wish for this', () => { g.selWish(i); return true; }, { cls: 'sm' })}</div>`).join('')}</div>`;
    } },

  // ------------------------------------------------------------------ pack
  pack: { key: (g, A) => { const c = A.crew(); return c ? `${A.session.status}|${c.live}|${[...c.peers.values()].map(p => p.id + p.name + p.breed + '.' + p.set).join()}|${c.w?.raid?.n}|${g.a.mode}` : 'none'; },
    render(u, A) {
      const g = A.g, c = A.crew(); if (!c) return head('The Pack', COLORS.pack);
      const st = A.session.status, w = () => c.w || {};
      const where = p => (p.m === 'raid' ? 'In the Rift Raid' : p.m === 'boss' ? 'Fighting a boss' : p.m === 'fiend' ? 'Dueling an Archfiend' : p.m === 'tower' ? 'Up the Cat Tree' : p.m === 'rest' ? 'Napping' : `Hunting in ${C.ZONES[p.z]?.name ?? 'the wilds'}`);
      const status = { live: `<span class="gc">● Live</span> with ${c.peers.size} other player${c.peers.size === 1 ? '' : 's'}`, open: '<span class="cc">● Online.</span> Waiting for other players; local strays keep you company.', joining: 'Sniffing out a live pack…', offline: 'Offline. Local strays keep you company.' }[st] || '';
      const dmg = id => { const r = w().raid, row = w().rows?.find(r => r.id === id); return r && row?.d ? ` · ${Math.round((row.d / r.max) * 100)}% of the raid` : ''; };
      return head('The Pack', COLORS.pack) + `<p class="lede">${status} Each packmate adds 5% to your stats.</p>
      <div class="card ${c.raid ? 'hl' : ''}">${c.raid ? `<div class="sub" style="color:#d8a0ff">Rift Raid in progress</div><div class="ttl" style="font-size:1.25em">${C.RAIDS[c.raid.k]}</div><div class="row nw" style="margin:6px 0">${u.bar(() => (c.raid ? c.raid.hp / c.raid.max : 0), '#b05aff')}${u.t(() => (c.raid ? dur((c.raid.end - c.now()) / 1000) : ''), 'num')}</div><p class="sub">Raid damage is normalised, so every dog counts equally. Rewards scale to your own progress.</p><div class="row" style="margin-top:8px">${g.a.mode === 'raid' ? u.btn('Fall back', () => { g.leave(); return true; }) : u.btn('Join the raid!', () => c.joinRaid(), { cls: 'magic', id: 'joinRaid' })}</div>`
        : `<div class="row nw"><div class="grow"><div class="ttl">Rift Raids</div>${u.t(() => `Next rift opens in ${dur(((w().next || 0) - c.now()) / 1000)} · ${w().wins || 0} sealed by this pack`, 'sub', 'div')}</div>${u.btn('Call a raid', () => c.call(), { cls: 'magic', id: 'callRaid', can: () => c.canCall() })}</div>`}</div>
      <div class="card"><div class="row nw"><div class="grow"><div class="ttl">Pack Howl</div>${u.t(() => (w().chorus ? `Chorus! +50% Zoomies, Mojo, loot and ×2 kibble for ${dur((w().chorus - c.now()) / 1000)}` : 'Howl together to fill the meter and start a Chorus.'), 'sub', 'div')}</div>${u.btn('', () => c.howl(), { cls: 'cool', id: 'howlBtn', can: () => !c.left('howl'), label: () => (c.left('howl') ? dur(c.left('howl') / 1000) : 'Arooo!') })}</div><div class="row" style="margin-top:8px">${u.bar(() => (w().chorus ? (w().chorus - c.now()) / K.howlMs : (w().howl || 0) / (w().need || 1)), '#c8a0ff')}</div></div>
      <h3><span>Packmates</span></h3><div class="list" id="mates">${[...c.peers.values()].map(p => `<div class="card mate">${u.por('dog', p.breed, { set: p.set })}<div class="grow"><div class="ttl">${esc(p.name)} <span class="sub">${p.guest ? esc(p.guest) : 'stray'}</span></div>${u.t(() => `${p.r ? rankText(p.r) + ' · ' : ''}${where(p)}${dmg(p.id)}`, 'sub', 'div')}</div>${u.btn('Toss bone', () => c.gift(p.id), { cls: 'sm', id: 'gift' + p.id, can: () => !c.left('gift'), title: `Toss a bone to ${p.name}` })}</div>`).join('')}</div>
      <p class="sub">A tossed bone gives them a minute of +25% Zoomies and Mojo, some polish and Hype. You get half a minute yourself.${u.t(() => dmg(c.me).replace(' · ', ' Your share: '))}</p>
      <div class="row" style="margin:10px 0">${C.EMOTES.map((e, i) => u.btn(e, () => c.emote(i), { cls: 'sm' })).join('')}</div>
      ${u.tog('Join live packs when online', () => A.prefs.live, v => A.setLive(v))}
      <h3><span>Pack chatter</span></h3>${u.h(() => c.feed.slice(0, 12).map(f => `<li class="${f.kind}">${esc(f.text)}</li>`).join('') || '<li>Quiet. Too quiet.</li>', 'feed', 'ul')}`;
    } },

  log: { key: (g, A) => `${g.s.ach}|${A.logTab}`,
    render(u, A) {
      const g = A.g, s = g.s, tab = A.logTab || 'ach';
      const nav = `<div class="row">${[['ach', 'Deeds'], ['stats', 'Stats'], ['cats', 'Cat-alog'], ['help', 'Help']].map(([k, n]) => u.btn(n, () => { A.logTab = k; }, { cls: 'sm', on: () => tab === k })).join('')}</div>`;
      let body = '';
      if (tab === 'ach') body = `<p class="lede">Each deed adds +1% Treats and +5% Bite &amp; Grit. ${g.achCount()}/${C.ACH.length} done.</p><div class="grid">${C.ACH.map((a, i) => [a, i]).sort((x, y) => g.hasAch(y[1]) - g.hasAch(x[1])).map(([a, i]) => `<div class="card ach ${g.hasAch(i) ? '' : 'no'}" style="flex-direction:row">${icon(g.hasAch(i) ? 'chal' : 'lock')}<div><div class="ttl">${a[1]}</div><div class="sub">${a[4]}${g.hasAch(i) || a[3] === 1 ? '' : ` · ${fmt(Math.min(a[3], g.achVal(a[2])))}/${fmt(a[3])}`}</div></div></div>`).join('')}</div>`;
      if (tab === 'stats') { const rows = [['Time played', () => dur(s.time)], ['Lives lived', () => s.n.rebirths + 1], ['Best boss', () => s.best], ['Best WOOF', () => mult(s.woofBest)], ['Cats bonked', () => fmt(s.n.kills)], ['Bosses bonked', () => fmt(s.n.bossKills)], ['Treats earned', () => fmt(s.treatsAll)], ['Barks', () => fmt(s.n.barks)], ['Perfect dodges', () => fmt(s.n.perfects)], ['Rift Raids won', () => s.n.raids], ['Zoomies power', () => fmt(g.st.pow[0])], ['Zoomies per second', () => fmt(g.st.reg[0])], ['Mojo power', () => fmt(g.st.pow[1])], ['Forge', () => mult(g.st.forge)], ['Boombox', () => mult(g.st.tape)], ['Critical chance', () => pct(g.st.crit)]];
        body = `<table class="t">${rows.map(([k, f]) => `<tr><td>${k}</td><td>${u.t(f)}</td></tr>`).join('')}</table><h3><span>All bonuses</span></h3><table class="t">${Object.keys(C.STATS).filter(k => g.m[k] > 0).map(k => `<tr><td>${C.STATS[k]}</td><td class="gc">${u.t(() => '+' + pct(g.m[k]))}</td></tr>`).join('')}</table>`; }
      if (tab === 'cats') body = `<p class="lede">${Object.values(C.ROLES).map(r => `<b>${r.label}:</b> ${r.tip}`).join(' ')}</p>` + C.ZONES.map((z, i) => (g.zoneOpen(i) ? `<h3><span>${z.name}</span></h3><div class="grid">${[...z.mobs, z.elite].map((m, j) => `<div class="card ach" style="flex-direction:row">${u.por('cat', m)}<div><div class="ttl">${m.name}</div><div class="sub">${j === 4 ? '★ Elite ' : ''}${C.ROLES[m.role].label}</div></div></div>`).join('')}</div>` : '')).join('');
      if (tab === 'help') body = helpHtml(A);
      return head('Scrapbook', COLORS.log, nav) + '<div style="height:10px"></div>' + body;
    } },
};

export const setLevels = (g, z) => { let n = 0; for (let i = 0; i < 6; i++) n += Math.max(0, g.s.item[z * 6 + i]); return n; };
export const itemCol = id => { const it = ITEMS[id]; if (it.set < 0) return it.tag ? '#7af0c0' : '#ff6a5a'; const c = C.SETS[it.set]; return ['#5a4a48', '#8a1a3a', '#1f8a5a'].includes(c.col) ? c.col2 : c.col; };

export function helpHtml(A) {
  const k = a => `<kbd>${esc(A.keyName(a))}</kbd>`;
  return `<h3><span>The loop</span></h3>
  <p><b>1. Train.</b> Put Zoomies into training to raise Bite and Grit.</p><p><b>2. Fight bosses.</b> Each boss on the Invasion ladder pays Treats and may unlock something new.</p><p><b>3. Hunt.</b> Between bosses your dog hunts on its own, gathering kibble and gear. Gear powers the Hunt; training powers boss fights.</p><p><b>4. Re-pup.</b> When bosses get too tough, start a new life with a bigger WOOF multiplier. Spend Treats on permanent upgrades.</p>
  <h3><span>Hands on the leash</span></h3>
  <p>${k('bark')} or tap a cat to <b>bark</b> for extra damage and Hype. ${k('s0')}–${k('s7')} use skills. When a cat winds up a heavy attack, ${k('dodge')} to <b>dodge</b>; dodge at the last moment for a perfect counter. Full Hype unleashes <b>Frenzy</b> with ${k('frenzy')}: ${T.frenzySec} seconds of triple damage and double loot.</p>
  <p>${k('fight')} fights the next boss, ${k('howl')} howls with your pack, ${k('prev')} and ${k('next')} switch tabs, ${k('mute')} mutes. Tap your own dog for a pat.</p>
  <p>Everything keeps running while you are away, for up to three days.</p>
  <h3><span>Gear</span></h3><p>Duplicate drops merge and add levels, up to 100. Wear three or six pieces of a set for bonuses. Raise a whole set to 100 to master it forever. That worthless Lost Dog Tag might be worth keeping.</p>`;
}
