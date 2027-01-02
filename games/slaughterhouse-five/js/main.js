// Boot, screens, the passage between moments and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { CHAPTERS, MOMENTS, BARKS, chapterOf, byId, yearOf } from '../core/book.js';
import { Game } from '../core/game.js';
import { Coop } from '../core/coop.js';
import { DRIFT, PAGE, BOARD_STORY, BOARD_PAGE, NET, EMOTES } from '../core/net.js';
import { blank, validSave, isDone, isSeen, countDone, countSeen, totalDetails, chapterDone, resumeAt, record, recordCoop, describe, bookmark, started, placeIn } from '../core/save.js';
import { TIERS, TIER_NAMES, validQuality } from '../core/quality.js';
import { clamp, rng, smooth } from '../core/util.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { Sound, stepCue } from './audio.js';
import { Hud, el, nameOf, COLORS } from './hud.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 hurries an autopilot through the story for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
// &stay=a,b keeps that autopilot waiting at the end of the named moments.
const STAY = QUICK ? (params.get('stay') || '').split(',') : [];
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'slaughterhouse-five.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, subs: true, captions: false, auto: true, listen: false, assist: false, toggle: false, hints: true, shots: true, text: 1,
  shake: calm ? 0 : 1, flash: calm ? 0.2 : 1, motion: calm ? 0.2 : 1, rumble: true, invert: false, sens: 1, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!validQuality(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
// A ceiling on automatic quality for a week after this device failed to draw a richer one.
const CAP = 'slaughterhouse-five.gpu-cap-v1';
const capNow = () => { const c = TRAILER ? null : store.get(CAP); return c && TIERS.includes(c.q) && c.until > Date.now() ? c.q : null; };
const autoQ = () => prefs.quality === 'auto' && !TIERS.includes(params.get('q'));
function ease(q) { view.auto = q; store.set(CAP, { q, until: Date.now() + 7 * 864e5 }); }
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link, game = null, demo = null, screen = 'loading';
let acc = 0, freeze = 0, last = 0, runId = 0, chain = Promise.resolve(), trans = null, netT = 0, lightCd = 0, emoteI = 0, pick = 0, readyT = 0, lowerTo = null;
let run = null, said = [], taught = new Set(), barkQ = [], barkCd = 0, finished = false;

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker = '', text = '') {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadbar').style.setProperty('--v', 0.2); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.85)); }
  else if (!l.hidden) { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 500); }
}
function build(g, id) { const job = chain.then(() => (id === runId ? view.load(g) : false)); chain = job.catch(() => {}); return job; }

const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clear();
  input.enabled = name === 'play'; input.clear(); input.uiHold = false;
  if (game) game.buf = -9;
  syncInput();
  if (name !== 'play') sound.update(null, [], 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };
function syncInput() {
  const g = game, t = input.device === 'touch';
  document.body.classList.toggle('touch', t);
  let m = '';
  if (g && screen === 'play') m = !$('result').hidden ? 'menu' : g.choice ? 'choice' : g.task?.v === 'memory' && !g.task.closing ? 'memory' : g.act && !g.act.free && !g.task.closing && !['still', 'wait'].includes(g.task.v) ? 'act' : g.canMove ? 'walk' : 'talk';
  input.mode = m;
  const on = t && !!m && (m === 'walk' || m === 'act' || (m === 'talk' && g.task && !g.task.closing && !g.task.spots[0]?.screen));
  $('touch').hidden = !on; document.body.classList.toggle('ctl', !!on);
  if (on) { const stick = m === 'walk' || ['focus', 'drive', 'climb', 'dance', 'pipe'].includes(g.task?.v); input.actIs = g.coop ? 'run' : 'act'; $('stickzone').hidden = !stick; $('lookzone').hidden = m === 'act'; }
}

