// Shop, catch log, map, settings and the manual.
import { T } from './tuning.js';
import { ZONES, RARITY, STYLES, SP, RAID, LOG, CHAMPS, GUNS, gunDps, UPGRADES, UP_IDS, maxLevel, costOf, CAST_M, BAIT_WAIT, stats, CHAMP_NEED, BOSS_NEED } from './content.js';
import { ICON, GUN_ICON, fishIcon } from './icons.js';
import { BINDS, defaultKeys, keyName } from './input.js';
import { $, kgText } from './hud.js';
import { bits } from './sim.js';
import { fmt, clamp } from './util.js';
import * as I from './island.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const price = c => `<i>${ICON.coin}</i>${fmt(c)}`;

// ------------------------------------------------------------------ prefs
export function loadPrefs(raw) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const d = {
    sens: 1, invert: false, fov: T.fovDeg, mouseLock: true, assist: true, holdFire: false, toggleAim: false, toggleHold: false, autoDraw: true,
    music: 0.7, sfx: 0.9, muted: false, captions: false,
    quality: 'auto', shake: calm ? 0.2 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, rumble: 0.7, text: 1, hints: true, numbers: true, locals: true,
    assistReel: false, autoFire: false, tough: 1, speed: 1, god: false,
  };
  const p = { ...d };
  if (raw && typeof raw === 'object') for (const k in d) if (typeof raw[k] === typeof d[k] && (typeof d[k] !== 'number' || Number.isFinite(raw[k]))) p[k] = raw[k];
  p.sens = clamp(p.sens, 0.2, 3); p.fov = clamp(p.fov, 60, 95); p.text = clamp(p.text, 0.85, 1.5); p.speed = clamp(p.speed, 0.5, 1); p.tough = clamp(p.tough, 0.25, 1);
  for (const k of ['music', 'sfx', 'shake', 'flash', 'motion', 'rumble']) p[k] = clamp(p[k], 0, 1);
  p.keys = defaultKeys();
  if (raw?.keys) for (const k in p.keys) if (typeof raw.keys[k] === 'string' && raw.keys[k].length < 24) p.keys[k] = raw.keys[k];
  return p;
}

const pct = v => Math.round(v * 100) + '%';
const SETTINGS = [
  ['Controls', [
    ['sens', 'Look sensitivity', [0.2, 3, 0.05], v => v.toFixed(2) + '×'], ['fov', 'Field of view', [60, 95, 1], v => v + '°'],
    ['invert', 'Invert look'], ['mouseLock', 'Capture the mouse', null, 'Off: drag to look around'],
    ['assist', 'Aim assist', null, 'Helps on touch and gamepad'], ['holdFire', 'Hold to keep firing the pistol'],
    ['toggleAim', 'Toggle aim instead of holding'], ['toggleHold', 'Toggle reeling instead of holding'], ['autoDraw', 'Draw gun automatically in a fight'],
  ]],
  ['Sound', [['music', 'Music', [0, 1, 0.05], pct], ['sfx', 'Effects', [0, 1, 0.05], pct], ['muted', 'Mute everything'], ['captions', 'Captions for important sounds']]],
  ['Display', [
    ['quality', 'Graphics quality', { auto: 'Auto', high: 'High', medium: 'Medium', low: 'Low', min: 'Minimal' }, 'Applies after reloading'],
    ['shake', 'Screen shake', [0, 1, 0.05], pct], ['flash', 'Flashes', [0, 1, 0.05], pct], ['motion', 'Camera bob and zoom', [0, 1, 0.05], pct], ['rumble', 'Vibration', [0, 1, 0.05], pct],
    ['text', 'Interface size', [0.85, 1.5, 0.05], pct], ['hints', 'Hints'], ['numbers', 'Damage numbers'], ['locals', 'Local anglers on the beach'],
  ]],
  ['Assists', [
    ['assistReel', 'Automatic hooking and reeling'], ['autoFire', 'Fire when aiming at a fish'],
    ['tough', 'Damage taken', [0.25, 1, 0.05], pct], ['speed', 'Game speed (alone)', [0.5, 1, 0.1], pct], ['god', 'Take no damage'],
  ], 'You keep all progress with assists on. Sessions that take less damage or run slower are not ranked.'],
];

