// Boot, screens and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { $, el, text, show, fmt, pct, retrigger, data } from './dom.js';
import { SECTORS, N_SECTORS as N } from '../core/galaxy.js';
import * as Sim from '../core/sim.js';
import { OP } from '../core/convocation.js';
import { MODE } from '../core/net.js';
import { loadBook, SIM_KEYS } from '../core/story.js';
import { blank, validSave, copySave, cleared, cap, CHAPTERS } from '../core/save.js';
import { Keeper } from '../core/keeper.js';
import { bookmark } from '../core/chronicle.js';
import { describe as describeSite, siteKey, changed } from '../core/site.js';
import SOURCE from '../core/book.js';
import { Stage } from './stage.js';
import { Session } from './session.js';
import { Link } from './live.js';
import { Oracle } from './oracle.js';
import { Sound } from './audio.js';
import { Voice, clips } from './voice.js';
import { GALAXY_LINES, captions, captionAt } from '../core/cues.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Labels } from './labels.js';
import { Layout } from './layout.js';
import { Hud, ACT_COL, EV_COL, MODES } from './hud.js';
import { RadiantUI } from './radiant-ui.js';
import { StoryUI, roman } from './story-ui.js';

const { ACTS, DOCTRINES, CRISES, STAT_NAMES } = Sim;
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: shortened flows for automated tests. Nothing is recorded.
const QUICK = params.has('quick');
const book = loadBook(SOURCE);

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } } };
const PREF = 'foundation.prefs-v1', GALAXY = 'foundation.galaxy-v1', LAST = 'foundation.last-v1', TAUGHT = 'foundation.taught-v1';
const KEEP = !QUICK && !TRAILER;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const clone = o => JSON.parse(JSON.stringify(o));
const prefs = { quality: 'auto', music: 0.7, sfx: 0.8, voice: 1, auto: true, muted: false, shake: calm ? 0 : 1, flash: calm ? 0 : 0.8, motion: calm ? 0 : 1, dof: 1, size: 1, rumble: true, hints: true, assist: false, reveal: true, text: 'fade', online: true, keys: clone(DEFAULT_KEYS) };
const savedPrefs = TRAILER ? null : store.get(PREF);
if (savedPrefs && typeof savedPrefs === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof savedPrefs[k] === typeof prefs[k]) prefs[k] = savedPrefs[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(savedPrefs.keys?.[k])) prefs.keys[k] = savedPrefs.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
if (params.has('auto')) prefs.auto = params.get('auto') !== '0';

const describe = d => `${cleared(d)}/${CHAPTERS} chapters · ${fmt(d.pts)} pts` + (d.dawn ? ` · earliest Second Empire ${d.dawn} F.E.` : d.best ? ` · best ${fmt(d.best)}` : '');
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { if (validSave(d)) this.data = d; }, menu() {}, hold() {} };
const keeper = KEEP ? new Keeper(store) : null;
const keep = d => { const was = progress.data; progress.checkpoint(d); keeper?.wrote(was, progress.data); };
const record = fn => { const d = copySave(progress.data); fn(d); if (validSave(d)) keep(d); return d; };
// Finish a run of checkpoints that closing the page cut short.
async function settleSaves(client) {
  if (!keeper) return;
  try {
    const view = await client.saves.load('auto'), owed = keeper.owed(view);
    client.saves.onChange(v => { if (!v.slot || v.slot === 'auto') keeper.seen(v, progress.data); });
    if (owed) { keep(owed); if (app.screen === 'title') refreshTitle(); }
  } catch { /* the slot stands as it is */ }
}

// ---------------------------------------------------------------- app
const app = {
  prefs, quick: QUICK, screen: 'loading', view: 'map', sel: -1, session: null, chron: null, mode: 'solo', dirty: false, paused: false, taught: {}, book,
  get touch() { return this.input?.touch ?? coarse; },
  sim() { return this.session ? this.session.sim : this.chron ? this.chron.sim : this.demo; },
  sfx(n, g = 1, pan = 0) { this.sound?.play(n, g, pan); this.cues?.push({ name: n, gain: g, pan }); },
  buzz(n = 1) { if (prefs.rumble && this.touch && navigator.vibrate) try { navigator.vibrate(n > 1 ? [T.hapticMs, 40, T.hapticMs] : T.hapticMs); } catch { /* unsupported */ } },
};
let last = 0, timers = { toast: 0, hint: 0, banner: 0 }, perf = { t: 0, n: 0, good: 0 }, saveT = 0, refuseAt = 0, demoAcc = 0, ended = false, buffered = null, foundN = 0;

function toast(t, bad, sec) { const e = $('toast'); text(e, t); e.classList.add('on'); e.classList.toggle('bad', !!bad); timers.toast = sec || (bad ? 2.6 : T.toastSec); }
if (KEEP) { const t = store.get(TAUGHT); if (t && typeof t === 'object') app.taught = t; }
function hint(k, html, sec = 7) { if (!prefs.hints || !FEEL.hints || app.taught[k] || TRAILER || QUICK) return; app.taught[k] = 1; store.set(TAUGHT, app.taught); $('hint').innerHTML = html; $('hint').classList.add('on'); timers.hint = sec; }
function banner(k, t, sub = '', col = '') { text('bkicker', k); text('btitle', t); text('bsub', sub); $('banner').style.setProperty('--c', col || '#e6c27e'); $('banner').classList.add('on'); timers.banner = T.bannerSec; }
function clearFx() { for (const k in timers) { timers[k] = 0; $(k).classList.remove('on'); } }
app.toast = toast; app.banner = banner; app.recaption = () => subtitles(app.voice?.cur?.clip);
app.refuse = (btn, why) => {
  const now = performance.now(); if (now - refuseAt < T.refuseCooldownMs) return; refuseAt = now;
  app.sfx('refuse'); if (btn) retrigger(btn, 'nope'); toast(why, true); app.buzz(2);
};
app.command = (cmd, btn) => {
  const S = app.session; if (!S) return false;
  const why = S.send(cmd);
  if (why) {
    // A press just short of the Insight it needs waits briefly for it.
    if (why === 'Not enough insight.' && cmd[0] === OP.ACT && S.rate > 0 && (ACTS[cmd[1]].cost - S.mine.ins) / (T.insightPerYear * S.rate) * 1000 < T.actionBufferMs * 4) { buffered = { cmd, t: T.actionBufferMs * 4 / 1000 }; return false; }
    app.refuse(btn, why); return false;
  }
  if (cmd[0] === OP.ACT) { app.actFx(cmd[1], cmd[2]); app.dirty = true; if (app.ground) app.ground.t = Math.min(app.ground.t, 1.5); if (QUICK && !S.live) S.c.speed = 2; }
  if (cmd[0] === OP.DOCTRINE) { app.sfx('enlighten'); app.dirty = true; toast(`Doctrine adopted: ${DOCTRINES[cmd[1]].name}.`); }
  if (cmd[0] === OP.VOTE) { app.sfx('select'); app.dirty = true; }
  if (cmd[0] === OP.FORECAST) toast('Forecast sealed.');
  handle(); app.hud.refresh();
  saveT = Math.max(saveT, T.autosaveSec - T.autosaveSoonSec);
  return true;
};
app.actFx = (a, i) => {
  const G = app.stage.gal, p = G.project(i);
  G.ripple(i, ACT_COL[a], a === 4 ? 22 : 13);
  app.sfx(ACTS[a].id, 1, (p.x / innerWidth - 0.5) * 1.2); app.buzz();
  if (a === 4) app.stage.shake(0.35);
  G.sync(app.sim(), true);
};
app.act = (a, btn) => {
  if (app.sel < 0) return;
  if (app.chron) return app.story.perform(a, app.sel, btn);
  if (app.command([OP.ACT, a, app.sel], btn)) { app.stage.gal.sync(app.sim(), true); text('actdesc', `${ACTS[a].name}: under way at ${SECTORS[app.sel].name}.`); hint('after', `The future has moved. Open the <b>Projection</b>${app.touch ? '' : ` (<kbd>${keyName(prefs.keys.view[0])}</kbd>)`} to see how.`, 6); }
};

