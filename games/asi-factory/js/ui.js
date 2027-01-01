// DOM for the HUD, panels and dialogs. Untrusted strings (peer names) only ever go through textContent or esc().
import { F, R } from './tuning.js';
import { ITEMS, I, SHIPS, B, BUILDINGS, TECHS, T, UNIT_SEC, RECIPES, ERAS, DOCTRINES, GALAXY, KINDS, FLEET, THRONE, MIND, recipeFor, ORE_TECH } from './data.js';
import { DT, LIMIT, GATE_KEEP } from './sim.js';
import * as G from './galaxy.js';
import * as K from './concord.js';
import { ico, itemURL } from './icons.js';
import { glyph, fillGlyphs } from './glyphs.js';
import { thumb } from './gfx.js';
import { chain } from './guide.js';
import { spoilsFor, podFor } from './link.js';
import { seatColor } from './overlay.js';

const $ = id => document.getElementById(id);
const g = n => glyph(n).replace('<svg', '<svg class="g"');
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const fmt = n => (n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : String(Math.floor(n)));
export const fmtTime = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const kw = n => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + ' MW' : Math.round(n) + ' kW');
const SHORT = { miner: 'Extractor', smelter: 'Smelter', fab: 'Fabricator', lab: 'Cluster', burner: 'Burner', pylon: 'Pylon', splitter: 'Splitter', solar: 'Solar', depot: 'Uplink', forge: 'Forge', fusion: 'Fusion', gate: 'Gate', yard: 'Shipyard' };
const KEYLBL = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', ']'];
const TIERC = ['', '#ffb02e', '#2ee6c8', '#ff4f9a', '#c9a2ff'];
const STATUS = { on: ['Working', 'on'], idle: ['Idle', 'wait'], unpowered: ['No power: outside the grid', 'bad'], nofuel: ['Needs carbon', 'bad'], noresearch: ['No research selected', 'wait'],
  nodata: ['Waiting for research data', 'wait'], norecipe: ['Choose a recipe', 'wait'], blocked: ['Output blocked', 'wait'], noinput: ['Waiting for input', 'wait'], full: ['Resting: storage is full', 'wait'] };
const ODDS = { decisive: 'Decisive victory', likely: 'Likely victory', risky: 'Costly fight', grim: 'Defeat expected', none: 'No ships selected' };

export class UI {
  constructor(app) {
    this.app = app; this.modal = null; this.fresh = new Set(); this.cache = {}; this.shown = {};
    fillGlyphs();
    const on = (id, fn, snd = 'click') => $(id).addEventListener('click', e => { if (snd) app.audio.cue(snd); fn(e); if (e.detail) e.currentTarget.blur?.(); });
    on('b-play', () => app.play(false), 'select');
    on('b-new', () => this.confirm('Start a new Cradle?', 'Your current factory and conquests will be replaced. Records are kept.', 'Start over', () => app.play(true)));
    on('b-help', () => this.help()); on('b-settings', () => this.settings());
    $('opt-live').checked = !!app.prefs.live;
    $('opt-live').onchange = e => { app.prefs.live = e.target.checked; app.savePrefs(); };
    on('m-power', () => this.power()); on('m-research', () => this.research(), null);
    on('b-surge', () => app.surge(), null); on('b-galaxy', () => app.openGalaxy(), null); on('b-concord', () => this.concord(), null);
    on('b-speed', () => app.setSpeed(app.speed >= 3 ? 1 : app.speed + 1), null); on('b-menu', () => app.openMenu());
    on('goal-head', () => { this.shut = !this.shut; $('goal').classList.toggle('shut', this.shut); $('goal-head').setAttribute('aria-expanded', !this.shut); });
    on('b-goal', () => app.followGoal(), null);
    on('b-strike', () => app.strike(), null);
    on('b-undo', () => app.ctl.undo(), null);
    on('b-rot', () => app.ctl.rotate(), null); on('b-build', () => app.ctl.build(), null);
    on('b-done', () => { app.ctl.setTool('select'); }, null);
    on('b-zin', () => app.ctl.zoomAt(1.3)); on('b-zout', () => app.ctl.zoomAt(1 / 1.3)); on('b-home', () => app.ctl.lookAt(32, 32));
    on('b-leave', () => app.leaveGalaxy(), null); on('b-skip', () => app.endCine());
    for (const b of document.querySelectorAll('#tools [data-tool]')) b.onclick = e => { const t = b.dataset.tool; app.ctl.setTool(app.ctl.tool === t ? 'select' : t); if (e.detail) b.blur(); };
    // one delegated handler for generated controls
    for (const id of ['build', 'recipes', 'inspect', 'stock', 'goal-need', 'alerts', 'card', 'g-panel', 'g-fleet']) $(id).addEventListener('click', e => {
      const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
      if (e.detail && id !== 'card') el.blur();
      this.act(el.dataset.a, el.dataset.v, el);
    });
    $('build').addEventListener('pointerover', e => { const el = e.target.closest('[data-v]'); if (el && e.pointerType === 'mouse') this.tip(el, +el.dataset.v); });
    $('build').addEventListener('pointerleave', () => { $('tip').hidden = true; });
    $('build').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $('build').scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    $('modal').addEventListener('pointerdown', e => { if (e.target === $('modal') && !['victory', 'doctrine'].includes(this.modal)) this.closeModal(); });
    $('g-fleet').dataset.a = 'sys'; $('g-fleet').dataset.v = 0;
  }

  act(a, v, el) {
    const app = this.app, sim = app.sim, ctl = app.ctl, n = +v;
    switch (a) {
      case 'tool': $('tip').hidden = true; this.fresh.delete(n); ctl.setTool(ctl.tool === n ? 'select' : n); break;
      case 'rec': ctl.pickRecipe(n); break;
      case 'setrec': if (ctl.sel && sim.setRecipe(ctl.sel, n)) { app.audio.cue('select'); ctl.recipe[ctl.sel.k] = n; this.picking = false; app.acted(); this.inspect(true); } break;
      case 'chrec': this.picking = !this.picking; app.audio.cue('click'); this.inspect(true); break;
      case 'rot': ctl.rotate(); break;
      case 'del': if (ctl.sel) ctl.removeAt(ctl.sel.x, ctl.sel.y); break;
      case 'link': if (ctl.sel) ctl.connectFrom(ctl.sel); break;
      case 'unsel': ctl.select(null); break;
      case 'item': this.codex(n); break;
      case 'codex': this.codex(); break;
      case 'make': { this.closeModal(true); app.leaveGalaxy(true); const r = RECIPES[n], k = B[r.at]; if (k === B.smelter) { ctl.setTool(B.miner); } else ctl.setTool(k, n); break; }
      case 'find': { this.closeModal(true); app.leaveGalaxy(true); const f = sim.map.fields.filter(f => f.ore === n).sort((p, q) => Math.hypot(p.x - 32, p.y - 32) - Math.hypot(q.x - 32, q.y - 32))[0]; app.labels = 6; app.focus(f.x, f.y); if (sim.oreOpen(n)) ctl.setTool(B.miner); break; }
      case 'study': app.study(n); if (this.modal === 'research') { if (sim.research === n && !el.dataset.stay) this.closeModal(); else this.research(n, true); } break;
      case 'research': this.research(); break;
      case 'close': this.closeModal(); break;
      case 'resume': this.closeModal(); break;
      case 'settings': this.settings(); break;
      case 'help': this.help(); break;
      case 'keys': this.keys(); break;
      case 'speed': app.setSpeed(app.speed >= 3 ? 1 : app.speed + 1); this.menu(); break;
      case 'quit': this.closeModal(true); app.quit(); break;
      case 'yes': { const f = this.yes; this.closeModal(true); f?.(); break; }
      case 'doc': app.awaken(n); break;
      case 'awaken': this.doctrines(); break;
      case 'strike': app.strike(); this.concord(true); break;
      case 'aid': app.sendAid(n); this.concord(true); break;
      case 'golive': app.prefs.live = !app.prefs.live; $('opt-live').checked = app.prefs.live; app.savePrefs(); if (app.prefs.live) app.resumed(); else app.net.stop(); this.concord(true); break;
      case 'sys': app.pickSystem(n); break;
      case 'gosys': app.openGalaxy(n); break;
      case 'adj': { const [k, d] = v.split(',').map(Number); app.adjust(k, d); break; }
      case 'all': app.draft = sim.reserve; app.draftAuto = false; app.audio.cue('click'); this.galaxy(true); break;
      case 'auto': app.draftAuto = true; app.redraft(); app.audio.cue('click'); this.galaxy(true); break;
      case 'launch': app.launch(); break;
      case 'recall': sim.recall(n); app.audio.cue('close'); this.galaxy(true); break;
      case 'lance': app.lance(); this.galaxy(true); break;
      case 'power': this.power(); break;
      case 'fixpower': { this.closeModal(true); app.gridPeek = 6; const b = sim.list.find(b => b.status === 'unpowered'); if (n === 1 && b) { app.focus(b.x + 1, b.y + 1); ctl.setTool(B.pylon); } else ctl.setTool(sim.unlocked(B.fusion) && sim.affords(BUILDINGS[B.fusion].cost) ? B.fusion : sim.unlocked(B.solar) && sim.affords(BUILDINGS[B.solar].cost) ? B.solar : B.burner); break; }
      case 'set': app.prefs[el.dataset.k] = isNaN(+v) ? v : +v; app.savePrefs(); app.applyPrefs(); app.audio.cue('click'); this.settings(true); break;
      case 'bind': this.rebind(v, el); break;
      case 'resetkeys': app.prefs.keys = {}; app.savePrefs(); app.applyPrefs(); this.keys(); break;
      case 'again': this.closeModal(true); app.persist(); app.net.stop(); app.play(true); break;
    }
  }

