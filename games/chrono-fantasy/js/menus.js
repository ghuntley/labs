// The chronicle menu, shops, results and settings.
import { h, face, bar, setBar, frame, ask, ui, focusables, reveal } from './ui.js';
import { HEROES, SK, SKILLS, AEONS, ITEMS, ITEM, RELICS, SPELLS, ELEM_INFO, xpFor, MAX_LEVEL, GEAR_MAX, gearCost, LEARN_WINS } from './data.js';
import * as S from './state.js';
import { chapterOf, objective, ENDINGS } from './story.js';
import { knownSkills } from './battle.js';
import { sprite, iconURL } from './art.js';
import { GATE_NAME } from './field.js';
import { T } from './tuning.js';
import { OP } from './coop.js';

export const clock = s => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
const el = e => (e && e !== 'none' ? h('span.el', { style: `color:${ELEM_INFO[e].color}` }, ELEM_INFO[e].icon) : h('span.el.dim', '◆'));
const btn = (label, fn, o = {}) => h('button.btn' + (o.cls ? '.' + o.cls : ''), { type: 'button', id: o.id, disabled: o.off, 'data-first': o.first ? '' : null, 'data-k': o.k, on: { click: () => { ui.sfx(o.snd ?? 'ok'); fn(); } } }, label);
const item = (label, fn, o = {}) => {
  const b = h('button.item' + (o.off ? '.off' : '') + (o.cls ? '.' + o.cls : ''), { type: 'button', 'data-k': o.k ?? label, id: o.id, on: { click: () => { if (o.off) { ui.sfx('buzz'); o.hover?.(); return; } ui.sfx(o.snd ?? 'ok'); fn(); }, navsel: () => o.hover?.(), pointerenter: () => o.hover?.() } },
    o.icon ?? null, h('span.grow', label, o.sub ? h('span.sub', o.sub) : null), o.cost !== undefined ? h('span.cost', o.cost) : null);
  return b;
};
const aeonIcon = a => iconURL('aeon' + a.id, () => sprite('a:' + a.id, 0).c);

// Re-render a panel body while keeping keyboard focus and scroll.
function redraw(p, fn) {
  const k = p.el.querySelector('.sel')?.dataset.k, top = p.body.scrollTop;
  p.body.replaceChildren(); fn(p.body);
  p.body.scrollTop = top;
  if (k) { const b = focusables(p.el).find(x => x.dataset.k === k); b?.classList.add('sel'); }
}