app.select = (i, fly) => {
  const G = app.stage.gal;
  if (i !== app.sel && i >= 0) app.sfx('select', 0.8);
  app.sel = i; G.sel = i; if (app.session) app.session.sel = i;
  if (fly && i >= 0) G.flyTo(i, Math.min(G.goal.dist, 110));
  if (app.view === 'orbit') { if (i < 0) app.setView('map'); else visit(); }
  if (app.session) app.hud.refresh(); else app.hud.sector();
  app.layout();
  // A world tapped low on an upright screen would end up under its own sheet.
  if (i >= 0 && !fly && app.lay.lay === 'tall' && app.view === 'map') {
    const f = app.lay.free, y = G.project(i).y + G.offsetY - (G.ty || 0);
    if (y > innerHeight - f.b - 30 || y < f.t + 30) G.flyTo(i);
  }
};
app.setMode = m => {
  const G = app.stage.gal;
  if (m === 'hold') { const P = app.oracle.base; if (!P) { app.oracle.project(app.sim()); return toast('The projection is still forming. Try again in a moment.'); } G.hold = P.hold; G.holdN = P.done; toast(`Forecast: how likely each sector is Foundation in ${P.y1} F.E.`); }
  G.mode = m; G.sync(app.sim(), true);
  for (const b of $('modes').children) b.setAttribute('aria-checked', String(b.dataset.m === m));
};
app.showHold = () => { app.setView('map'); app.setMode('hold'); };

const narrow = () => app.lay.compact;
app.layout = () => { app.lay.mode(); app.lay.measure(); };

function setBody(view) {
  app.view = view; data(document.body, 'view', view); subtitles(app.voice?.cur?.clip);
  if (view !== 'orbit') landing(null);
  show('rad', view === 'radiant'); show('tools', view === 'map' && !app.story?.trial.on); show('orbitbar', view === 'orbit');
  $('v-map').setAttribute('aria-selected', String(view !== 'radiant')); $('v-rad').setAttribute('aria-selected', String(view === 'radiant'));
  app.input.clear(); app.labels.clear(); app.stage.gal.hover = -1;
}
app.setView = (v, o) => {
  if (v === app.view && !o) return;
  setBody(v); timers.hint = 0; $('hint').classList.remove('on'); if (v !== 'map' && !ended) { timers.banner = 0; $('banner').classList.remove('on'); }
  if (v === 'radiant') {
    app.stage.go('radiant', 1); app.sfx('radiant'); timers.hint = 0; $('hint').classList.remove('on');
    if (app.chron || narrow()) app.rui.fold(narrow() && !o?.whatIf && o?.focus !== 'faith');
    else app.rui.fold(false);
    app.rui.open(o || {});
    hint('rad', `Each thread is one possible future. ${app.touch ? 'Tap' : 'Click'} along them to read a year; compare a <b>What if</b> before you commit.`);
    app.sound?.ambience(0.05, 500);
  } else { if (app.chron) { timers.hint = 0; $('hint').classList.remove('on'); } app.stage.go('map'); app.stage.gal.sync(app.sim(), true); app.sound?.ambience(0.04, 220); if (app.stage.gal.mode === 'hold') app.setMode('political'); }
  app.layout(); if (app.session) app.hud.refresh();
};
// The scene behind a set piece.
app.stageFor = st => {
  timers.hint = 0; $('hint').classList.remove('on');
  setBody('trial'); app.layout();
  app.sound?.ambience(st.plate ? 0.025 : 0.05, st.dio === 'gold' ? 400 : 180);
  data(document.body, 'stage', st.plate || st.space || (st.dio ? 'dio' : 'site'));
  return app.stage.backdrop(st);
};
app.backdrop = st => {
  if (app.view !== 'scene') { timers.hint = 0; $('hint').classList.remove('on'); }
  setBody('scene'); app.layout();
  app.sound?.ambience(st.plate ? 0.025 : 0.05, st.plate === 'foundry' || st.plate === 'reactor' ? 400 : 180);
  data(document.body, 'stage', st.plate || st.space || 'site');
  return app.stage.backdrop(st);
};
function visit() {
  const i = app.sel, s = app.sim(); if (i < 0) return;
  const w = SECTORS[i], o = s.own[i];
  setBody('orbit'); landing(null); app.layout(); app.sfx('warp', 0.7); app.stage.warp(0.8);
  app.stage.backdrop({ view: 'orbit', space: 'orbit', kind: w.kind, seed: i + 1, key: 'o' + i, shift: 0.1, ruin: i === 0 && s.sack ? 0.8 : Math.max(0, 0.5 - s.dev[i]), lights: 0.2 + s.tech[i] * 1.3, ship: o === 0 ? 'cruiser' : o === 1 ? (s.year < 120 ? 'liner' : 'trader') : 'escort' }).then(ok => { if (ok && !QUICK && !TRAILER) setTimeout(() => app.stage.site.warm(), 800); });
}

// From orbit down to the surface of the selected world, and back.
// ground: null in orbit, else { i, key, ready, t }.
function landing(g) {
  app.ground = g; const b = $('land');
  text(b, !g ? 'Land' : g.ready ? 'Lift off' : 'Descending…'); b.setAttribute('aria-busy', String(!!g && !g.ready));
  show('landcam', !!g?.ready); data(document.body, 'ground', !g ? '' : g.ready ? 'down' : 'wait');
  app.lay.due = true;
}
const ashore = () => !!app.ground?.ready && app.stage.view === 'site';
function land(stay) {
  const i = app.sel, s = app.sim(); if (i < 0 || app.view !== 'orbit') return;
  const d = describeSite(s, i), key = 'g' + siteKey(d), g = stay ? app.ground : { i, key, ready: false, t: T.siteRefreshSec };
  g.key = key; g.d = d;
  if (!stay) { landing(g); app.sfx('swoosh'); app.stage.warp(0.4); }
  return app.stage.backdrop({ site: d, key, stay }).then(ok => {
    if (app.ground !== g || g.key !== key) return;
    if (!ok) { if (app.stage.view === 'map') { toast('The surface could not be reached. Check your connection.', true); visit(); } return; }
    if (stay) return;
    g.ready = true; landing(g); app.sound?.ambience(0.05, 320);
    hint('land', `${app.touch ? 'Drag' : 'Drag or use the arrow keys'} to look around ${SECTORS[i].name}, and ${app.touch ? 'pinch' : 'scroll'} to move closer. What you do here changes the port.`, 6);
  });
}
function toggleLand() {
  if (app.view !== 'orbit') { if (app.sel < 0) return; setBody('orbit'); app.layout(); }
  if (app.ground) { app.sound?.ambience(0.04, 220); visit(); } else land(false);
}
// History moves on below: rebuild the port once its state has visibly changed.
function watchGround(dt) {
  const g = app.ground; if (!g?.ready || (g.t -= dt) > 0) return;
  g.t = T.siteRefreshSec;
  if (app.session.rate <= 16 && changed(g.d, describeSite(app.sim(), g.i))) land(true);
}

