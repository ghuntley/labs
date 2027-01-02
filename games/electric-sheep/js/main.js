// Boot, screens, persistence and the main loop.
import { $, h, fill, show, mode, money, layout, layoutFor } from './ui.js';
import { T, F } from '../core/tuning.js';
import * as G from '../core/rpg.js';
import { Script, Abort } from '../core/script.js';
import { MODE, ACT, blankState } from '../core/net.js';
import { MARKS, CATS } from '../core/vk.js';
import { CHAPTERS } from '../story/index.js';
import { CASES } from '../story/cases.js';
import { CODEX } from '../story/codex.js';
import { Stage } from './gfx/stage.js';
import { LEVELS, QUALITY } from './gfx/renderer.js';
import { Director } from './director.js';
import { InterviewView } from './interview.js';
import { Trials } from './trials.js';
import { Wedge } from './wedge.js';
import { Link } from './live.js';
import { Sound } from './audio.js';
import { Voices } from './voice.js';
import { packFor, chapterCard } from '../core/voice.js';
import { openFile, MANUAL } from './file.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), DEBUG = params.has('debug') || QUICK;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'electric-sheep.prefs-v1', LOG = 'electric-sheep.chapter-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, sway: calm ? 0 : 1, text: 1, scale: 1, auto: !QUICK, assist: false, hints: true, captions: true, online: true };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') for (const k in prefs) if (typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
if (!['auto', ...LEVELS].includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) { const { silent, ...p } = prefs; store.set(PREF, p); } };

