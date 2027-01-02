// Boot, screens, campaign flow and the main loop.
import { T, FEEL, DIFF } from '../core/tuning.js';
import { CHAPTERS, BEATS, createSim, isAction, Auto, findPath, blankSave, validSave, totalScore, cleared, begun, beatById } from '../core/game.js';
import { checkpointOf, restore } from '../core/resume.js';
import { score as scoreOf, emptyInput } from '../core/sim.js';
import { MODE, NET, EV } from '../core/net.js';
import { clamp, wrapAngle } from '../core/util.js';
import { Input, coarse as isCoarse, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { Sound, moodFor } from './audio.js';
import { $, h, fmt, Hud, makePanel, bindHold, said, speaker, fill, touchSliders } from './ui.js';
import { Voices, hasVoice } from './voice.js';
import { FINALE, summaryLine, finaleLine, briefLine, itemLine, endLine, noteLine, cueLine, dueCues, gestureOf } from '../core/voice.js';
import { nameOf } from './gfx/actor.js';
import { buildScene } from '../core/world.js';
import { LEVELS as TIERS, Governor, below } from '../core/quality.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 plays shortened scenes with a scripted player for automated tests. Nothing is saved.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'the-martian.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = isCoarse();
const LEVELS = ['auto', ...TIERS];
const prefs = { quality: 'auto', voice: 1, autoNext: true, readNotes: true, subs: true, music: 0.7, sfx: 0.9, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, dof: 1, rumble: true, invert: false, sens: 1,
  toggle: coarse, autoRun: true, assist: false, diff: 'normal', hints: true, captions: false, instant: false, scale: 1, speed: 1, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter((c) => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
prefs.dof = clamp(prefs.dof, 0, 1);
if (!DIFF[prefs.diff]) prefs.diff = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ---------------------------------------------------------------- progress
const describe = (d) => `${cleared(d)}/26 chapters · ${fmt(totalScore(d))} points`;
const LOCAL = 'the-martian.save-v1';
let progress = { data: validSave(store.get(LOCAL)) ? store.get(LOCAL) : blankSave(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; store.set(LOCAL, d); }, menu() {}, hold() {} };
const flags = () => 1 | (run.clean ? 0 : 2) | (mode === 'solo' ? 4 : 0);
const save = (patch) => { if (AUTO) return; const d = { cp: [], f: flags(), ...clone(progress.data), ...patch }; if (validSave(d)) progress.checkpoint(d); };
let savedStep = 0;
function autosave() {
  if (AUTO || !sim || phase !== 'play') return;
  const cp = checkpointOf(sim); if (!cp || cp[0] === savedStep) return;
  savedStep = cp[0]; save({ at: run.idx, run: Math.min(9999, run.score), cp, f: flags() });
}

// ---------------------------------------------------------------- state
let view, G, input, sound, link, hud, vox;
let fired = 0, held = 0, parked = null, lastSaid = null;
let screen = 'loading', mode = 'live', sim = null, panel = null, auto = new Auto(QUICK ? 0.05 : 0.6);
let phase = 'none'; // card | play | ending | over
const run = { score: 0, idx: 0, fails: 0, chFails: 0, clean: true };
let acc = 0, last = 0, token = 0, endT = 0, walk = null, cardGo = null;
const gov = new Governor();
const taught = new Set();

const PLACE = { base: 'Ares 3 site', hab: 'The Hab', cabin: 'Rover cabin', lock: 'Airlock 1', office: 'Houston', satcon: 'SatCon, Houston', press: 'NASA TV', jpl: 'JPL, Pasadena', control: 'Mission Control', china: 'China', pad: 'Launch pad', hermes: 'Hermes', space: 'Space', trail: 'Mars' };
const BIOME = { plain: 'Acidalia Planitia', valley: 'Lewis Valley', rocky: 'Ares Vallis', ares: 'Carl Sagan Memorial Station', canyon: 'Mawrth Vallis', crater: 'Arabia Terra', ramp: 'Entrance Ramp', crash: 'Entrance Ramp', basin: 'Schiaparelli', mav: 'Ares 4 MAV' };
const placeOf = (b) => (b.set === 'trail' ? (b.id === '23.flee' ? 'Terra Meridiani' : BIOME[b.biome] || 'Mars') : b.set === 'press' && b.look === 'studio' ? 'CNN' : b.set === 'china' ? (b.look === 'control' ? 'Jiuquan' : 'Beijing') : b.set === 'pad' ? (b.look === 'cold' ? 'Jiuquan' : 'Cape Canaveral') : b.set === 'cabin' && b.ci >= 24 ? 'Ares 4 MAV' : PLACE[b.set]);
const whereOf = (b) => [b.flashback ? 'Flashback' : `Ch. ${b.ci + 1}`, b.sol ? `Sol ${b.sol}` : null, placeOf(b)].filter(Boolean).join(' · ');

function setLoad(f, text) { $('loadbar').style.setProperty('--v', f); if (text) $('loadtext').textContent = text; }
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('hud').hidden = !(name === 'play' || name === 'paused');
  syncInput();
  if (name !== 'play') sound.update(null, 0);
}
function setPhase(p) { phase = p; $('hud').dataset.phase = p; syncInput(); }
function syncInput() {
  const live = screen === 'play' && phase === 'play' && sim && !document.querySelector('dialog[open]');
  const act = !!live && isAction(sim.beat);
  if (input.enabled !== act) { input.enabled = act; input.clear(); sim?.clearInput?.(); }
  const touch = input.device === 'touch'; document.body.classList.toggle('touch', touch); if (view) view.touch = touch;
  const kind = sim ? playKind(sim.beat) : '';
  $('touch').hidden = !(touch && act && kind !== 'proc');
  let pads = false;
  if (sim) {
    document.body.dataset.kind = sim.beat.kind;
    if (!isAction(sim.beat)) document.body.dataset.panel = '1'; else delete document.body.dataset.panel;
    const L = touchLabels(sim); pads = Object.values(L).some(Boolean);
    for (const b of $('pads').children) { const t = L[b.dataset.act] || ''; if (b.dataset.l !== t) { b.dataset.l = t; b.textContent = t; b.setAttribute('aria-label', t); b.classList.remove('ready'); } }
  }
  hud?.layout.set({ touch, kind, pads });
}
const playKind = (b) => (isAction(b) ? b.kind : b.kind === 'talk' && b.look !== 'chat' ? 'talk' : 'dock');
const PEER_COL = ['#7cc4ff', '#ff9a7a', '#8fe39a', '#ffe066', '#e59cff', '#6ff0e6', '#ff8fc8', '#e8e8e8'];
function touchLabels(s) {
  const b = s.beat;
  if (b.kind === 'field') return { act: b.storm ? 'Brace' : 'Use', alt: s.indoor || b.hurt ? '' : 'Jump' };
  if (b.kind === 'drive') return { act: 'Use', run: b.crawl ? '' : 'Boost' };
  if (b.mode === 'eva') return s.crawl ? {} : { act: 'Grab', alt: 'Up', down2: 'Down', run: 'Steady' };
  if (b.mode === 'dock') return { alt: 'Up', down2: 'Down', run: 'Steady' };
  return {};
}
const K = (a) => keyName(prefs.keys[a][0]);
const kb = (a) => `<kbd>${K(a)}</kbd>`;

// ---------------------------------------------------------------- flow
async function stage(s) {
  document.body.dataset.loading = '1';
  stepDown();
  try { return await view.show(s); }
  catch (e) { console.error(e); fail('This scene failed to load. Check your connection and try again.'); return false; }
  finally { delete document.body.dataset.loading; }
}
function titleSim() {
  const b = { ...beatById('7.battery'), id: 'title', kind: 'title', at: 'rover2', look: 'dusk', st: ['rovermod', 'tents'], items: [] };
  return { beat: b, S: buildScene(b), progress: 0, events: [], over: false };
}

async function toTitle() {
  const my = ++token; autosave(); link.leave(); hush(); closeCard(); sim = null; panel = null; setPhase('none'); hud.reset(); $('feed').replaceChildren();
  progress.menu(); show('loading');
  const s = titleSim();
  if (!(await stage(s)) || my !== token) return;
  view.cine = G.titleShot(view);
  refreshRecord(); show('title'); sound.score('theme');
  if (wantVoice()) vox.chapter(BEATS[Math.min(progress.data.at, BEATS.length - 1)].ci + 1);
  if (!coarse) $('play').focus({ preventScroll: true });
}
function refreshRecord() {
  const d = progress.data, b = BEATS[Math.min(d.at, BEATS.length - 1)], on = begun(d), going = on || cleared(d) > 0, solo = on && (d.f & 4);
  $('play').firstElementChild.textContent = on ? 'Continue' : 'Begin mission';
  $('play').lastElementChild.textContent = on ? `Chapter ${b.ci + 1}: ${CHAPTERS[b.ci].title} · ${solo ? 'solo' : 'live'}` : 'Join the live rescue network';
  $('solo').firstElementChild.textContent = solo ? 'Continue live' : on ? 'Continue solo' : 'Play solo';
  $('solo').lastElementChild.textContent = on ? `Scene ${b.bi + 1} of ${CHAPTERS[b.ci].beats.length} · ${b.title}` : 'Offline';
  $('record').textContent = going ? describe(d) : 'An unofficial adaptation of the novel by Andy Weir';
}

function launch(m, idx) {
  mode = m; link.leave();
  const d = progress.data; let cp = null;
  if (idx === undefined) { idx = QUICK ? 0 : Math.min(d.at, BEATS.length - 1); run.score = QUICK ? 0 : d.run; run.clean = BEATS[idx].bi === 0 || (d.run > 0 && !(d.f & 2)); if (!AUTO && d.cp?.length) cp = d.cp; }
  else { run.score = 0; run.clean = true; }
  const q = params.get('beat'); if (q && !launch.used) { launch.used = true; const b = beatById(q) || BEATS[+q]; if (b) { idx = b.idx; cp = null; } }
  Object.assign(run, { idx, fails: 0, chFails: 0 });
  hud.shown = run.score; $('score').textContent = fmt(run.score);
  progress.start(MODE);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play');
  if (m === 'live') link.attach();
  enter(idx, true, false, cp);
}

function simOpts() { return { diff: prefs.diff, quick: QUICK, toggle: prefs.toggle, assist: prefs.assist || prefs.diff === 'story' }; }

async function enter(idx, fresh, retry, cp) {
  const my = ++token, b = BEATS[idx];
  hush(); closeCard(); hud.reset(); panel = null; walk = null; fired = 0; held = 0; lastSaid = null; setPhase('loading');
  if (wantVoice()) { vox.chapter(b.ci + 1); if (b.bi >= CHAPTERS[b.ci].beats.length - 2) vox.chapter(b.ci + 1 < CHAPTERS.length ? b.ci + 2 : 0); }
  run.idx = idx; if (!retry) run.fails = 0;
  if (prefs.diff === 'story') run.clean = false;
  const s = createSim(b, simOpts()); sim = s;
  const past = cp ? restore(s, cp) : null; savedStep = past ? cp[0] : 0;
  if (past) { s.past = s.history = past; fired = dueCues(b, s.progress, 0).length; }
  const D = $('hud').dataset; Object.assign(D, { beat: b.id, idx, ch: b.ci + 1, kind: b.kind, score: run.score });
  $('where').textContent = whereOf(b); $('btitle').textContent = b.title; $('objbar').style.setProperty('--v', 0); showRes(b.before);
  if (!(await stage(s)) || my !== token) return;
  if (past) view.replay(past);
  sound.score(moodFor(b));
  if (b.fx === 'breach') sound.play('boom');
  save({ at: idx, run: Math.min(9999, run.score), cp: past ? cp : [], f: flags() });
  if (past) { start(s); hud.toast('Welcome back', `Resumed at step ${cp[0] + 1} of ${b.items.length}`, 'cy'); return; }
  const begin = () => {
    if (isAction(b) && !retry && !QUICK) card({ kicker: `${whereOf(b)}${b.pov !== 'watney' ? ' · ' + nameOf(b.pov) : ''}`, title: b.title, text: b.brief, lines: [briefLine(b)], carry: true, go: ['Begin', () => start(s)] });
    else start(s);
  };
  if ((fresh || b.bi === 0) && !retry && b.bi === 0) { const c = CHAPTERS[b.ci]; card({ cls: 'chapter', kicker: `Chapter ${c.n} · ${c.span} · ${c.where}`, title: c.title, text: c.summary, lines: [summaryLine(c)], go: ['Continue', begin] }); }
  else begin();
}
function showRes(r) {
  if (['office', 'satcon', 'press', 'jpl', 'control', 'china', 'pad', 'hermes', 'space'].includes(sim.beat.set) || sim.beat.flashback) r = {};
  $('res').replaceChildren(...[r.food ? h('span', { title: 'Food lasts until this sol' }, 'FOOD TO SOL ', h('b', { text: r.food })) : null, r.water ? h('span', null, 'WATER ', h('b', { text: r.water + ' L' })) : null].filter(Boolean));
}
function start(s) {
  if (s !== sim || panel) return;
  let mute = !!s.past;
  panel = makePanel(s, { prefs, input, key: K, present: (w) => !!view.stage?.cast[w], voice: QUICK || isAction(s.beat) ? null : voiceApi, voiced: () => !mute && vox.audible, resumed: !!s.past });
  if (s.past) { for (const e of s.past) panel.on(e); mute = false; s.past = null; panel.resume?.(); }
  setPhase('play'); acc = 0; teach(s);
  const c = vox.q.cur; if (c?.on && isAction(s.beat)) { const k = Math.max(0, c.part); subtitle(c.line, ...c.line.parts[k], (c.clip.marks?.[k] ?? c.clip.dur) - c.t); }
  if (isAction(s.beat)) vox.preload([s.beat.cues ? cueLine(s.beat, 0) : null, itemLine(s.beat, 0)]);
  if (!isAction(s.beat) && !coarse) $('panel').querySelector('#next')?.focus({ preventScroll: true });
  reframe(true);
}
function reframe(snap) { const L = hud.layout; if (L.dirty || snap) { view.frame = L.measure(); if (snap) view.frameK = null; } }

function card({ cls = '', kicker, title, text, pts, notes, stats, go, alt, lines = [], carry, beat }) {
  const c = $('card'), inner = c.firstElementChild; c.className = cls; c.hidden = false;
  lines = lines.filter(Boolean);
  const g = h('button', { class: 'primary', id: 'go-card', type: 'button', onclick: () => { if (cardGo !== g) return; sound.play('ui'); closeCard(); if (!carry || !vox.audible) vox.q.stop(); go[1](); } }, go[0]);
  const body = lines.length ? h('p', null, lines.map((l, i) => [i ? ' ' : null, h('span', { 'data-v': l.id }, said(l.parts))])) : text ? h('p', { text }) : null;
  const nl = notes?.length && beat ? notes.map((_, i) => ({ ...noteLine(beat, i), gap: T.voiceNoteGapS })) : [];
  const all = [...lines, ...nl].filter((l) => hasVoice(l.id));
  const head = h('div', { class: 'cardhead' }, h('div', { class: 'lbl', text: kicker }), h('h2', { text: title }), body, pts != null ? h('div', { class: 'pts', text: pts }) : null,
    stats ? h('dl', { class: 'stats' }, stats.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])) : null);
  inner.replaceChildren(...[h('div', { class: 'scroll cardbody' }, head, notes?.length ? h('div', { class: 'notes' }, notes.map((n, i) => noteEl(n, nl[i], () => vox.q.play(nl.slice(i))))) : null),
    h('div', { class: 'row' }, g, alt ? h('button', { type: 'button', id: 'alt-card', onclick: () => { if (cardGo !== g) return; sound.play('back'); closeCard(); vox.q.stop(); alt[1](); } }, alt[0]) : null,
      all.length && vox.audible && !QUICK ? h('button', { type: 'button', id: 'replay', class: 'icon', 'aria-label': 'Stop or replay narration', title: 'Stop or replay narration (R)', html: SPEAKER_ICON, onclick: () => { if (vox.q.busy) vox.q.stop(); else vox.q.play(all.map((l) => ({ ...l, from: 0 }))); } }) : null)].filter(Boolean));
  cardGo = g; c.dataset.t = performance.now();
  if (!QUICK && vox.audible && all.length) vox.q.play(prefs.readNotes ? all : lines, T.voiceCardDelayS);
  if (phase !== 'over') setPhase('card');
  reframe(phase === 'card');
  if (!coarse) g.focus({ preventScroll: true });
}
function closeCard() { const c = $('card'); if (c.contains(document.activeElement)) document.activeElement.blur(); c.hidden = true; cardGo = null; if (hud) hud.layout.dirty = true; }
const noteEl = (n, l, play) => {
  const e = h('div', { class: 'entry', 'data-v': l?.id }, h('small', { text: n.p ? 'p. ' + n.p : '' }), h('b', { text: n.title }), h('p', null, l ? said(l.parts) : n.text));
  if (l && play && hasVoice(l.id) && vox.audible && !QUICK) { e.classList.add('hear'); e.setAttribute('role', 'button'); e.tabIndex = 0; e.title = 'Listen'; e.addEventListener('click', play); e.addEventListener('keydown', (k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); play(); } }); }
  return e;
};

