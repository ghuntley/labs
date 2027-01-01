import { T, F } from './tuning.js';
import { World } from './sim.js';
import { Bot } from './bot.js';
import { View } from './view.js';
import { Hud, fmt } from './hud.js';
import { Plaza } from './plaza.js';
import { Live } from './live.js';
import { Coach } from './coach.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName, codeOf } from './input.js';
import { SHIFTS, OWNERS, VALETS } from './content.js';
import { cuesFor, songFor, CAPTIONS } from './cues.js';
import * as Rec from './records.js';
import { GUIDE, TAKEAWAYS } from './guide.js';
import { HATS, drawValet } from './actors.js';
import { paintBrief } from './brief.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const body = document.body;

async function fonts() {
  const load = ['italic 900 20px "Fraunces GR"', '600 20px "Figtree GR"', '800 20px "Figtree GR"', '500 20px "DM Mono GR"'].map(f => document.fonts.load(f));
  await Promise.race([Promise.all(load).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
}

if (params.has('trailer')) {
  body.dataset.screen = 'trailer';
  fonts().then(() => import('./trailer.js')).then(m => m.boot($('scene')));
} else fonts().then(boot);

async function boot() {
  const [{ createProgress, storage, read, lifecycle }, { Sound }] = await Promise.all([import('../../progress.js'), import('./audio.js')]);
  const quick = params.has('quick'), debug = params.has('debug') || quick;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- preferences (local only) ----------
  const PKEY = 'oauth2.prefs-v1';
  const prefs = { music: 0.7, sfx: 0.9, muted: false, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, motion: !calm, vibrate: true, hints: 'auto', wire: true, captions: false, big: false,
    speed: 1, autoRefresh: false, mouse: true, unlockAll: false, hat: 0, keys: {}, tips: {}, quality: 'auto', ...(read(PKEY) ?? {}) };
  const savePrefs = () => storage.set(PKEY, JSON.stringify(prefs));

  const progress = createProgress('oauth2', { initial: Rec.blank(), valid: Rec.validRecord, legacy: () => null });
  const rec = () => progress.data;

  const view = new View($('scene'));
  const hud = new Hud(view);
  const sound = new Sound(prefs);
  const live = new Live();

  let screen = 'loading', mode = 'attract', world, me, plaza = null, coach = null, pilot = null, shiftIdx = 0;
  let acc = 0, last = performance.now(), freeze = 0, slowT = 0, endT = -1, runs = 0, banked = false, assisted = false, flown = false;
  let device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let dprCap = 2, perfT = 0, perfN = 0, shownScore = 0, resultT = 0, finalScore = 0;

  // ---------- layout ----------
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none';
  probe.style.padding = 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  body.append(probe);
  function resize() {
    const w = innerWidth, h = innerHeight;
    const cap = prefs.quality === 'low' ? 1 : prefs.quality === 'high' ? 2 : dprCap;
    let dpr = Math.min(devicePixelRatio || 1, cap);
    if (w * h * dpr * dpr > 4.2e6) dpr = Math.sqrt(4.2e6 / (w * h));
    view.quality = prefs.quality === 'low' ? 0.5 : 1;
    view.resize(w, h, dpr);
    const cs = getComputedStyle(probe);
    hud.safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    applyLayout();
    if (world) { view.loadScene(); view.snap = true; }
  }
  function applyLayout() {
    hud.touch = device === 'touch'; hud.big = prefs.big;
    view.inset = mode === 'attract' ? { t: 0, b: 0 } : hud.layout();
    const playing = screen === 'play';
    $('touch').hidden = !(playing && device === 'touch');
    $('pause').hidden = !playing;
  }
  function applyPrefs() {
    view.opts = { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion ? 1 : 0 };
    hud.showWire = prefs.wire;
    document.documentElement.classList.toggle('big', !!prefs.big);
    input.mouseMove = prefs.mouse;
    hud.keys = device === 'pad' ? { dash: 'A', act: 'X', drop: 'B', go: 'Y', move: 'the stick' } : input.labels();
    sound.mix();
    applyLayout();
  }

  // ---------- input ----------
  const buzz = ms => { if (prefs.vibrate && device === 'touch') { try { navigator.vibrate?.(ms); } catch {} } };
  const input = new Input({
    canvas: $('scene'), stickZone: $('stickzone'), stick: $('stick'), knob: $('stick').firstElementChild, keys: prefs.keys,
    onDevice(d) { if (d !== device) { device = d; applyPrefs(); if (d !== 'keys') hud.kbd = d === 'pad'; } },
    onPress: press,
  });
  input.bindPad($('t-dash'), 'dash'); input.bindPad($('t-act'), 'act');

  function press(a, arg) {
    if (a === 'pause') { if (screen === 'play') pause(); else if (screen === 'paused' && !document.querySelector('dialog[open]')) resume(); return true; }
    if (a.startsWith('menu')) {
      const dlg = document.querySelector('dialog[open]');
      if (dlg) { if (a === 'menuB') dlg.close(); return true; }
      const pick = { title: ['play', null, 'rush'], brief: ['go', 'b-back'], paused: ['resume', 'resume'], results: [$('next').hidden ? 'again' : 'next', 'home', 'again'] }[screen];
      let id = pick?.[{ menuA: 0, menuB: 1, menuY: 2 }[a]];
      if (screen === 'title' && a === 'menuA') id = document.querySelector('.menu .primary')?.id;
      if (screen === 'title' && a === 'menuY' && document.querySelector('.menu .primary')?.id === 'rush') id = 'play';
      if (id) $(id).click();
      return true;
    }
    if (screen !== 'play' || !me || world.over) return false;
    const drafting = me.phase === 'draft';
    switch (a) {
      case 'point': {
        const h = hud.hit(arg.x, arg.y);
        if (h) { hud.kbd = false; if (h.act !== 'none') { if (arg.button === 2) return true; world.press(me, h.act, h.arg); } return true; }
        return drafting;
      }
      case 'nav':
        if (drafting) {
          const n = me.offer.length, cols = view.portrait ? 2 : n;
          const d = { left: -1, right: 1, up: cols < n ? -cols : -1, down: cols < n ? cols : 1 }[arg];
          if (hud.kbd || device === 'pad') hud.cursor = (hud.cursor + d + n) % n;
          hud.kbd = true; sound.play('hover');
        }
        return true;
      case 'toggle': if (drafting) { hud.cursor = Math.min(arg, me.offer.length - 1); world.press(me, 'toggle', arg); publish(); } return true;
      case 'padA': world.press(me, drafting ? 'toggle' : 'dash', hud.cursor); return true;
      case 'padB': world.press(me, drafting ? 'drop' : 'dash'); return true;
      case 'act': if (drafting) world.press(me, 'toggle', hud.cursor); else world.press(me, 'act'); return true;
      case 'confirm': case 'dash':
        if (drafting && hud.draftT < 0.25) return true; // a dash into the owner shouldn't also launch
        world.press(me, 'dash'); return true;
      case 'drop': if (drafting) world.press(me, 'drop'); return true;
      case 'wave': me.waveT = 1.2; sound.play('chat'); return true;
    }
    return false;
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    const code = codeOf(e);
    if (code === 'Escape' || (code === 'KeyP' && !Object.values(input.keys).includes('KeyP'))) {
      if (screen === 'play') { e.preventDefault(); pause(); } else if (screen === 'paused') { e.preventDefault(); resume(); }
      else if (screen === 'brief' && code === 'Escape') toTitle();
    }
  });

  // ---------- screens ----------
  const SCREENS = ['title', 'brief', 'pausemenu', 'results'];
  function show(name) {
    screen = name; body.dataset.screen = name;
    const id = name === 'paused' ? 'pausemenu' : name;
    for (const s of SCREENS) $(s).hidden = s !== id;
    input.enabled = name === 'play';
    input.clear();
    if (me) { me.ix = me.iy = 0; me.dashBuf = 0; }
    sound.hush(name === 'paused');
    applyLayout();
    const focus = { brief: 'go', paused: 'resume', results: $('next').hidden ? 'again' : 'next' }[name];
    if (focus && device !== 'touch') $(focus).focus({ preventScroll: true });
    if (name === 'play') document.activeElement?.blur?.();
    publish();
  }

  function refreshTitle() {
    const r = rec(), n = Rec.nextShift(r), stars = Rec.totalStars(r);
    const veteran = n === -1 || n >= 1;
    $('play').querySelector('b').textContent = n === 0 ? 'Start your first shift' : n === -1 ? 'Replay a shift' : `Continue: shift ${n + 1}`;
    $('play').querySelector('small').textContent = n === -1 ? `${stars}/18 stars earned` : `${SHIFTS[n].name} · ${SHIFTS[n].sub}`;
    // Once the basics are known the live plaza takes the top spot.
    const lead = veteran ? $('rush') : $('play'), second = veteran ? $('play') : $('rush');
    lead.classList.add('primary'); second.classList.remove('primary');
    if (lead.parentNode.firstElementChild !== lead) lead.parentNode.prepend(lead);
    $('rush').querySelector('small').textContent = r.rush ? `Live plaza · best ${fmt(r.rush)}` : 'Live plaza · 3 minutes · up to 4 valets';
    publish();
  }

  function attract() {
    mode = 'attract'; coach = null; pilot = null; me = null;
    plaza = new Plaza({ seed: 7 + (runs % 5), sky: 3, cfg: { time: 0 } });
    world = plaza.world;
    const v = plaza.me; v.bot = true; v.look = hat();
    plaza.bots.push(Object.assign(new Bot(world, v, { skill: 0.8, seed: 3 }), { basePace: 0.01, keen: true }));
    world.features.foes = { snoop: () => 1, bandit: b => (b.slot === 1 ? 1 : 0) };
    view.cine = null; view.bind(world, null, 3);
    view.guide = false; view.names = false;
    for (let i = 0; i < 60 * 9; i++) stepAttract(1 / 60, i > 60 * 8);
    view.snap = true;
    hud.board = null;
  }
  function stepAttract(dt, fx = true) {
    plaza.update(dt); world.step(dt);
    for (const e of world.events) { plaza.handle(e); if (fx) view.on(e); }
    world.events.length = 0;
    view.fx.labels.length = 0; view.fx.stamps.length = 0; view.fx.trauma = 0;
    if (fx) view.update(dt);
  }

  function toTitle() {
    live.detach();
    progress.menu();
    endT = -1;
    if (mode !== 'attract' || !world) attract();
    refreshTitle();
    show('title');
    sound.music(0); sound.heat(false);
  }
  const hat = () => (Rec.UNLOCKS[prefs.hat]?.ok(rec()) ? prefs.hat : 0);

  function brief(i) {
    shiftIdx = i;
    const c = SHIFTS[i];
    $('b-no').textContent = `Shift ${i + 1} of ${SHIFTS.length}`;
    $('b-title').textContent = c.name; $('b-sub').textContent = c.sub; $('b-text').textContent = c.lesson;
    $('b-goal').textContent = c.time ? `Finish ${c.goal} errands in ${Math.floor(c.time / 60)}:${String(c.time % 60).padStart(2, '0')}.` : `Finish ${c.goal} errands. No clock, no thieves.`;
    paintBrief($('b-art'), c, hat());
    sound.ask(songFor(c));
    show('brief');
  }

  function begin(kind, i = 0) {
    live.detach();
    runs++; banked = false; endT = -1; freeze = slowT = 0; acc = 0; pilot = null;
    const seed = quick ? 11 : (Math.random() * 2 ** 31) >>> 0;
    mode = kind;
    progress.start(kind === 'rush' ? 'rush-v1' : 'shift-v1');
    if (kind === 'rush') {
      plaza = new Plaza({ seed, look: hat(), cfg: quick ? { time: 24 } : {} });
      world = plaza.world; me = plaza.me;
      if (quick) { plaza.local.vAt = plaza.clock + 1500; plaza.local.rAt = plaza.clock + 9000; }
    } else {
      plaza = null; shiftIdx = i;
      const c = { ...SHIFTS[i] };
      if (quick) Object.assign(c, { goal: 1, units: 2 });
      world = new World({ seed, cfg: c });
      me = world.addValet({ slot: 0, name: 'You', look: hat() });
    }
    assisted = prefs.speed < 1 || prefs.autoRefresh;
    me.autoRefresh = prefs.autoRefresh;
    world.assist = prefs.hints === 'on' || (prefs.hints === 'auto' && kind === 'rush' && !Rec.starsOf(rec(), 1));
    view.cine = null; view.bind(world, me, world.cfg.sky);
    view.guide = true; view.guideJobs = kind !== 'rush' || rec().runs < 3; view.names = true;
    hud.shiftNo = i + 1; hud.board = null; hud.draftT = 0;
    applyLayout(); view.snap = true; view.loadScene();
    hud.reset();
    coach = new Coach(world, me, hud, { tips: prefs.tips, onTip: savePrefs });
    if (kind === 'rush') {
      hud.announce('Grand Rush', 'Three minutes. Serve the plaza!', 2.2);
      live.attach(plaza);
    } else hud.announce(SHIFTS[i].name, SHIFTS[i].sub, 2);
    if (quick || params.has('auto')) { pilot = new Bot(world, me, { skill: 1, seed: 5 }); flown = true; } else flown = false;
    sound.music(songFor(world.cfg)); sound.heat(false);
    sound.play('launch', 0.6);
    show('play');
  }

  function pause() {
    if (screen !== 'play' || world.over) return;
    $('p-goal').textContent = hud.objective();
    live.suspend();
    show('paused');
  }
  function resume() { if (screen !== 'paused') return; last = performance.now(); acc = 0; show('play'); live.resume(); }

  // ---------- results ----------
  function finish() {
    if (banked) return;
    banked = true;
    const cfg = world.cfg, won = mode === 'rush' || world.won, st = me.stats;
    const before = rec();
    const stars = mode === 'rush' ? 0 : Rec.rate(cfg, won, me.score);
    finalScore = me.score;
    const board = plaza?.board();
    const next = Rec.bank(before, { shift: mode === 'rush' ? -1 : shiftIdx, stars, score: me.score, stats: st });
    progress.finish(!assisted && !flown && me.score > 0 && won ? Math.min(200000, me.score) : null, next);
    live.detach();

    const R = $('results');
    R.dataset.score = me.score; R.dataset.stars = stars; R.dataset.won = won ? 1 : 0;
    const place = board ? board.rows.findIndex(r => r.me) + 1 : 0;
    $('r-no').textContent = mode === 'rush' ? 'Grand Rush' : `Shift ${shiftIdx + 1} · ${cfg.name}`;
    $('r-title').textContent = mode === 'rush' ? (board.rows.length < 2 ? 'Shift complete' : place === 1 ? 'Top of the plaza!' : `${['', '1st', '2nd', '3rd', '4th'][place]} place`) : won ? (shiftIdx === 5 ? 'Fully authorized!' : ['', 'Nicely done', 'Splendid service', 'Flawless!'][stars]) : 'Out of time';
    $('r-stars').replaceChildren(...(mode === 'rush' ? [] : [0, 1, 2].map(i => {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24');
      s.innerHTML = '<path stroke-linejoin="round" d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z"/>';
      if (i < stars) { s.classList.add('on'); s.style.animationDelay = `${0.5 + i * 0.3}s`; sound.play('star', 0.8, i, 0.5 + i * 0.3); }
      return s;
    })));
    $('r-stars').setAttribute('aria-label', `${stars} of 3 stars`);
    const newHat = Rec.UNLOCKS.findIndex((u, i) => u.ok(next) && !u.ok(before));
    const notes = [];
    if (mode === 'rush') { if (me.score > before.rush && me.score > 0) notes.push('New personal best!'); else notes.push(`Personal best ${fmt(before.rush)}`); }
    else if (!won) notes.push(`${st.jobs} of ${cfg.goal} errands finished. Have another go.`);
    else if (stars < 3) notes.push(`${fmt(cfg.par[stars])} for the next star`);
    if (newHat > 0) notes.push(`New hat: ${HATS[newHat]}!`);
    if (assisted) notes.push('Assisted run, kept off the leaderboard');
    $('r-note').textContent = notes.join(' · ');
    $('r-board').replaceChildren(...(board && board.rows.length > 1 ? board.rows.map((r, i) => {
      const li = document.createElement('li'); if (r.me) li.className = 'me';
      const sw = document.createElement('i'); sw.style.background = r.color;
      const b = document.createElement('b'); b.textContent = fmt(r.score);
      li.append(`${i + 1}.`, sw, r.name, b); return li;
    }) : []));
    const cells = [['Errands', st.jobs], ['Exact scopes', st.exact], ['Best streak', `×${1 + T.comboStep * st.best}`], ['API calls', st.units],
      ['Attacks foiled', st.pkce + st.states + st.bonks], mode === 'rush' ? ['Assists', st.assists] : cfg.refresh ? ['Refreshes', st.refreshes] : ['Refusals', st.denied]];
    $('r-stats').replaceChildren(...cells.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
    $('r-lesson').textContent = mode === 'rush' ? '' : won ? TAKEAWAYS[cfg.id] : cfg.lesson;
    const hasNext = mode !== 'rush' && won;
    $('next').hidden = !hasNext;
    $('next').textContent = shiftIdx < 5 ? 'Next shift' : 'Enter Grand Rush';
    $('again').textContent = mode === 'rush' ? 'Go again' : 'Retry';
    $('again').classList.toggle('primary', !hasNext);
    shownScore = 0; resultT = 0; $('r-score').textContent = '0';
    show('results');
  }

  // ---------- dialogs ----------
  const open = id => { sound.play('click'); $(id).showModal(); $(id).querySelector('.scroll').scrollTop = 0; publish(); };
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) { sound.play('back'); d.close(); } });
    d.addEventListener('close', () => { binding = null; publish(); });
  }
  $('guidebody').innerHTML = GUIDE;

  function listShifts() {
    const r = rec(), cols = ['#e0873a', '#3d8fd6', '#d9604a', '#c0607a', '#8a4f9a', '#34408f'];
    $('o-unlock').checked = prefs.unlockAll;
    $('shiftlist').replaceChildren(...SHIFTS.map((c, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), ok = prefs.unlockAll || Rec.isOpen(r, i), n = Rec.starsOf(r, i);
      b.disabled = !ok; b.style.setProperty('--c', cols[i]); b.dataset.shift = i;
      b.innerHTML = `<span class="n">${i + 1}</span><span></span><small></small><span class="st">${ok ? '★'.repeat(n) + '☆'.repeat(3 - n) : 'Locked'}</span>`;
      b.children[1].textContent = c.name; b.children[2].textContent = c.sub;
      b.onclick = () => { $('d-shifts').close(); sound.play('click'); brief(i); };
      li.append(b); return li;
    }));
  }
  $('o-unlock').onchange = e => { prefs.unlockAll = e.target.checked; savePrefs(); listShifts(); };

  function listHats() {
    $('hatlist').replaceChildren(...HATS.map((name, i) => {
      const b = document.createElement('button'), ok = Rec.UNLOCKS[i].ok(rec());
      const c = document.createElement('canvas'); c.width = c.height = 168;
      drawValet(c.getContext('2d'), { x: 84, y: 150, t: 1, col: VALETS[0].color, dk: VALETS[0].dark, hat: i, s: 2.3, mood: hat() === i ? 'happy' : '' });
      const s = document.createElement('small'); s.textContent = ok ? (hat() === i ? 'Wearing' : 'Wear') : Rec.UNLOCKS[i].need;
      b.append(c, name, s); b.disabled = !ok; b.setAttribute('aria-pressed', String(hat() === i));
      b.onclick = () => { prefs.hat = i; savePrefs(); sound.play('on'); listHats(); if (mode === 'attract') plaza.me.look = i; };
      return b;
    }));
  }

  let binding = null;
  function buildSettings() {
    const el = $('setbody'); el.replaceChildren();
    const h = t => { const e = document.createElement('h3'); e.textContent = t; el.append(e); };
    const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); if (k === 'quality' || k === 'big') resize(); if (me && mode !== 'attract') { if (k === 'autoRefresh') me.autoRefresh = v; if ((k === 'speed' && v < 1) || (k === 'autoRefresh' && v)) assisted = true; if (k === 'hints' && v !== 'auto') world.assist = v === 'on'; } };
    const range = (k, label, min = 0, max = 1, step = 0.1) => {
      const l = document.createElement('label'); l.className = 'set'; l.textContent = label;
      const i = document.createElement('input'); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: `o-${k}` });
      i.oninput = () => set(k, +i.value); i.onchange = () => sound.play('on'); l.append(i); el.append(l);
    };
    const check = (k, label) => {
      const l = document.createElement('label'); l.className = 'check';
      const i = document.createElement('input'); Object.assign(i, { type: 'checkbox', checked: !!prefs[k], id: `o-${k}` });
      i.onchange = () => { set(k, i.checked); sound.play('click'); }; l.append(i, label); el.append(l);
    };
    const select = (k, label, opts) => {
      const l = document.createElement('label'); l.className = 'set'; l.textContent = label;
      const s = document.createElement('select'); s.id = `o-${k}`;
      for (const [v, t] of opts) s.add(new Option(t, v, false, prefs[k] === v));
      s.onchange = () => set(k, s.value); l.append(s); el.append(l);
    };
    h('Sound'); range('music', 'Music'); range('sfx', 'Effects'); check('muted', 'Mute everything'); check('captions', 'Caption important sounds');
    h('Comfort'); range('shake', 'Screen shake'); range('flash', 'Flashes'); check('motion', 'Background motion'); check('vibrate', 'Vibration'); check('big', 'Larger text');
    select('quality', 'Graphics', [['auto', 'Automatic'], ['high', 'Sharp'], ['low', 'Battery saver']]);
    h('Help');
    select('hints', 'Mark needed scopes', [['auto', 'While learning'], ['on', 'Always'], ['off', 'Never']]);
    check('wire', 'Show protocol messages');
    range('speed', 'Game speed', 0.5, 1, 0.1); check('autoRefresh', 'Refresh expired tokens for me');
    const n = document.createElement('p'); n.className = 'note'; n.textContent = 'Slower speed and automatic refresh still earn stars and hats. Those runs stay off the leaderboard.'; el.append(n);
    h('Controls'); check('mouse', 'Hold left mouse button to walk');
    const grid = document.createElement('div'); grid.id = 'binds';
    const msg = document.createElement('p'); msg.id = 'bindmsg'; msg.setAttribute('role', 'status');
    const draw = () => grid.replaceChildren(...Object.entries(ACTIONS).map(([a, label]) => {
      const b = document.createElement('button'); b.dataset.bind = a;
      const k = document.createElement('kbd'); k.textContent = binding === a ? '…' : keyName(input.keys[a]);
      b.append(label, k); b.classList.toggle('wait', binding === a);
      b.onclick = () => { binding = a; msg.textContent = `Press a key for “${label}”, or Esc to cancel.`; draw(); grid.querySelector(`[data-bind=${a}]`)?.focus(); };
      return b;
    }));
    rebind = code => {
      const a = binding; binding = null;
      if (code !== 'Escape') {
        const other = Object.keys(input.keys).find(o => o !== a && input.keys[o] === code);
        if (other) { input.keys[other] = input.keys[a]; msg.textContent = `${keyName(code)} was used by “${ACTIONS[other]}”, so the two swapped.`; } else msg.textContent = '';
        input.keys[a] = code; prefs.keys = { ...input.keys }; savePrefs(); applyPrefs();
      } else msg.textContent = '';
      draw(); grid.querySelector(`[data-bind=${a}]`)?.focus();
    };
    draw();
    const reset = document.createElement('button'); reset.id = 'resetkeys'; reset.textContent = 'Reset keys';
    reset.onclick = () => { input.keys = { ...DEFAULT_KEYS }; prefs.keys = {}; binding = null; msg.textContent = ''; savePrefs(); applyPrefs(); draw(); };
    el.append(grid, msg, reset);
  }
  let rebind = null;
  addEventListener('keydown', e => { if (binding && $('d-settings').open) { e.preventDefault(); e.stopImmediatePropagation(); rebind(codeOf(e)); } }, true);

  const click = (id, fn) => $(id).addEventListener('click', () => { sound.play('click', 0.7); fn(); });
  click('play', () => { const n = Rec.nextShift(rec()); if (n < 0) { listShifts(); open('d-shifts'); } else brief(n); });
  click('rush', () => begin('rush'));
  click('shifts', () => { listShifts(); open('d-shifts'); });
  click('guide', () => open('d-guide')); click('p-guide', () => open('d-guide'));
  click('hats', () => { listHats(); open('d-hats'); });
  click('settings', () => { buildSettings(); open('d-settings'); }); click('p-settings', () => { buildSettings(); open('d-settings'); });
  click('go', () => begin('shift', shiftIdx)); click('b-back', toTitle);
  click('pause', pause); click('resume', resume); click('quit', toTitle); click('home', toTitle);
  const again = () => begin(mode, shiftIdx);
  click('restart', again); click('again', again);
  click('next', () => (shiftIdx < 5 ? brief(shiftIdx + 1) : begin('rush')));

  // ---------- simulation events ----------
  function onEvent(e) {
    plaza?.handle(e);
    coach?.on(e);
    view.on(e); hud.on(e);
    const mine = e.v === me;
    for (const [k, vol, i, d] of cuesFor(e, me)) sound.play(k, vol, i, d ?? 0, 0.04, e.x && !mine ? (e.x - me.x) / 600 : (e.type === 'pkceheld' || e.type === 'issued') ? 0.4 : 0);
    if (prefs.captions && (mine || !e.v) && CAPTIONS[e.type] && !(e.type === 'windup' && e.kind !== 'bandit')) hud.note(`♪ ${CAPTIONS[e.type]}${e.x && Math.abs(e.x - me.x) > 80 ? (e.x < me.x ? ' ←' : ' →') : ''}`, '#ffe08a');
    switch (e.type) {
      case 'fest': hud.announce('Festival!', `Plaza goal reached · ×${T.festMul} points`, 2.4); for (let i = 0; i < 5; i++) view.fx.confetti(300 + i * 260, 520 + (i % 2) * 200, 30); break;
      case 'raid': hud.announce('Vault raid!', `${e.n} raiders incoming. Dash through them!`, 2.4, '#ff8a9a'); break;
      case 'repelled': hud.announce('Raid repelled!', e.bonus ? `Team bonus +${e.bonus}` : 'The vaults are safe', 2, '#8dffb0'); break;
      case 'overrun': hud.note(`${e.n} raider${e.n > 1 ? 's' : ''} got through. The plaza goal slips.`, '#ff9ab0'); break;
      case 'vip': hud.note(`VIP ${OWNERS[e.job.who]} has arrived · double points`, '#ffd75a'); break;
      case 'viplost': hud.note(`${e.by?.name ?? 'Someone'} reached the VIP first`); break;
      case 'peer': hud.note(e.what === 'join' ? `${e.v.name} joined the plaza` : e.what === 'left' ? `${e.v.name} left` : `${e.v.name} served the VIP`, e.v.app.color); break;
      case 'assist': if (mine) hud.note(`You helped ${e.to.name}`, '#9ff0ff'); break;
      case 'over':
        endT = mode === 'rush' || world.won ? 2.2 : 1.8; if (quick) endT = 0.6;
        hud.coach = null;
        if (mode === 'rush') hud.announce('Time!', `${fmt(me.score)} points`, 2.2);
        else if (world.won) { hud.announce('Shift complete!', `${fmt(me.score)} points`, 2.2, '#8dffb0'); if (F.slowMo) slowT = T.slowMoSec; }
        else hud.announce('Closing time', 'The plaza is shutting its doors', 1.8, '#ff8a9a');
        break;
    }
    if (!mine) return;
    switch (e.type) {
      case 'bonk': if (F.hitStop) freeze = T.hitStopSec; buzz(25); break;
      case 'pkceheld': if (F.hitStop) freeze = T.hitStopBigSec * 0.7; buzz(40); break;
      case 'stolen': case 'breach': if (F.hitStop) freeze = T.hitStopBigSec; buzz([60, 40, 80]); break;
      case 'denied': buzz(80); break;
      case 'complete': buzz(30); break;
      case 'perfect': if (F.slowMo && mode !== 'rush') slowT = 0.25; break;
      case 'unit': buzz(8); break;
    }
  }

  function tick(dt) {
    if (pilot && quick && me.phase === 'draft' && mode !== 'rush') { me.ix = me.iy = 0; } // left to the test driver
    else if (pilot) pilot.update(dt);
    else { const [x, y] = input.vector(input.mouse ? view.toScreen(me.x, me.y - 20) : null); me.ix = x; me.iy = y; }
    if (me.waveT > 0 && !plaza) me.waveT -= dt;
    plaza?.update(dt); live.update(dt);
    world.step(dt);
    coach.update(dt);
    drain();
    // footsteps
    const sp = Math.hypot(me.vx, me.vy);
    if (sp > 150 && me.phase !== 'swap' && !world.over) { stepT -= dt * (sp / 370); if (stepT <= 0) { stepT = 0.19; sound.play('step', 0.5, undefined, 0, 0.1); } }
  }
  let stepT = 0;
  function drain() { for (let i = 0; i < world.events.length; i++) onEvent(world.events[i]); world.events.length = 0; }

  // ---------- per-frame DOM ----------
  let domT = 0, lastStatus = '';
  const tAct = $('t-act'), tDash = $('t-dash');
  function syncDom() {
    if (device === 'touch' && me) {
      const drafting = me.phase === 'draft' || world.over;
      $('touch').hidden = drafting || screen !== 'play';
      const a = world.actFor(me) ?? (me.revokeT > 0 ? 'revoke' : null);
      tAct.hidden = !a;
      if (a) {
        const left = world.tokenLeft(me), cls = a === 'revoke' ? 'pad revoke' : left < Math.min(5, me.accessTtl * 0.4) ? 'pad hot' : left > me.accessTtl * 0.8 ? 'pad idle' : 'pad';
        const on = tAct.classList.contains('on') ? ' on' : '';
        if (tAct.className !== cls + on) { tAct.className = cls + on; tAct.lastElementChild.textContent = a === 'revoke' ? 'REVOKE' : 'REFRESH'; }
      }
      tDash.classList.toggle('cool', me.dashCd > 0.05);
      tDash.classList.toggle('go', me.phase === 'consent' && me.consentLen - me.pt < 0.45);
    }
  }
  function publish() {
    const d = body.dataset, r = rec();
    d.runs = runs; d.stars = Rec.totalStars(r); d.mode = mode; d.best = r.rush;
    d.dialog = document.querySelector('dialog[open]')?.id ?? '';
    if (!me || mode === 'attract') { for (const k of ['phase', 'score', 'jobs', 'left', 'net', 'peers', 'valets', 'offer', 'picked', 'x', 'y']) delete d[k]; return; }
    d.phase = world.over ? 'over' : me.phase; d.score = me.score; d.jobs = me.stats.jobs; d.goal = world.cfg.goal; d.shift = mode === 'rush' ? 'rush' : shiftIdx + 1;
    d.left = Math.ceil(world.left); d.net = mode === 'rush' ? live.status : 'solo'; d.peers = plaza ? plaza.peers.size : 0; d.valets = world.valets.length;
    d.x = Math.round(me.x); d.y = Math.round(me.y);
    d.offer = me.phase === 'draft' ? me.offer.length : 0; d.picked = me.phase === 'draft' ? me.offer.filter(o => o.on).length : 0;
    if (quick) d.todo = me.phase === 'draft' ? me.offer.map((o, i) => (o.need !== o.on ? i + 1 : '')).join('') : '';
  }

  // ---------- main loop ----------
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    input.poll();
    govern(dt);
    if (mode === 'attract') {
      if (!document.querySelector('dialog[open]') || !drawn) {
        acc += dt * (prefs.motion ? 1 : 0.5);
        let n = 0; while (acc >= T.stepSec && n++ < 4) { stepAttract(T.stepSec); acc -= T.stepSec; }
        if (n >= 4) acc = 0;
        attractCam(dt);
        view.draw(); drawn = true;
      }
      return;
    }
    if (screen === 'play') {
      drain();
      let sdt = dt * prefs.speed * (quick ? 2 : 1);
      if (freeze > 0) { freeze -= dt; sdt = 0; }
      else if (slowT > 0) { slowT -= dt; sdt *= world.over ? 1 : T.slowMoScale; }
      acc += sdt;
      let n = 0;
      const max = quick ? 12 : T.maxCatchUpSteps;
      while (acc >= T.stepSec - 1e-6 && n < max) { if (!world.over) tick(T.stepSec); acc -= T.stepSec; n++; }
      if (n >= max) acc = 0;
      if (world.over) { for (const v of world.valets) { v.vx *= 0.9; v.vy *= 0.9; v.dashT = 0; } if ((endT -= dt) <= 0) finish(); }
      view.update(freeze > 0 ? dt * 0.3 : Math.min(sdt, 0.1));
      if (plaza) {
        const s = live.status;
        hud.board = plaza.board({ live: `LIVE · ${plaza.peers.size + 1} valets`, open: 'LIVE · waiting for others', joining: 'Connecting…', offline: 'Offline · bot valets', solo: 'Bot valets' }[s], s === 'live' || s === 'open');
      }
      hud.update(dt);
      const heat = !world.over && (world.fest > 0 || plaza?.raidOn || !!me.stolen || me.combo >= 2 || (world.cfg.time && world.left < 30));
      sound.heat(!!heat);
      syncDom();
      if ((domT -= dt) <= 0 || world.over || quick) { domT = 0.1; publish(); if (hud.lastObj !== lastStatus) { lastStatus = hud.lastObj; $('status').textContent = lastStatus; } }
    } else if (screen === 'results') {
      resultT += dt;
      const k = clamp(resultT / 0.9, 0, 1), v = Math.round(finalScore * (1 - (1 - k) ** 3));
      if (v !== shownScore) { shownScore = v; $('r-score').textContent = fmt(v); if (Math.random() < 0.3) sound.play('count', 0.6); }
      view.update(dt);
      if (k >= 1 && resultT > 3) return;
    } else if (screen === 'brief' || (drawn && screen === 'paused' && !dirtyPause)) return;
    view.draw();
    if (screen === 'play' || screen === 'paused') hud.draw(view.g);
    drawn = true; dirtyPause = false;
  }
  let drawn = false, dirtyPause = false;
  function attractCam(dt) {
    // Drift gently after the lead valet, keeping the scene right of the menu.
    const z = view.baseZoom(), t = view.time;
    if (view.follow) { view.cine = null; const keep = view.me; view.me = plaza.me; view.updateCam(dt); view.me = keep; return; }
    const zz = z * 1.12;
    view.cine = { x: 760 + Math.sin(t * 0.07) * 90 - 60, y: 470 + Math.cos(t * 0.05) * 20, z: zz, k: 2 };
  }
  function govern(dt) {
    if (prefs.quality !== 'auto' || dprCap <= 1 || (devicePixelRatio || 1) <= 1) return;
    perfT += dt; perfN++;
    if (perfT > 3) { if (perfT / perfN > 0.026) { dprCap = Math.max(1, Math.min(dprCap, devicePixelRatio) - 0.5); resize(); } perfT = perfN = 0; }
  }

  addEventListener('resize', () => { resize(); drawn = false; dirtyPause = true; if (screen === 'brief' || screen === 'results') { view.update(0); view.draw(); } });
  lifecycle(() => { input.clear(); if (screen === 'play') pause(); }, () => { last = performance.now(); acc = 0; });

  applyPrefs(); resize();
  toTitle();
  progress.mount({
    hosts: [$('labs-anchor'), $('labs-anchor2')],
    boards: { 'rush-v1': 'Grand Rush', 'shift-v1': 'Best single shift' },
    describe: Rec.describe,
    apply: () => { refreshTitle(); },
    ready: client => live.setClient(client),
  });
  requestAnimationFrame(t => { last = t; frame(t); });

  if (debug) window.gr = {
    get world() { return world; }, get me() { return me; }, get plaza() { return plaza; }, get screen() { return screen; }, get coach() { return coach; },
    view, hud, live, input, prefs, T, F, progress, Rec, begin, brief, toTitle, finish, pause, resume, tick,
    auto(on = true) { pilot = on ? new Bot(world, me, { skill: 1, seed: 2 }) : null; if (!on) { me.slow = 0; me.ix = me.iy = 0; } },
    end(won = true) { world.finish(won); drain(); endT = 0.01; },
    hit(act, arg) { const h = hud.hits.find(h => h.act === act && (arg === undefined || h.arg === arg)); return h && { x: h.x + h.w / 2, y: h.y + h.h / 2 }; },
  };
}