// ---------------------------------------------------------------- main menu
export function openMenu(g, tab = 'party') {
  const s = g.s;
  const tabs = [['party', 'Party'], ['aeons', 'Aeons'], ['relics', 'Relics'], ['items', 'Items'], ['techs', 'Techs'], ['live', 'Travellers'], ['log', 'Chronicle'], ['opts', 'Settings']];
  let cur = tab, who = s.party[0], swap = -1;
  const bar_ = h('div.tabs', { role: 'tablist' });
  const p = frame('Chronicle', { cls: 'tall', id: 'menu', tabs: bar_, foot: '', key: k => { if (k === 'tabL' || k === 'tabR') { const i = tabs.findIndex(t => t[0] === cur); go(tabs[(i + (k === 'tabR' ? 1 : tabs.length - 1)) % tabs.length][0]); return true; } } });
  const go = t => { cur = t; swap = -1; ui.sfx('move'); p.body.scrollTop = 0; p.foot.textContent = ''; render(); };
  const foot = t => { p.foot.textContent = t; };
  const picker = () => h('div.pick', S.rosterOf(s).map(i => h('button', { type: 'button', 'aria-pressed': String(i === who), 'data-k': 'pick' + i, on: { click: () => { who = i; ui.sfx('move'); render(); } } }, face(HEROES[i].id), HEROES[i].name)));
  const views = {
    party(b) {
      const lv = S.level(s), roster = S.rosterOf(s), order = [...s.party, ...roster.filter(i => !s.party.includes(i))];
      const can = roster.length > 1;
      foot(swap >= 0 ? `Choose who swaps with ${HEROES[s.party[swap]].name}.` : can ? 'Select a hero, then another, to swap places. The first hero leads.' : 'Your journey has only just begun.');
      const next = lv < MAX_LEVEL ? (s.xp - xpFor(lv)) / (xpFor(lv + 1) - xpFor(lv)) : 1;
      const xb = bar('xp'); setBar(xb, next);
      b.append(h('div.row', { style: 'margin-bottom:10px' }, h('b.gold', `Level ${lv}`), h('div', { style: 'flex:1;min-width:100px' }, xb), h('span.small.dim', lv < MAX_LEVEL ? `${xpFor(lv + 1) - s.xp} XP to next` : 'Max level'), h('span.small.dim', `Forge +${s.gear}`)));
      b.append(h('div.heroes', order.map(i => {
        const H = HEROES[i], st = S.statsOf(s, i), slot = s.party.indexOf(i), vit = g.vitals(i), a = AEONS[S.aeonOf(s, i)], r = RELICS[s.rel[i]];
        const hb = bar(); setBar(hb, vit.hp); const mb = bar('mp'); setBar(mb, vit.mp);
        return h('button.hcard' + (slot < 0 ? '.bench' : ''), { type: 'button', 'data-k': 'h' + i, style: swap >= 0 && swap === slot ? 'border-color:#80f0ff' : null, on: { click: () => {
          if (!can) return;
          if (swap < 0) { if (slot < 0) { swap = -2 - i; } else swap = slot; ui.sfx('ok'); }
          else {
            if (swap <= -2) { if (slot >= 0) S.swapIn(s, slot, -2 - swap); } else S.swapIn(s, swap, i);
            swap = -1; who = s.party[0]; ui.sfx('ok'); g.partyChanged();
          }
          render();
        } } }, face(H.id), h('div', h('div.tag', slot === 0 ? 'Leader' : slot > 0 ? 'In party' : 'Reserve'), h('div', { style: `color:${H.color}` }, H.name), h('div.small.dim', H.title),
          h('div.small', `HP ${Math.round(st.hp * vit.hp)}/${st.hp}`), hb, h('div.small', `MP ${Math.round(st.mp * vit.mp)}/${st.mp}`), mb,
          h('div.stats', ['str', 'mag', 'def', 'res', 'spd'].map(k => h('span', k.toUpperCase(), h('b', Math.round(st[k]))))),
          h('div.small', { style: `color:${a?.color ?? '#8890b0'};margin-top:4px` }, '◆ ' + (a ? a.name : 'No Aeon')), h('div.small.dim', '★ ' + (s.rel[i] ? r.name : 'No relic'))));
      })));
      if (swap <= -2) { foot(`Choose who ${HEROES[-2 - swap].name} replaces.`); b.querySelector(`[data-k="h${-2 - swap}"]`).style.borderColor = '#80f0ff'; }
    },
    aeons(b) {
      const owned = AEONS.map((a, i) => [a, i]).filter(([, i]) => (s.aeons >> i) & 1);
      if (!owned.length) { b.append(h('p.dim.center', { style: 'margin:3em 1em' }, 'No Aeon shards yet. The old gods are still sleeping.')); foot('Aeon shards teach spells and can be summoned once per battle.'); return; }
      foot(`Each shard lends its spells and one summon per battle. Win ${LEARN_WINS} battles with it to master its spells for good.`);
      b.append(picker());
      for (const [a, i] of owned) {
        const holder = s.eq.indexOf(i + 1), known = a.teaches.every(id => s.spells[who] & (1 << SPELLS.indexOf(id)));
        const sm = SK[a.summon];
        b.append(item(h('span', { style: `color:${a.color}` }, `${a.name}, ${a.title}`), () => { S.equipAeon(s, who, holder === who ? -1 : i); render(); }, {
          k: 'a' + i, icon: h('img', { src: aeonIcon(a), alt: '', style: 'width:64px;height:56px' }),
          sub: `${sm.name}: ${sm.desc} Teaches ${a.teaches.map(id => SK[id].name).join(' & ')}${known ? ' (mastered)' : holder === who ? ` (${s.train[who]}/${LEARN_WINS})` : ''}. ${Object.entries(a.bonus).map(([k, v]) => `+${v} ${k.toUpperCase()}`).join(' ')}`,
          cost: holder === who ? '✓ Equipped' : holder >= 0 ? HEROES[holder].name : 'Equip' }));
      }
    },
    relics(b) {
      const owned = RELICS.map((r, i) => [r, i]).filter(([, i]) => i && (s.relics >> i) & 1);
      foot('Each hero carries one relic. Relics change how a hero fights.');
      if (!owned.length) { b.append(h('p.dim.center', { style: 'margin:3em 1em' }, 'No relics yet. Look in gilded chests and peddlers’ packs.')); return; }
      b.append(picker());
      for (const [r, i] of owned) { const holder = s.rel.indexOf(i); b.append(item(r.name, () => { S.equipRelic(s, who, holder === who ? -1 : i); render(); }, { k: 'r' + i, sub: r.desc, cost: holder === who ? '✓ Equipped' : holder >= 0 ? HEROES[holder].name : 'Equip' })); }
    },
    items(b) {
      foot('Use an item on the party. Wounds also mend partly after every victory.');
      let any = false;
      ITEMS.forEach(it => {
        const n = s.items[it.i]; if (!n) return; any = true;
        const usable = !it.revive && s.party.some(i => g.needs(i, it));
        b.append(item(it.name, async () => {
          if (it.shape === 'allies') { for (const i of s.party) g.useItem(i, it, true); s.items[it.i]--; }
          else { const c = await ask(g.panels, it.name, 'Use on whom?', Object.assign([...s.party.map(i => { const v = g.vitals(i), st = S.statsOf(s, i); return { label: HEROES[i].name, sub: `HP ${Math.round(v.hp * st.hp)}/${st.hp} · MP ${Math.round(v.mp * st.mp)}/${st.mp}` }; }), 'Cancel'], { cancel: -1 })); if (c >= 0 && c < s.party.length) g.useItem(s.party[c], it); }
          render();
        }, { k: it.id, sub: it.desc, cost: '×' + n, off: !usable, hover: () => foot(it.revive ? 'Only usable in battle. Fallen heroes recover after the fight.' : usable ? it.desc : 'No one needs that right now.') }));
      });
      if (!any) b.append(h('p.dim.center', { style: 'margin:3em 1em' }, 'The pack is empty.'));
    },
    techs(b) {
      b.append(picker());
      const H = HEROES[who], lv = S.level(s), u = { h: who, lv, spells: s.spells[who], aeon: S.aeonOf(s, who) };
      const row = (k, extra, off) => item(k.name, () => foot(k.desc), { k: k.id, icon: el(k.el), sub: k.desc, cost: extra ?? (k.mp ? k.mp + ' MP' : ''), off, hover: () => foot(k.desc) });
      foot('Hover or select a tech for details.');
      b.append(h('div.sect', 'Signature & Resolve'), row(SK[H.art], 'Art'), row(SK[H.limit], 'Resolve'));
      b.append(h('div.sect', 'Techniques'), ...H.techs.map(([id, l]) => row(SK[id], l > lv ? `Lv ${l}` : undefined, l > lv)));
      const sp = knownSkills(u).map(i => SKILLS[i]).filter(k => k.spell);
      if (sp.length) b.append(h('div.sect', 'Aeon magic'), ...sp.map(k => row(k)));
      const ids = s.party.map(i => HEROES[i].id);
      const combos = SKILLS.filter(k => (k.duo && k.duo.every(d => ids.includes(d))) || (k.trio && ids.length === 3));
      if (combos.length) b.append(h('div.sect', 'Party combos'), ...combos.map(k => row({ ...k, name: `${k.name} · ${k.duo ? k.duo.map(d => HEROES.find(x => x.id === d).name).join(' + ') : 'All three'}` })));
    },
    live(b) { foot('Link with up to two travellers to fight side by side. Shared combos gain Resonance: +30% power.'); liveBody(g, b, render); },
    log(b) {
      const [ch, name] = chapterOf(s.stage);
      foot('Choices echo across the ages. There are five endings.');
      b.append(h('div.sect', ch), h('p', name), h('p.gold', { style: 'margin:.4em 0' }, '◆ ' + objective(s).text));
      const deeds = [['purse', 'Returned a lost purse'], ['cat', 'Found Biscuit the cat'], ['seed', 'Planted the Elder seed'], ['clean', 'Cleansed the Aldermoor spring'], ['suplex', 'Suplexed a locomotive'], ['perfectAria', 'Sang a flawless aria'], ['spared', 'Spared the Dusk Regent'], ['slew', 'Struck down the Dusk Regent'], ['forest', 'Raised a forest over six centuries'], ['cacheGot', 'Opened a time-ripened coffer'], ['raidWon', 'Felled an Echo of Erebon']].filter(([f]) => S.has(s, f));
      b.append(h('div.sect', 'Deeds'), ...(deeds.length ? deeds.map(([, t]) => h('div.small', '✓ ' + t)) : [h('div.small.dim', 'Nothing written yet.')]));
      b.append(h('div.sect', 'Record'), h('div.small', `Time ${clock(s.secs)} · Valor ${s.score} · Falls ${s.kos}${s.plus ? ` · New Game+ ${s.plus}` : ''}`));
      b.append(h('div.sect', 'Endings'), ...ENDINGS.map((e, i) => h('div.small' + ((s.ends >> i) & 1 ? '.good' : '.dim'), (s.ends >> i) & 1 ? '★ ' + e.title : '? ' + e.hint)));
    },
    opts(b) {
      foot('Settings stay on this device.');
      settingsBody(g, b, render);
      b.append(h('div.sect', 'Session'), h('div.row', btn('How to play', () => openHelp(g)), btn('Save & quit to title', () => { g.panels.clear(); g.toTitle(); }, { id: 'quit' })));
    },
  };
  const render = () => {
    bar_.replaceChildren(...tabs.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === cur), 'data-tab': id, on: { click: () => go(id) } }, label)));
    reveal(bar_.querySelector('[aria-selected="true"]'));
    p.meta.textContent = `${s.gold} G · ${clock(s.secs)}`;
    redraw(p, views[cur]);
  };
  p.refresh = render; p.live = () => { if (cur === 'live') render(); };
  render();
  g.panels.push(p);
  return p;
}