// ---------------------------------------------------------------- flow
function screen(name) {
  app.screen = name; data(document.body, 'screen', name);
  show('title', name === 'title'); show('hud', name === 'galaxy'); show('story', name === 'chronicle'); show('shared', name !== 'title'); show('pausemenu', false);
  app.paused = false; app.voice?.hold(false); app.input.enabled = name !== 'title'; app.input.clear();
}
function teardown() {
  app.voice?.stop(); show('subs', false);
  document.body.dataset.stage = '';
  if (app.session) saveGalaxy();
  if (app.chron) app.checkpoint();
  disarm();
  flushFound();
  app.link.leave(); app.session = null; app.chron = null; app.story.stop(); app.oracle.clear();
  app.sel = -1; app.stage.gal.sel = -1; delete document.body.dataset.paused; app.stage.gal.setRoute(null); app.hud.sector(); app.hud.reset(); clearFx(); buffered = null; ended = false;
  app.stage.gal.mode = 'political'; for (const b of $('modes').children) b.setAttribute('aria-checked', String(b.dataset.m === 'political'));
}
function opening(G, early) { G.home(); const k = app.lay.lay === 'tall' ? 0.6 : 0.3; if (early) { G.goal.x = SECTORS[1].x * k; G.goal.z = SECTORS[1].z * k; G.goal.dist *= 0.92; } }
function newDemo() { app.demo = Sim.atYear(120 + Math.floor(Math.random() * 200), 3 + Math.floor(Math.random() * 50)); }
app.toTitle = () => {
  teardown(); progress.menu();
  screen('title'); setBody('map'); app.stage.go('map', 1);
  const G = app.stage.gal; if (!app.demo) newDemo();
  G.overlay = 0.55; G.sync(app.demo, true); G.home(); G.goal.pitch = 0.62; G.goal.dist *= app.lay.lay !== 'tall' ? 0.75 : 0.8;
  app.layout(); refreshTitle(); app.sound?.score('theme'); app.sound?.ambience(0.03);
  if (!coarse) document.querySelector('#title .menu .primary').focus({ preventScroll: true });
};
const savedYear = () => { const g = KEEP ? store.get(GALAXY) : null, y = g?.s?.k?.[1]; return Number.isFinite(y) ? y : -1; };
const markOf = n => bookmark(book, n, app.journal(n));
function whereIs(i, beat) {
  const m = markOf(book.chapters[i].part), ch = book.chapters[m ? m.ch : i];
  if (m?.over) return ch.n === book.parts[ch.part - 1].chapters.length ? `Part ${roman(ch.part)} complete · ${book.parts[ch.part - 1].title}` : `Part ${roman(ch.part)} · ${book.chapters[ch.i + 1].title}`;
  const b = m ? m.beat : beat;
  return `Part ${roman(ch.part)} · ${ch.title}` + (b > 0 ? ` · page ${b + 1} of ${ch.beats.length}` : '');
}
function refreshTitle(_, wiped) {
  if (wiped && KEEP) { keeper.drop(); store.del(GALAXY); store.del(LAST); store.del(TAUGHT); app.taught = {}; }
  const d = progress.data, n = cleared(d), going = n > 0 || d.beat > 0 || d.at > 0 || book.parts.some(p => markOf(p.n)?.touched), y = savedYear();
  text('chlabel', going ? 'Continue the Chronicle' : 'Begin the Chronicle');
  text('chsub', going ? whereIs(d.at, d.beat) : 'Play the whole novel, from Trantor to Korell');
  text('sololabel', y >= 0 ? 'Resume your Galaxy' : 'Guide a Galaxy alone');
  text('solosub', y >= 0 ? `${y} F.E. · offline, with two fellow Speakers` : 'Offline, with two fellow Speakers');
  text('record', going || d.ages ? describe(d) : '');
  // Offer first whatever was played last.
  const lead = y >= 0 && store.get(LAST) === 'solo' ? 'solo' : 'chronicle';
  for (const id of ['chronicle', 'solo']) $(id).classList.toggle('primary', id === lead);
}
// A second press within a few seconds confirms an action that discards a saved Galaxy.
let armed = null;
function disarm() { if (!armed) return; clearTimeout(armed.t); armed.node.textContent = armed.label; armed = null; }
function sure(btn, ask) {
  const y = savedYear();
  if (y < 0 || armed?.btn === btn) { disarm(); return true; }
  disarm();
  const node = btn.querySelector('b') || btn;
  armed = { btn, node, label: node.textContent, t: setTimeout(disarm, T.confirmSec * 1000) };
  node.textContent = ask; toast(`This replaces your saved Galaxy in ${y} F.E. Press again to go ahead.`);
  return false;
}

const seedNow = () => QUICK ? 5 : 1 + Math.floor(Math.random() * 1e6);
function legacy() {
  const d = progress.data; if (QUICK || (!d.bank && !d.fx.some(Boolean))) return {};
  const fx = Object.fromEntries(SIM_KEYS.map((k, i) => [k, d.fx[i]]));
  record(n => { n.bank = 0; n.fx = n.fx.map(() => 0); });
  return { insight: d.bank, fx };
}
app.launch = (mode, o = {}) => {
  teardown(); app.mode = mode;
  let S;
  const saved = mode === 'solo' && !o.sim && !o.fresh && !QUICK && !TRAILER ? store.get(GALAXY) : null;
  if (saved) try { S = new Session({ saved, seed: seedNow() }); if (!Number.isFinite(S.sim.year) || !S.sim.f[1]) S = null; } catch { S = null; }
  const resumed = !!S;
  if (!S) {
    let sim = o.sim || null;
    if (QUICK && mode === 'solo') sim = Sim.atYear(46, 5);
    S = new Session({ seed: o.seed || seedNow(), sim, ...(mode === 'solo' && !TRAILER ? legacy() : {}), ...(o.bots !== undefined ? { bots: o.bots } : {}) });
  }
  app.session = S; S.link = app.link; ended = false;
  if (QUICK) { S.boost = 1; S.c.speed = 0; }
  screen('galaxy'); setBody('map');
  const G = app.stage.gal; G.overlay = 1; app.stage.go('map', 1); G.sync(S.sim, true);
  opening(G, !resumed && S.sim.year < 60);
  const was = resumed && saved.ui && typeof saved.ui === 'object' ? saved.ui : {};
  if (Array.isArray(was.cam) && was.cam.length === 5 && was.cam.every(Number.isFinite)) { [G.goal.x, G.goal.z, G.goal.dist, G.goal.yaw, G.goal.pitch] = was.cam; G.clampGoal(); }
  $('realmhead').setAttribute('aria-expanded', String(!narrow() && innerHeight >= 640));
  app.hud.reset(); app.hud.y = -1; app.hud.refresh(); app.hud.update(0); app.layout();
  if (was.mode !== 'hold' && MODES.some(m => m[0] === was.mode)) app.setMode(was.mode);
  if (KEEP && mode === 'solo') { store.set(LAST, 'solo'); saveT = 0; saveGalaxy(); }
  data(document.body, 'runs', +(document.body.dataset.runs || 0) + 1);
  progress.start(MODE);
  app.sound?.score('galaxy', 0); app.sound?.ambience(0.04);
  if (mode === 'live') app.link.attach(S);
  netLabel();
  if (!TRAILER) {
    app.oracle.project(S.sim);
    if (resumed) banner('Welcome back', `${S.sim.year} F.E.`, `${Sim.instrument(S.sim)} · ${pct(S.sim.f[1].n / N)} of the Galaxy`);
    else if (o.sim) banner('Beyond the Chronicle', `${S.sim.year} F.E.`, 'From here, history is yours to guide.');
    else banner('The Convocation', '0 F.E.', 'Guide the Foundation to a Second Empire.');
    if (mode !== 'live') narrate(resumed ? 'resume' : o.sim ? 'beyond' : 'open', 1, 1.2);
    if (was.view === 'radiant') app.setView('radiant');
    setTimeout(() => { if (app.session === S) hint('start', `${app.touch ? 'Tap' : 'Click'} a world near <b>Terminus</b> and spend Insight to shape its future. Time runs on by itself.`, 8); }, 3500);
  }
  document.activeElement?.blur?.();
};
app.fromChronicle = (c, btn) => { if (btn && !sure(btn, 'Replace saved Galaxy?')) return; const sim = Sim.clone(c.sim); sim.hist = c.sim.hist.slice(); sim.manual = false; if (sim.year < 50 && c.part.n === 2) Sim.advanceCanon(sim, 50); app.launch('solo', { sim }); };
function saveGalaxy() {
  const S = app.session; if (!S || app.mode !== 'solo' || !KEEP) return;
  const g = S.save(), G = app.stage.gal, c = G.goal;
  if (g) { g.ui = { cam: [c.x, c.z, c.dist, c.yaw, c.pitch].map(v => Math.round(v * 100) / 100), mode: G.mode, view: app.view === 'radiant' ? 'radiant' : 'map' }; store.set(GALAXY, g); }
  else if (S.over) store.del(GALAXY);
}

