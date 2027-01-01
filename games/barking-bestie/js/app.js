// Screen flow, HUD, input and the glue between simulation, stage, sound and pack.
import * as C from './content.js';
import { T, F, E } from './tuning.js';
import { Game } from './combat.js';
import { freshState, ITEMS, FEAT, B } from './sim.js';
import { bossInfo } from './bosses.js';
import { $, Pane, delegate, paint, esc } from './ui.js';
import { PANELS, GROUPS, COLORS, oddsTag, helpHtml } from './panels.js';
import { icon } from './icons.js';
import { fmt, mult, dur, clamp } from './util.js';
import { encode, decode, pack, validRank } from './save.js';
import { cue, musicFor } from './cues.js';
import { sceneDef } from './scenes.js';

export const KEYS = { bark: 'Space', dodge: 'KeyF', frenzy: 'KeyR', fight: 'KeyB', howl: 'KeyH', s0: 'Digit1', s1: 'Digit2', s2: 'Digit3', s3: 'Digit4', s4: 'Digit5', s5: 'Digit6', s6: 'Digit7', s7: 'Digit8', prev: 'KeyQ', next: 'KeyE', alloc: 'KeyA', mute: 'KeyM' };
const KEY_LABEL = { bark: 'Bark', dodge: 'Dodge', frenzy: 'Frenzy', fight: 'Fight next boss', howl: 'Pack howl', prev: 'Previous tab', next: 'Next tab', alloc: 'Change allocation size', mute: 'Mute', ...Object.fromEntries(C.SKILLS.map((s, i) => ['s' + i, s.name])) };
const STEPS = [[0.1, '10%'], [0.25, '25%'], [0.5, '50%'], [1, 'Max']];
const SKILL_COL = ['#ffb86a', '#6ac8ff', '#ff7a6a', '#7aff9a', '#ffd86a', '#ff8a4a', '#ffe14a', '#ff8ad8'];
// Some virtual keyboards and automation send no `code`.
const codeOf = e => { if (e.code) return e.code; const k = e.keyCode; return k === 32 ? 'Space' : k === 27 ? 'Escape' : k === 13 ? 'Enter' : k === 16 ? 'ShiftLeft' : k >= 65 && k <= 90 ? 'Key' + String.fromCharCode(k) : k >= 48 && k <= 57 ? 'Digit' + (k - 48) : e.key || ''; };
const fname = id => (id === 'log' ? 'Scrapbook' : C.FEATURES[FEAT[id]].name);

export class App {
  constructor({ view, sound, prefs, savePrefs, progress, session, store, opts = {} }) {
    Object.assign(this, { view, sound, prefs, savePrefs, progress, session, store, opts });
    this.screen = ''; this.tab = 'train'; this.pick = -1; this.buyN = 1; this.stepI = 2; this.log = []; this.fresh = new Set();
    this.pane = new Pane($('#panel')); this.quick = new Pane($('#quick')); this.allocP = new Pane($('#allocBar')); this.modalP = new Pane($('#mBody'));
    this.uiT = 0; this.saveT = 0; this.acc = 0; this.speed = opts.speed || 1; this.breed = 0; this.holds = new Map();
    delegate($('#console'), el => (el.closest('#allocBar') ? this.allocP : this.pane), (r, el) => this.after(r, el));
    delegate($('#quick'), () => this.quick, (r, el) => this.after(r, el));
    delegate($('#mBody'), () => this.modalP, (r, el) => this.after(r, el));
    this.wire();
    this.applyPrefs();
  }
  crew() { return this.session.crew; }
  get hasSave() { return !!this.progress.data?.code; }