export function buildSettings(prefs, input, apply) {
  const root = $('setlist'); root.replaceChildren();
  for (const [title, rows, note] of SETTINGS) {
    root.append(el('h3', '', title)); if (note) root.append(el('p', 'note', note));
    for (const [k, name, spec, extra] of rows) {
      const row = el('label', 'opt'); row.append(el('span', '', name + (typeof extra === 'string' ? `<small>${extra}</small>` : '')));
      let c;
      if (Array.isArray(spec)) {
        c = el('input'); c.type = 'range'; [c.min, c.max, c.step] = spec; c.value = prefs[k];
        const o = el('output', '', extra(prefs[k]));
        c.oninput = () => { prefs[k] = +c.value; o.textContent = extra(prefs[k]); apply(k); };
        row.append(c, o);
      } else if (spec) {
        c = el('select'); for (const v in spec) c.add(new Option(spec[v], v)); c.value = prefs[k];
        c.onchange = () => { prefs[k] = c.value; apply(k); }; row.append(c);
      } else {
        c = el('input'); c.type = 'checkbox'; c.checked = prefs[k];
        c.onchange = () => { prefs[k] = c.checked; apply(k); }; row.append(c);
      }
      c.id = 'o-' + k; root.append(row);
    }
  }
  root.append(el('h3', '', 'Keys'));
  const warn = el('p', 'note', 'Click a key, then press the new one. Left click always casts and fires, right click aims, 1–6 pick gear, arrows look around.');
  root.append(warn);
  const grid = el('div', 'binds'); root.append(grid);
  const paint = () => {
    grid.replaceChildren();
    for (const k in BINDS) {
      const b = el('button', 'bind', `<span>${BINDS[k][1]}</span><kbd>${esc(keyName(prefs.keys[k]))}</kbd>`); b.id = 'k-' + k;
      b.onclick = () => {
        b.querySelector('kbd').textContent = '…';
        input.capture = code => {
          if (code) {
            const clash = Object.keys(prefs.keys).find(o => o !== k && prefs.keys[o] === code);
            if (clash) { prefs.keys[clash] = prefs.keys[k]; warn.textContent = `${keyName(code)} was used for "${BINDS[clash][1]}", so the two keys swapped.`; }
            prefs.keys[k] = code; apply('keys');
          }
          paint();
        };
      };
      grid.append(b);
    }
  };
  paint();
  const r = el('button', 'chip', 'Reset keys'); r.onclick = () => { prefs.keys = defaultKeys(); apply('keys'); paint(); }; root.append(r);
}

// ------------------------------------------------------------------ manual
export function buildHelp(label, device) {
  const k = a => `<kbd>${esc(label(a))}</kbd>`;
  const rows = device === 'touch'
    ? [['Left thumb', 'Move, and lean while reeling'], ['Drag right side', 'Look around'], ['Big button', 'Hold and release to cast, tap to hook, hold to reel or fire']]
    : [[k('move'), 'Move, and lean while reeling'], [k('look'), 'Look around'], [k('fire'), 'Hold and release to cast, press to hook, hold to reel or fire'], [k('aim'), 'Aim down sights, or reel in an empty line'],
      [k('jump'), 'Jump'], [k('dash'), 'Dodge'], [k('use'), 'Talk to Mae, open stashes'], [k('reload'), 'Reload, or cut the line'], [k('swap'), 'Swap rod and gun'], [device === 'pad' ? k('next') : '<kbd>1</kbd>–<kbd>6</kbd> / wheel', 'Pick gear'], [k('frenzy'), 'Feeding frenzy'], [k('log'), 'Catch log and map'], [k('emote'), 'Wave']];
  $('helpbody').innerHTML = `
  <div class="steps">
    <div><i>${ICON.bobber}</i><b>Cast</b><p>Face the sea, hold to wind up and let go. Longer throws reach deeper water with richer fish.</p></div>
    <div><i>${ICON.reel}</i><b>Reel</b><p>Strike when the bobber splashes. Hold to reel, let go before the line snaps, and lean against the pull.</p></div>
    <div><i>${ICON.damage}</i><b>Fight</b><p>Watch what lands. If it twitches and stands up, shoot it and dodge the red marks on the sand.</p></div>
    <div><i>${ICON.coin}</i><b>Upgrade</b><p>Spend coins with Salty Mae on tackle, training and bigger guns.</p></div>
  </div>
  <h3>Controls</h3><dl class="ctl">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>
  <h3>The waters</h3><div class="zones">${ZONES.map((z, i) => `<span style="--c:${z.color}"><b>${i + 1}. ${z.name}</b>${z.from} m out · ~${z.value} coins</span>`).join('')}</div>
  <h3>Know your opponent</h3><dl class="ctl">${Object.values(STYLES).filter(s => s !== STYLES.boss).map(s => `<dt>${s.name}</dt><dd>${s.tip}</dd>`).join('')}</dl>
  <h3>The big ones</h3><p>Land ${CHAMP_NEED} fish in one water and Mae will sell a lure for its champion. Beat ${BOSS_NEED} champions, reach the Abyss with the Leviathan Rod, and you can call up Ol' Chompers.</p>
  <p>Every catch stirs the tide. When it fills, King Krab climbs onto the home beach for everyone to fight. Help friends with their fish for a share of the coins, and stand beside a flattened angler to pick them up. If you go down, your dropped coins wait where you fell.</p>
  <p>About half of all fish put up a fight. One in 25 is golden and worth triple. Cast into the glowing hot spot for rarer fish.</p>`;
}