const count = n => { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; };
const describe = d => `${d.ch > 22 ? 'Case closed' : `Chapter ${d.ch}`} · level ${G.levelOf(d.xp)} · ${money(d.cash)} · ${count(d.done)}/22 chapters`;
let progress = { data: G.newSheet(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

const app = window.__es = { prefs, T, F, sheet: G.newSheet(), screen: 'loading', fast: QUICK, auto: QUICK || params.has('autoplay'), script: null, chapter: 0, inWedge: false, runs: 0 };
if (!DEBUG && !TRAILER) delete window.__es;

function setScreen(s) {
  app.screen = s; document.body.dataset.screen = s;
  show('title', s === 'title'); show('pausemenu', s === 'paused'); show('hud', s === 'play' || s === 'paused' || s === 'trailer');
}
function fail(msg) { $('errmsg').textContent = msg; show('error'); show('loading', false); document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

// ---------------------------------------------------------------- services for the views
let busy = 0, busyT;
app.loading = p => {
  if (busy++ === 0) busyT = setTimeout(() => show('busy'), 250);
  const done = () => { if (--busy === 0) { clearTimeout(busyT); show('busy', false); } };
  p.then(done, done); return p;
};
const sleepers = [];
app.sleep = s => new Promise(r => sleepers.push({ t: s, r }));
app.toast = (html, cls = '', sec = T.toastSec) => {
  homeRail();
  const box = $('toasts'); while (box.children.length > 2) box.firstChild.remove();
  const e = h('div', { class: `toast ${cls}`, html, style: `--d:${sec - 0.5}s` }); box.append(e); setTimeout(() => e.remove(), sec * 1000); return e;
};
let hintT = 0, capT = 0;
app.hint = (t, sec = 6) => { if (t && !F.hints) return; homeRail(); $('hint').textContent = t; hintT = sec; };
app.caption = (t, sec = 3, force) => { if (t && !force && !prefs.captions) return; $('caption').textContent = t; capT = sec; if (t) measure(); };
// Tell the stylesheet how much room the docked panels take, so notices and captions stack clear of them.
const room = {}; let measureT = 0, measured = '';
function measure() {
  const H = innerHeight, hud = $('hud'); if (hud.hidden) return;
  const set = (k, v) => { v = Math.round(v); if (room[k] !== v) { room[k] = v; hud.style.setProperty(k, v + 'px'); } };
  const box = id => { const e = typeof id === 'string' ? $(id) : id; return e && !e.hidden ? e.getBoundingClientRect() : null; };
  const tall = layout() === 'tall';
  set('--barh', Math.max(box('bar').bottom, 40));
  if (box('talk')) { const t = Math.round(H - box('line').top); if (room.t !== t) { room.t = t; $('veil').style.setProperty('--talkh', t + 'px'); } }
  const tt = app.trials.cur && box('trial-top');
  set('--trialh', tt ? tt.bottom + 10 : Math.max(box('bar').bottom, 40) + 8);
  if ($('caption').textContent || layout() === 'short') {
    const b = box('talk') && box('speaker') && $('speaker').textContent && box('speaker') || box('talk') && box('text') || box('explore') || tall && box('choices') || app.trials.cur && $('trial').dataset.kind === 'climb' && box(document.querySelector('#touch .pad'));
    set('--dockh', b ? H - b.top : 16);
  }
  homeRail();
}
// During an interview notices join the transcript column instead of covering the case notes.
function homeRail() {
  const rail = $('rail'), home = $('vk').hidden ? $('hud') : $('vk-side');
  if (rail.parentNode === home) return;
  if (home.id === 'hud') $('caption').before(rail); else $('vk-right').before(rail);
}
app.goal = t => { $('goal').textContent = t || ''; };
let shownCash = 0;
app.refreshHud = () => {
  const s = app.sheet;
  if (app.inWedge) { $('cash').textContent = `${app.wedge.total} pts`; $('lvl').textContent = `${app.wedge.right}/${app.wedge.rounds}`; show('dot', false); }
  else {
    $('cash').textContent = money(s.cash); $('lvl').textContent = `Lv ${G.levelOf(s.xp)}`;
    if (s.cash !== shownCash) { const c = $('cash'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); shownCash = s.cash; }
    show('dot', s.pts > 0 || G.perkSlots(s) > G.perksTaken(s));
  }
  const d = $('hud').dataset; d.cash = s.cash; d.xp = s.xp; d.level = G.levelOf(s.xp); d.emp = s.emp; d.chapter = app.chapter; d.pts = s.pts;
};
app.canEdit = () => !app.inWedge && !!app.script && !app.vk.active;
app.edit = (op, id) => app.canEdit() && app.script.edit(op, id);
app.dialog = id => { const d = $(id); if (!d.open) d.showModal(); app.sound.play('paper'); };

app.verdictCard = (s, iv, res, o) => {
  if (app.fast && app.auto) return;
  const hide = o.hidden || s.hidden;
  app.sound.play(hide ? 'paper' : res.right ? 'right' : 'wrong');
  return app.dir.paper([h('div', { class: 'lbl' }, `Voigt-Kampff profile · ${s.name}`),
    h('div', { class: `stamp ${hide ? '' : res.right ? 'ok' : 'no'}` }, hide ? `Called: ${res.verdict}` : res.right ? 'Confirmed' : 'Disputed'),
    h('p', {}, hide ? 'Your finding is on record. Whether you were right will come out later.' : res.right ? (s.rightText || `The subject is ${res.truth === 'human' ? 'human' : 'an android'}.`) : (s.wrongText || `You called it ${res.verdict}. The evidence says ${res.truth}.`)),
    h('dl', {}, hide ? null : [h('dt', {}, 'Grade'), h('dd', {}, res.grade), h('dt', {}, 'Readings correct'), h('dd', {}, `${res.good} / ${res.n}`)], h('dt', {}, 'Supported by your notes'), h('dd', {}, res.backed ? 'Yes' : 'No'), hide ? null : [h('dt', {}, 'Experience'), h('dd', {}, `+${res.xp}`)]),
    hide ? null : h('ul', {}, iv.log.map(e => h('li', { class: e.right ? '' : 'no' }, `${e.right ? '✓' : '✗'} ${e.q.label} (${CATS[e.q.cat].name}): ${MARKS[e.r.kind].name}${e.r.kind === 'flat' ? '' : `, ${e.r.onset.toFixed(1)}s`}`)))]);
};

// ---------------------------------------------------------------- persistence
const persist = () => { if (!QUICK && !TRAILER) progress.checkpoint(G.clone(app.base)); };
// The open chapter is saved at every step: decisions so far, steps since the last one, and any unfinished interview.
app.saveLog = sc => {
  if (QUICK || TRAILER || !sc || sc !== app.script || sc.skipping || sc.over) return;
  const key = `${sc.log.length}:${sc.at}`; if (sc.ivKey !== key) { sc.iv = null; sc.ivKey = key; }
  store.set(LOG, { ch: sc.chapter, base: app.base, log: sc.log, at: sc.at, iv: sc.iv });
};
app.saveInterview = d => { const sc = app.script; if (!sc || !d.log.length && !d.asked.length) return; sc.iv = d; sc.ivKey = `${sc.log.length}:${sc.at}`; app.saveLog(sc); };
const savedLog = () => {
  const l = store.get(LOG);
  if (!l || !Array.isArray(l.log) || !G.validSheet(l.base) || !(l.ch >= 1 && l.ch <= CHAPTERS.length)) return null;
  const at = Number.isSafeInteger(l.at) && l.at > 0 ? l.at : 0;
  if (G.sameSheet(l.base, progress.data)) return { ...l, at };
  // A shift at the checkpoint in between adds to the sheet and keeps the place.
  const gain = G.earned(l.base, progress.data);
  return gain ? { ...l, at, log: [...l.log, { edit: ['earn', gain], at }] } : null;
};

// ---------------------------------------------------------------- story flow
function stopRun() {
  if (app.script) { app.script.dead = true; app.script = null; }
  app.dir.cancel(); app.activity = null; app.stage.token++;
  if (app.inWedge) { endWedge(); }
  fill($('toasts')); app.caption('');
}
async function play(n, { resume = false, sheet } = {}) {
  stopRun();
  const ch = CHAPTERS[n - 1]; if (!ch) return toTitle();
  const log = resume ? savedLog() : null;
  app.base = G.clone(log?.base || sheet || progress.data); app.base.ch = n;
  if (!log) { if (!QUICK) store.set(LOG, null); persist(); }
  progress.hold();
  app.sheet = G.clone(app.base); app.chapter = n; app.runs++; document.body.dataset.runs = app.runs;
  const sc = app.script = new Script(app.sheet, app.dir, { cases: CASES, codex: CODEX, replay: log?.log || [], ahead: log?.at || 0, chapter: n, who: ch.who });
  if (log?.iv) { sc.partial = log.iv; sc.iv = log.iv; sc.ivKey = `${log.log.length}:${log.at}`; }
  app.dir.reset(ch); setScreen('play'); shownCash = app.sheet.cash; app.refreshHud();
  $('chap').textContent = `${n} · ${ch.title}`; app.goal(''); show('restart');
  connect();
  try {
    if (!log) { app.stage.fadeTo = 1; app.stage.fadeRate = 4; app.sound.score(ch.music || null); }
    await app.loading(app.voices.open(packFor(n))); sc.live();
    if (!log) { await app.dir.card(ch.title, ch.blurb, `Chapter ${n} · ${ch.who === 'isidore' ? 'J. R. Isidore' : 'Rick Deckard'}`, { say: chapterCard(n, ch.title) }); sc.live(); }
    await ch.run(sc); sc.live();
    if (sc.skipping || app.dir.ghosting) await app.dir.resync();
    await finishChapter(sc, ch);
  } catch (e) {
    if (e instanceof Abort || sc.dead) return;
    console.error(e);
    if (log) { store.set(LOG, null); return play(n); }
    fail('Something went wrong in this chapter. Your progress up to its start is safe.');
  }
}
app.play = play;

async function finishChapter(sc, ch) {
  const n = sc.chapter, s = app.sheet;
  sc.xp(40);
  s.done |= 1 << (n - 1); s.ch = Math.min(23, n + 1);
  const order = 'SABCD', gs = sc.tally.results.map(r => r.grade);
  const g = gs.length ? order[Math.round(gs.reduce((a, x) => a + order.indexOf(x), 0) / gs.length)] : '-';
  const arr = s.grades.padEnd(22, '-').split(''); if (arr[n - 1] === '-' || g !== '-' && order.indexOf(g) < order.indexOf(arr[n - 1])) arr[n - 1] = g; s.grades = arr.join('');
  sc.over = true; app.base = G.clone(s); persist(); if (!QUICK) store.set(LOG, null);
  app.dir.stopSkip(); app.dir.hideAll(); await app.dir.call(null); app.sound.play('right');
  const t = sc.tally, last = n === CHAPTERS.length;
  document.body.dataset.done = n;
  const row = (a, b) => [h('dt', {}, a), h('dd', {}, b)];
  const v = await app.dir.paper([h('div', { class: 'lbl' }, `Chapter ${n} complete`), h('h3', {}, ch.title), ch.after ? h('p', {}, ch.after) : null,
    h('dl', {}, row('Experience', `+${t.xp}`), t.cash ? row('Money', (t.cash < 0 ? '−' : '+') + money(Math.abs(t.cash))) : null, t.results.map(r => row(CASES[r.id]?.name || 'Interview', r.grade)),
      row('Archive entries found', t.found.length), row('Conscience', G.conscience(s.emp))),
    s.pts ? h('p', {}, `You have ${s.pts} aptitude point${s.pts > 1 ? 's' : ''} to spend.`) : null],
  [last ? { t: 'Return to title', v: 'quit', primary: true } : { t: `Chapter ${n + 1}: ${CHAPTERS[n].title}`, v: 'next', primary: true }, { t: 'Case file', v: 'file' }, last ? null : { t: 'Title', v: 'quit' }].filter(Boolean));
  sc.live();
  if (v === 'file') { await new Promise(r => { openFile(app, 'sheet'); $('dlg-file').addEventListener('close', r, { once: true }); }); sc.live(); app.base = G.clone(s); persist(); if (!QUICK) store.set(LOG, null); return last ? toTitle() : play(n + 1, { sheet: app.base }); }
  if (v === 'next') return play(n + 1, { sheet: app.base });
  toTitle();
}

// ---------------------------------------------------------------- wedge flow
async function startWedge() {
  stopRun(); app.inWedge = true; app.chapter = 0; app.sheet = G.clone(progress.data); app.base = G.clone(progress.data); app.runs++; document.body.dataset.runs = app.runs;
  app.dir.reset(null); setScreen('play'); $('chap').textContent = 'Flying Wedge'; app.goal(''); show('restart', false);
  progress.start(MODE); connect();
  const p = app.wedge.start(); app.refreshHud();
  try { await p; } catch (e) { console.error(e); fail('The checkpoint failed to load.'); }
}
app.startWedge = startWedge;
app.wedgeResult = (gain, right, total) => {
  const b = app.base; G.gainXp(b, right ? 15 : 3); if (right) G.addCash(b, 50);
  b.best = Math.max(b.best, Math.min(9999999, total)); app.sheet = G.clone(b); persist(); app.refreshHud();
};
function endWedge() {
  const total = app.wedge.total; app.wedge.stop(); app.inWedge = false;
  if (!QUICK) progress.finish(total > 0 ? Math.min(9999999, total) : null, G.clone(app.base));
}

// ---------------------------------------------------------------- network
function connect() { if (prefs.online && !TRAILER) app.link.attach(); }
function netLabel() {
  const L = app.link, n = L.peers.size + 1, el = $('net');
  el.textContent = L.status === 'live' ? `Live · ${n} hunter${n > 1 ? 's' : ''}` : L.status === 'connecting' ? 'Connecting' : L.status === 'retrying' ? 'Reconnecting' : 'Solo';
  el.classList.toggle('live', L.status === 'live');
  fill($('peers'), [...L.peers.values()].slice(0, 5).map(p => h('li', {}, h('b', {}, p.name), ' ', p.a === ACT.WEDGE ? 'at the Wedge' : p.a === ACT.CLIMB ? `climbing · ${Math.round(p.h / 10)} m` : p.c ? `chapter ${p.c}` : '')));
}
app.climbers = () => [...app.link.peers.values()].filter(p => p.a === ACT.CLIMB);
function pumpNet(dt) {
  const L = app.link;
  if (!app.inWedge) Object.assign(L.state, blankState(), { c: app.chapter }, app.activity || {});
  L.update(dt);
}

// ---------------------------------------------------------------- title
const hasSave = () => progress.data.done > 0 || progress.data.xp > 0 || progress.data.ch > 1 || !!savedLog();
function refreshTitle() {
  const d = progress.data, log = savedLog(), cont = hasSave() && (d.ch <= 22 || log);
  const n = log?.ch || Math.min(22, d.ch);
  $('play').querySelector('b').textContent = cont ? 'Continue' : d.ch > 22 ? 'Play again' : 'Begin';
  $('playsub').textContent = `Chapter ${cont ? n : 1}: ${CHAPTERS[(cont ? n : 1) - 1].title}`;
  show('newgame', hasSave());
  $('record').textContent = hasSave() ? describe(d) + (d.best ? ` · Wedge best ${d.best}` : '') : '';
}
async function titleScene() {
  const st = app.stage; st.layout = null;
  await st.load('rosen', { cast: { rachael: 'rachael@a' }, cut: true, grade: { exp: 0.9 } });
  if (app.screen !== 'title' && app.screen !== 'loading') return;
  frameTitle(); st.fadeIn(1.2);
}
function frameTitle() { const p = layout() === 'tall'; app.stage.frame({ on: 'rachael', kind: 'close', size: p ? 1.3 : 0.75, minW: 0.4, ax: p ? 0 : layout() === 'short' ? 0.66 : 0.42, ay: p ? 0.66 : 0.1, cut: true }); }
async function toTitle() {
  stopRun(); app.link.leave(); app.chapter = 0; mode('title'); app.voices.open();
  progress.menu(); app.sheet = G.clone(progress.data); refreshTitle(); setScreen('title');
  app.sound.score('title'); app.sound.bed('room');
  try { await app.loading(titleScene()); } catch (e) { console.warn(e); }
}
app.toTitle = toTitle;

function chapterList() {
  const d = progress.data;
  fill($('chlist'), CHAPTERS.map((c, i) => h('button', { class: `${c.who === 'isidore' ? 'isi' : ''} ${d.ch === i + 1 ? 'cur' : ''}`, 'data-ch': i + 1, title: c.blurb, onclick: () => {
    $('dlg-chapters').close();
    // Jumping ahead of your own case equips a sheet suited to that chapter.
    const n = i + 1; let sheet = G.clone(d);
    if (n > 1 && !(d.done & (1 << (n - 2))) && d.ch < n) { const f = G.sheetFor(n); if (f.xp > d.xp) sheet = { ...f, done: d.done, best: d.best, seen: d.seen, grades: d.grades }; }
    play(n, { sheet });
  } }, h('span', { class: 'n' }, i + 1), h('b', {}, c.title), h('small', {}, `${c.who === 'isidore' ? 'Isidore' : 'Deckard'}${d.done & (1 << i) ? ` · ✓ ${/[SABCD]/.test(d.grades[i] || '') ? d.grades[i] : ''}` : ''}`))));
  app.dialog('dlg-chapters');
}

// ---------------------------------------------------------------- pause & settings
function pause() {
  if (app.screen !== 'play') return;
  setScreen('paused'); app.trials.keys.clear(); app.link.leave(); app.sound.play('back');
  $('pausenote').textContent = app.inWedge ? 'You have stepped away from the cordon. Your score so far is kept.' : `${$('goal').textContent || CHAPTERS[app.chapter - 1].blurb} Your place is saved.`;
}
function resume() { if (app.screen !== 'paused') return; setScreen('play'); connect(); app.sound.play('select'); }
app.pause = pause; app.resume = resume;

function applyPrefs() {
  const st = app.stage; st.rig.shake = prefs.shake; st.rig.sway = prefs.sway; st.flashK = prefs.flash; F.hitStop = prefs.shake > 0; F.hints = prefs.hints;
  document.documentElement.style.setProperty('--ts', prefs.scale); document.body.classList.toggle('calm', prefs.sway === 0);
  $('auto').setAttribute('aria-pressed', String(prefs.auto)); app.sound.apply(); app.voices.apply();
}
const wantQ = () => params.get('q') || (prefs.quality === 'auto' ? undefined : prefs.quality);
function settings() {
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => h('label', { class: 'pref' }, label, h('input', { type: 'range', id: `o-${k}`, min, max, step, value: prefs[k], oninput: e => set(k, +e.target.value) }));
  const check = (k, label, after) => h('label', { class: 'pref' }, label, h('input', { type: 'checkbox', id: `o-${k}`, checked: prefs[k], onchange: e => { set(k, e.target.checked); after?.(); } }));
  const sel = (k, label, opts, after, num) => h('label', { class: 'pref' }, label, h('select', { id: `o-${k}`, onchange: e => { set(k, num ? +e.target.value : e.target.value); after?.(); } }, opts.map(([v, t]) => h('option', { value: v, selected: prefs[k] === v }, t))));
  fill($('prefs'), h('h3', {}, 'Picture'),
    sel('quality', 'Quality', [['auto', `Automatic (${QUALITY[app.stage.R.auto].name})`], ...LEVELS.map(l => [l, QUALITY[l].name])], () => changeQuality()),
    range('shake', 'Screen shake'), range('flash', 'Flashes'), range('sway', 'Camera sway'),
    h('h3', {}, 'Sound'), check('muted', 'Mute'), range('voice', 'Voices'), range('music', 'Music'), range('sfx', 'Effects'), check('captions', 'Sound captions'),
    h('h3', {}, 'Reading'), sel('scale', 'Text size', [[0.9, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Larger']], null, true),
    sel('text', 'Text speed', [[0.6, 'Slow'], [1, 'Normal'], [2, 'Fast'], [10, 'Instant']], null, true), check('auto', 'Advance dialogue automatically'),
    h('h3', {}, 'Play'), check('assist', 'Assisted: guided readings, wider timing'), check('hints', 'Hints'), check('online', 'Connect to other hunters'));
  app.dialog('dlg-settings');
}
async function changeQuality() {
  const st = app.stage, q = wantQ() || st.R.auto;
  if (q === st.R.level) return;
  if (st.custom || app.vk.active || app.inWedge || app.trials.cur) { st.R.setQuality(q); resize(); if (st.custom) st.custom.air?.(); else if (st.plate) st.air(); return; }
  await app.loading(st.setQuality(q)); resize();
  if (app.screen === 'title') frameTitle();
  st.fade = st.fadeTo = 0;
}

// ---------------------------------------------------------------- input
function bind() {
  const on = (id, f) => $(id).addEventListener('click', e => { app.sound.play('click'); f(e); });
  on('play', () => { const d = progress.data, log = savedLog(); if (log) play(log.ch, { resume: true }); else if (d.ch > 22) play(1, { sheet: { ...G.newSheet(), done: d.done, best: d.best, seen: d.seen, grades: d.grades } }); else play(d.ch); });
  on('chapters', chapterList); on('wedge', startWedge);
  on('newgame', () => { $('confirmtext').textContent = 'This clears your savings, aptitudes, animals and chapter progress.'; app.dialog('dlg-confirm'); });
  on('confirm-yes', () => { $('dlg-confirm').close(); store.set(LOG, null); play(1, { sheet: { ...G.newSheet(), best: progress.data.best } }); });
  on('settings', settings); on('settings2', settings);
  const help = () => { $('helpbody').innerHTML = MANUAL; app.dialog('dlg-help'); }; on('help', help); on('help2', help);
  on('pause', pause); on('resume', resume); on('quit', toTitle); on('restart', () => play(app.chapter, { sheet: G.sameSheet(app.base, progress.data) ? app.base : progress.data }));
  on('file', () => openFile(app)); on('file2', () => openFile(app)); on('backlog', () => openFile(app, 'log'));
  on('auto', () => { prefs.auto = !prefs.auto; savePrefs(); applyPrefs(); });
  on('skip', () => { const d = app.dir; d.skipping = !d.skipping; if (d.skipping) app.voices.stop(); app.stage.instant = d.skipping; $('skip').setAttribute('aria-pressed', String(d.skipping)); });
  $('line').addEventListener('click', () => app.dir.advance());
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === d) d.close(); });
  }
  // drag to look, tap to advance
  const cv = $('scene'); let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, lx: app.stage.rig.look.x, ly: app.stage.rig.look.y, moved: false, id: e.pointerId }; cv.setPointerCapture?.(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 8) drag.moved = true;
    if (drag.moved && app.screen === 'play' && !app.vk.active) { const k = app.stage.rig.cur.s * 2 / innerHeight; look(drag.lx - dx * k, drag.ly + dy * k); }
  });
  cv.addEventListener('pointerup', e => { if (drag && !drag.moved && app.screen === 'play') app.dir.advance(); drag = null; });
  cv.addEventListener('pointercancel', () => { drag = null; });

  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) { if (e.code === 'Tab' && $('dlg-file').open) { e.preventDefault(); $('dlg-file').close(); } return; }
    if (app.screen === 'paused') { if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); resume(); } return; }
    if (app.screen !== 'play') return;
    if (e.code === 'Escape') { e.preventDefault(); pause(); return; }
    if (e.code === 'Tab' || e.code === 'KeyJ' && !app.trials.cur) { e.preventDefault(); openFile(app); return; }
    if (app.trials.cur) { if (e.target.tagName === 'BUTTON' && e.target.id === 'trial-skip') return; if (app.trials.key(e.code, true)) e.preventDefault(); return; }
    if (e.repeat) return;
    if (app.inWedge) return app.wedge.key(e.code);
    if (app.vk.active) return app.vk.key_(e.code);
    if (app.dir.pending?.kind === 'explore' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { const l = app.stage.rig.look; look(l.x + (e.code === 'ArrowLeft' ? -T.lookKeyStep : T.lookKeyStep), l.y); return; }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && e.target.closest?.('#bar, #talkbar')) return;
    if (app.dir.key(e.code === 'NumpadEnter' ? 'Enter' : e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => app.trials.key(e.code, false));
  addEventListener('blur', () => app.trials.keys.clear());
}
function look(x, y) {
  const r = app.stage.rig; if (!r.plate) return;
  const L = r.limit({ x: r.goal.x + x, y: r.goal.y + y, s: r.goal.s }); r.look.x = L.x - r.limit(r.goal).x; r.look.y = L.y - r.limit(r.goal).y;
}

