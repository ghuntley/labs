// Battle interface: resources, dominion, production dock, powers, minimap, world labels.
import { F, clamp, damp } from './tuning.js';
import { R } from '../core/rules.js';
import { UNITS, BUILDINGS, POWERS, ROLE_INFO, DOCTRINES, B_HQ, B_OUTPOST, B_BARRACKS, B_FOUNDRY, UPGRADES, UPGRADE_STEP } from '../core/data.js';
import { N, FLAT, tideInfo } from '../core/map.js';
import { FOG } from '../core/sim.js';
import { icon, ROLE_ICON } from './icons.js';
import { keyFor, keyName } from './records.js';

const $ = (s, r = document) => r.querySelector(s);
export const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const cost = c => `<span class="cost"><i class="g">${icon('gold')}${c.gold}</i>${c.aether ? `<i class="a">${icon('aether')}${c.aether}</i>` : ''}</span>`;
const setText = (el, s) => { s = String(s); if (el._t !== s) { el._t = s; el.textContent = s; } };
const setHTML = (el, s) => { if (el._h !== s) { el._h = s; el.innerHTML = s; } };
// Same as setHTML, but when only numbers changed the nodes are patched in place,
// so a press that spans a refresh still lands as a click.
function patchHTML(el, s) {
  if (el._h === s) return;
  const shape = s.replace(/[\d.]+/g, '#');
  if (el._shape !== shape) { el._shape = shape; setHTML(el, s); return; }
  el._h = s;
  const t = document.createElement('template'); t.innerHTML = s;
  const walk = (a, b) => {
    for (let i = 0; i < b.childNodes.length; i++) {
      const x = a.childNodes[i], y = b.childNodes[i]; if (!x) return;
      if (y.nodeType === 3) { if (x.data !== y.data) x.data = y.data; continue; }
      if (y.nodeType !== 1) continue;
      for (const at of y.attributes) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
      walk(x, y);
    }
  };
  walk(el, t.content);
}
const BUILD_ORDER = [B_BARRACKS, 5, B_OUTPOST, B_FOUNDRY, 4];
const REASON = { citadel: ['The enemy Citadel has fallen', 'Your Citadel has fallen'], dominion: ['Dominion over the isles is yours', 'The enemy holds dominion over the isles'], time: ['You held the upper hand at the final bell', 'The enemy held the upper hand at the final bell'], surrender: ['Your rival has struck their colours', 'You struck your colours'] };
export const reasonText = (r, won) => (REASON[r] || ['', ''])[won ? 0 : 1];

export class Hud {
  constructor(app) {
    this.app = app; this.el = $('#hud'); this.ov = $('#overlay'); this.cx = this.ov.getContext('2d');
    this.dirty = true; this.t = 0; this.mt = 0; this.tab = 'train';
  }
  key(a) { return `<kbd>${keyName(keyFor(this.app.prefs, a))}</kbd>`; }
  pic(key, side, fallback) {
    const g = this.g, url = this.app.portraits?.get(key, g.sc.teamCss[side === g.me ? 0 : 1]);
    return url ? `<img src="${url}" alt="" draggable="false">` : icon(fallback);
  }