// ---------------------------------------------------------------- title
async function startDemo() {
  const id = runId, g = new Game([{ id: 'title', ch: 0, set: 'limbo', year: '', place: '', title: '', o: { me: 'billy' }, cast: [], steps: [{ t: 'do', verb: 'wait', args: ['99999'], o: {}, goal: '' }], details: [] }]);
  g.load(0);
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); return; }
  demo = g; view.fade = 1; view.warp = 0; view.peers = []; view.noMarks = true;
}
function stop() { keepPlace(); runId++; link.leave(); game = null; trans = null; hud.bark = null; barkQ = []; sound.hush(); finished = false; }
function toTitle() {
  stop(); progress.menu(); refresh(); show('title'); sound.score('title'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, n = countDone(d), m = MOMENTS[resumeAt(d)];
  const on = started(d);
  $('playlabel').textContent = on ? 'Continue' : 'Begin';
  $('playsub').textContent = `Chapter ${m.ch} · ${m.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, ${MOMENTS.length} moments`;
  $('coopsub').textContent = d.coop ? `Co-op over five pages · best ${fmt(d.coop)}` : 'Gather moments together before each page turns';
  $('record').textContent = on ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n; document.body.dataset.place = on ? `${m.id}:${d.step}` : '';
  if (screen === 'select') buildSelect();
}

// ---------------------------------------------------------------- chapters
function openSelect(ch = MOMENTS[resumeAt(progress.data)].ch) {
  if (game) { stop(); progress.menu(); }
  pick = ch - 1; show('select'); buildSelect(); sound.score('title');
  $('chaplist').children[pick]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (!demo) startDemo();
  focus('chapgo');
}
function buildSelect() {
  const d = progress.data, n = countDone(d);
  $('selcount').textContent = `${n}/${MOMENTS.length} moments · ◇ ${countSeen(d)}/${totalDetails()}`;
  $('chaplist').replaceChildren(...CHAPTERS.map((c, i) => {
    const li = el('li'), b = el('button'); b.dataset.ch = c.n; b.setAttribute('aria-current', String(i === pick)); b.setAttribute('aria-label', `Chapter ${c.n}: ${c.title}`);
    b.append(el('i', '', c.n), el('b', '', c.title), el('em', '', `${chapterDone(d, c)}/${c.moments.length}`));
    b.onclick = () => { pick = i; sound.play('page'); buildSelect(); $('momlist').scrollTop = 0; };
    li.append(b); return li;
  }));
  const c = CHAPTERS[pick], k = chapterDone(d, c);
  $('chapkicker').textContent = `Chapter ${c.n} · ${c.moments.length} moments`; $('chaptitle').textContent = c.title;
  const here = started(d) && MOMENTS[resumeAt(d)].ch === c.n && (d.step > 0 || !isDone(d, resumeAt(d))) ? MOMENTS[resumeAt(d)] : null;
  const next = here || c.moments.find(m => !isDone(d, m.i)) || c.moments[0];
  $('chapgo').textContent = (here && d.step > 0) || (k && k < c.moments.length) ? 'Continue chapter' : 'Play chapter'; $('chapgo').onclick = () => { sound.play('click'); launch(next.i, true); };
  $('momlist').replaceChildren(...c.moments.map(m => {
    const done = isDone(d, m.i), li = el('li', (done ? 'done ' : '') + (started(d) && m.i === d.at ? 'here' : '')), b = el('button'); b.dataset.m = m.id;
    b.append(el('small', '', m.year), el('b', '', m.title), el('em', '', `${done ? '✓ ' : ''}${m.place}${m.details.length ? ` · ◇ ${countSeen(d, [m])}/${m.details.length}` : ''}`));
    b.onclick = () => { sound.play('click'); launch(m.i, true); }; li.append(b); return li;
  }));
  drawRange();
}
// Every moment at once, like a range of the Rockies.
function drawRange() {
  const c = $('range'), w = c.clientWidth, h = c.clientHeight; if (!w) return;
  const dpr = Math.min(2, devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr; const x = c.getContext('2d'); x.scale(dpr, dpr);
  const d = progress.data, N = MOMENTS.length, r = rng(5), X = i => 10 + i / (N - 1) * (w - 20), Y = m => { const y = yearOf(m); return h - 14 - (y ? (y - 1915) / 65 : 0.5) * (h - 30); };
  for (let l = 0; l < 2; l++) { x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 60; i++) x.lineTo(i / 60 * w, h * (0.35 + l * 0.25) + r() * h * 0.3); x.lineTo(w, h); x.fillStyle = l ? 'rgba(120,90,180,.16)' : 'rgba(120,90,180,.1)'; x.fill(); }
  const cur = CHAPTERS[pick].moments; x.fillStyle = 'rgba(242,176,78,.12)'; x.fillRect(X(cur[0].i) - 4, 0, X(cur[cur.length - 1].i) - X(cur[0].i) + 8, h);
  x.strokeStyle = 'rgba(243,234,216,.3)'; x.beginPath(); MOMENTS.forEach((m, i) => x.lineTo(X(i), Y(m))); x.stroke();
  MOMENTS.forEach((m, i) => { x.fillStyle = isDone(d, i) ? '#7fe0b0' : m.ch === pick + 1 ? '#f2b04e' : 'rgba(243,234,216,.45)'; x.beginPath(); x.arc(X(i), Y(m), m.ch === pick + 1 ? 3.2 : 2.2, 0, 7); x.fill(); });
}

// ---------------------------------------------------------------- story flow
function newGame() {
  const g = new Game(MOMENTS, { quick: QUICK, auto: AUTO || prefs.listen, assist: prefs.assist, duration: l => sound.duration(g.mo.ch, l), found: (i, k) => !AUTO && isSeen(progress.data, i, k) });
  g.autoAdvance = prefs.auto || AUTO || prefs.listen; g.toggleHold = prefs.toggle; return g;
}
/** Save the player's place inside the current moment. */
function keepPlace() {
  const g = game; if (AUTO || !g || g.coop || !g.kept || g.phase === 'leaving') return;
  const b = g.bookmark(), seen = g.details.filter(d => d.found).map(d => d.i), key = `${b.step}|${b.picks}|${b.pts}|${seen}`;
  if (key === g.keptKey) return; g.keptKey = key;
  progress.checkpoint(bookmark(progress.data, g.idx, b, seen));
}
async function launch(i, resumeHere = false) {
  stop(); demo = null; view.cine = null;
  const m = MOMENTS[clamp(i, 0, MOMENTS.length - 1)];
  game = newGame(); run = { ch: 0, score: 0, from: 0, n: 0 }; said = [];
  loading(true, `Chapter ${m.ch} · ${chapterOf(m).title}`, m.title); show('loading');
  await enter(m.i, resumeHere && !AUTO ? placeIn(progress.data, m.i) : null);
}
async function enter(i, from = null) {
  const g = game, id = ++runId, m = MOMENTS[i];
  if (run.ch !== m.ch) { run = { ch: m.ch, score: 0, from: chapterOf(m).moments.indexOf(m), n: 0, details: 0, perfect: 0 }; if (!AUTO) progress.start(BOARD_STORY); }
  if (lowerTo) { view.setTier(lowerTo); lowerTo = null; $('scene').dataset.quality = view.R.tier; }
  const voice = QUICK ? null : Promise.race([sound.voices.load(m.ch), new Promise(r => setTimeout(r, 6000))]);
  g.kept = false; g.keptKey = ''; g.events.length = 0; g.load(i, from); g.stats.perfect = 0; g.known = new Set(g.details.filter(d => d.found).map(d => d.i));
  const first = g.events.splice(0);
  try { const [ok] = await Promise.all([build(g, id), voice]); if (!ok || id !== runId) return; }
  catch (e) { console.warn(e); if (id === runId) fail('This moment failed to load. Check your connection and try again.'); return; }
  if (g.line && !g.line.voiced && !QUICK) { const d = sound.duration(m.ch, g.line); if (d) { g.line.dur = d; g.line.voiced = true; } }
  view.noMarks = false; view.peers = []; acc = 0; readyT = 0;
  const cut = m.o.enter === 'cut' && !from;
  trans = { dir: -1, t: 0, cut: cut || QUICK, dur: QUICK ? 0.05 : cut ? T.cutSec : T.unstuckInSec }; setTrans();
  hud.reset(g); show('play'); loading(false);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  if (!cut) hud.intro(g);
  sound.play(cut ? 'cut' : 'arrive', 0.8); sound.score(m.o.music || g.set.music);
  said.push({ h: `${m.year} · ${m.title}` }, ...g.past); if (said.length > 200) said.splice(0, 50);
  g.events.unshift(...first.filter(e => e.type === 'line' || e.type === 'task' || e.type === 'sfx' || e.type === 'choice' || e.type === 'ready'));
  if (STAY.includes(m.id)) g.leave = () => {};
  g.kept = true; keepPlace();
  if (prefs.live) link.attach(g, DRIFT); else link.leave();
  netLabel(true); last = performance.now();
  const nx = MOMENTS[i + 1];
  if (nx && !QUICK) setTimeout(() => { if (id !== runId) return; view.preload(nx); if (nx.ch !== m.ch) sound.voices.load(nx.ch); }, 5000);
}
function setTrans() {
  const k = trans ? (trans.dir > 0 ? smooth(trans.t / trans.dur) : 1 - smooth(trans.t / trans.dur)) : 0;
  view.warp = trans && !trans.cut ? k : 0; view.fade = trans?.cut ? k : 0;
}
function leave(skipped) {
  const g = game, i = g.idx, nx = MOMENTS[i + 1], endCh = !nx || nx.ch !== g.mo.ch;
  if (!skipped) {
    run.score += g.gained; run.n++; run.perfect += g.stats.perfect; run.details += g.details.filter(d => d.found && !g.known.has(d.i)).length;
    link.deed(4); link.flush();
    if (!AUTO) {
      const full = endCh && run.from === 0 && !run.skipped, d = record(progress.data, i, { score: g.gained, seen: g.details.filter(d => d.found).map(d => d.i), perfect: g.stats.perfect, chapter: full ? run.score : 0 });
      if (endCh) progress.finish(full && !prefs.assist && !prefs.listen && run.score > 0 ? Math.min(NET.maxScore, run.score) : null, d); else progress.checkpoint(d);
    }
  } else { run.skipped = true; if (!AUTO && nx) progress.checkpoint(bookmark(bookmark(progress.data, i, {}, g.details.filter(d => d.found).map(d => d.i)), i + 1)); }
  sound.hush(); hud.bark = null;
  const cut = nx?.o.enter === 'cut' && !endCh;
  if (!cut) sound.play('warp');
  trans = { dir: 1, t: 0, cut: cut || QUICK, dur: QUICK ? 0.05 : cut ? T.cutSec : T.unstuckOutSec, then: () => { if (endCh && run.n && !skipped) chapterEnd(i); else onward(i); } };
}
function between(m) { show('between'); const id = runId + 1; setTimeout(() => { if (screen === 'between' && runId === id) loading(true, m ? m.year : 'All at Once', m ? m.title : 'Turning the page'); }, 1500); }
function onward(i) { if (i + 1 < MOMENTS.length) { between(MOMENTS[i + 1]); enter(i + 1); } else ending(); }
function stats(id, rows) { $(id).replaceChildren(...rows.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))])); }
function result(kicker, title, score, rows, next, go, onGo, quit, onQuit) {
  $('rkicker').textContent = kicker; $('rtitle').textContent = title; stats('rstats', rows); $('rnext').textContent = next;
  $('rgo').textContent = go; $('rgo').onclick = () => { sound.play('click'); onGo(); }; $('rquit').textContent = quit; $('rquit').onclick = () => { sound.play('click'); onQuit(); };
  $('result').dataset.score = score; finished = { score, t: 0 }; $('rscore').textContent = '0';
  hud.vis('result', true); hud.cls('hud', 'over', true); input.clear(); syncInput(); focus('rgo'); sound.play('done');
}
function chapterEnd(i) {
  const c = chapterOf(MOMENTS[i]), nx = MOMENTS[i + 1];
  result(`Chapter ${c.n} complete`, c.title, run.score, [['Moments lived', `${run.n} / ${c.moments.length}`], ['Details noticed', `${countSeen(progress.data, c.moments)} / ${totalDetails(c.moments)}`], ['Perfect beats', run.perfect]],
    nx ? `Next: Chapter ${nx.ch}, ${chapterOf(nx).title}` : 'That is the whole book.', nx ? 'Continue' : 'Finish', () => { finished = false; onward(i); }, 'Chapters', () => openSelect(nx ? nx.ch : c.n));
}
function ending() {
  stop(); progress.menu(); const d = progress.data;
  stats('estats', [['Moments lived', `${countDone(d)} / ${MOMENTS.length}`], ['Details noticed', `${countSeen(d)} / ${totalDetails()}`], ['Total score', fmt(d.total)], ['Best chapter', fmt(d.best)]]);
  show('ending'); sound.score('spring'); focus('echapters'); startDemo();
}

