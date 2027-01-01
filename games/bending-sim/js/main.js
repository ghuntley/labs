import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { F, B, TECH } from './tuning.js';
import { W, H, DT, M, N, RX } from './sim.js';
import { MAPS, SKIRMISH, buildMap } from './maps.js';
import { Battle } from './battle.js';
import { Bot } from './bot.js';
import { Guide } from './guide.js';
import { affinity } from './bend.js';
import { Renderer, LOOKS } from './render.js';
import { View } from './view.js';
import { Hud, $, fmt } from './hud.js';
import { Input, DEFAULT_KEYS } from './input.js';
import { Sound, TITLE_SONG } from './audio.js';
import { cueFor } from './cues.js';
import { Session, randomSeed } from './net.js';
import { showHelp, buildSettings } from './menus.js';
import { blank, validRecord, bank, describe, unlocked, totalStars, bits, codexMask, LIMITS } from './records.js';
import { ELEMENTS, CAUSE_TEXT, SLOT_CSS, SLOT_COL, SLOT_MARK } from './content.js';
import { icon } from './icons.js';
import { clamp } from './util.js';

const params = new URLSearchParams(location.search), body = document.body;

function fail(err) { console.warn(err); $('fatal').hidden = false; body.dataset.screen = 'unsupported'; }
if (params.has('trailer')) { body.classList.add('clean'); import('./trailer.js').then(m => m.boot($('view'), params)).catch(fail); }
else { try { boot(); } catch (err) { if (/webgl2|^shader|^link/.test(String(err?.message))) fail(err); else throw err; } }