// ------------------------------------------------------------------ shop
export const SHOP_TABS = ['tackle', 'angler', 'guns', 'lures'];
function effect(id, lv) {
  const up = Object.fromEntries(UP_IDS.map(u => [u, 0])); up[id] = lv; const s = stats(up);
  return { bait: `${Math.round((1 - BAIT_WAIT[lv]) * 100)}% faster bites`, pole: lv >= 5 ? 'Holds a legend' : `Holds ${ZONES[lv].name} fish`, cast: `${CAST_M[lv]} m throw`, damage: `+${Math.round((s.dmgK - 1) * 100)}% damage`, reel: `+${Math.round((s.reelK - 1) * 100)}% reel speed`, health: `${s.maxHp} health` }[id];
}
export function tabHas(g, tab) {
  if (tab === 'guns') return GUNS.some((x, i) => !g.owns(i) && x.cost <= g.save.c);
  if (tab === 'lures') return !g.save.o && [1, 2, 3, 4, 5, 6].some(n => { const L = g.lureInfo(n); return !L.lock && !L.beaten && !(n === 6 && g.save.b) && L.cost <= g.save.c; });
  return UP_IDS.some(id => UPGRADES[id].tab === tab && costOf(id, g.lv(id)) !== null && costOf(id, g.lv(id)) <= g.save.c);
}