// ---------------------------------------------------------------- All at Once
async function startCoop() {
  stop(); demo = null; view.cine = null;
  const g = game = new Coop(MOMENTS, { auto: AUTO, now: () => link.now() });
  loading(true, 'All at Once', 'Opening the book'); show('loading');
  sound.voices.load(0);
  if (prefs.live) link.attach(g, PAGE);
  if (!AUTO) progress.start(BOARD_PAGE);
  g.first = true; await nextPage();
}
async function nextPage() {
  const g = game, id = ++runId; g.enter(); g.events.length = 0; g.loading = true;
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); if (id === runId) fail('This page failed to load.'); return; }
  g.loading = false; view.noMarks = false; view.peers = []; acc = 0;
  trans = { dir: -1, t: 0, dur: QUICK ? 0.05 : T.unstuckInSec }; setTrans();
  hud.reset(g); show('play'); loading(false); document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  hud.banner(`Page ${g.w.page} of ${NET.pages}`, g.mo.year, g.mo.place, '', 2.5); sound.play('arrive', 0.8); sound.score(g.set.music);
  bark(g.first ? 'welcome' : g.w.page === 3 ? 'where' : 'page', true);
  if (g.first) hud.hint('Gather amber. Stand in violet with a companion to open it.', 8);
  g.first = false; netLabel(true); last = performance.now();
}
function coopEnd() {
  const g = game, s = g.mine.s, best = progress.data.coop;
  if (!AUTO) progress.finish(s > 0 ? Math.min(NET.maxScore, s) : null, recordCoop(progress.data, s));
  const rows = [['Pages read in full', `${g.w.read} / ${NET.pages}`], ['Fragments you gathered', g.mine.n], ['Everyone together', fmt(g.w.team)]];
  for (const [id, c] of Object.entries(g.w.crew)) if (+id !== g.seat) rows.push([g.bots.find(b => b.id === +id)?.name || link.peers.get(+id)?.name || 'Traveller', fmt(c.s)]);
  result(s > best && best ? 'A new best' : 'The book closes', g.w.read >= 4 ? 'Read all at once' : 'Some pages slipped away', s, rows, 'Another book opens shortly.', 'Read again', () => {
    finished = false; hud.vis('result', false); hud.cls('hud', 'over', false); if (!AUTO) progress.start(BOARD_PAGE); if (!g.remote) g.clock = Math.max(g.clock, g.w.end);
  }, 'Leave', toTitle);
}