  // ------------------------------------------------------------ setup
  wire() {
    $('#menuBtn').innerHTML = icon('menu');
    $('#menuBtn').onclick = () => this.openMenu();
    $('#muteBtn').onclick = () => this.setMute(!this.prefs.muted);
    $('#netBtn').onclick = () => this.open('pack');
    $('#continueBtn').onclick = () => this.continueGame();
    $('#newBtn').onclick = () => { if (this.hasSave) this.confirm('Start over?', 'A new bestie replaces the one you have now. Export a save code from the menu first if you want to keep them.', 'Start over', () => this.toPicker()); else this.toPicker(); };
    $('#howBtn').onclick = () => this.modal('How to play', () => helpHtml(this));
    $('#setBtn').onclick = () => this.openSettings();
    $('#pickBack').onclick = () => this.toTitle();
    $('#startBtn').onclick = () => this.newGame(this.breed);
    $('#mClose').onclick = () => this.closeModal();
    $('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') this.closeModal(); });
    $('#raidCall').onclick = () => { this.crew()?.joinRaid(); this.pump(); };
    $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) this.open(b.dataset.tab); });
    $('#tabs').addEventListener('wheel', e => { const t = $('#tabs'); if (t.scrollWidth > t.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { t.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

    // stage: tap a cat to bark, hold to keep barking, tap your dog to pet
    const st = $('#stage');
    st.addEventListener('pointerdown', e => {
      if (this.screen !== 'play' || e.target.closest('button')) return;
      e.preventDefault(); const r = st.getBoundingClientRect(), [wx, wy] = this.view.toWorld(e.clientX - r.left, e.clientY - r.top);
      if (Math.abs(wx - this.view.dogX) < 110 && wy > this.view.groundY - 260 && wy < this.view.groundY + 20) { this.g.pet(); this.pump(); return; }
      try { st.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      this.holdStart('bark', e.pointerId);
    });
    const mv = $('#moves');
    mv.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-m]'); if (!b) return; e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      b.classList.add('down'); this.holdStart(b.dataset.m, e.pointerId, b);
    });
    mv.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b && e.detail === 0) this.act(b.dataset.m); }); // keyboard activation
    const up = e => this.holdEnd(e.pointerId);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) { addEventListener(ev, up); }
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.dropInput());
    addEventListener('pointerdown', () => { this.tabbing = false; }, true);
  }
  holdStart(a, id, el) { this.holds.set(id, { a, el, t: 0 }); this.act(a); }
  holdEnd(id) { const h = this.holds.get(id); if (!h) return; h.el?.classList.remove('down'); this.holds.delete(id); }
  dropInput() { for (const id of [...this.holds.keys()]) this.holdEnd(id); if (this.g) this.g.a.buf = -1; }

  keyFor(a) { return this.prefs.keys[a] || KEYS[a]; }
  keyName(a) { const k = this.keyFor(a); return k.replace(/^Key|^Digit/, '').replace('Arrow', '').replace('Left', '').replace('Right', ' R') || k; }
  key(e, down) {
    const code = codeOf(e);
    if (this.binding) { if (down) { e.preventDefault(); if (code && code !== 'Escape' && code !== 'Tab') this.bind(this.binding, code); this.binding = null; this.openSettings(true); } return; }
    if (!down) { this.holdEnd('k' + code); return; }
    if (code === 'Tab') { this.tabbing = true; return; }
    const tag = e.target?.tagName;
    if (code === 'Escape') { if (this.modalOpen) this.closeModal(); else if (this.screen === 'play') this.openMenu(); else if (this.screen === 'pick') this.toTitle(); return; }
    if ((tag === 'INPUT' && e.target.type !== 'checkbox') || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('#labs-panel[open]')) return;
    const a = Object.keys(KEYS).find(k => this.keyFor(k) === code) || ({ ShiftLeft: 'dodge', ShiftRight: 'dodge' })[code];
    if (!a) return;
    if (a === 'mute') { if (!e.repeat) this.setMute(!this.prefs.muted); return; }
    if (this.screen !== 'play' || this.modalOpen) return;
    // Only a button reached with Tab keeps Space; a clicked one must not swallow barks.
    if ((code === 'Space' || code === 'Enter') && tag === 'BUTTON' && this.tabbing && !e.target.closest('#moves')) return;
    e.preventDefault(); if (e.repeat) return;
    if (tag === 'BUTTON') e.target.blur();
    this.holdStart(a, 'k' + code);
  }
  bind(a, code) {
    const other = Object.keys(KEYS).find(k => k !== a && this.keyFor(k) === code);
    if (other) { this.prefs.keys[other] = this.keyFor(a); this.toast(`${KEY_LABEL[other]} moved to ${this.keyName(other)}.`, 'warn', 'Keys swapped'); }
    this.prefs.keys[a] = code; this.savePrefs(); this.applyPrefs(); if (this.g && this.screen === 'play') this.buildMoves();
  }
  act(a) {
    const g = this.g; if (!g || this.screen !== 'play') return;
    let ok = true;
    switch (a) {
      case 'bark': ok = g.bark(); this.did('bark'); break;
      case 'dodge': ok = g.dodge(); break;
      case 'frenzy': ok = g.frenzy(); break;
      case 'fight': if (g.a.mode === 'boss') g.leave(); else ok = g.fightBoss(true); break;
      case 'howl': ok = this.crew()?.howl(); if (!ok) this.sound.play('deny', 0.4); break;
      case 'prev': case 'next': { const t = this.tabList(), i = t.indexOf(this.tab); this.open(t[(i + (a === 'next' ? 1 : t.length - 1)) % t.length]); return; }
      case 'alloc': this.stepI = (this.stepI + 1) % STEPS.length; this.sound.play('ui'); this.toast(`Allocating ${STEPS[this.stepI][1]} per press`); break;
      default: if (a[0] === 's') ok = g.press(+a.slice(1));
    }
    const b = this.mv?.[a]; if (b && a !== 'bark') { const c = ok ? 'fire' : 'no'; b.classList.remove('fire', 'no'); void b.offsetWidth; b.classList.add(c); }
    this.pump(); this.refresh(true);
  }
  after(r, el) {
    if (r === false) { this.sound.play('deny', 0.5); el.classList.remove('no'); el.animate?.([{ translate: '-3px' }, { translate: '3px' }, { translate: '0' }], 160); }
    else if (el.closest('.trk')) { this.sound.play('alloc', 0.8, { vary: 0.05 }); this.did('alloc'); }
    else if (!this.g?.ev.length) this.sound.play('ui', 0.8);
    if (this.g) { if (this.g.dirty) this.g.calc(); this.pump(); }
    this.refresh(true);
  }

  // ------------------------------------------------------------ prefs
  applyPrefs() {
    const p = this.prefs, o = this.view.o;
    o.shake = p.shake; o.flash = p.flash; o.motion = p.calm ? 0 : 1; o.numbers = p.numbers; o.text = p.large ? 1.15 : 1;
    document.body.classList.toggle('large', !!p.large); document.body.classList.toggle('calm', !!p.calm);
    $('#muteBtn').innerHTML = icon(p.muted ? 'mute' : 'sound'); $('#muteBtn').setAttribute('aria-label', p.muted ? 'Unmute' : 'Mute');
    this.view.dodgeKey = this.touch ? '' : this.keyName('dodge');
    this.sound.mix?.();
  }
  get touch() { return matchMedia('(pointer: coarse)').matches; }
  setMute(m) { this.prefs.muted = m; this.savePrefs(); this.applyPrefs(); }
  setLive(v) { this.prefs.live = v; this.savePrefs(); this.session.setOnline(v && !this.opts.offline); }

  // ------------------------------------------------------------ flow
  setScreen(s) {
    this.screen = s; document.body.dataset.screen = s;
    const play = s === 'play';
    for (const id of ['top', 'deck', 'under', 'console']) $('#' + id).hidden = !play;
    $('#title').hidden = play; $('#titleMain').hidden = s !== 'title'; $('#picker').hidden = s !== 'pick';
    if (!play) { $('#hint').hidden = true; this.hintId = ''; $('#raidCall').hidden = true; $('#caption').hidden = true; }
    this.layout();
  }
  layout() {
    const r = $('#stage').getBoundingClientRect(); if (!r.width) return;
    const dpr = this.opts.capture ? 1 : Math.min(devicePixelRatio || 1, this.view.q < 1 ? 1.25 : 2);
    this.view.resize(r.width, r.height, dpr);
    if (this.screen !== 'play') this.heroRoom = $('.tbox').getBoundingClientRect().top;
  }
  attract(breed = 0) {
    if (!this.demo) { this.demo = new Game(freshState(0), 4); this.demo.s.zone = 6; this.demo.quiet = true; }
    this.g = this.demo; const v = this.view;
    if (!v.hero || v.g !== this.g) { v.bind(this.g, null); v.hero = { breed, hop: 0, dx: 900, cx: 1300 }; }
    v.hero.breed = breed; v.noBanner = true; v.o.hud = false;
  }
  toTitle() {
    this.dropInput(); this.closeModal(true);
    if (this.screen === 'play') { this.save(); this.session.stop(); this.progress.menu(); }
    this.bot = null; this.setScreen('title'); this.attract(this.hasSave ? (decode(this.progress.data.code)?.breed ?? 0) : this.breed);
    const has = this.hasSave, d = this.progress.data;
    $('#continueBtn').hidden = !has; if (has) $('#continueBtn').innerHTML = `Continue<small>Boss ${d.best} · ${d.pups} re-pup${d.pups === 1 ? '' : 's'} · ${dur(d.secs)}</small>`;
    $('#newBtn').textContent = has ? 'New bestie' : 'Unleash'; $('#newBtn').className = has ? '' : 'big primary';
    this.sound.music('title'); this.sound.prepare?.('chase');
    this.dataset();
  }
  toPicker() {
    this.setScreen('pick'); this.sound.play('tab');
    const box = $('#breeds');
    box.innerHTML = C.BREEDS.map((b, i) => `<button data-breed="${i}" aria-label="${b.name}"><canvas width="128" height="128"></canvas>${b.name}</button>`).join('');
    box.querySelectorAll('button').forEach((b, i) => { paint(b.firstChild, { kind: 'dog', look: i }); b.onclick = () => { this.choose(i); this.sound.play('bark', 0.6, { rate: [1, 1.2, 0.95, 1.1, 1.25, 1, 1.3, 0.85][i] }); }; });
    this.choose(this.breed);
  }
  choose(i) {
    this.breed = i; const b = C.BREEDS[i];
    $('#breeds').querySelectorAll('button').forEach((el, j) => { el.classList.toggle('on', i === j); el.setAttribute('aria-pressed', i === j); });
    $('#breedInfo').innerHTML = `<b>${b.name}: ${b.perk}</b><i>“${b.quip}”</i>`;
    const changed = this.view.hero?.breed !== i; this.attract(i); if (changed) this.view.hero.hop = 1;
  }
  newGame(breed) { const g = new Game(freshState(breed), this.opts.seed ?? Date.now() % 1e9); this.begin(g); this.view.banner('Port Sirocco, 1982', 'Hell breaks loose', 'Train up, then bonk your first demon.', { col: '#ff7ad0', life: 3.4, big: true }); this.view.noBanner = false; this.save(); }
  continueGame() {
    const s = decode(this.progress.data.code); if (!s) { this.toast('That save could not be read.', 'bad'); return; }
    const g = new Game(s, this.opts.seed ?? Date.now() % 1e9); this.begin(g);
    const away = (Date.now() - s.savedAt) / 1000; if (s.savedAt && away > T.offlineMinSec) this.welcome(g.catchUp(away));
  }
  begin(g) {
    this.g = g; this.demo = null; this.log = []; this.fresh.clear(); this.pick = -1; this.tab = 'train'; this.pkey = null; this.qkey = null; this.tkey = null; this.rkey = null; this.acc = 0; this.saveT = 0; this.lastBoss = g.s.boss; this.stuck = 0; this.lifeBest = 0; this.hintId = '';
    this.setScreen('play');
    Object.assign(this.view, { hero: null, noBanner: false, noLoc: false, forceRun: null, camLock: null, spread: 0, forceSet: undefined }); this.view.o.hud = true; this.applyPrefs();
    this.arm();
    this.session.start(g, this.prefs.live && !this.opts.offline, this.opts.seed);
    this.view.bind(g, () => this.crew());
    this.buildMoves(); this.refresh(true); this.layout();
    this.sound.prepare?.('boss'); this.sound.prepare?.('frenzy');
  }
  welcome(r) {
    if (!r) return; this.g.ev.length = 0;
    const rows = [['Kibble', r.kibble], ['Treats', r.treats], ['Cats bonked', r.kills], ['Gear drops', r.drops], ['Training levels', r.levels], ['Bosses beaten', r.bosses]].filter(x => x[1] >= 1);
    this.modal('Welcome back!', u => `<p>You were away for <b>${dur(r.sec)}</b>. Your bestie kept busy${r.sec >= T.offlineCapSec ? ' (for the first three days)' : ''}.</p>${rows.length ? `<table class="t">${rows.map(([k, v]) => `<tr><td>${k}</td><td class="gc">+${fmt(v)}</td></tr>`).join('')}</table>` : '<p>Mostly napping. Assign some Zoomies before you leave next time.</p>'}<div class="row" style="margin-top:16px">${u.btn('Good dog!', () => { this.closeModal(); this.g.pet(); }, { cls: 'big primary', dom: 'welcomeOk' })}</div>`);
  }

  // ------------------------------------------------------------ saving
  save() {
    if (!this.g || this.screen !== 'play' || this.opts.nosave) return;
    this.saveT = 0; this.g.s.savedAt = Date.now(); this.g.s.time = Math.max(1, this.g.s.time);
    const d = pack(this.g.s); this.progress.checkpoint(d);
    const now = Date.now();
    if (this.store && (!this.backupAt || now - this.backupAt > 600000) && this.g.s.best > 0) { if (this.backupAt || !this.store.get('backup')) this.store.set('backup', d.code); this.backupAt = now; }
  }

  // ------------------------------------------------------------ frame
  frame(dt) {
    const g = this.g; if (!g) return;
    if (this.screen === 'play') {
      for (const h of this.holds.values()) { h.t += dt; if (h.a === 'bark' && h.t * 1000 >= T.barkHoldRepeatMs) { h.t = 0; if (g.a.foe) g.bark(); } }
      const scale = this.speed > 1 ? 1 : this.view.timeScale(dt), sdt = dt * scale;
      this.tick(sdt * this.speed);
      this.session.step(dt);
      this.pump();
      this.view.update(sdt, dt);
      this.uiT -= dt; if (this.uiT <= 0) { this.uiT = F.uiRefreshSec; this.refresh(); this.coach(F.uiRefreshSec * this.speed); }
      this.drawMoves();
      this.saveT += dt; if (this.saveT > T.autosaveSec || (this.wantSave && this.saveT > T.eventSaveGapSec)) { this.wantSave = false; this.save(); }
      this.sound.music(musicFor(g, sceneDef(this.view.scene).music));
    } else {
      const v = this.view, H = v.hero, wide = v.w > 820 || (v.w >= 600 && v.h <= 520);
      H.hop = Math.max(0, H.hop - dt * 2.5);
      const sc = v.baseScale(), half = v.w / sc / 2, vh = v.h / sc;
      if (wide) {
        H.k = Math.min(0.95, half / 900, vh / 800); H.dx = 800 + half * 0.22; H.cx = 800 + half * 0.66; H.lift = 20;
        v.camLock = { x: 800, y: 900, z: 1, snap: 1 };
      } else {
        // Stand them just above the menu.
        if ((this.roomT = (this.roomT || 0) - dt) <= 0) { this.roomT = 0.5; this.heroRoom = $('.tbox').getBoundingClientRect().top; }
        const room = clamp((this.heroRoom ?? v.h * 0.45) / sc, 260, vh * 0.8);
        H.k = Math.min(0.62, room / 600, half / 330); H.dx = 800 - half * 0.36; H.cx = 800 + half * 0.5; H.lift = 770 - (450 - vh / 2 + room) + 40;
        v.camLock = { x: 800, y: 450, z: 1, snap: 1 };
      }
      v.update(dt, dt);
    }
    this.view.draw();
  }
  tick(dt) {
    this.acc += dt; let n = 0; const h = this.speed > 4 ? 0.1 : T.simStepSec;
    while (this.acc >= h - 1e-9 && n < 400) { this.bot?.tick(h); this.g.step(h); this.acc -= h; n++; if (this.g.ev.length > 150) this.pump(); }
    if (n >= 400) this.acc = 0;
  }
  pump() {
    const g = this.g; if (!g || !g.ev.length) return;
    const evs = g.ev.splice(0), many = evs.length > 40;
    for (const e of evs) {
      this.crew()?.onGame(e);
      if (many && ['hit', 'hurt', 'kibble', 'kill', 'spawn', 'skillUse', 'loot'].includes(e.type) && !(e.type === 'kill' && e.kind !== 'mob')) { if (e.type === 'loot' && e.isNew) this.note(e); continue; }
      this.view.on(e);
      const c = this.sound.event(e, g) ?? cue(e, g);
      if (c?.[2]?.cap && this.prefs.captions) this.caption(c[2].cap);
      this.note(e);
    }
  }
  addLog(text, kind = '') { this.log.unshift({ text, kind }); if (this.log.length > 30) this.log.pop(); this.logDirty = true; }
  note(e) {
    const g = this.g, buzz = ms => { if (this.prefs.haptics && navigator.vibrate && this.touch) try { navigator.vibrate(ms); } catch { /* no */ } };
    switch (e.type) {
      case 'bossDown': this.lifeBest = e.n; this.stuck = 0; this.wantSave = true; if (e.first || !g.a.chain) this.addLog(`Beat #${e.n} ${e.name}${e.treats ? ` · +${fmt(e.treats)} Treats` : ''}`, 'good'); if (e.first) buzz(30); break;
      case 'nuke': this.lifeBest = e.to; this.stuck = 0; this.wantSave = true; this.addLog(`Zoomed through ${e.n} bosses to #${e.to}`, 'good'); break;
      case 'unlock': this.fresh.add(e.id); this.addLog(`Unlocked ${e.name}`, 'new'); this.toast(`${e.name} is now open.`, 'new', 'Unlocked'); this.wantSave = true; break;
      case 'skill': this.buildMoves(); this.addLog(`Learned ${e.name}`, 'new'); this.toast(`${C.SKILLS[e.i].desc}`, 'new', `New skill: ${e.name}`); break;
      case 'loot': if (e.isNew) { this.addLog(`Found ${ITEMS[e.id].name}`, 'loot'); this.wantSave = true; } else if (!e.dupe && e.up >= 5) this.addLog(`${ITEMS[e.id].name} +${e.up} → Lv ${e.lv}`, 'loot'); break;
      case 'itemMax': this.addLog(`${ITEMS[e.id].name} reached Lv 100`, 'loot'); break;
      case 'mastered': this.addLog(`Mastered ${e.name}!`, 'loot'); this.wantSave = true; break;
      case 'ach': this.toast(e.name, '', 'Deed unlocked'); this.addLog(`Deed: ${e.name}`, 'loot'); break;
      case 'rebirth': this.addLog(`Re-pupped with WOOF ${mult(e.woof)}`, 'new'); this.stuck = 0; this.lifeBest = 0; this.wantSave = true; if (!this.opts.nosave) { if (!this.ending) this.arm(); this.save(); } buzz([40, 40, 80]); break;
      case 'fiendDown': this.addLog(`Slew ${e.name} · +${fmt(e.treats)} Treats`, 'good'); this.wantSave = true; buzz([60, 40, 120]); break;
      case 'fiendReady': if (!g.s.auto.fiend) this.addLog(`${C.FIENDS[e.i].name} is back`, 'raid'); break;
      case 'ko': this.addLog(`Knocked out by ${e.name}`, 'bad'); buzz(120); break;
      case 'retreat': this.toast(`Too rough. Falling back to ${C.ZONES[e.z].name}.`, 'bad', 'Tactical retreat'); break;
      case 'hurt': if (e.heavy) buzz(60); break;
      case 'dodge': this.did('dodge'); if (e.perfect) buzz(25); break;
      case 'frenzy': buzz(80); break;
      case 'surprise': this.addLog(`Lucky find! +${fmt(e.v)} kibble`, 'loot'); break;
      case 'hole': this.addLog(`The Hole gave: ${e.text}`, 'loot'); break;
      case 'chalDone': this.toast(e.reward, 'good', `Challenge complete: ${e.name}`); this.wantSave = true; break;
      case 'chalFail': this.toast('Time ran out. The challenge is over.', 'bad', e.name); break;
      case 'troll': this.toast(e.text, 'bad', 'Gremlin!'); break;
      case 'floor': this.addLog(`Reached Cat Tree floor ${e.f}`, 'good'); break;
      case 'quest': this.addLog(`Fetch complete · +${e.q} points`, 'good'); break;
      case 'wish': this.toast(e.name, 'good', 'Wish granted'); break;
      case 'ascend': this.toast(`The tag hums with power. Ascension ${e.n}.`, '', 'The Lost Dog Tag ascends'); break;
      case 'raidStart': this.addLog(`Rift Raid: ${e.name}`, 'raid'); break;
      case 'raidReward': this.addLog(`${e.won ? 'Raid won' : 'Raid lost'} · +${fmt(e.treats)} Treats`, e.won ? 'good' : 'bad'); this.wantSave = true; break;
      case 'gift': this.toast(`${e.who} tossed you a bone! +25% Zoomies & Mojo for a minute.`, 'raid', 'Special delivery'); break;
      case 'liveOn': this.toast(`${e.n} live player${e.n > 1 ? 's are' : ' is'} hunting with you.`, 'good', 'Pack found'); break;
      case 'peerNews': if (this.crew()?.live) this.toast(e.text, 'raid'); break;
    }
  }
  toast(text, kind = '', title = '') {
    if (this.opts.capture && !this.opts.toasts) return;
    const box = $('#toasts'), col = { bad: 'var(--hot)', good: 'var(--green)', new: 'var(--cyan)', raid: 'var(--m)', warn: 'var(--orange)' }[kind];
    while (box.children.length >= (innerWidth < 820 ? 2 : 4)) box.firstChild.remove();
    const d = document.createElement('div'); d.className = 'toast'; if (col) d.style.setProperty('--c', col);
    if (title) { const b = document.createElement('b'); b.textContent = title; d.append(b); } d.append(text); box.append(d);
    setTimeout(() => d.classList.add('out'), F.toastSec * 1000); setTimeout(() => d.remove(), F.toastSec * 1000 + 350);
  }
  caption(t) { const c = $('#caption'); c.textContent = t; c.hidden = false; clearTimeout(this.capT); this.capT = setTimeout(() => { c.hidden = true; }, 1800); }

  // ------------------------------------------------------------ coaching
  did(k) { const bit = { alloc: 1, bark: 2, dodge: 4 }[k]; if (bit && this.g) this.g.s.seen |= bit; }
  coach(dt) {
    const g = this.g, s = g.s, a = g.a, el = $('#hint'); this.stuck += dt;
    let h = null; const K = k => (this.touch ? '' : ` <kbd>${esc(this.keyName(k))}</kbd>`);
    if (this.prefs.hints && !this.bot) {
      const idleZ = s.res[0] > g.st.cap[0] * 0.5;
      if (!(s.seen & 1) && g.used(0) === 0 && s.n.rebirths === 0) h = ['alloc', `<b>Welcome, bestie.</b> Press <b>+</b> on a training track${this.tab === 'train' ? '' : ' in Training'} to put your Zoomies to work.`];
      else if (s.best < 2 && !s.n.rebirths && g.used(0) > 0 && s.res[0] >= 100 && (!s.alloc[B.train[0]] || !s.alloc[B.train[1]]) && g.used(0) === s.alloc[B.train[0]] + s.alloc[B.train[1]]) h = ['both', `Nice. Now put some Zoomies into <b>${s.alloc[B.train[0]] ? 'Grit' : 'Bite'}</b> too.`];
      else if (s.best < 2 && g.used(0) > 0 && !(s.seen & 2) && s.lv[B.train[0]] + s.lv[B.train[1]] < 150) h = ['bark', `Training runs by itself. <b>${this.touch ? 'Tap' : 'Click'} the cat</b>${K('bark')} to bark at it meanwhile.`];
      else if (s.best === 0 && a.mode !== 'boss' && g.bossOdds() > 1.2) h = ['fight', `You’re strong enough. <b>Fight</b>${K('fight')} your first boss!`];
      else if (s.best >= 1 && s.best < 2 && a.mode !== 'boss') h = ['fight2', g.bossOdds() > 1.2 ? '<b>One more boss</b> and the Hunt begins.' : 'Keep training. Spread Zoomies over <b>both</b> Bite and Grit.'];
      else if (a.foe?.wind > 0 && !(s.seen & 4) && s.n.dodges === 0) h = ['dodge', `<b>Heavy attack!</b> Hit <b>Dodge</b>${K('dodge')} before it lands.`];
      else if (a.hype >= 100 && !s.n.frenzies) h = ['frenzy', `Hype is full! Unleash <b>Frenzy</b>${K('frenzy')}.`];
      else if (g.has('rebirth') && !s.n.rebirths && g.canRebirth() && this.stuck > 25 && g.woofNext().total >= 1.8) h = ['reb', 'Bosses getting tough? Open <b>Re-pup</b> to be reborn stronger.'];
      else if (idleZ && s.run > 8 && a.mode !== 'rest' && !(s.auto.train && g.shopN('auto'))) h = ['idle', 'You have idle <b>Zoomies</b>. Put them to work in Training' + (g.has('forge') ? ' or another tab.' : '.')];
      else if (g.has('stash') && s.res[1] > g.st.cap[1] * 0.6 && s.run > 20) h = ['mojo', 'Your <b>Mojo</b> is sitting idle. Try it in the Time Kennel' + (g.has('drool') ? ' or Drool Magic.' : '.')];
      else if (this.stuck > F.hintAfterSec * 2 && g.canRebirth() && g.woofNext().total > s.woof * 3 && a.mode === 'hunt') h = ['stuck', `Stuck? Re-pupping now would give <b>${mult(g.woofNext().total / s.woof)}</b> your WOOF.`];
      else if (g.has('shop') && s.treats >= 10 && s.shop.every(v => !v)) h = ['shop', 'Spend your <b>Treats</b> in the Treat Shop on permanent upgrades.'];
    }
    const id = h ? h[0] + h[1] : ''; if (id !== this.hintId) { this.hintId = id; el.hidden = !h; this.view.noLoc = !!h; if (h) el.innerHTML = h[1]; }
  }

  // ------------------------------------------------------------ HUD
  buildMoves() {
    const g = this.g, k = a => `<kbd>${esc(this.keyName(a))}</kbd>`;
    const learned = C.SKILLS.map((s, i) => i).filter(i => g.hasSkill(i));
    const nextLocked = C.SKILLS.findIndex((_, i) => !g.hasSkill(i));
    $('#moves').innerHTML = `<button class="mv main" data-m="bark" title="Bark for bonus damage and Hype">${k('bark')}${icon('bark')}<span>BARK</span></button>`
      + `<button class="mv main" data-m="dodge" title="Dodge a telegraphed heavy attack">${k('dodge')}${icon('dodge')}<span>Dodge</span></button>`
      + learned.map(i => `<button class="mv" data-m="s${i}" style="--c:${SKILL_COL[i]}" title="${C.SKILLS[i].name}: ${C.SKILLS[i].desc}" aria-label="${C.SKILLS[i].name}"><i></i>${k('s' + i)}${icon(C.SKILLS[i].id)}<span>${C.SKILLS[i].short || C.SKILLS[i].name}</span><em></em></button>`).join('')
      + (nextLocked >= 0 && learned.length < 4 ? `<button class="mv locked" data-m="s${nextLocked}" title="Keep training to learn ${C.SKILLS[nextLocked].name}" aria-label="Locked skill">${icon('lock')}<span>???</span></button>` : '')
      + `<button class="mv main" data-m="frenzy" title="Frenzy: fill Hype by barking and dodging"><i></i>${k('frenzy')}${icon('fire')}<span>Frenzy</span></button>`;
    $('#moves').classList.toggle('two', learned.length > 2); this.mv = {}; for (const b of $('#moves').children) { this.mv[b.dataset.m] = b; b._i = b.querySelector('i'); b._e = b.querySelector('em'); }
  }
  drawMoves() {
    const a = this.g.a, f = a.foe;
    for (const [m, b] of Object.entries(this.mv)) {
      let p = 0, txt = '';
      if (m === 'frenzy') { p = a.frenzy > 0 ? a.frenzy / a.frenzyMax : a.hype / T.hypeMax; b.classList.toggle('full', a.hype >= T.hypeMax); }
      else if (m === 'dodge') { const w = !!f && (f.wind > 0 || !!a.lastHit); b.classList.toggle('alert', w); b.classList.toggle('now', w && (f.wind <= T.perfectDodgeMs / 1000)); }
      else if (m[0] === 's' && b._i) { const i = +m.slice(1), sk = C.SKILLS[i]; p = a.cd[i] / (sk.cd * (1 - this.g.st.cdr)); txt = a.cd[i] > 0.95 ? Math.ceil(a.cd[i]) : ''; b.classList.toggle('active', a.buffs[sk.id] > 0); }
      if (b._i) { const v = Math.round(clamp(p, 0, 1) * 100); if (v !== b._p) { b._p = v; b._i.style.setProperty('--p', v / 100); } }
      if (b._e && txt !== b._t) { b._t = txt; b._e.textContent = txt; b.classList.toggle('cdg', txt !== ''); }
    }
  }
  step(r, id, taking) {
    const g = this.g, f = STEPS[this.stepI][0], total = g.st.cap[r];
    if (taking) return f === 1 ? Infinity : Math.max(1, Math.ceil(total * f));
    return f === 1 ? Infinity : Math.max(1, Math.floor(total * f));
  }
  tabList() { return GROUPS.flatMap(gp => gp[1]).filter(id => id === 'log' || this.g.has(id)); }
  open(id) {
    if (!PANELS[id] || (id !== 'log' && !this.g.has(id))) return;
    if (id !== this.tab) { this.sound.play('tab', 0.8); $('#panel').scrollTop = 0; }
    this.tab = id; this.fresh.delete(id); this.pick = -1; this.refresh(true);
    $(`#tabs [data-tab="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  rebuild() { this.pkey = null; }
  attn(id) {
    const g = this.g, s = g.s; if (this.fresh.has(id)) return true;
    switch (id) {
      case 'rebirth': return g.canRebirth() && s.run > 180 && g.woofNext().total > s.woof * 4;
      case 'fiend': return C.FIENDS.some((_, i) => g.fiendOpen(i) && !s.fiendCd[i] && !s.fiendKills[i]);
      case 'grove': return C.FRUITS.some((_, i) => s.fruitTier[i] && g.fruitYield(i) >= 5);
      case 'fetch': return s.quest.need > 0 && s.quest.got >= s.quest.need;
      case 'mix': return s.deck.length >= 6;
      case 'pack': return !!this.crew()?.raid && g.a.mode !== 'raid';
      case 'shop': return s.treats >= 5 && !s.shop.some(Boolean);
    }
    return false;
  }
  refresh(now) {
    const g = this.g; if (!g || this.screen !== 'play') { if (this.modalOpen && now) this.modalP.flush(); return; }
    const s = g.s;
    // resources
    const R = [['z', 'bolt', 'Zoomies', 'var(--z)', () => `${fmt(s.res[0])}<small style="display:inline;font-size:.8em"> /${fmt(g.st.cap[0])}</small>`, () => (s.res[0] + g.used(0)) / g.st.cap[0], ''],
      g.has('stash') && ['m', 'moon', 'Mojo', 'var(--m)', () => `${fmt(s.res[1])}<small style="display:inline;font-size:.8em"> /${fmt(g.st.cap[1])}</small>`, () => (s.res[1] + g.used(1)) / g.st.cap[1], ''],
      ['k', 'kibble', 'Kibble', 'var(--k)', () => fmt(s.kibble)], ['t', 'shop', 'Treats', 'var(--t)', () => fmt(this.rollTreats())],
      ['w', 'rebirth', 'WOOF', '#ffe08a', () => mult(s.woof), null, 'opt2'], ['b', 'invade', 'Boss', 'var(--hot)', () => `${s.boss}`, null, '']].filter(Boolean);
    const rk = R.length + ''; if (rk !== this.rkey) { this.rkey = rk; $('#res').innerHTML = R.map(r => `<div class="rs ${r[6] || ''}" id="rs-${r[0]}" style="--c:${r[3]}" title="${r[2]}">${icon(r[1])}<div><small>${r[2]}</small><b></b></div>${r[5] ? '<i></i>' : ''}</div>`).join(''); this.rEls = [...$('#res').children]; }
    R.forEach((r, i) => { const el = this.rEls[i], v = r[4](); if (el._v !== v) { el._v = v; el.querySelector('b').innerHTML = v; } if (r[5]) el.lastChild.style.width = `${clamp(r[5](), 0, 1) * 100}%`; });
    const st = this.session.status, nb = $('#netBtn'), nt = st === 'live' ? `${this.session.others + 1} live` : st === 'open' ? 'Online' : st === 'joining' ? 'Joining' : 'Offline';
    if (nb._t !== nt) { nb._t = nt; nb.dataset.s = st; nb.lastChild.textContent = nt; }

    // tabs
    const tabs = this.tabList(), tk = tabs.join();
    if (tk !== this.tkey) {
      this.tkey = tk; const nf = C.FEATURES.filter(f => f.boss && !g.has(f.id)).sort((a, b) => a.boss - b.boss)[0];
      $('#tabs').innerHTML = GROUPS.map(([n, ids]) => { const v = ids.filter(i => tabs.includes(i)); return v.length ? `<div class="grp"><span>${n}</span></div>` + v.map(i => `<button class="tab ${this.fresh.has(i) ? 'fresh' : ''}" role="tab" data-tab="${i}" style="--c:${COLORS[i]}" title="${fname(i)}">${icon(i)}<span>${fname(i)}</span><i class="dot"></i></button>`).join('') : ''; }).join('') + (nf ? `<div class="tab teaser" title="Next unlock at boss ${nf.boss}">${icon('lock')}<span>??? at boss ${nf.boss}</span></div>` : '');
      this.tabEls = [...$('#tabs').querySelectorAll('[data-tab]')];
    }
    for (const el of this.tabEls) { const id = el.dataset.tab, sel = String(id === this.tab); if (el.getAttribute('aria-selected') !== sel) el.setAttribute('aria-selected', sel); el.classList.toggle('attn', id !== this.tab && this.attn(id)); }

    // allocation bar
    const P = PANELS[this.tab], ab = $('#allocBar'); ab.hidden = !P.alloc;
    if (P.alloc) {
      const ak = `${g.has('stash')}`;
      if (ak !== this.akey) { this.akey = ak; const u = this.allocP; u.reset(); u.mount(`<span class="free">${u.h(() => `<span class="zc">${icon('bolt')} ${fmt(this.g.s.res[0])}</span>${this.g.has('stash') ? ` &nbsp;<span class="mc">${icon('moon')} ${fmt(this.g.s.res[1])}</span>` : ''} <span class="sub">free</span>`)}</span><div class="seg">${STEPS.map(([, l], i) => u.btn(l, () => { this.stepI = i; }, { cls: 'sm', on: () => this.stepI === i, title: `Allocate ${l}` })).join('')}</div>${u.btn('Recall all', () => { const g = this.g; if (!g.used(0) && !g.used(1)) return false; g.reclaim(); if (g.shopN('auto')) g.s.auto.train = 0; return true; }, { cls: 'sm', id: 'recall' })}`); }
      this.allocP.flush();
    }
    // panel
    const pk = this.tab + '#' + P.key(g, this);
    if (pk !== this.pkey) {
      const same = this.pkey?.startsWith(this.tab + '#'), el = $('#panel'), top = el.scrollTop, foc = document.activeElement?.dataset?.a;
      this.pkey = pk; this.pane.reset(); this.pane.mount(P.render(this.pane, this));
      if (same) { el.scrollTop = top; if (foc && now) el.querySelector(`[data-a="${foc}"]`)?.focus({ preventScroll: true }); }
    } else this.pane.flush();
    this.drawQuick();
    // raid call & feeds
    const c = this.crew(), rc = $('#raidCall'), show = !!c?.raid && g.a.mode !== 'raid';
    if (rc.hidden === show) rc.hidden = !show; if (show) { const t = `⚔ Join Rift Raid · ${dur((c.raid.end - c.now()) / 1000)}`; if (rc._t !== t) rc.textContent = rc._t = t; }
    const un = $('#under'); if (!un.firstChild) un.innerHTML = '<div><h4>Bestie’s diary</h4><ul class="feed" id="feedA"></ul></div><div><h4>Pack chatter</h4><ul class="feed" id="feedB"></ul></div>';
    if (this.logDirty !== false) { this.logDirty = false; $('#feedA').innerHTML = this.log.slice(0, 5).map(l => `<li class="${l.kind}">${esc(l.text)}</li>`).join('') || '<li>Day one. Smelled something infernal.</li>'; }
    const fk = c ? c.feed.length + (c.feed[0]?.text ?? '') : ''; if (fk !== this.fkey) { this.fkey = fk; $('#feedB').innerHTML = (c?.feed ?? []).slice(0, 5).map(l => `<li class="${l.kind}">${esc(l.text)}</li>`).join('') || '<li>The pack is sniffing around.</li>'; }
    if (this.modalOpen) this.modalP.flush();
    this.dataset();
  }
  // Treats count up on screen; the real total is already banked.
  rollTreats() {
    const v = this.g.s.treats, r = this.roll;
    if (!r || r.g !== this.g || v < r.to || this.prefs.calm || this.opts.capture) { this.roll = { g: this.g, from: v, to: v, t: 1, shown: v }; return v; }
    if (v > r.to) { r.from = r.shown; r.to = v; r.t = 0; $('#rs-t')?.animate?.([{ scale: 1.12 }, { scale: 1 }], 260); }
    r.t = Math.min(1, r.t + F.uiRefreshSec / F.countUpSec); r.shown = r.t >= 1 ? v : r.from + (v - r.from) * (1 - (1 - r.t) ** 3);
    return r.shown;
  }
  drawQuick() {
    const g = this.g, s = g.s, a = g.a, u = this.quick, k = `${a.mode}|${s.boss}|${s.zone}|${g.canNuke()}`;
    if (k !== this.qkey) {
      this.qkey = k; u.reset(); const n = s.boss + 1; let h;
      if (a.mode === 'boss') h = `<div class="qinfo"><b>Fighting boss ${n}: ${esc(bossInfo(Math.min(n, E.maxBoss)).name)}</b><small>${a.chain ? 'Charging onward until it gets hairy' : 'Single duel'}</small></div>${u.btn('Retreat', () => { g.leave(); return true; }, { dom: 'qRetreat' })}`;
      else if (a.mode === 'fiend' || a.mode === 'raid') h = `<div class="qinfo"><b>${a.mode === 'raid' ? 'Rift Raid' : esc(C.FIENDS[a.fiend].name)}</b><small>${a.mode === 'raid' ? 'Bark, dodge and burn it down together!' : esc(C.FIENDS[a.fiend].mechText)}</small></div>${u.btn('Fall back', () => { g.leave(); return true; }, { dom: 'qRetreat' })}`;
      else if (s.boss >= E.maxBoss) h = '<div class="qinfo"><b>The invasion is over.</b><small>Every boss has been bonked.</small></div>';
      else h = `<div class="qinfo"><b>Boss ${n}: ${esc(bossInfo(n).name)}</b>${u.h(() => `${oddsTag(g.bossOdds())} <small>· ${fmt(g.bossStat().hp)} HP</small>`)}</div>${g.canNuke() ? u.btn('Zoom!', () => g.nuke() > 0, { cls: 'cool', dom: 'qNuke', title: 'Zoom through outclassed bosses' }) : ''}${a.mode === 'rest' || a.mode === 'tower' ? u.btn('Hunt', () => g.setZone(s.zone), { cls: 'opt' }) : ''}${u.btn(`${icon('invade')} Fight`, () => g.fightBoss(true), { cls: 'primary', dom: 'qFight' })}`;
      u.mount(h);
    } else u.flush();
  }
  dataset() {
    const d = document.body.dataset, g = this.g; d.modal = this.modalOpen ? '1' : '';
    if (this.screen !== 'play' || !g) { for (const k of ['tab', 'mode', 'boss', 'best', 'net']) delete d[k]; return; }
    const s = g.s; Object.assign(d, { tab: this.tab, mode: g.a.mode, boss: s.boss, best: s.best, pups: s.n.rebirths, zone: s.zone, net: this.session.status, peers: this.crew()?.peers.size ?? 0, kills: s.n.kills });
  }

  // ------------------------------------------------------------ modals
  modal(title, render, onClose) {
    $('#mTitle').textContent = title; this.modalP.reset(); this.modalP.mount(render(this.modalP)); $('#mBody').scrollTop = 0;
    if (!this.modalOpen) this.prevFocus = document.activeElement;
    $('#modal').hidden = false; this.modalOpen = true; this.onClose = onClose; this.dropInput(); this.dataset();
    ($('#mBody [data-focus]') || $('#mBody .primary') || $('#mClose')).focus({ preventScroll: true });
  }
  closeModal(silent) { if (!this.modalOpen) return; $('#modal').hidden = true; this.modalOpen = false; this.binding = null; const f = this.onClose; this.onClose = null; if (!silent) { this.sound.play('ui'); f?.(); } if (this.prevFocus?.isConnected && this.screen !== 'play') this.prevFocus.focus({ preventScroll: true }); else document.activeElement?.blur?.(); this.dataset(); }
  confirm(title, text, yes, fn) { this.modal(title, u => `<p>${esc(text)}</p><div class="row" style="justify-content:flex-end">${u.btn('Cancel', () => this.closeModal())}${u.btn(esc(yes), () => { this.closeModal(true); this.endLifeIf(fn); }, { cls: 'primary', dom: 'confirmYes' })}</div>`); }
  // A finished life is a run: post its best boss if one was earned since publishing began.
  endLifeIf(fn) {
    const before = this.g?.s.n.rebirths, snap = this.screen === 'play' ? { score: this.g.s.diff * 1000 + this.g.s.boss, ok: this.lifeBest > 0 } : null;
    this.ending = true; try { fn(); } finally { this.ending = false; }
    if (!snap || this.g.s.n.rebirths === before || this.opts.nosave) return;
    if (snap.ok && validRank(snap.score)) { this.g.s.savedAt = Date.now(); this.progress.finish(snap.score, pack(this.g.s)); if (this.armed) this.toast(`Posting boss ${snap.score % 1000} to the leaderboard.`, 'good', 'Life recorded'); }
    this.arm();
  }
  arm() { this.progress.start('climb-v1'); this.armed = !!document.getElementById('labs-publish')?.checked; this.lifeBest = 0; }
  confirmRebirth() {
    const g = this.g, n = g.woofNext().total, low = n < g.s.woof;
    this.confirm('Re-pup now?', `${low ? 'Careful: your WOOF will DROP' : 'Your WOOF will rise'} from ${mult(g.s.woof)} to ${mult(n)}. Training, bosses and this life’s builds reset. Gear, Treats and unlocks stay.`, 'Be reborn', () => g.rebirth());
  }
  openMenu() {
    this.save();
    this.modal('Paused? Never.', u => `<p class="sub">The hunt carries on while this menu is open.</p><div class="col">
      ${u.btn('Resume', () => this.closeModal(), { cls: 'big primary', dom: 'resumeBtn' })}
      <div class="row">${u.btn('Settings', () => this.openSettings(), { dom: 'mSettings', style: 'flex:1' })}${u.btn('How to play', () => this.modal('How to play', () => helpHtml(this)), { style: 'flex:1', dom: 'mHelp' })}</div>
      <div class="row">${u.btn('Save &amp; export', () => this.openSaves(), { dom: 'mSaves', style: 'flex:1' })}${u.btn('Leaderboard', () => this.openBoard(), { dom: 'mBoard', style: 'flex:1' })}</div>
      ${u.btn('Save and quit to title', () => { this.closeModal(true); this.toTitle(); }, { dom: 'quitBtn' })}</div>`);
  }
  openBoard() {
    const b = document.getElementById('labs-open');
    if (!b) { this.toast('Leaderboards need a connection.', 'warn'); return; }
    this.modal('Leaderboard', u => `<p>Turn on <b>Publish my runs this visit</b> on the leaderboard. After that, each time you re-pup, the highest boss of the life you just finished is posted. Scores are casual and self-reported.</p><p>Your best: <b>${this.g.s.best ? 'Boss ' + this.g.s.best : 'none yet'}</b></p><p class="sub">Cloud sync and resets live on the title screen.</p>${u.btn('Open leaderboard', () => { this.closeModal(true); this.publishArm = true; b.click(); }, { cls: 'primary', dom: 'goBoard' })}`);
  }
  boardClosed() { if (this.publishArm && this.screen === 'play') { this.publishArm = false; if (!this.armed || !document.getElementById('labs-publish')?.checked) this.arm(); } }
  openSaves() {
    const bak = this.store?.get('backup'), bs = bak && decode(bak);
    this.modal('Save & export', u => `<p>Progress saves automatically on this device. To sync between devices, use <b>Leaderboard · Progress</b> on the title screen.</p>
      <div class="row">${u.btn('Save now', () => { this.save(); this.toast('Saved.', 'good'); return true; }, { dom: 'saveNow' })}${u.btn('Export code', () => { this.g.s.n.saves++; this.save(); const t = $('#codeBox'); t.value = 'MBB1.' + encode(this.g.s); t.select(); navigator.clipboard?.writeText(t.value).then(() => this.toast('Save code copied.', 'good'), () => {}); return true; }, { dom: 'exportBtn', cls: 'cool' })}</div>
      <p class="sub" style="margin:10px 0 4px"><label for="codeBox">Save code</label></p><textarea id="codeBox" spellcheck="false" autocomplete="off" placeholder="Paste a save code here"></textarea>
      <div class="row" style="margin-top:8px">${u.btn('Import code', () => { const s = decode($('#codeBox').value.trim().replace(/^MBB1\./, '')); if (!s) { this.toast('That code is not a valid save.', 'bad'); return false; } this.loadOther(s); return true; }, { dom: 'importBtn' })}
      ${bs ? u.btn(`Restore backup (boss ${bs.best}, ${dur(bs.time)})`, () => { this.loadOther(bs); return true; }, { dom: 'restoreBtn' }) : ''}</div>`);
  }
  loadOther(s) { this.confirm('Replace your current bestie?', `Load a ${C.BREEDS[s.breed].name} at boss ${s.best} with ${s.n.rebirths} re-pups and ${dur(s.time)} played. Your current progress will be kept as the backup.`, 'Load it', () => { this.store?.set('backup', encode(this.g.s)); this.backupAt = Date.now(); this.session.stop(); const g = new Game(s, Date.now() % 1e9); this.begin(g); this.save(); this.toast('Save loaded.', 'good'); }); }
  openSettings(keep) {
    const p = this.prefs, top = keep ? $('#mBody').scrollTop : 0;
    const sl = (k, label) => `<label class="set"><span>${label}</span><input type="range" min="0" max="100" step="5" value="${Math.round(p[k] * 100)}" data-k="${k}"><output>${Math.round(p[k] * 100)}%</output></label>`;
    this.modal('Settings', u => {
      const tg = (k, label) => u.tog(label, () => p[k], v => { p[k] = v; if (k === 'live') this.setLive(v); this.savePrefs(); this.applyPrefs(); });
      return `<h3><span>Sound</span></h3>${sl('music', 'Music')}${sl('sfx', 'Effects')}<div class="col">${tg('muted', 'Mute everything')}${tg('captions', 'Caption important sounds')}</div>
      <h3><span>Screen</span></h3>${sl('shake', 'Screen shake')}${sl('flash', 'Flashes')}<div class="col">${tg('calm', 'Reduce motion')}${tg('numbers', 'Damage numbers')}${tg('large', 'Larger text')}${tg('hints', 'Show hints')}${tg('haptics', 'Vibration on phones')}${tg('lowfx', 'Battery saver graphics (after reload)')}</div>
      <h3><span>Pack</span></h3>${tg('live', 'Join live packs when online')}
      <h3><span>Keys</span>${u.btn('Reset', () => { p.keys = {}; this.savePrefs(); this.applyPrefs(); if (this.screen === 'play') this.buildMoves(); this.openSettings(true); }, { cls: 'sm' })}</h3>
      <div class="keys">${Object.keys(KEYS).map(a => `<span>${KEY_LABEL[a]}</span>${u.btn(esc(this.keyName(a)), el => { this.binding = a; el.textContent = 'Press a key…'; }, { cls: 'sm', id: 'key-' + a })}`).join('')}</div>`;
    });
    $('#mBody').scrollTop = top;
    for (const r of $('#mBody').querySelectorAll('input[type=range]')) r.oninput = () => { p[r.dataset.k] = r.value / 100; r.nextElementSibling.textContent = r.value + '%'; this.savePrefs(); this.applyPrefs(); };
  }
}