// ---------------------------------------------------------------- travellers
function liveBody(g, b, render) {
  const n = g.net;
  b.append(h('div.opt', h('span', 'Travel online'), btn(g.opts.online ? 'On' : 'Off', () => { g.setOpt('online', !g.opts.online); render(); }, { k: 'online' })));
  const raidBtn = btn('Challenge the Echo (raid)', () => { g.panels.clear(); g.raid(); }, { cls: 'primary', id: 'raid-go' });
  if (!n?.online) {
    b.append(h('p.dim', { style: 'margin:1em .5em;font-size:.85em;line-height:1.5' }, !g.opts.online ? 'You are travelling alone.' : n?.dead ? 'This chronicle is open in another tab, or the connection was refused. Reload to travel online again.' : 'No connection to other timelines right now. Solo play continues.'));
    b.append(h('div.sect', 'Echo Raid'), h('p.small', { style: 'margin-bottom:.8em' }, 'Battle a phantom of the Hollow Star alongside wandering allies.'), raidBtn);
    return;
  }
  const mates = n.mates;
  b.append(h('div.sect', mates.length ? `Linked party (${mates.length + 1}/3)` : 'Travellers in this timeline'));
  if (!n.peers.size) b.append(h('p.dim', { style: 'margin:.6em .5em;font-size:.85em;line-height:1.5' }, 'No other travellers yet. Invite a friend, or start a raid: anyone who joins the Echo fights beside you.'));
  for (const q of n.peers.values()) {
    const st = n.world.seats[q.seat] ?? {}, mate = mates.includes(q), f = st.f && n.fight(st.f);
    const where = GATE_NAME[S.MAPLIST[q.map]] ?? ['', '?'];
    const asked = n.world.asks.some(a => a[0] === n.seat && a[1] === q.seat), asking = n.world.asks.some(a => a[0] === q.seat && a[1] === n.seat);
    const full = st.g && Object.values(n.world.seats).filter(x => x.g === st.g).length >= 3;
    b.append(h('div.peer', { 'data-seat': q.seat }, face(HEROES[q.hero].id), h('div.grow', h('div', { style: mate ? 'color:#80f0ff' : '' }, q.name + (mate ? ' · linked' : '')), h('div.small.dim', `${HEROES[q.hero].name} Lv ${q.lv} · ${where[1]}, ${where[0]}${q.busy === 2 ? ' · in battle' : ''}`)),
      f && (mate || f.b.rd) && f.seats.length < 3 && !f.b.o ? btn('Join fight', () => { g.panels.clear(); n.command(OP.join, f.id); }, { cls: 'primary', k: 'j' + q.seat }) : null,
      mate ? (q.map !== S.MAPLIST.indexOf(g.field.id) ? btn('Go to', () => { g.panels.clear(); g.visit(q); }, { k: 'v' + q.seat }) : null) : null,
      mate ? btn('Unlink', () => n.command(OP.unlink), { k: 'u' + q.seat }) : asking ? btn('Accept', () => n.command(OP.accept, q.seat, 1), { cls: 'primary', k: 'a' + q.seat }) : btn(asked ? 'Asked…' : full ? 'Full' : 'Link', () => { n.command(OP.ask, q.seat); g.toast(`Asked ${q.name} to link up.`, 'live'); }, { off: asked || full, k: 'l' + q.seat, cls: 'link' })));
  }
  b.append(h('div.opt', h('span', 'Let anyone link with me'), btn(g.opts.open ? 'On' : 'Off', () => { g.setOpt('open', !g.opts.open); render(); }, { k: 'open' })));
  b.append(h('div.row', { style: 'margin:.5em' }, btn('Copy invite link', async () => { const url = g.inviteURL(); try { await navigator.clipboard.writeText(url); g.toast('Invite link copied. Friends who open it join your party.', 'live'); } catch { g.inviteShown = url; render(); } }, { id: 'invite-copy' })));
  if (g.inviteShown) b.append(h('input.field', { value: g.inviteShown, readOnly: true, 'aria-label': 'Invite link', on: { focus: e => e.target.select() } }));
  const r = n.world.raid, cnt = Object.keys(r.hits).length, rb = bar('boss'); setBar(rb, r.hp / r.max);
  b.append(h('div.sect', 'Echo Raid'), h('p.small', { style: 'margin-bottom:.5em' }, `Every traveller here strikes the same Echo. ${cnt ? `${cnt} fighting now.` : 'It waits in the rift.'}${r.won ? ` Felled ${r.won}×.` : ''}`), rb, h('div.row', { style: 'margin-top:.8em' }, raidBtn));
}