// ---------------------------------------------------------------- pause
function pause() {
  if (screen !== 'play' || !game || trans?.dir > 0 || finished) return;
  const g = game, others = g.coop ? [] : [...link.peers.values()].filter(p => p.at !== g.idx && MOMENTS[p.at]);
  keepPlace(); link.leave(); sound.pause();
  $('pausekicker').textContent = g.coop ? 'All at Once' : `Chapter ${g.mo.ch} · ${g.mo.title}`;
  $('pausenote').textContent = g.coop ? 'The pages wait for you. Quitting ends this reading.' : `${g.task?.goal || `${g.mo.year}, ${g.mo.place}`}${AUTO ? '' : ' · Progress saved'}`;
  $('follow').replaceChildren(...others.slice(0, 3).map(p => { const b = el('button', '', `Join ${p.name} in ${MOMENTS[p.at].year}`); b.onclick = () => launch(p.at); return b; }));
  for (const id of ['skiptask', 'skipmoment', 'restart', 'log', 'tochapters']) $(id).hidden = !!g.coop;
  $('skiptask').disabled = !(g.task || g.choice);
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; sound.resume();
  if (prefs.live) link.attach(game, game.coop ? PAGE : DRIFT);
}

// ---------------------------------------------------------------- travellers
function bark(k, now) {
  const b = BARKS[k]; if (!b || QUICK) return;
  if (now) barkQ = []; else if (barkCd > 0 || barkQ.length) return;
  barkQ.push(b);
}
function pumpBarks(g, dt) {
  barkCd -= dt;
  if (hud.bark) { hud.bark.t += dt; if (g.line || hud.bark.t > hud.bark.dur + 0.4) { if (!g.line) sound.hush(); hud.bark = null; } return; }
  if (!barkQ.length || g.line || g.choice || trans || g.hold > 0) return;
  const b = barkQ.shift(), d = sound.duration(0, b);
  hud.bark = { ...b, t: 0, dur: d || Math.max(2, b.text.length / T.readCharsPerSec), voiced: d > 0 }; barkCd = 25;
  if (d) sound.say(0, hud.bark);
}
function sendLight() {
  if (!game || game.coop || screen !== 'play') return;
  if (!link.live || !link.peers.size) return;
  if (lightCd > 0) { sound.play('deny'); return; }
  if (link.light()) { lightCd = NET.lightMs / 1000; hud.feed('You send a little light'); sound.play('light'); }
}
function emote() {
  if (!game || screen !== 'play') return;
  const k = emoteI++ % EMOTES.length;
  if (link.live && link.peers.size) { if (link.emote(k)) { hud.feed(`You: ${EMOTES[k]}`); sound.play('click'); } }
  else if (game.coop && game.bots.length) { const b = game.bots[k % game.bots.length]; Object.assign(b, { say: EMOTES[k], sayT: 3, wave: 2 }); hud.feed(`You: ${EMOTES[k]}`); }
}
function netLabel(force) {
  const g = game; if (!g?.set) return;
  const s = link.status, n = link.peers.size, all = [...link.peers.values()];
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live'); hud.data('peers', n); hud.data('net', s);
  const w = link.world, on = g.coop || (s === 'live' && n > 0 && !!w);
  hud.vis('party', on);
  const here = g.coop ? (g.remote ? link.here : g.bots) : on ? link.here : [];
  for (const p of here) if (!p.bot) p.look = g.mo.o.me;
  view.peers = g.set.noBody || g.me.look?.ride ? [] : here;
  if (!g.coop) { hud.timeline(g, all); g.bonus = !!(on && w.until > link.now()); }
  if (!on) return;
  hud.vis('light', !g.coop);
  const k = a => (input.device === 'touch' ? '' : ` (${hud.key(a)})`);
  hud.text('emote', 'Greet' + k('emote'));
  let rows;
  if (g.coop) {
    hud.text('partylabel', `Together ${fmt(g.w.team)}`); hud.bar('glowbar', g.count / NET.frags);
    rows = Object.entries(g.w.crew).map(([id, c]) => [+id, +id === g.seat ? 'You' : g.bots.find(b => b.id === +id)?.name || link.peers.get(+id)?.name || 'Traveller', fmt(+id === g.seat ? g.mine.s : c.s), true]);
  } else {
    hud.text('partylabel', g.bonus ? 'A window on time is open' : 'Shared glow'); hud.bar('glowbar', w.glow / NET.goal);
    hud.text('light', lightCd > 0 ? `Light in ${Math.ceil(lightCd)}` : 'Send light' + k('light')); $('light').disabled = lightCd > 0;
    rows = all.map(p => [p.id, p.name, p.at === g.idx ? 'here' : MOMENTS[p.at]?.year || '', p.at === g.idx]);
  }
  const key = JSON.stringify(rows);
  if (force || key !== netLabel.key) { netLabel.key = key; $('roster').replaceChildren(...rows.map(([id, a, b, h]) => { const li = el('li', h ? 'here' : ''), x = el('span'), i = el('i'); i.style.background = COLORS[id % 8]; x.append(i, a); li.append(x, el('span', '', b)); return li; })); }
}
const net = {
  status: () => netLabel(true),
  drop: () => { if (game?.coop) game.release(); },
  join: p => { hud.feed(`${p.name} is unstuck too`); bark('joined'); },
  part: p => hud.feed(`${p.name} has drifted off`),
  move: p => { if (game && !game.coop && p.at === game.idx) hud.feed(`${p.name} shares this moment`); },
  light: p => { if (!game || game.coop) return; game.revealT = T.revealSec; hud.feed(`${p?.name || 'Someone'} in ${MOMENTS[p?.at]?.year || 'another year'} sends you light`); sound.play('light'); bark('light'); },
  window: () => { if (!game) return; hud.banner('Together', 'All at once', 'Every detail revealed, points doubled', '', 3); sound.play('light'); bark('window', true); netLabel(); },
  emote: (k, p) => { p.say = EMOTES[k]; p.sayT = 3.5; p.wave = 2; if (!view.peers.includes(p)) hud.feed(`${p.name}: ${EMOTES[k]}`); },
};

