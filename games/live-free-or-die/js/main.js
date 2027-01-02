// Boot, screens, flow between scenes and the main loop.
import { T, DIFFICULTY } from './tuning.js';
import { CHAPTERS, PARTS, SCENES, IDS, sceneById, sceneOf, loadChapter, loadScene, linesOf, blank, validSave, isDone, countDone, chapterDone, resumeAt, record, award, recordFree, starsOf, allStars, describe, bookmark, started } from './campaign.js';
import { MISSIONS, FAMILY } from './sim/index.js';
import { IDLE } from './sim/base.js';
import { Story } from './story.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { MODE, FREE_BOARD, FREE, NET, EV, placeOf, css } from './net.js';
import { Sound, cuesFor, CAPTIONS } from './audio.js';
import { Hud, el, mouth, controlsFor, TIPS } from './hud.js';
import { nameOf } from './faces.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'live-free-or-die.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, auto: true, subs: true, captions: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invertFly: false,
  difficulty: 'normal', hints: true, toggleHold: false, text: 1, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.difficulty]) prefs.difficulty = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let view, hud, input, sound, link, sceneFor, Backdrop, barks = {};
let G = null, screen = 'loading', runId = 0, acc = 0, last = 0, holdT = 0, wait = false, shown = '', giveCd = 0, netT = 0, layT = 0, pick = 0, result = null, tally = null, deedAcc = 0, keptT = 0, journalAll = false, only = false;
const taught = new Set(), perf = { t: 0, n: 0, good: 0 };
const src = { pose: () => G?.m?.pose() || { x: 0, y: 0, z: 0, yaw: 0 }, get progress() { return G?.m ? G.m.progress : G ? (G.si + 1) / (G.scene.steps.length + 1) : 0; }, get beams() { return G?.m?.beams || 0; }, get firing() { return !!G?.m?.raiders?.some(e => e.beams); } };

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.15); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.8)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 460); }
}
const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clear();
  input.enabled = name === 'play'; input.clear(); sync();
  if (name !== 'play') sound.update(null, []);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function mode() {
  if (!G || screen !== 'play') return '';
  if (!$('result').hidden || !$('brief').hidden) return 'menu';
  if (G.mode === 'talk') return 'talk';
  return G.mode === 'play' && G.phase === 'go' && !wait ? 'play' : G.mode === 'play' && G.phase === 'outro' ? 'outro' : 'idle';
}
function sync() {
  const md = mode(), c = md === 'play' ? G.m.controls || null : null, t = input.device === 'touch';
  input.set(md, c); document.body.classList.toggle('touch', t);
  const fly = !!c?.fly, pads = t && !!c && !c.paint && (fly || c.hold2 || c.drag === true || (c.aim && !c.click && !!c.b));
  $('touch').hidden = !pads;
  if (!pads) return;
  $('stickzone').hidden = !fly; $('touch').classList.toggle('lifted', !fly);
  const set = (id, l) => { $(id).hidden = !l; if (l) $(id).firstChild.textContent = l; };
  set('t-a', c.aim ? '' : c.a); set('t-b', c.b); set('t-c', fly && c.a === 'Fire' ? 'Boost' : '');
}