// ---------------------------------------------------------------- settings
function settingsBody(g, b, render) {
  const o = g.opts;
  const slider = (k, label) => h('label.opt', h('span', label), h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(o[k] * 100), 'data-k': k, id: 'opt-' + k, 'aria-label': label, on: { input: e => g.setOpt(k, e.target.value / 100), change: () => ui.sfx('move') } }));
  const toggle = (k, label, on = 'On', off = 'Off') => h('div.opt', h('span', label), btn(o[k] ? on : off, () => { g.setOpt(k, !o[k]); render(); }, { k, id: 'opt-' + k }));
  const cycle = (k, label, vals) => h('div.opt', h('span', label), btn(vals.find(v => v[0] === o[k])?.[1] ?? vals[0][1], () => { const i = vals.findIndex(v => v[0] === o[k]); g.setOpt(k, vals[(i + 1) % vals.length][0]); render(); }, { k, id: 'opt-' + k }));
  b.append(h('div.sect', 'Sound'), slider('music', 'Music'), slider('sfx', 'Effects'), toggle('muted', 'Mute all'),
    h('div.sect', 'Battle'), toggle('wait', 'Battle clock', 'Wait', 'Active'), cycle('speed', 'Battle speed', [[1, '1×'], [1.5, '1.5×'], [2, '2×']]), toggle('timing', 'Timed strikes'), toggle('assist', 'Story assist (easier)'),
    h('div.sect', 'Display & comfort'), slider('shake', 'Screen shake'), slider('flash', 'Flashes'), cycle('quality', 'Effects quality', [[1, 'High'], [0, 'Low']]), cycle('text', 'Text speed', [[1, 'Normal'], [1.8, 'Fast'], [9, 'Instant']]), toggle('guide', 'Objective guide'), toggle('run', 'Always run'));
}
export function openSettings(g) {
  const p = frame('Settings', { cls: 'narrow tall', id: 'settings' });
  const render = () => redraw(p, b => settingsBody(g, b, render));
  render(); g.panels.push(p);
}
export function openHelp(g) {
  const p = frame('How to play', { id: 'help' });
  const K = t => h('kbd', t);
  p.body.classList.add('help');
  p.body.append(h('div.cols',
    h('div', h('div.sect', 'Exploring'), h('ul',
      h('li', K('WASD'), 'or arrows to walk. Hold ', K('Shift'), 'to run. Or click where you want to go.'),
      h('li', K('E'), K('Enter'), K('Space'), 'talk, open, confirm.'),
      h('li', K('Esc'), K('M'), 'opens the menu. ', K('G'), 'walks to your objective.'),
      h('li', K('T'), 'travellers. ', K('1-8'), 'emotes.'),
      h('li', 'Touch: drag on the left to walk, tap the ground to go there, tap A to interact.')),
      h('div.sect', 'Across the ages'), h('p', 'What you change in one age echoes in the next. From the Still Hour you may ring the bell and face the end early. Finish the tale to unlock New Game+.')),
    h('div', h('div.sect', 'Battle'), h('ul',
      h('li', 'Act when a gauge fills. In Wait mode the clock stops while you choose.'),
      h('li', h('b.good', 'Combos'), ' need two or three ready heroes. Hold a turn and wait for an ally.'),
      h('li', 'Line and circle techs hit groups. Foes drift, so watch the preview.'),
      h('li', 'A red warning means a heavy attack is charging. Strike a weakness or use a breaking tech to ', h('b.gold', 'Break'), ' it, or Guard.'),
      h('li', K('Space'), 'as the ring closes for bonus damage or a timed guard.'),
      h('li', 'Resolve builds as you fight and unleashes a signature art. Each Aeon can be summoned once per battle.'),
      h('li', K('F'), 'auto-battle, ', K('R'), 'speed, ', K('Tab'), 'next hero.')),
      h('div.sect', 'Together'), h('p', `Link with other travellers to share battles. A combo between two players gains Resonance (+${T.comboHumanBonus * 100}%). In the Echo Raid everyone wears down one shared foe.`))));
  const base = p.key; p.key = k => { if (k === 'up' || k === 'down') { p.body.scrollTop += k === 'up' ? -60 : 60; return true; } if (k === 'ok') { p.dismiss(); return true; } return base(k); };
  g.panels.push(p);
}