// ---------------------------------------------------------------- events
function teach(g, t) {
  const k = t.v === 'all' || t.v === 'search' ? 'use' : t.v; if (taught.has(k) || AUTO) return; taught.add(k);
  const H = { go: `${hud.verb('move')} to walk to the marker.`, use: `Go to the amber marker. ${hud.verb('press')} to interact.`, look: `${hud.verb('look')} toward the marker, or ${hud.verb('press').toLowerCase()}.`, follow: 'Stay close behind.',
    dodge: `Step out of the red rings. ${hud.verb('press')} to dodge.`, drive: `${hud.verb('move')} to steer. ${hud.verb('hold')} for speed.`, glide: 'Skate through the rings.', gather: t.spots[0]?.screen ? 'Choose each moment.' : 'Walk into each clump of symbols.', pipe: 'Watch what the pipe shows you.' };
  hud.hint(H[k], 6, t);
}
function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(g, e); hud.handle(g, e);
    switch (e.type) {
      case 'line':
        if (e.line !== g.line) break;
        hud.bark = null; if (e.line.voiced) sound.say(g.mo.ch, e.line); else sound.hush();
        said.push(e.line); sound.warm(g.mo.ch, g.side[0] || g.queue.find(s => s.t === 'say')); break;
      case 'lineEnd': if (sound.speaking?.line === e.line) sound.hush(); break;
      case 'task': teach(g, e.task); if (g.details.some(d => !d.found) && !taught.has('sight') && taught.size > 1 && !AUTO) { taught.add('sight'); setTimeout(() => { if (game === g && screen === 'play') { hud.hint(g.locked ? 'Choose a green detail to look closer.' : `${input.device === 'touch' ? 'Hold Sight' : `Hold ${hud.key('sight')}`} to see hidden details.`, 7); bark('sight'); } }, 6500); } break;
      case 'detail': link.deed(2); break;
      case 'award': if (e.why === 'perfect') link.deed(1); break;
      case 'taskDone': link.deed(1); break;
      case 'ready': readyT = 0; if (!taught.has('ready') && !AUTO) { taught.add('ready'); bark('unstuck', true); pumpBarks(g, 0); } break;
      case 'leave': leave(false); break;
      case 'strike': if (e.inside || e.kind === 'shell') input.rumble(0.7, 160); if (e.inside && prefs.shake > 0) freeze = T.hitStopMs / 1000; break;
      case 'beat': if (e.q !== 'miss') input.rumble(0.3, 40); break;
      case 'frag': if (e.mine) { input.rumble(0.4, 50); if (e.f.twin) bark('fine'); else if (e.n === 6) bark('awe'); } break;
      case 'hurry': bark('hurry', true); break;
      case 'turned':
        bark(e.last && g.w.read >= 4 ? 'great' : e.done ? 'read' : g.w.page === 2 ? 'goes' : 'turned', true); sound.play(e.done ? 'done' : 'wrong');
        hud.banner(`Page ${g.w.page} of ${NET.pages}`, e.done ? 'Read in full' : 'The page turns', `${g.count} of ${NET.frags} fragments`, '', 3);
        if (e.last) coopEnd(); break;
    }
  }
}

