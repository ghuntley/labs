// Boot, screens, flow between scenes and the main loop.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { CHAPTERS, SCENES, MODE_NAMES, partName, NOTES, chapter, sceneById, blank, validSave, isDone, countDone, chapterScenes, chapterDone, resumeAt, record, recordCross, describe, moveTo, validMark } from './campaign.js';
import { Game, NO_INPUT } from './sim.js';
import { CROSSING, ROAD } from './journey.js';
import { Bot } from './bot.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { NET, EV, BOARDS } from './net.js';
import { Sound } from './audio.js';
import { Hud, verbs } from './hud.js';
import { peerLook } from './cast.js';
import { clamp, dist2 } from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through each scene for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'red-rising.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && !matchMedia('(any-pointer: fine)').matches);
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.6, sfx: 0.8, muted: false, subs: true, auto: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, sens: 1,
  difficulty: 'normal', hints: true, toggle: false, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.difficulty]) prefs.difficulty = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// The scene in progress is bookmarked on this device; the scene itself is kept with the saved record.
const MARK = 'red-rising.mark-v1';
const KEEPS = !AUTO || params.has('keep');
let mark = TRAILER || !KEEPS ? null : store.get(MARK), markT = 0;
if (!validMark(mark)) mark = null;
function keepMark(b) { mark = b; store.set(MARK, b); document.body.dataset.mark = b ? `${b.id}:${b.top}` : ''; }
function autosave() {
  if (!KEEPS || !game || !cur || cur.cross || result?.won || game.loading) return;
  const b = game.bookmark();
  if (b) keepMark({ ...b, i: cur.i, id: cur.id, base: progress.data.at, pct: Math.round(game.progress * 100) });
}
const markFor = i => (mark && mark.i === i ? mark : null);
const here = () => (mark && (mark.base === progress.data.at || mark.i === progress.data.at) ? mark.i : resumeAt(progress.data));

let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link;
let game = null, cur = null, demo = null, bot = null, screen = 'loading', journalAll = false;
let acc = 0, last = 0, runId = 0, endT = -1, result = null, chain = Promise.resolve(), shareCd = 0, netT = 0, pick = 0, insight = 0, goto = null, tally = null, joined = false;
const perf = { t: 0, n: 0, good: 0, slow: 0, cap: null };

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.15); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.8)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 460); }
}
// One world is built at a time.
function build(g, id) {
  const job = chain.then(() => (id === runId ? view.load(g) : false));
  chain = job.catch(() => {});
  return job;
}