// ---------------------------------------------------------------- voices
const SPEAKER_ICON = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zm11.5 3A4.5 4.5 0 0 0 14 8.7v6.6a4.5 4.5 0 0 0 1.5-3.3zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
const voiceApi = { play: (l, d) => vox.q.play(l, d), follow: (l) => { if (vox.audible) vox.q.follow(l); }, stop: () => vox.q.stop(), preload: (l) => vox.preload(l) };
const wantVoice = () => !QUICK && prefs.voice > 0 && !prefs.muted;
const plain = (l) => l.parts.map((q) => q[1]).join(' ');
function hush() { parked = null; vox?.q.stop(); vox?.q.hold(false); vox?.q.unheard(); }
function subtitle(l, who, text, d) { if (prefs.subs || !vox.live) hud.voiceSub(text, speaker(who) || l.label, d + T.voiceSubTailS); }
function markVoice(id, k) {
  for (const e of document.querySelectorAll('.saying')) e.classList.remove('saying');
  if (!id) return;
  for (const e of document.querySelectorAll(`[data-v="${id}"]`)) {
    e.classList.add('saying'); e.querySelector(`.sp[data-k="${k}"]`)?.classList.add('saying');
    const box = e.closest('#card .scroll');
    if (box && box.scrollHeight > box.clientHeight) {
      const top = e.classList.contains('entry') ? e.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 6 : 0;
      box.scrollTo({ top, behavior: prefs.motion ? 'smooth' : 'auto' });
    }
  }
}
const voiceHooks = {
  part(l, who, text, k, clip) {
    $('hud').dataset.voice = l.id; $('hud').dataset.speaker = who;
    if (parked || !sim) { markVoice(l.id, k); return; }
    const b = sim.beat, live = phase === 'play' || phase === 'ending';
    lastSaid = l;
    if (live && isAction(b)) { subtitle(l, who, text, (clip.marks?.[k] ?? clip.dur) - clip0(clip, k)); return; }
    if (live) panel?.part?.(l, k, clip);
    markVoice(l.id, k);
    if (!isAction(b)) view.speak(who === 'narr' ? null : { who, gest: gestureOf(b, l.id), level: clip.silent ? null : () => vox.level() });
  },
  end(l, cut) {
    delete $('hud').dataset.voice; delete $('hud').dataset.speaker; markVoice(null);
    if (cut && $('sub').classList.contains('voiced')) hud.subT = Math.min(hud.subT, 0.01);
    if (sim && !parked && sim.beat.kind !== 'talk' && view.stage?.speaker) view.speak(null);
  },
  idle(l, cut) { if (phase === 'play' && !parked) panel?.idle?.(l, cut); },
};
const clip0 = (clip, k) => (k ? clip.marks?.[k - 1] ?? 0 : 0);
// Speech during action. Without audio the same words appear as plain subtitles.
function sayNow(l, patient) {
  if (!l) return;
  if (QUICK || !vox.audible || !hasVoice(l.id)) { hud.sub(plain(l), speaker(l.parts[0][0]) || l.label); return; }
  if (!patient && vox.q.cur?.line.id.endsWith('/b') && vox.q.left > 1.5) vox.q.stop();
  vox.q.add(l, T.voiceQueueMax);
}
function cues() {
  const b = sim.beat; if (!b.cues || (sim.countdown > 0 && b.cues[0].who === 'control')) return;
  for (const i of dueCues(b, sim.progress, fired)) {
    fired = i + 1; const l = cueLine(b, i);
    if (isAction(b)) sayNow(l, b.cues[i].at === 0); else { panel?.cue?.(l); if (!QUICK && vox.audible) vox.q.play(l); }
    if (b.cues[i + 1]) vox.preload([cueLine(b, i + 1)]);
  }
}
// The mission log borrows the voice channel and hands it back afterwards.
function hearInLog(lines) {
  if (!parked) { const q = vox.q; parked = { lines: [q.cur?.line, ...q.q].filter(Boolean), at: q.cur?.on ? q.cur.t : 0 }; }
  vox.q.stop(); vox.q.hold(false); vox.q.play(lines);
}
function leaveLog() {
  if (!parked) return;
  const { lines, at } = parked; vox.q.stop(); parked = null; vox.q.hold(screen === 'paused');
  if (lines.length) { vox.q.play([{ ...lines[0], from: at }, ...lines.slice(1)], 0.3); }
}