// ---------------------------------------------------------------- loop
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.pollPad(dt);
  if (view.R.broken) {
    view.R.broken = false;
    if (autoQ() && view.R.tier !== 'min') {
      ease(TIERS.indexOf(view.R.tier) > 1 ? 'low' : 'min');
      if (!game) { view.setTier(view.auto); $('scene').dataset.quality = view.auto; demo = null; runId++; startDemo(); return; }
      lowerTo = view.auto;
      if (!game.coop && !trans && screen === 'play') { launch(game.idx, true); return; }
    }
  }
  if (demo && !game) { if (screen === 'title' || screen === 'ending') { view.fade = Math.max(0, view.fade - dt); view.render(demo, dt); } return; }
  const g = game;
  if (screen === 'between') return;
  if (screen !== 'play' || !g) return;
  if (finished) { finished.t += dt; const k = Math.min(1, finished.t / 0.9); $('rscore').textContent = fmt(finished.score * (1 - (1 - k) ** 3)); if (QUICK && finished.t > 4 && !g.coop) $('rgo').click(); }
  if (trans) {
    trans.t += dt; setTrans();
    if (trans.t >= trans.dur) { const f = trans.then; if (trans.dir > 0) { trans.then = null; trans.t = trans.dur; f?.(); return; } trans = null; setTrans(); }
    else if (trans.dir > 0) { view.render(g, dt); hud.update(g, dt, input.device); return; }
    if (trans?.dir > 0) return;
  }
  if (g.coop && g.stale()) {
    if (finished) { if (QUICK) return; finished = false; if (!AUTO) progress.start(BOARD_PAGE); }
    sound.play('warp'); trans = { dir: 1, t: 0, dur: QUICK ? 0.05 : T.unstuckOutSec, then: () => { between(); nextPage(); } }; return;
  }
  const [lx, ly] = input.takeLook(dt); view.look(lx, ly);
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  view.assist = input.device !== 'keys';
  const h = 1 / T.stepHz, speed = QUICK ? 6 : 1, cap = speed * 16;
  if (g.line?.voiced) { const c = sound.clock(g.line); if (c !== null) g.line.t = c; }
  if (hud.bark?.voiced) { const c = sound.clock(hud.bark); if (c !== null) hud.bark.t = c; }
  if (freeze > 0) freeze -= dt; else acc += Math.min(raw, QUICK ? 0.5 : 0.25) * speed; let n = 0;
  while (acc >= h - 1e-6 && n++ < cap) {
    const inp = input.read(view.yaw);
    if (g.coop || !g.auto) { if (!g.choice && inp.pick >= 0 && g.task?.v !== 'memory') { const d = hud.listKey && hud.listed?.[inp.pick]; if (d) inp.detail = d.i; inp.pick = -1; } }
    if (g.auto && !AUTO && inp.detail !== undefined) g.inspect(g.details[inp.detail]);
    g.update(h, inp); acc -= h;
    if (g.phase === 'leaving') break;
  }
  if (n >= cap) acc = 0;
  if (g.phase === 'ready' && !g.line && (readyT += dt) > 1 && g.auto && !AUTO) g.leave();
  lightCd = Math.max(0, lightCd - dt);
  for (const p of view.peers) { if (p.sayT > 0) p.sayT -= dt; if (p.bot) p.wave -= dt; }
  link.update(dt); if ((netT -= dt) <= 0) { netT = 0.25; netLabel(); }
  const evs = g.events.splice(0);
  onEvents(g, evs); if (evs.length && game === g) keepPlace(); sound.update(g, evs, dt); pumpBarks(g, dt);
  if (g.coop) {
    const s = Math.ceil(g.left); hud.text('clocktime', g.w.ph === 0 ? `0:${String(s).padStart(2, '0')}` : '…'); hud.cls('clockbar', 'low', g.w.ph === 0 && s <= 10);
    hud.text('clockinfo', g.holdI ? 'Hold here for a companion' : g.w.ph === 0 ? `${g.w.read} read in full` : 'Turning the page');
  }
  view.level = sound.level();
  view.render(g, dt); hud.update(g, dt, input.device); syncInput();
  if (prefs.quality === 'auto' && !params.has('q')) lowerTo = view.adapt(raw) || lowerTo;
}