// ---------------------------------------------------------------- title and chapters
function titleShot() { shown = 'title'; view.show(v => new Backdrop(v, 'title')).catch(e => console.warn(e)); layout(); }
function leave() { if (G) keep(); runId++; link.leave(); sound.say(null); G = null; result = null; wait = false; view.peers = []; }
function toTitle() { leave(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play'); if (shown !== 'title') titleShot(); layout(); }
function refresh() {
  const d = progress.data, s = SCENES[resumeAt(d)];
  $('playlabel').textContent = started(d) ? 'Continue' : 'Begin';
  $('playsub').textContent = `Chapter ${s.ch.n} · ${s.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters · ${allStars(d)}/${IDS.length * 3} ★`;
  $('freesub').textContent = d.free ? `Best worth ${fmt(d.free)}` : 'Build an orbital industry with other crews';
  $('record').textContent = started(d) ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = countDone(d);
  if (screen === 'select') buildSelect();
}
function openSelect(ci = SCENES[resumeAt(progress.data)].ci) {
  if (G) { leave(); progress.menu(); refresh(); }
  pick = ci; show('select'); buildSelect(); sound.score('theme');
  $('chaplist').children[ci]?.scrollIntoView({ block: 'nearest' }); focus('back');
}
function buildSelect() {
  const d = progress.data, cl = $('chaplist'), top = cl.scrollTop; cl.textContent = '';
  $('selcount').textContent = `${countDone(d)} / ${SCENES.length} scenes`;
  CHAPTERS.forEach((c, i) => {
    const li = el('li'), b = el('button'); b.dataset.ch = c.n; b.setAttribute('aria-current', String(i === pick));
    b.append(el('b', '', c.title), el('small', '', `Chapter ${c.n}`), el('em', '', `${chapterDone(d, c)}/${c.scenes.length}`));
    b.onclick = () => { pick = i; sound.play('click'); buildSelect(); }; li.append(b); cl.append(li);
  });
  cl.scrollTop = top;
  const c = CHAPTERS[pick];
  $('chapkicker').textContent = `${PARTS[c.part]} · Chapter ${c.n}`; $('chaptitle').textContent = c.title; $('chapwho').textContent = c.sub;
  $('scenelist').replaceChildren(...c.scenes.map(s => {
    const li = el('li', s.i === d.at && started(d) ? 'here' : ''), b = el('button'); b.dataset.scene = s.id;
    b.append(el('b', '', s.title), el('small', '', s.play.map(id => FAMILY[MISSIONS[id].kind]).join(' · ') || 'Story'), el('em', '', s.play.length ? s.play.map(id => stars(starsOf(d, id))).join('\n') : isDone(d, s.i) ? '✓' : '›'));
    b.onclick = () => { sound.play('click'); launch(s.i); }; li.append(b); return li;
  }));
}

// ---------------------------------------------------------------- flow
const voiced = () => !QUICK && !prefs.muted && prefs.voice > 0;
const heard = l => voiced() && !!sound.c && sound.voices.has(l);
function keep() { if (AUTO || only || !G || G.done || G.free || result?.chapter) return; const b = G.bookmark; progress.checkpoint(bookmark(progress.data, G.scene.i, b.step, b.line)); }
const opts = () => ({ difficulty: prefs.difficulty, auto: AUTO || prefs.auto, voiceLen: l => (voiced() ? sound.voices.len(l) : 0), barks, bot: AUTO, god: QUICK, talkS: QUICK ? 0.05 : undefined, flow: AUTO ? (QUICK ? 30 : 3) : 0 });

async function launch(i, from, mission) {
  const s = SCENES[clamp(i, 0, SCENES.length - 1)], id = ++runId, chained = !!G;
  G = null; result = null; sound.say(null); shown = ''; only = !!mission;
  if (!chained || !tally || tally.ci !== s.ci) tally = { ci: s.ci, score: 0, list: [] };
  loading(true, s.si === 0 ? PARTS[s.ch.part] : `Chapter ${s.ch.n} · ${s.ch.title}`, s.si === 0 ? s.ch.title : s.title, s.si === 0 ? s.ch.sub : '');
  show('loading');
  let g;
  try {
    const voices = QUICK ? null : Promise.all([sound.voices.use(s.ch.n), sound.voices.shared()]);
    const sc = await loadScene(s.i); if (id !== runId) return;
    g = new Story(sc, opts());
    if (voices) {
      const got = await Promise.race([voices, new Promise(r => setTimeout(() => r('late'), 6000))]);
      if (got === 'late') voices.then(() => { if (G === g && g.line) { g.dur = g.lineTime(g.line); if (g.lt < 2 && screen === 'play' && holdT <= 0) { g.lt = 0; sound.say(g.line); } } });
      if (id !== runId) return;
    }
    const at = mission ? sc.steps.findIndex(x => x.id === mission) : from?.at === s.i ? from.step : 0;
    g.start(Math.max(0, at), !mission && from?.at === s.i ? from.line : 0);
    await enter(g, id, `Chapter ${s.ch.n} · ${s.ch.title}`, s.title);
  } catch (e) { console.warn(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); return; }
  if (id !== runId) return;
  if (!AUTO) { progress.start(MODE); keep(); }
  if (g.mode === 'talk') { const first = s.si === 0 && !from?.step && !from?.line; hud.banner(first ? `Chapter ${s.ch.n}` : s.ch.title, first ? s.ch.title : s.title, first ? s.ch.sub : '', QUICK ? 0.3 : first ? 3.5 : 2.4); holdT = QUICK ? 0.2 : first ? 1.8 : 0.8; }
  const nx = SCENES[s.i + 1];
  if (nx && !QUICK) setTimeout(() => { if (id === runId && nx.ci !== s.ci) { loadChapter(nx.ch.n).catch(() => {}); sound.voices.load(nx.ch.n); } }, 10000);
}
async function launchFree() {
  const id = ++runId; G = null; result = null; sound.say(null); shown = ''; only = false; tally = { ci: -1, score: 0, list: [] };
  loading(true, 'Open Frontier', 'A shared system', 'Eight minutes to build the richest array you can.'); show('loading');
  // Everyone on the same day works the same rocks.
  const g = new Story({ id: 'free', i: 0, key: 'free', title: 'Open Frontier', set: 'system', music: 'build', ch: { n: 99, title: 'Open Frontier' }, steps: [{ k: 'play', id: 'free', title: 'Open Frontier', cues: {} }] }, { ...opts(), seed: 1 + (Math.floor(Date.now() / 864e5) % 1000) });
  g.free = true; if (!QUICK) sound.voices.shared();
  g.start();
  try { await enter(g, id, 'Free play', 'Open Frontier'); } catch (e) { console.warn(e); if (id === runId) fail('The frontier failed to load. Check your connection and try again.'); return; }
  if (id === runId && !AUTO) progress.start(FREE_BOARD);
}
async function enter(g, id, kicker, name) {
  G = g; acc = 0; holdT = 0; wait = false; keptT = 0; hud.clear(); syncAuto();
  hud.text('kicker', kicker); hud.text('scenename', name); hud.data('scene', g.scene.i); hud.data('state', 'play');
  const first = g.events.find(e => e.type === 'set' || e.type === 'mission');
  if (first) { await stage(first); g.events = g.events.filter(e => e !== first); }
  if (id !== runId) return;
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false); sound.score(g.music); attach(); netLabel(true);
  if (voiced()) sound.warm([g.line, ...g.upcoming(), ...(g.def?.cues?.start || [])].filter(Boolean));
  last = performance.now();
}
const place = () => (G.free ? FREE : placeOf(G.scene.i, G.m ? IDS.indexOf(G.m.id) : -1));
function attach() { if (G && prefs.live) link.attach(src, place()); else link.leave(); }

// Builds the backdrop or mission scene an event asks for.
function stage(e) {
  const g = G;
  if (e.type === 'set') {
    const key = g.scene.key + ':' + e.set; hud.cls('hud', 'playing', false); hud.cls('hud', 'flying', false); hud.flying = false; hud.vis('side', false); hud.resetMission();
    if (shown === key) return Promise.resolve();
    shown = key; return build(v => new Backdrop(v, e.set, { key: g.scene.key }), s => { for (const c of e.past || []) { s.ev[c] = -20; if (c === 'reveal' && s.bay) s.ev.light = -20; } });
  }
  const m = e.m; shown = 'm'; hud.resetMission(); hud.vis('talk', false); hud.cls('hud', 'playing', true); hud.flying = m.kind === 'fly'; hud.cls('hud', 'flying', hud.flying);
  hud.text('scenename', e.def.title); hud.text('kicker', `${FAMILY[m.kind]} · ${g.scene.ch.title}`); hud.unbanner();
  hud.panel(m, input.device); layout();
  return build(v => sceneFor(v, m), () => {
    if (g.phase === 'brief') brief();
    else if (g.phase === 'go') began();
  });
}
function build(make, then) {
  const id = runId; wait = true;
  return view.show(make).then(ok => { if (id !== runId || !ok) return; wait = false; layout(); then?.(view.scene); sync(); }, err => { if (id === runId) { wait = false; throw err; } });
}
function brief() {
  const m = G.m; hud.text('fkicker', FAMILY[m.kind]); hud.text('ftitle', G.def.title); hud.text('fgoal', m.def.goalText || m.def.goal);
  hud.text('ftip', m.def.tip || TIPS[m.kind] || ''); hud.text('fkeys', controlsFor(m, input.device, prefs.keys));
  $('fskip').hidden = !!G.free; card('brief'); focus('fgo');
}
function card(id) { hud.vis('brief', id === 'brief'); hud.vis('result', id === 'result'); hud.cls('hud', 'carded', !!id); if (id) hud.text('hint', ''); layout(); sync(); }
function began() {
  const m = G.m; card(null); attach();
  hud.hint(controlsFor(m, input.device, prefs.keys), taught.has(m.kind) ? 4 : 9); taught.add(m.kind);
  if (m.kind === 'fly' && !['battle', 'dread'].includes(G.music)) sound.score('flight');
  if (m.kind === 'command') sound.score('battle');
  if (voiced()) sound.warm(G.def.cues?.half || []);
  document.activeElement?.blur?.(); layout();
}

function pause() {
  if (screen !== 'play' || !G) return;
  const others = [...link.peers.values()].filter(p => p.place !== place());
  keep(); link.leave(); sound.pause();
  $('pausekicker').textContent = G.free ? 'Open Frontier' : `Chapter ${G.scene.ch.n} · ${G.scene.title}`;
  $('pausenote').textContent = G.m ? `${G.m.def.goalText || G.m.def.goal} ${G.m.def.tip || TIPS[G.m.kind] || ''}` : G.scene.ch.sub;
  $('qvoice').value = prefs.voice;
  const f = $('follow'); f.textContent = '';
  for (const p of others.slice(0, 3)) { const b = el('button', '', `Join ${p.name}: ${where(p.place)}`); b.onclick = () => follow(p.place); f.append(b); }
  $('skipscene').hidden = !!G.free; $('skipgame').hidden = !G.m || !!G.free || G.m.state === 'won';
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; sound.resume(); attach();
  if (!$('result').hidden) focus('rgo'); else if (!$('brief').hidden) focus('fgo'); else document.activeElement?.blur?.();
}
const where = p => (p === FREE ? 'Open Frontier' : p >= 128 ? `${FAMILY[MISSIONS[IDS[p - 128]]?.kind] || 'Mission'} · ${sceneOf(IDS[p - 128])?.title || ''}` : SCENES[p]?.title || '');
function follow(p) { if (p === FREE) launchFree(); else if (p >= 128) { const s = sceneOf(IDS[p - 128]); if (s) launch(s.i, null, IDS[p - 128]); } else launch(p); }
function skipScene() { const i = G.scene.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }
function proceed() {
  if (!G?.m) return;
  if (G.m.state === 'won') { tally.score += G.m.score; tally.list.push([G.def.title, stars(G.m.stars)]); }
  result = null; card(null); sound.say(null); sound.score(G.music);
  if (only) { const ci = G.scene.ci; G = null; openSelect(ci); titleShot(); return; }
  G.proceed();
}

function showResult(r) {
  result = r; const R = $('result');
  R.classList.toggle('lost', !r.won); R.dataset.won = r.won ? '1' : '0'; R.dataset.score = r.score || 0;
  hud.text('rkicker', r.kicker); hud.text('rtitle', r.title); hud.text('rstars', r.stars === undefined ? '' : stars(r.stars)); hud.text('rnext', r.next || ''); hud.text('rscore', '0');
  $('rscore').hidden = r.score === undefined;
  $('rstats').replaceChildren(...(r.rows || []).flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rgo').textContent = r.go || 'Continue'; $('ralt').hidden = !r.alt; $('ralt').textContent = r.alt || ''; $('rquit').textContent = G.free ? 'Main menu' : 'Chapters';
  r.t = 0; hud.data('state', r.won ? 'won' : 'lost'); card('result'); focus('rgo');
}
function missionOver(won) {
  const m = G.m, d = progress.data;
  if (won) {
    link.cleared();
    if (!AUTO) { if (G.free) progress.finish(m.score, recordFree(d, m.score)); else { progress.finish(prefs.difficulty !== 'story' ? m.score : null, award(d, m.id, m.stars, m.score)); progress.start(MODE); } }
    showResult({ won, kicker: `${FAMILY[m.kind]} · complete`, title: G.def.title, stars: m.stars, score: m.score, rows: m.summary().filter(([, v]) => v !== 0 && v !== '0%'), next: G.free ? (m.score > d.free ? 'A new personal best.' : `Personal best ${fmt(d.free)}`) : '', alt: 'Play again', go: G.free ? 'Done' : 'Continue' });
  } else showResult({ won, kicker: G.def.title, title: 'Setback', next: `${m.why} Each try is a little gentler, or you can pass this by.`, go: 'Try again', alt: 'Skip this' });
}
function sceneDone() {
  const s = G.scene, nx = SCENES[s.i + 1];
  if (!AUTO) progress.checkpoint(record(progress.data, s.i));
  if (nx && nx.ci === s.ci) { launch(nx.i); return; }
  hud.data('state', 'won');
  showResult({ won: true, chapter: true, kicker: `Chapter ${s.ch.n} complete`, title: s.ch.title, score: tally.score || undefined, rows: tally.list, next: nx ? `Next: ${nx.ch.title}. ${nx.ch.sub}` : 'The story is told.', go: nx ? 'Continue' : 'Finish' });
}
function onward() {
  if (!result || !G) return;
  if (result.chapter) { const i = G.scene.i; if (i + 1 < SCENES.length) launch(i + 1); else ending(); }
  else if (G.free) toTitle();
  else if (result.won) proceed(); else again();
}
function again() { if (G.free) return launchFree(); const won = G.m.state === 'won'; result = null; card(null); sound.say(null); if (won) G.tries = -1; G.retry(); }
function ending() {
  leave(); progress.menu(); refresh(); const d = progress.data;
  $('estats').replaceChildren(...[['Scenes completed', `${countDone(d)} / ${SCENES.length}`], ['Stars earned', `${allStars(d)} / ${IDS.length * 3}`], ['Total score', fmt(d.total)], ['Best mission', fmt(d.best)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); sound.score('triumph'); focus('ehome'); titleShot();
}

// ---------------------------------------------------------------- multiplayer
function give() {
  if (!G || screen !== 'play') return;
  const r = link.world?.raid;
  if (r?.live && !r.by.includes(link.seat) && link.n.o !== r.n) { if (link.answer()) { hud.feed('Your beams join the defence'); sound.play('lance', 0.4); } return; }
  if (!link.live || !link.peers.size) return;
  if (giveCd > 0) { sound.play('deny'); return; }
  if (link.give()) { giveCd = T.aidCooldownS; hud.feed('Supplies sent'); sound.play('aid', 0.6); }
}
function netLabel(force) {
  if (!G) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live'); hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  if ($('party').hidden === on) { hud.vis('party', on); layT = 0; }
  view.peers = on && G.m ? link.here : [];
  if (G.free && G.m) G.m.shared = on ? w : null;
  if (!on) return;
  hud.bar('workbar', w.work / NET.goal); hud.cls('party', 'glow', w.until > 0); hud.text('partylabel', w.built ? `Common works · ${w.built}` : 'Common work');
  const key = place() + '|' + [...link.peers.values()].map(p => p.id + ':' + p.place + ':' + Math.round(p.g * 10)).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].map(p => { const li = el('li'); li.style.setProperty('--c', css(p.rgb)); li.append(el('span', '', p.name), el('span', '', p.place === place() ? `here · ${Math.round(p.g * 100)}%` : where(p.place))); return li; }));
  }
  const r = w.raid, done = r.live && (r.by.includes(link.seat) || link.n.o === r.n), k = input.device === 'keys' ? ` (${keyName(prefs.keys.give[0])})` : '';
  hud.cls('give', 'omen', r.live && !done);
  hud.text('give', r.live ? (done ? `Defending ${r.by.length}/${r.need}` : `Lend beams${k}`) : giveCd > 0 ? `Supplies in ${Math.ceil(giveCd)}` : `Send supplies${k}`);
  $('give').disabled = r.live ? done : giveCd > 0;
}
const aid = k => { if (G?.m && G.phase === 'go') G.m.aid(k); };
const call = g => { if (G?.m && !G.cue) G.bark(g, true); };
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} enters the system`),
  part: p => hud.feed(`${p.name} has left`),
  move: p => { if (G && p.place === place()) hud.feed(`${p.name} is working beside you`); },
  aid: p => { aid(1); hud.feed(`${p?.name || 'Another crew'} sends supplies`); call('live.aid'); },
  built: () => { aid(1.5); hud.note('The common work is online. Every crew gets a boost.', 'gold'); view.handle({ type: 'shared' }); sound.play('fanfare'); call('live.built'); },
  raid: r => { hud.note(`Raiders in the shared system! ${r.need} crew${r.need > 1 ? 's' : ''} must lend beams.`, 'bad'); sound.play('alarm'); call('live.raid'); G?.m?.callRaid?.(r.n); },
  raidEnd: held => { if (held) { aid(1); hud.note('The raiders are driven off.', 'good'); call('live.held'); } else { hud.feed('The raiders slip through'); view.hurt(0.5); } },
  event: (k, p) => { if (G?.m && p.place === place() && G.phase === 'go') G.m.aidT = Math.max(G.m.aidT, 2); },
};

// ---------------------------------------------------------------- events
function onEvents(g, evs) {
  for (const e of evs) {
    if (G !== g) return;
    switch (e.type) {
      case 'set': case 'mission': if (result) { if (e.type === 'set' && G.results.length > tally.list.length) { const r = G.results[G.results.length - 1]; tally.score += r.score; tally.list.push([result.title, stars(r.stars)]); } result = null; card(null); } if (e.type === 'set') { hud.text('scenename', g.scene.title); hud.text('kicker', `Chapter ${g.scene.ch.n} · ${g.scene.ch.title}`); } stage(e).catch(err => { console.warn(err); fail('This scene failed to load. Check your connection and try again.'); }); if (e.type === 'set') attach(); break;
      case 'step': keep(); break;
      case 'line': hud.line(e.line, heard(e.line)); sound.say(e.line); if (voiced()) sound.warm(g.upcoming()); if (g.t - keptT > T.autosaveS) { keptT = g.t; keep(); } layT = 0; break;
      case 'ask': sound.say(null); hud.ask(e.ask); layT = 0; break;
      case 'chose': sound.play('click'); break;
      case 'hush': sound.say(null); hud.bark(null); if (g.mode !== 'talk') hud.vis('talk', false); break;
      case 'music': sound.score(e.n); break;
      case 'stage': view.scene?.cue(e.n); break;
      case 'go': if (!wait) began(); break;
      case 'speak': hud.bark(e.line, heard(e.line)); sound.say(e.line); if (voiced()) sound.warm(g.q.map(q => q.l)); break;
      case 'cueEnd': hud.bark(null); break;
      case 'note': hud.note(e.text, e.tone); break;
      case 'deny': hud.note(e.text, 'bad'); break;
      case 'deed': deedAcc += e.n; if (deedAcc >= 60) { deedAcc = 0; link.deed(1); link.emit(EV.deed); } if (e.text) hud.note(`${e.text} +${e.n}`, 'gold'); break;
      case 'given': link.deed(e.n); break;
      case 'hurt': input.rumble(0.7, 140); break;
      case 'impact': case 'knock': input.rumble(0.8, 200); break;
      case 'chop': input.rumble(0.4, 60); break;
      case 'kill': if (g.free && g.m.shared) link.answer(); if (e.big) input.rumble(0.6, 160); break;
      case 'controls': sync(); hud.hint(controlsFor(g.m, input.device, prefs.keys)); break;
      case 'over': missionOver(e.won); break;
      case 'done': sceneDone(); return;
    }
    view.handle(e);
    for (const [n] of cuesFor(e)) if (CAPTIONS[n] && (e.type === 'stage' || n !== 'warn')) hud.caption(CAPTIONS[n]);
  }
  if (evs.length) { sync(); hud.t = 0; }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, R = view.R; perf.t = perf.n = 0; let d = R.dyn;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; } else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== R.dyn) { R.dyn = d; R.resize(view.w, view.h, devicePixelRatio || 1); }
}
function layout() {
  let ins;
  if (!G) ins = view.w > view.h ? [view.w * 0.35, 0, 0, 0] : [0, 0, 0, view.h * 0.45];
  else ins = hud.insets(!$('result').hidden || !$('brief').hidden ? 'card' : G.mode === 'talk' ? 'talk' : 'play');
  if (input?.drag && layout.k) return; // never move the world from under a finger
  const k = ins.map(Math.round).join(); if (k !== layout.k) { layout.k = k; view.setFree(ins); }
}
const aim = (x, y) => view.scene?.aim(x, y) || null;

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.pollPad();
  if (screen === 'title' || screen === 'ending') { view.render(dt); adapt(raw); return; }
  if (screen !== 'play' || !G) return;
  const g = G, h = 1 / T.stepHz, o = view.orbit;
  o.yaw = clamp(o.yaw + input.look[0], -0.8, 0.8); o.pitch = clamp(o.pitch + input.look[1], -0.3, 0.3); o.zoom = clamp(o.zoom + input.zoom, 0.6, 1.3); input.look = [0, 0]; input.zoom = 0;
  if (holdT > 0) { if (!wait) holdT -= dt; }
  else if (!wait) {
    const talk = g.mode === 'talk', speed = QUICK ? 6 : 1;
    acc += (QUICK ? Math.min(raw, 0.25) : talk ? Math.min(raw, 1) : Math.min(raw, 0.2)) * speed;
    let n = 0; const maxN = talk && !QUICK ? 60 : T.maxCatchUpSteps * speed * (QUICK ? 4 : 1.5);
    while (acc >= h - 1e-6 && n++ < maxN) { g.step(h, input.mode === 'play' ? input.read(h, aim) : IDLE); acc -= h; if (g.events.some(e => e.type === 'set' || e.type === 'mission')) { acc = 0; break; } }
    if (n >= maxN) acc = 0;
  }
  giveCd = Math.max(0, giveCd - dt); link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  const evs = holdT > 0 ? [] : g.events.splice(0);
  onEvents(g, evs); if (G !== g) return;
  sound.update({ set: g.m ? g.m.def.set : g.set, m: g.phase === 'go' ? g.m : null }, evs);
  const l = g.line || g.cue?.l, lt = g.line ? g.lt : g.ct; let mo = sound.voices.mouth();
  if (mo === null || mo === undefined) mo = l && !heard(l) && lt < (g.line ? g.dur : g.cue.dur) - 0.5 ? (Math.sin(lt * 17) * Math.sin(lt * 5.3) > 0 ? 0.8 : 0) : 0;
  if (l) mouth($(g.line ? 'talkface' : 'barkface'), mo);
  view.mouth = g.m?.p?.who && g.cue?.l.w === g.m.p.who ? mo : 0;
  if (result) { result.t += dt; if (result.score !== undefined) hud.text('rscore', fmt(result.score * (1 - (1 - Math.min(1, result.t / T.countUpS)) ** 3))); if (AUTO && result.chapter && result.t > (QUICK ? 1.5 : 4)) { onward(); return; } }
  if (g.m && !wait) {
    hud.t -= dt; if (hud.t <= 0) { hud.t = 0.1; hud.panel(g.m, input.device); }
    if (!AUTO && g.phase === 'go' && g.m.idle > T.hintAfterS) { g.m.idle = 0; hud.hint(g.m.def.tip || TIPS[g.m.kind] || controlsFor(g.m, input.device, prefs.keys), 6); }
  }
  layT -= dt; if (layT <= 0) { layT = 0.5; layout(); }
  hud.data('mode', g.mode === 'play' ? g.m.kind : g.mode); hud.data('phase', g.mode === 'play' ? g.phase : g.ask ? 'ask' : g.mode);
  if (!result) hud.data('state', 'play');
  hud.data('progress', Math.round((g.m?.progress || 0) * 100));
  view.render(dt); hud.drawMarks(g.m && g.phase === 'go' && !wait ? g.m : null, view.scene); hud.tick(dt); adapt(raw);
}

// ---------------------------------------------------------------- log
let reading = null;
function entry(l, n) {
  const e = el('div', 'entry' + (l.w === 'n' ? ' narr' : '')), d = el('div');
  if (nameOf(l.w)) d.append(el('b', '', nameOf(l.w))); d.append(l.t); e.append(d);
  const b = el('button', '', '▶'); b.setAttribute('aria-label', 'Listen');
  b.onclick = async () => {
    reading?.classList.remove('on'); if (reading === b) { reading = null; sound.say(null); return; }
    reading = b; b.classList.add('on');
    if (await sound.voices.use(n) && reading === b) { const k = sound.voices.held; sound.say(l); sound.voices.held = k; }
  };
  e.append(b); return e;
}
function openJournal() {
  const sel = $('jchap');
  if (!sel.children.length) CHAPTERS.forEach((c, i) => { const o = el('option', '', `${c.n}. ${c.title}`); o.value = i; sel.append(o); });
  sel.value = G && !G.free ? G.scene.ci : screen === 'select' ? pick : SCENES[resumeAt(progress.data)].ci;
  $('dlg-journal').showModal(); fillJournal(true);
}
async function fillJournal(jump) {
  const c = CHAPTERS[+$('jchap').value], body = $('jbody'), d = progress.data;
  body.replaceChildren(el('p', 'note', 'Opening the log…'));
  let ch; try { ch = await loadChapter(c.n); } catch { body.replaceChildren(el('p', 'note', 'This chapter could not be loaded.')); return; }
  if (CHAPTERS[+$('jchap').value] !== c) return;
  body.textContent = ''; const here = G && !G.free ? G : null;
  c.scenes.forEach((s, i) => {
    const h = el('h3', '', s.title); h.id = 'j-' + s.id; body.append(h);
    const lines = isDone(d, s.i) || journalAll ? linesOf(ch.scenes[i]) : here?.scene.i === s.i ? [...new Set(here.heard)] : [];
    if (lines.length) body.append(...lines.map(l => entry(l, c.n))); else body.append(el('p', 'note', 'Not reached yet.'));
  });
  if (!journalAll) { const b = el('button', '', 'Reveal every entry'); b.style.marginTop = '16px'; b.onclick = () => { journalAll = true; fillJournal(); }; body.append(b); }
  const cur = jump && here && $('j-' + here.scene.id); body.scrollTop = cur ? cur.offsetTop - body.offsetTop - 8 : 0;
}
function closeJournal() {
  if (reading) { reading = null; const k = sound.voices.held; sound.say(null); sound.voices.held = k; }
  if (G && !G.free && !QUICK) sound.voices.use(G.scene.ch.n);
}

// ---------------------------------------------------------------- settings and help
function syncAuto() { $('autobtn').setAttribute('aria-pressed', String(prefs.auto)); if (G && !AUTO) G.auto = prefs.auto; }
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  document.documentElement.style.setProperty('--ts', prefs.text); sound.apply(); syncAuto(); layT = 0;
  const q = wantQuality() || view.R.auto;
  if (q !== view.R.level) {
    view.setQuality(q); $('scene').dataset.quality = q; shown = '';
    if (!G) titleShot(); else if (G.m) build(v => sceneFor(v, G.m)).catch(console.warn); else stage({ type: 'set', set: G.set, past: G.staged }).catch(console.warn);
  }
}
const setPref = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => setPref(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, el('button', '', prefs[k] ? 'On' : 'Off')); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); b.onclick = () => { setPref(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => setPref(k, s.value); };
  o.append(el('h3', '', 'Sound and story'));
  range('voice', 'Voice volume'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  toggle('subs', 'Subtitles'); toggle('captions', 'Captions for sounds'); toggle('auto', 'Advance the story automatically'); range('text', 'Text size', 0.85, 1.3);
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty (from the next scene)', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  toggle('hints', 'Show hints'); toggle('toggleHold', 'Press once instead of holding'); toggle('invertFly', 'Invert flight');
  o.append(el('h3', '', 'Picture and comfort'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l[0].toUpperCase() + l.slice(1)]));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); toggle('rumble', 'Vibration');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) {
      const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / ')));
      b.onclick = () => { b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; };
    }
    row('Restore default keys', el('button', '', 'Reset')).onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Steer, aim', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' ') + ' or mouse', 'Left thumb or drag', 'Left stick'],
    ['Main action', `${k('a')} / click`, 'Tap, hold or button', 'A / RT'], ['Second action', `${k('b')} / right click`, 'Button', 'B / X'], ['Choose an action', '1–9 / click', 'Tap', 'D-pad, A'], ['Next tab', k('tab'), 'Tap', 'LB'],
    ['Turn the view', 'Drag, wheel to zoom', 'Drag', '—'], ['Send supplies', k('give'), 'Button', 'Y'], ['Skip dialogue', k('skip'), 'Skip', 'Y'], ['Log', k('journal'), 'Book icon', 'Back'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function next() {
  if (!G || screen !== 'play' || wait) return;
  if (holdT > 0) { holdT = 0; return; }
  if (G.mode === 'play') G.skipCue();
  else if (G.line && G.lt > T.skipGuardS) { G.advance(); hud.bannerT = Math.min(hud.bannerT, 0.5); }
}
function buttons() {
  const root = screen === 'play' ? (!$('result').hidden ? $('result') : !$('brief').hidden ? $('brief') : G?.ask ? $('choices') : $('actions')) : $(screen === 'paused' ? 'pausemenu' : screen);
  return root ? [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length) : [];
}
function moveFocus(d) { const bs = buttons(); if (!bs.length) return; const at = bs.indexOf(document.activeElement); bs[at < 0 ? (d > 0 ? 0 : bs.length - 1) : (at + d + bs.length) % bs.length].focus(); }
function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') { if (i === 12 || i === 14) moveFocus(-1); else if (i === 13 || i === 15) moveFocus(1); else if (i === 0) { const bs = buttons(); (bs.includes(document.activeElement) ? document.activeElement : bs[0])?.click(); } else if (i === 1 || i === 9) menu('back'); return; }
  if (screen !== 'play' || !G) return;
  if (a === 'pause') pause();
  else if (a === 'journal') { pause(); openJournal(); }
  else if (a === 'give') give();
  else if (a === 'tab') hud.nextTab();
  else if (a === 'focus') moveFocus(i);
  else if (a === 'main') { const bs = buttons(); if (bs.includes(document.activeElement)) document.activeElement.click(); else { const k = hud.acts.findIndex(x => x.tone === 'main' && !x.off); if (k >= 0) hud.act(k); else moveFocus(1); } }
  else if (a === 'next') {
    if (input.mode === 'menu') { (buttons().includes(document.activeElement) ? document.activeElement : buttons()[0])?.click(); return; }
    if (G.ask) { const bs = buttons(); if (bs.includes(document.activeElement)) document.activeElement.click(); else bs[0]?.focus(); return; }
    next();
  } else if (a === 'skip') { if (G.mode === 'talk' && !wait) { holdT = 0; hud.bannerT = 0.01; sound.say(null); G.skip(); } else G.skipCue(); }
  else if (a === 'pick') { if (G.ask) G.choose(i); else if (input.mode === 'play') hud.act(i); }
}
function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sound.play('click'); f(e); }; };
  on('play', () => launch(resumeAt(progress.data), progress.data)); on('chapters', () => openSelect()); on('free', launchFree); on('efree', launchFree); on('back', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); }); on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); on('journal' + s, openJournal); }
  on('journalbtn', () => menu('journal')); on('ehome', toTitle);
  $('jchap').onchange = () => fillJournal(); $('dlg-journal').addEventListener('close', closeJournal);
  $('qvoice').oninput = e => setPref('voice', +e.target.value);
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('restart', () => (G.free ? launchFree() : launch(G.scene.i))); on('skipscene', skipScene); on('skipgame', () => { resume(); proceed(); });
  on('quit', toTitle); on('tochapters', () => { openSelect(G.free ? undefined : G.scene.ci); titleShot(); });
  on('fgo', () => { if (G?.phase === 'brief') { card(null); G.go(); } }); on('fskip', proceed);
  on('rgo', onward); on('ralt', () => (result?.won ? again() : proceed())); on('rquit', () => { if (G.free) toTitle(); else { openSelect(G.scene.ci); titleShot(); } });
  $('give').onclick = () => { give(); $('give').blur(); netLabel(); };
  $('next').onclick = e => { e.stopPropagation(); next(); };
  $('skiptalk').onclick = e => { e.stopPropagation(); menu('skip'); };
  $('autobtn').onclick = e => { e.stopPropagation(); setPref('auto', !prefs.auto); e.currentTarget.blur(); };
  $('talk').onclick = e => { if (!e.target.closest('button')) next(); };
  const live = () => screen === 'play' && G?.m && G.phase === 'go';
  hud.onChoose = i => { if (screen === 'play') G?.choose(i); };
  hud.onAct = (id, arg) => { if (live()) G.m.act(id, arg); };
  hud.onSel = id => { if (live()) G.m.pick(id); };
  input.onPick = (x, y, dragging, prev) => {
    if (!live()) return null; const m = G.m, sc = view.scene;
    let id = sc?.pickAt(x, y); if (id === null || id === undefined) id = dragging ? null : hud.pick(x, y, input.device === 'touch');
    if (id === null || id === undefined) return null;
    if (dragging) { if (id === prev) return prev; const l = m.lines?.[m.sel]; if (!l || l.done) return id; }
    m.pick(id); hud.t = 0; return id;
  };
  input.onMenu = menu; input.onDevice = () => { sync(); hud.t = 0; layT = 0; };
  const suspend = () => { input.clear(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && G && screen === 'play') attach(); } });
}
function resize() { const w = $('game').clientWidth || innerWidth, h = $('game').clientHeight || innerHeight; view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h); layout.k = ''; if (!TRAILER) layout(); }

async function boot() {
  $('loadbar').style.setProperty('--v', 0.3);
  try {
    const [V, S, B, K] = await Promise.all([import('./view.js'), import('./scenes/index.js'), import('./scenes/backdrop.js'), loadChapter(0)]);
    sceneFor = S.sceneFor; Backdrop = B.Backdrop; barks = K;
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined)); }
    catch (e) { console.warn(e); return fail('Live Free or Die needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    $('loadbar').style.setProperty('--v', 0.6); await view.init();
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); keep(); fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, hud, sceneFor, Backdrop }); return; }
  sound = new Sound(prefs); link = new Link(net);
  applyPrefs(); resize(); addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 300)); window.visualViewport?.addEventListener('resize', () => { if ($('game').clientWidth !== view.w || $('game').clientHeight !== view.h) resize(); });
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('live-free-or-die', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = sceneById(params.get('scene') || ''), mis = params.get('mission');
  refresh();
  if (mis === 'free') launchFree(); else if (mis && sceneOf(mis)) launch(sceneOf(mis).i, null, mis); else if (direct) launch(direct.i); else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best mission score', [FREE_BOARD]: 'Open Frontier worth' }, describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.LFOD = { get game() { return G; }, get screen() { return screen; }, get progress() { return progress.data; }, get wait() { return wait; }, view, hud, input, link, prefs, sound, launch, launchFree, layout, T, SCENES };
}
boot();