function boot() {
  const PREFS = 'bending-sim.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { music: 0.6, sfx: 0.8, muted: false, captions: false, quality: 'auto', ui: 1, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, haptics: true, rings: true, hints: true, toggle: false, snap: true, assist: 1, speed: 1, keys: {} };
  const saved = read(PREFS);
  if (saved && typeof saved === 'object') for (const k in prefs) if (typeof saved[k] === typeof prefs[k] && saved[k] !== null) prefs[k] = saved[k];
  prefs.keys = { ...DEFAULT_KEYS, ...Object.fromEntries(Object.entries(prefs.keys).filter(([k, v]) => k in DEFAULT_KEYS && typeof v === 'string')) };
  const savePrefs = () => storage.set(PREFS, JSON.stringify(prefs));

  const quick = params.has('quick'); let auto = params.has('auto');
  const progress = createProgress('bending-sim', { initial: blank(), valid: validRecord, legacy: () => null });
  let mem = quick ? blank() : null;
  const rec = () => mem ?? progress.data;
  const store = d => { if (mem) mem = d; else progress.checkpoint(d); };

  let touch = matchMedia('(pointer: coarse)').matches;
  body.classList.toggle('touch', touch);

  // ------------------------------------------------------------ renderer
  const qParam = params.get('q');
  const quality = qParam !== null ? clamp(+qParam || 0, 0, 2) : prefs.quality !== 'auto' ? +prefs.quality : touch || Math.min(screen.width, screen.height) < 600 ? 1 : 2;
  const R = new Renderer($('view'), { quality });
  const V = new View(R, prefs);
  const sound = new Sound(prefs);
  // ?q=min is for automated tests on software rendering.
  const lean = qParam === 'min';
  let scaleK = lean ? 0.3 : 1, frames = 0, slowSum = 0;
  if (lean) { V.bakeEvery = 4; V.fx.density = 0.1; R.sparse = true; }

  // ------------------------------------------------------------ state
  let screenName = '', mode = 'none', b = null, me = 0, level = 0, tech = 0, bots = [], acc = 0, last = performance.now();
  let fast = false, endT = 0, banked = false, ranked = true, hitStop = 0, slowmo = 0, pinging = false, strokeTech = -1, toggled = false;
  let guide = null, known = 0, lastRefuse = 0, cheap = false, cheapT = 0, attractT = 0, sandMap = 0, routeT = 0, shownAt = 0, countRaf = 0;
  const cur = { x: W / 2, y: H / 2, on: false, live: false, r: 3, tech: 0 };
  V.cursor = cur; V.pings = [];

  const hud = new Hud(prefs, { tech: i => choose(i, true) });
  const session = new Session({
    onRound: (nb, id, carried) => enterBattle(nb, id, carried),
    opts: quick ? { length: 15, first: 2, results: 8, forgeMul: 0.3 } : {},
    offline: params.has('offline'),
  });

  function resize() {
    const w = innerWidth, h = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, quality === 2 ? 2 : quality === 1 ? 1.5 : 1, Math.sqrt((quality === 2 ? 3.7e6 : 1.6e6) / (w * h)));
    R.resize(w, h, Math.max(0.35, dpr) * scaleK);
    hud.resize(w, h); layout();
  }
  function layout() {
    const portrait = innerWidth / innerHeight < 0.9;
    if (screenName === 'title') { V.inset = portrait ? { top: 0, bottom: innerHeight * 0.42, left: 0, right: 0 } : { top: 0, bottom: 0, left: innerWidth * 0.36, right: 0 }; V.distK = portrait ? 0.8 : 1.0; }
    else {
      const dock = $('dock').offsetHeight || 110;
      document.documentElement.style.setProperty('--dock', Math.round(innerHeight - $('dock').getBoundingClientRect().top) + 'px');
      V.inset = { top: portrait ? 80 : 24, bottom: portrait ? dock + 10 : dock * 0.7, left: 0, right: 0 }; V.distK = portrait ? 0.95 : 0.97;
    }
  }
  const applyUi = () => { document.documentElement.style.setProperty('--ui', prefs.ui); V.rings = prefs.rings; };

  // ------------------------------------------------------------ screens
  function show(name) {
    screenName = name; body.dataset.screen = name;
    for (const s of ['title', 'select', 'result']) $(s).hidden = s !== name;
    $('hud').hidden = !(name === 'play' || name === 'paused');
    body.classList.toggle('playing', name === 'play');
    $('over').hidden = name !== 'play' && name !== 'paused';
    layout(); publish();
  }
  const buzz = ms => { if (F.on.haptics && prefs.haptics && touch && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* unsupported */ } };
  const click = (id, fn, snd = 'click') => $(id).addEventListener('click', e => { sound.play(snd); if (e.detail) e.currentTarget.blur(); fn(e); });

  function nextLevel() { const i = rec().stars.findIndex(s => !s); return i < 0 ? MAPS.length - 1 : i; }
  function refreshTitle() {
    const d = rec(), i = nextLevel(), any = d.runs > 0 || totalStars(d) > 0;
    $('play').querySelector('span').textContent = any ? 'Continue' : 'Begin';
    $('playSub').textContent = `${i + 1}. ${MAPS[i].name}`;
    $('record').textContent = any || d.codex ? `★ ${totalStars(d)} / ${MAPS.length * 3} · ${bits(d.codex)} / ${RX.length} reactions discovered` : '';
    if (screenName === 'select') buildList();
    publish();
  }

  // The title screen watches two masters at work.
  function attract() {
    const def = quick || qParam ? SKIRMISH : [SKIRMISH, SKIRMISH, MAPS[4], MAPS[1]][Math.floor(Math.random() * 4)];
    b = new Battle(def, { seed: quick ? 3 : randomSeed() % 1000, mode: 'coop', first: 1, ward: 0 });
    b.waveMul = 1.5; me = -1; mode = 'none';
    bots = [0, 1].map(i => { b.addPlayer(i, { slot: i, bot: true }); return new Bot(b, i, { skill: 0.9, seed: i + 3, rest: 0.4 }); });
    V.me = -1; V.reset(b); V.guide = null; V.routes = null; V.cursor = null; V.pings = []; attractT = 0;
    hud.reset(null);
  }
  function toTitle() {
    leave();
    for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'labs-panel') d.close();
    if (!quick) progress.menu();
    attract(); show('title'); refreshTitle();
    sound.quiet(); sound.song(TITLE_SONG); sound.mix({ calm: 1, war: 0, soar: 0 });
  }
  function leave() {
    input.clear();
    if (b && !banked && mode !== 'none' && b.seen.size) store(bank(rec(), { seen: b.seen, sandbox: true }));
    session.held = false; session.stop();
    mode = 'none'; bots = []; strokeTech = -1; toggled = false;
  }

  function enterBattle(nb, id, carried) {
    b = nb; me = id; acc = 0; endT = 0; banked = false; hitStop = slowmo = 0; strokeTech = -1; toggled = false; pinging = false;
    guide = new Guide(b);
    known = rec().codex;
    input.clear();
    V.orbit = 0; V.me = id; V.reset(b); V.cursor = cur; V.guide = null; V.routes = null; V.pings = [];
    cur.x = b.temple.x + (b.temple.x < W / 2 ? 14 : -14); cur.y = b.temple.y; cur.on = false; cur.live = false;
    hud.reset(b);
    if (auto && mode !== 'none') { bots = [new Bot(b, me, { skill: 1, rest: 0.3 })]; }
    if (mode === 'coop') { if (!quick) { if (carried) progress.hold(); else progress.start('concord-v1'); } ranked = !carried; }
    const first = mode === 'campaign' && b.def.guide[0] ? b.def.guide[0].tech : mode === 'campaign' ? b.def.teaches[0] : 0;
    if (!carried) choose(first, false);
    if ($('pauseMenu').open && !carried) $('pauseMenu').close();
    if (!(carried && screenName === 'paused')) show('play');
    sound.song(b.def.music ?? 0); sound.mix({ calm: 1, war: 0, soar: 0 });
    if (carried) { if (screenName !== 'paused') hud.toast('Connection lost', 'Carrying on in this valley with an AI ally.', '#ffb35a', { life: 4 }); }
    else if (mode === 'sandbox') hud.banner(b.def.name, 'Chi without limit. Shape the land as you please.', 3);
    else hud.banner(b.def.name, mode === 'coop' ? 'Hold together until dawn, or raze every foundry.' : b.def.sub, 3.4);
  }
  function startLevel(i) {
    leave();
    level = i; mode = 'campaign'; fast = false; syncFast();
    const assist = prefs.assist > 1 ? 1.5 : 1;
    ranked = assist === 1 && prefs.speed === 1;
    const def = MAPS[i];
    const nb = new Battle(def, { seed: quick ? 7 : 1 + (rec().runs % 50), assist, ...(quick ? { first: 1.5, ward: 0, forgeMul: 0.15 } : {}) });
    if (quick) { nb.temple.hp = nb.temple.max = 400; for (const f of nb.forges) f.plates = 1; }
    nb.addPlayer(0, { slot: 0 });
    if (!quick) { if (ranked) progress.start('confluence-v1'); else progress.hold(); }
    bots = [];
    enterBattle(nb, 0, false);
  }
  function startCoop() { leave(); mode = 'coop'; fast = false; bots = []; session.start(); }
  const SANDBOXES = [SKIRMISH, ...MAPS.slice(0, 5)];
  function startSandbox(i = sandMap) {
    leave(); sandMap = i % SANDBOXES.length; mode = 'sandbox'; fast = false; syncFast(); bots = [];
    const nb = new Battle({ ...SANDBOXES[sandMap], guide: [] }, { seed: 5, mode: 'sandbox' });
    nb.addPlayer(0, { slot: 0 });
    if (!quick) progress.hold();
    enterBattle(nb, 0, false);
  }

  // ------------------------------------------------------------ bending intents
  function choose(i, user) {
    i = (i + TECH.length) % TECH.length;
    const changed = i !== tech; tech = i; hud.select(i);
    if (user) { sound.play('select', 0.7, { rate: 0.8 + TECH[i].el * 0.12 + (i % 2) * 0.06, vary: false }); buzz(8); }
    // switching mid-stroke carries straight on with the new technique
    if (user && changed && strokeTech >= 0 && b) { b.release(me, true); begin(cur.x, cur.y, i); }
    publish();
  }
  function pickAt(sx, sy) {
    const p = R.pick(sx, sy); if (!p) return null;
    const m = 6; if (p.x < -m || p.z < -m || p.x > W + m || p.z > H + m) return p.hit ? p : { ...p, out: true };
    return { x: clamp(p.x, 1.5, W - 2.5), z: clamp(p.z, 1.5, H - 2.5) };
  }
  function begin(x, y, t) {
    if (!b || b.over) return;
    // On touch, nudge a tap toward the nearest invader.
    if (touch && F.on.magnetism && prefs.snap && (t === 2 || t === 3 || t === 7)) {
      let best = null, bd = F.touchSnapC;
      for (const u of b.units) { const d = Math.hypot(u.x - x, u.y - y); if (d < bd) { bd = d; best = u; } }
      if (best) { x = best.x; y = best.y; }
    }
    cur.x = x; cur.y = y;
    const pl = b.players.get(me);
    if (!F.on.buffer && pl && !b.canAfford(pl, t)) { refuse('chi'); return; }
    const ok = b.press(me, t, x, y);
    strokeTech = ok || b.players.get(me)?.buf ? t : -1;
    if (ok) buzz(12);
  }
  function end() { if (b && strokeTech >= 0) b.release(me); strokeTech = -1; toggled = false; }
  function pressAt(x, y, alt) {
    if (pinging) { pinging = false; $('bPing').setAttribute('aria-pressed', 'false'); doPing(x, y); return; }
    if (prefs.toggle && toggled) { end(); return; }
    begin(x, y, alt ? tech ^ 1 : tech);
    if (prefs.toggle && strokeTech >= 0) toggled = true;
  }
  function doPing(x, y) { if (mode === 'coop') session.ping(x, y); }
  const worldPerPx = () => (2 * R.cam.dist * Math.tan(R.cam.fov / 2)) / innerHeight;

  const input = new Input($('view'), prefs.keys, {
    active: () => screenName === 'play' && !!b,
    onTouch: t => { if (t !== touch) { touch = t; body.classList.toggle('touch', t); layout(); } },
    hover: (sx, sy) => {
      if (sx === null || sx === undefined) { if (!toggled) cur.on = false; return; }
      const p = pickAt(sx, sy); cur.on = !!p && !p.out;
      if (cur.on) { cur.x = p.x; cur.y = p.z; if (toggled || mode === 'coop') b.move(me, p.x, p.z); }
    },
    press: (sx, sy, alt) => { const p = pickAt(sx, sy); if (!p || p.out) return; cur.on = true; pressAt(p.x, p.z, alt); },
    move: (sx, sy) => { const p = R.pick(sx, sy); if (!p) return; cur.x = clamp(p.x, 1.5, W - 2.5); cur.y = clamp(p.z, 1.5, H - 2.5); if (strokeTech >= 0) b.move(me, cur.x, cur.y); },
    release: cancel => { if (toggled && !cancel) return; end(); },
    keyPress: () => { cur.on = true; pressAt(cur.x, cur.y, false); },
    cursorKey: (dx, dy, dt) => {
      const sp = F.keyCursorPerS * dt / Math.sqrt(V.zoom), c = Math.cos(V.yaw), s = Math.sin(V.yaw);
      cur.on = true; cur.x = clamp(cur.x + (dx * c + dy * s) * sp, 1.5, W - 2.5); cur.y = clamp(cur.y + (-dx * s + dy * c) * sp, 1.5, H - 2.5);
      if (strokeTech >= 0 || mode === 'coop') b.move(me, cur.x, cur.y);
      if (V.tzoom > 1.05) { V.tcx += (cur.x - V.tcx) * Math.min(1, dt * 3); V.tcz += (cur.y - V.tcz) * Math.min(1, dt * 3); V.clampCam(); }
    },
    pan: (dx, dy) => { const k = worldPerPx(); V.pan(-dx * k, -dy * k / Math.sin(R.cam.pitch)); V.cx = V.tcx; V.cz = V.tcz; },
    zoom: (k, sx, sy) => { const p = R.pick(sx, sy); V.zoomBy(k, p?.x, p?.z); },
    pingAt: (sx, sy) => { const p = pickAt(sx, sy); if (p && !p.out) doPing(p.x, p.z); },
    action,
    menuKey: (e, a) => {
      if (a === 'mute') return toggleMute();
      if (e.code === 'Escape' && screenName === 'select') { sound.play('back'); show('title'); }
      if ((e.code === 'Enter' || e.code === 'Space') && !(e.target instanceof HTMLButtonElement)) {
        if (screenName === 'title') { e.preventDefault(); $('play').click(); }
        else if (screenName === 'result' && performance.now() - shownAt > 600) { e.preventDefault(); (!$('next').hidden ? $('next') : !$('again').hidden ? $('again') : $('home')).click(); }
      }
    },
  });
  function action(a) {
    if (a[0] === 't' && a.length === 2) return choose(+a[1], true);
    switch (a) {
      case 'prev': return choose(tech - 1, true);
      case 'nextT': return choose(tech + 1, true);
      case 'ascend': if (!b.tryAscend(me)) refuse('ascend'); return;
      case 'ping': return doPing(cur.x, cur.y);
      case 'zin': return V.zoomBy(1.3, cur.on ? cur.x : undefined, cur.y);
      case 'zout': return V.zoomBy(1 / 1.3);
      case 'fast': if (mode !== 'coop') { fast = !fast; syncFast(); } return;
      case 'wave': if (mode === 'campaign' && !b.over && b.waveT > 1 && !b.queue.length) { b.gain(me, 0, Math.floor(b.waveT) * 5); b.waveT = 0.05; } return;
      case 'codex': return openHelp();
      case 'mute': return toggleMute();
      case 'pause': return pause();
    }
  }
  function syncFast() { $('bFast').setAttribute('aria-pressed', String(fast)); }
  function refuse(why) {
    const now = performance.now(); if (now - lastRefuse < F.refuseGapMs) return; lastRefuse = now;
    sound.play('refuse', 0.6); buzz(30);
    if (why === 'ascend') { const el = $('bAscend'); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); hud.float(b.temple.x, b.temple.y, 'Chain reactions to fill Harmony', '#9fe8ff', 1, 14); }
    else { hud.nope(tech); hud.float(cur.x, cur.y, 'Not enough chi', '#ffb38a', 1); }
  }
  function toggleMute() { prefs.muted = !prefs.muted; savePrefs(); sound.apply(); syncMute(); }
  function syncMute() { for (const id of ['mute', 'bMute']) { $(id).innerHTML = icon(prefs.muted ? 'mute' : 'sound'); $(id).setAttribute('aria-pressed', String(prefs.muted)); } }

  // ------------------------------------------------------------ pause & dialogs
  function pause() {
    if (screenName !== 'play' || !b) return;
    input.clear(); end(); if (!b.mirror) b.release(me, true);
    show('paused'); sound.quiet();
    if (mode === 'coop') session.suspend();
    $('restart').hidden = mode === 'coop';
    $('restart').textContent = mode === 'sandbox' ? 'Reset valley' : 'Restart valley';
    $('pauseGoal').textContent = mode === 'sandbox' ? 'The sandbox will keep until you return.' : mode === 'coop' ? 'You step out of the shared valley while paused.' : `${b.def.name}: destroy ${b.forges.filter(f => !f.dead).length} more ${b.forges.filter(f => !f.dead).length === 1 ? 'foundry' : 'foundries'}. ${b.def.goal.text}.`;
    $('pauseMenu').showModal();
  }
  function resume() {
    if (screenName !== 'paused') return;
    if ($('pauseMenu').open) $('pauseMenu').close();
    show('play'); last = performance.now();
    if (mode === 'coop') session.resume();
  }
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  $('pauseMenu').addEventListener('close', () => { if (screenName === 'paused') resume(); });
  let helpTab = 'basics', helpPaused = false;
  const codexNow = () => rec().codex | (b && mode !== 'none' ? codexMask(b.seen) : 0);
  function openHelp(tab) {
    if (tab) helpTab = tab;
    helpPaused = screenName === 'play';
    if (helpPaused) { input.clear(); end(); sound.quiet(); }
    showHelp(helpTab, codexNow(), prefs.keys); $('helpMenu').showModal();
  }
  for (const t of document.querySelectorAll('#helpMenu [data-tab]')) t.onclick = () => { sound.play('click'); helpTab = t.dataset.tab; showHelp(helpTab, codexNow(), prefs.keys); };
  $('helpMenu').addEventListener('close', () => { helpPaused = false; last = performance.now(); });
  function openSettings() {
    buildSettings(prefs, k => {
      savePrefs(); sound.apply(); applyUi();
      if (k === 'muted') syncMute();
      if (k === 'keys') { input.keys = prefs.keys; hud.labels(); }
      if (k === 'ui') layout();
      if (k === 'hints' && !prefs.hints) { V.guide = null; hud.guide(null); }
    });
    $('settingsMenu').showModal();
  }
  for (const c of document.querySelectorAll('[data-close]')) c.onclick = () => { sound.play('back'); c.closest('dialog').close(); };

  // ------------------------------------------------------------ results
  function finish() {
    if (banked) return; banked = true;
    input.clear(); end(); sound.quiet();
    const o = b.over, p = b.players.get(me), coop = mode === 'coop';
    const before = rec(), score = Math.min(LIMITS.score, Math.round(b.score));
    const after = bank(before, { level, won: o.won, stars: o.stars, score, kills: coop ? p?.kills ?? 0 : b.kills, seen: b.seen, coop });
    const prevBest = coop ? before.coop : before.best[level];
    if (mem) mem = after;
    else if (ranked) progress.finish((o.won || coop) && score > 0 ? score : null, after);
    else progress.checkpoint(after);
    // result card
    const finale = !coop && level === MAPS.length - 1;
    $('result').classList.toggle('lost', !o.won);
    $('resKicker').textContent = b.def.name;
    $('resTitle').textContent = o.won ? (o.why === 'dawn' ? 'Dawn breaks' : finale ? 'The world is whole' : 'Victory') : 'The temple has fallen';
    $('resStars').innerHTML = coop || !o.won ? '' : stars(o.stars);
    const left = b.forges.filter(f => !f.dead);
    const leakBy = Object.entries(b.leakBy || {}).sort((x, y) => y[1] - x[1])[0];
    $('resWhy').textContent = o.won
      ? (coop ? (o.why === 'dawn' ? 'You held the valley through the night.' : 'Together you unmade every foundry.') : [o.stars < 3 && b.temple.hp < b.temple.max * 0.6 ? 'Keep the temple above 60% for another star.' : '', b.goalProgress() < b.def.goal.n ? `For another star: ${b.def.goal.text.toLowerCase()} (${b.goalProgress()}/${b.def.goal.n}).` : '', finale ? 'Every valley is free. The Concord will think twice.' : ''].filter(Boolean).join(' ') || 'A flawless defence.')
      : `${leakBy ? `${UNIT_PLURAL[leakBy[0]] || 'Invaders'} did the most harm. ` : ''}${left.length ? `${left.map(f => f.name).slice(0, 2).join(' and ')} still stood.` : ''} ${TIPS[Math.floor(Math.random() * TIPS.length)]}`;
    $('resBest').textContent = (o.won || coop) && score > prevBest && prevBest > 0 ? 'New best!' : !ranked && !coop ? 'Assisted run · unranked' : prevBest ? `Best ${fmt(Math.max(prevBest, o.won || coop ? score : 0))}` : '';
    const top = Object.entries(b.byCause).sort((x, y) => y[1] - x[1])[0];
    const t = Math.round(o.t);
    const stats = coop ? [['Foes felled', b.kills], ['Your kills', p?.kills ?? 0], ['Waves', b.wave], ['Reactions', b.seen.size], ['Temple', Math.round(b.temple.hp / b.temple.max * 100) + '%'], ['Time', `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`]]
      : [['Foes felled', b.kills], ['Mostly', top[1] ? CAUSE_TEXT[top[0]] : '—'], ['Reactions', b.seen.size], ['Temple', Math.round(b.temple.hp / b.temple.max * 100) + '%'], ['Time', `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`], ['Bonus', fmt((o.bonusHp || 0) + (o.bonusTime || 0))]];
    $('resStats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const ol = $('resAllies'); ol.textContent = '';
    if (coop) for (const q of [...b.players.values()].sort((x, y) => y.score - x.score)) {
      const li = document.createElement('li'); li.innerHTML = '<span></span><span></span><b></b>';
      li.children[0].textContent = SLOT_MARK[q.slot % 4]; li.children[0].style.color = SLOT_CSS[q.slot % 4];
      li.children[1].textContent = q.id === me ? 'You' : q.name || 'Ally'; li.children[2].textContent = fmt(q.score); ol.append(li);
    }
    $('next').hidden = coop ? !session.canSkip : !o.won || finale;
    $('next').textContent = coop ? 'Next valley now' : `Next: ${MAPS[level + 1]?.name ?? ''}`;
    $('again').hidden = coop; $('again').textContent = o.won ? 'Play again' : 'Try again';
    $('again').classList.toggle('primary', !o.won);
    $('resNext').textContent = '';
    const num = $('resScore').querySelector('b'); num.dataset.v = score;
    cancelAnimationFrame(countRaf);
    const t0 = shownAt = performance.now(); let tickAt = 0;
    const roll = now => { const k = F.on.countUp ? Math.min(1, (now - t0) / (F.countUpS * 1000)) : 1; num.textContent = fmt(score * (1 - (1 - k) ** 3)); if (k < 1) { if (now - tickAt > 70) { tickAt = now; sound.play('tick', 0.5); } countRaf = requestAnimationFrame(roll); } };
    roll(t0);
    if ($('helpMenu').open) $('helpMenu').close();
    show('result');
    sound.mix({ calm: 0.6, war: 0, soar: 0 });
  }
  const stars = n => `<span class="stars" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => icon('star', i < n ? '' : 'off')).join('')}</span>`;

  // ------------------------------------------------------------ level select
  const thumbs = [];
  function thumb(i) {
    if (thumbs[i]) return thumbs[i];
    const def = MAPS[i], s = buildMap(def, 1), L = LOOKS[def.sky], c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), img = g.createImageData(W, H), hex = v => [v >> 16 & 255, v >> 8 & 255, v & 255];
    const cols = { [M.SOIL]: hex(L.soil), [M.SAND]: hex(L.sand), [M.ROCK]: hex(L.rock), [M.BASALT]: [60, 56, 60] }, grass = hex(L.grass), deep = hex(L.deep), sh = hex(L.shallow);
    for (let k = 0; k < N; k++) {
      let col = cols[s.mat[k]] || cols[M.ROCK];
      if (s.veg[k] > 0.1) col = grass.map(v => v * (s.veg[k] > 0.5 ? 0.62 : 1.05));
      if (s.snow[k] > 0.3) col = s.veg[k] > 0.5 ? [90, 120, 110] : [225, 232, 240];
      if (s.w[k] > 0.1) { const d = Math.min(1, s.w[k] / 3); col = sh.map((v, j) => v + (deep[j] - v) * d); }
      if (s.ice[k] > 0) col = [160, 205, 235];
      if (s.lava[k] > 0) col = [255, 120, 30];
      const sl = k % W > 0 && k >= W ? clamp(1 + (s.h[k] - s.h[k - W - 1]) * 0.35, 0.55, 1.4) : 1;
      for (let j = 0; j < 3; j++) img.data[k * 4 + j] = col[j] * (s.w[k] > 0.1 ? 1 : sl);
      img.data[k * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const dot = (x, y, f) => { g.fillStyle = '#000a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.fillStyle = f; g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); };
    dot(def.temple[0], def.temple[1], '#6ff0d0'); def.forges.forEach(f => dot(f.x, f.y, '#ff5030'));
    return (thumbs[i] = `url(${c.toDataURL()})`);
  }
  function buildList() {
    const list = $('levelList'), d = rec(); list.textContent = '';
    MAPS.forEach((m, i) => {
      const open = unlocked(d, i) || params.has('unlock'), el = document.createElement('button');
      el.className = 'level'; el.disabled = !open; el.dataset.level = i;
      el.innerHTML = `<div class="thumb"></div><div class="in"><h3><span><i>${['I', 'II', 'III', 'IV', 'V', 'VI'][i]}</i>${m.name}</span></h3><p>${open ? m.sub : 'Free the previous valley to enter.'}</p><div class="meta"><span class="els">${[...new Set(m.teaches)].slice(0, 4).map(t => `<span style="color:${ELEMENTS[TECH[t].el].col}">${icon(TECH[t].id)}</span>`).join('')}</span>${open ? (d.best[i] ? `<span>${fmt(d.best[i])}</span>` : '') + stars(d.stars[i]) : icon('lock')}</div></div>`;
      el.onclick = () => { sound.play('click'); startLevel(i); };
      list.append(el);
      setTimeout(() => { if (el.isConnected) el.querySelector('.thumb').style.backgroundImage = thumb(i); }, thumbs[i] ? 0 : 30 + i * 30);
    });
  }

  // ------------------------------------------------------------ wiring
  click('play', () => startLevel(nextLevel()));
  click('coop', startCoop);
  click('sandbox', () => startSandbox());
  click('valleys', () => { buildList(); show('select'); });
  click('selectBack', () => show('title'), 'back');
  click('help', () => openHelp()); click('pauseHelp', () => openHelp()); click('bCodex', () => openHelp(b?.seen.size ? 'codex' : undefined));
  click('settings', openSettings); click('pauseSettings', openSettings);
  click('mute', toggleMute); click('bMute', toggleMute);
  click('bPause', pause); click('resume', resume);
  click('restart', () => { screenName = 'play'; $('pauseMenu').close(); if (mode === 'sandbox') startSandbox(); else startLevel(level); });
  click('quit', () => { screenName = 'leaving'; $('pauseMenu').close(); toTitle(); }, 'back');
  click('next', () => (mode === 'coop' ? session.skip() : startLevel(level + 1)));
  click('again', () => startLevel(level));
  click('home', toTitle, 'back');
  click('bZoomIn', () => V.zoomBy(1.3)); click('bZoomOut', () => V.zoomBy(1 / 1.3));
  click('bFast', () => action('fast'));
  click('bPing', () => { pinging = !pinging; $('bPing').setAttribute('aria-pressed', String(pinging)); });
  click('guideSkip', () => { guide.skip(); V.guide = null; hud.guide(null); });
  $('bAscend').addEventListener('click', () => action('ascend'));
  const sb = $('sandboxBar');
  const march = (kinds, n) => { const f = b.def.forges[Math.floor(Math.random() * b.def.forges.length)]; for (let i = 0; i < n; i++) b.spawn(kinds[i % kinds.length], f.x + (Math.random() - 0.5) * 8, f.y + (Math.random() - 0.5) * 8); };
  for (const [label, fn] of [['Send soldiers', () => march(['grunt', 'grunt', 'runner', 'shield'], 12)], ['Send a Colossus', () => march(['golem', 'kite', 'kite'], 3)], ['Call a storm', () => { b.sim.cloud.fill(2.6); for (let i = 0; i < b.sim.charge.length; i++) b.sim.charge[i] = 1.8; }], ['Next valley', () => startSandbox(sandMap + 1)], ['Reset valley', () => startSandbox()]]) {
    const el = document.createElement('button'); el.textContent = label; el.onclick = e => { sound.play('click'); if (e.detail) el.blur(); fn(); }; sb.append(el);
  }

  // ------------------------------------------------------------ per-frame logic
  function onEvent(e) {
    V.handle(e);
    if (mode === 'none') return;
    const mine = e.o === me;
    let isKnown = true;
    if (e.k === 'rx') { isKnown = !!(known & (1 << e.r)); known |= 1 << e.r; }
    if (e.k === 'refuse' || e.k === 'empty') { if (mine) { refuse(e.why); if (e.k === 'empty' || !b.players.get(me)?.s) { strokeTech = -1; toggled = false; } } return; }
    hud.handle(e, me, isKnown);
    const pan = e.x !== undefined ? clamp((R.project(e.x, 5, e.y)[0] / innerWidth) * 2 - 1, -1, 1) * 0.7 : 0;
    sound.cue(cueFor(e, isKnown), pan, e.k === 'cast' && !mine ? 0.35 : 1);
    if (e.k === 'rx' && isKnown && !e.minor && mine) sound.chime(0.25);
    if (e.k === 'kill' && mine && e.cause !== 'raw') sound.chime(0.12);
    if (e.k === 'leak') { b.leakBy ||= {}; if (e.kind) b.leakBy[e.kind] = (b.leakBy[e.kind] || 0) + e.dmg; buzz(25); }
    if (e.k === 'cast' && mine) guide.cast(e.tech);
    if (e.k === 'ping') V.pings.push({ x: e.x, y: e.y, t: 3, c: SLOT_COL[e.o % 4] || SLOT_COL[0] });
    const solo = mode !== 'coop';
    if (e.k === 'plate' || e.k === 'fshock') { if (solo && F.on.hitStop) hitStop = F.hitStopS; buzz(60); }
    if (e.k === 'razed') { if (solo && F.on.slowmo) slowmo = F.slowmoS; buzz([40, 40, 80]); }
    if (e.k === 'ascend') buzz([30, 30, 30]);
  }

  function guidance(dt) {
    const gd = mode !== 'campaign' || !prefs.hints || !F.on.hints || b.over || auto ? null : guide.update(dt);
    V.guide = gd; hud.guide(gd, touch);
  }

  function ambience() {
    const s = b.sim, p = b.players.get(me), st = p?.s, el = st ? TECH[st.tech].el : -1;
    const flow = clamp(s.stats.flow / 6000, 0, 0.25);
    sound.bed('bedWater', (el === 0 && st.tech === 0 ? 0.5 : 0) + flow);
    sound.bed('bedEarth', el === 1 ? 0.55 : 0);
    sound.bed('bedFire', Math.min(0.8, (el === 2 ? 0.5 : 0) + s.stats.burning / 900));
    sound.bed('bedAir', (el === 3 ? 0.5 : 0) + Math.min(0.4, s.vortices.length * 0.25) + 0.05);
    sound.bed('bedRain', Math.min(0.5, s.stats.rain * 2 + s.stats.steam / 400));
    const danger = b.units.length;
    sound.mix(b.over ? { calm: 0.5, war: 0, soar: 0 } : { calm: 1, war: danger > 3 || b.ascend > 0 ? 1 : danger ? 0.5 : 0, soar: b.ascend > 0 || b.combo >= 3 ? 1 : danger > 14 ? 0.6 : 0 });
  }

  function stepGame(dt) {
    let k = 1;
    if (mode !== 'coop') {
      k = (mode === 'campaign' ? prefs.speed : 1) * (fast ? 2 : 1) * (quick && auto ? 5 : 1);
      if (hitStop > 0) { hitStop -= dt; k = 0; }
      else if (slowmo > 0) { slowmo -= dt; k *= F.slowmoScale + (1 - F.slowmoScale) * Math.max(0, 1 - slowmo / (F.slowmoS * 0.5)); }
    }
    const sdt = dt * k;
    if (mode === 'coop') {
      if (quick && auto && session.local) { for (let i = 0; i < 4; i++) { for (const bt of bots) bt.update(dt); session.step(dt); drain(); } }
      for (const bt of bots) bt.update(dt);
      const before = b; session.step(dt); if (b !== before) return 0;
    } else {
      acc = Math.min(acc + sdt, DT * F.maxStepsPerFrame * Math.max(1, k) * (lean ? 2 : 1));
      while (acc >= DT) {
        acc -= DT;
        for (const bt of bots) bt.update(DT);
        for (const u of b.units) { u.px = u.x; u.py = u.y; }
        b.step(); drain();
      }
    }
    drain();
    return sdt;
  }
  function drain() { if (!b.events.length) return; const evs = b.events.splice(0); for (const e of evs) onEvent(e); }

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    const dt = Math.min(lean ? 0.25 : F.maxFrameS, raw);
    if (!b || document.hidden) return;
    govern(raw);
    let vdt = dt;
    if (screenName === 'play' && !(helpPaused && mode !== 'coop')) {
      input.poll(dt);
      vdt = stepGame(dt);
      const p = b.players.get(me);
      if (strokeTech >= 0 && p && !p.s && !p.buf) { strokeTech = -1; toggled = false; }
      cur.tech = strokeTech >= 0 ? strokeTech : tech; cur.live = strokeTech >= 0;
      cur.r += ((TECH[cur.tech].r * (b.ascend > 0 ? B.ascendRadius : 1)) - cur.r) * (1 - Math.exp(-20 * dt));
      cur.bad = !!p && strokeTech < 0 && !b.canAfford(p, tech); cur.a = strokeTech >= 0 ? 0.45 : 0.85;
      if ((cheapT -= dt) < 0) { cheapT = 0.25; cheap = cur.on && b.mode !== 'sandbox' && affinity(b.sim, cur.tech, cur.x, cur.y) > 0.3; ambience(); publish(); }
      // preview the invaders' road before each wave
      if (mode === 'campaign' && !b.over && (b.wave === 0 || (b.waveT < 5 && !b.units.length))) { if ((routeT -= dt) < 0 || !V.routes) { routeT = 1; V.routes = b.fronts().map(f => b.nav.route(f.x, f.y)); } } else V.routes = null;
      V.pings = V.pings.filter(q => (q.t -= dt) > 0);
      guidance(dt);
      if (b.over) {
        endT += dt; V.guide = null;
        if (endT > (quick ? 0.6 : mode === 'coop' ? 2.5 : F.endDelayS)) finish();
      }
    } else if (screenName === 'result') {
      if (mode === 'coop') { session.step(dt); if (screenName === 'result') { drain(); setNext(); } }
      else if (b.overT < 8) vdt = stepGame(dt);
    } else if (mode === 'none') {
      attractT += dt;
      if (screenName === 'title' || screenName === 'select') {
        acc = Math.min(acc + dt, 0.1);
        while (acc >= DT) { acc -= DT; for (const bt of bots) bt.update(DT); for (const u of b.units) { u.px = u.x; u.py = u.y; } b.step(); b.temple.hp = b.temple.max; drain(); }
        V.orbit = Math.sin(attractT * 0.05) * 0.35 * (calm ? 0 : 1);
        if (b.over || attractT > 150) attract();
      }
    } else vdt = 0;
    if (screenName === 'paused' || (helpPaused && mode !== 'coop')) { if (now - (frame.idle || 0) < 250) return; frame.idle = now; vdt = 0; }
    V.frame(vdt, b.mirror ? 1 : clamp((mode === 'coop' ? session.local?.acc ?? 0 : acc) / DT, 0, 1));
    if (!$('hud').hidden) {
      hud.update(vdt || (screenName === 'play' ? dt : 0), me, mode === 'coop' ? { net: session.status, humans: session.humans, cheap } : { cheap });
      hud.drawOverlay(vdt, V, me);
    }
  }
  function setNext() { const s = `Next valley in ${Math.ceil(session.wait)}s`; if ($('resNext').textContent !== s) $('resNext').textContent = s; $('next').hidden = !session.canSkip; }

  // Trade resolution for frame rate when frames run long.
  function govern(raw) {
    if (!F.on.dynRes || qParam !== null || raw > 0.5) return;
    slowSum += raw; frames++;
    if (slowSum < 2) return;
    const avg = slowSum / frames; slowSum = frames = 0;
    if (avg > 1 / 30 && scaleK > 0.55) { scaleK = Math.max(0.55, scaleK - 0.15); V.fx.density = Math.max(0.3, V.fx.density - 0.2); if (scaleK < 0.75) R.post.tilt = 0; resize(); }
  }

  function publish() {
    const d = body.dataset, r = rec();
    d.mode = mode; d.stars = totalStars(r); d.codex = bits(r.codex); d.runs = r.runs; d.wins = r.wins;
    if (!b || mode === 'none') { for (const k of ['hp', 'chi', 'score', 'units', 'wave', 'forges', 'level', 'net', 'peers', 'over', 'tech', 'bending', 'kills', 'seen', 'maxhp', 'strokes', 'auto', 'live']) delete d[k]; return; }
    const p = b.players.get(me);
    Object.assign(d, { hp: Math.ceil(b.temple.hp), chi: Math.floor(p?.chi ?? 0), score: Math.round(b.score), units: b.units.length, wave: b.wave, forges: b.forges.filter(f => !f.dead).length, level, tech: TECH[tech].id, bending: p?.s ? 1 : 0, kills: b.kills, seen: b.seen.size, over: b.over ? (b.over.won ? 'won' : 'lost') : '', net: mode === 'coop' ? session.status : 'off', peers: Math.max(0, b.players.size - 1), maxhp: b.temple.max, strokes: b.stats.strokes, auto: bots.length ? 1 : 0, live: b.mirror ? 1 : 0 });
  }

  // ------------------------------------------------------------ lifecycle
  addEventListener('resize', resize);
  lifecycle(() => { input.clear(); if (screenName === 'play') pause(); }, () => { last = performance.now(); });
  $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); });
  $('view').addEventListener('webglcontextrestored', () => location.reload());

  applyUi(); syncMute(); resize();
  toTitle();
  if (params.has('level')) startLevel(clamp(+params.get('level') || 0, 0, MAPS.length - 1));
  requestAnimationFrame(t => { last = t; frame(t); });

  if (params.has('debug') || quick) window.ff = { get b() { return b; }, get me() { return me; }, get screen() { return screenName; }, V, R, hud, session, input, cur, startLevel, startCoop, startSandbox, publish, prefs, Battle, Bot, sound,
    pilot(on = true) { auto = on; bots = on && b && mode !== 'none' ? [new Bot(b, me, { skill: 1, rest: 0.3 })] : []; if (!on && b) b.release(me, true); publish(); } };
  if (!quick || params.has('online')) progress.mount({
    hosts: [$('boardHost'), $('boardHost2')],
    boards: { 'confluence-v1': 'Best valley score', 'concord-v1': 'Best co-op defence' },
    describe, apply: () => refreshTitle(), ready: client => session.setClient(client),
  });
}
const UNIT_PLURAL = { grunt: 'Legionaries', runner: 'Outriders', shield: 'Bulwarks', brand: 'Cinder Adepts', sapper: 'Sappers', kite: 'Kite Lancers', golem: 'Iron Colossi' };
const TIPS = ['Mud and walls buy time for chi to return.', 'Freeze a column, then shatter it with a single pillar.', 'Reactions refund chi: fight with consequences.', 'A raised wall across the road forces a longer march.', 'Draw water from a lake rather than conjuring it.'];