// ---------------------------------------------------------------- settings
const wantQuality = () => (TIERS.includes(params.get('q')) ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, shots: prefs.shots });
  document.documentElement.style.setProperty('--ts', prefs.text); sound.apply();
  if (game && !game.coop) { game.assist = prefs.assist; game.toggleHold = prefs.toggle; game.auto = AUTO || prefs.listen; game.autoAdvance = prefs.auto || game.auto; }
  const q = wantQuality() || view.auto;
  if (q !== view.R.tier && !lowerTo) { if (game) lowerTo = q; else { view.setTier(q); $('scene').dataset.quality = q; if (demo) { demo = null; runId++; startDemo(); } } }
  else if (q === view.R.tier) lowerTo = null;
}
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; const f = () => { b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; f(); b.onclick = () => { set(k, !prefs[k]); f(); }; };
  o.append(el('h3', '', 'Sound and voices'));
  range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  toggle('subs', 'Subtitles'); toggle('captions', 'Captions for sounds'); range('text', 'Text size', 0.85, 1.4);
  o.append(el('h3', '', 'Play'));
  toggle('auto', 'Advance dialogue automatically'); toggle('listen', 'Audiobook mode: the story plays itself'); toggle('assist', 'Gentler timing'); toggle('toggle', 'Tap instead of hold'); toggle('hints', 'Show hints'); toggle('shots', 'Cinematic camera in conversation');
  o.append(el('h3', '', 'Picture and comfort'));
  const s = row('Graphics quality', el('select')); s.id = 'o-quality';
  for (const q of ['auto', ...TIERS]) { const op = el('option', '', q === 'auto' ? `Automatic (${TIER_NAMES[view.auto]})` : TIER_NAMES[q]); op.value = q; s.append(op); }
  s.value = prefs.quality; s.onchange = () => { if (s.value === 'auto' && capNow()) { store.set(CAP, null); view.auto = view.best; } set('quality', s.value); };
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); toggle('rumble', 'Vibration'); range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) {
      const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / ')));
      b.onclick = () => { b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) if (k !== a) { const rest = prefs.keys[k].filter(c => c !== code); prefs.keys[k] = rest.length ? rest : prefs.keys[a].slice(0, 1); } prefs.keys[a] = a === 'pause' ? ['Escape', code] : [code]; savePrefs(); } buildOpts(); }; };
    }
    row('Restore default keys', el('button', '', 'Reset')).onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' ') + ' or click', 'Left thumb or tap', 'Left stick'], ['Look', `Drag, ${k('lookL')} ${k('lookR')}`, 'Drag right side', 'Right stick'],
    ['Act, continue', k('act'), 'Act button', 'A'], ['Come unstuck', `Hold ${keyName(prefs.keys.act[0])}`, 'Hold the button', 'Hold A'], ['Hurry', k('run'), 'Push stick far', 'RB'], ['Sight', k('sight') + ' / right-click', 'Sight', 'X'],
    ['Choose', '1 2 3 4', 'Tap', 'D-pad'], ['Send light', k('light'), 'Send light', 'Y'], ['Greet', k('emote'), 'Greet', 'LB'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}
function openLog() {
  const b = $('logbody'); b.replaceChildren(...said.map(l => { if (l.h) return el('h3', '', l.h); const p = el('p'); if (nameOf(l.who)) p.append(el('b', '', nameOf(l.who))); p.append(l.text); return p; }));
  $('dlg-log').showModal(); b.scrollTop = b.scrollHeight;
}