const together = (a, b) => a && b && a.kind === b.kind && (a.idx === b.idx || (a.kind === 'field' && a.set === b.set && (a.set === 'base' || a.set === 'hab') && !a.flashback && !b.flashback));

function complete(skipped) {
  const s = sim, b = s.beat; if (skipped) s.skipped = true;
  let pts = scoreOf(s, run.fails);
  const mates = [...link.peers.values()].filter((p) => p.b === b.idx || p.b === b.idx + 1);
  if (pts && mates.length) { pts += T.aidPoints; hud.toast('Co-op bonus', `+${T.aidPoints} alongside ${mates[0].name}`, 'cy'); }
  run.score = Math.min(9999, run.score + pts); run.chFails += run.fails;
  $('hud').dataset.score = run.score; showRes(b.after);
  if (!skipped) link.completed();
  setPhase('over'); hud.clearPlay(); panel = null;
  $('objbar').style.setProperty('--v', 1);
  // the closing line of a puzzle, then the outcome
  const tail = !skipped && ['build', 'scan', 'code', 'field', 'drive'].includes(b.kind) ? itemLine(b, b.items.length - 1) : null;
  // results that went by too fast to be heard are read here instead
  const late = !skipped && !QUICK && isAction(b) && vox.audible ? vox.q.unheard().filter((l) => l.id.startsWith(b.id + '/i') && l.id !== tail?.id).slice(-T.voiceCarryMax) : [];
  const lines = [...late, tail, endLine(b)].filter(Boolean), text = lines.map(plain).join(' ');
  vox.q.stop(); $('sub').classList.remove('on'); hud.subT = 0; hud.queue = [];
  const ch = CHAPTERS[b.ci], endCh = b.bi === ch.beats.length - 1;
  const onward = () => (endCh ? chapterDone(ch) : enter(b.idx + 1));
  if (!endCh) save({ at: b.idx + 1, run: run.score, cp: [], f: flags() }); else bank(ch);
  if (!text && !b.notes.length) { if (pts) hud.toast(`+${pts}`, b.title); onward(); return; }
  card({ kicker: skipped ? 'Scene skipped' : pts >= T.beatPoints + T.perfectBonus ? 'Flawless' : 'Complete', title: b.title, text, lines, beat: b, pts: pts ? `+${pts}` : null, notes: b.notes, go: ['Continue', onward] });
}
// Records a finished chapter at once, so leaving on the results card loses nothing.
function bank(ch) {
  const d = clone(progress.data), sc = run.score, nextIdx = ch.first + ch.beats.length, fin = nextIdx >= BEATS.length;
  run.prev = d.best[ch.n - 1];
  Object.assign(d, { at: fin ? 0 : nextIdx, run: 0, cp: [], f: (fin ? 0 : 1) | (mode === 'solo' ? 4 : 0) }); d.best[ch.n - 1] = Math.max(run.prev, sc, 1);
  if (!AUTO) { progress.finish(run.clean && sc > 0 ? totalScore(d) : null, d); progress.start(MODE); }
}
function chapterDone(ch) {
  const d = progress.data, sc = run.score, prev = run.prev || 0, nextIdx = ch.first + ch.beats.length, fin = nextIdx >= BEATS.length;
  const total = totalScore(d);
  sound.play('chapter'); sound.duck(0.3, 3);
  const stats = [['Chapter score', fmt(sc)], ['Best', fmt(Math.max(prev, sc))], ['Retries', run.chFails], ['Campaign total', fmt(AUTO ? sc : total)]];
  run.score = 0; run.chFails = 0; run.clean = true;
  $('hud').dataset.cleared = ch.n;
  if (fin) { sound.score('theme'); card({ cls: 'chapter', kicker: 'Mission complete', title: 'Six crew safely aboard', text: FINALE, lines: [finaleLine()], stats: [['Chapters completed', `${AUTO ? 26 : cleared(d)}/26`], ['Campaign total', fmt(total)]], go: ['Return to title', toTitle] }); return; }
  card({ cls: 'chapter', kicker: `Chapter ${ch.n} complete`, title: ch.title, pts: fmt(sc), stats, go: ['Next chapter', () => enter(nextIdx, true)], alt: ['Save and quit', toTitle] });
}
function failed() {
  vox.q.stop(); setPhase('over'); run.fails++; hud.clearPlay(); panel = null; $('sub').classList.remove('on'); hud.subT = 0; hud.queue = [];
  const idx = run.idx;
  card({ cls: 'fail', kicker: 'Mission failure', title: sim.beat.title, text: sim.failed, go: ['Try again', () => enter(idx, false, true)], alt: ['Skip scene', () => complete(true)] });
}