  mount(g) {
    this.g = g; this.shown = { gold: g.v.gold, aether: g.v.aether }; this.dirty = true; this.tab = 'train'; this.bannerQ = []; this.bannerT = 0; this.offerKey = ''; this.picked = 0; this.hold = 0; this.glow = '';
    const f = g.f, P = POWERS[f];
    this.el.className = ''; this.el.dataset.tab = this.tab;
    this.el.style.setProperty('--me', g.sc.teamCss[0]); this.el.style.setProperty('--foe', g.sc.teamCss[1]);
    this.el.innerHTML = `
    <div id="top">
      <div id="res" class="plate">
        <div class="r gold" data-tip="gold">${icon('gold')}<b id="r-gold">0</b></div>
        <div class="r aether" data-tip="aether">${icon('aether')}<b id="r-aether">0</b></div>
        <div class="r supply" data-tip="supply">${icon('supply')}<b id="r-supply">0</b></div>
      </div>
      <div id="dom">
        <div class="dom-row"><span class="dom-n me" id="d-me">0</span>
          <div class="dom-bar me"><i id="d-mebar"></i></div>
          <div id="spires">${g.map.spires.map((s, i) => `<button class="pip" data-spire="${i}" aria-label="Go to spire ${i + 1}">${icon('spire')}</button>`).join('')}</div>
          <div class="dom-bar foe"><i id="d-foebar"></i></div><span class="dom-n foe" id="d-foe">0</span></div>
        <div class="sub-row"><span id="clock">0:00</span><span id="tide" data-tip="tide">${icon('tide')}<span id="tide-t"></span><i class="tide-g"><i id="tide-f"></i></i></span><span id="net"></span></div>
      </div>
      <div id="sys">
        <button id="s-steward" class="chip" data-tip="steward" aria-label="Steward">${icon('steward')}<span></span></button>
        ${g.s.online ? '' : `<button id="s-speed" class="chip" data-tip="speed" aria-label="Game speed">${icon('fast')}<span>1×</span></button>`}
        <button id="s-menu" class="icon-btn" aria-label="Menu">${icon('menu')}</button>
      </div>
    </div>
    <div id="left"><div id="goal" class="plate" hidden></div><div id="toasts" aria-live="polite"></div></div>
    <div id="banner" aria-live="polite"></div>
    <div id="caption" hidden></div>
    <div id="offer" hidden></div>
    <div id="bottom">
      <div id="mapwrap" class="plate"><canvas id="minimap" width="200" height="200" aria-label="Minimap" data-game-controls></canvas></div>
      <div id="mid">
        <div id="modebar" class="plate" hidden></div>
        <div id="cmds">
          <button id="c-army" class="cmd" data-tip="army">${icon('army')}<span>Army</span><em id="c-army-n"></em>${this.key('army')}</button>
          <button id="c-home" class="cmd" data-tip="home">${icon('home')}<span>Base</span>${this.key('home')}</button>
          <button id="c-box" class="cmd touch-only" aria-pressed="false">${icon('box')}<span>Select</span></button>
          <span id="c-ctx"></span>
        </div>
        <div id="sel" class="plate" hidden></div>
      </div>
      <div id="right">
        <div id="powers">${P.map((p, i) => `<button class="pow" id="p-${i}" data-p="${i}" data-tip="p${i}" aria-label="${p.name}">${icon(p.key)}<i class="cd"></i><b class="cdt"></b><span class="pc">${p.aether}</span>${this.key('p' + i)}</button>`).join('')}</div>
        <div id="dock" class="plate">
          <div id="tabs"><button data-tab="train" id="tab-train">${icon('guard')}Train</button><button data-tab="build" id="tab-build">${icon('barracks')}Build</button></div>
          <div class="row" id="row-train">${[1, 2, 3, 4, 5].map(r => `<button class="slot" id="t-${r}" data-t="${r}" data-tip="t${r}" aria-label="Train ${g.uname(r)}">
            <span class="pic">${this.pic(`u:${f}:${r}`, g.me, ROLE_ICON[r])}</span><span class="role r${r}">${icon(ROLE_ICON[r])}</span>${this.key('t' + r)}
            <em class="qn"></em><i class="prog"></i><span class="ctr" hidden>▲</span><span class="au" hidden>${icon('auto')}</span><span class="nm">${ROLE_INFO[r].role}</span><span class="cw"></span></button>`).join('')}</div>
          <div class="row" id="row-build">${BUILD_ORDER.map(b => `<button class="slot" id="b-${b}" data-b="${b}" data-tip="b${b}" aria-label="Build ${g.bname(b)}">
            <span class="pic">${this.pic(`b:${f}:${b}`, g.me, BUILDINGS[b].key)}</span><em class="qn"></em><i class="prog"></i><span class="nm">${['', 'Expand', 'Barracks', 'Foundry', 'Tower', 'Aether'][b]}</span>${cost(BUILDINGS[b])}</button>`).join('')}</div>
          <div id="row-up">${UPGRADES.map((u, i) => `<button class="upg" id="u-${i}" data-u="${i}" data-tip="u${i}" aria-label="Research ${u.name}"><i class="fill"></i>${icon(u.icon)}<span>${['Arms', 'Plating'][i]}</span><b class="lv"></b><span class="cw"></span></button>`).join('')}</div>
        </div>
      </div>
    </div>
    <div id="tip" class="plate" hidden></div>
    <div id="endcard" hidden></div>`;
    const q = s => $(s, this.el);
    this.e = Object.fromEntries(['r-gold', 'r-aether', 'r-supply', 'd-me', 'd-foe', 'd-mebar', 'd-foebar', 'clock', 'tide', 'tide-t', 'tide-f', 'net', 's-steward', 's-speed', 'goal', 'toasts', 'banner', 'caption', 'offer', 'modebar', 'minimap', 'c-army-n', 'c-ctx', 'c-box', 'sel', 'tip', 'endcard', 'tabs'].map(i => [i, q('#' + i)]));
    this.pips = [...this.el.querySelectorAll('.pip')];
    this.slots = [1, 2, 3, 4, 5].map(r => q('#t-' + r)); this.bslots = BUILD_ORDER.map(b => q('#b-' + b)); this.pows = [0, 1, 2, 3].map(i => q('#p-' + i)); this.ups = [0, 1].map(i => q('#u-' + i));
    this.bind(); this.paintMap();
    this.el.hidden = false;
    this.refresh();
  }
  unmount() { this.el.hidden = true; this.el.innerHTML = ''; this.g = null; this.cx.clearRect(0, 0, this.ov.width, this.ov.height); for (const k in this.el.dataset) delete this.el.dataset[k]; }