export function buildShop(g, tab, act) {
  const list = $('shoplist'), focus = document.activeElement?.id, top = list.scrollTop;
  $('shopcoins').textContent = fmt(g.save.c); $('shop').dataset.coins = g.save.c; $('shop').dataset.bought = g.stats.bought; $('shop').dataset.tab = tab;
  for (const t of SHOP_TABS) { const b = $('tab-' + t); b.setAttribute('aria-selected', t === tab); b.classList.toggle('dot', tabHas(g, t)); }
  const items = [];
  const item = (id, cls, art, body, btn, fn, color) => {
    const c = el('div', 'item ' + cls, `<div class="art">${art}</div><div class="body">${body}</div>`);
    if (color) c.style.setProperty('--c', color);
    const b = el('button', 'buy ' + (btn.cls || ''), btn.html); b.id = 'buy-' + id; b.setAttribute('aria-label', btn.aria);
    if (btn.off) b.setAttribute('aria-disabled', 'true');
    b.onclick = () => { const r = fn(); act.after(r, id); };
    c.append(b); items.push(c);
  };
  const buyBtn = (c, name) => ({ html: price(c), cls: c > g.save.c ? 'poor' : '', aria: `Buy ${name} for ${c} coins` });
  const pips = (lv, max) => `<div class="pips" aria-label="Level ${lv} of ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < lv ? 'on' : i === lv ? 'next' : ''}"></i>`).join('')}</div>`;

  if (tab === 'tackle' || tab === 'angler') {
    for (const id of UP_IDS) {
      const U = UPGRADES[id]; if (U.tab !== tab) continue;
      const lv = g.lv(id), max = maxLevel(id), c = costOf(id, lv);
      const title = U.tiers ? (c === null ? U.tiers[lv][0] : U.tiers[lv + 1][0]) : U.name;
      const desc = U.tiers ? (c === null ? U.tiers[lv][2] : U.tiers[lv + 1][2]) : U.what;
      const head = U.tiers ? `<small>${U.name} · now ${esc(U.tiers[lv][0])}</small>` : `<small>Training · level ${lv}/${max}</small>`;
      const delta = c === null ? `<span class="delta">${effect(id, lv)}</span>` : `<span class="delta">${effect(id, lv)} <em>→</em> <strong>${effect(id, lv + 1)}</strong></span>`;
      const color = id === 'cast' || id === 'pole' ? ZONES[Math.min(4, lv + (c === null ? 0 : 1))].color : null;
      item(id, c === null ? 'maxed' : '', ICON[U.icon], `${head}<b>${esc(title)}</b><p>${esc(desc)}</p>${delta}${pips(lv, max)}`, c === null ? { html: `<i>${ICON.check}</i>Maxed`, cls: 'done', off: 1, aria: `${U.name} maxed` } : buyBtn(c, title), () => g.buy(id), color);
    }
    if (tab === 'angler') {
      const full = g.p.hp >= g.st.maxHp;
      item('snack', '', ICON.snack, `<small>Refreshment</small><b>Coconut Cooler</b><p>Restores all health. You have ${Math.ceil(g.p.hp)} of ${g.st.maxHp}.</p>`, full ? { html: 'Full health', cls: 'done', off: 1, aria: 'Health is full' } : buyBtn(g.snackCost, 'Coconut Cooler'), () => g.buySnack());
    }
    $('shopfoot').textContent = tab === 'tackle' ? `You can reach ${ZONES[g.tier].name}. Deeper water pays more and bites harder.` : `Damage ${Math.round(g.st.dmgK * 100)}% · Reel ${Math.round(g.st.reelK * 100)}% · Health ${g.st.maxHp}`;
  } else if (tab === 'guns') {
    const top = gunDps(GUNS[4]);
    const stat = (n, v, t) => `<div class="gs"><span>${n}</span><u><i style="width:${Math.round(clamp(v, 0.04, 1) * 100)}%"></i></u><b>${t}</b></div>`;
    GUNS.forEach((G, i) => {
      const own = g.owns(i), eq = g.p.gun === i;
      const body = `<small>${G.auto ? (G.spinS ? 'Rotary' : 'Automatic') : 'Semi-automatic'}</small><b>${G.name}</b><p>${G.desc}</p><div class="gstats">${stat('Power', Math.sqrt(gunDps(G) / top), Math.round(gunDps(G) * g.st.dmgK) + '/s')}${stat('Rate', Math.sqrt(G.rps / 32), G.rps + '/s')}${stat('Ammo', Math.sqrt(G.mag / 240), G.mag)}</div>`;
      item(G.id, 'gun' + (eq ? ' eq' : ''), GUN_ICON[i], body, eq ? { html: `<i>${ICON.check}</i>Equipped`, cls: 'done', aria: `${G.name} equipped` } : own ? { html: 'Equip', cls: 'equip', aria: `Equip ${G.name}` } : buyBtn(G.cost, G.name), () => g.buyGun(i));
    });
    $('shopfoot').textContent = 'Ammo is free. Mae just likes the noise.';
  } else {
    for (let n = 1; n <= 6; n++) {
      const L = g.lureInfo(n), held = g.save.o === n, Z = ZONES[L.zone], beaten = n === 6 ? g.save.b > 0 : L.beaten;
      const known = !L.lock || beaten || (n < 6 && g.lv('cast') >= L.zone) || n === 6;
      const prog = n < 6 && !beaten && g.save.z[L.zone] < CHAMP_NEED ? pips(g.save.z[L.zone], CHAMP_NEED) : n === 6 && g.champs < BOSS_NEED ? pips(g.champs, BOSS_NEED) : '';
      const body = `<small>${n === 6 ? 'Legend' : 'Champion'} · ${Z.name}${beaten ? ' · Beaten ✓' : ''}</small><b>${known ? esc(L.sp.name) : '???'}</b><p>${L.lock ? esc(L.lock) + '.' : held ? `On your line. Cast into ${Z.name}.` : esc(L.sp.blurb)}</p>${prog}`;
      const btn = held ? { html: 'On your line', cls: 'done', off: 1, aria: 'Lure equipped' } : L.lock ? { html: `<i>${ICON.lock}</i>Locked`, cls: 'done', off: 1, aria: `Locked: ${L.lock}` } : g.save.o ? { ...buyBtn(L.cost, L.sp.name), cls: 'poor' } : buyBtn(L.cost, `${L.sp.name} lure`);
      item('lure' + n, 'lure' + (L.lock ? ' locked' : '') + (held ? ' eq' : ''), fishIcon(L.sp, !known), body, btn, () => g.buyLure(n), n === 6 ? RARITY[4].color : Z.color);
    }
    $('shopfoot').textContent = `Champions beaten: ${g.champs}/5. A lure stays on your line until you win.`;
  }
  list.replaceChildren(...items); list.scrollTop = top;
  if (focus && focus.startsWith('buy-')) $(focus)?.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ log
export const LOG_TABS = ['fish', 'map', 'stats'];
export const found = s => LOG.filter(sp => s.l[sp.i * 2] > 0).length;

export function buildLog(g, tab) {
  const body = $('logbody'), s = g.save;
  for (const t of LOG_TABS) $('tab-' + t).setAttribute('aria-selected', t === tab);
  body.dataset.tab = tab;
  const entry = sp => {
    const n = s.l[sp.i * 2], kg = s.l[sp.i * 2 + 1] / 10, R = RARITY[sp.rar];
    return `<div class="entry${n ? '' : ' unknown'}" style="--c:${R.color}"><div class="art">${fishIcon(sp, !n)}</div><small>${R.mark} ${R.name}</small><b>${n ? esc(sp.name) : '???'}</b>${n ? `<span>${n} caught · best ${kgText(kg)}</span><p>${esc(sp.blurb)}</p><em>${STYLES[sp.style].name}</em>` : `<span>${sp.boss ? 'Call it with a legend lure' : sp.champ ? 'Call it with a champion lure' : 'Not caught yet'}</span>`}</div>`;
  };
  if (tab === 'fish') {
    body.innerHTML = `<p class="note">${found(s)} of ${LOG.length} species logged.</p>` + ZONES.map((z, i) => `<h3 style="--c:${z.color}" class="zh">${z.name}<small>${s.z[i]} caught${(s.k >> i) & 1 ? ' · champion beaten' : s.z[i] >= CHAMP_NEED ? ' · champion lure ready' : ` · champion in ${CHAMP_NEED - s.z[i]}`}</small></h3><div class="entries">${LOG.filter(sp => sp.zone === i && !sp.boss).map(entry).join('')}</div>`).join('') + `<h3 class="zh" style="--c:${RARITY[4].color}">Legends</h3><div class="entries">${entry(SP.boss)}${entry(RAID)}</div>`;
  } else if (tab === 'map') {
    body.innerHTML = `<div class="mapwrap"><canvas id="mapc" width="640" height="640" aria-label="Map of the island"></canvas><ul class="legend"><li><i style="background:#fff"></i>You</li><li><i style="background:#ff7a45"></i>Salty Mae's shop</li><li><i style="background:#ffd24a"></i>Hot spot</li><li><i style="background:#7ad8ff"></i>Other anglers</li>${ZONES.map((z, i) => `<li class="${i > g.tier ? 'off' : ''}"><i style="background:${z.color}"></i>${z.name}${i > g.tier ? ' (locked)' : ''}</li>`).join('')}<li>Stashes found: ${bits(s.s)}/6</li></ul></div>`;
    drawMap(g);
  } else {
    const rows = [['Lifetime earnings', fmt(s.e)], ['Fish landed', fmt(s.t[0])], ['Fish knocked out', fmt(s.t[1])], ['Perfect hooksets', fmt(s.t[3])], ['Times flattened', fmt(s.t[2])], ['Champions beaten', `${bits(s.k)}/5`], ["Ol' Chompers beaten", s.b], ['King Krab toppled', s.t[4]], ["Mae's jobs done", s.q], ['Stashes found', `${bits(s.s)}/6`], ['Species logged', `${found(s)}/${LOG.length}`], ['Best session', fmt(s.r)], ['Guns owned', `${bits(s.g)}/5`], ['This session', fmt(g.stats.score)]];
    body.innerHTML = `<dl class="stats">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><h3>Hall of Fins</h3><div class="entries">${CHAMPS.map(entry).join('')}</div>`;
  }
}