app.journal = n => KEEP ? progress.data.j[n - 1] || '' : '';
// Return to the place kept in part n, or begin it.
app.playPart = n => { const m = markOf(n); if (m) app.play(m.ch, m.beat, true); else app.play(book.parts[n - 1].chapters[0].i); };
app.play = (i, beat = 0, back = false) => {
  disarm();
  if (app.chron) app.checkpoint();
  if (KEEP) store.set(LAST, 'chronicle');
  if (app.screen !== 'chronicle') {
    teardown(); screen('chronicle'); app.chron = app.story.c; app.stage.gal.overlay = 1;
    progress.hold();
    if (prefs.online && !TRAILER) app.link.attach(reader);
    app.sound?.score('chronicle');
    data(document.body, 'runs', +(document.body.dataset.runs || 0) + 1);
  }
  else if (app.paused && prefs.online && !TRAILER) app.link.attach(reader);
  app.paused = false; app.voice?.hold(false); show('pausemenu', false); app.input.enabled = true;
  app.story.start(i, beat, { journal: app.journal(book.chapters[i]?.part || 1), resume: back });
  app.stage.gal.sync(app.chron.sim, true);
  netLabel(); app.layout();
};
const reader = {
  where: () => ({ m: 1, c: app.chron?.ch?.i ?? 0, s: 0 }),
  adopt(g, seat, fresh) {
    const top = g.l.at(-1)?.[0] ?? 0;
    if (!fresh) for (const [n, who, k, a] of g.l) if (n > this.seen && k === OP.ECHO && who !== seat && book.chapters[a]) toast(`${app.link.peers.get(who)?.name || 'A Speaker'} finished “${book.chapters[a].title}”.`);
    this.seen = top; netLabel();
  },
  detach() { netLabel(); }, seen: 0,
};
// Written after every step, so closing the page loses nothing.
app.checkpoint = () => {
  const c = app.chron; if (!c?.ch || !KEEP) return;
  const j = c.journal(), on = c.over && !c.lastOfPart;
  record(d => { d.j[c.part.n - 1] = j; d.at = c.ch.i + (on ? 1 : 0); d.beat = c.over ? 0 : cap('beat', c.b); d.seen = cap('seen', d.seen + foundN); }); foundN = 0;
};
app.found = n => { foundN += n; };
function flushFound() { if (foundN && !QUICK && !TRAILER) record(d => { d.seen = cap('seen', d.seen + foundN); }); foundN = 0; }
app.chapterDone = (r, c) => {
  if (TRAILER) return;
  app.link.echo([OP.ECHO, r.i, r.grade - 1]);
  if (QUICK) return;
  record(d => {
    const g = d.ch.split(''); g[r.i] = String(Math.max(+g[r.i], r.grade)); d.ch = g.join('');
    d.j[c.part.n - 1] = c.journal(); d.at = r.part ? r.i : r.i + 1; d.beat = 0; d.pts = cap('pts', d.pts + r.pts); d.seen = cap('seen', d.seen + foundN); d.bank = cap('bank', d.bank + r.insight);
    d.fx = d.fx.map((v, i) => Math.max(-20, Math.min(20, v + r.fx[i])));
  });
  foundN = 0;
};

function pause() {
  if (app.paused || (app.screen !== 'galaxy' && app.screen !== 'chronicle')) return;
  app.paused = true; app.input.enabled = false; app.input.clear(); app.story.trial.release(); buffered = null;
  const S = app.session;
  if (S) {
    saveGalaxy();
    text('ptitle', S.live ? 'Menu' : 'Paused');
    text('pausenote', `Goal: a Second Empire holding 60% of the Galaxy. Now ${pct(S.sim.f[1].n / N)} in ${S.sim.year} F.E.` + (app.mode === 'live' ? ' The shared Galaxy runs on while you are away.' : KEEP && !S.over ? ' Your Galaxy is saved automatically.' : ''));
    show('restart', app.mode === 'solo'); show('pparts', false); show('pagain', false);
  } else {
    const c = app.chron; app.checkpoint();
    text('ptitle', 'Paused'); text('pausenote', `Part ${roman(c.part.n)}, chapter ${c.ch.n}: ${c.ch.title}. ${c.due ? c.due.text : c.part.blurb}` + (KEEP ? ' Your place is saved automatically.' : ''));
    show('restart', false); show('pparts', true); show('pagain', true);
  }
  app.link.leave(); app.voice?.hold(true);
  show('pausemenu', true); data(document.body, 'paused', 1); $('resume').focus({ preventScroll: true });
}
function resume() {
  if (!app.paused) return;
  disarm();
  app.paused = false; app.voice?.hold(false); show('pausemenu', false); delete document.body.dataset.paused; app.input.enabled = true; last = performance.now();
  if (app.session && app.mode === 'live') app.link.attach(app.session);
  if (app.chron && prefs.online) app.link.attach(reader);
  netLabel();
}

function netLabel() {
  const s = app.link.status, n = app.link.peers.size + 1;
  document.body.classList.toggle('shared', !!app.session && app.mode === 'live');
  if (app.session) { text('net', app.mode !== 'live' ? 'Solo' : s === 'live' ? (n > 1 ? `Live · ${n} Speakers` : 'Live') : { off: 'Offline', connecting: 'Connecting', retrying: 'Reconnecting' }[s]); data($('net'), 's', s); }
  if (app.chron) { text('snet', s === 'live' && n > 1 ? `${n - 1} other${n > 2 ? 's' : ''} online` : ''); data($('snet'), 's', s); }
  app.lay.due = true;
}

