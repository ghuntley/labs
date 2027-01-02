// Boots the game and runs its menus, saves and frame loop.
import { View, QUALITY, LEVELS, prepare } from './view.js';
import { lib } from './lib.js';
import { Controls, ACTIONS, DEFAULT_KEYS, keyName } from './controls.js';
import { Hud, $ } from './hud.js';
import { Mixer } from './voice.js';
import { open } from './session.js';
import { assets } from './assets.js';
import { ACTS, CHAPTERS, chapter } from '../core/chapters.js';
import { loadChapter, content } from '../core/content.js';
import { DIFF, ON } from '../core/tuning.js';
import * as save from '../core/save.js';
import { devChapter, backdrop, bench } from './dev.js';

const Q = new URLSearchParams(location.search);
// ?demo=1 plays quickly on autopilot for automated checks, saving and joining the audience as usual.
const DEMO = Q.has('demo'), AUTO = Q.has('auto') || DEMO, QUICK = Q.has('quick') || DEMO, DEV = ['play', 'set', 'cast', 'model', 'fx'].some(k => Q.has(k));
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { quality: 'auto', diff: 1, voice: 1, music: 0.7, sfx: 0.8, muted: false, subs: true, subSize: 1, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, focus: true, timing: true, assist: false, hold: false, autoTalk: true, laugh: true, sens: 1, invert: false, invertFly: false, rumble: true, live: true, ...(store.get('spaceballs.prefs') || {}) };
prefs.keys = { ...DEFAULT_KEYS, ...(prefs.keys || {}) };

let V, ctl, hud, mix, S = null, screen = 'boot', back = 'menu', run = 0, live = null, bg = null, last = 0;
let mem = save.blank();
let progress = { get data() { return mem; }, checkpoint(d) { mem = d; }, hold() {}, menu() {}, start() {}, finish(s, d) { if (d) mem = d; } };
const fmt = n => '$' + Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const SCREENS = ['boot', 'menu', 'scenes', 'settings', 'help', 'credits', 'paused', 'loading', 'results'];

function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== name;
  hud.open(name === 'play'); ctl.on = name === 'play'; ctl.clear();
  if (name !== 'play' && ctl.device !== 'touch') { const b = [...$(name).querySelectorAll('button')].find(b => !b.hidden && b.offsetParent); b?.focus({ preventScroll: true }); }
}
function applyPrefs() {
  store.set('spaceballs.prefs', prefs); mix.apply();
  Object.assign(V.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, focus: prefs.focus ? 1 : 0 });
  ON.laugh = prefs.laugh; document.documentElement.style.setProperty('--sub', prefs.subSize);
  const want = Q.get('q') || (prefs.quality === 'auto' ? V.R.auto : prefs.quality); if (QUALITY[want] && want !== V.R.level) { V.setQuality(want); resize(); }
  if (S) { const g = S.g; g.assist = prefs.assist; g.timing = prefs.timing; g.autoTalk = prefs.autoTalk; g.o.holdToMash = prefs.hold; }
}
function resize() { const w = innerWidth, h = innerHeight; V.resize(w, h, devicePixelRatio || 1); hud.resize(w, h); if (S) S.g.aspect = w / h; if (bg) bg.g.aspect = w / h; }

// ------------------------------------------------------------ menus
function refresh() {
  const d = progress.data, on = save.started(d);
  $('mContinue').hidden = !on; $('mPlay').classList.toggle('big', !on); $('mPlay').textContent = on ? 'Start from the top' : 'Start the movie';
  if (on) $('mContinue').textContent = `Continue: ${chapter(save.resume(d).ch).title}`;
  $('mStats').textContent = on ? `${save.countBits(d.done)} of ${CHAPTERS.length} chapters · ${fmt(d.bank)} box office · ${save.countBits(d.merch)} merch found` : 'Thirty chapters. One very long spaceship.';
}
function toMenu() {
  stop(); progress.menu(); refresh(); show('menu'); mix.music('theme'); mix.ambience('none');
  if (!bg) startBackdrop();
}
async function startBackdrop() {
  const id = ++run;
  try { const s = await open(V, 'menu', { chapter: backdrop(), auto: true }); if (id !== run) return; bg = s; await s.start(0); } catch (e) { console.error(e); }
}
function stop() { run++; if (S) { S.close(); S = null; } if (bg) { bg.close(); bg = null; } mix.hush(); mix.stopLoops(); mix.pause(false); live?.leave(); }