// ---------------------------------------------------------------- loop
function resize() { document.body.dataset.layout = layoutFor(innerWidth, innerHeight); measureT = 0; app.stage.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (app.screen === 'title' && app.stage.actors.has('rachael')) frameTitle(); if (app.inWedge) app.wedge.frameIt(true); else app.vk?.frame(); }

// Autopilot for the interview, used by ?quick and ?autoplay.
let autoT = 0;
function autoVk(dt) {
  const v = app.vk; if (!app.auto || !v.active || app.voices.speaking) return;
  autoT += dt; if (autoT < (app.fast ? 0.05 : 1.2)) return; autoT = 0;
  const iv = v.iv;
  if (v.ph === 'read') { if (v.t > (app.fast ? T.vkReadLockSec : 2.8)) v.mark(iv.pending.r.kind); return; }
  if (v.ph === 'dodge') { [...$('vk-dodge').children].find(b => !b.disabled)?.click(); return; }
  if (v.ph !== 'ask') return;
  if (iv.canJudge && (iv.over || iv.exhausted || iv.log.length >= Math.max(iv.minQ, app.fast ? 3 : 5) && Math.abs(iv.lean) >= 1.5 || iv.log.length >= 7)) return v.finish(iv.lean < 0 ? 'android' : 'human');
  if (iv.heat > 0.7) iv.tactic('reassure');
  const open = iv.open, order = ['base', 'animal', 'trap', 'animal', 'bait', 'probe', 'animal', 'self'];
  const q = open.find(x => x.must) || open.find(x => x.cat === order[(iv.asked.size + (app.fast ? 1 : 0)) % order.length]) || open.find(x => x.cat === 'animal') || open[0];
  if (q) v.ask(q.id); else if (iv.canJudge) v.finish('human');
}