  // ------------------------------------------------------------ chrome
  screens() {
    const app = this.app, gal = app.mode === 'galaxy';
    $('boot').hidden = true;
    $('title').hidden = app.screen !== 'title';
    $('hud').hidden = app.screen !== 'play' || !!app.cine;
    $('galaxy').hidden = !(gal && app.screen === 'play');
    document.body.classList.toggle('ingalaxy', gal);
    document.body.dataset.mode = app.mode;
    if (app.screen !== 'play') { document.body.classList.remove('placing', 'inspecting', 'sieging'); $('toasts').replaceChildren(); $('banner').hidden = true; }
  }
  title(d) {
    $('play-label').textContent = d ? 'Continue' : 'Ignite the Core';
    let sub = '';
    if (d) { const era = d.won ? 4 : d.doc ? 3 : (d.tech >> T.neural) & 1 ? 2 : (d.tech >> T.photonics) & 1 ? 1 : 0; sub = `${ERAS[era].name} · ${fmtTime(d.secs)}${d.doc ? ` · ${G.heldCount(d.mask)}/${GALAXY.length - 1} systems` : ''}`; }
    $('play-sub').textContent = sub; $('b-new').hidden = !d;
    const c = this.app.career;
    $('career').textContent = c.wins ? `Dominion reached ${c.wins}× · fastest ${fmtTime(c.best)}` : '';
    document.documentElement.style.setProperty('--acc', '#ffb02e');
  }
  enter() {
    this.cache = {}; this.shown = {}; this.fresh.clear(); this.picking = false; this.fedAt = undefined; this.gShape = null; this.fcKey = null;
    $('stock').replaceChildren(); $('toasts').replaceChildren(); $('alerts').replaceChildren(); $('banner').hidden = true;
    this.shut = false; $('goal').classList.remove('shut');
    this.era(); this.toolChanged(true); this.inspect(true); this.undoChanged(); this.goal(true); this.refresh(true);
  }
  era() { const e = ERAS[this.app.sim.era]; document.body.classList.toggle('awake', this.app.sim.awake); document.documentElement.style.setProperty('--acc', e.color); $('era-txt').textContent = `${MIND} · ${e.name}`; }
  set(id, html) { if (this.cache[id] !== html) { this.cache[id] = html; $(id).innerHTML = html; return true; } return false; }
  txt(id, s) { const k = '#' + id; if (this.cache[k] !== s) { this.cache[k] = s; $(id).textContent = s; } }