// ---------------------------------------------------------------- shop
export function openShop(g, stock) {
  return g.panels.open_(() => {
    const s = g.s, p = frame('Peddler’s Wares', { cls: 'narrow', id: 'shop', foot: 'Have a look around.', closeLabel: 'Done' });
    const render = () => {
      p.meta.textContent = `${s.gold} G`;
      redraw(p, b => {
        for (const id of stock) {
          let name, desc, price, have, off = false;
          if (id === 'gear') { const t = s.gear + 1; name = t > GEAR_MAX ? 'Forge (masterwork)' : `Reforge gear +${t}`; desc = 'Sharper arms and sturdier coats for the whole party: +8% power and defence, +5% HP.'; price = gearCost(t); have = ''; off = t > GEAR_MAX; }
          else if (ITEM[id]) { const it = ITEM[id]; ({ name, desc, price } = it); have = `×${s.items[it.i]}`; off = s.items[it.i] >= 99; }
          else { const i = RELICS.findIndex(r => r.id === id), r = RELICS[i]; ({ name, desc, price } = r); off = !!((s.relics >> i) & 1); have = off ? 'Owned' : 'Relic'; desc = 'Relic: ' + desc; }
          b.append(item(name, () => { if (S.buy(s, id)) { render(); p.foot.textContent = `Bought ${name}.`; } }, { k: id, sub: have, cost: off && !ITEM[id] ? '—' : `${price} G`, off: off || s.gold < price, snd: 'coin', hover: () => { p.foot.textContent = desc; } }));
        }
      });
    };
    render();
    return p;
  });
}