function sceneList() {
  const box = $('sceneList'), d = progress.data; box.textContent = ''; let opening = null; delete box.dataset.opening;
  for (const a of ACTS) {
    box.append(el('div', 'act', a.title)); const grid = el('div', 'grid'); box.append(grid);
    for (const c of CHAPTERS.filter(c => c.act === a.id)) {
      const b = el('button', 'chap' + (save.bit(d.done, c.i) ? ' done' : '') + (save.started(d) && d.ch === c.i ? ' here' : '')); b.dataset.ch = c.id;
      b.append(el('span', 'n', `${c.i + 1}${save.bit(d.done, c.i) ? ' ✓' : ''}${save.bit(d.merch, c.i) ? ' ★ merch' : ''}`), el('b', '', c.title), el('small', '', c.blurb));
      b.onclick = async () => {
        if (opening === c.id) return;
        mix.sfx('click'); const was = box.querySelector('.subscenes'); const same = was?.dataset.ch === c.id; was?.remove(); opening = null; delete box.dataset.opening; if (same) return;
        // only the last chapter asked for opens, however long it takes to load
        opening = box.dataset.opening = c.id;
        let ch; try { ({ ch } = await loadChapter(c.id)); } catch (e) { if (opening === c.id) { opening = null; delete box.dataset.opening; } throw e; }
        if (opening !== c.id) return; opening = null; delete box.dataset.opening;
        if (ch.scenes.length < 2) return launch(c.id, 0);
        const sub = el('div', 'subscenes'); sub.dataset.ch = c.id;
        ch.scenes.forEach((s, i) => { const k = el('button', i ? '' : 'big', i ? `${i + 1}. ${s.title || s.id}` : `▶ ${s.title || 'Play'}`); k.onclick = () => launch(c.id, i); sub.append(k); });
        b.after(sub); sub.firstChild.focus({ preventScroll: true }); sub.scrollIntoView({ block: 'nearest' });
      };
      grid.append(b);
    }
  }
}