app.step = dt => {
  for (const s of sleepers) s.t -= dt;
  for (let i = sleepers.length - 1; i >= 0; i--) if (sleepers[i].t <= 0) sleepers.splice(i, 1)[0].r();
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').textContent = '';
  if (capT > 0 && (capT -= dt) <= 0) $('caption').textContent = '';
  const dialog = !!document.querySelector('dialog[open]');
  const running = app.screen !== 'paused' && !(app.trials.cur && dialog);
  app.voices.hold(app.screen === 'paused' || dialog && app.screen === 'play');
  if (dialog && app.screen === 'play' && app.dir.pending?.v && !app.fast) { app.stage.update(dt); return; }
  app.voices.update(dt);
  if ((measureT -= dt) <= 0 || measured !== document.body.dataset.mode) { measureT = 0.15; measured = document.body.dataset.mode; measure(); }
  if (running) { app.dir.update(dt); app.vk.update(dt); autoVk(dt); app.trials.update(dt); app.wedge.update(dt); app.stage.update(dt); if (app.screen === 'play') pumpNet(dt); }
  app.sound.clock += dt;
};

let last = 0, perf = { t: 0, n: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  app.step(dt);
  // shed resolution, then the gathered light, then relief in flight, before frames
  const R = app.stage.R;
  if (!params.get('q') && app.screen === 'play') { perf.t += dt; perf.n++; if (perf.t > 3) { const avg = perf.t / perf.n; if (avg > 0.045 && R.dyn > 0.6) { R.dyn -= 0.1; resize(); } else if (avg > 0.045 && R.post.atmos?.on) R.post.atmos.on = false; else if (avg > 0.045 && app.stage.custom?.shed?.()) { /* lighter flight */ } else if (avg < 0.02 && R.dyn < 1) { R.dyn = Math.min(1, R.dyn + 0.05); resize(); } perf = { t: 0, n: 0 }; } }
  if (app.fast) { perf.skip = (perf.skip || 0) + 1; if (perf.skip % 6) return; }
  app.stage.render();
}