  bind() {
    const g = this.g, el = this.el;
    let lp = null, longed = false;
    el.onpointerdown = e => {
      this.pressing = performance.now();
      const s = e.target.closest('[data-t]'); longed = false; clearTimeout(lp);
      if (s && e.pointerType !== 'mouse') lp = setTimeout(() => { longed = true; g.toggleAuto(+s.dataset.t); g.buzz(20); }, 480);
      const tipEl = e.target.closest('[data-tip]');
      if (tipEl && !s && e.pointerType !== 'mouse' && !tipEl.matches('button')) this.showTip(tipEl, 2500);
    };
    el.onpointerup = el.onpointercancel = () => { clearTimeout(lp); this.pressing = 0; };
    el.oncontextmenu = e => {
      e.preventDefault();
      const s = e.target.closest('[data-t]'); if (!s || this.app.touch) return;
      if (e.shiftKey || !g.trainState(+s.dataset.t).q) g.toggleAuto(+s.dataset.t); else g.cancelTrain(+s.dataset.t);
    };
    el.onmouseover = e => { if (this.app.touch) return; const t = e.target.closest('[data-tip]'); if (t) this.showTip(t); else this.hideTip(); };
    el.onmouseleave = () => this.hideTip();
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b || !this.g) return;
      if (longed) { longed = false; return; }
      if (e.detail) b.blur();
      const d = b.dataset, id = b.id;
      if (g.over) return;
      this.dirty = true;
      if (d.t) { if (e.altKey) g.toggleAuto(+d.t); else if (!g.train(+d.t, e.shiftKey ? 5 : 1)) this.nope(b); if (this.app.touch) this.flashInfo(b); }
      else if (d.b) { if (g.startBuild(+d.b) === false) this.nope(b); }
      else if (d.u) { if (!g.research(+d.u)) this.nope(b); else if (this.app.touch) this.caption(`${UPGRADES[+d.u].name}: ${UPGRADES[+d.u].text}`, true); }
      else if (d.p) { g.startPower(+d.p); if (!g.mode) this.nope(b); }
      else if (d.tab) { this.tab = d.tab; el.dataset.tab = this.tab; g.sfx('click'); }
      else if (d.spire) { const s = g.map.spires[+d.spire]; g.lookAt(s.x, s.z); g.sfx('click'); }
      else if (d.cmd) g.order(d.cmd);
      else if (id === 'offer-t') { this.e.offer.classList.toggle('fold'); g.sfx('click'); }
      else if (d.doc !== undefined) { if (g.send({ t: 'doctrine', i: +d.doc })) { this.e.offer.hidden = true; this.picked = g.v.t; } }
      else if (d.only) g.select(g.selUnits().filter(u => u.role === +d.only));
      else if (d.go) { const [x, z] = d.go.split(',').map(Number); g.lookAt(x, z); }
      else if (d.act) this.selAct(d.act, b);
      else if (id === 'c-army') g.selectArmy();
      else if (id === 'c-home') g.goHome();
      else if (id === 'c-box') { this.app.input.boxMode = !this.app.input.boxMode; g.sfx('click'); }
      else if (id === 's-menu') this.app.pause();
      else if (id === 's-steward') { const n = (g.v.steward + 1) % 3; g.send({ t: 'steward', v: n }); g.sfx('click'); this.toast(['Steward off. You manage everything', 'Steward trains and assigns harvesters', 'Steward runs your economy, builds and trains for you'][n], 'info'); }
      else if (id === 's-speed') { const o = [1, 1.5, 2]; g.userSpeed = o[(o.indexOf(g.userSpeed || 1) + 1) % 3]; g.s.speed = g.userSpeed * (g.meta.speed || 1); g.sfx('click'); }
      else if (id === 'g-skip') { g.guide.on = false; g.hint = null; this.app.tutorialDone(); }
      else if (id === 'g-find') { const s = g.guide.step, p = s?.at?.(); if (p) g.lookAt(p.x, p.z); }
      else if (id === 'm-ok') g.confirmBuild(false);
      else if (id === 'm-no') g.cancelMode();
    };
    // minimap
    const mm = this.e.minimap; let drag = false;
    const at = e => { const r = mm.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * N, z = (e.clientY - r.top) / r.height * N; if (g.me) { x = N - x; z = N - z; } return { x: clamp(x, 2, N - 2), z: clamp(z, 2, N - 2) }; };
    mm.oncontextmenu = e => e.preventDefault();
    mm.onpointerdown = e => {
      e.stopPropagation(); if (g.over) return; const p = at(e);
      if (e.button === 2) { g.moveTo(p.x, p.z, e.shiftKey); return; }
      if (g.mode && (g.mode.k === 'attack' || g.mode.k === 'move')) { g.moveTo(p.x, p.z, e.shiftKey, g.mode.k); g.cancelMode(); return; }
      drag = true; try { mm.setPointerCapture(e.pointerId); } catch {} g.lookAt(p.x, p.z, true);
    };
    mm.onpointermove = e => { if (drag) { const p = at(e); g.lookAt(p.x, p.z, true); } };
    mm.onpointerup = mm.onpointercancel = mm.onlostpointercapture = () => { drag = false; };
  }
  selAct(a, b) {
    const g = this.g, s = g.selected()[0];
    if (a === 'clear') return g.select([]);
    if (!s) return;
    if (a === 'worker') g.train(0);
    else if (a === 'scrap') { if (s.built < 1 || b.dataset.sure) { this.hold = 0; g.send({ t: 'scrap', id: s.id }); } else { b.dataset.sure = 1; b.querySelector('span').textContent = 'Confirm?'; this.hold = performance.now() + 2500; } }
    else if (a === 'rally') { g.mode = { k: 'rally', id: s.id }; g.sfx('click'); }
    else if (a === 'unq') g.send({ t: 'cancel', id: s.id, i: +b.dataset.i });
  }
  nope(b) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); }
  flashInfo(b) { const r = +b.dataset.t; this.caption(`${this.g.uname(r)} · ${ROLE_INFO[r].role}. ${this.counterText(r)}`, true); }
  counterText(r) { const i = ROLE_INFO[r]; return [i.beats.length ? `Strong vs ${i.beats.map(x => ROLE_INFO[x].role).join(', ')}.` : '', i.weak.length ? `Weak vs ${i.weak.map(x => ROLE_INFO[x].role).join(', ')}.` : ''].join(' '); }

  // ---------- tooltips ----------
  tipHTML(k) {
    const g = this.g, v = g.v;
    if (k === 'gold') return `<h4>${icon('gold')} Gold</h4><p>Harvesters mine gold from lodes. Claim more lodes with ${g.an(g.bname(B_OUTPOST))}, and grab salvage from fallen foes.</p>`;
    if (k === 'aether') return `<h4>${icon('aether')} Aether</h4><p>Fuel for powers and heavy units. Flows from your Citadel, held spires (+${R.spireAetherPerSec}/s) and each ${g.bname(5)} (+${R.wellAetherPerSec}/s). Holds ${R.aetherCap}.</p>`;
    if (k === 'supply') return `<h4>${icon('supply')} Supply</h4><p>Room for fighters. Each ${g.bname(B_OUTPOST)} adds ${R.outpostSupply}, up to ${R.maxSupply}.</p>`;
    if (k === 'tide') return `<h4>${icon('tide')} The tide</h4><p>At high tide the sandy fords flood. Wading troops move at ${Math.round(R.wadeSpeed * 100)}% speed and take ${Math.round((R.wadeDamageTaken - 1) * 100)}% more damage. Breaker waves hit 30% harder.</p><p>Hold more spires than your rival to build <b>dominion</b>. Reach 100 to win.</p>`;
    if (k === 'steward') return `<h4>${icon('steward')} Steward</h4><p><b>Off</b>: you do it all.<br><b>Eco</b>: trains and assigns harvesters.<br><b>Full</b>: also builds and trains a countering army while you command.</p>`;
    if (k === 'speed') return '<h4>Game speed</h4><p>Cycles 1×, 1.5× and 2×.</p>';
    if (k === 'army') return '<h4>Select army</h4><p>Selects every fighter. Press again to look at them.</p>';
    if (k === 'home') return '<h4>Base</h4><p>Return to your Citadel.</p>';
    const C = { attack: ['Attack-move', 'Advance and fight everything on the way.'], move: ['Move', 'Go there without stopping to fight.'], retreat: ['Fall back', `Run for home with a burst of speed${v.retreatCd ? ` (burst ready in ${v.retreatCd}s)` : ''}.`], hold: ['Hold ground', 'Stand fast and fire only at what comes in range.'], stop: ['Stop', 'Cancel orders.'] };
    if (C[k]) return `<h4>${C[k][0]}</h4><p>${C[k][1]}</p>`;
    const n = +k.slice(1);
    if (k[0] === 't') {
      const u = UNITS[g.f][n], st = g.trainState(n), i = ROLE_INFO[n];
      return `<h4>${u.name} <small>${i.role}</small></h4>${cost(st)}<p>${u.text} ${n === 5 ? '' : i.blurb}</p>
      <dl><dt>Health</dt><dd>${u.hp}${u.shield ? ` +${u.shield}` : ''}</dd><dt>Damage</dt><dd>${Math.round(u.dmg / u.cd)}/s</dd><dt>Range</dt><dd>${u.range > 2 ? u.range.toFixed(0) : 'Melee'}</dd><dt>Supply</dt><dd>${u.supply}</dd></dl>
      ${i.beats.length ? `<p class="good">▲ Strong against ${i.beats.map(x => ROLE_INFO[x].role).join(', ')}</p>` : ''}${i.weak.length ? `<p class="bad">▼ Weak against ${i.weak.map(x => ROLE_INFO[x].role).join(', ')}</p>` : ''}
      ${st.err ? `<p class="bad">${g.explain(st.err)}</p>` : ''}<p class="fine">Shift-click ×5 · Right-click cancels · Alt-click auto-trains</p>`;
    }
    if (k[0] === 'b') { const b = BUILDINGS[n], st = g.buildState(n); return `<h4>${g.bname(n)}</h4>${cost(b)}<p>${b.blurb}</p>${b.trains.length && n !== B_OUTPOST ? `<p>${b.trains.map(r => g.uname(r)).join(' · ')}</p>` : ''}${st.err ? `<p class="bad">${g.explain(st.err)}</p>` : ''}`; }
    if (k[0] === 'u') { const u = UPGRADES[n], st = g.researchState(n); return `<h4>${icon(u.icon)} ${u.name} <small>Level ${st.lv}/3</small></h4>${st.max ? '' : cost(st)}<p>${u.text} Researched at your Citadel. Now +${Math.round(st.lv * UPGRADE_STEP * 100)}%.</p>${st.err ? `<p class="bad">${g.explain(st.err)}</p>` : ''}`; }
    if (k[0] === 'p') { const p = POWERS[g.f][n], st = g.powerState(n); return `<h4>${icon(p.key)} ${p.name}</h4><span class="cost"><i class="a">${icon('aether')}${st.aether}</i><i>${Math.round(st.cd)}s cooldown</i></span><p>${p.blurb}</p>${p.shape === 'line' ? '<p class="fine">Drag to aim, or click for automatic aim.</p>' : ''}`; }
    return '';
  }
  showTip(t, ms) {
    const tip = this.e.tip, h = this.tipHTML(t.dataset.tip); if (!h) return;
    this.tipFor = t; setHTML(tip, h); tip.hidden = false;
    const r = t.getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
    tip.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px';
    tip.style.top = (r.top > innerHeight / 2 ? Math.max(8, r.top - hh - 10) : r.bottom + 10) + 'px';
    clearTimeout(this.tipTO); if (ms) this.tipTO = setTimeout(() => this.hideTip(), ms);
  }
  hideTip() { if (this.e?.tip) this.e.tip.hidden = true; this.tipFor = null; }

  // ---------- messages ----------
  toast(text, kind = 'info', at) {
    if (!this.g) return;
    const box = this.e.toasts, last = box.lastElementChild;
    if (last && last._s === text) { last._n = (last._n || 1) + 1; last.querySelector('span').textContent = `${text} ×${last._n}`; clearTimeout(last._to); last._to = setTimeout(() => last.remove(), F.toastSec * 1000); return; }
    const d = document.createElement(at ? 'button' : 'div'); d.className = 'toast ' + kind; d._s = text;
    d.innerHTML = (kind === 'alert' || kind === 'bad' ? icon('alert') : kind === 'good' ? icon('check') : kind === 'tide' ? icon('tide') : '') + '<span></span>';
    d.querySelector('span').textContent = text;
    if (at) d.dataset.go = `${at.x},${at.z}`;
    box.append(d); while (box.children.length > 4) box.firstChild.remove();
    d._to = setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 300); }, (at ? 5 : F.toastSec) * 1000);
  }
  banner(title, sub, kind) { if (!this.g) return; this.bannerQ.push({ title, sub, kind }); if (this.bannerQ.length > 2) this.bannerQ.shift(); }
  caption(text, force) {
    if (!this.g || (!force && !this.app.prefs.captions)) return;
    const c = this.e.caption; c.textContent = text; c.hidden = false; clearTimeout(this.capTO); this.capTO = setTimeout(() => { c.hidden = true; }, 2600);
  }
  ended(won, reason) {
    if (!this.g) return;
    const c = this.e.endcard; this.el.classList.add('over'); this.hideTip();
    c.className = won ? 'won' : 'lost'; c.innerHTML = `<h1>${won ? 'Victory' : 'Defeat'}</h1><p>${reasonText(reason, won)}</p>`; c.hidden = false;
  }

  // ---------- refresh ----------
  update(dt) {
    const g = this.g; if (!g) return;
    const k = F.on.countUp ? damp(F.countUpK, dt) : 1;
    for (const r of ['gold', 'aether']) { const t = g.v[r]; this.shown[r] = t < this.shown[r] ? t : this.shown[r] + (t - this.shown[r]) * k; if (Math.abs(t - this.shown[r]) < 1) this.shown[r] = t; setText(this.e['r-' + r], Math.round(this.shown[r])); }
    this.bannerT -= dt;
    if (this.bannerT <= 0) {
      const b = this.bannerQ.shift(), el = this.e.banner;
      if (b) { el.className = 'show ' + b.kind; el.innerHTML = `<h2>${b.title}</h2><p>${b.sub}</p>`; this.bannerT = F.bannerSec; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
      else if (el.className) { el.className = ''; }
    }
    this.t -= dt; this.mt -= dt;
    if (this.dirty || this.t <= 0) { this.t = 1 / F.hudHz; this.dirty = false; this.refresh(); }
    if (this.mt <= 0) { this.mt = 1 / F.minimapHz; this.drawMap(); }
  }
  refresh() {
    const g = this.g, v = g.v, e = this.e, me = g.me;
    setText(e['r-supply'], `${v.supply}/${v.cap}`);
    e['r-supply'].parentElement.classList.toggle('full', v.supply + v.queued >= v.cap - 1);
    const dm = v.dom[me] / R.dominionGoal, df = v.dom[1 - me] / R.dominionGoal;
    setText(e['d-me'], Math.floor(dm * 100)); setText(e['d-foe'], Math.floor(df * 100));
    e['d-mebar'].style.width = dm * 100 + '%'; e['d-foebar'].style.width = df * 100 + '%';
    this.pips.forEach((p, i) => { const s = v.spireState[i]; const c = 'pip ' + (s.owner < 0 ? '' : s.owner === me ? 'me' : 'foe') + (s.contested ? ' hot' : ''); if (p.className !== c) p.className = c; });
    const left = v.limit ? v.limit - v.t : 0;
    setText(e.clock, v.limit && left < 180 ? `${clock(Math.max(0, left))} left` : clock(v.t));
    const td = tideInfo(v.t);
    setText(e['tide-t'], `${td.high ? 'High' : 'Low'} tide · ${td.high ? 'falls' : 'rises'} ${clock(Math.ceil(td.next))}`);
    e.tide.classList.toggle('warn', td.next < R.tideWarnSec); e.tide.classList.toggle('high', td.high);
    e['tide-f'].style.height = ((td.level - R.tideLow) / (R.tideHigh - R.tideLow) * 100).toFixed(0) + '%';
    if (g.s.online) { setText(e.net, !g.s.connected ? 'Reconnecting…' : !g.s.rivalHere && v.winner < 0 ? `${g.s.rival} disconnected` : `vs ${g.s.rival}`); e.net.classList.toggle('bad', !g.s.connected || !g.s.rivalHere); }
    setText(e['s-steward'].lastElementChild, ['Manual', 'Steward', 'Auto'][v.steward]); e['s-steward'].dataset.v = v.steward;
    if (e['s-speed']) setText(e['s-speed'].lastElementChild, `${g.userSpeed || 1}×`);

    const pick = g.counterPick();
    this.slots.forEach((b, i) => {
      const r = i + 1, st = g.trainState(r);
      b.classList.toggle('off', !!st.err); b.classList.toggle('locked', st.locked);
      setText(b.children[3], st.q || ''); b.children[4].style.width = (st.prog * 100).toFixed(0) + '%';
      b.children[5].hidden = pick !== r || !this.app.prefs.hints; b.children[6].hidden = !v.auto[r];
      setHTML(b.lastElementChild, cost(st));
    });
    this.bslots.forEach(b => {
      const t = +b.dataset.b, st = g.buildState(t), mine = g.myB(t), wip = mine.find(x => x.built < 1);
      b.classList.toggle('off', !!st.err); b.classList.toggle('locked', st.locked); b.classList.toggle('on', g.mode?.k === 'build' && g.mode.type === t);
      setText(b.children[1], mine.length || ''); b.children[2].style.width = wip ? (wip.built * 100).toFixed(0) + '%' : '0';
    });
    this.ups.forEach((b, i) => {
      const st = g.researchState(i);
      b.classList.toggle('off', !!st.err && !st.active); b.classList.toggle('on', st.active);
      b.children[0].style.width = (st.prog * 100).toFixed(0) + '%';
      setText(b.children[3], '◆'.repeat(st.lv) + '◇'.repeat(3 - st.lv));
      setHTML(b.lastElementChild, st.max ? 'Max' : st.active ? Math.round(st.prog * 100) + '%' : cost(st));
    });
    this.pows.forEach((b, i) => {
      const st = g.powerState(i);
      b.classList.toggle('off', !!st.err); b.classList.toggle('on', g.mode?.k === 'power' && g.mode.p === i); b.classList.toggle('ready', !st.err);
      b.children[1].style.setProperty('--cd', (st.left / st.cd * 360).toFixed(0) + 'deg');
      setText(b.children[2], st.left > 0 ? Math.ceil(st.left) : ''); setText(b.children[3], st.aether);
    });

    // selection & context commands
    const sel = g.selected(), units = g.selUnits(), army = g.army();
    setText(e['c-army-n'], army.length);
    e['c-box'].setAttribute('aria-pressed', String(this.app.input.boxMode));
    const ctx = units.length ? ['attack', 'retreat', 'hold', 'stop'].map(c => `<button class="cmd ${g.mode?.k === c ? 'on' : ''}" id="c-${c}" data-cmd="${c}" data-tip="${c}">${icon(c)}<span>${{ attack: 'Attack', retreat: 'Fall back', hold: 'Hold', stop: 'Stop' }[c]}</span>${this.key(c)}</button>`).join('') + `<button class="cmd touch-only" data-act="clear" aria-label="Deselect">${icon('close')}</button>` : '';
    if (!(this.pressing && performance.now() - this.pressing < 1500)) setHTML(e['c-ctx'], ctx);
    this.drawSel(sel, units);
    this.drawMode(); this.drawOffer(); this.drawGoal();
    if (this.tipFor && !e.tip.hidden) { if (!this.tipFor.isConnected) this.hideTip(); else setHTML(e.tip, this.tipHTML(this.tipFor.dataset.tip)); }

    const d = this.el.dataset;
    d.gold = v.gold; d.aether = v.aether; d.supply = v.supply; d.cap = v.cap; d.sel = sel.length; d.army = army.length; d.t = Math.floor(v.t);
    d.blds = g.myB().length; d.mode = g.mode?.k || ''; d.online = g.s.online ? 1 : 0; d.cmds = g.cmds; d.step = g.guide?.step?.id || ''; d.queued = v.queued;
    d.spires = v.spireState.filter(s => s.owner === me).length; d.foes = [...v.units.values()].filter(u => u.side !== me).length; d.over = g.over ? 1 : 0;
    d.roads = v.roads.length; d.docs = v.doc.length; d.up = v.up[0] + v.up[1] + (v.res ? 1 : 0); d.ready = g.myB(B_BARRACKS, true).length; d.steward = v.steward; d.dom = Math.max(v.dom[0], v.dom[1]);
  }
  drawSel(sel, units) {
    const g = this.g, el = this.e.sel;
    const now = performance.now();
    if (sel.length && !el.hidden && (this.hold > now || (this.pressing && now - this.pressing < 1500))) return;
    if (!sel.length) { el.hidden = true; patchHTML(el, ''); return; }
    el.hidden = false;
    const bar = (f, c = '') => `<span class="hp ${c}"><i style="width:${Math.round(f * 100)}%"></i></span>`;
    const s = sel[0], mine = s.side === g.me, f = g.v.factions[s.side];
    if (sel.length === 1 || !units.length) {
      if (s.b) {
        const d = s.def; let h = `<div class="one"><span class="pic">${this.pic(`b:${f}:${s.type}`, s.side, d.key)}</span><div class="info"><h3>${mine ? '' : '<em class="foe">Enemy</em> '}${g.bname(s.type, s.side)}</h3>${bar(s.hp, mine ? '' : 'foe')}<p>${Math.round(s.hp * s.max)} / ${s.max}${s.built < 1 ? ` · Building ${Math.round(s.built * 100)}%` : s.ghost ? ' · Last seen here' : ''}</p>`;
        if (mine && s.queue.length) h += `<div class="queue">${s.queue.map((r, i) => `<button data-act="unq" data-i="${i}" aria-label="Cancel ${g.uname(r)}" style="--p:${i ? 0 : s.prog.toFixed(2)}">${icon(ROLE_ICON[r])}</button>`).join('')}</div>`;
        else if (s.built >= 1) h += `<p class="fine">${d.blurb}</p>`;
        h += '</div>';
        if (mine) {
          h += '<div class="acts">';
          if (s.built >= 1 && d.drop) h += `<button data-act="worker" class="mini" id="a-worker">${icon('worker')}<span>Harvester</span>${cost({ gold: UNITS[f][0].gold })}</button>`;
          if (s.built >= 1 && (s.type === B_BARRACKS || s.type === B_FOUNDRY)) h += `<button data-act="rally" class="mini">${icon('outpost')}<span>Rally</span></button>`;
          if (s.type !== B_HQ) h += `<button data-act="scrap" class="mini" id="a-scrap">${icon('trash')}<span>${s.built < 1 ? 'Cancel' : 'Salvage'}</span></button>`;
          h += '</div>';
        }
        patchHTML(el, h + '</div>'); return;
      }
      const u = s.def, i = ROLE_INFO[s.role];
      patchHTML(el, `<div class="one"><span class="pic">${this.pic(`u:${f}:${s.role}`, s.side, ROLE_ICON[s.role])}</span><div class="info"><h3>${mine ? '' : '<em class="foe">Enemy</em> '}${u.name} <span class="stars">${'★'.repeat(s.rank)}</span></h3>${bar(s.hp, mine ? '' : 'foe')}
        <p>${i.role} · ${Math.round(s.hp * s.max)} hp${u.shield ? ` · ${Math.round(s.sh * u.shield)} shield` : ''} · ${Math.round(u.dmg / u.cd)} dps</p><p class="fine">${this.counterText(s.role) || i.blurb}</p></div></div>`);
      return;
    }
    const by = {}; for (const u of units) (by[u.role] ||= []).push(u);
    patchHTML(el, `<div class="many">${Object.keys(by).sort((a, b) => b - a).map(r => { const l = by[r], hp = l.reduce((a, u) => a + u.hp, 0) / l.length; return `<button class="grp" data-only="${r}" aria-label="${l.length} ${g.uname(r)}"><span class="pic">${this.pic(`u:${g.f}:${r}`, g.me, ROLE_ICON[r])}</span><b>${l.length}</b><span class="role r${r}">${icon(ROLE_ICON[r])}</span>${bar(Math.round(hp * 20) / 20)}</button>`; }).join('')}</div>`);
  }
  drawMode() {
    const g = this.g, m = g.mode, el = this.e.modebar, T = this.app.touch;
    if (!m) { el.hidden = true; setHTML(el, ''); return; }
    el.hidden = false; let h;
    const no = `<button id="m-no" class="mini">${icon('close')}<span>Cancel</span></button>`;
    if (m.k === 'build') {
      const s = g.site(m.type, m.x, m.z), d = BUILDINGS[m.type];
      h = `<div><b>${g.bname(m.type)}</b><p class="${s.err && !s.far ? 'bad' : ''}">${s.far ? 'No unit nearby. A scout can be sent ahead.' : s.err || (T ? `${d.blurb} Tap elsewhere to move it.` : 'Click to place · Enter accepts · Shift places more')}</p></div><button id="m-ok" class="mini primary" ${s.err && !s.far ? 'disabled' : ''}>${icon('check')}<span>${s.far ? 'Send scout' : 'Build here'}</span></button>${no}`;
    } else if (m.k === 'power') h = `<div><b>${icon(m.def.key)} ${m.def.name}</b><p>${m.def.shape === 'line' ? `Drag to aim, or ${T ? 'tap' : 'click'} a target.` : `${T ? 'Tap' : 'Click'} a target in sight.`} ${T ? m.def.blurb : ''}</p></div>${no}`;
    else h = `<div><b>${{ attack: 'Attack-move', move: 'Move', rally: 'Rally point' }[m.k]}</b><p>${T ? 'Tap' : 'Click'} a destination.</p></div>${no}`;
    setHTML(el, h);
  }
  drawOffer() {
    const g = this.g, v = g.v, el = this.e.offer;
    if (!v.offer || g.over || (this.picked && v.t - this.picked < 1.5)) { el.hidden = true; return; }
    if (this.offerKey !== v.offer.join()) {
      this.offerKey = v.offer.join();
      el.classList.remove('fold');
      el.innerHTML = `<button id="offer-t" aria-label="Show or hide doctrines">${icon('star')}<b>Choose a doctrine</b><small></small><i></i></button><div class="cards">${v.offer.map((d, i) => `<button class="card" data-doc="${i}" id="doc-${i}">${icon(DOCTRINES[d].icon)}<b>${DOCTRINES[d].name}</b><span>${DOCTRINES[d].text}</span></button>`).join('')}</div>`;
    }
    el.hidden = !!g.mode; setText(el.querySelector('small'), `${Math.max(0, v.offerLeft)}s`);
  }
  tabbed() { return this.app.touch || innerWidth <= 760 || innerHeight <= 520; }
  drawGoal() {
    const g = this.g, gd = g.guide, el = this.e.goal; if (!gd) return;
    const s = gd.step, tabbed = this.tabbed(); let h = '', ui = '';
    if (s && !(s.last && gd.lastT > 14)) {
      h = `<div class="gh"><small>Objective ${gd.i + 1}/${gd.list.length}</small><button id="g-skip" class="link">${s.last ? 'Hide' : 'Skip guide'}</button></div><h3>${s.title}</h3><p>${s.text}</p>${s.at ? `<button id="g-find" class="mini">${icon('eye')}<span>Show me</span></button>` : ''}`;
      ui = s.ui || '';
      if (ui && tabbed && s.tab && this.tab !== s.tab && !g.mode) ui = '#tab-' + s.tab;
    } else if (gd.tip) { h = `<div class="gh"><small>Advisor</small></div><p>${gd.tip.text}</p>`; ui = gd.tip.ui || ''; if (tabbed && /^#[tbu]-/.test(ui)) { const tab = ui[1] === 't' ? 'train' : 'build'; if (this.tab !== tab) ui = '#tab-' + tab; } }
    if (g.mode) ui = '';
    el.hidden = !h; setHTML(el, h);
    if (this.glow !== ui) { this.el.querySelector('.glow')?.classList.remove('glow'); this.glow = ui; }
    if (ui) this.el.querySelector(ui)?.classList.add('glow');
  }

  // ---------- minimap ----------
  paintMap() {
    const g = this.g;
    const pal = [[[22, 74, 110], [196, 180, 130], [84, 128, 62], [120, 110, 100]], [[30, 44, 84], [140, 116, 110], [128, 122, 70], [70, 60, 64]], [[24, 70, 104], [140, 156, 168], [206, 220, 230], [110, 120, 134]]][g.map.theme];
    const paint = wet => {
      const c = document.createElement('canvas'); c.width = c.height = N;
      const x = c.getContext('2d'), im = x.createImageData(N, N);
      for (let i = 0; i < N * N; i++) { const k = g.map.kind[i], p = wet && k === FLAT ? [70, 140, 170] : pal[k]; im.data.set([p[0], p[1], p[2], 255], i * 4); }
      x.putImageData(im, 0, 0); return c;
    };
    this.mapBg = paint(false); this.mapWet = paint(true);
    this.fogC = document.createElement('canvas'); this.fogC.width = this.fogC.height = FOG; this.fogI = this.fogC.getContext('2d').createImageData(FOG, FOG);
  }
  drawMap() {
    const g = this.g, v = g.v, c = this.e.minimap, x = c.getContext('2d'), S = c.width, k = S / N;
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (g.me) x.setTransform(-1, 0, 0, -1, S, S);
    x.imageSmoothingEnabled = true; x.drawImage(tideInfo(v.t).high ? this.mapWet : this.mapBg, 0, 0, S, S);
    const d = this.fogI.data;
    for (let i = 0; i < FOG * FOG; i++) { d[i * 4] = 6; d[i * 4 + 1] = 12; d[i * 4 + 2] = 22; d[i * 4 + 3] = v.vis[i] ? 0 : v.seen[i] ? 110 : 175; }
    this.fogC.getContext('2d').putImageData(this.fogI, 0, 0); x.drawImage(this.fogC, 0, 0, S, S);
    const col = s => s < 0 ? '#e8e0d0' : g.sc.teamCss[s === g.me ? 0 : 1];
    x.lineCap = 'round';
    for (const r of v.roads) { x.strokeStyle = '#d9c7a0'; x.lineWidth = 5; x.beginPath(); x.moveTo(r.x * k, r.z * k); x.lineTo(r.x2 * k, r.z2 * k); x.stroke(); }
    x.fillStyle = '#ffc933'; g.map.lodes.forEach((l, i) => { if (v.lodeLeft[i] > 0) { x.beginPath(); x.arc(l.x * k, l.z * k, 3.2, 0, 7); x.fill(); } });
    for (const l of v.loot) if (l.cache) { x.strokeStyle = '#ffe27a'; x.lineWidth = 1.5; x.strokeRect(l.x * k - 2.5, l.z * k - 2.5, 5, 5); }
    // the enemy's home is common knowledge
    const eh = g.map.homes[1 - g.me]; x.strokeStyle = col(1 - g.me); x.lineWidth = 1.5; x.strokeRect(eh.x * k - 6, eh.z * k - 6, 12, 12);
    for (const b of v.blds.values()) { const r = Math.max(3, b.r * k * 1.1); x.fillStyle = col(b.side); x.globalAlpha = b.ghost ? 0.6 : 1; x.fillRect(b.x * k - r, b.z * k - r, r * 2, r * 2); x.strokeStyle = '#000a'; x.lineWidth = 1; x.strokeRect(b.x * k - r, b.z * k - r, r * 2, r * 2); }
    x.globalAlpha = 1;
    for (const u of v.units.values()) { const r = u.role === 5 ? 3.6 : u.role ? 2.3 : 1.5; x.fillStyle = g.sel.has(u.id) ? '#eafff0' : col(u.side); if (u.side === g.me) x.fillRect(u.x * k - r, u.z * k - r, r * 2, r * 2); else { x.beginPath(); x.arc(u.x * k, u.z * k, r + 0.4, 0, 7); x.fill(); } }
    g.map.spires.forEach((s, i) => { const o = v.spireState[i].owner, X = s.x * k, Y = s.z * k; x.fillStyle = col(o); x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X, Y - 7); x.lineTo(X + 6, Y); x.lineTo(X, Y + 7); x.lineTo(X - 6, Y); x.closePath(); x.fill(); x.stroke(); });
    for (const a of g.alerts) { const t = g.sc.time - a.t; if (t > 4) continue; x.strokeStyle = `rgba(255,80,60,${1 - (t % 1)})`; x.lineWidth = 2.5; x.beginPath(); x.arc(a.x * k, a.z * k, 4 + (t % 1) * 16, 0, 7); x.stroke(); }
    if (g.hint) { x.strokeStyle = '#6f8'; x.lineWidth = 2; x.beginPath(); x.arc(g.hint.x * k, g.hint.z * k, 6 + Math.sin(g.sc.time * 5) * 2, 0, 7); x.stroke(); }
    const w = g.sc.gfx.w, h = g.sc.gfx.h;
    x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath();
    [[0, 0], [w, 0], [w, h], [0, h]].forEach(([a, b], i) => { const p = g.sc.toGround(a, b); x[i ? 'lineTo' : 'moveTo'](clamp(p.x, -20, 116) * k, clamp(p.z, -20, 116) * k); });
    x.closePath(); x.stroke();
  }

  // ---------- world overlay ----------
  resize() { const d = Math.min(2, devicePixelRatio || 1); this.ov.width = Math.round(innerWidth * d); this.ov.height = Math.round(innerHeight * d); this.dpr = d; }
  drawOverlay(g, bare) {
    const x = this.cx, sc = g.sc, W = innerWidth, H = innerHeight, p = this._p ||= {};
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.ov.width, this.ov.height); x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (bare) return;
    const zoom = clamp(40 / sc.cam.dist, 0.7, 1.5), always = this.app.prefs.bars === 'always';
    for (const e of sc.ents.values()) {
      const u = e.u, sel = g.sel.has(e.id), mine = e.side === g.me;
      const hurt = e.hp < 0.999 || (e.b && u.built < 1);
      const show = !u.ghost && (sel || hurt || always || g.hover === e.id || (!e.b && e.role === 5) || (e.b && u.queue.length && mine));
      if (!show) continue;
      const top = e.b ? e.y + Math.min(e.top, 5.5) * (u.built < 1 ? Math.max(0.4, u.built) : 1) + 0.6 : (e.y || 0) + [1.9, 2.3, 2.0, 2.4, 2.9, 5.0][e.role] + (e.f === 2 && e.role >= 4 ? 1 : 0);
      sc.toScreen(e.x, top, e.z, p); if (!p.ok || p.x < -50 || p.y < -20 || p.x > W + 50 || p.y > H + 20) continue;
      const w = Math.round((e.b ? 34 + e.r * 14 : e.role === 5 ? 64 : e.role === 4 ? 40 : e.role ? 30 : 20) * zoom), h = e.b || e.role === 5 ? 6 : 4;
      const X = Math.round(p.x - w / 2), Y = Math.round(p.y);
      x.fillStyle = 'rgba(8,12,18,.75)'; x.fillRect(X - 1, Y - 1, w + 2, h + 2);
      if (e.lag > e.hp) { x.fillStyle = '#ffe9c0'; x.fillRect(X, Y, w * e.lag, h); }
      x.fillStyle = mine ? (e.hp > 0.5 ? '#58e07a' : e.hp > 0.25 ? '#f0c040' : '#ff6a40') : sc.teamCss[1];
      x.fillRect(X, Y, Math.max(1, w * e.hp), h);
      if (!mine) { x.fillStyle = '#0006'; for (let i = 4; i < w * e.hp; i += 6) x.fillRect(X + i, Y, 1.5, h); }
      if (!e.b && u.sh > 0) { x.fillStyle = '#bfe8ff'; x.fillRect(X, Y - 3, w * u.sh, 2); }
      if (e.b && (u.built < 1 || (mine && u.queue.length))) { x.fillStyle = 'rgba(8,12,18,.75)'; x.fillRect(X - 1, Y + h + 1, w + 2, 5); x.fillStyle = u.built < 1 ? '#7fd8ff' : '#f2c14e'; x.fillRect(X, Y + h + 2, w * (u.built < 1 ? u.built : u.prog), 3); }
      if (!e.b && u.rank) { x.fillStyle = '#ffd75e'; for (let i = 0; i < u.rank; i++) { const cx = X - 6, cy = Y + i * 4 - 1; x.beginPath(); x.moveTo(cx - 3.5, cy + 3); x.lineTo(cx, cy); x.lineTo(cx + 3.5, cy + 3); x.lineTo(cx, cy + 1.8); x.fill(); } }
    }
    // spire capture labels
    x.textAlign = 'center'; x.textBaseline = 'middle';
    g.map.spires.forEach((s, i) => {
      const st = g.v.spireState[i]; if (!st) return;
      const amt = Math.abs(st.cap); if (!(st.contested || (amt > 0.01 && amt < 0.99))) return;
      sc.toScreen(s.x, sc.ground(s.x, s.z) + 9, s.z, p); if (!p.ok) return;
      this.label(st.contested ? 'Contested' : `${Math.round(amt * 100)}%`, p.x, p.y, st.contested ? '#ffb347' : '#fff', 15);
    });
    for (const t of sc.texts) { sc.toScreen(t.x, t.y + t.t * 1.6, t.z, p); if (!p.ok) continue; x.globalAlpha = clamp(2 - t.t * 1.7, 0, 1); this.label(t.s, p.x, p.y, t.c, t.big ? 22 : 15); x.globalAlpha = 1; }
    // off-screen pointer to the objective
    if (g.hint && !g.over) {
      sc.toScreen(g.hint.x, 2, g.hint.z, p);
      const tall = H > W && W <= 760, top = tall ? 270 : Math.min(110, H * 0.25), bot = H - (tall ? 300 : Math.min(150, H * 0.3)), m = 50;
      if (!p.ok || p.x < 20 || p.y < 60 || p.x > W - 20 || p.y > H - (tall ? 260 : 100)) {
        let dx = p.x - W / 2, dy = p.y - H / 2; if (!p.ok) { dx = -dx; dy = -dy; }
        const cy = (top + bot) / 2, s = Math.min((W / 2 - m) / Math.abs(dx || 1e-3), Math.max(20, (bot - top) / 2) / Math.abs(dy || 1e-3));
        const ax = W / 2 + dx * s, ay = cy + dy * s, a = Math.atan2(dy, dx), b = 1 + Math.sin(sc.time * 6) * 0.12;
        x.save(); x.translate(ax, ay); x.rotate(a); x.scale(b, b); x.fillStyle = '#6ff0a0'; x.strokeStyle = '#062'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(18, 0); x.lineTo(-10, -13); x.lineTo(-4, 0); x.lineTo(-10, 13); x.closePath(); x.fill(); x.stroke(); x.restore();
      }
    }
    if (g.hover && !this.app.touch && !g.mode) {
      const e = sc.ents.get(g.hover);
      if (e && e.side !== g.me) { sc.toScreen(e.x, (e.y || 0), e.z, p); this.label(e.b ? g.bname(e.type, e.side) : `${g.uname(e.role, e.side)} · ${ROLE_INFO[e.role].role}`, p.x, p.y + 22, '#ffd0c8', 13); }
    }
    const b = this.app.input.box;
    if (b) { x.fillStyle = 'rgba(110,240,160,.12)'; x.strokeStyle = '#7dffa8'; x.lineWidth = 1.5; x.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); x.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); }
  }
  label(s, X, Y, c, size) { const x = this.cx; x.font = `700 ${size}px Saira, system-ui, sans-serif`; x.lineWidth = 3.5; x.strokeStyle = 'rgba(5,10,16,.85)'; x.lineJoin = 'round'; x.strokeText(s, X, Y); x.fillStyle = c; x.fillText(s, X, Y); }
}