function settings() {
  const box = $('setList'); box.textContent = '';
  const head = t => box.append(el('h3', '', t));
  const row = (t, inp) => { const l = el('label', 'set'); l.append(el('span', '', t), inp); box.append(l); inp.onchange = inp.oninput = () => { applyPrefs(); }; return inp; };
  const range = (t, k, lo = 0, hi = 1, st = 0.05) => { const i = el('input'); Object.assign(i, { type: 'range', min: lo, max: hi, step: st, value: prefs[k] }); i.dataset.k = k; row(t, i); i.oninput = () => { prefs[k] = +i.value; applyPrefs(); }; };
  const check = (t, k) => { const i = el('input'); i.type = 'checkbox'; i.checked = prefs[k]; i.dataset.k = k; row(t, i); i.onchange = () => { prefs[k] = i.checked; applyPrefs(); }; };
  const pick = (t, k, opts) => { const s = el('select'); s.dataset.k = k; for (const [v, n] of opts) { const o = el('option', '', n); o.value = v; s.append(o); } s.value = prefs[k]; row(t, s); s.onchange = () => { prefs[k] = typeof prefs[k] === 'number' ? +s.value : s.value; applyPrefs(); }; };
  head('Play'); pick('Difficulty', 'diff', DIFF.map((d, i) => [i, d.name])); check('Land punchlines on the beat', 'timing'); check('Timing assist', 'assist'); check('Hold instead of mashing', 'hold'); check('Dialogue advances by itself', 'autoTalk'); check('Join the live studio audience', 'live');
  head('Sound'); range('Voices', 'voice'); range('Music', 'music'); range('Effects', 'sfx'); check('Mute everything', 'muted'); check('Studio laughter', 'laugh'); check('Subtitles', 'subs'); range('Subtitle size', 'subSize', 0.8, 1.5);
  head('Picture'); pick('Quality', 'quality', [['auto', `Auto (${QUALITY[V.R.auto].name})`], ...LEVELS.map(l => [l, QUALITY[l].name])]); range('Camera shake', 'shake'); range('Flashes', 'flash'); range('Camera motion', 'motion'); check('Depth of field', 'focus');
  head('Controls'); range('Look sensitivity', 'sens', 0.3, 2.5); check('Invert look', 'invert'); check('Invert flight', 'invertFly'); check('Vibration', 'rumble');
  if (ctl.device !== 'touch') {
    head('Keys');
    for (const [a, t] of ACTIONS) {
      const b = el('button', '', prefs.keys[a].map(keyName).join(' / ')), l = el('div', 'set'); l.append(el('span', '', t), b); box.append(l);
      b.onclick = () => { b.textContent = 'Press a key…'; ctl.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code, ...prefs.keys[a]].slice(0, 3); for (const k in prefs.keys) if (!prefs.keys[k].length) prefs.keys[k] = DEFAULT_KEYS[k].filter(c => c !== code); applyPrefs(); } settings(); }; };
    }
    const r = el('button', '', 'Reset keys'); r.onclick = () => { prefs.keys = { ...DEFAULT_KEYS }; applyPrefs(); settings(); }; box.append(r);
  }
  if (progress.requestReset && !S) { head('Progress'); const r = el('button', '', 'Erase saved progress'); r.onclick = () => progress.requestReset(); box.append(r); }
}
function help() {
  const k = a => `<kbd>${keyName(prefs.keys[a][0])}</kbd>`;
  $('helpBody').innerHTML = `<h3>You are in the movie</h3><p>Play whoever drives each scene, from Lone Starr to Dark Helmet. Every chapter can be picked from Scene selection, and your place is saved as you go.</p>
<h3>Comic timing</h3><p>Before a punchline a ring closes at the bottom of the screen. Press ${k('a')} or tap as it lands. Perfect timing pays the most spacebucks and builds a streak. Miss it and the line still plays, to polite coughing.</p>
<h3>Controls</h3><p>${k('up')}${k('left')}${k('down')}${k('right')} move. Drag with the mouse or use ${k('lookL')}${k('lookR')} to look around. ${k('a')} acts, fires and advances dialogue. ${k('b')} dodges. ${k('c')} is the special action. Hold ${k('skip')} to skip a cutscene. ${k('pause')} pauses.</p>
<p>On a touch screen, use the stick on the left, drag on the right to look, and tap the buttons. Gamepads work too.</p>
<h3>Cut!</h3><p>Blow a take and the director calls cut. You go again from the top of that scene. Matinee difficulty and timing assist make everything gentler.</p>
<h3>Merchandising</h3><p>A piece of official merchandise is hidden in every chapter. Find it for a bonus.</p>
<h3>Live studio audience</h3><p>When others are watching too, your landed jokes fill a shared laugh meter. Cheer with ${k('cheer')} or the 👏 button. Answer a studio call together for a bonus, and spot fellow viewers as stunt doubles on the same set.</p>`;
}
function sheet(name) { back = screen === 'paused' ? 'paused' : 'menu'; if (name === 'scenes') sceneList(); if (name === 'settings') settings(); if (name === 'help') help(); if (name === 'credits') assets.text('CREDITS.txt').then(t => { $('creditBody').textContent = t; }, () => { $('creditBody').textContent = 'Spaceballs: an unofficial fan game.'; }); show(name); }
const goBack = () => { ctl.capture = null; if (['scenes', 'settings', 'help', 'credits'].includes(screen)) show(back); else if (screen === 'paused') pause(false); };