const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) { hud.clear(); document.body.dataset.mode = ''; }
  input.enabled = name === 'play'; input.clear(); game?.clearInput();
  syncInput();
  if (name !== 'play') sound.update(null, [], 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function inputMode(g) {
  if (!g) return '';
  if (result) return 'menu';
  const k = g.kind;
  return g.linger ? 'talk' : k === 'explore' ? 'walk' : ROAD.has(k) ? 'road' : k;
}
function syncInput() {
  const t = input.device === 'touch', g = game, m = inputMode(g);
  if (m !== input.mode) { input.mode = m; input.clear(); }
  document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && !!g && ['walk', 'road', 'sneak', 'fight'].includes(m);
  if ($('touch').hidden === on) $('touch').hidden = !on;
  if (!on) return;
  const L = verbs(g);
  for (const b of $('pads').children) { const l = L[b.dataset.act]; if (b.hidden !== !l) b.hidden = !l; if (l && b.firstChild.textContent !== l) b.firstChild.textContent = l; if (b.dataset.act === 'alt') b.classList.toggle('latched', m === 'sneak' && input.toggle); }
}

// ---------------------------------------------------------------- title and chapters
async function startDemo() {
  const id = runId;
  const g = new Game({ title: 'Title', set: 'siege', mood: 'golden', cast: [], steps: [{ t: 'play', k: 'run', by: 'ride', course: 'coop', coop: 1, barks: [] }] }, { ch: 40 });
  g.god = true; g.step(1 / 60);
  const m = g.mode, K = m.K, gone = new Set(K.obs.map(b => b.x + ',' + b.z));
  g.L.items = g.L.items.filter(i => !gone.has(i.x + ',' + i.z)); K.obs = [];
  m.C = { ...m.C, hazard: null }; m.pace *= 0.75; m.started = true; m.gates = []; m.items = [];
  // the pack rides in a wedge behind Darrow, clear of the camera
  m.guides.forEach((a, i) => { a.lead = [-3.5, -6, -9][i]; a.lo = [-3, 2.5, -6][i]; });
  m.join(60); m.off = 0; m.place(); g.events.length = 0;
  try { if (!await build(g, id) || id !== runId) return; } catch (e) { console.warn(e); return; }
  demo = g; demo.bot = new Bot(g, { calm: true }); view.noMarks = true; view.fade = 1; view.peers = [];
  view.cine = (v, g) => {
    const p = g.p, a = 2.45 + Math.sin(v.time * 0.07) * 0.3, V = v.camPos.constructor, wide = v.w > v.h, d = wide ? 8.5 : 10;
    const pos = new V(p.x + Math.sin(a) * d, p.y + 1.6, p.z + Math.cos(a) * d); pos.y = Math.max(pos.y, g.L.height(pos.x, pos.z) + 1.2);
    const look = new V(p.x, p.y + (wide ? 1.9 : v.h < 720 ? -4 : -3.2), p.z);
    const focus = pos.distanceTo(look);
    if (wide) { const r = look.clone().sub(pos).cross(new V(0, 1, 0)).normalize(); look.addScaledVector(r, v.h <= 520 ? -4.5 : -2.8); }
    return { pos, look, fov: wide ? 48 : 62, dof: 0.3, focus };
  };
}
function drop() { autosave(); runId++; link.leave(); sound.hush(); game = null; cur = null; result = null; endT = -1; goto = null; }
function toTitle() {
  drop(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
function refresh() {
  const d = progress.data, n = countDone(d), s = SCENES[here()], b = markFor(s.i), on = n > 0 || !!b || d.at > 0;
  $('playlabel').textContent = on ? 'Continue' : 'Begin';
  $('playsub').textContent = `${s.ch.n}. ${s.ch.title}${on ? ' · ' + s.title : ''}${b?.pct > 0 ? ` · ${b.pct}%` : ''}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, ${SCENES.length} scenes`;
  $('crosssub').textContent = d.cross ? `Best ${fmt(d.cross)} · storm the walls together again` : 'Charge and storm a castle with other players';
  $('record').textContent = n ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = n;
  if (screen === 'select') buildSelect();
}
function openSelect(ci = SCENES[here()].ci) {
  if (game || cur) { drop(); progress.menu(); }
  pick = ci; show('select'); buildSelect(); sound.score('theme');
  $('chaplist').children[ci]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  focus('back');
  if (!demo) startDemo();
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist'), top = cl.scrollTop, left = cl.scrollLeft; cl.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${SCENES.length} scenes`;
  CHAPTERS.forEach((c, i) => {
    const li = el('li'), b = el('button'), t = el('b'); li.dataset.kind = c.part; b.dataset.ch = c.n; b.setAttribute('aria-current', String(i === pick));
    t.append(el('i', '', String(c.n)), c.title);
    b.append(t, el('small', '', partName(c)), el('em', '', `${chapterDone(d, i)}/${c.scenes.length}`));
    b.onclick = () => { pick = i; sound.play('click'); buildSelect(); $('scenelist').scrollTop = 0; };
    li.append(b); cl.append(li);
  });
  cl.scrollTop = top; cl.scrollLeft = left;
  const c = CHAPTERS[pick], list = chapterScenes(pick);
  $('chapkicker').textContent = `Chapter ${c.n} · ${partName(c)}`; $('chaptitle').textContent = c.title; $('chapwho').textContent = c.about;
  const marked = list.find(s => markFor(s.i)), nextS = marked || list.find(s => !isDone(d, s.i)) || list[0];
  $('chapgo').textContent = nextS.si || marked ? 'Continue chapter' : 'Play chapter'; $('chapgo').onclick = () => { sound.play('click'); launch(nextS.i, true); };
  $('scenelist').replaceChildren(...list.map(s => {
    const li = el('li', (isDone(d, s.i) ? 'done ' : '') + (s.i === here() && (countDone(d) || mark) ? 'here' : '')), b = el('button'); b.dataset.scene = s.id;
    b.append(el('b', '', s.title), el('em', '', markFor(s.i) ? `Resume · ${mark.pct || 0}%` : (isDone(d, s.i) ? '✓ ' : '') + (MODE_NAMES[s.kind] || '')));
    b.onclick = () => { sound.play('click'); launch(s.i, true); };
    li.append(b); return li;
  }));
}

// ---------------------------------------------------------------- flow
const CROSS = { i: NET.crossing, ci: -1, si: 0, id: 'cross', title: CROSSING.title, ch: { n: 40, title: 'The walls of Jupiter', notes: [] }, cross: true };
async function launch(i, resumed = false) {
  const s = i === NET.crossing ? CROSS : SCENES[clamp(i, 0, SCENES.length - 1)], id = ++runId;
  const from = resumed && !s.cross ? markFor(s.i) : null; let back = false;
  const same = cur && cur.ci === s.ci && !s.cross;
  game = null; demo = null; result = null; endT = -1; goto = null; joined = false; sound.hush();
  if (!same || !tally) { tally = { score: 0, stats: {}, notes: [] }; if (!same) insight = 0; }
  cur = s;
  const note = s.ch.notes[(s.si * 3) % Math.max(1, s.ch.notes.length)];
  loading(true, s.cross ? 'Live with the pack' : `Chapter ${s.ch.n} · ${s.ch.title}`, s.title, s.cross ? 'Ride together to go faster. Every defender a packmate fells falls for you too.' : note ? `${note[1]}. ${note[2].split('. ')[0].replace(/\.$/, '')}.` : '');
  show('loading');
  let g;
  try {
    let sc = CROSSING;
    if (!s.cross) {
      const vox = QUICK ? null : sound.voices.load(s.ch.f);
      sc = (await chapter(s.ci)).scenes[s.si];
      if (vox) await Promise.race([vox, new Promise(r => setTimeout(r, 4000))]);
    }
    if (id !== runId) return;
    g = new Game(sc, { ch: s.ch.n, difficulty: prefs.difficulty, quick: QUICK ? 4 : 1, manual: true, insight, auto: prefs.auto,
      dur: l => (sound.voiced ? sound.voices.dur(l.id) : 0), hold: l => sound.speaking(l.id) && g.talk.t < g.talk.dur + 4 });
    if (QUICK) g.god = true;
    if (from) {
      try { back = g.restore(from); } catch (e) { console.warn(e); }
      if (!back) { g = new Game(sc, g.o); if (QUICK) g.god = true; }
    }
    if (!await build(g, id) || id !== runId) return;
  } catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  game = g; bot = AUTO ? new Bot(g, { talkS: QUICK ? 0.02 : 2.5 }) : null; acc = 0;
  view.cine = null; view.noMarks = false; view.fade = 1; view.autoYaw = null; view.peers = [];
  hud.reset(g, s.cross ? 'The walls of Jupiter' : `${s.ch.n} · ${s.ch.title}`, s.title);
  if (KEEPS) {
    progress.start(s.cross ? BOARDS.cross : BOARDS.scene);
    if (!s.cross) { progress.checkpoint(moveTo(progress.data, s.i)); keepMark({ ...(back ? from : { top: 0, log: [] }), i: s.i, id: s.id, base: progress.data.at }); markT = 2; }
  }
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1); document.body.dataset.scene = s.id;
  show('play'); loading(false);
  if (back) hud.banner('Resuming', s.title, 'Your progress is saved as you play', 2.2);
  else if (s.cross) hud.banner('Live with the pack', s.title, 'Ride together. Fight together.', 3);
  else if (s.si === 0) hud.banner(`Chapter ${s.ch.n}`, s.ch.title, partName(s.ch), QUICK ? 0.5 : 3.5);
  else hud.banner(s.ch.title, s.title, '', QUICK ? 0.3 : 2.2);
  sound.score(g.scene.music || 'theme');
  if (prefs.live) link.attach(g, s.i); else link.leave();
  if (s.cross && link.live) catchUp();
  netLabel(true);
  last = performance.now();
  const nx = SCENES[s.i + 1];
  if (nx && !QUICK && !s.cross) setTimeout(() => { if (id === runId) chapter(nx.ci).then(c => view.preload(new Game(c.scenes[nx.si], { ch: nx.ch.n }))).catch(() => {}); }, 5000);
}

function pause() {
  if (screen !== 'play' || !game) return;
  const others = [...link.peers.values()].filter(p => p.scene !== cur.i && (SCENES[p.scene] || p.scene === NET.crossing));
  autosave(); link.leave(); sound.hush();
  $('pausekicker').textContent = cur.cross ? cur.title : `${cur.ch.title} · ${cur.title}`;
  $('pausenote').textContent = (game.goal || cur.ch.about || '') + (cur.cross || !KEEPS ? '' : ' Your place is saved automatically.');
  $('follow').replaceChildren(...others.slice(0, 3).map(p => { const b = el('button', '', `Join ${p.name}: ${placeName(p.scene)}`); b.onclick = () => launch(p.scene); return b; }));
  $('skipscene').hidden = !!cur.cross; $('skipscene').disabled = !!result?.won;
  show('paused'); focus('resume');
}
const placeName = i => (i === NET.crossing ? CROSS.title : SCENES[i]?.title || '');
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0;
  if (prefs.live) link.attach(game, cur.i);
  if (game.talk && game.talk.t < game.talk.dur) { game.talk.t = 0; sound.speak(game.talk.l); }
  else if (game.bark && !game.talk && game.barkT > 1) { game.barkT = game.dur(game.bark); if (game.linger) game.wait = Math.min(game.barkT, T.lingerMaxS); sound.speak(game.bark); }
  if (result) focus('rgo');
}
function skip() { const i = cur.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }

function finish() {
  const g = game, s = cur, d = progress.data;
  endT = 0; insight = g.insight;
  const ranked = prefs.difficulty !== 'story' && g.score > 0 ? g.score : null;
  if (s.cross) {
    const bonus = Math.max(0, Math.round(3000 - g.t * 10)); g.add(bonus);
    if (KEEPS) progress.finish(AUTO ? null : ranked && g.score, recordCross(d, g.score));
    result = { won: true, score: g.score, stats: g.stats, notes: [] };
  } else {
    if (KEEPS) { progress.finish(AUTO ? null : ranked, record(d, s.i, g.score, g.stats)); keepMark(null); }
    tally.score += g.score; tally.notes.push(...g.notes); for (const k in g.stats) tally.stats[k] = (tally.stats[k] || 0) + g.stats[k];
    const nx = SCENES[s.i + 1];
    result = { won: true, ...tally, quiet: !!nx && nx.ci === s.ci };
  }
  link.bump('c');
  syncInput();
}
function showResult() {
  const g = game, s = cur, r = result, nx = SCENES[s.i + 1];
  $('result').classList.toggle('lost', !r.won);
  $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score || 0;
  $('rkicker').textContent = !r.won ? 'Rise again' : s.cross ? 'The walls are taken' : `Chapter ${s.ch.n} complete`;
  $('rtitle').textContent = r.won ? (s.cross ? 'Victory' : s.ch.title) : g.failed;
  const st = r.stats || {};
  const rows = [['Well-judged words', st.good], ['Perfect timing', st.perfect], ['Sights seen', st.spots], ['Supplies found', st.picks], ['Clean lines', st.gates], ['Foes overcome', st.foes], ['Codex entries', st.notes]].filter(x => x[1]);
  $('rstats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rnotes').replaceChildren(...(r.notes || []).map(id => NOTES.get(id)).filter(Boolean).map(entry));
  $('rnext').textContent = !r.won ? (g.fails > 1 ? 'Each attempt comes a little easier.' : 'Try again from the last checkpoint, or pass this by.') : s.cross ? 'The garrison has broken.' : nx ? `Next: ${nx.ch.title}` : 'The Institute is behind you.';
  $('rgo').textContent = !r.won ? 'Try again' : s.cross ? 'Ride again' : 'Continue';
  $('ralt').hidden = r.won || !!s.cross; $('rquit').textContent = s.cross ? 'Main menu' : 'Chapters';
  $('rscore').textContent = '0'; r.t = 0; r.shown = true;
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clear();
  syncInput(); focus('rgo');
}
function onward() {
  if (!result?.shown || !game) return;
  if (!result.won) { closeResult(); game.retry(); return; }
  if (cur.cross) { launch(NET.crossing); return; }
  const i = cur.i; if (i + 1 < SCENES.length) launch(i + 1); else ending();
}
function closeResult() { result = null; endT = -1; hud.vis('result', false); hud.cls('hud', 'over', false); syncInput(); }
function ending() {
  drop(); progress.menu();
  const d = progress.data;
  $('estats').replaceChildren(...[['Scenes completed', `${countDone(d)} / ${SCENES.length}`], ['Total score', fmt(d.total)], ['Best scene', fmt(d.best)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); sound.score('theme'); focus('ehome'); startDemo();
}

// ---------------------------------------------------------------- multiplayer
function share() {
  if (!game || screen !== 'play') return;
  const w = link.world;
  if (w?.sally.live && !w.sally.by.includes(link.seat) && link.n.o !== w.sally.n) { if (link.answer()) { hud.feed('You answer the call'); sound.play('howl', 0.6); } return; }
  if (!link.live || !link.peers.size) return;
  if (shareCd > 0) { sound.play('deny'); return; }
  if (link.bump('k')) { shareCd = T.rallyCooldownS; hud.feed('You howl to rally the pack'); sound.play('howl', 0.7); game.add(50); view.handle(game, { type: 'sfx', n: 'howl' }); }
}
// Late arrivals at the siege join whoever is furthest along.
function catchUp() {
  if (joined || !game || !cur?.cross || !game.mode) return;
  const all = link.inScene; if (!all.length) return;
  joined = true;
  const m = game.mode;
  if (!ROAD.has(m.k)) return;
  if (all.some(p => p.h === 0) && m.t < 20) { game.forgo(); hud.feed('You join the pack at the walls'); return; }
  const here = link.here; if (!here.length) return;
  const lead = here.reduce((a, b) => (b.z < a.z ? b : a));
  if (-lead.z - m.d > 40 && m.t < 20) { m.beside(lead.x, lead.z); view.snap = true; view.fade = 1; hud.feed('You catch up with the pack'); }
  else if (!m.started && here.some(p => dist2(p, game.p) < 2.5)) { m.beside(lead.x, lead.z); view.snap = true; }
}
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live');
  hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w, here = on ? link.here : [];
  // In the story, others walk beside you only while you are free to move.
  hud.vis('party', on); hud.cls('hud', 'grouped', on); view.peers = cur.cross || (!game.p.hidden && !game.talk && !game.choice && !game.cam && !['rite', 'drill'].includes(game.mode?.k) && game.kind !== 'wait') ? here : [];
  game.humans = here.length; game.company = here.some(p => dist2(p, game.p) < T.companyM);
  if (cur.cross && on) catchUp();
  if (!on) return;
  hud.bar('hearthbar', w.morale / NET.goal);
  hud.vis('cache', cur.cross); if (cur.cross) hud.text('cache', `${w.felled} felled`);
  const key = [...link.peers.values()].map(p => p.id + ':' + p.scene + ':' + Math.round(p.g * 10)).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].map(p => { const li = el('li', p.scene === cur.i ? 'here' : ''); li.style.setProperty('--c', peerLook(p.id).sign); li.append(el('span', '', p.name), el('span', '', p.scene === cur.i ? `here · ${Math.round(p.g * 100)}%` : placeName(p.scene))); return li; }));
  }
  const sally = w.sally.live, answered = sally && (w.sally.by.includes(link.seat) || link.n.o === w.sally.n);
  hud.cls('share', 'storm', sally && !answered);
  const k = input.device === 'keys' ? ` (${keyName(prefs.keys.share[0])})` : '';
  hud.text('share', sally ? (answered ? `Holding ${w.sally.by.length}/${w.sally.need}` : `Hold the line${k}`) : shareCd > 0 ? `Howl in ${Math.ceil(shareCd)}` : `Rally howl${k}`);
  $('share').disabled = sally ? answered : shareCd > 0;
}
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} joins the pack`),
  part: p => hud.feed(`${p.name} has left`),
  move: p => { if (cur && p.scene === cur.i) hud.feed(`${p.name} is at your side`); },
  howl: p => { if (!game) return; game.aid(T.rallyHeal); sound.play('howl', 0.5); hud.feed(`${p?.name || 'A packmate'} howls. You rally.`); },
  felled: (p, n) => { const m = game?.mode; if (cur?.cross && m?.k === 'fight' && p?.scene === cur.i) { m.credit(n); hud.feed(`${p.name} fells a defender`); } },
  rise: () => { if (!game) return; game.aid(100); game.add(200); sound.play('howl'); hud.banner('Morale at its peak', 'The pack rises', 'Everyone is restored', 2.5); },
  sally: o => { hud.banner('Counterattack', 'Hold the line together', `${o.need} must answer`, 2.5); sound.play('horn', 0.6); },
  sallyEnd: held => { if (!game) return; if (held) { game.aid(T.rallyHeal); game.add(150, 'Line held'); } else { hud.feed('The line gives way'); const m = game.mode; if (m?.hp > 20 && !m.over) m.hp -= 10; view.shake(0.3); } },
  event: (k, p) => { if (!game || p.scene !== cur.i) return; if (k === EV.fell) hud.feed(`${p.name} is down`); else if (k === EV.fury) { view.fx.wave(view.camPos.clone().set(p.x, p.y + 0.2, p.z), 0xff3020, 10, 0.6); } },
};

function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(g, e);
    switch (e.type) {
      case 'line': sound.speak(e.l); hud.line(g, e.l, sound.voiced && sound.voices.dur(e.l.id) > 0); break;
      case 'hush': sound.hush(); break;
      case 'bark': sound.speak(e.l); e.voiced = sound.voiced && sound.voices.dur(e.l.id) > 0; break;
      case 'choice': hud.choose(g); if (!coarse && input.device !== 'keys') $('choices').querySelector('button')?.focus(); break;
      case 'insight': if (g.choice) hud.choose(g); break;
      case 'note': { const n = NOTES.get(e.id); if (n) hud.toast(n.title); break; }
      case 'layout': {
        const id = runId; view.fade = 1;
        build(g, id).then(ok => { if (ok && id === runId) { view.fade = 1; view.peers = []; g.loaded(); } }).catch(err => { console.warn(err); if (id === runId) fail('This place failed to load. Check your connection and try again.'); });
        break;
      }
      case 'right': case 'visit': case 'gate': case 'task': case 'rite': case 'pick': case 'perfect': link.deed(1); break;
      case 'kill': if (!e.ally) { if (cur.cross) link.bump('f'); else link.deed(1); input.rumble(0.6, 100); } break;
      case 'heave': if (e.perfect) link.deed(1); break;
      case 'fury': link.emit(EV.fury); input.rumble(0.9, 250); break;
      case 'hurt': input.rumble(0.7, 120); break;
      case 'hit': input.rumble(0.3, 40); break;
      case 'play': if (e.m.k === 'fight' && !e.m.s.lose && e.m.arm !== 'fists') sound.score('war'); else if (e.m.s.chase) sound.score('war'); break;
      case 'cleared': if (e.k !== 'rite' && !cur.cross) sound.score(g.scene.music || 'theme'); break;
      case 'done': finish(); break;
      case 'fail': result = { won: false }; endT = 0; link.emit(EV.fell); break;
    }
    hud.handle(g, e, input.device);
  }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, R = view.R; perf.t = perf.n = 0;
  let d = R.dyn;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps < 24 && d <= 0.6 && raw < 0.5 && ++perf.slow > 2 && LEVELS.indexOf(R.level) > 1) {
    // still struggling at the lowest resolution: drop a level for this visit
    perf.slow = 0; perf.cap = LEVELS[LEVELS.indexOf(R.level) - 1]; view.setQuality(perf.cap); $('scene').dataset.quality = perf.cap; return;
  }
  else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (fps >= 24) perf.slow = 0;
  if (d !== R.dyn) { R.dyn = d; R.resize(view.w, view.h, devicePixelRatio); }
}
function readInput(g, h) {
  if (bot) { const inp = bot.think(h); view.autoYaw = !g.mode && g.p.speed > 1 ? g.p.yaw : null; return inp; }
  if (g.talk || g.choice || result) return NO_INPUT;
  const inp = input.read(view.yaw);
  if (goto) {
    // walking to a tapped marker
    if (inp.mx || inp.mz || g.kind !== 'explore' || goto.sp.done) goto = null;
    else if (goto.b.toward(inp, goto.sp, h, 1.8)) { const sp = goto.sp; goto = null; g.visit(sp); return NO_INPUT; }
  }
  view.autoYaw = goto && g.p.speed > 1 ? g.p.yaw : null;
  return inp;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.2);
  input.pollPad(dt);
  if (demo && (screen === 'title' || screen === 'ending' || screen === 'select')) {
    const inp = demo.bot.think(dt); inp.mz = 0; inp.mx = clamp(-demo.mode.off * 0.5, -1, 1);
    demo.step(dt, inp); demo.events.length = 0; demo.mode.hp = 100;
    if (demo.mode.progress > 0.85) { demo.mode.join(60); demo.mode.off = 0; demo.mode.place(); view.snap = true; view.fade = 1; }
    view.fade = Math.max(0, view.fade - dt * 0.8); view.render(demo, dt); adapt(raw);
    return;
  }
  if (screen !== 'play' || !game) return;
  const g = game, h = 1 / T.stepHz;
  const [lx, ly] = input.takeLook(dt); if (!g.talk) view.look(lx, ly);
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  const speed = QUICK ? 6 : 1;
  acc += (QUICK ? Math.min(raw, 0.25) : dt) * speed;
  let n = 0; const maxN = T.maxCatchUpSteps * (QUICK ? 10 : 1);
  while (acc >= h - 1e-6 && n++ < maxN) {
    if (g.bark && !QUICK && g.barkT < 0.1 && sound.speaking(g.bark.id)) g.barkT = 0.1;
    g.step(h, readInput(g, h)); acc -= h;
    if (g.loading) { acc = 0; break; }
  }
  if (n >= maxN) acc = 0;
  shareCd = Math.max(0, shareCd - dt);
  if ((markT -= dt) <= 0) { markT = T.autosaveS; autosave(); }
  link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  const evs = g.events.splice(0);
  onEvents(g, evs); sound.update(g, evs, dt, view.st.look);
  syncInput();
  if (result) {
    endT += dt;
    if (result.quiet) { view.fade = Math.min(1, endT / (QUICK ? 0.05 : 0.7)); if (view.fade >= 1) { const i = cur.i; view.render(g, 0); launch(i + 1); return; } }
    else {
      if (!result.shown && endT > (QUICK ? 0.2 : result.won ? 1 : T.retryS)) showResult();
      if (result.shown && result.won) { result.t += dt; const k = Math.min(1, result.t / 1); $('rscore').textContent = fmt(result.score * (1 - (1 - k) ** 3)); }
    }
  }
  if (!result?.quiet) view.fade = Math.max(0, view.fade - dt * 1.8);
  view.render(g, dt);
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- codex
function entry(n) { const e = el('div', 'entry'); e.append(el('b', '', n.title), el('p', '', n.x)); return e; }
async function openJournal() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = i; sel.append(o); });
  sel.value = cur && !cur.cross ? cur.ci : screen === 'select' ? pick : SCENES[resumeAt(progress.data)].ci;
  $('dlg-journal').showModal(); await fillJournal(); $('jbody').scrollTop = 0;
}
async function fillJournal() {
  const ci = +$('jchap').value, body = $('jbody'), d = progress.data, list = chapterScenes(ci);
  let notes = []; try { notes = (await chapter(ci)).notes; } catch { notes = CHAPTERS[ci].notes.map(([id, title, x]) => ({ id, title, x, sc: 0 })); }
  if (+$('jchap').value !== ci) return;
  body.textContent = ''; let hidden = 0, at = -1;
  for (const n of notes) {
    const s = list[n.sc], open = journalAll || isDone(d, s.i) || (game && cur === s && game.notes.includes(n.id));
    if (!open) { hidden++; continue; }
    if (n.sc !== at) { at = n.sc; body.append(el('h3', '', s.title)); }
    body.append(entry(n));
  }
  if (!notes.length) body.append(el('p', 'note', 'No codex entries for this chapter.'));
  else if (hidden) {
    body.append(el('p', 'note', `${hidden} more ${hidden === 1 ? 'entry waits' : 'entries wait'} further along this chapter.`));
    const b = el('button', '', 'Reveal every entry'); b.onclick = () => { journalAll = true; fillJournal(); }; body.append(b);
  }
}

// ---------------------------------------------------------------- settings and help
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  FEEL.slowMo = prefs.motion > 0.2;
  document.documentElement.style.setProperty('--ts', prefs.text);
  $('autobtn').setAttribute('aria-pressed', String(prefs.auto));
  if (game) game.auto = prefs.auto;
  sound.apply();
  const q = wantQuality() || perf.cap || view.R.auto;
  if (q !== view.R.level) { view.setQuality(q); $('scene').dataset.quality = q; }
}
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { set(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => set(k, s.value); };
  o.append(el('h3', '', 'Voices and sound'));
  range('voice', 'Voice volume'); toggle('subs', 'Subtitles'); toggle('auto', 'Advance dialogue automatically');
  range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty (from the next scene)', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  toggle('hints', 'Show hints'); toggle('toggle', 'Toggle crouching'); range('text', 'Text size', 0.85, 1.4);
  o.append(el('h3', '', 'Picture'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l === 'min' ? 'Minimal' : l[0].toUpperCase() + l.slice(1)]));
  o.append(el('h3', '', 'Comfort'));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); toggle('rumble', 'Vibration');
  range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) {
      const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / ')));
      b.onclick = () => { b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; };
    }
    const r = row('Restore default keys', el('button', '', 'Reset')); r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' '), 'Left thumb', 'Left stick'], ['Look', `Drag, ${k('lookL')} ${k('lookR')}`, 'Drag right side', 'Right stick'],
    ['Interact, heavy blow, lure', k('use'), 'Tap prompt or top button', 'X'], ['Strike, jump, hold', `${k('act')} / click`, 'Large button', 'A'], ['Dodge, sprint, crouch, hurry', `${k('alt')} / right click`, 'Side button', 'B'],
    ['Continue dialogue', 'Space / Enter / click', 'Tap', 'A'], ['Skip dialogue', 'X', 'Skip', 'Y'], ['Choose an answer', '1 2 3', 'Tap', 'D-pad, A'], ['Read them', 'I', 'Read them', 'Y'],
    ['Rally howl', k('share'), 'Rally howl', 'Y'], ['Codex', k('journal'), 'Book icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() { if (screen !== 'play' || !game) return; if (game.cut()) return; if (game.talk && game.talk.t > 0.25) game.advance(); }
function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    const root = screen === 'play' ? (result ? $('result') : $('talk')) : $(screen === 'paused' ? 'pausemenu' : screen); if (!root) return;
    const bs = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[(at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[at < 0 ? 0 : (at + 1) % bs.length]?.focus();
    else if (i === 0) { if (at < 0 && game?.choice) bs[0]?.focus(); else (bs[at] || bs[0])?.click(); } else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play' || !game) return;
  if (a === 'pause') pause();
  else if (a === 'journal') { pause(); openJournal(); }
  else if (a === 'share') share();
  else if (a === 'next') { if (game.choice) $('choices').querySelector('button')?.focus(); else next(); }
  else if (a === 'skip') game.skipTalk();
  else if (a === 'pick' && game.choice?.opts[i]) game.choose(game.choice.opts[i].i);
  else if (a === 'insight' && game.choice?.k === 'parley') game.parley.useInsight();
  else if (a === 'tap' && game.kind === 'explore') {
    const sp = hud.pick(i.x, i.y);
    if (sp) goto = { sp, b: new Bot(game) }; else if (game.near) game.visit(game.near);
  }
}

function bindRite() {
  const r = $('rite'), cv = $('ritecv'), push = $('ritepush'); let pid = null, hid = null;
  const at = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width * 300, y: (e.clientY - b.top) / b.height * 300 }; };
  const point = e => { const q = at(e); input.point = { x: clamp((q.x - 150) / 115, -1, 1), y: clamp((140 - q.y) / 105, -1, 1) }; };
  const steers = () => game?.mode?.kind === 'tune' || game?.mode?.k === 'drill';
  const hold = on => { if (on) { input.touch.held.add('act'); input.edge.add('act'); } else input.touch.held.delete('act'); };
  r.addEventListener('pointerdown', e => {
    const m = game?.mode; if (screen !== 'play' || (m?.k !== 'rite' && m?.k !== 'drill')) return;
    e.preventDefault(); if (e.pointerType === 'touch') input.setDevice('touch');
    if (e.composedPath().includes(push)) { hid = e.pointerId; try { push.setPointerCapture(hid); } catch { /* synthetic */ } push.classList.add('on'); hold(true); return; }
    pid = e.pointerId; try { r.setPointerCapture(pid); } catch { /* synthetic */ }
    if (m.kind === 'tune') point(e);
    else if (m.k === 'drill') { point(e); if (e.pointerType === 'mouse') hold(true); }
    else if (m.kind === 'weave') { const q = at(e), dx = q.x - 150, dy = q.y - 150; if (Math.hypot(dx, dy) > 25) input.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0; }
    else hold(true);
  });
  r.addEventListener('pointermove', e => { if (steers() && e.pointerId !== hid && (e.pointerId === pid || e.pointerType === 'mouse')) point(e); });
  const up = e => {
    if (e.pointerId === hid) { hid = null; push.classList.remove('on'); hold(false); return; }
    if (e.pointerId !== pid) return; pid = null; if (hid === null) hold(false); if (e.pointerType !== 'mouse') input.point = null;
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) r.addEventListener(t, up);
  r.addEventListener('pointerleave', () => { if (pid === null) input.point = null; });
  addEventListener('keydown', e => { if ((input.mode === 'rite' || input.mode === 'drill') && input.actionFor(e.code) !== 'act') input.point = null; });
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', () => launch(here(), true));
  on('chapters', () => openSelect());
  on('cross', () => launch(NET.crossing));
  on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); });
  on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openJournal); }
  on('journalbtn', () => menu('journal')); on('toast', () => menu('journal')); on('ejournal', openJournal); on('ehome', toTitle);
  $('jchap').onchange = () => { fillJournal(); $('jbody').scrollTop = 0; };
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => launch(cur.i)); on('skipscene', skip);
  on('quit', toTitle); on('tochapters', () => openSelect(cur.cross ? undefined : cur.ci));
  on('rgo', onward); on('ralt', () => { if (game && result && !result.won) { closeResult(); game.forgo(); } }); on('rquit', () => (cur.cross ? toTitle() : openSelect(cur.ci)));
  $('share').onclick = () => { share(); $('share').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); game?.skipTalk(); };
  $('insight').onclick = e => { e.stopPropagation(); menu('insight'); };
  $('autobtn').onclick = e => { e.stopPropagation(); prefs.auto = !prefs.auto; savePrefs(); applyPrefs(); $('autobtn').blur(); };
  $('talk').onclick = e => { if (!e.composedPath().some(n => n.tagName === 'BUTTON')) next(); };
  $('prompt').onclick = () => { if (game?.near && screen === 'play') game.visit(game.near); };
  // in stealth the prompt can be held like the action button
  $('prompt').addEventListener('pointerdown', e => { if (game?.mode?.k === 'sneak' && screen === 'play') { e.preventDefault(); try { $('prompt').setPointerCapture(e.pointerId); } catch { /* synthetic */ } input.touch.held.add('act'); input.edge.add('act'); } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('prompt').addEventListener(t, () => { if (game?.mode?.k === 'sneak') input.touch.held.delete('act'); });
  hud.onPick = i => { if (screen === 'play') game?.choose(i); };
  hud.onGo = sp => { if (screen === 'play' && game?.kind === 'explore') goto = { sp, b: new Bot(game) }; };
  bindRite();
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { autosave(); input.clear(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live && screen === 'play') link.attach(game, cur.i); } });
}
function resize() {
  const w = $('game').clientWidth || innerWidth, h = $('game').clientHeight || innerHeight;
  if (w === resize.w && h === resize.h) return; resize.w = w; resize.h = h;
  view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h);
}

async function boot() {
  $('loadbar').style.setProperty('--v', 0.4);
  try {
    const V = await import('./view.js');
    try { view = await V.createView($('scene'), wantQuality() || (TRAILER ? 'high' : undefined), { fixedStep: TRAILER }); }
    catch (e) { console.warn(e); return fail('This game needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    await V.ready();
    view.lean = !TRAILER && (coarse || navigator.maxTouchPoints > 1 || params.has('lean'));
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); link = new Link(net);
  view.voice = () => sound.level(); view.voiceClock = id => sound.clock(id);
  applyPrefs(); resize(); addEventListener('resize', resize);
  // rotating a phone can report the old size first
  addEventListener('orientationchange', () => setTimeout(resize, 300));
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('game'));
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('red-rising', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const q = params.get('scene'), direct = q === 'cross' ? CROSS : sceneById(q || '');
  if (direct) launch(direct.i); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [BOARDS.scene]: 'Best scene score', [BOARDS.cross]: 'Best siege' }, describe, apply: (d, reset) => { if (reset) keepMark(null); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.RR = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, launch, T, FEEL, SCENES, Bot };
}
boot();