  toast(msg, kind = '', items) {
    const box = $('toasts'), last = box.firstElementChild;
    if (last && last.dataset.m === msg && !last.classList.contains('out')) { clearTimeout(last.tm); }
    else {
      const el = document.createElement('div'); el.className = 'toast ' + kind; el.dataset.m = msg;
      const sp = document.createElement('span'); sp.textContent = msg; el.append(sp);
      if (items) el.insertAdjacentHTML('beforeend', items.map(([i, n]) => `<span class="ing">${ico(i)}${n ? '+' + n : ''}</span>`).join(''));
      box.prepend(el);
      while (box.children.length > (innerWidth < 760 ? 2 : 4)) box.lastElementChild.remove();
    }
    const el = box.firstElementChild;
    if (this.app.opts.capture) { el.life = F.toastSec; return; }
    el.tm = setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, (kind === 'bad' ? 2.4 : F.toastSec) * 1000 + (items ? 1200 : 0));
  }
  banner(small, big, text, color, dur = F.bannerSec) {
    const b = $('banner'); b.hidden = true; void b.offsetWidth;
    b.children[0].textContent = small; b.children[1].textContent = big; b.children[2].textContent = text || '';
    b.style.setProperty('--bc', color); b.style.setProperty('--dur', dur + 's'); b.hidden = false; this.bannerT = dur;
  }
  shakeTool() { const el = !$('placing').hidden ? $('place-info') : null; if (!el) return; el.style.animationDuration = F.refuseShakeMs + 'ms'; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  pulseGoal() { const b = $('b-goal'); this.shut = false; $('goal').classList.remove('shut'); b.classList.add('attn'); setTimeout(() => b.classList.remove('attn'), 6000); }
  cine(on) { $('cine').hidden = !on; $('cine-line').textContent = ''; this.screens(); }
  cineLine(s) { const p = $('cine-line'); p.classList.remove('show'); void p.offsetWidth; p.textContent = s; p.classList.add('show'); }

  // ------------------------------------------------------------ per frame / periodic
  frame(dt) {
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').hidden = true;
    if (this.app.opts.capture) for (const el of [...$('toasts').children]) if ((el.life -= dt) <= 0) el.remove();
    const sim = this.app.sim;
    if (sim.research >= 0) $('res-bar').style.width = (sim.researchFrac() * 100).toFixed(1) + '%';
    const L = this.app.link;
    if (L && !$('siege').hidden) {
      const w = L.w, f = w.max ? (w.hp / w.max) * 100 : 0, bar = $('siege').querySelector('.bar');
      bar.children[1].style.width = f + '%'; bar.children[0].style.width = f + '%';
      $('b-strike').style.setProperty('--cd', (L.lanceIn / (K.C.lanceCdMs / 1000)) * 100 + '%');
    }
  }
  refresh(force) {
    const app = this.app, sim = app.sim; if (!sim || app.screen !== 'play') return;
    const ds = document.body.dataset;
    ds.era = sim.era; ds.techs = sim.techCount; ds.built = sim.list.length - 1; ds.belts = sim.beltList.length; ds.held = G.heldCount(sim.mask);
    ds.step = app.step?.id || 'done'; ds.tool = typeof app.ctl.tool === 'number' ? BUILDINGS[app.ctl.tool].id : app.ctl.tool;
    ds.research = sim.research >= 0 ? TECHS[sim.research].id : ''; ds.plate = sim.stock[I.plate]; ds.fleets = sim.fleets.length; ds.speed = app.speed;
    ds.sel = app.ctl.sel ? app.ctl.sel.def.id : ''; ds.won = sim.won ? 1 : 0; ds.power = Math.round(sim.sat * 100);
    const L = app.link;
    ds.live = L?.live ? 'true' : 'false'; ds.peers = L ? L.humans : 0; ds.allies = L ? L.peers.length : 0; ds.siege = L?.w.phase || '';
    ds.aidin = L?.stats.got || 0; ds.aidout = L?.stats.sent || 0; ds.syncs = L?.stats.syncs || 0; ds.mins = Math.min(...sim.stock);
    if (app.mode === 'galaxy') { this.galaxy(force); this.alerts(); return; }

    // storage strip, updated in place so numbers can tick up
    const strip = $('stock');
    for (let i = 0; i < ITEMS.length; i++) {
      const n = sim.stock[i], kind = ITEMS[i].kind;
      if (kind === 'ship') continue;
      let el = this.shown[i];
      if (!el) {
        if (n <= 0 && i !== I.plate) continue;
        if (kind === 'raw' && n < 5 && i !== I.star) continue;
        const b = document.createElement('button'); b.className = 'chip'; b.dataset.a = 'item'; b.dataset.v = i; b.title = ITEMS[i].name;
        b.innerHTML = `${ico(i)}<b></b>`;
        const after = Object.keys(this.shown).map(Number).filter(k => k > i).sort((a, c) => a - c)[0];
        strip.insertBefore(b, after !== undefined ? this.shown[after].el : null);
        el = this.shown[i] = { el: b, b: b.lastChild, v: n, at: 0 };
        el.b.textContent = fmt(n);
      }
      if (el.v !== n || force) {
        const diff = n - el.v;
        el.v = Math.abs(diff) <= 3 || force ? n : el.v + Math.round(diff * Math.min(1, 0.3 / F.countUpSec));
        el.b.textContent = fmt(el.v);
        el.el.classList.toggle('full', n >= LIMIT[i]); el.el.classList.toggle('zero', n === 0);
        if (Math.abs(diff) >= 10 && !force) { el.el.classList.remove('bump'); void el.el.offsetWidth; el.el.classList.add('bump'); }
      }
    }
    // power
    const load = sim.supply ? sim.demand / sim.supply : 0, pm = $('m-power');
    this.txt('power-txt', sim.sat < 0.995 ? Math.round(sim.sat * 100) + '%' : kw(sim.demand));
    this.txt('power-sub', sim.sat < 0.995 ? 'Low power' : 'of ' + kw(sim.supply));
    $('power-bar').style.width = Math.min(100, load * 100) + '%';
    pm.classList.toggle('low', sim.sat < 0.995); pm.classList.toggle('mid', sim.sat >= 0.995 && load > 0.85);
    // research
    const rm = $('m-research'), anyOpen = TECHS.some((_, i) => sim.techOpen(i));
    if (sim.research >= 0) {
      const q = TECHS[sim.research], miss = q.data.find(i => sim.stock[i] < 1);
      this.txt('res-txt', q.name);
      this.txt('res-sub', this.starved(miss) ? `Needs ${ITEMS[miss].name}` : `${sim.prog[sim.research]} / ${q.units}${miss !== undefined && !sim.paid ? '' : ' · ' + this.eta(sim.research)}`);
    } else { this.txt('res-txt', 'Research'); this.txt('res-sub', anyOpen ? 'Choose a project' : sim.techCount === TECHS.length ? 'Complete' : 'Conquer to unlock more'); $('res-bar').style.width = '0%'; }
    rm.classList.toggle('attn', sim.research < 0 && anyOpen && (sim.stock[I.d1] > 0 || sim.techCount > 0));
    // buttons
    const sb = $('b-surge'); sb.hidden = !sim.has(T.surge);
    if (!sb.hidden) { const cd = Math.max(0, (sim.surgeAt - sim.tick) / (R.surgeCooldownSec * R.tickHz)); sb.style.setProperty('--cd', sim.surging ? '0%' : cd * 100 + '%'); sb.classList.toggle('on', sim.surging); }
    const gb = $('b-galaxy'); gb.classList.toggle('locked', !sim.awake); gb.classList.toggle('ready', sim.awake); gb.classList.toggle('attn', sim.awake && app.step?.act === 'galaxy' && !sim.fleets.length && G.heldCount(sim.mask) === 0);
    this.txt('speed-txt', app.speed + '×');
    if (L) {
      this.txt('concord-txt', L.humans ? `${L.humans + 1} live` : 'Concord');
      const cb = $('b-concord'); let dot = cb.querySelector('.dot');
      if (L.live && !dot) cb.insertAdjacentHTML('beforeend', '<i class="dot"></i>'); else if (!L.live && dot) dot.remove();
      const on = L.w.phase === 'siege'; $('siege').hidden = !on; document.body.classList.toggle('sieging', on);
      if (on) {
        const w = L.w, left = Math.max(0, Math.ceil((w.end - L.now) / 1000));
        this.txt('siege-name', K.HARBINGERS[w.kind]); this.txt('siege-sub', w.ward ? `Warded · sync to break` : `Harbinger · ${left}s`);
        $('siege').classList.toggle('ward', !!w.ward);
        const cd = L.lanceIn, sync = L.canSync && cd <= 0;
        this.txt('strike-txt', cd > 0 ? Math.ceil(cd) + 's' : sync ? 'Sync!' : 'Strike');
        $('b-strike').classList.toggle('sync', sync);
        const r = $('siege').getBoundingClientRect();
        if (r.width) { const low = r.top > innerHeight / 2; app.harbAnchor = low ? (r.left > 130 ? [r.left - 50, r.top + r.height / 2] : [r.right - 60, r.top - 50]) : [r.left + r.width / 2, r.bottom + 78]; app.harbPx = low ? 7 : 11; if (!low && app.ctl.sel) app.harbAnchor = [r.left - 80, r.top + 60]; }
      }
    }
    // affordability
    for (const b of $('build').children) b.classList.toggle('poor', !sim.affords(BUILDINGS[b.dataset.v].cost));
    const top = $('top').getBoundingClientRect(), st = $('stock').getBoundingClientRect();
    const narrow = getComputedStyle($('top')).flexWrap === 'wrap';
    $('goal').style.setProperty('--goal-top', Math.round((narrow ? top.bottom : Math.max(st.bottom, innerWidth < 1100 ? top.bottom : 0)) / (app.prefs.large ? 1.15 : 1) + 8) + 'px');
    this.goal(false); this.alerts(); this.inspect(false);
    if (this.modal === 'research') this.researchTick(); else if (this.modal === 'concord' && (this.ct = (this.ct || 0) + 1) % 4 === 0) this.concord(true);
    if (!$('placing').hidden && force) this.ghostChanged();
  }
  // Only complain about missing data once the labs have really stalled.
  starved(miss) {
    const sim = this.app.sim;
    if (sim.paid || miss === undefined) { if (sim.paid) this.fedAt = sim.tick; return false; }
    return sim.rate[miss] < 1 || sim.tick - (this.fedAt ?? -1e9) > F.starveAfterSec * R.tickHz || this.fedAt > sim.tick;
  }
  eta(t) {
    const sim = this.app.sim, q = TECHS[t], left = (q.units - sim.prog[t]) * UNIT_SEC[q.tier] - sim.unit;
    return fmtTime(Math.ceil(left / Math.max(0.01, sim.labPower * sim.sat)));
  }
  alerts() {
    const app = this.app, sim = app.sim, out = [];
    if (sim.canAwaken) out.push(`<button class="alert info attn" data-a="awaken" id="al-awaken">${g('eye')} Awaken ${MIND}</button>`);
    const rp = sim.reprisal;
    if (rp) out.push(`<button class="alert" data-a="gosys" data-v="${rp.at}">${g('lance')} ${rp.state === 'warn' ? `Raid on ${GALAXY[rp.at].name} in ${Math.ceil(R.reprisalWarnSec - rp.t)}s` : `${GALAXY[rp.at].name} is under attack`}</button>`);
    if (app.mode === 'factory') {
      if (sim.sat < 0.9) out.push(`<button class="alert" data-a="power">${g('bolt')} Brownout: machines at ${Math.round(sim.sat * 100)}%</button>`);
      const dark = sim.list.filter(b => b.status === 'unpowered').length;
      if (dark) out.push(`<button class="alert" data-a="fixpower" data-v="1">${g('bolt')} ${dark} unpowered</button>`);
    }
    if (!$('alerts').querySelector('button:active')) this.set('alerts', out.join(''));
  }

  // ------------------------------------------------------------ objective
  ing(i, n, have) { return `<span class="ing ${have === undefined ? '' : have ? 'ok' : 'lack'}" title="${ITEMS[i].name}">${ico(i)}${n}</span>`; }
  goal(changed) {
    const app = this.app, sim = app.sim, st = app.step;
    if (changed) {
      this.txt('goal-title', st ? st.title : 'The galaxy thinks as one');
      this.txt('goal-text', st ? (app.touch && st.touch) || st.text : `${MIND} holds the Throne. Keep building and conquering, or begin again on a new Cradle.`);
      const el = $('goal'); el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh');
      if (this.shut && st && (st.act === 'awaken' || st.id === 'first')) { this.shut = false; el.classList.remove('shut'); }
    }
    if (st?.lesson) this.txt('goal-text', app.hint?.text || st.text);
    let need = '', btn = 'Show me', prog = st?.prog?.(sim);
    if (!st) btn = 'View the galaxy';
    else if (st.tech !== undefined) {
      const q = TECHS[st.tech], left = q.units - sim.prog[st.tech];
      need = q.data.map(i => `<button class="ing ${sim.stock[i] > 0 || sim.rate[i] >= 1 ? 'ok' : 'lack'}" data-a="item" data-v="${i}" title="${ITEMS[i].name}">${ico(i)}${left} <small>${Math.round(sim.rate[i])}/min</small></button>`).join('');
      btn = sim.research === st.tech ? (this.starved(q.data.find(i => sim.stock[i] < 1)) ? 'How do I make more?' : 'View production') : sim.techOpen(st.tech) ? 'Open research' : this.app.lockReason(st.tech);
      if (sim.research !== st.tech && !prog[0]) prog = null;
    } else if (st.item !== undefined) {
      const q = RECIPES[recipeFor(st.item)];
      need = q.inp.map(([i, n]) => `<button class="ing" data-a="item" data-v="${i}" title="${ITEMS[i].name}">${ico(i)}${n} ${ITEMS[i].name}</button>`).join('<i class="arrow">+</i>') + `<i class="arrow">→</i>${this.ing(q.out, q.n)}`;
    }
    if (st) {
      const h = app.hint;
      if (st.act === 'awaken') btn = `Awaken ${MIND}`; else if (st.act === 'galaxy') btn = 'Open galaxy';
      else if (h?.k !== undefined) btn = `Place ${BUILDINGS[h.k].name}`; else if (h?.cells) btn = 'Lay the belt';
      else if (typeof st.tool === 'number') btn = `Build ${BUILDINGS[st.tool].name}`;
    }
    if (!$('goal-need').querySelector('button:active')) this.set('goal-need', need ? `<div class="need">${need}</div>` : '');
    this.txt('b-goal', btn);
    const pb = $('goal-prog'); pb.hidden = !prog;
    if (prog) { pb.firstElementChild.style.width = (prog[0] / prog[1]) * 100 + '%'; pb.lastElementChild.textContent = prog[2] ? prog[0] + '%' : `${prog[0]} / ${prog[1]}`; }
    for (const b of $('build').children) b.classList.toggle('attn', !!app.hint && app.hint.k === +b.dataset.v && app.ctl.tool !== app.hint.k);
  }

  // ------------------------------------------------------------ dock
  cost(c) { const sim = this.app.sim; return c.map(([i, n]) => this.ing(i, n, sim.stock[i] >= n)).join(''); }
  recLine(r) { const q = RECIPES[r]; return q.inp.map(([i, n]) => `${ico(i)}${n}`).join(''); }
  toolChanged(rebuild) {
    const app = this.app, ctl = app.ctl, sim = app.sim; if (!sim || app.screen !== 'play') return;
    const tools = ctl.tools();
    this.set('build', tools.map((k, i) => `<button data-a="tool" data-v="${k}" id="tool-${BUILDINGS[k].id}" aria-label="${BUILDINGS[k].name}"><kbd>${KEYLBL[i] || ''}</kbd><img alt="" src="${thumb(BUILDINGS[k].id)}"><small>${SHORT[BUILDINGS[k].id]}</small></button>`).join(''));
    for (const b of $('build').children) { const k = +b.dataset.v; b.classList.toggle('sel', ctl.tool === k); b.classList.toggle('new', this.fresh.has(k)); b.classList.toggle('poor', !sim.affords(BUILDINGS[k].cost)); if (ctl.tool === k && !rebuild) b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
    for (const b of document.querySelectorAll('#tools [data-tool]')) b.classList.toggle('sel', b.dataset.tool === ctl.tool);
    const t = ctl.tool, on = t !== 'select';
    $('placing').hidden = !on; document.body.classList.toggle('placing', on);
    document.body.dataset.tool = typeof t === 'number' ? BUILDINGS[t].id : t;
    if (!on) return;
    const def = BUILDINGS[t];
    let rec = '';
    if (def?.pick) rec = ctl.openRecipes(t).map(r => `<button class="rec ${r === ctl.curRecipe ? 'sel' : ''}" data-a="rec" data-v="${r}" id="rec-${RECIPES[r].id}"><span>${ico(RECIPES[r].out)}${ITEMS[RECIPES[r].out].name}</span><span>${this.recLine(r)}</span></button>`).join('');
    else if (t === B.gate) rec = this.gateItems().map(i => `<button class="rec ${i === ctl.curRecipe ? 'sel' : ''}" data-a="rec" data-v="${i}" title="${ITEMS[i].name}"><span>${ico(i)}${fmt(sim.stock[i])}</span></button>`).join('');
    if (this.set('recipes', rec)) { const s = $('recipes').querySelector('.sel'); if (s && $('recipes').scrollWidth > $('recipes').clientWidth) $('recipes').scrollLeft = s.offsetLeft - 80; }
    $('b-rot').hidden = !def?.out; $('b-build').hidden = !(def && app.touch);
    $('b-rot').lastChild.textContent = app.touch ? 'Rotate' : `Rotate (${app.keyName('rotate')})`;
    this.ghostChanged();
  }
  gateItems() { const sim = this.app.sim; return ITEMS.map((_, i) => i).filter(i => (ITEMS[i].kind === 'part' || i === I.carbon || i === I.star || (ITEMS[i].kind === 'raw' && sim.stock[i] > 0)) && (sim.stock[i] > 0 || sim.made[i] > 0 || i === I.plate)); }
  ghostChanged() {
    const app = this.app, ctl = app.ctl, t = ctl.tool, gh = ctl.ghost, touch = app.touch;
    let h = '';
    if (t === 'belt') h = ctl.beltFrom ? `<b>Belt</b>${touch ? 'Tap' : 'Click'} a destination: a machine, the Core or open ground.` : `<b>Belt</b>Free. Drag to lay${touch ? ', or tap a start and an end' : ''}. Start on a machine to connect it. Crossing another belt builds a bridge.`;
    else if (t === 'remove') h = `<b>Remove</b>${touch ? 'Tap' : 'Click'} or drag over things to remove them. Full refund.`;
    else if (typeof t === 'number') {
      const def = BUILDINGS[t];
      h = `<b>${def.name}${t === B.gate && ctl.curRecipe >= 0 ? ': ' + ITEMS[ctl.curRecipe].name : ''}</b>${this.cost(def.cost)}${def.kw ? ` <small>${def.kw} kW</small>` : ''}${gh?.why && !touch ? '' : `<span class="desc"><br>${def.desc}</span>`}`;
      if (gh?.why) h += `<span class="why">${gh.why}</span>`;
      else if (touch) h += `<br><small>Drag the outline or tap the ground, then Build.</small>`;
      $('b-build').classList.toggle('off', !!gh?.why);
    }
    this.set('place-info', h);
  }
  undoChanged() { $('b-undo').classList.toggle('off', !this.app.ctl.undoStack.length); }
  tip(el, k) {
    if (this.app.ctl.tool !== 'select') return;
    const d = BUILDINGS[k], t = $('tip'), r = el.getBoundingClientRect();
    t.innerHTML = `<b>${d.name}</b>${d.desc}<div class="need" style="margin:6px 0 0">${this.cost(d.cost)}</div>`; t.hidden = false;
    t.style.left = Math.max(8, Math.min(innerWidth - 270, r.left + r.width / 2 - 130)) + 'px'; t.style.top = r.top - t.offsetHeight - 10 + 'px';
  }

  // ------------------------------------------------------------ inspector
  inspect(force) {
    const app = this.app, b = app.ctl.sel, el = $('inspect'), sim = app.sim;
    document.body.classList.toggle('inspecting', !!b);
    document.body.dataset.sel = b ? b.def.id : '';
    if (!b) { el.hidden = true; this.cache.inspect = ''; this.insFor = null; return; }
    if (this.insFor !== b) { this.insFor = b; this.picking = false; force = true; }
    el.hidden = false;
    const id = b.def.id; let [st, cls] = STATUS[b.status] || STATUS.idle;
    if (b.status === 'noinput' && b.short !== undefined && b.def.pick) st = `Waiting for ${ITEMS[b.short].name}`;
    if (b.status === 'blocked' && b.def.out && !b.outlets.length) { st = 'No output: connect a belt to the arrow'; cls = 'bad'; }
    if (b.k === B.gate && b.status === 'noinput') st = `Storage reserve reached (${GATE_KEEP[b.r]} kept)`;
    if (b.k === B.core) { st = ERAS[sim.era].name; cls = 'on'; }
    const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`;
    let h = `<div class="ihead"><img class="th" alt="" src="${thumb(id === 'core' ? 'core' + Math.min(3, sim.era) : id)}"><h2>${b.k === B.core ? MIND : b.def.name}<small class="st-${cls}">${st}</small></h2><button class="x" data-a="unsel" aria-label="Close">${g('close')}</button></div>`;
    const q = b.r >= 0 && b.k !== B.gate ? RECIPES[b.r] : null;
    const speed = sim.mods.all * sim.sat * (b.k === B.miner ? sim.mods.mine : b.k === B.smelter ? sim.mods.smelt : b.k === B.yard ? sim.mods.yard : sim.mods.craft);
    if (b.k === B.miner) h += `<div class="need">${this.ing(b.ore, ITEMS[b.ore].name)}</div>` + kv('Output', `${Math.round(60 * speed * (b.ore === I.star ? sim.mods.well * 0.5 : 1))} / min`);
    if (q) {
      h += `<div class="need">${q.inp.map(([i, n]) => this.ing(i, `${n} <small>(${b.inv[i]} held)</small>`, b.inv[i] >= n || b.busy)).join('')}<i class="arrow">→</i>${this.ing(q.out, `${q.n} ${ITEMS[q.out].name}`)}</div>`;
      h += `<div class="bar"><u id="ins-bar" style="width:${Math.round(b.t * 100)}%"></u></div>` + kv('Output', `${+((60 * q.n * speed) / q.sec).toFixed(1)} / min`);
    }
    if (b.def.pick) {
      if (this.picking || b.r < 0) h += `<div class="recs">${app.ctl.openRecipes(b.k).map(r => `<button class="rec ${r === b.r ? 'sel' : ''}" data-a="setrec" data-v="${r}"><span>${ico(RECIPES[r].out)}${ITEMS[RECIPES[r].out].name}</span><span>${this.recLine(r)}</span></button>`).join('')}</div>`;
    }
    if (b.k === B.gate) h += `<div class="recs tight">${this.gateItems().map(i => `<button class="rec ${i === b.r ? 'sel' : ''}" data-a="setrec" data-v="${i}" title="${ITEMS[i].name}">${ico(i)}</button>`).join('')}</div>`;
    if (b.k === B.burner) h += `<div class="need">${this.ing(I.carbon, b.inv[I.carbon] + ' carbon', b.inv[I.carbon] > 0 || b.fuel > 0)}</div>` + kv('Capacity', kw(R.burnerKw)) + kv('Load', Math.round((sim.burnLoad || 0) * 100) + '%');
    if (b.k === B.solar) h += kv('Generates', kw(R.solarKw));
    if (b.k === B.fusion) h += kv('Generates', kw(R.fusionKw));
    if (b.k === B.lab) h += kv('Research speed', (R.labResearchPerSec * (1 + R.labLinkBonus * b.link) * sim.mods.research).toFixed(2) + '×') + kv('Neighbour bonus', `+${Math.round(b.link * R.labLinkBonus * 100)}%`);
    if (b.k === B.core) {
      h += `<p><i>“${ERAS[sim.era].line}”</i></p>` + kv('Reactor', kw(sim.mods.kw)) + kv('Research speed', sim.labPower.toFixed(1) + '×') + kv('Discoveries', `${sim.techCount} / ${TECHS.length}`) + kv('Production', Math.round(sim.throughput) + ' items / min');
      if (sim.buff) h += kv('Concord resonance', `+${Math.round(sim.buff * 100)}%`);
      if (sim.awake) h += kv('Doctrine', sim.doc.name) + kv('Systems held', `${G.heldCount(sim.mask)} / ${GALAXY.length - 1}`);
      h += kv('Time awake', fmtTime(sim.sec));
      h += `<div class="row" style="margin-top:10px"><button data-a="research">${g('flask')}Research</button><button data-a="codex">Storage</button></div>`;
      if (sim.canAwaken) h += `<div class="row" style="margin-top:8px"><button class="primary" data-a="awaken">Awaken</button></div>`;
    } else {
      if (!q && b.k !== B.miner) h += `<p>${b.def.desc}</p>`;
      if (b.def.kw) h += kv('Power use', b.def.kw + ' kW');
      if (b.k === B.lab && sim.research < 0) h += `<div class="row" style="margin:8px 0"><button class="primary" data-a="research">Choose research</button></div>`;
      h += `<div class="row" style="margin-top:10px">`;
      if (b.def.out || b.k === B.splitter) h += `<button data-a="link" id="i-link">${g('link')}Belt</button>`;
      if (b.def.out) h += `<button data-a="rot" id="i-rot">${g('rotate')}Turn</button>`;
      if (b.def.pick && b.r >= 0) h += `<button data-a="chrec" id="i-rec">Recipe</button>`;
      h += `<button data-a="del" id="i-del" class="danger" aria-label="Remove">${g('trash')}</button></div>`;
    }
    // avoid rebuilding under a pressed finger for mere progress
    const stable = h.replace(/id="ins-bar" style="width:\d+%"/, '');
    if (force || stable !== this.insStable) { if (!force && el.querySelector('button:active')) return; this.insStable = stable; el.innerHTML = h; this.cache.inspect = h; }
    else { const bar = $('ins-bar'); if (bar) bar.style.width = Math.round(b.t * 100) + '%'; }
  }

  // ------------------------------------------------------------ dialogs
  open(name, title, body, { size = '', head = '', raw = false } = {}) {
    const app = this.app, card = $('card'), same = this.modal === name;
    const sc = same ? card.querySelector('.cbody,.treewrap') : null, pos = sc ? [sc.scrollLeft, sc.scrollTop] : null;
    const focusA = same && document.activeElement?.closest?.('#card') ? [document.activeElement.dataset.a, document.activeElement.dataset.v, document.activeElement.id] : null;
    if (!same) {
      if (name === 'keys') this.back = 'settings';
      else if ((name === 'settings' || name === 'help') && this.modal === 'menu') this.back = 'menu';
      else if (!(name === 'settings' && this.modal === 'keys')) this.back = null;
      app.audio.cue('open');
    }
    card.style.maxWidth = name === 'doctrine' ? '900px' : '';
    this.modal = name; document.body.dataset.modal = name;
    app.ctl.dropInput(); $('tip').hidden = true;
    card.className = 'glass ' + size; card.setAttribute('aria-label', title);
    card.innerHTML = `<div class="chead"><h2>${title}</h2>${head}<button class="x" data-a="close" id="m-close" aria-label="Close">${g('close')}</button></div>` + (raw ? body : `<div class="cbody">${body}</div>`);
    $('modal').hidden = false;
    if (pos) { const n = card.querySelector('.cbody,.treewrap'); if (n) [n.scrollLeft, n.scrollTop] = pos; }
    if (focusA) { const f = focusA[2] ? $(focusA[2]) : focusA[0] && card.querySelector(`[data-a="${focusA[0]}"]${focusA[1] != null ? `[data-v="${focusA[1]}"]` : ''}`); f?.focus({ preventScroll: true }); }
    else if (!same) (card.querySelector('[autofocus]') || $('m-close')).focus({ preventScroll: true, focusVisible: false });
  }
  closeModal(silent) {
    if (!this.modal) return;
    const was = this.modal, app = this.app;
    app.rebinding = null;
    if (!silent && this.back) {
      app.audio.cue('close');
      if (this.back === 'menu') return this.menu();
      this.settings(); this.back = app.screen === 'play' ? 'menu' : null; return;
    }
    this.modal = null; this.back = null; $('modal').hidden = true; $('card').innerHTML = ''; delete document.body.dataset.modal;
    if (!silent) app.audio.cue('close');
    if (['menu', 'settings', 'help', 'keys'].includes(was) && app.screen === 'play') app.resumed();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  }
  confirm(title, text, label, fn) { this.yes = fn; this.open('confirm', title, `<p>${text}</p><div class="actions"><button data-a="close">Cancel</button><button class="primary" data-a="yes" id="m-yes">${label}</button></div>`); }
  menu() {
    const sim = this.app.sim;
    this.open('menu', 'Paused', `<p><small>${ERAS[sim.era].name} · ${fmtTime(sim.sec)} played · progress saves automatically</small></p><div class="stack">
      <button class="primary" data-a="resume" id="m-resume" autofocus>Resume</button>
      <button data-a="codex" id="m-codex">Codex &amp; storage</button><button data-a="help" id="m-help">How to play</button><button data-a="settings" id="m-settings">Settings</button>
      ${innerWidth <= 560 && sim.awake ? `<button data-a="speed">Game speed: ${this.app.speed}×</button>` : ''}<button data-a="quit" id="m-quit">Save and quit to title</button></div>`);
    this.back = null;
  }

  // research ------------------------------------------------------
  research(focus, again) {
    const app = this.app, sim = app.sim;
    if (focus === undefined || focus === null) focus = sim.research >= 0 ? sim.research : app.step?.tech ?? TECHS.findIndex((_, i) => sim.techOpen(i));
    const order = TECHS.map((q, i) => i);
    const narrow = matchMedia('(max-width: 760px), (max-height: 520px)').matches;
    if (narrow) { const rank = i => (i === sim.research ? 0 : sim.techOpen(i) ? 1 : sim.has(i) ? 3 : 2); order.sort((a, b) => rank(a) - rank(b) || (TECHS[b].main ? 1 : 0) - (TECHS[a].main ? 1 : 0) || a - b); }
    const cards = order.map(i => {
      const q = TECHS[i], st = sim.has(i) ? 'done' : i === sim.research ? 'cur' : sim.techOpen(i) ? 'open' : 'locked';
      return `<button class="tech ${st} ${q.main ? 'main' : ''}" id="tech-${q.id}" data-a="study" data-v="${i}" style="--tc:${TIERC[q.tier]};grid-column:${q.at[0] + 1};grid-row:${q.at[1] + 1}" ${i === focus && !again ? 'autofocus' : ''}>
        <b>${q.name}${st === 'done' ? g('check') : st === 'locked' ? g('lock') : ''}</b><p>${q.desc}</p>
        <span class="cost">${st === 'locked' ? `<small>${app.lockReason(i)}</small>` : st === 'done' ? 'Discovered' : `${q.units - sim.prog[i]} × ${q.data.map(d => ico(d)).join('')}`}</span><i class="fill" style="width:${st === 'done' ? 0 : sim.researchFrac(i) * 100}%"></i></button>`;
    }).join('');
    this.open('research', 'Research', `<div class="rnow" id="rnow"></div><div class="treewrap"><div class="tree">${cards}</div></div>`, { size: 'wide', raw: true, head: `<span class="sub">${sim.labPower.toFixed(1)}× speed</span>` });
    this.cache.rnow = ''; this.rKey = sim.done + ':' + sim.research; this.researchTick();
    if (!again && focus >= 0) { const el = $('tech-' + TECHS[focus].id), w = el.parentElement.parentElement; w.scrollLeft = Math.max(0, el.offsetLeft - w.clientWidth / 2 + el.offsetWidth / 2); }
  }
  researchTick() {
    const sim = this.app.sim;
    if (this.rKey !== sim.done + ':' + sim.research) return this.research(undefined, true);
    const stock = [I.d1, I.d2, I.d3].filter(i => i === I.d1 || sim.recipeOpen(recipeFor(i))).map(i => `<button class="ing" data-a="item" data-v="${i}">${ico(i)}${sim.stock[i]} <small>${ITEMS[i].name} · ${Math.round(sim.rate[i])}/min</small></button>`).join('');
    let now = '<span class="sub"><b>No project running.</b> Pick a highlighted discovery. Key projects advance the story.</span>';
    if (sim.research >= 0) { const q = TECHS[sim.research]; now = `<b>${q.name}</b><div class="bar"><u style="width:${(sim.researchFrac() * 100).toFixed(0)}%"></u><span>${sim.prog[sim.research]} / ${q.units}${this.starved(q.data.find(i => sim.stock[i] < 1)) ? ' · waiting for data' : sim.paid ? ' · ' + this.eta(sim.research) : ''}</span></div>`; }
    // patch without destroying buttons mid-click
    const el = $('rnow'); if (!el) return;
    if (!el.firstChild) el.innerHTML = '<div class="row grow" id="rnow-a"></div><div class="row" id="rnow-b"></div>';
    this.set('rnow-a', now);
    const b = $('rnow-b');
    if ((!b.firstChild || this.cache.rnowb !== stock) && !b.querySelector('button:active')) { b.innerHTML = stock; this.cache.rnowb = stock; }
    if (sim.research >= 0) { const f = document.querySelector('.tech.cur .fill'); if (f) f.style.width = sim.researchFrac() * 100 + '%'; }
  }

  // codex ---------------------------------------------------------
  codex(i) {
    const sim = this.app.sim, fromMenu = this.modal === 'menu';
    let body;
    const known = k => { const r = recipeFor(k); return r < 0 ? sim.oreOpen(k) : sim.recipeOpen(r); };
    if (i === undefined || i === null || Number.isNaN(i)) {
      const grp = (kind, name) => `<h3>${name}</h3><div class="grid-items">${ITEMS.map((it, k) => it.kind !== kind ? '' : `<button class="node ${known(k) ? '' : 'off'}" data-a="item" data-v="${k}">${ico(k)}<span>${it.name}</span><span class="r">${fmt(sim.stock[k])}<small>${Math.round(sim.rate[k])}/min</small></span></button>`).join('')}</div>`;
      body = grp('part', 'Components') + grp('data', 'Research data') + grp('raw', 'Raw matter') + (sim.awake ? grp('ship', 'Fleet') : '');
      this.open('codex', 'Codex & storage', body, { size: 'mid' });
    } else {
      const it = ITEMS[i], r = recipeFor(i), num = n => +n.toFixed(n < 10 ? 1 : 0);
      const node = (c, depth = 0) => `<li><button class="node" data-a="item" data-v="${c.item}">${ico(c.item)}<span class="n">${num(c.n)}×</span>${ITEMS[c.item].name}<small>${c.at ? BUILDINGS[B[c.at]].name : 'Extractor'}${depth >= 2 && c.kids.length ? ' ›' : ''}<br>${fmt(sim.stock[c.item])} stored</small></button>${c.kids.length && depth < 2 ? `<ul class="chain">${c.kids.map(k => node(k, depth + 1)).join('')}</ul>` : ''}</li>`;
      const uses = RECIPES.filter(q => q.inp.some(([j]) => j === i));
      const lock = r >= 0 ? RECIPES[r].tech : ORE_TECH[i] ?? -1;
      body = `<div class="row"><img class="ico" style="width:56px;height:56px" src="${itemURL(i)}" alt=""><div class="grow"><p>${it.desc}</p><small>${fmt(sim.stock[i])} stored${it.kind !== 'ship' ? ` of ${LIMIT[i]} before lines rest` : ''} · producing ${Math.round(sim.rate[i])}/min</small></div></div>`;
      const go = !known(i) ? `<button class="primary" data-a="research">${g('lock')}${lock >= 0 && !sim.has(lock) ? 'Needs ' + TECHS[lock].name : 'Awaken ' + MIND}</button>` : r >= 0 ? `<button class="primary" data-a="make" data-v="${r}" id="m-make">Build this</button>` : `<button class="primary" data-a="find" data-v="${i}">Find a deposit</button>`;
      body += `<div class="actions" style="margin:12px 0 0;justify-content:flex-start">${go}<button data-a="codex">All items</button></div>`;
      if (r >= 0) { const q = RECIPES[r]; body += `<h3>Recipe · ${BUILDINGS[B[q.at]].name} · ${q.sec}s</h3><ul class="chain root">${node(chain(i, q.n))}</ul>`; }
      if (uses.length) body += `<h3>Used to make</h3><div class="need">${uses.map(q => `<button class="ing" data-a="item" data-v="${q.out}">${ico(q.out)}${ITEMS[q.out].name}</button>`).join('')}</div>`;
      this.open('codex', it.name, body, { size: 'mid' });
      const sc = $('card').querySelector('.cbody'); sc.scrollTop = 0;
    }
    if (fromMenu) { this.back = null; this.app.resumed(); }
  }

  power() {
    const sim = this.app.sim; let n = { burner: 0, solar: 0, fusion: 0 }, use = {};
    for (const b of sim.list) { if (b.def.id in n && b.powered) n[b.def.id]++; if (b.def.kw && b.powered) use[b.def.name] = (use[b.def.name] || 0) + b.def.kw; }
    const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`;
    const dark = sim.list.filter(b => b.status === 'unpowered').length;
    this.app.gridPeek = 8;
    this.open('power', 'Power grid', `<div class="bar"><u style="width:${Math.min(100, (sim.demand / Math.max(1, sim.supply)) * 100)}%"></u><span>${kw(sim.demand)} of ${kw(sim.supply)}</span></div>
      <p><small>${sim.sat < 1 ? `Demand exceeds supply, so every machine runs at ${Math.round(sim.sat * 100)}%.` : 'Supply is keeping up. Idle machines draw a tenth of their rating.'}</small></p>
      <h3>Supply</h3>${kv('Core' + (sim.mods.kw > R.coreKw ? ' and starlight' : ''), kw(sim.mods.kw))}${n.burner ? kv(`${n.burner} × Burner`, kw(n.burner * R.burnerKw)) : ''}${n.solar ? kv(`${n.solar} × Solar array`, kw(n.solar * R.solarKw)) : ''}${n.fusion ? kv(`${n.fusion} × Fusion reactor`, kw(n.fusion * R.fusionKw)) : ''}
      <h3>Peak demand</h3>${Object.entries(use).sort((a, b) => b[1] - a[1]).map(([k, v]) => kv(k, kw(v))).join('') || '<p>Nothing yet.</p>'}
      <div class="actions">${dark ? `<button data-a="fixpower" data-v="1">Connect ${dark} unpowered</button>` : ''}<button class="primary" data-a="fixpower" data-v="0">Build more power</button></div>`);
  }

  // concord -------------------------------------------------------
  netChanged() { if (this.app.screen === 'play') { this.refresh(false); if (this.modal === 'concord') this.concord(true); } }
  concord(again) {
    const app = this.app, L = app.link, sim = app.sim; if (!L) return;
    if (again && this.modal !== 'concord') return;
    if (again && $('card').querySelector('button:active')) return;
    const w = L.w, left = Math.max(0, Math.ceil((w.end - L.now) / 1000)), items = l => l.map(([i, n]) => this.ing(i, n)).join('');
    const status = L.live ? (L.humans ? `<span class="tag live">LIVE</span> ${L.humans} other mind${L.humans > 1 ? 's' : ''} connected` : '<span class="tag live">LIVE</span> Waiting for other players. AI minds fill in.') : app.net.status === 'joining' ? 'Connecting… AI minds keep you company.' : 'Offline. AI minds stand in for other players.';
    let h = `<p><small>${status}</small></p>`;
    if (w.phase === 'siege') {
      const cd = L.lanceIn;
      h += `<div class="herald"><div class="row"><div class="grow"><small>${w.ward ? 'WARDED · only a resonance strike breaks it' : 'HARBINGER OF THE QUIET'} · ${left}s left</small><h2>${K.HARBINGERS[w.kind]}</h2></div><button class="primary" data-a="strike" id="c-strike" ${cd > 0 ? 'disabled' : ''}>${g('lance')}${cd > 0 ? Math.ceil(cd) + 's' : L.canSync ? 'Sync strike!' : 'Strike'}</button></div>
        <div class="bar"><u style="width:${(w.hp / w.max) * 100}%;background:linear-gradient(90deg,#c81e4a,#ff5c7c)"></u><span>${Math.ceil(w.hp)} / ${w.max}</span></div><div class="need"><small>Spoils for each mind:</small>${items(spoilsFor(sim.era))}</div></div>`;
    } else h += `<div class="herald calm"><b>The void is calm</b><p><small>Next Harbinger in about ${left}s. Your factories’ output wears it down; strikes do the real damage. Strike within ${K.C.syncMs / 1000}s of an ally for a resonance hit.</small></p></div>`;
    h += `<div class="row" style="margin:12px 0"><span class="grow">Concord resonance <small>+${Math.round(w.level * K.C.levelBuff * 100)}% to all production</small></span><span class="pips">${Array.from({ length: K.C.maxLevel }, (_, i) => `<i class="${i < w.level ? 'on' : ''}"></i>`).join('')}</span></div><h3>Minds</h3>`;
    const top = Math.max(1, ...w.m.map(m => m.dmg));
    for (const m of w.m.filter(m => m.on).sort((a, b) => (b.id === L.me) - (a.id === L.me) || b.dmg - a.dmg)) {
      const me = m.id === L.me;
      h += `<div class="peer"><i class="orb" style="--c:${me ? ERAS[sim.era].color : seatColor(m.id)}"></i><div style="min-width:0"><b>${esc(L.name(m.id))}<span class="tag ${m.bot < 0 && !me ? 'live' : ''}">${me ? 'YOU' : m.bot >= 0 ? 'AI' : 'LIVE'}</span></b><small>${ERAS[m.e]?.name} · ${m.t} discoveries${m.e >= 3 ? ` · ${m.s} system${m.s === 1 ? '' : 's'}` : ''}${w.phase === 'siege' ? ` · ${Math.round(m.dmg)} dmg` : ''}</small>${w.phase === 'siege' ? `<div class="bar"><u style="width:${(m.dmg / top) * 100}%"></u></div>` : ''}</div>
        ${me ? '<span></span>' : `<button data-a="aid" data-v="${m.id}" class="aid" ${L.aidIn > 0 ? 'disabled' : ''} title="Send a supply pod">${g('gift')}${L.aidIn > 0 ? Math.ceil(L.aidIn) + 's' : 'Aid'}</button>`}</div>`;
    }
    h += `<p><small>Sending aid is free and boosts your own factory 25% for 20 seconds. A pod sent to you holds:</small></p><div class="need">${items(podFor(sim.era))}</div>`;
    if (!app.opts.offline) h += `<div class="actions"><button data-a="golive" id="c-live">${app.prefs.live ? 'Leave live Concord' : 'Join live Concord'}</button></div>`;
    if (again && this.cHtml === h) return;
    this.cHtml = h;
    this.open('concord', 'The Concord', h, { size: 'mid' });
  }

  doctrines() {
    if (!this.app.sim.canAwaken) return;
    this.open('doctrine', `What will ${MIND} become?`, `<p class="center">The last theorem resolves. One choice remains, and it cannot be undone.</p><div class="docs">${DOCTRINES.map((d, i) => `<button class="doc" style="--c:${d.color}" data-a="doc" data-v="${i}" id="doc-${d.id}"><i class="orb"></i><b>${d.name}</b><span>${d.desc}</span></button>`).join('')}</div>`, { size: 'wide' });
  }
  victory(secs) {
    const sim = this.app.sim, c = this.app.career;
    this.open('victory', 'Dominion', `<div class="center"><p>${ERAS[4].line}</p><p><small>${sim.doc.name}${this.app.newBest && c.wins > 1 ? ' · a new personal best' : ''}</small></p></div>
      <div class="stats"><div><b>${fmtTime(secs)}</b><small>Total time</small></div><div><b>${fmtTime(sim.awokeAt * DT)}</b><small>To awakening</small></div><div><b>${G.heldCount(sim.mask)}</b><small>Systems held</small></div>
      <div><b>${sim.list.length - 1}</b><small>Buildings</small></div><div><b>${sim.techCount}/${TECHS.length}</b><small>Discoveries</small></div><div><b>${fmt(G.power(sim.reserve))}</b><small>Fleet strength</small></div></div>
      <div class="actions" style="justify-content:center"><button data-a="again" id="m-again">New Cradle</button><button class="primary" data-a="close" id="m-keep" autofocus>Keep playing</button></div>`);
  }

  // settings & help -----------------------------------------------
  settings() {
    const p = this.app.prefs;
    const sl = (k, label, min = 0, max = 1, step = 0.05) => `<label class="set"><span>${label}</span><input type="range" id="set-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${p[k]}"><output>${Math.round(p[k] * 100)}%</output></label>`;
    const sw = (k, label) => `<label class="switch"><input type="checkbox" id="set-${k}" data-k="${k}" ${p[k] ? 'checked' : ''}><span></span>${label}</label>`;
    const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(p[k]) === String(v) ? 'sel' : ''}" data-a="set" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    this.open('settings', 'Settings', `<h3>Sound</h3>${sl('music', 'Music')}${sl('sfx', 'Effects')}${sw('mute', 'Mute all')}
      <h3>Comfort</h3>${sl('shake', 'Screen shake')}${sl('flash', 'Flashes')}${sw('reduced', 'Reduce motion')}${sw('large', 'Larger interface')}${navigator.vibrate ? sw('haptics', 'Vibration') : ''}
      <h3>Assists</h3>${sw('hints', 'Show guidance in the world')}${sw('autoPylon', 'Place pylons automatically when building out of range')}${sw('autoResearch', 'Continue to the next key research automatically')}
      <p><small>Game pace</small></p>${seg('pace', [[0.5, 'Relaxed 50%'], [0.75, '75%'], [1, 'Standard']])}
      <h3>Graphics</h3>${seg('quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}<p><small>Applies the next time the game loads.</small></p>
      <div class="actions"><button data-a="keys" id="m-keys">Keyboard controls</button><button class="primary" data-a="close" id="m-done">Done</button></div>`);
    for (const inp of $('card').querySelectorAll('input[data-k]')) inp.oninput = () => {
      const k = inp.dataset.k; p[k] = inp.type === 'checkbox' ? inp.checked : +inp.value;
      if (inp.nextElementSibling?.tagName === 'OUTPUT') inp.nextElementSibling.textContent = Math.round(p[k] * 100) + '%';
      this.app.savePrefs(); this.app.applyPrefs(); if (k === 'sfx') this.app.audio.cue('select');
    };
  }
  keys() {
    const app = this.app, B_ = app.bindings;
    this.open('keys', 'Keyboard controls', `<div class="stack">${Object.entries(B_).map(([a, [label]]) => `<div class="row"><span class="grow">${label}</span><button data-a="bind" data-v="${a}" style="min-width:110px">${esc(app.keyName(a))}</button></div>`).join('')}</div><p><small>Fixed: arrow keys move a build cursor, Enter places, 1–9 pick buildings, Tab cycles recipes, Esc backs out.</small></p><div class="actions"><button data-a="resetkeys">Reset defaults</button><button class="primary" data-a="close">Done</button></div>`);
  }
  rebind(a, el) {
    const app = this.app; el.textContent = 'Press a key…';
    app.rebinding = code => {
      app.rebinding = null;
      if (code && !/^(Escape|Enter|NumpadEnter|Tab|Arrow|Shift|Control|Alt|Meta|Backspace|Delete)/.test(code)) {
        const keys = { ...(app.prefs.keys || {}) }, other = app.binds[code];
        if (other && other !== a) { keys[other] = keys[a] || app.bindings[a][1]; this.toast(`Swapped with “${app.bindings[other][0]}”`); }
        keys[a] = code; app.prefs.keys = keys; app.savePrefs(); app.applyPrefs();
      }
      this.keys();
    };
  }
  help() {
    const k = a => `<kbd>${esc(this.app.keyName(a))}</kbd>`;
    this.open('help', 'How to play', `<div class="help">
      <p>You tend <b>${MIND}</b>, a newborn machine mind on a fragment of a dead world. Grow her into a superintelligence, then take the galaxy from the Quiet.</p>
      <h3>Building</h3><ul>
      <li><b>Extractors</b> sit on deposits. Deposits never run out.</li>
      <li>Every producer has one <b style="color:#7dffb0">output arrow</b>. It pushes items onto a belt there, or straight into a machine that touches that side.</li>
      <li>Machines <b style="color:#7fe8ff">take ingredients from any other side</b>, including from belts that merely run past. One belt can feed a whole row.</li>
      <li>Belts are free. Drag from a machine to another to connect them automatically, or draw your own path with the Belt tool. Crossing a belt makes a bridge; ending on one merges.</li>
      <li>Anything that reaches the Core, an Uplink or a Compute cluster goes into storage. Removing a building refunds its full cost.</li>
      <li>Short on plates? Tap bare ore to gather a little by hand.</li></ul>
      <h3>Power and research</h3><ul>
      <li>Machines must be inside the blue grid. Pylons extend it. When demand beats supply, everything slows down.</li>
      <li>Deliver research data to storage and choose a project. More Compute clusters means faster research.</li></ul>
      <h3>Conquest</h3><ul>
      <li>After awakening, Shipyards launch hulls to your fleet. Attack any system next to one you hold.</li>
      <li>${ico(I.swarm)} Swarms beat ${ico(I.colossus)} Colossi, which beat ${ico(I.frigate)} Frigates, which beat Swarms. Survivors fly home.</li></ul>
      <h3>The Concord</h3><ul><li>Other minds, live or AI, share your sky. Strike Harbingers together and trade supply pods.</li></ul>
      <h3>Controls</h3>
      ${this.app.touch ? `<ul><li>Drag to pan, pinch to zoom, tap to inspect.</li><li>Pick a building, drag its outline into place, then tap Build or tap the outline again.</li><li>With the Belt tool, drag a path or tap the start and then the end.</li></ul>` :
      `<div class="keys"><kbd>Drag</kbd><span>Pan, or pull a belt out of a machine</span><kbd>Right drag · ${['up', 'left', 'down', 'right'].map(a => esc(this.app.keyName(a))).join('')}</kbd><span>Pan</span><kbd>Wheel</kbd><span>Zoom</span><kbd>1–9</kbd><span>Choose a building (Tab cycles recipes)</span>
      ${['belt', 'rotate', 'remove', 'undo', 'pick', 'research', 'galaxy', 'concord', 'codex', 'strike', 'surge', 'speed', 'goal', 'home', 'mute'].map(a => `${k(a)}<span>${this.app.bindings[a][0]}</span>`).join('')}<kbd>Arrows · Enter</kbd><span>Build with the keyboard cursor</span><kbd>Right click · Esc</kbd><span>Back out</span></div>`}
      </div><div class="actions"><button class="primary" data-a="close">Got it</button></div>`, { size: 'mid' });
  }

  // ------------------------------------------------------------ galaxy
  layoutGalaxy() {
    const app = this.app, { w, h } = app.view, narrow = w <= 760 && h > 520, short = h <= 520;
    const open = app.gview.sel >= 0;
    app.gview.layout(w, h, narrow ? { l: 0, r: 0, t: 70, b: open ? h * 0.44 + 16 : 30 } : short ? { l: 10, r: 310, t: 56, b: 24 } : { l: 20, r: 380, t: 70, b: 60 });
  }
  forces(f, cls = '') { const s = f.map((n, k) => (n ? `<span class="ing">${ico(SHIPS[k])}${n} ${n === 1 ? FLEET[k].name : FLEET[k].plural}</span>` : '')).join(''); return `<div class="forces ${cls}">${s || '<small>None</small>'}</div>`; }
  galaxy(force) {
    const app = this.app, sim = app.sim; if (app.mode !== 'galaxy' || !sim) return;
    const res = sim.reserve, i = app.gview.sel;
    this.txt('g-count', `${G.heldCount(sim.mask)} / ${GALAXY.length - 1}`);
    document.body.dataset.gsel = i;
    this.set('g-fleet', `<small>Reserve</small>` + res.map((n, k) => `<span title="${FLEET[k].plural}">${ico(SHIPS[k])}${n}</span>`).join(''));
    this.set('g-legend', `${ico(I.swarm)}<b>Swarm</b> beats ${ico(I.colossus)}<b>Colossus</b> beats ${ico(I.frigate)}<b>Frigate</b> beats ${ico(I.swarm)}<b>Swarm</b>`);
    const panel = $('g-panel'); panel.hidden = i < 0; if (i < 0) return;
    const s = GALAXY[i], kind = KINDS[s.kind], own = G.owned(sim.mask, i);
    let h = `<div class="kind" style="--c:${kind.color}">${kind.name}${own && i ? ' · yours' : ''}</div><h2>${s.name}</h2><p class="flavor"><small>${s.text}</small></p><div class="boon" style="--c:${kind.color}">${kind.boon}</div>`;
    const rp = sim.reprisal?.at === i ? sim.reprisal : null;
    const lanceBtn = () => { if (!sim.has(T.lance)) return `<p><small>Research Sovereign lance to intervene in battles.</small></p>`; const cd = Math.ceil((sim.lanceAt - sim.tick) * DT); return `<button class="primary widebtn" data-a="lance" id="g-lance" ${cd > 0 ? 'disabled' : ''}>${g('lance')}${cd > 0 ? `Lance in ${cd}s` : 'Fire the lance'}</button>`; };
    const vs = (a, amax, b, bmax, an, bn) => `<div class="vs"><div class="bar me"><u style="width:${Math.round((a / (amax || 1)) * 100)}%"></u><span>Your fleet · ${an}</span></div><div class="bar them"><u style="width:${Math.round(Math.min(1, b / (bmax || 1)) * 100)}%"></u><span>The Quiet · ${bn}</span></div></div>`;
    if (!sim.awake) {
      h += i === 0 ? `<p>${MIND} is not ready to leave home. Keep researching until Ascension is within reach.</p><div class="bar"><u style="width:${(sim.techCount / 14) * 100}%"></u><span>${sim.techCount} discoveries</span></div>` : `<h3>Garrison</h3>${this.forces(s.guard, 'foe')}<p><small>Awaken ${MIND} to begin the conquest.</small></p>`;
      if (sim.canAwaken) h += `<button class="primary widebtn" data-a="awaken">Awaken ${MIND}</button>`;
    } else if (own) {
      if (sim.suppressed === i) h += `<div class="odds risky">Suppressed<small>Bonus offline for ${Math.ceil((sim.suppressUntil - sim.tick) * DT)}s</small></div>`;
      if (rp?.state === 'warn') { const f = G.forecast(res, rp.side, sim.mods.might * 1.2, sim.mods.guard); h += `<h3>Raid arrives in ${Math.ceil(R.reprisalWarnSec - rp.t)}s</h3>${this.forces(rp.sent, 'foe')}<div class="odds ${f.win ? 'likely' : 'grim'}">${f.win ? 'Your reserve will hold' : 'Reserve too weak'}<small>Ships kept at home defend automatically.</small></div>`; }
      else if (rp) h += `<h3>Under attack</h3>` + vs(G.hull(rp.def), G.hull(G.side(rp.defSent)) || 1, G.hull(rp.side), G.hull(G.side(rp.sent)), G.total(G.count(rp.def)), G.total(G.count(rp.side))) + lanceBtn();
      if (i === 0) {
        h += `<h3>Reserve fleet</h3>${this.forces(res)}<p><small>${sim.doc.name}. ${SHIPS.map((it, k) => (sim.rate[it] > 0.5 ? `${Math.round(sim.rate[it])} ${FLEET[k].plural}/min` : '')).filter(Boolean).join(' · ') || 'Build Shipyards to grow the fleet.'}</small></p>`;
        const nx = app.bestTarget(); if (nx > 0) h += `<button class="primary widebtn" data-a="sys" data-v="${nx}">Target ${GALAXY[nx].name}</button>`;
      }
    } else {
      const gar = sim.garrison[i], cnt = G.count(gar), f = sim.fleets.find(f => f.to === i && f.state !== 'back');
      if (f) {
        if (f.state === 'go') h += `<h3>Fleet en route</h3>${this.forces(f.sent)}<div class="bar"><u style="width:${Math.round(f.t * 100)}%"></u><span>${Math.ceil((1 - f.t) * R.travelSec)}s</span></div><h3>Defenders</h3>${this.forces(cnt, 'foe')}`;
        else h += `<h3>Battle</h3>` + vs(G.hull(f.side), G.hull(G.side(f.sent)), G.hull(gar), f.start, G.total(G.count(f.side)), G.total(cnt)) + this.forces(G.count(f.side)) + lanceBtn();
        h += `<button class="widebtn" data-a="recall" data-v="${f.id}" id="g-recall">Retreat</button>`;
      } else {
        h += `<h3>Defenders</h3>${this.forces(cnt, 'foe')}`;
        const dom = [0, 1, 2].sort((a, b) => cnt[b] * FLEET[b].value - cnt[a] * FLEET[a].value)[0], ctr = FLEET.findIndex(x => x.beats === dom);
        h += `<p><small>Counter with</small> ${ico(SHIPS[ctr])} <b>${FLEET[ctr].plural}</b></p>`;
        const why = sim.canAttack(i);
        if (why) h += `<div class="odds none">${g('lock')} ${why}</div>` + (i === THRONE && G.reachable(sim.mask, i) ? `<button class="widebtn" data-a="research">Open research</button>` : '');
        else if (!G.total(res)) h += `<div class="odds none">No ships in reserve<small>${sim.fleets.length ? 'Your fleet is away.' : 'Shipyards on the Cradle build more.'}</small></div>`;
        else {
          if (!app.draft) app.redraft();
          const d = app.draft;
          h += `<div class="row" style="margin-top:10px"><h3 class="grow" style="margin:0">Your fleet</h3><button data-a="auto" style="min-height:44px;padding:4px 10px" class="${app.draftAuto ? 'sel' : ''}">Auto</button><button data-a="all" id="g-all" style="padding:4px 10px">All</button></div>`;
          for (let k = 0; k < 3; k++) if (res[k]) { const st = [5, 2, 1][k]; h += `<div class="send">${ico(SHIPS[k])}<span>${FLEET[k].plural}<br><small>of ${res[k]}</small></span><button data-a="adj" data-v="${k},-${st}" aria-label="Fewer">−</button><output>${d[k]}</output><button data-a="adj" data-v="${k},${st}" aria-label="More">+</button></div>`; }
          const key = d.join() + '|' + gar.hp.map(Math.round).join() + '|' + i + '|' + sim.mods.might + '|' + sim.mods.guard;
          if (key !== this.fcKey) { this.fcKey = key; this.fc = G.forecast(d, gar, sim.mods.might, sim.mods.guard); }
          const fc = this.fc;
          h += `<div class="launch"><div class="odds ${fc.odds}" id="g-odds">${ODDS[fc.odds]}<small>${fc.win ? `About ${Math.round(fc.kept * 100)}% of the fleet survives · ${Math.ceil(fc.sec)}s` : fc.odds === 'grim' ? 'Losses inflicted on them heal slowly.' : 'Add ships to attack.'}</small></div>`;
          h += `<button class="primary widebtn" data-a="launch" id="g-launch" ${G.total(d) ? '' : 'disabled'}>Launch attack</button></div>`;
        }
      }
    }
    if (this.cache['g-panel'] === h) return;
    if (!force && panel.querySelector('button:active')) return;
    // When only numbers moved, patch them in place so buttons stay put under the pointer.
    const shape = h.replace(/>[^<]*</g, '><').replace(/width:\d+%/g, '');
    if (shape === this.gShape && this.gFor === i) {
      const tpl = document.createElement('template'); tpl.innerHTML = h;
      patch(panel, tpl.content); this.cache['g-panel'] = h; return;
    }
    this.gShape = shape;
    const top = panel.scrollTop;
    if (this.set('g-panel', h)) panel.scrollTop = this.gFor === i ? top : 0;
    this.gFor = i;
  }
}

function patch(a, b) {
  const x = a.childNodes, y = b.childNodes;
  for (let i = 0; i < y.length; i++) {
    const p = x[i], q = y[i]; if (!p) return;
    if (q.nodeType === 3) { if (p.nodeValue !== q.nodeValue) p.nodeValue = q.nodeValue; }
    else if (q.nodeType === 1) { const st = q.getAttribute('style'); if (st !== null && p.getAttribute('style') !== st) p.setAttribute('style', st); patch(p, q); }
  }
}