// ---------------------------------------------------------------- events
// The narrator marks the great turns of history. Minor ones wait their turn or pass in silence.
let narratedAt = -99, wins = 0;
function narrate(key, rank = 0, delay = 0.6) {
  const V = app.voice, now = performance.now() / 1000;
  if (!V?.enabled || !app.session) return;
  if (rank < 1 && (V.busy || now - narratedAt < T.voiceGalaxyGapSec)) return;
  if (rank === 1 && V.busy && V.rank > 1) return;
  const ci = /^crisis(\d)$/.exec(key), t = ci ? `A Seldon Crisis. ${CRISES[ci[1]].name}. ${CRISES[ci[1]].text}` : GALAXY_LINES[key][1];
  if (V.play(clips('galaxy', key, { t }), { delay, tag: 'galaxy' })) { V.rank = rank; narratedAt = now; }
}
function narrateEvent(e) {
  if (e.type === 'crisis' && e.w >= 3 && app.session.sim.pending >= 0) narrate('crisis' + app.session.sim.pending, 2, 1.2);
  else if (e.type === 'fall' && e.w >= 3) narrate(/Sack/.test(e.text) ? 'sack' : /conqueror/.test(e.text) ? 'mutantEnd' : 'empire', 2);
  else if (e.type === 'war' && e.w >= 3) narrate('mutant', 2);
  else if (e.type === 'join' && e.w >= 3) narrate('trantor', 1);
  else if (e.type === 'crisis-won' && /renewal/.test(e.text)) narrate('renew', 1);
  else if (e.type === 'revolt' && e.y === 30) narrate('anacreon');
  else if (e.type === 'revolt' && e.y === 38) narrate('daribow');
}
let caption = null;
function subtitles(c) {
  // The task panel already prints the task and its result.
  const shown = app.chron && app.story.inTask && (c?.k === 't' || c?.k === 'done');
  const on = !!c?.t && !shown && (app.view !== 'scene' || !app.chron || app.story.folded);
  show('subs', on);
  caption = on ? captions(c.t, (app.lay.compact ? T.captionCharsCompact : T.captionChars) / Math.max(1, prefs.size)) : null;
  if (on) { text('subw', c.who === 'N' ? '' : c.name); text('subt', captionAt(caption, app.voice.progress)); }
}
function handle() {
  const S = app.session; if (!S) return;
  const G = app.stage.gal, H = app.hud, fast = S.rate > 20;
  for (const e of S.out.splice(0)) {
    if (e.type === 'reset') {
      G.sync(S.sim, true); app.dirty = true; ended = false; show('ending', false);
      if (!e.undo) { H.reset(); app.oracle.clear(); if (!TRAILER) app.oracle.project(S.sim); if (!S.over && !e.left && !e.joined) progress.start(MODE); }
      if (e.joined) { narrate(S.sim.year > 5 ? 'joined' : 'open', 1, 1); opening(G, S.sim.year < 60); if (S.sim.year > 5) banner('The Convocation', `${S.sim.year} F.E.`, 'You take your seat in a history already under way.'); }
      else if (e.left) { if (!app.paused) toast('Connection lost. This Galaxy carries on here.'); }
      else if (!e.undo) { narrate('again', 1); opening(G, true); banner('A new age', '0 F.E.', 'The exiles land on Terminus once more.'); }
      if (app.view === 'radiant') app.rui.open();
      netLabel(); continue;
    }
    if (e.kind === 'event') {
      const col = EV_COL[e.type] || '#fff';
      if (e.w >= 2 || !fast || e.type === 'join' && Math.random() < 0.2) H.push(e.y, e.text, e.type, e.at);
      if (e.w >= 2) narrateEvent(e);
      if (e.at >= 0 && (e.w >= 2 || (!fast && G.ripples.length < 5))) G.ripple(e.at, col, e.w >= 3 ? 22 : e.w === 2 ? 12 : 7);
      switch (e.type) {
        case 'crisis': if (e.w >= 3) { timers.banner = 0; $('banner').classList.remove('on'); app.sfx('crisis'); app.stage.shake(0.5); app.stage.flash(0.12, 1, 0.3, 0.25); app.buzz(2); if (app.view === 'orbit') app.setView('map'); } else app.sfx('war'); break;
        case 'crisis-won': case 'crisis-lost': break;
        case 'fall': if (e.w >= 3) { banner(String(e.y) + ' F.E.', e.at === 0 && S.sim.sack === e.y ? 'The Great Sack' : 'An age ends', e.text, col); app.sfx('fall'); app.stage.shake(0.7); app.stage.flash(0.2, 1, 0.4, 0.2); } else app.sfx('war', 0.7); break;
        case 'war': if (e.w >= 3) { banner('Deviation', 'The Unforeseen', e.text, col); app.sfx('crisis'); app.stage.shake(0.6); } else if (e.w >= 2) app.sfx('war', 0.6); break;
        case 'join': if (e.w >= 3) { banner(String(e.y) + ' F.E.', 'Trantor', e.text, col); app.sfx('triumph'); } else if (e.w >= 2 || !fast) { app.sfx('join', e.w >= 2 ? 1 : 0.5); } break;
        case 'revolt': if (e.w >= 2) app.sfx('revolt', 0.7); break;
        case 'second': app.stage.flash(0.35); app.sfx('triumph'); for (let k = 0; k < 6; k++) G.ripple(k, '#ffd870', 40); break;
      }
      continue;
    }
    if (e.kind === 'ping') { G.ripple(e.i, '#7fe0b0', 18); app.sfx('ping'); H.push(S.sim.year, `${S.nameOf(e.who)} signals ${SECTORS[e.i].name}.`, 'peer', e.i); continue; }
    if (e.kind === 'over') { finishAge(); continue; }
    if (e.kind !== 'log') continue;
    const who = e.mine ? 'You' : S.nameOf(e.who), y = S.sim.year;
    if (e.k === OP.ACT || e.k === 11) {
      if (!e.mine) { G.ripple(e.b, ACT_COL[e.a], 10); if (e.who < 100000) H.push(y, `${who} · ${ACTS[e.a].name} at ${SECTORS[e.b].name}.`, 'peer', e.b); hint('concord', 'Act beside another Speaker\'s recent work for <b>Concord</b>: half again the effect.', 6); }
      if (e.k === 11) { G.ripple(e.b, '#ffffff', 20); if (e.mine) { app.sfx('concord'); toast('Concord! Your work joins another Speaker\'s.'); } }
    } else if (e.k === OP.DOCTRINE) { H.push(y, `${who} set the doctrine to ${DOCTRINES[e.a].name}.`, 'act'); app.dirty = true; }
    else if (e.k === OP.ECHO) { const t = `${who} finished “${book.chapters[e.a]?.title}” in the Chronicle. +5 Insight.`; H.push(y, t, 'echo'); if (!e.mine) toast(t); app.sfx('join'); app.echoes = (app.echoes || 0) + 1; }
    else if (e.k === 20) {
      const C = CRISES[e.a >> 2], o = C.opts[e.a & 3], ok = !!e.b; app.dirty = true;
      banner(ok ? 'Crisis overcome' : 'The Plan deviates', C.name, ok ? `${o[0]} prevails.` : `${o[0]} fails. It leaned on ${STAT_NAMES[o[1]]}, and the odds went against us.`, ok ? '#7fe0b0' : '#ff6b6b');
      narrate(ok ? 'won' + (wins++ % 3) : 'lost' + (wins++ % 2), 1, 1);
      if (ok) { app.sound?.sting('clear'); app.sfx('good'); app.stage.flash(0.15, 0.6, 1, 0.8); } else { app.sound?.sting('defeat'); app.sfx('poor'); app.stage.shake(0.6); }
      if (QUICK && !S.live) S.boost = 30;
    } else if (e.k === 21 && e.mine) { toast(e.b ? 'Your forecast came true. +35 Insight.' : 'Your forecast missed. The future kept its own counsel.', !e.b); app.sfx(e.b ? 'good' : 'poor'); }
  }
}