function pause() {
  if (screen !== 'play' || !sim || phase === 'loading') return;
  autosave(); link.leave(); walk = null; vox.q.hold(true);
  $('pausekicker').textContent = whereOf(sim.beat); $('pausenote').textContent = sim.beat.brief || sim.beat.title;
  $('skip').disabled = $('restart').disabled = phase === 'over';
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() {
  if (screen !== 'paused') return;
  if (sim) Object.assign(sim.o, { toggle: prefs.toggle, assist: prefs.assist || prefs.diff === 'story' });
  show('play'); last = performance.now(); acc = 0; vox.q.hold(false);
  if (vox.audible && sim) vox.chapter(sim.beat.ci + 1);
  if (mode === 'live') link.attach();
}

// ---------------------------------------------------------------- teaching and events
function teach(s) {
  if (!prefs.hints || AUTO) return;
  const b = s.beat, t = input.device === 'touch', mv = t ? 'Left stick to move' : `${kb('up')}${kb('left')}${kb('down')}${kb('right')} to move`;
  const use = t ? '<b>Use</b>' : kb('act');
  const H = {
    field: [`${mv} · drag to look · ${prefs.toggle ? 'press' : 'hold'} ${use} to interact`, b.storm && `${prefs.toggle ? 'Press' : 'Hold'} ${use} to brace against gusts`],
    drive: [t ? 'Push the stick to drive · <b>Boost</b> for speed' : `${mv.replace('move', 'drive')} · ${kb('run')} boost`, b.nav && 'No beacon out here. Steer toward Phobos.'],
    pulse: [`Press ${t ? `<b>${b.labels?.[0]}</b>` : `${kb('act')} or ${kb('alt')}`} when the needle is in the band`],
    balance: [`Hold ${t ? `<b>${b.labels?.[0]}</b>` : `${kb('act')} or ${kb('alt')}`} to raise the needle, release to lower it`],
    twin: [`Hold ${t ? `<b>${b.labels?.[0]}</b>` : kb('act')} to raise · hold ${t ? `<b>${b.labels?.[1]}</b> to ease it` : `${kb('alt')} for ${b.labels?.[1]?.toLowerCase()}`}`],
    ascend: [`${mv.replace('move', 'steer')} and keep the marker inside the ring`],
    dock: [t ? 'Stick to close in and strafe · <b>Up</b>/<b>Down</b> · hold <b>Steady</b> to stabilise' : `${kb('up')}${kb('down')} thrust · ${kb('left')}${kb('right')} strafe · ${kb('alt')}/${kb('down2')} up/down · hold ${kb('run')} to stabilise`],
    eva: s.crawl ? [`${mv} from handhold to handhold`] : [t ? 'Stick to fly · <b>Up</b>/<b>Down</b> · <b>Steady</b> matches speed · <b>Grab</b> when close' : `${mv.replace('move', 'fly')} · ${kb('alt')}/${kb('down2')} up/down · hold ${kb('run')} to match speed · ${kb('act')} to grab`],
  };
  const k = b.kind === 'proc' || b.kind === 'fly' ? b.mode : b.kind, e = H[k]; if (!e) return;
  if (e[1]) hud.hint(e[1], 7); else if (!taught.has(k) || k === 'dock' || k === 'eva') { taught.add(k); hud.hint(e[0], 8); }
}

function onEvent(e) {
  const s = sim, b = s.beat;
  view.handle(e); sound.handle(e, s); panel?.on(e);
  switch (e.type) {
    case 'task': walk = null; break;
    case 'taskDone': case 'gate': if (e.i < b.items.length - 1) sayNow(itemLine(b, e.i)); vox.preload([itemLine(b, e.i + 1)]); break;
    case 'gustWarn': hud.warn('Gust incoming · brace!', 1.4); break;
    case 'knocked': hud.warn('Knocked down'); input.rumble(0.6, 200); break;
    case 'braced': hud.toast('+5', 'Held firm'); break;
    case 'lowO2': hud.warn('Air running low', 2.5); break;
    case 'lowBattery': hud.warn('Battery low', 2.5); break;
    case 'needSwap': hud.sub('First battery is spent. Swap the leads to the second.', 'Battery swap'); break;
    case 'bump': input.rumble(0.7, 200); break;
    case 'recover': hud.toast('Recovered', 'Back on the route'); break;
    case 'miss': if (isAction(b)) hud.sub(e.why, null, 2.5); break;
    case 'warn': hud.warn(b.kind === 'proc' ? (b.mode === 'twin' ? `${b.labels[3]} critical` : 'Losing control') : b.mode === 'dock' ? 'Too fast' : b.mode === 'eva' ? 'Fuel low' : 'Off course'); break;
    case 'hit': if (e.perfect) hud.toast('Perfect', '', 'cy'); break;
    case 'anomaly': hud.warn('Engine cutoff'); break;
    case 'stage': hud.toast(b.heavy ? 'The tarp is shredding' : 'Stage separation'); break;
    case 'done': setPhase('ending'); endT = QUICK ? 0.1 : b.crash || b.doomed || ['vent', 'purge', 'breach'].includes(b.fx) ? 3 : ['field', 'drive', 'fly'].includes(b.kind) ? 1.4 : b.kind === 'talk' ? 0.2 : 0.8; break;
    case 'fail': vox.q.stop(); setPhase('ending'); endT = QUICK ? 0.2 : 1.5; break;
  }
}

// ---------------------------------------------------------------- network
function netLabel() {
  const s = link.status, n = link.peers.size + 1;
  const t = s === 'live' ? (n > 1 ? `Live · ${n} crew` : 'Live · 1 crew') : { off: mode === 'live' ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if ($('net').textContent !== t) { $('net').textContent = t; $('net').dataset.s = s; }
  $('hud').dataset.peers = link.peers.size;
}
function boost(why) {
  if (!sim) return;
  if (phase === 'play') sim.aid();
  if (phase === 'play' && ['calc', 'build', 'scan'].includes(sim.beat.kind)) { const m = sim.misses; sim.act('hint'); sim.misses = m; }
  hud.toast(why[0], why[1], 'cy'); sound.play('aid');
}
function sendAid(to = 0) {
  if (!sim || screen !== 'play') return;
  if (!link.canAid) { hud.toast('Uplink recharging', `${Math.ceil(link.cool)} s`); return; }
  const others = link.peers.size > 0;
  link.sendAid(to);
  if (others) { hud.toast('Aid sent', to ? `to ${link.peers.get(to)?.name}` : 'to the whole crew', 'cy'); sound.play('radio'); run.score = Math.min(9999, run.score + 5); $('hud').dataset.score = run.score; save({ aid: Math.min(999999, progress.data.aid + 1) }); }
  else boost(['Houston uplink', isAction(sim.beat) ? 'Support received.' : 'Ground teams checked your work.']);
}
function drawCrew() {
  if ($('crew').hidden) return;
  const w = link.world;
  $('crewnote').textContent = `Support ${w.m}/${NET.goal}. ${link.peers.size ? 'Finish scenes or send aid to call down a supply drop for everyone.' : link.status === 'live' ? 'No other crew online yet. Finish scenes to earn a supply drop.' : 'Finish scenes to earn a supply drop from Houston.'}`;
  const key = [...link.peers.values()].map((p) => `${p.id}:${p.b}:${(p.g / 10) | 0}`).join();
  if ($('roster').dataset.k !== key) {
    $('roster').dataset.k = key;
    $('roster').replaceChildren(...[...link.peers.values()].map((p) => { const b = BEATS[p.b]; return h('li', null, h('div', null, h('b', { text: p.name }), h('span', { text: b ? `Ch. ${b.ci + 1} · ${b.title} · ${p.g}%` : '' })),
      b && p.b !== run.idx ? h('button', { type: 'button', 'data-join': p.id, onclick: () => { toggleCrew(false); if (b.ci !== BEATS[run.idx].ci) run.score = 0; run.clean = false; enter(p.b); } }, 'Join') : h('button', { type: 'button', onclick: () => sendAid(p.id) }, 'Aid')); }));
  }
  const a = $('aid'); a.disabled = !link.canAid; const t = link.canAid ? (link.peers.size ? 'Send aid to all' : 'Request support') : `Uplink ready in ${Math.ceil(link.cool)} s`; if (a.textContent !== t) a.textContent = t;
}
function toggleCrew(on = $('crew').hidden) { $('crew').hidden = !on; $('nettoggle').setAttribute('aria-expanded', String(on)); drawCrew(); }
let crewT = 0;
function netUpdate(dt) {
  const s = sim, o = s.p && s.beat.kind === 'field' ? s.p : s.v && s.beat.kind === 'drive' ? s.v : null;
  link.update(dt, { b: s.beat.idx, g: s.progress, x: o?.x || 0, z: o?.z || 0, yaw: o?.yaw || 0, y: o && s.p ? Math.max(0, o.y - s.S.ground(o.x, o.z)) : 0, a: s.working ? 1 : view.stage?.emote > 0 ? 2 : 0, moving: !!o });
  const near = [];
  for (const p of link.peers.values()) {
    const vis = p.pose && o && view.stage?.sim === s && together(BEATS[p.b], s.beat);
    if (vis) {
      view.setPeer(p.id, p.pose); const col = PEER_COL[p.id % 8];
      hud.mark('p' + p.id, phase === 'play' ? view.project(p.pose.x, s.S.ground(p.pose.x, p.pose.z) + (s.v && s.beat.kind === 'drive' ? 4 : 2.3), p.pose.z) : null, 'peer', col);
      near.push([p.name, col, `${Math.round(Math.hypot(p.pose.x - o.x, p.pose.z - o.z))} m`]);
    } else { view.dropPeer(p.id); hud.mark('p' + p.id, null); }
  }
  hud.nearby(near);
  if ((crewT -= dt) <= 0) { crewT = 0.25; netLabel(); $('supbar').style.setProperty('--v', link.world.m / NET.goal); drawCrew(); }
}

// ---------------------------------------------------------------- loop
function readInput(dt) {
  const s = sim, b = s.beat;
  if (AUTO) return auto.play(s, dt);
  const I = input.read();
  if (b.kind === 'field') {
    if (Math.hypot(I.mx, I.my) > 0.1) walk = null;
    if (walk) {
      while (walk.length && Math.hypot(walk[0].x - s.p.x, walk[0].z - s.p.z) < (s.indoor ? 0.35 : 1)) walk.shift();
      if (!walk.length || (s.near && s.dist < s.reach * 0.7)) walk = null;
      else { const dx = walk[0].x - s.p.x, dz = walk[0].z - s.p.z, l = Math.hypot(dx, dz); I.mx = dx / l; I.my = dz / l; I.run = true; return I; }
    }
    I.yaw = view.orbit.yaw;
    if (prefs.autoRun) I.run = !I.run && (input.device !== 'touch' || Math.hypot(I.mx, I.my) > 0.75);
  } else if (b.kind === 'drive') {
    I.alt = false;
    if (input.device === 'touch') { // a thumb pushed sideways keeps rolling, and Boost drives on its own
      const m = Math.hypot(I.mx, I.my);
      if (m > 0 && I.my > -0.5 * m) { I.my = Math.min(1, m * 1.25); I.mx = clamp(I.mx * 1.3, -1, 1); }
      else if (!m && I.run) I.my = 1;
    }
  }
  else if (b.kind === 'proc') { if (b.mode !== 'twin') { I.act ||= I.alt; I.actP ||= I.altP; I.alt = I.altP = false; } }
  else if (b.mode === 'dock' || (b.mode === 'eva' && !s.crawl)) I.alt = I.run;
  return I;
}

function hudUpdate() {
  const s = sim, b = s.beat;
  $('objbar').style.setProperty('--v', s.progress.toFixed(3));
  $('hud').dataset.prog = Math.round(s.progress * 100);
  const useKey = K('act');
  if (b.kind === 'field') {
    const it = s.item;
    hud.obj(it.label + (it.n > 1 ? ` (${s.count}/${it.n})` : '') + (it.verb === 'haul' ? (s.carry ? ' · deliver' : ' · collect') : ''));
    if (s.o2Max) { const f = s.o2 / s.o2Max; hud.gauge('o2', s.indoor ? 'Air' : 'Suit O₂', f, Math.ceil(f * 100) + '%', f < T.o2WarnFrac); }
    prompt(s.prompt, useKey, s.work);
    const g = s.target();
    if (g && !g.remote && s.dist > s.reach) { hud.mark('goal', view.project(g.x, s.S.ground(g.x, g.z) + (s.indoor ? 1.2 : 2.2), g.z)); hud.compass(wrapAngle(Math.atan2(g.x - s.p.x, g.z - s.p.z) - view.orbit.yaw), `${Math.round(s.dist)} m`); }
    else { hud.mark('goal', null); hud.compass(null); }
    if (prefs.hints && FEEL.hints && s.since > T.hintAfterS && s.hinted !== s.i) { s.hinted = s.i; hud.hint(`${input.device === 'touch' ? 'Tap' : 'Click'} the view to walk to the objective`, 6); }
  } else if (b.kind === 'drive') {
    const it = b.items[Math.min(s.i, b.items.length - 1)];
    hud.obj(`${it.label} (${Math.min(s.i + 1, b.items.length)}/${b.items.length})`);
    hud.gauge('bat', b.swap ? `Battery ${s.cell + 1}/2` : 'Battery', s.battery, Math.ceil(s.battery * 100) + '%', s.battery < 0.2);
    if (b.cold) hud.gauge('cold', 'Cabin heat', s.warmth, Math.round(-20 + s.warmth * 40) + '°C', s.warmth < 0.3);
    hud.gauge('km', `${Math.round(Math.abs(s.v.speed) * 3.6)} km/h`, s.progress, `${s.km.toFixed(b.km < 20 ? 1 : 0)}/${b.km} km`);
    setText($('gauges').lastChild.firstChild, `${Math.round(Math.abs(s.v.speed) * 3.6)} km/h`);
    prompt(s.prompt, useKey, s.swapT);
    const blind = b.nav && s.dist > 160;
    hud.compass(wrapAngle(Math.atan2(s.gate.x - s.v.x, s.gate.z - s.v.z) - (view.orbit.yaw + (view.orbit.off || 0))), blind ? 'Follow Phobos' : `${Math.round(s.dist)} m`);
    hud.mark('goal', blind ? null : view.project(s.gate.x, s.S.ground(s.gate.x, s.gate.z) + 12, s.gate.z));
  } else if (b.kind === 'fly' && b.mode === 'eva') {
    prompt(s.prompt, useKey, 0); hud.obj(s.crawl ? 'Reach Airlock 2' : s.canGrab ? 'Grab hold!' : 'Close on the MAV and match its speed');
  } else if (b.mode === 'dock') hud.obj(`Dock under ${s.maxClose.toFixed(1)} m/s, within ${s.tol.toFixed(1)} m`);
  else if (b.mode === 'ascend') hud.obj(s.countdown > 0 ? 'Stand by for ignition' : 'Hold the ascent corridor');
  else if (b.kind === 'proc') hud.obj(b.mode === 'pulse' ? `${b.labels[0]} in time` : `Keep ${b.labels[b.mode === 'twin' ? 2 : 1].toLowerCase()} in the band`);
}
const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
// On touch the action button itself carries the verb and its progress.
function prompt(text, key, v) {
  if (input.device !== 'touch') { hud.prompt(text, key, v); return; }
  hud.prompt('');
  const b = $('pads').lastElementChild, t = text ? SHORT[text] || text : b.dataset.l || '';
  if (b.textContent !== t) { b.textContent = t; b.setAttribute('aria-label', text || t); b.classList.toggle('ready', !!text); }
  b.style.setProperty('--v', text ? v || 0 : 0);
}
const SHORT = { 'Swap battery leads': 'Swap battery' };

function adapt(dt) {
  if (TRAILER || params.has('q')) return;
  const R = view.R, d = gov.frame(dt, R.dyn);
  if (d !== R.dyn) { R.dyn = d; R.resize(innerWidth, innerHeight, devicePixelRatio || 1); }
}
// A device that cannot keep up moves down a level between scenes.
function stepDown() {
  if (!gov.lower) return; gov.lower = false;
  const q = below(view.R.level); if (wantQuality() || q === view.R.level) return;
  view.R.auto = q; view.R.dyn = 0.9; view.setQuality(q); $('scene').dataset.quality = q; resize();
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.pollPad(dt);
  if (document.body.dataset.loading) return;
  if (screen === 'paused' && parked) vox.q.update(dt);
  if (screen === 'title') { if (view.R.level !== 'min' || (frame.n = (frame.n || 0) + 1) % 4 === 0) view.render(view.R.level === 'min' ? dt * 4 : dt); return; }
  if (screen !== 'play' || !sim) return;
  const s = sim;
  if (AUTO && cardGo && now - +$('card').dataset.t > (QUICK ? 150 : 1500) && !(QUICK && $('alt-card'))) cardGo.click();
  const [lx, ly, z] = input.takeLook();
  if (lx || ly) view.turn(lx, ly);
  if (z) view.orbit.dist = clamp(view.orbit.dist + z, 0.6, 1.8);
  if (phase === 'play') {
    const sp = QUICK ? 4 : isAction(s.beat) ? prefs.speed : 1;
    acc += dt * sp; let n = 0; const max = T.maxCatchUpSteps * (QUICK ? 6 : 1.2);
    while (acc >= T.stepS && n++ < max && !s.over) { s.step(T.stepS, readInput(T.stepS)); acc -= T.stepS; }
    if (n >= max) acc = 0;
    for (const e of s.events.splice(0)) onEvent(e);
    if (phase === 'play') { cues(); autosave(); }
    panel?.update(dt);
    if (phase === 'play') hudUpdate();
  } else if (phase === 'ending' || phase === 'over') {
    if (isAction(s.beat) && s.over) s.step(dt, emptyInput());
    if (phase === 'ending' && (endT -= dt) <= 0) {
      // let a line that is nearly over finish before the card cuts in
      if (s.done && vox.live && held < T.voiceEndHoldS && vox.q.left < T.voiceEndHoldS - held) held += dt;
      else if (s.done) complete(false); else failed();
    }
  }
  if (sim === s) { netUpdate(dt); vox.q.update(dt); }
  sound.update(phase === 'play' ? s : null, dt);
  hud.update(dt, run.score);
  reframe(); view.render(dt); adapt(raw);
}

// ---------------------------------------------------------------- menus
function applyPrefs() {
  if (view) { const lens = view.opts.dof !== prefs.dof; Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof }); if (lens && screen === 'paused' && !document.body.dataset.loading) view.render(0); }
  sound?.apply(); fitText();
}
// Large displays get proportionally larger type.
function fitText() { document.documentElement.style.setProperty('--u', (prefs.scale * clamp(Math.min(innerWidth / 1500, innerHeight / 860), 1, 1.6)).toFixed(3)); }
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };
// After the graphics context is lost, automatic quality restarts one level lower for this visit.
const CEIL = 'the-martian.ceil';
const ceiling = () => { try { return sessionStorage.getItem(CEIL); } catch { return null; } };

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = (t) => box.append(h('h3', { text: t }));
  const row = (label, ctl, note) => { ctl[0].setAttribute('aria-label', label); box.append(h('div', { class: 'opt' }, h('label', null, label, note ? h('small', { text: note }) : null), h('div', { class: 'ctl' }, ctl))); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, step = 0.05) => { const o = h('output'), i = h('input', { type: 'range', id: 'o-' + k, min: lo, max: hi, step, value: prefs[k] }); const f = () => (o.textContent = Math.round(i.value * 100) + '%'); f(); fill(i); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = h('button', { id: 'o-' + k, type: 'button' }); const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = h('select', { id: 'o-' + k }); for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); after?.(); }; row(label, [s], note); };
  head('Graphics');
  const names = { min: 'Minimal', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  select('quality', 'Quality', LEVELS.map((l) => [l, l === 'auto' ? `Auto (${names[view.R.auto]})` : names[l]]), 'Lower this if the game stutters.', async () => {
    const q = wantQuality() || view.R.auto; if (q === view.R.level) return;
    view.setQuality(q); $('scene').dataset.quality = q; resize();
    const st = view.stage; if (st) { const cine = !!view.cine; await stage(st.sim); if (st.sim.history) view.replay(st.sim.history); if (cine) view.cine = G.titleShot(view); else reframe(true); view.fade = 0; view.render(0.016); }
  });
  slider('dof', 'Depth of field', 0, 1, 'Softens what lies out of focus'); slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Drift, speed zoom and blur'); slider('scale', 'Text size', 0.85, 1.3);
  head('Voices');
  slider('voice', 'Voice volume'); toggle('subs', 'Subtitles', 'Shows spoken lines during action. Always on when voices are off.');
  toggle('autoNext', 'Auto-advance dialogue', 'Moves on when a line has been spoken'); toggle('readNotes', 'Read log notes aloud', 'Continues through the notes after each scene');
  head('Audio'); toggle('muted', 'Mute all'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('captions', 'Sound captions');
  head('Controls');
  slider('sens', 'Look sensitivity', 0.4, 2); toggle('invert', 'Invert vertical look'); toggle('autoRun', 'Run by default', 'Hold the run key to walk instead');
  toggle('toggle', 'Tap instead of hold', 'One press starts work and keeps going'); toggle('instant', 'Instant text'); toggle('rumble', 'Vibration');
  head('Assists');
  select('diff', 'Difficulty', Object.entries(DIFF).map(([k, d]) => [k, d.label]), 'Applies from the next scene. Story gives more air and wider margins; its scores stay off the leaderboard.');
  slider('speed', 'Action speed', 0.5, 1, 'Slows action scenes', 0.1); toggle('assist', 'Flight assist', 'Automatically steadies docking and spacewalks'); toggle('hints', 'Control hints');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = h('button', { id: 'k-' + a, type: 'button', text: prefs.keys[a].map(keyName).join(' / ') });
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = (code) => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter((c) => c !== code); prefs.keys[a] = [code, ...DEFAULT_KEYS[a].slice(1).filter((c) => c !== code && !Object.values(prefs.keys).some((l) => l.includes(c)))]; if (!prefs.keys.pause.length) prefs.keys.pause = ['Escape']; savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    row('', [h('button', { type: 'button', onclick: () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); } }, 'Reset keys')]);
  }
}
function buildHelp() {
  const k = (a) => prefs.keys[a].map((c) => `<kbd>${keyName(c)}</kbd>`).join(' ');
  const rows = [['Move / steer', ['up', 'left', 'down', 'right'].map(kb).join(''), 'Left stick', 'Left stick'], ['Look', 'Drag mouse', 'Drag right side', 'Right stick'], ['Interact', k('act'), 'Use', 'A'], ['Jump / secondary / up', k('alt'), 'Jump', 'B / RB'], ['Descend', k('down2'), 'Down', 'LB'], ['Run, boost, steady', k('run'), 'Boost', 'RT'], ['Walk to objective', 'Click the view', 'Tap the view', '—'], ['Send aid', k('aid'), 'Network panel', 'Y'], ['Wave', k('wave'), '—', '—'], ['Mission log', k('log'), 'Book icon', 'Back'], ['Replay voice', '<kbd>R</kbd>', 'Tap the line in the log', '—'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
}
const wasSolo = () => begun(progress.data) && !!(progress.data.f & 4);
function buildChapters() {
  const d = progress.data, here = BEATS[Math.min(d.at, BEATS.length - 1)].ci;
  $('chlist').replaceChildren(...CHAPTERS.map((c, i) => h('button', { class: `ch${d.best[i] ? ' won' : ''}${i === here ? ' here' : ''}`, type: 'button', 'data-ch': c.n, onclick: () => { sound.play('ui'); $('dlg-chapters').close(); launch(screen === 'title' ? (wasSolo() ? 'solo' : 'live') : mode, c.first); } },
    h('div', { class: 'n', text: String(c.n).padStart(2, '0') }), h('b', { text: c.title }), h('span', { text: `${c.span} · ${c.where}${d.best[i] ? ` · ✓ ${fmt(d.best[i])}` : ''}` }), h('p', { text: c.summary }))));
}
function buildLog() {
  const b = sim.beat, c = CHAPTERS[b.ci], out = [h('div', { class: 'lbl', text: `Chapter ${c.n} · ${c.span}` }), h('h3', { text: c.title })];
  const seq = [], add = (n, l) => { if (!l) return; const k = seq.push({ ...l, gap: T.voiceNoteGapS }) - 1; out.push(noteEl(n, l, () => hearInLog(seq.slice(k)))); };
  add({ title: 'Chapter summary', text: c.summary }, summaryLine(c));
  for (let i = b.bi; i >= 0; i--) {
    const q = c.beats[i], done = i < b.bi || phase === 'over';
    out.push(h('h3', { text: q.title }));
    add({ title: 'Briefing', text: q.brief }, briefLine(q));
    const upto = done ? q.items.length : ['field', 'drive', 'build', 'scan', 'code', 'talk'].includes(q.kind) ? sim.i || 0 : 0;
    q.items.slice(0, upto).forEach((it, k) => {
      if (q.kind === 'talk') { if (it.t === 'say') add({ p: it.p, title: speaker(it.who) || 'Narration', text: it.text }, itemLine(q, k)); }
      else add({ p: it.p, title: it.pick || it.label, text: it.text }, itemLine(q, k));
    });
    (q.cues || []).slice(0, done ? 99 : fired).forEach((u, k) => add({ title: speaker(u.who) || 'Narration', text: u.text }, cueLine(q, k)));
    if (done && q.end) add({ p: q.end.p, title: 'Outcome', text: q.end.text }, endLine(q));
    q.notes.forEach((n, k) => add(n, noteLine(q, k)));
  }
  $('logbody').replaceChildren(...out); $('logbody').scrollTop = 0;
}
function openDlg(id) {
  ({ 'dlg-settings': buildOptions, 'dlg-help': buildHelp, 'dlg-chapters': buildChapters, 'dlg-log': buildLog })[id]();
  $(id).showModal(); syncInput();
}

function bindUi() {
  touchSliders();
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd); fn(); });
  on('play', () => launch(wasSolo() ? 'solo' : 'live')); on('solo', () => launch(wasSolo() ? 'live' : 'solo'));
  on('chapters', () => openDlg('dlg-chapters')); on('chapters2', () => openDlg('dlg-chapters'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings')); on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('pause', pause); on('resume', resume); on('quit', toTitle, 'back');
  on('restart', () => { hush(); resume(); enter(run.idx, false, true); });
  on('skip', () => { hush(); resume(); complete(true); });
  const openLog = () => { if (screen === 'play') { pause(); if (screen === 'paused') { logBack = true; openDlg('dlg-log'); } } };
  let logBack = false;
  on('logbtn', openLog); on('log2', () => openDlg('dlg-log'));
  on('nettoggle', () => toggleCrew()); on('aid', () => sendAid(0));
  bindHold($('prompt'), input, 'act');
  // a HUD button clicked with the mouse must not keep the focus and swallow the next Space
  $('hud').addEventListener('click', (e) => { const b = e.target.closest?.('#tr button'); if (b && e.detail && input.enabled) b.blur(); });
  $('scene').addEventListener('click', () => {
    if (!$('crew').hidden) { toggleCrew(false); return; }
    if (screen === 'play' && phase === 'play' && sim?.beat.kind === 'talk') $('next')?.click();
  });
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { input.capture = null; if (d.id === 'dlg-log') leaveLog(); if (d.id === 'dlg-log' && logBack) { logBack = false; resume(); } syncInput(); });
    d.addEventListener('cancel', (e) => { if (input.capture) e.preventDefault(); });
  }
  input.onMenu = (a) => {
    if (a === 'pause') { if (screen === 'play') { setTimeout(pause, 0); return true; } if (screen === 'paused') { resume(); return true; } return false; }
    if (a === 'log') { if (screen === 'play') { openLog(); return true; } return false; }
    if (a === 'aid') sendAid(0);
    if (a === 'wave' && view.stage?.hero) { view.stage.emote = 2; link.emote(EV.WAVE); }
    return true;
  };
  input.onKey = (e) => {
    if (screen !== 'play') return;
    if (cardGo) { if (e.code === 'KeyR') $('replay')?.click(); if (['Enter', 'Space', 'KeyE'].includes(e.code) && !(e.target.closest?.('button') && e.code !== 'KeyE')) { e.preventDefault(); cardGo.click(); } return; }
    if (phase === 'play' && panel) {
      if (e.target.closest?.('.wid button') && (e.code === 'Enter' || e.code === 'Space') && e.target.id !== 'next') return;
      if (e.target.closest?.('input') && e.code.startsWith('Arrow')) return;
      if (panel.key(e)) e.preventDefault();
      else if (e.code === 'KeyR' && vox.audible) { const l = lastSaid || briefLine(sim.beat); if (l) { e.preventDefault(); vox.q.play(panel.replay?.() || l); } }
    }
  };
  input.onPad = (i) => {
    const dlg = document.querySelector('dialog[open]'); if (dlg) { if (i === 1) dlg.close(); return; }
    if (screen === 'title' && i === 0) return launch('live');
    if (screen === 'paused' && i === 0) return resume();
    if (screen !== 'play') return;
    if (cardGo) { if (i === 0) cardGo.click(); return; }
    const f = hud.layout.find('button:not(:disabled), input').filter((e) => e.offsetParent);
    const cur = f.indexOf(document.activeElement);
    if (i >= 12 && i <= 15) { const el = document.activeElement; if (el?.type === 'range' && i >= 14) { el.stepUp(i === 15 ? 1 : -1); el.dispatchEvent(new Event('input')); } else f[(cur + (i === 13 || i === 15 ? 1 : -1) + f.length) % f.length]?.focus(); }
    if (i === 0) (cur >= 0 ? f[cur] : $('next') || f[0])?.click();
  };
  input.onTap = () => { if (phase === 'play' && sim?.beat.kind === 'field') { const g = sim.target(); if (g && !g.remote && sim.dist > sim.reach) walk = findPath(sim.S, sim.p, { x: g.x, z: g.z }, T.bodyRadiusM + 0.05); } };
  input.onDevice = syncInput;
  const hide = () => { if (screen === 'play') pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}