let mapBase = null;
const MAP_R = 72;
function drawMap(g) {
  const c = $('mapc'); if (!c) return;
  const x = c.getContext('2d'), W = c.width, S = W / (MAP_R * 2);
  // north (-z) up, east (+x) right
  const X = v => (v + MAP_R) * S, Y = v => (v + MAP_R) * S;
  if (!mapBase) {
    const N = 200; mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = N;
    const b = mapBase.getContext('2d'), im = b.createImageData(N, N);
    const sea = [[95, 215, 200], [50, 160, 215], [50, 100, 190], [70, 60, 150], [60, 30, 80]];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const wx = (i / N) * 2 * MAP_R - MAP_R, wz = (j / N) * 2 * MAP_R - MAP_R, h = I.height(wx, wz); let col;
      if (h < 0) { const d = I.depthAt(wx, wz); let z = 0; ZONES.forEach((q, k) => { if (d >= q.from) z = k; }); col = sea[z]; }
      else { const k = 0.85 + clamp((I.height(wx - 1.5, wz - 1.5) - h) * -0.25, -0.25, 0.2); col = (h < 1.25 ? [238, 214, 160] : h > 7 ? [130, 140, 110] : [104, 168, 80]).map(v => v * k); }
      im.data.set([col[0], col[1], col[2], 255], (j * N + i) * 4);
    }
    b.putImageData(im, 0, 0);
  }
  x.imageSmoothingEnabled = true; x.drawImage(mapBase, 0, 0, W, W);
  x.fillStyle = '#9a6a40'; for (const d of I.DECKS) x.fillRect(X(d.x0), Y(d.z0), (d.x1 - d.x0) * S, (d.z1 - d.z0) * S);
  const dot = (wx, wz, r, col, t) => {
    x.beginPath(); x.arc(X(wx), Y(wz), r, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 3; x.strokeStyle = '#10262e'; x.stroke();
    if (t) { x.font = '700 20px Rubik, sans-serif'; x.textAlign = 'center'; x.lineWidth = 5; x.strokeText(t, X(wx), Y(wz) - r - 6); x.fillStyle = '#fff'; x.fillText(t, X(wx), Y(wz) - r - 6); }
  };
  // reach of the current throw
  x.setLineDash([8, 8]); x.strokeStyle = '#ffffffaa'; x.lineWidth = 2; x.beginPath(); x.arc(X(g.p.x), Y(g.p.z), g.st.castM * S, 0, 7); x.stroke(); x.setLineDash([]);
  dot(g.hot.x, g.hot.z, 10, '#ffd24a', 'Hot spot');
  dot(I.LIGHTHOUSE.x, I.LIGHTHOUSE.z, 8, '#f4f0e6', 'Lighthouse');
  dot(I.CAMP.x, I.CAMP.z, 6, '#ff9a3a', 'Camp');
  dot(I.RANGE.x, I.RANGE.z, 6, '#c8d8a0', 'Range');
  dot(I.SHOP.x, I.SHOP.z, 10, '#ff7a45', 'Mae');
  for (const cc of I.PROPS.caches) if ((g.save.s >> cc.i) & 1) dot(cc.x, cc.z, 4, '#c8a060');
  for (const a of g.allies.values()) dot(a.x, a.z, 6, a.down ? '#6ee07a' : '#7ad8ff');
  if (g.raid) dot(g.raid.x, g.raid.z, 11, '#ff4d5e', 'King Krab');
  for (const d of g.drops) if (d.kind === 'purse') dot(d.x, d.z, 8, '#ffc531', 'Purse');
  x.save(); x.translate(X(g.p.x), Y(g.p.z)); x.rotate(-g.p.yaw + Math.PI);
  x.beginPath(); x.moveTo(0, -15); x.lineTo(10, 11); x.lineTo(0, 6); x.lineTo(-10, 11); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#10262e'; x.stroke(); x.restore();
}