async function boot() {
  try { app.stage = new Stage($('scene'), wantQ()); } catch (e) { console.warn(e); return fail('Electric Sheep needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to continue from your last decision.'); });
  if (TRAILER) prefs.silent = true;
  app.sound = new Sound(prefs); app.voices = new Voices(app.sound, prefs); app.voices.off = QUICK;
  app.link = new Link({ status: netLabel, peers: netLabel, world: w => app.wedge.onWorld(w), event: (k, s) => app.wedge.heard(k, s) });
  app.dir = new Director(app); app.vk = new InterviewView(app); app.trials = new Trials(app); app.wedge = new Wedge(app);
  applyPrefs(); resize(); addEventListener('resize', resize);
  if (TRAILER) { const { install } = await import('./trailer.js'); show('loading', false); setScreen('trailer'); return install(app, { Script, CASES, CODEX, CHAPTERS, G }); }
  bind(); netLabel();
  let lifecycle = (a, b) => document.addEventListener('visibilitychange', () => (document.hidden ? a() : b()));
  try { const mod = await import('../../progress.js'); const real = mod.createProgress('electric-sheep', { initial: G.newSheet(), valid: G.validSheet, legacy: () => null, describe }); lifecycle = mod.lifecycle;
    if (QUICK) progress.mount = o => real.mount({ ...o, apply() {} }); else progress = real; /* test runs connect but never save */ } catch { /* memory only */ }
  lifecycle(() => { if (!QUICK) pause(); else app.link.leave(); }, () => { last = performance.now(); if (QUICK && app.screen === 'play') connect(); });
  try { await app.stage.preload('rosen', ['rachael']); } catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }
  show('loading', false);
  const jump = +params.get('ch');
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best Flying Wedge shift' }, describe, apply: (_, gone) => { if (gone) store.set(LOG, null); if (app.screen === 'title') { app.sheet = G.clone(progress.data); refreshTitle(); } }, ready: c => app.link.setClient(c) });
  const offline = () => { if (!app.link.client) { app.link.unavailable = true; if (app.link.status === 'connecting') app.link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (jump >= 1 && jump <= CHAPTERS.length) play(jump, { sheet: G.sheetFor(jump) }); else await toTitle();
}
boot();