// ---------------------------------------------------------------- results
export function showResults(g, r) {
  return g.panels.open_(() => {
    const p = frame(r.title ?? 'Victory', { cls: 'narrow victory', noClose: true, id: 'results' });
    const rows = r.rows.map(([k, v, suf]) => { const b = h('b', typeof v === 'number' ? '0' : v); return { k, v, b, suf: suf ?? '' }; });
    const xb = bar('xp');
    const extra = h('div', { style: 'opacity:0' }, r.levels ? h('p.learned.gold', { style: 'font-size:1.1em;color:#ffe080' }, `Level up! Now level ${r.level}`) : null, (r.notes ?? []).map(n => h('p.learned', n)));
    const done = btn('Continue', () => finish(), { cls: 'primary', id: 'continue', first: true });
    p.body.append(h('div.tally', rows.map(q => [h('span.dim', q.k), q.b])), r.xp !== undefined ? h('div', { style: 'margin:0 1em 1em' }, xb) : null, extra, h('div.row.mid', { style: 'margin-top:1em' }, done));
    let t = 0, shown = false;
    const paint = k => { for (const q of rows) if (typeof q.v === 'number') q.b.textContent = Math.round(q.v * k).toLocaleString() + q.suf; if (r.xp !== undefined) setBar(xb, r.levels && k < 1 ? (r.xp0 + k * (1 + r.xp - r.xp0)) % 1 : r.xp0 + (r.xp - r.xp0) * k); };
    const reveal = () => { if (shown) return; shown = true; paint(1); extra.style.opacity = 1; if (r.levels || r.notes?.length) g.sfx('level'); };
    const finish = () => { if (!shown && t < T.countUpSec) { t = T.countUpSec; reveal(); return; } p.close(true); };
    p.update = dt => { t += dt; if (!shown) { paint(Math.min(1, t / T.countUpSec)); if (t >= T.countUpSec) reveal(); } if (g.autoplay && t > 0.3) p.close(true); };
    p.key = k => { if ((k === 'ok' || k === 'back') && t > 0.25) { ui.sfx('ok'); finish(); } return true; };
    paint(0);
    return p;
  });
}
