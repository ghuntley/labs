// DOM heads-up display.
import { SCREENS, drawActivity } from './screens.js';
import { WEAPONS } from '../core/vocab.js';
import { T } from '../core/tuning.js';
import { shapeOf, thumbH, clearZone } from '../core/layout.js';

const $ = id => document.getElementById(id);
const WNAME = { fists: '', pistol: 'Pistol', deagle: 'Hand cannon', dual_pistol: 'Twin pistols', dual_smg: 'Twin SMGs', smg: 'SMG', rifle: 'Rifle', shotgun: 'Shotgun', minigun: 'Minigun', lightning_rifle: 'Arc rifle' };
const STACK = ['hint', 'qte', 'prompt', 'choices', 'caption', 'sub'];
// Order in which parts of the lower stack move to the top edge when they do not fit.
const SPILL = ['hint', 'caption', 'prompt', 'qte', 'sub'];
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

export class Hud {
  constructor(V, dev, prefs) {
    this.V = V; this.dev = dev; this.prefs = prefs; this.c = {}; this.v3 = new V.THREE.Vector3(); this.marks = [];
    this.root = $('hud'); this.ov = $('overlay');
    this.up = new Set(); this.spill = el('div'); this.spill.id = 'spill'; $('tc').append(this.spill);
    this.reset();
    // Measures the stacks so painters can dock beside them.
    this.box = {}; this.safe = { t: 0, r: 0, b: 0, l: 0 };
    const probe = el('div'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:var(--st) var(--sr) var(--sb) var(--sl)'; document.body.append(probe); this.probe = probe;
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => { this.dirty = true; }); for (const id of ['tl', 'tc', 'tr', 'bc']) ro.observe($(id)); }
    addEventListener('resize', () => { this.dirty = true; this.sized = false; });
    document.fonts?.addEventListener?.('loadingdone', () => { this.dirty = true; });
    const q = $('qte');
    q.addEventListener('pointerdown', e => { e.preventDefault(); const a = this.g?.ui.qte?.action; if (a) { this.qa = a; try { q.setPointerCapture(e.pointerId); } catch { /* */ } this.g.input.press(a); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) q.addEventListener(t, () => { if (this.qa) { this.g?.input.release(this.qa); this.qa = null; } });
    q.addEventListener('click', e => { if (e.detail === 0 && this.g?.ui.qte) this.g.input.tap(this.g.ui.qte.action); });
    const s = $('skip');
    s.addEventListener('pointerdown', e => { e.preventDefault(); try { s.setPointerCapture(e.pointerId); } catch { /* */ } this.skipHeld = true; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(t, () => { this.skipHeld = false; });
    s.addEventListener('click', e => { if (e.detail === 0) this.g?.skip(); });
  }
  reset() { this.c = {}; this.shown = 0; this.lag = 1; this.blag = 1; this.choices = null; this.sel = 0; this.skipT = 0; this.dirty = true; this.lastSub = null; $('feed').replaceChildren(); $('crew').replaceChildren(); $('choices').hidden = true; document.body.classList.remove('choosing'); this.home(); }
  set(id, v, fn) { if (this.c[id] === v) return false; this.c[id] = v; fn(v); if (!/^(b:|lb$|sd$|hpd$|score$|markinfo$|cb$|ammov$)/.test(id)) this.dirty = true; return true; }
  text(id, v) { this.set(id, v, x => { $(id).textContent = x; }); }
  show(id, v) { this.set('h:' + id, !!v, x => { $(id).hidden = !x; }); }
  bar(e, id, v) { this.set('b:' + id, Math.round(v * 500) / 500, x => e.style.setProperty('--v', x)); }
  bump(id) { const e = $(id); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
  feed(msg) { const f = $('feed'), li = el('li', '', msg); f.prepend(li); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => li.remove(), 5000); }
  choiceKey(code) {
    const n = this.choices?.items.length; if (!n || !code) return;
    if (code === 'Enter' || code === 'Space') { this.g.input.choice = this.sel; return; }
    this.sel = (this.sel + (/Up|KeyW/.test(code) ? n - 1 : 1)) % n; this.markSel();
  }
  markSel() { [...$('choices').children[1].children].forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }

  update(g, dt, x = {}) {
    this.g = g; const u = g.ui, dev = this.dev, h = g.combat?.hud;
    this.set('lb', Math.round(g.post.letterbox * 200) / 200, v => $('bars').style.setProperty('--lb', v));
    this.set('bright', g.lookId === 'construct' || g.post.whiteout > 0.4, v => document.body.classList.toggle('bright', v));
    this.set('cine', g.cine, v => { document.body.classList.toggle('cine', v); this.dirty = true; });
    this.set('dev', dev.device, d => {
      // Thumbs take the lower corners, so gauges move up on touch screens.
      const t = d === 'touch'; (t ? $('tl') : $('bl')).append($('vitals')); (t ? $('tr') : $('br')).append($('combo'), ...(t ? [] : [$('keys')]), $('ammo')); this.dirty = true;
    });
    this.text('where', x.where || '');
    this.set('objective', u.objective, v => { const o = $('objective'); o.textContent = v; o.classList.remove('new'); void o.offsetWidth; o.classList.add('new'); });
    this.show('meter', u.meter); if (u.meter) { this.set('ml', u.meter.label, v => { $('meter').firstChild.textContent = v; }); this.bar($('meter'), 'm', u.meter.v); }
    this.show('timer', u.timer);
    if (u.timer) { const s = Math.ceil(u.timer.left); this.set('tm', u.timer.label + s, () => { const t = $('timer'); t.replaceChildren(...(u.timer.label ? [el('small', '', u.timer.label)] : []), `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); t.classList.toggle('low', s <= 5 && !/next|restart/i.test(u.timer.label)); }); }
    this.show('boss', u.boss?.actor);
    if (u.boss?.actor) { const a = u.boss.actor, v = Math.max(0, a.hp / a.maxHp); this.text('bossname', u.boss.name || a.name); this.blag = v > this.blag ? v : Math.max(v, this.blag - dt * 0.25); this.bar($('boss').querySelector('i'), 'bi', v); this.bar($('boss').querySelector('b'), 'bb', this.blag); }
    // score rolls up
    const sc = x.score ?? g.stats.score;
    if (sc !== this.shown) { if (sc < this.shown || this.instant) this.shown = sc; else { if (!this.rolling) this.bump('score'); this.shown = Math.min(sc, this.shown + Math.max(1, Math.ceil((sc - this.shown) * Math.min(1, dt * 8)))); } this.rolling = this.shown < sc; }
    this.text('score', this.shown.toLocaleString('en-US'));
    this.set('sd', sc, v => { this.root.dataset.score = v; });
    // vitals
    const vit = !!h && u.hud !== false && !g.cine; this.show('vitals', vit); this.set('armed', vit, v => this.root.classList.toggle('armed', v));
    this.set('hpd', h ? Math.round(h.hp * 100) : '', v => { this.root.dataset.hp = v; });
    if (vit) {
      const hp = Math.max(0, Math.min(1, h.hp));
      if (hp < (this.lastHp ?? 1)) this.lagT = 0.4; this.lastHp = hp; this.lagT -= dt;
      if (hp > this.lag) this.lag = hp; else if (this.lagT <= 0) this.lag = Math.max(hp, this.lag - dt * 0.8);
      this.bar($('hpbar'), 'hp', hp); this.bar($('hplag'), 'hl', this.lag);
      this.set('low', hp < 0.3, v => $('hpbar').closest('.gauge').classList.toggle('low', v));
      this.show('focusbox', h.focus != null); if (h.focus != null) { this.bar($('focusbar'), 'f', h.focus); this.set('fon', !!h.focusing, v => $('focusbox').classList.toggle('on', v)); }
    }
    const gun = vit && WEAPONS[h.weapon]?.kind === 'gun';
    this.show('ammo', gun); this.show('reticle', gun && h.reticle !== false && g.free);
    if (gun) { this.text('ammov', String(h.ammo)); this.text('ammor', Number.isFinite(h.reserve) ? '/ ' + h.reserve : ''); this.text('weapon', h.label || (WNAME[h.weapon] ?? h.weapon)); }
    const combo = vit && h.combo >= 3 ? h.combo : 0; this.show('combo', combo);
    if (combo && this.set('cb', combo, v => { $('combo').firstChild.textContent = v; })) this.bump('combo');
    // messages
    this.set('ban', u.banner, b => { $('banner').classList.toggle('on', !!b); if (b) { $('btitle').textContent = b.title; $('bsub').textContent = b.sub || ''; } });
    this.text('toast', u.toast?.text || '');
    this.text('hint', this.prefs.hints || !g.free ? fmt(u.hint || h?.hint || '', dev) : '');
    this.text('caption', this.prefs.captions ? u.caption || x.caption || '' : '');
    // Short recordings end before their subtitle can be read, so let it linger.
    let cur = u.sub && (this.prefs.subs || !x.voiced) ? u.sub : null;
    if (cur) { if (cur !== this.lastSub) { this.lastSub = cur; this.subT = 0; this.subMin = Math.max(T.subMinSec, cur.text.length / T.subReadCps); } this.subT += dt; }
    else if (this.lastSub && !this.instant && !g.skipping && g.state === 'play' && !u.choices && (this.subT += dt) < this.subMin + T.subLingerSec) cur = this.lastSub;
    else this.lastSub = null;
    const sub = cur; this.show('sub', sub); this.lingering = !!cur && cur !== u.sub; this.set('linger', this.lingering, () => {});
    this.set('subv', sub, s => { if (!s) return; const e = $('sub'); e.firstChild.textContent = s.id === 'narrator' ? '' : s.who; e.lastChild.textContent = s.text; e.className = s.radio ? 'radio' : s.id === 'narrator' ? 'narr' : ''; });
    // prompts
    const pr = !g.cine && u.prompt; this.show('prompt', pr);
    if (pr) this.set('pr', pr.action + pr.label + dev.device, () => { $('prompt').firstChild.textContent = dev.label(pr.action); $('prompt').lastChild.textContent = pr.label; });
    const q = u.qte; this.show('qte', q);
    if (q) {
      this.set('q', q.action + q.label + q.kind + dev.device, () => { const k = $('qte').querySelector('b'), t = dev.device === 'touch' ? (q.kind === 'hold' ? 'HOLD' : 'TAP') : dev.label(q.action); k.textContent = t; k.classList.toggle('long', t.length > 2); $('qte').lastElementChild.textContent = (q.kind === 'mash' ? (g.opts.autoMash ? 'Tap or hold · ' : 'Tap fast · ') : q.kind === 'hold' ? 'Hold · ' : '') + q.label; $('qte').setAttribute('aria-label', q.label || q.kind); });
      const v = q.kind === 'press' ? 1 - q.p : q.p; $('qtering').style.strokeDashoffset = 276.5 * (1 - Math.max(0, Math.min(1, v)));
    }
    if (u.choices !== this.choices) {
      this.choices = u.choices; const c = $('choices'); c.hidden = !u.choices; this.sel = 0; document.body.classList.toggle('choosing', !!u.choices); this.dirty = true;
      if (u.choices) { dev.unlock(); c.children[0].textContent = u.choices.prompt; c.children[1].replaceChildren(...u.choices.items.map((t, i) => { const b = el('button'); b.append(el('kbd', '', String(i + 1)), el('span', '', t)); b.onclick = () => { g.input.choice = i; }; return b; })); this.markSel(); }
    }
    if (u.choices) $('choices').children[2].style.transform = `scaleX(${u.choices.limit ? Math.max(0, 1 - u.choices.t / u.choices.limit) : 0})`;
    // skip
    const canSkip = g.cine && !g.skipping && !u.choices; this.show('skip', canSkip);
    if (canSkip) { this.set('sk', dev.device, d => { const k = $('skip').children[1]; k.hidden = d === 'touch'; k.textContent = d === 'pad' ? 'Y' : dev.label('skip'); $('skip').firstChild.textContent = 'Hold to skip'; });
      this.skipT = this.skipHeld || g.input.down.skip ? this.skipT + dt : 0; $('skip').style.setProperty('--v', Math.min(1, this.skipT / T.skipHoldSec)); if (this.skipT >= T.skipHoldSec) { g.skip(); this.skipT = 0; this.skipHeld = false; } }
    else this.skipT = 0;
    this.markers(g, x.peers);
    this.controls(g, h, gun);
    this.set('fit', `${dev.pads?.childElementCount}|${!!u.screen}|${!!u.activity}`, () => {});
    this.measure(g);
    this.overlay(g);
    // crew
    this.show('signal', x.charge != null); if (x.charge != null) { this.bar($('signal'), 'sg', x.charge); this.set('sgon', !!x.surge, v => { $('signal').classList.toggle('on', v); $('signal').firstChild.textContent = v ? 'Free Mind' : 'Signal'; }); }
    this.show('emote', x.crew?.length);
    this.set('crew', JSON.stringify(x.crew || []), () => $('crew').replaceChildren(...(x.crew || []).map(c => el('li', c.here ? 'here' : '', c.text))));
  }
  // Publish how much of each edge the HUD occupies (read by core/layout.js).
  measure(g) {
    if (!this.dirty && g.ui.frame && this.frameFor === g.ui) return;
    this.dirty = false; this.frameFor = g.ui;
    const w = innerWidth, h = innerHeight, shape = shapeOf(w, h), touch = this.dev.device === 'touch', body = document.body;
    body.classList.toggle('tall', shape === 'tall'); body.classList.toggle('short', shape === 'short');
    if (!this.sized) { this.sized = true; const c = getComputedStyle(this.probe); this.safe = { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 }; }
    const pad = shape !== 'wide' || w < 760 ? 12 : 22, R = id => $(id).getBoundingClientRect();
    const tl = R('tl'), tr = R('tr');
    if (shape === 'tall') body.style.setProperty('--corners', Math.round(Math.max(tl.bottom, tr.bottom, 60)) + 'px');
    const thumbs = touch && !g.cine;
    this.fit(g, w, h, shape, thumbs);
    const tc = R('tc'), bc = R('bc');
    const topEdge = Math.max(tc.height ? tc.bottom : 0, shape === 'tall' ? Math.max(tl.bottom, tr.bottom) : 0);
    const lowEdge = bc.height ? bc.top : h;
    const floor = h - this.safe.b - (thumbs && shape === 'tall' ? thumbH(h) : pad);
    g.ui.frame = { w, h, touch, safe: this.safe, scale: this.prefs.hud || 1, top: topEdge ? Math.max(0, topEdge - this.safe.t - pad + 8) : 0, bottom: lowEdge < floor ? floor - lowEdge + 8 : 0 };
  }
  // Put every part of the lower stack back where it belongs.
  home(only) {
    const bc = $('bc');
    for (const id of only ? [only] : [...this.up]) {
      if (!this.up.delete(id)) continue;
      bc.insertBefore($(id), STACK.slice(STACK.indexOf(id) + 1).map($).find(e => e.parentNode === bc) || null);
    }
  }
  // Keep the lower stack out of the middle of the screen on short viewports, such as a phone
  // browser with its toolbars showing: tighten it, rest it nearer the controls, then move parts up.
  fit(g, w, h, shape, thumbs) {
    const bc = $('bc'), tc = $('tc'), u = g.ui, Z = clearZone(w, h, thumbs), cls = this.root.classList;
    const live = id => { const e = $(id); return !e.hidden && (id === 'qte' || id === 'prompt' || id === 'choices' || id === 'sub' || !!e.textContent); };
    const over = () => { const r = bc.getBoundingClientRect(); return r.height > 0 && r.top < Z.b - 4; };
    const room = h - this.safe.b - thumbH(h) - Z.b, ledge = thumbs && shape === 'tall' && !u.choices;
    const painted = !!(u.screen || (u.activity && (u.activity.draw || u.activity.bars || u.activity.text || u.activity.cursor)));
    const mode = `${w}x${h}${thumbs}${!!g.cine}${!!u.choices}`;
    if (mode !== this.fitMode) { this.fitMode = mode; this.home(); }
    const fitsUp = () => tc.getBoundingClientRect().bottom <= Z.y + 4;
    for (const id of this.up) if (!live(id)) this.home(id);
    for (const id of ['caption', 'sub', 'hint']) $(id).classList.remove('shed');
    cls.remove('tight'); bc.style.removeProperty('--ledge');
    // Painters may use the strip kept for the thumbs, so stay above it while one is active.
    const near = ledge && !painted ? Math.min(thumbH(h), Math.max(this.dev.padTop || 0, this.c.still ? 0 : 170) + (this.dev.padTop || !this.c.still ? 10 : 40)) : 0;
    const lower = () => { if (near) bc.style.setProperty('--ledge', near + 'px'); };
    if (ledge && room < 120) { cls.add('tight'); lower(); }
    if (this.up.size && !fitsUp()) this.home();
    if (!over()) return;
    lower(); if (!over()) return;
    cls.add('tight'); if (!over()) return;
    const lift = id => {
      if (!live(id) || this.up.has(id) || (id === 'qte' && this.qa)) return false;
      this.up.add(id); this.spill.insertBefore($(id), STACK.slice(STACK.indexOf(id) + 1).filter(k => this.up.has(k)).map($)[0] || null);
      if (fitsUp()) return true;
      this.home(id); return false;
    };
    // A subtitle that has outlived its line gives way first.
    if (this.lingering && live('sub')) { $('sub').classList.add('shed'); if (!over()) return; $('sub').classList.remove('shed'); }
    for (const id of SPILL) if (lift(id) && !over()) return;
    for (const id of ['caption', ...(this.lingering || u.sub?.bark ? ['sub'] : []), ...(live('qte') || live('sub') ? ['hint'] : [])]) {
      if (!live(id)) continue; $(id).classList.add('shed');
      if (!over()) return;
      for (const k of SPILL) if (!$(k).classList.contains('shed') && lift(k) && !over()) return;
    }
    for (const id of ['caption', 'sub', 'hint']) $(id).classList.remove('shed');
  }
  // Markers are icons only. The main target's distance reads under the objective.
  markers(g, peers = []) {
    const u = g.ui, list = [];
    if (!g.cine) { if (u.marker) list.push(u.marker); for (const m of u.markers || []) list.push(m); for (const p of peers) if (!list.some(m => m.target === p.target)) list.push(p); }
    while (this.marks.length < list.length) { const m = el('div', 'mk'); $('markers').append(m); this.marks.push(m); }
    const W = innerWidth, H = innerHeight, cam = this.V.camera;
    const far = p => (g.player ? Math.round(Math.hypot(p[0] - g.player.pos[0], p[2] - g.player.pos[2])) : 0);
    // One marker is named at the edge: the main target, a crewmate in need, or whichever is nearest the centre.
    let main = g.cine ? null : u.marker || (u.markers || []).find(m => m.target?.remote), best = Infinity;
    if (!g.cine && !main) for (const m of u.markers || []) {
      if (!m.label) continue; const p = g.where(m.target).pos, v = this.v3.set(p[0], p[1] + 1.2, p[2]).project(cam), k = (v.z > 1 ? 10 : 0) + Math.hypot(v.x, v.y);
      if (k < best) { best = k; main = m; }
    }
    let info = '';
    if (main) { const d = far(g.where(main.target).pos); info = [main.label, d > 3 ? d + ' m' : ''].filter(Boolean).join(' · '); }
    this.text('markinfo', info);
    this.marks.forEach((m, i) => {
      const d = list[i]; m.hidden = !d; if (!d) return;
      const w = g.where(d.target), p = w.pos, up = w.actor ? w.actor.height + 0.35 : d.up ?? 1.2;
      const v = this.v3.set(p[0], p[1] + up, p[2]).project(cam); let sx = v.x, sy = v.y; const behind = v.z > 1;
      if (behind) { sx = -sx; sy = -1; }
      const edge = behind || Math.abs(sx) > 0.94 || Math.abs(sy) > 0.88;
      if (d.peer && edge) { m.hidden = true; return; }
      if (edge) { const k = 1 / Math.max(Math.abs(sx) / 0.94, Math.abs(sy) / 0.88, 1e-3); sx *= k; sy *= k; }
      m.style.transform = `translate(${((sx * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - sy * 0.5) * H).toFixed(1)}px)`;
      const cls = 'mk' + (d.peer ? ' peer' : d.target?.remote ? ' help' : d === main && !u.marker ? ' pick' : '') + (edge ? ' edge' : ''); if (m.className !== cls) m.className = cls;
    });
  }
  controls(g, h, gun) {
    const dev = this.dev, u = g.ui, fight = !!h && g.free;
    let list = [];
    if (u.touch) list = [...u.touch];
    else if (h?.touch && fight) list = [...h.touch];
    else if (g.free) {
      if (fight) { list.push('attack'); if (!gun && g.can('melee')) list.push('heavy'); if (g.can('dodge')) list.push('dodge'); if (g.can('counter') && !gun) list.push('counter'); if (gun) list.push('reload'); if (g.can('focus')) list.push('focus'); if (g.can('finisher') || g.can('stopbullets')) list.push('special'); list.push('jump'); }
      else { list.push(u.prompt ? u.prompt.action : 'jump'); if (u.prompt) list.push('jump'); if (g.player?.mode === 'fly') list.push('dodge'); }
    } else if (u.activity) list = ['attack', 'interact', 'jump'];
    if (u.prompt && !list.includes(u.prompt.action)) list.unshift(u.prompt.action);
    if (g.cine) list = [];
    this.set('still', !g.free && !u.activity, v => document.body.classList.toggle('still', v));
    if (dev.device === 'touch') { dev.fireLabel = gun ? 'Fire' : u.activity && g.ctrl === 'none' ? 'Act' : ''; dev.setPads([...new Set(list)], u.prompt?.action); }
    const keys = this.prefs.hints && dev.device !== 'touch' && (fight || u.touch) && !g.cine ? list.filter(a => a !== 'jump' || u.touch).slice(0, 6) : [];
    this.set('keys', keys.join() + dev.device + gun + (u.labels ? JSON.stringify(u.labels) : ''), () => $('keys').replaceChildren(...keys.map(a => { const d = el('div'); d.append(u.labels?.[a] ? u.labels[a] + ' ' : a === 'attack' ? (gun ? 'Fire ' : u.activity ? 'Act ' : 'Strike ') : ({ heavy: 'Heavy ', dodge: 'Dodge ', counter: 'Counter ', focus: 'Bullet time ', special: 'Special ', reload: 'Reload ', interact: 'Use ', jump: 'Jump ', crouch: 'Crouch ', sprint: 'Sprint ', swap: 'Swap ', aim: 'Aim ', lock: 'Lock on ' }[a] || a + ' '), el('kbd', '', dev.label(a))); return d; })));
  }
  overlay(g) {
    const u = g.ui, s = u.screen, paint = s && (this.V.set?.screens?.[s.kind] || s.paint || SCREENS[s.kind]), a = u.activity, act = a && (a.draw || a.bars || a.text || a.cursor);
    if (!paint && !act && !this.painted) return;
    const o = this.ov, k = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight;
    if (o.width !== Math.round(W * k) || o.height !== Math.round(H * k)) { o.width = Math.round(W * k); o.height = Math.round(H * k); }
    const c = o.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, o.width, o.height); c.setTransform(k, 0, 0, k, 0, 0);
    this.painted = !!(paint || act);
    try { if (paint) { c.save(); paint(c, W, H, s, g); c.restore(); } if (act) { c.save(); (a.draw || drawActivity)(c, W, H, a, g); c.restore(); } } catch (e) { c.restore(); if (!this.warned) { this.warned = true; console.warn(e); } }
  }
  clearOverlay() { if (this.painted) { const c = this.ov.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.ov.width, this.ov.height); this.painted = false; } $('bars').style.setProperty('--lb', 0); document.body.classList.remove('cine', 'choosing'); }
}
// "{attack}" in a hint becomes the bound key.
const fmt = (s, dev) => (s && s.includes('{') ? s.replace(/\{(\w+)\}/g, (m, a) => dev.label(a) || m) : s);