function finishAge() {
  const S = app.session; if (ended) return; ended = true;
  const s = S.sim, m = S.mine, won = !!s.second, score = cap('best', m.pts);
  const res = s.results.filter(r => !r.skip), w = res.filter(r => r.ok).length;
  if (!QUICK && !TRAILER) {
    const d = copySave(progress.data); d.best = Math.max(d.best, score); d.ages = cap('ages', d.ages + 1); if (won && (!d.dawn || s.second < d.dawn)) d.dawn = cap('dawn', s.second);
    const was = progress.data; progress.finish(score, d); keeper?.wrote(was, progress.data); if (app.mode === 'solo') store.del(GALAXY);
  }
  if (app.view !== 'map') app.setView('map');
  app.select(-1); app.stage.gal.home();
  text('ekicker', won ? `${s.second} F.E.` : `${s.year} F.E.`); text('etitle', won ? 'The Second Empire' : 'The long night continues');
  text('etext', won ? (s.second < 950 ? `${1000 - s.second} years ahead of Seldon's reckoning. The interregnum is over.` : s.second <= 1100 ? 'Within a lifetime of Seldon\'s thousand years, the Galaxy is one again.' : `${s.second - 1000} years late, but the Plan is fulfilled.`) : `The Foundation holds ${pct(s.f[1].n / N)} of the Galaxy. ${w < res.length / 2 ? 'Too many crises went against it.' : 'Its growth came too slowly for this age.'}`);
  $('estats').replaceChildren(...[['Crises overcome', `${w} / ${res.length}`], ['Sectors held', `${s.f[1].n} / ${N}`], ['Concord', m.conc], ['Deviation', Math.round(s.g.chaos)]].flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
  show('eon', !S.live); $('ending').dataset.score = score; $('ending').dataset.won = won ? 1 : 0;
  app.endT = 0; app.endScore = score; text('escore', '0');
  app.sound?.sting(won ? 'victory' : 'defeat'); narrate(won ? 'second' : 'night', 3, 1.5);
  banner(won ? `${s.second} F.E.` : 'The age closes', won ? 'A Second Galactic Empire' : 'Darkness endures', '', won ? '#ffd870' : '#ff6b6b');
  timers.banner = 2.2;
}

// ---------------------------------------------------------------- loop
function frame(dt) {
  const G = app.stage.gal, S = app.session;
  for (const k in timers) if (timers[k] > 0) {
    const e = $(k), waiting = e.style.display === 'none';
    if (waiting && k === 'hint') continue;
    timers[k] -= waiting ? dt * 0.5 : dt; if (timers[k] <= 0) e.classList.remove('on');
  }
  const kk = 1 - Math.exp(-6 * dt); G.offsetX += ((G.tx || 0) - G.offsetX) * kk; G.offsetY += ((G.ty || 0) - G.offsetY) * kk;
  if (Math.abs(G.offsetX) < 0.5 && !G.tx) G.offsetX = 0; if (Math.abs(G.offsetY) < 0.5 && !G.ty) G.offsetY = 0;
  app.input.update(dt);
  app.link.update(dt);
  if (app.screen === 'title') {
    G.goal.yaw += dt * 0.02 * prefs.motion; demoAcc += dt * 8;
    while (demoAcc >= 1) { demoAcc--; Sim.step(app.demo); const e = app.demo.events.pop(); app.demo.events.length = 0; if (e && e.at >= 0) G.ripple(e.at, EV_COL[e.type], 10); }
    if (app.demo.year > 1100) newDemo();
    G.sync(app.demo); text('demoyear', `The Galaxy turns · ${app.demo.year} F.E.`);
  } else if (S && !app.paused) {
    if (app.drive) app.drive(S, dt); else S.update(dt);
    if (buffered) { buffered.t -= dt; if (!S.check(buffered.cmd)) { const c = buffered.cmd; buffered = null; app.command(c); } else if (buffered.t <= 0) buffered = null; }
    handle();
    if (QUICK && !S.live && !S.over && !S.sim.second && S.boost > 3) { S.sim.manual = false; if (S.sim.year > 150) for (let i = 0; i < 120; i++) S.sim.own[i] = 1; }
    G.sync(S.sim);
    app.hud.update(dt); watchGround(dt);
    if (ended) {
      app.endT += dt; const wait = QUICK ? 0.2 : 2.4;
      if (app.endT > wait) { if ($('ending').hidden) { show('ending', true); document.body.classList.add('deciding'); app.lay.due = true; if (!coarse) $('enext').focus({ preventScroll: true }); } const k = FEEL.countUp ? Math.min(1, (app.endT - wait) / T.countUpSec) : 1; text('escore', fmt(app.endScore * (1 - (1 - k) ** 3))); }
    }
    saveT += dt; if (saveT > T.autosaveSec) { saveT = 0; saveGalaxy(); netLabel(); }
    if ((app.slowT = (app.slowT || 0) - dt) <= 0) {
      app.slowT = 1; netLabel();
      app.sound?.score('galaxy', S.sim.pending >= 0 || S.sim.f[8].on ? 1 : 0);
      if (!TRAILER && app.view === 'map' && !app.oracle.busy && app.oracle.stale(S.sim) && S.rate <= 16) { app.oracle.project(S.sim); app.dirty = false; }
      if (S.sim.year > 20 && app.view === 'map' && S.sim.pending < 0) hint('doc', 'Choose a <b>doctrine</b> suited to the age. ▲ marks one whose time has come.');
    }
  } else if (app.chron && !app.paused) app.story.update(dt);
  if (app.screen !== 'title') {
    app.oracle.update(app.view === 'radiant' ? T.projBudgetMs * 2 : T.projBudgetMs / 2);
    if (app.view === 'radiant') app.rui.update(dt);
  }
  app.lay.update(dt);
  app.stage.render(dt);
  if (app.chron) app.story.trial.draw(app.paused ? 0 : dt);
  if (app.screen === 'title' || app.hideLabels) return;
  if (app.view === 'map' && app.stage.view === 'map') {
    const o = app.chron ? app.story.marks() : { peers: [...app.link.peers.values()].filter(p => p.s >= 0 && !p.m).map(p => [p.s, p.name]) };
    app.labels.map(G, app.sim(), o);
  } else if (app.view === 'radiant') app.labels.radiant(app.stage.rad, app.rui.hot, narrow());
}
app.frame = frame;

function adapt(dt) {
  if (TRAILER || params.has('q') || !FEEL.adaptiveRes) return;
  perf.t += dt; perf.n++;
  if (perf.t < T.adaptSec) return;
  const ms = perf.t / perf.n * 1000, g = app.stage.gfx; perf.t = perf.n = 0;
  let d = g.dyn;
  // Still slow at the lowest resolution: on Auto, drop a tier.
  perf.bad = ms > T.stepDownMs && d <= T.adaptFloor && !app.stage.loading ? (perf.bad || 0) + 1 : 0;
  const down = LEVELS[LEVELS.indexOf(app.stage.level) - 1];
  if (perf.bad >= T.stepDownAfter && prefs.quality === 'auto' && down !== 'auto') { perf.bad = 0; app.stage.auto = down; app.stage.setQuality(down); applyPrefs(); return; }
  if (ms > T.frameBudgetMs * 1.3 && d > T.adaptFloor) { d = Math.max(T.adaptFloor, d - 0.1); perf.good = 0; }
  else if (ms < T.frameBudgetMs * 0.85 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== g.dyn) { g.dyn = d; g.resize(innerWidth, innerHeight); }
}
function loop(now) {
  requestAnimationFrame(loop);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  frame(Math.min(raw, 0.1)); adapt(Math.min(raw, 0.5));
  app.voice?.update(Math.min(raw, 1));
  if (caption?.length > 1) text('subt', captionAt(caption, app.voice.progress));
}

// ---------------------------------------------------------------- input
function nextSector() {
  const s = app.sim();
  const list = SECTORS.filter((w, i) => s.own[i] !== 1 && w.nb.some(j => s.own[j] === 1)).map(w => w.i).sort((a, b) => s.infl[b] - s.infl[a] || a - b);
  if (!list.length) return app.select(1, true);
  app.select(list[(list.indexOf(app.sel) + 1) % list.length], true);
}
function setSpeed(d) { const S = app.session; if (!S) return; const n = Math.max(0, Math.min(4, S.speed + d)); if (n !== S.speed && app.command([OP.SPEED, n, 0])) app.sfx('tick'); }
function togglePause() { const S = app.session; if (!S) return; if (S.speed) { app.prevSpeed = S.speed; app.command([OP.SPEED, 0, 0]); } else app.command([OP.SPEED, app.prevSpeed || 2, 0]); app.sfx('tick'); }
function ping() { if (app.sel >= 0 && app.session?.live) { app.link.ping(app.sel); app.stage.gal.ripple(app.sel, '#7fe0b0', 18); app.sfx('ping'); } }
function undo() { if (app.session?.undo()) { app.sfx('undo'); saveT = Math.max(saveT, T.autosaveSec - T.autosaveSoonSec); handle(); app.hud.refresh(); toast('Intervention withdrawn.'); } }

const handlers = {
  grab() { app.stage.gal.vel.x = app.stage.gal.vel.z = 0; app.stage.site.hold(); if (app.chron && app.story.cardT > 0) app.story.endCard(); },
  pan(dx, dy) {
    const st = app.stage;
    if (app.view === 'map') st.gal.pan(dx, dy);
    else if (app.view === 'radiant') st.rad.orbit(dx, dy);
    else if (ashore()) { if (app.input.held.size && !app.input.pts.size) st.site.orbit(dx * T.siteKeyScale, dy * T.siteKeyScale); else st.site.orbit(dx, dy); }
    else { const v = st.view === 'plate' ? st.plate : st.view === 'site' ? st.site : st.space; v.look.x = Math.max(-1, Math.min(1, v.look.x - dx / 300)); v.look.y = Math.max(-1, Math.min(1, v.look.y + dy / 300)); }
  },
  fling(vx, vy) { if (ashore()) { if (FEEL.inertia && prefs.motion) app.stage.site.fling(vx * 0.5, vy * 0.5); return; } if (app.view !== 'map' || !FEEL.inertia || !prefs.motion) return; const G = app.stage.gal, [mx, mz] = G.pan(vx / 60, vy / 60); G.vel.x = mx * 40; G.vel.z = mz * 40; },
  rotate(dx, dy) { const st = app.stage; if (app.view === 'map') { st.gal.goal.yaw -= dx * 0.005; st.gal.goal.pitch += dy * 0.004; st.gal.clampGoal(); } else handlers.pan(dx, dy); },
  twist(a) { const st = app.stage; if (app.view === 'map') st.gal.goal.yaw += a; else if (app.view === 'radiant') st.rad.orbit(-a * 200, 0); else if (ashore()) st.site.orbit(-a * 200, 0); },
  zoom(f) { const st = app.stage; if (app.view === 'map') st.gal.zoom(f); else if (app.view === 'radiant') st.rad.gzoom = Math.max(0.5, Math.min(1.6, st.rad.gzoom * f)); else if (ashore()) st.site.zoom(f); },
  hover(x, y) {
    const st = app.stage;
    if (app.view === 'map') { st.gal.hover = x < 0 ? -1 : st.gal.pick(x, y, T.pickRadiusPx, app.chron ? app.story.marks().prefer : null); $('scene').style.cursor = st.gal.hover >= 0 ? 'pointer' : ''; }
    else if (x >= 0 && app.view !== 'radiant') { const v = st.view === 'plate' ? st.plate : st.view === 'site' ? st.site : st.space; v.look.x = (x / innerWidth - 0.5) * 1.2; v.look.y = (0.5 - y / innerHeight) * 1.2; }
  },
  tap(x, y, touch) {
    const st = app.stage;
    if (app.view === 'radiant') { const k = st.rad.pickK(x); if (k >= 0) { app.rui.cursor(k); app.sfx('tick'); } return; }
    if (app.view !== 'map') return;
    const i = st.gal.pick(x, y, touch ? T.pickRadiusTouchPx : T.pickRadiusPx, app.chron ? app.story.marks().prefer : null);
    if (app.chron) app.story.pick(i); else app.select(i);
  },
  alt(x, y) { if (app.view === 'map' && app.session?.live) { const i = app.stage.gal.pick(x, y, T.pickRadiusPx); if (i >= 0) { app.select(i); ping(); } } },
  key(a, e) {
    if (app.paused) { if (e.code === 'Escape' && !e.repeat) { resume(); return true; } return false; }
    if (app.screen === 'title') return false;
    if (app.chron && app.story.trial.on) {
      if (app.story.trial.key(e, e.repeat) || (!e.repeat && app.story.key(e))) return true;
      // The camera holds still while a set piece is played.
      if (e.code !== 'Escape') return !!a;
    }
    if (app.chron && !e.repeat && app.story.key(e)) return true;
    if (e.code === 'Escape') { if (e.repeat) return true; if (app.view === 'orbit') app.setView('map'); else if (app.sel >= 0) app.select(-1); else setTimeout(pause, 0); return true; }
    if (app.view === 'scene') return false;
    const n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
    if (n && !e.repeat) {
      const i = +n[1] - 1;
      if (!$('crisis').hidden && app.session && i < 3) { $('cropts').children[i]?.click(); return true; }
      if (app.sel >= 0 && !$('acts').hidden) { app.act(i, app.hud.acts[i]); return true; }
    }
    if (!a) return false;
    if (['up', 'down', 'left', 'right', 'rotL', 'rotR', 'zin', 'zout'].includes(a)) { app.stage.site.hold(); return true; }
    if (e.repeat) return true;
    if (a === 'home') { if (ashore()) app.stage.site.home(); else app.stage.gal.home(); return true; }
    if (a === 'mode' && app.view === 'map') { const ms = MODES.filter(m => m[0] !== 'hold' || app.session); app.setMode(ms[(ms.findIndex(m => m[0] === app.stage.gal.mode) + 1) % ms.length][0]); return true; }
    if (!app.session) { if (a === 'view') { app.story.enter(app.view === 'map' ? 'radiant' : 'map'); return true; } return false; }
    switch (a) {
      case 'pause': togglePause(); break; case 'faster': setSpeed(1); break; case 'slower': setSpeed(-1); break;
      case 'view': app.sfx('swoosh'); app.setView(app.view === 'radiant' ? 'map' : 'radiant'); break;
      case 'next': if (app.view !== 'map') app.setView('map'); nextSector(); break;
      case 'undo': undo(); break; case 'ping': ping(); break;
      case 'orbit': if (app.view === 'orbit') app.setView('map'); else visit(); break;
      case 'land': if (!ended) toggleLand(); break;
    }
    return true;
  },
};

// ---------------------------------------------------------------- menus
app.setPref = (k, v) => { prefs[k] = v; if (k === 'voice' && v > 0) prefs.muted = false; savePrefs(); applyPrefs(); };
function applyPrefs() {
  Object.assign(app.stage.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof });
  app.sound?.setMuted(prefs.muted); app.sound?.setVolume('music', prefs.music); app.sound?.setVolume('sfx', prefs.sfx); app.sound?.setVolume('voice', prefs.voice); app.story.voiceUi();
  document.documentElement.style.setProperty('--ts', Math.max(0.85, Math.min(1.4, prefs.size)));
  document.body.classList.toggle('calm', prefs.motion === 0);
  document.body.classList.toggle('lite', ['min', 'low'].includes(app.stage.level));
  data($('scene'), 'quality', app.stage.level);
  app.oracle.runs = QUICK ? 4 : ['min', 'low'].includes(app.stage.level) ? T.projRunsLow : T.projRuns;
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', t));
  const row = (label, ctl, note) => { ctl[0].setAttribute('aria-label', label); box.append(el('div.opt', el('label', label, note && el('small', note)), el('div.ctl', ctl))); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note) => { const o = el('output'), i = el('input', { type: 'range', id: 'o-' + k, min: lo, max: hi, step: 0.05, value: prefs[k] }); const f = () => o.textContent = Math.round(i.value * 100) + '%'; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button', { id: 'o-' + k }); const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); app.sfx('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = el('select', { id: 'o-' + k }); for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); after?.(); }; row(label, [s], note); };
  head('Graphics');
  const names = { min: 'Minimal', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? `Auto (${names[app.stage.auto]})` : names[l]]), 'Lower this if the frame rate drops.', () => { app.stage.setQuality(wantQuality() || app.stage.auto); applyPrefs(); });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Drift, parallax and jumps'); slider('dof', 'Depth of field', 0, 1, 'Lens blur away from the subject'); slider('size', 'Text size', 0.85, 1.4);
  head('Audio');
  toggle('muted', 'Mute all'); slider('voice', 'Voices', 0, 1, 'Narration and the cast'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('rumble', 'Vibration');
  head('Play');
  toggle('auto', 'Turn pages automatically', 'In the Chronicle, continue once the voices finish');
  toggle('hints', 'Guidance'); toggle('assist', 'Easier Chronicle tasks', 'Show where targets lie on the map and ease the set pieces'); toggle('reveal', 'Show the historical choice', 'After a different choice, note what happened in the novel');
  select('text', 'Text', [['fade', 'Fade in'], ['instant', 'Instant']]);
  toggle('online', 'Share Chronicle echoes', 'Connect while reading so finished chapters reach live players');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', { id: 'k-' + a }, prefs.keys[a].map(keyName).join(' / ') || '—');
      b.onclick = () => { b.textContent = 'Press a key…'; app.input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    row('', [el('button', { onclick: () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); } }, 'Reset keys')]);
  }
}
function buildHelp() {
  const k = (...a) => a.map(x => prefs.keys[x].slice(0, 1).map(c => `<kbd>${keyName(c)}</kbd>`).join('')).join(' ');
  const rows = [['Pan the map', `Drag · ${k('up', 'left', 'down', 'right')}`, 'Drag'], ['Zoom', `Wheel · ${k('zin', 'zout')}`, 'Pinch'], ['Rotate', `Right-drag · ${k('rotL', 'rotR')}`, 'Twist two fingers'],
    ['Select a sector', `Click · ${k('next')} next frontier`, 'Tap'], ['Intervene', '<kbd>1</kbd>–<kbd>5</kbd>', 'Tap an action'], ['Pause / speed', `${k('pause')} ${k('slower', 'faster')}`, 'Speed buttons'],
    ['Projection', k('view'), 'Projection tab'], ['Map overlay', k('mode'), 'Overlay buttons'], ['Whole Galaxy', k('home'), '◎'], ['Visit world', k('orbit'), 'Visit world'], ['Land on a world', `${k('land')} · drag to look around`, 'Land · drag and pinch'], ['Undo (solo)', k('undo'), 'Undo'], ['Signal (live)', `${k('ping')} · right-click`, 'Signal'],
    ['Chronicle', '<kbd>Enter</kbd> continue · <kbd>1</kbd>–<kbd>3</kbd> choose · <kbd>E</kbd> examine · <kbd>G</kbd> map', 'Tap'], ['Set pieces', 'Click or drag · arrows steer · <kbd>Space</kbd> act · <kbd>1</kbd>–<kbd>8</kbd> pick', 'Tap, hold or drag'], ['Voices', '<kbd>R</kbd> hear again · <kbd>A</kbd> auto · click a line', 'Tap a line'], ['Menu', '<kbd>Esc</kbd>', '☰']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard & mouse</th><th>Touch</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}
function buildParts(n) {
  const d = progress.data, here = app.chron ? app.chron.ch.i : d.at;
  n ||= book.chapters[here].part;
  $('parttabs').replaceChildren(...book.parts.map(p => el('button', { role: 'tab', 'data-p': p.n, 'aria-selected': String(p.n === n), onclick: () => { app.sfx('ui'); buildParts(p.n); } }, `${roman(p.n)}. ${p.title.replace(/^The /, '')}`)));
  const P = book.parts[n - 1], m = markOf(n), kept = m?.touched ? m : null;
  const leave = fn => () => { app.sfx('page'); $('dlg-parts').close(); delete document.body.dataset.paused; fn(); };
  const inHere = app.chron?.part.n === n;
  const open = kept && !kept.over ? kept.ch : kept && kept.ch !== P.chapters.at(-1).i ? kept.ch + 1 : -1;
  const head = [el('h3', `Part ${roman(n)} · ${P.title}`), el('p.note', P.blurb)];
  if (kept && !inHere) head.push(el('div.row.kept', el('button.primary', { id: 'partgo', onclick: leave(() => app.playPart(n)) }, open >= 0 ? `Continue: ${book.chapters[open].title}` : 'Return to the epilogue'),
    el('button', { id: 'partnew', onclick: leave(() => { record(s => { s.j[n - 1] = ''; }); app.play(P.chapters[0].i); }) }, 'Start this part over')));
  $('partlist').replaceChildren(...head, ...P.chapters.map(c => {
    const g = +d.ch[c.i], mine = kept && !kept.over && c.i === kept.ch;
    const go = leave(() => { if (mine && inHere) resume(); else app.play(c.i, 0, mine); });
    return el('button.chap' + (c.i === (kept ? (open >= 0 ? open : kept.ch) : here) ? '.here' : ''), { 'data-ch': c.i, onclick: go }, el('span', `${c.n}`), c.title,
      mine && kept.beat > 0 ? el('em.kept', `${kept.beat + 1}/${c.beats.length}`) : el('em', { 'aria-label': g ? `${g} of 3` : 'Not played' }, g ? '◆'.repeat(g) + '◇'.repeat(3 - g) : `p. ${c.from}`));
  }));
  $('partlist').scrollTop = 0;
}
let codex;
function buildCodex() {
  codex ||= [...SECTORS.filter(s => s.named).map(s => ({ t: s.name, d: s.blurb, w: 'World' })), ...book.chapters.flatMap(c => c.beats.flatMap(b => b.details.map(x => ({ t: x.t.replace(/^Encyclopedia: /, ''), d: x.d, w: `${roman(c.part)}.${c.n} ${c.title} · p. ${b.page}`, top: x.t.startsWith('Encyclopedia') }))))].sort((a, b) => (b.top ? 1 : 0) - (a.top ? 1 : 0));
  const q = $('codexq').value.trim().toLowerCase();
  const hits = q ? codex.filter(e => (e.t + ' ' + e.d).toLowerCase().includes(q)) : codex;
  $('codexlist').replaceChildren(el('p.note', `${hits.length} entr${hits.length === 1 ? 'y' : 'ies'}${hits.length > 60 ? ', showing 60' : ''}`), ...hits.slice(0, 60).map(e => el('article', el('b', e.t), el('p', e.d), el('span.lbl', e.w))));
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', e => { if (snd) app.sfx(snd); fn(e); });
  on('chronicle', () => { const d = progress.data; app.play(d.at, d.beat, true); }, null);
  on('live', () => app.launch('live'), 'warp'); on('solo', () => app.launch('solo'), 'warp');
  const open = (id, build) => { build(); $(id).showModal(); };
  on('parts', () => open('dlg-parts', buildParts)); on('pparts', () => open('dlg-parts', buildParts));
  on('codex', () => open('dlg-codex', buildCodex)); on('pcodex', () => open('dlg-codex', buildCodex));
  $('codexq').addEventListener('input', buildCodex);
  on('settings', () => open('dlg-settings', buildOptions)); on('settings2', () => open('dlg-settings', buildOptions));
  on('help', () => open('dlg-help', buildHelp)); on('help2', () => open('dlg-help', buildHelp));
  on('menu', pause); on('smenu', pause); on('resume', resume);
  on('quit', () => { delete document.body.dataset.paused; app.toTitle(); }, 'back');
  on('pagain', () => { delete document.body.dataset.paused; app.play(app.chron.ch.i); }, 'page');
  on('restart', () => { if (!sure($('restart'), 'Discard this Galaxy?')) return; delete document.body.dataset.paused; app.launch('solo', { fresh: true }); }, 'warp');
  on('v-map', () => app.setView('map'), 'swoosh'); on('v-rad', () => app.setView('radiant'), null);
  on('zin', () => handlers.zoom(0.75), 'tick'); on('zout', () => handlers.zoom(1.33), 'tick'); on('home', () => app.stage.gal.home()); on('find', nextSector, null);
  on('sclose', () => app.select(-1), 'back'); on('visit', visit, null); on('leaveorbit', () => app.setView('map'), 'swoosh'); on('land', toggleLand, null);
  on('lzin', () => handlers.zoom(1 - T.siteZoomStep), 'tick'); on('lzout', () => handlers.zoom(1 + T.siteZoomStep * 1.25), 'tick'); on('pingb', ping, null); on('undo', undo, null);
  on('whatif', e => { const s = app.sim(), a = [0, 1, 4, 3, 2].find(a => !Sim.canAct(s, a, app.sel)); if (a === undefined) return app.refuse(e.currentTarget, 'Nothing can be done here yet.'); app.dirty = true; app.setView('radiant', { whatIf: { act: a, at: app.sel } }); }, null);
  on('crhide', () => { app.hud.hidden = true; app.hud.crisis(); }, 'back');
  on('crshow', () => { app.hud.hidden = false; if (app.view !== 'map') app.setView('map'); app.hud.crisis(); });
  on('crfore', () => { const s = app.sim(); if (s.pending < 0) return; app.dirty = true; app.setView('radiant', { whatIf: { crisis: Sim.bestOption(s, s.pending) }, series: 'found' }); app.rui.hot = s.pending; }, null);
  on('enext', e => { if (app.command([OP.NEXT, 0, 0], e.currentTarget) && app.session.live && !app.session.free) toast('A new age begins shortly.'); });
  on('eon', () => { app.session.carryOn(); ended = false; show('ending', false); saveGalaxy(); });
  on('equit', () => app.toTitle(), 'back');
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]').onclick = () => { app.sfx('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { app.input.capture = null; });
  }
  // Mouse clicks should not leave focus on HUD buttons, where Space would press them again.
  document.addEventListener('click', e => { if (e.detail && e.target.closest?.('#hud button, #shared button, #story button')) e.target.closest('button').blur(); });
  const hide = () => { if (!QUICK) { if (app.paused) { saveGalaxy(); app.checkpoint(); } else pause(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}

function fail(msg) { text('errmsg', msg); show('error', true); show('loading', false); document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function resize() {
  const was = app.lay.compact; app.stage.resize(innerWidth, innerHeight); app.lay.mode();
  if (was !== app.lay.compact) {
    if (app.chron?.ch && !app.chron.over) app.story.controls();
    if (app.session) $('realmhead').setAttribute('aria-expanded', String(!narrow() && innerHeight >= 640));
    if (app.view === 'radiant') app.rui.fold(narrow());
  }
  app.layout();
}

async function boot() {
  try { app.stage = new Stage($('scene'), wantQuality()); } catch (e) { console.warn(e); return fail('Foundation needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to continue.'); });
  app.stage.resize(innerWidth, innerHeight);
  app.lay = new Layout(app);
  app.oracle = new Oracle({ sync: TRAILER });
  app.input = new Input($('scene'), prefs, handlers);
  app.labels = new Labels(); app.hud = new Hud(app); app.rui = new RadiantUI(app); app.story = new StoryUI(app, book);
  app.link = new Link(() => netLabel());
  if (!TRAILER) {
    app.sound = new Sound(prefs); app.voice = new Voice(app.sound);
    app.voice.on = {
      start(c) { data(document.body, 'voice', `${c.pack}.${c.key}.${c.i}`); if (app.chron) app.story.mark(c); subtitles(c); },
      end() { data(document.body, 'voice', ''); if (app.chron) app.story.mark(null, app.voice.queue); subtitles(null); },
    };
  }
  applyPrefs(); addEventListener('resize', resize);
  try { await app.stage.load(); } catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }
  app.stage.cut('map');
  bindUi();
  Object.assign(app, { teardown, setScreen: screen, setBody, handle, visit, toggleLand, pause, resume, clearFx, Sim, Session });

  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    show('loading', false);
    await installTrailer(app);
    return;
  }
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('foundation', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  app.toTitle(); app.stage.gal.update(0, true); app.stage.gal.offsetX = app.stage.gal.tx; app.stage.gal.offsetY = app.stage.gal.ty;
  frame(0.016);
  $('loading').classList.add('done'); setTimeout(() => show('loading', false), 600);
  last = performance.now(); requestAnimationFrame(loop);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best Convocation score' }, describe, apply: refreshTitle, formatScore: fmt, ready: c => { settleSaves(c); app.link.setClient(c); } });
  const offline = () => { if (!app.link.client) { app.link.unavailable = true; if (app.link.status === 'connecting') app.link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  // warm the ships and a world in the background
  if (!QUICK) setTimeout(() => app.stage.space.load().catch(() => {}), 4000);
  if (params.has('debug') || QUICK) Object.assign(app, { T, FEEL, saved: () => progress.data }); window.FND = app;
}
boot();