// ------------------------------------------------------------ playing
async function launch(id, scene = 0, score = 0, extra = {}) {
  stop(); const my = run, C = chapter(id) || { title: id, blurb: '', i: 0 };
  $('lKicker').textContent = C.act ? `Chapter ${C.i + 1} · ${ACTS.find(a => a.id === C.act).title}` : ''; $('lTitle').textContent = C.title; $('lBlurb').textContent = C.blurb;
  show('loading'); mix.music('none');
  try {
    const found = save.bit(progress.data.merch, C.i) && !DEV ? ['*'] : [];
    const [s] = await Promise.all([open(V, id, { diff: prefs.diff, auto: AUTO, quick: QUICK, speed: +Q.get('speed') || (DEMO ? 8 : 1), assist: prefs.assist, timing: prefs.timing, autoTalk: prefs.autoTalk, holdToMash: prefs.hold, score, found, voiceClock: (l, dt) => mix.clock(l, dt), ...extra }), AUTO && QUICK ? null : mix.load(id)]);
    if (my !== run) { s.close(); return; }
    S = s; S.id = id; S.saving = (!AUTO || DEMO) && !DEV && !!C.act;
    S.onEvent = e => onEvent(e, s);
    if (S.saving) progress.start('boxoffice-v1');
    await s.start(scene);
    if (my !== run) return;
    show('play'); last = performance.now();
    if (prefs.live && !DEV && (!AUTO || DEMO || Q.has('live'))) live?.join(s);
  } catch (e) { console.error(e); if (my === run) { $('lBlurb').textContent = 'The projector jammed. ' + (e.message || ''); setTimeout(toMenu, 4000); } }
}
function autosave() { if (!S?.saving || S.g.done) return; const g = S.g; progress.checkpoint(save.mark(progress.data, g.ch.i, g.sceneI, g.saved?.score ?? g.score, g.stats.merch > 0)); }