// ---------------------------------------------------------------- wiring
function tap(x, y) {
  const g = game; if (!g || screen !== 'play' || trans?.dir > 0) return;
  if (g.line && (!g.task || g.task.closing)) { input.q.skip = true; return; }
  if (!g.canMove) { if (g.task?.v === 'look' || (g.locked && g.target)) input.tap(); return; }
  // a marker under the pointer?
  const cands = [...(g.task?.spots || []).filter(s => !s.done && !s.self && !s.screen), ...g.details.filter(d => !d.found || g.sight)];
  let best = null, bd = input.device === 'touch' ? 50 : 36;
  for (const c of cands) { const p = view.project(c.x, g.set.h(c.x, c.z) + (c.y ?? 1.2), c.z); const d = Math.hypot(p.x - x, p.y - y); if (p.on && d < bd) { bd = d; best = c; } }
  if (best) { if (g.target === best) input.tap(); else g.goTo(best.ax ?? best.x, best.az ?? best.z, best); return; }
  const p = view.pick(x, y); if (p) g.goTo(p.x, p.z);
}
function menu(a, i) {
  if (document.querySelector('dialog[open]')) { if (a === 'pad' && i === 1) document.querySelector('dialog[open]').close(); return; }
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    const root = screen === 'play' ? (finished ? $('result') : $('choices')) : $(screen === 'paused' ? 'pausemenu' : screen); if (!root) return;
    const bs = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[(at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus();
    else if (i === 0) (bs[at] || bs[0])?.click(); else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play') return;
  if (a === 'pause') pause(); else if (a === 'light') sendLight(); else if (a === 'emote') emote();
}
function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', () => launch(resumeAt(progress.data), true)); on('chapters', () => openSelect()); on('coop', startCoop); on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); }); on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); }
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('log', openLog); on('restart', () => launch(game.idx)); on('quit', toTitle); on('tochapters', () => openSelect(game.mo.ch));
  on('skiptask', () => { resume(); game.skipTask(); });
  on('skipmoment', () => { resume(); game.phase = 'leaving'; leave(true); });
  on('ehome', toTitle); on('echapters', () => openSelect(1));
  $('range').onclick = e => { const r = e.target.getBoundingClientRect(), i = clamp(Math.round((e.clientX - r.left - 10) / (r.width - 20) * (MOMENTS.length - 1)), 0, MOMENTS.length - 1); pick = MOMENTS[i].ch - 1; sound.play('page'); buildSelect(); };
  $('light').onclick = () => { sendLight(); $('light').blur(); netLabel(); }; $('emote').onclick = () => { emote(); $('emote').blur(); };
  $('sub').onclick = () => { if (game?.line && screen === 'play') input.q.skip = true; else if (hud.bark) { hud.bark = null; sound.hush(); } };
  $('prompt').onclick = () => { $('prompt').blur(); input.tap(); };
  hud.onPick = i => { if (screen === 'play') input.q.pick = i; };
  hud.onDetail = i => { if (screen === 'play') input.q.detail = i; };
  hud.onSpot = i => { if (screen === 'play') input.q.spot = i; };
  hud.onHold = v => { input.uiHold = v; if (v && game) { if (prefs.toggle) game.latch = true; } };
  hud.onLeave = () => { if (game?.phase === 'ready') game.leave(); };
  input.onMenu = menu; input.onTap = tap; input.onDevice = () => syncInput();
  const suspend = () => { keepPlace(); input.clear(); input.uiHold = false; if (!AUTO) { if (screen === 'play' && !trans && !finished) pause(); else link.leave(); } else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (game && prefs.live && screen === 'play') link.attach(game, game.coop ? PAGE : DRIFT); } });
}
function resize() { const c = $('game'); view.resize(c.clientWidth || innerWidth, c.clientHeight || innerHeight); if (screen === 'select') drawRange(); }

async function boot() {
  $('loadbar').style.setProperty('--v', 0.3);
  try {
    const V = await import('./view.js');
    if (TRAILER) (await import('./gfx/renderer.js')).Renderer.preserve = true;
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined)); }
    catch (e) { console.warn(e); return fail('This game needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    view.best = view.auto; const cap = capNow();
    if (cap && TIERS.indexOf(cap) < TIERS.indexOf(view.auto)) { view.auto = cap; if (!wantQuality()) view.R.setTier(cap); }
    $('loadbar').style.setProperty('--v', 0.6); await view.init();
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.tier;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); if (!TRAILER && coarse && autoQ() && view.R.tier !== 'min') ease(TIERS[TIERS.indexOf(view.R.tier) - 1]); fail('The graphics context was lost. Reload to continue where you left off.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); link = new Link(net);
  view.onStep = (s, sp) => { if (screen === 'play') sound.play(stepCue(s), s === 'rumble' ? 0.7 : sp > 4 ? 1.2 : 0.8, 0.85 + Math.random() * 0.3); };
  applyPrefs(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); window.visualViewport?.addEventListener('resize', resize);
  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, hud, prefs }); return; }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('slaughterhouse-five', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = byId(params.get('m') || '');
  if (direct) launch(direct.i); else if (params.has('coop')) startCoop(); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [BOARD_STORY]: 'Best chapter', [BOARD_PAGE]: 'All at Once' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  setTimeout(() => sound.voices.load(0), 4000);
  if (params.has('debug') || QUICK) window.S5 = { get game() { return game; }, get screen() { return screen; }, get progress() { return progress.data; }, get trans() { return trans; }, view, hud, input, link, prefs, sound, launch, startCoop, T, FEEL, MOMENTS };
}
boot();