function resize() {
  view.resize(innerWidth, innerHeight, devicePixelRatio || 1); fitText();
  hud.layout.lift = 0; hud.layout.set();
  if (screen === 'paused') { reframe(true); view.render(0); }
}

async function boot() {
  setLoad(0.1);
  try { const [V, D] = await Promise.all([import('./view.js'), import('./director.js')]); G = { ...V, ...D }; }
  catch (e) { console.error(e); return fail('The game failed to load. Check your connection and try again.'); }
  try { view = new G.View($('scene'), wantQuality()); const top = ceiling(); if (!wantQuality() && TIERS.includes(top) && TIERS.indexOf(top) < TIERS.indexOf(view.R.level)) view.setQuality((view.R.auto = top)); } catch (e) { console.warn(e); return fail('The Martian needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', (e) => { e.preventDefault(); try { if (!wantQuality()) sessionStorage.setItem(CEIL, below(view.R.level)); } catch { /* private mode */ } fail('The graphics context was lost. Your progress is saved; reload to continue.'); });
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); hud = new Hud(); vox = new Voices(sound, prefs, voiceHooks); vox.lean = coarse; view.voiced = () => !QUICK && vox.audible;
  sound.onCaption = (t) => { if (prefs.captions) hud.caption(t); };
  link = new Link({
    status: netLabel,
    joined: (p) => hud.toast(p.name, 'joined the network', 'cy'),
    gone: (id) => { view.dropPeer(id); hud.mark('p' + id, null); },
    aid: (p) => boost(['Aid from ' + p.name, 'Supplies topped up.']),
    drop: (who) => { if (sim && phase !== 'loading') { run.score = Math.min(9999, run.score + T.aidPoints); $('hud').dataset.score = run.score; } boost(['Supply drop', `${who ? who + ' completed the support goal. ' : ''}Supplies restored, +${T.aidPoints}.`]); },
    emote: (p, k) => hud.toast(p.name, k === EV.WAVE ? 'waves at you' : 'cheers', 'cy'),
  });
  applyPrefs(); resize(); addEventListener('resize', resize);
  addEventListener('orientationchange', () => { setTimeout(resize, 250); setTimeout(resize, 700); });
  window.visualViewport?.addEventListener('resize', () => { if (visualViewport.scale === 1 && (innerWidth !== hud.layout.W || innerHeight !== hud.layout.H)) resize(); });
  try { setLoad(0.3, 'Loading terrain'); await view.load(); setLoad(0.6, 'Pressurising the Hab'); }
  catch (e) { console.error(e); return fail('Game data failed to load. Check your connection and try again.'); }

  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    installTrailer({ view, hud, G, makePanel, prefs, input, whereOf, K });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('the-martian', { initial: blankSave(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  await toTitle(); if (document.body.dataset.screen === 'error') return;
  setLoad(1); view.fade = 1; view.render(0.016);
  $('loading').classList.add('done'); setTimeout(() => ($('loading').hidden = true), 450);
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Campaign score' }, describe, apply: refreshRecord, formatScore: fmt, ready: (c) => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.TM = { get sim() { return sim; }, get screen() { return screen; }, get phase() { return phase; }, run, view, gov, hud, input, link, prefs, sound, vox, launch, enter, complete, T, FEEL, BEATS, Auto, reframe };
}
boot();