function onEvent(e, s) {
  const g = s.g; hud.event(e, g); live?.event(e, g); mix.sound?.event?.(e, g);
  switch (e.type) {
    case 'scene': mix.hush(); mix.stopLoops(); autosave(); if (e.i === 0 && !DEV && !g.stats.fails) g.title(g.ch.title, `Chapter ${g.ch.i + 1}`, 3.5); break;
    case 'sfx': {
      let o = { vol: e.vol, rate: e.rate };
      if (e.x !== undefined) { const c = g.cam, dx = e.x - c.pos.x, dz = e.z - c.pos.z, d = Math.hypot(dx, e.y - c.pos.y, dz), yaw = Math.atan2(c.at.x - c.pos.x, c.at.z - c.pos.z); o.dist = g.set?.floor === null ? d / 20 : d; o.pan = Math.max(-1, Math.min(1, (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / (d || 1))); }
      mix.sfx(e.name, o); break;
    }
    case 'music': mix.music(e.id, e); break;
    case 'amb': mix.ambience(e.id); break;
    case 'loop': mix.loop(e); break;
    case 'heat': mix.sound?.intensity?.(e.k); break;
    case 'say': {
      if (!g.quick) mix.say(e.line);
      const [grp, n] = String(e.line.L.id).split('.'), L = g.lines[grp]; if (L) { const i = L.indexOf(e.line.L); mix.warm(L.slice(i + 1).find(l => l.key)); } void n; break;
    }
    case 'cue': mix.warm(e.cue.L); mix.sfx('tick', { vol: 0.5 }); break;
    case 'said': if (e.line.cutShort) mix.hush(); break;
    case 'hush': case 'skipped': mix.hush(); break;
    case 'rate': if (e.r === 'perfect') { ctl.rumble(0.3, 60); if (g.cutscene) mix.sfx('perfect', { vol: 0.35 }); } break;
    case 'hurt': ctl.rumble(0.6, 120); break;
    case 'error': document.body.dataset.errors = String(+(document.body.dataset.errors || 0) + 1); break;
    case 'fail': mix.hush(); ctl.rumble(0.8, 250); break;
    case 'play': mix.sound?.intensity?.(e.on ? 1 : 0.3); break;
    case 'merch': autosave(); break;
    case 'done': if (!g.errors.length || !g.o.strict) results(s); break;
  }
}
function results(s) {
  const g = s.g, st = g.stats, C = g.ch, n = st.perfect + st.good + st.ok + st.miss, k = n ? (st.perfect + st.good * 0.7 + st.ok * 0.35) / n : 1;
  const stars = k > 0.8 && st.fails < 2 ? 3 : k > 0.5 ? 2 : 1;
  if (s.saving) progress.finish(g.score > 0 && !DEMO ? Math.min(g.score, save.LIMITS.best) : null, save.finish(progress.data, C.i, g.score, st));
  live?.cleared(); mix.stopLoops();
  $('rTitle').textContent = C.title || ''; $('rScore').textContent = fmt(g.score); $('rStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  const dl = $('rStats'); dl.textContent = '';
  for (const [a, b] of [['Nailed it', st.perfect], ['Got a laugh', st.good], ['Polite coughs', st.ok], ['Bombed', st.miss], ['Retakes', st.fails], ['Merch found', st.merch]]) dl.append(el('dt', '', a), el('dd', '', String(b)));
  const next = CHAPTERS[C.i + 1]; $('rNext').hidden = !next || DEV; $('rNext').onclick = () => launch(next.id, 0); $('rAgain').onclick = () => launch(s.id, 0, 0, DEV ? { chapter: g.ch } : {});
  document.body.dataset.wrapped = String(+(document.body.dataset.wrapped || 0) + 1); document.body.dataset.final = g.score;
  mix.music('triumph'); show('results');
}
function pause(on) {
  if (!S) return;
  if (on && screen === 'play') {
    const J = $('pJoin'); J.textContent = '';
    if (!DEV && S.saving) for (const o of (live?.others() || []).filter(o => o.ch !== S.g.ch.i && CHAPTERS[o.ch]).slice(0, 2)) { const b = el('button', '', `Join ${o.name} in ${CHAPTERS[o.ch].title}`); b.onclick = () => { autosave(); launch(CHAPTERS[o.ch].id, 0); }; J.append(b); }
    live?.leave(); $('pWhere').textContent = `${S.g.ch.title || ''} · ${S.g.scene?.title || ''}`; mix.pause(true); autosave(); show('paused'); }
  else if (!on && screen === 'paused') { mix.pause(false); if (prefs.live && !DEV && (!AUTO || DEMO || Q.has('live'))) live?.join(S); show('play'); last = performance.now(); }
}

function bind() {
  const on = (id, f) => { $(id).onclick = () => { mix.sfx('select', { vol: 0.6 }); f(); }; };
  on('mContinue', () => { const r = save.resume(progress.data); launch(r.ch, r.scene, r.score); });
  on('mPlay', () => launch(CHAPTERS[0].id, 0)); on('mScenes', () => sheet('scenes')); on('mSettings', () => sheet('settings')); on('mHelp', () => sheet('help')); on('mCredits', () => sheet('credits'));
  on('pResume', () => pause(false)); on('pRetry', () => { pause(false); S.g.retry(); }); on('pSkip', () => { pause(false); mix.hush(); S.g.skipScene(); });
  on('pSettings', () => sheet('settings')); on('pHelp', () => sheet('help')); on('pQuit', () => { autosave(); toMenu(); }); on('rMenu', toMenu);
  $('pauseBtn').onclick = () => pause(true); $('cheer').onclick = () => live?.cheer();
  for (const b of document.querySelectorAll('.back')) b.onclick = () => { mix.sfx('back', { vol: 0.5 }); goBack(); };
  ctl.onMenu = (a, i) => {
    if (a === 'pause') pause(true); else if (a === 'back') goBack(); else if (a === 'cheer') live?.cheer();
    else if (a === 'pad') {
      const bs = [...$(screen).querySelectorAll('button,input,select')].filter(b => b.offsetParent), at = bs.indexOf(document.activeElement);
      if (i === 12 || i === 14) bs[Math.max(0, at - 1)]?.focus(); else if (i === 13 || i === 15) bs[Math.min(bs.length - 1, at + 1)]?.focus();
      else if (i === 0) (bs[at] || bs[0])?.click(); else if (i === 1 || i === 9) goBack();
    }
  };
}

// ------------------------------------------------------------ loop
const perf = { t: 0, n: 0, good: 0 };
function adapt(raw) {
  if (prefs.quality !== 'auto' || Q.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, R = V.R; perf.t = perf.n = 0; let d = R.dyn;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; } else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== R.dyn) { R.dyn = d; resize(); }
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(raw, 0.1); last = now;
  ctl.frame(dt);
  try {
    if (S && screen === 'play') {
      const s = S; s.frame(dt, () => ctl.read());
      if (S !== s) return;
      live?.update(dt, s.g); mix.update(dt, s.g);
      if (!s.g.loading) { V.render(dt * s.speed); adapt(raw); }
      hud.update(s.g, V, dt);
      const b = document.body.dataset, g = s.g, st = g.failed ? 'fail' : g.loading ? 'load' : g.choice ? 'choice' : g.cue || g.qte ? 'cue' : g.cutscene ? 'cut' : g.activity ? 'act' : 'walk';
      if (b.state !== st) b.state = st; const sc = `${g.ch.id}/${g.scene?.id}`; if (b.scene !== sc) b.scene = sc; if (b.score !== String(g.score)) b.score = g.score;
      const ch = String(g.ch.i ?? -1), si = String(g.sceneI); if (b.ch !== ch) b.ch = ch; if (b.si !== si) b.si = si;
      const C = V.R.cam, lens = Number.isFinite(C.matrixWorld.elements[12] + C.matrixWorld.elements[13] + C.matrixWorld.elements[14] + C.matrixWorld.elements[0]) ? String(Math.round(C.fov)) : 'bad'; if (b.lens !== lens) b.lens = lens;
      const shot = g.cam.mode === 'shot' ? g.cam.s?.kind || 'script' : g.cam.mode === 'drive' && g.cam.s?.kind || g.cam.mode; if (b.shot !== shot) b.shot = shot;
      // whether a set-piece shot still holds its performer
      const who = st === 'act' && shot === 'perform' && g.activity.s.t > 1 && !g.cam.from && g.cam.s.on, q = who?.isActor && who.visible && g.cam.project(who.chest), held = !q ? '' : q.z > 0 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1 ? '1' : '0'; if ((b.held || '') !== held) b.held = held;
    } else if (bg && !S) { bg.frame(dt, () => ({})); if (!bg.g.loading && screen !== 'loading') V.render(dt); mix.update(dt, null); }
    else if (S && screen === 'results') V.render(0);
  } catch (e) { console.error(e); document.body.dataset.errors = String(+(document.body.dataset.errors || 0) + 1); }
}

async function boot() {
  try { const lv = Q.get('q') || (prefs.quality === 'auto' ? undefined : prefs.quality); await prepare($('scene'), lv); V = new View($('scene'), lv, lib); }
  catch (e) { console.error(e); document.body.dataset.screen = 'error'; $('bootMsg').textContent = 'This browser cannot show WebGL, so the projector stays dark.'; return; }
  ctl = new Controls($('scene'), prefs); ctl.bindTouch($('touch')); hud = new Hud(ctl, prefs); mix = new Mixer(prefs);
  V.voice = l => mix.mouth(l);
  applyPrefs(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 300));
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') ctl.setDevice('touch'); }, { capture: true, passive: true });
  window.__SB__ = { get g() { return S?.g; }, get S() { return S; }, get screen() { return screen; }, get save() { return progress.data; }, get live() { return live; }, V, hud, ctl, mix, prefs, launch, content, pause, toMenu, bench: i => launch('bench', i, 0, bench()) };
  if (Q.has('trailer') || Q.has('capture')) { $('boot').hidden = true; document.body.dataset.screen = 'capture'; const m = await import('./capture.js'); await m.install({ V, hud, ctl, prefs, Q }); return; }
  bind();
  let mod = null;
  try { mod = await import('../../../progress.js'); progress = mod.createProgress('spaceballs', { initial: save.blank(), valid: save.validSave, legacy: () => null, describe: save.describe }); } catch { /* memory only */ }
  mod?.lifecycle(() => { autosave(); if (!AUTO) pause(true); }, () => { last = performance.now(); });
  try { live = (await import('./live.js')).createLive({ hud, mix, V, prefs }); } catch (e) { console.error(e); }
  last = performance.now(); requestAnimationFrame(frame);
  if (Q.has('bench')) launch('bench', +Q.get('bench') || 0, 0, bench());
  else if (DEV) launch('dev', 0, 0, { chapter: devChapter(Q) });
  else if (chapter(Q.get('ch'))) launch(Q.get('ch'), +Q.get('scene') || 0);
  else toMenu();
  progress.mount?.({ hosts: [$('labsHost')], boards: { 'boxoffice-v1': 'Best chapter box office' }, describe: save.describe, apply: refresh, formatScore: fmt, ready: c => live?.setClient(c) });
  setTimeout(() => live?.timeout(), 8000);
}
boot();
