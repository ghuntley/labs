// Boot, screens and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { Game, PARTS, partOf, chapterName, nameOf } from '../core/game.js';
import { CHAPTERS } from './story/index.js';
import { ZONES } from '../core/layouts.js';
import { SPARK_LEVELS } from '../core/spark.js';
import { controls } from '../core/play.js';
import { N, LIMITS, SIGNALS, blank, validSave, blankState } from '../core/net.js';
import { Coop, LocalHub } from '../core/coop.js';
import { CAST } from '../core/cast.js';
import { clamp, wrap } from '../core/util.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Hud, fmt, speaker } from './hud.js';
import { Board, BOARDS } from './board.js';
import { Sound, Voices, CAPTIONS } from './audio.js';
import { Link, PEER_COLORS } from './live.js';
import { TIERS, TIER_NAMES, validQuality, autoQuality, lowerTier, Governor } from './gfx/quality.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 runs a shortened story on autopilot for automated tests. Nothing is saved.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const SLUG = 'adolescence-of-p1';

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(`${SLUG}.${k}`)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(`${SLUG}.${k}`, JSON.stringify(v)); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem(`${SLUG}.${k}`); } catch { /* private mode */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const prefs = { quality: 'auto', voice: 0.9, subtitles: true, music: 0.7, sfx: 0.8, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, rumble: true, sens: 1, invert: false,
  assist: false, speed: 1, textSpeed: 1, textSize: 1, autoText: true, captions: true, hints: true, online: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get('prefs-v1');
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!validQuality(prefs.quality)) prefs.quality = 'auto';
for (const [k, a, b] of [['voice', 0, 1], ['music', 0, 1], ['sfx', 0, 1], ['shake', 0, 1], ['flash', 0, 1], ['motion', 0, 1], ['sens', 0.4, 2], ['speed', 0.5, 1], ['textSpeed', 0.5, 3], ['textSize', 0.8, 1.4]]) prefs[k] = clamp(prefs[k] || a, a, b);
const savePrefs = () => { if (!TRAILER) store.set('prefs-v1', prefs); };
const eased = () => { const e = store.get('eased-v1'); return e && TIERS.includes(e.q) && Date.now() - e.at < 7 * 864e5 ? e.q : null; };
const ease = q => { if (coarse && !AUTO && !params.has('q') && prefs.quality === 'auto') store.set('eased-v1', { q, at: Date.now() }); };

// ---------------------------------------------------------------- progress
const isDone = (d, i) => !!((i < 20 ? d.done : d.done2) & (1 << (i % 20)));
const withDone = (d, i) => (i < 20 ? { done: d.done | (1 << i) } : { done2: d.done2 | (1 << (i - 20)) });
const doneCount = d => CHAPTERS.filter((_, i) => isDone(d, i)).length;
const cap = (k, v) => clamp(Math.floor(v) || 0, 0, LIMITS[k]);
const describe = d => `${chapterName(CHAPTERS[d.ch])} · ${doneCount(d)}/${CHAPTERS.length} finished · best co-op ${fmt(d.coop)}`;
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; store.set('local-v1', d); }, menu() {} };
const record = o => { const d = { ...progress.data }; for (const k in o) d[k] = cap(k, o[k]); return d; };
const FRESH = { step: 0, sub: 0, pick: 0, items: 0, pts: 0 };
// The shared save moves at each objective, choice and pause. A bookmark on this device follows every line.
function bookmark() {
  const d = progress.data, m = store.get('mark-v1');
  if (m && validSave(m) && m.ch === d.ch && m.sc === d.sc && m.done === d.done && m.done2 === d.done2 && m.step * 256 + m.sub >= d.step * 256 + d.sub) return m;
  return d;
}
const started = d => d.ch > 0 || d.sc > 0 || d.done > 0 || d.done2 > 0 || d.step > 0;

// ---------------------------------------------------------------- state
let view, hud, input, sound, voice, link, board, G;
let game = null, coop = null, hub = null, screen = 'loading', busy = false, runId = 0, acc = 0, last = 0, skipT = 0, endT = 0, result = null, taught = {}, sig = 0, gov = new Governor(), autoTier = 'medium', marked = '', first = false, ctl = null;

const setLoad = f => $('loadbar').style.setProperty('--v', f);
function loading(on, t) { const l = $('loading'); if (t) $('loadtext').textContent = t; clearTimeout(loading.h); if (on) { l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; } else { delete document.body.dataset.loading; l.classList.add('done'); loading.h = setTimeout(() => { l.hidden = true; }, 400); } }
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('hud').hidden = !(name === 'play' || name === 'paused');
  input.enabled = name === 'play'; input.clear(); ctxNow = null; syncInput();
}
const keyA = () => (input.device === 'pad' ? 'A' : keyName(prefs.keys.a[0]));

// What the pointer and the thumbs do right now.
let ctxNow = null;
const active = () => coop || (game?.mode === 'play' ? game.chal : null);
function syncInput() {
  const t = input.device === 'touch', c = active(), mode = coop ? 'play' : game?.mode || '';
  document.body.classList.toggle('touch', t);
  const key = `${t}|${mode}|${c ? c.kind + c.level : ''}|${screen}`;
  if (key === ctxNow) return; ctxNow = key;
  let ctx = 'say', a = '', b = '', stick = false; ctl = null;
  if (mode === 'walk') { ctx = 'look'; a = 'Use'; stick = true; }
  else if (c) {
    ctl = controls(c.kind, c.coop ? 'spread' : c.level);
    ctx = ctl.point ? 'point' : ctl.move === 'nav' ? 'pick' : ctl.move === 'none' ? 'tap' : c.kind === 'brawl' ? 'fight' : 'move';
    stick = ctl.move === 'stick'; a = ctl.a || ''; b = ctl.b || '';
    if (c.kind === 'lattice') { stick = false; a = ''; }
  }
  input.ctx = ctx; input.spaceActs = !b;
  const on = t && screen === 'play' && stick; $('touch').hidden = !on; $('hud').classList.toggle('thumbs', on);
  $('touch').classList.toggle('wide', ctx === 'move' || ctx === 'fight');
  if (!on) input.resetTouch?.();
  $('t-a').hidden = !a; $('t-a').textContent = a; $('t-b').hidden = !b; $('t-b').textContent = b; $('t-b').classList.toggle('big', !a || c?.kind === 'core');
  $('pads').append(...(c?.kind === 'core' ? [$('t-a'), $('t-b')] : [$('t-b'), $('t-a')]));
  $('t-a').classList.remove('ready', 'idle');
  board.touch = t; board.cursor = !t; view.showCursor = !t;
}

// ---------------------------------------------------------------- flow
function refresh() {
  const d = bookmark(), s = started(d), c = CHAPTERS[d.ch], n = doneCount(d);
  $('playt').textContent = s ? 'Continue' : 'Begin';
  $('plays').textContent = s ? `${chapterName(c)}: ${c.title}` : 'Start at American File Drawer';
  $('chaps').textContent = n ? `${n} of ${CHAPTERS.length} finished` : `Choose any of ${CHAPTERS.length} chapters`;
  $('record').textContent = s || d.coop ? describe(d) : 'An unofficial fan adaptation. Thirty-eight fully voiced chapters.';
}
function stop() { runId++; voice.stop(); voice.paused = false; link.leave(); Object.assign(link.state, { z: 0, r: 0, n: -1, w: 0 }); game = coop = hub = result = null; busy = false; board.show(null); view.g = null; netLabel.k = null; hud.extra = ''; }
async function toTitle() {
  stop(); const id = runId; progress.menu(); hud.reset(); refresh(); show('title');
  sound.setMood('title'); sound.setAmb('machine');
  if (!coarse) $('play').focus({ preventScroll: true });
  try { await view.backdrop(); } catch (e) { console.warn(e); }
  if (id === runId) { view.fadeTo = 0; loading(false); }
}
function goOnline() { if (prefs.online && !QUICK) link.attach(); netLabel(); }
async function guard(job, text) {
  const id = runId; busy = true; const h = setTimeout(() => { if (id === runId && busy) { setLoad(0.6); loading(true, text); } }, 250);
  try { const ok = await job; return ok && id === runId; }
  catch (e) { console.warn(e); if (id === runId) fail('Part of the world failed to load. Check your connection and try again.'); return false; }
  finally { clearTimeout(h); if (id === runId) { busy = false; setLoad(1); loading(false); view.fadeTo = 0; acc = 0; last = performance.now(); gov.grace = 2; } }
}
function keep(share = false) {
  const g = game; if (!g || AUTO || g.mode === 'end') return;
  const d = record({ ch: g.ci, ...g.bookmark(), seen: progress.data.seen + g.seen }); g.seen = 0;
  const k = JSON.stringify(d); if (k !== marked) { marked = k; store.set('mark-v1', d); }
  if (share || d.seen !== progress.data.seen) progress.checkpoint(d);
}
async function startGame(ci, si = 0, at = null) {
  stop(); hud.reset(); taught = {}; marked = '';
  game = new Game(CHAPTERS, { chapter: ci, scene: si, quick: QUICK, auto: AUTO, assist: prefs.assist, at: AUTO ? null : at });
  game.voiceLen = l => voice.len(l);
  progress.start('chapter-v1');
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); goOnline(); first = true;
  await pump();
}
async function enterScene() {
  const g = game; input.clear(); voice.stop(); board.show(null); hud.hint(''); hud.drop('sub'); hud.drop('caption'); hud.extra = '';
  const heard = Promise.race([voice.enter(g.ch.n), new Promise(r => setTimeout(r, T.voiceWaitSec * 700))]);
  if (!await guard(Promise.all([view.enter(g), heard]).then(r => r[0]), g.sc.place)) return;
  sound.setMood(g.sc.music); sound.setAmb(view.amb);
  const me = g.sc.me && g.sc.me.who !== 'greg' ? `You are ${nameOf(g.sc.me.who)}` : '';
  hud.text('chap', `${chapterName(g.ch)} · ${g.ch.title}`);
  if (g.resumed) { g.resumed = false; hud.card('Resuming', g.ch.title, [g.sc.place, me].filter(Boolean).join(' · '), 2.6); }
  else if (g.si === 0 || first) hud.card(g.ch.n === 38 ? partOf(g.ch.n) : `${chapterName(g.ch)}`, g.ch.title, [g.sc.place, me].filter(Boolean).join(' · '), QUICK ? 0.5 : 4.5);
  else hud.card(me ? 'Viewpoint' : '', g.sc.place, me, QUICK ? 0.3 : 3);
  first = false; lead = true;
  keep(true);
  if (g.si === g.ch.scenes.length - 1 && g.ci + 1 < CHAPTERS.length && voice.on) voice.load(g.ch.n + 1);
}
let lead = false;
function teach(k, desk, touch, sec = 6) { if (!prefs.hints || AUTO || taught[k]) return; taught[k] = 1; hud.hint(input.device === 'touch' ? touch : desk, sec); }

async function beginPlay(c, retry) {
  input.clear(); hud.extra = ''; hud.drop('sub');
  if (BOARDS.includes(c.kind)) board.show(c);
  else if (c.kind === 'net' && !view.abs) { if (!await guard(view.startAlt(c), 'Opening the map')) return; sound.setAmb(view.amb); }
  view.event({ type: 'play', c });
  sound.play('start');
  if (c.kind === 'brawl' && c.level !== 'wall') sound.setMood('alarm');
  const k = controls(c.kind, c.level);
  if (!retry) hud.hint(prefs.hints && !AUTO ? (input.device === 'touch' ? k.touch : k.keys) : '', 7);
}

async function pump() {
  const g = game; if (!g || pump.on === g) return; pump.on = g;
  try {
    while (g.events.length && game === g) {
      const e = g.events.shift();
      switch (e.type) {
        case 'scene': await enterScene(); break;
        case 'say': {
          if (e.line !== g.line || g.mode !== 'say') break;
          const v = voice.play(e.line, lead ? T.voiceLeadSec : 0.06); lead = false;
          hud.say(e.line, v); voice.warm(g.peek());
          if (e.line.how === '>') sound.play('key');
          keep();
          if (g.time > 8) teach('talk', `Dialogue plays on by itself. ${keyA()} or click skips a line; hold ${keyName(prefs.keys.skip[0])} to skip ahead.`, 'Dialogue plays on by itself. Tap to skip a line.');
          break;
        }
        case 'sfx': view.event(e); sound.play(e.name); hud.caption(CAPTIONS[e.name]); if (e.name === 'boom' || e.name === 'bang') input.rumble(0.8, 250); break;
        case 'ask': view.event(e); voice.stop(); keep(); break;
        case 'chose': sound.play('chose'); keep(true); break;
        case 'walk':
          view.event(e); input.clear(); voice.stop();
          if (!e.again) { if (e.w.stealth) teach('sneak', 'Keep out of the cones of light. If you are spotted you start over.', 'Keep out of the cones of light. If you are spotted you start over.'); else teach('move', `WASD to move · drag to look · ${keyA()} to use · Shift to run`, 'Left thumb moves · drag on the right to look · follow the gold marker'); }
          keep(e.again); break;
        case 'use': view.event(e); sound.play('use'); hud.combo(`+${e.pts}`); hud.hint(''); link.charge(1); break;
        case 'noticed': sound.play('noticed'); input.rumble(0.4, 80); break;
        case 'caught': view.event(e); sound.play('caught'); if (g.walk?.tries >= 3) hud.hint('You can skip this from the pause menu.', 5); break;
        case 'hint': if (prefs.hints) hud.hint('Follow the gold marker, or skip ahead from the pause menu.', 6); break;
        case 'walkEnd': keep(true); break;
        case 'play': voice.stop(); keep(); await beginPlay(e.c, e.retry); break;
        case 'ev': playEvent(e.e, e.c); break;
        case 'aside': { const v = voice.play(e.line); if (!v || prefs.subtitles) hud.sub(e.line, e.dur); hud.hint(''); break; }
        case 'fail': voice.stop(); hud.drop('sub'); $('skipg').classList.toggle('primary', g.fails >= 3); if (!coarse) setTimeout(() => $('retry').focus({ preventScroll: true }), 50); break;
        case 'playEnd':
          voice.stop(); hud.drop('sub'); hud.hint(''); hud.extra = ''; board.show(null); input.clear(); view.event(e);
          if (view.alt) { await guard(view.stopAlt().then(() => true), ''); sound.setAmb(view.amb); }
          if (e.c.kind === 'brawl') sound.setMood(g.sc.music);
          if (e.score) { hud.combo(`+${fmt(e.score)}`); link.charge(2); }
          keep(true); break;
        case 'chapterEnd': chapterEnd(e); break;
        default: view.event(e);
      }
    }
  } finally { if (pump.on === g) pump.on = null; }
}
function playEvent(e, c) {
  view.event({ type: 'ev', e, c }); board.event(e); if (!(e.type === 'win' && c.rejected)) sound.cue(e);
  const say = c.L?.say || {};
  switch (e.type) {
    case 'hurt': input.rumble(0.7, 140); break;
    case 'hit': input.rumble(0.3, 40); if (e.big) hud.combo('Counter!'); break;
    case 'smash': input.rumble(0.6, 90); break;
    case 'claim': input.rumble(0.4, 80); if (e.label) hud.combo(e.label); break;
    case 'evade': hud.combo('Evaded'); break;
    case 'set': if (e.perfect) hud.combo('Perfect'); break;
    case 'take': if (e.name) hud.combo(e.name); break;
    case 'defend': hud.combo(say.defend || 'Held'); break;
    case 'lost': hud.combo(say.gone || 'City lost'); break;
    case 'purge': hud.combo(say.purge || 'Purge incoming'); break;
    case 'route': if (e.n >= 5 && e.n % 5 === 0) hud.combo(`${e.n} in a row`); break;
    case 'cell': if (e.gold) hud.combo('Bonus cell'); break;
    case 'ready': if (c.exit) hud.combo('Exit open'); break;
    case 'reject': hud.combo(e.label || 'Rejected'); break;
  }
}

function chapterEnd(e) {
  result = e; endT = 0; voice.stop(); const d = progress.data, score = cap('best', e.score), nx = e.last ? 0 : game.ci + 1;
  if (!AUTO) { progress.finish(score > 0 && !game.assist && !game.skipped ? score : null, record({ ...FRESH, ch: nx, sc: 0, ...withDone(d, game.ci), best: Math.max(d.best, score), total: d.total + score, seen: d.seen + game.seen })); store.del('mark-v1'); }
  marked = ''; sound.play('chapter');
  $('endk').textContent = e.last ? 'The end' : `${chapterName(e.ch)} complete`; $('endt').textContent = e.last ? 'The Adolescence of P-1' : e.ch.title;
  $('endn').textContent = e.last ? 'Oolcay itay. Thank you for playing.' : `Next: ${CHAPTERS[nx].title}`;
  $('go').textContent = e.last ? 'Finish' : 'Continue'; $('ends').textContent = '0'; $('ends').hidden = !score; $('endc').dataset.score = score;
  hud.vis('endc', true); input.clear(); if (!coarse) $('go').focus({ preventScroll: true });
}
function advance() {
  if (!game || game.mode !== 'end') return;
  hud.vis('endc', false); const end = result?.last; result = null; $('go').blur();
  if (end) return toTitle();
  progress.start('chapter-v1'); game.advance(); pump();
}

// ---------------------------------------------------------------- co-op
async function startCoop() {
  stop(); hud.reset(); taught = {};
  hub = new LocalHub((Math.random() * 1e9) >>> 0); coop = new Coop(blankState()); coop.shared = false;
  progress.start('coop-v1'); show('play'); hud.text('chap', 'The System · co-op');
  Object.assign(link.state, { z: N.coopZone, r: 0, n: -1, w: 0, k: 0 });
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  if (!await guard(view.coop(coop), 'Joining The System')) return;
  goOnline(); sound.setMood('machine'); sound.setAmb('core'); sound.play('start');
  teach('coop', 'Click a lit city to take it. Click a red one to hold it. Work together on one city to go faster.', 'Tap a lit city to take it. Tap a red one to hold it.', 8);
}
function coopFrame(dt) {
  const shared = link.live && link.here().length > 0;
  if (shared !== coop.shared) { coop.shared = shared; coop.rebind(shared ? link.state : blankState()); if (shared) hud.feed('Linked with other players', '#7dffb0'); }
  if (shared) coop.sync(link.world, link.seat, link.now());
  else { hub.step(dt, coop.st); coop.sync(hub.w, 1, hub.now); }
}
function coopEvents() {
  for (const e of coop.events.splice(0)) {
    if (e.type === 'round') { hud.feed(`Round ${e.depth}: hold ${coop.S.goal} cities`, '#ffc060'); progress.start('coop-v1'); continue; }
    if (e.type === 'won' || e.type === 'lostRound') {
      const s = cap('coop', e.score), d = progress.data;
      hud.combo(e.type === 'won' ? 'Network complete' : 'Time ran out'); hud.feed(e.type === 'won' ? `The System holds. +${fmt(s)}` : 'The operators held on this time.', e.type === 'won' ? '#7dffb0' : '#ff8a70');
      if (!AUTO) progress.finish(s > 0 && e.type === 'won' ? s : null, record({ coop: Math.max(d.coop, s) }));
    }
    playEvent(e, coop);
  }
}

// ---------------------------------------------------------------- pause
function pause() {
  if (screen !== 'play' || busy) return;
  keep(true); link.leave(); voice.pause();
  $('skipg2').hidden = !(game && ['walk', 'play', 'failed'].includes(game.mode)); $('restart').hidden = $('log').hidden = $('chapters2').hidden = !game;
  $('pausenote').textContent = coop ? 'Leaving releases your seat on the map.' : `${game.mode === 'play' ? game.step.goal : game.walk?.goal || game.sc.place}. Progress is saved automatically.`;
  $('quit').firstChild.textContent = game ? 'Save and quit' : 'Leave The System';
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { if (screen !== 'paused') return; show('play'); voice.resume(); last = performance.now(); acc = 0; goOnline(); document.activeElement?.blur?.(); }
function skipGoal() { if (!game) return; if (screen === 'paused') resume(); game.skip(); pump(); }

// ---------------------------------------------------------------- network glue
function netLabel() {
  const s = link.status, n = $('net');
  const t = s === 'live' ? (link.count > 1 ? `Live · ${link.count} online` : 'Live · alone for now') : { off: prefs.online && !QUICK ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t || n.dataset.s !== s) { n.textContent = t; n.dataset.s = s; }
  const w = link.live ? link.world : null; hud.vis('linkbox', w && (link.count > 1 || w.charge > 0));
  if (w) { const surge = w.surge > 0; hud.text('linklabel', surge ? 'Surge!' : `Charge ${w.charge}/${N.chargeGoal}`); hud.bar('linkbar', surge ? 1 : w.charge / N.chargeGoal); $('linkbox').classList.toggle('surge', surge); }
  let rows = [];
  if (coop) { const W = coop.shared ? w : hub.w; if (W) rows = W.seats.filter(q => q.coop && q.on).map(q => { const me = q.id === (coop.shared ? link.seat : 1), p = link.peers.get(q.id), b = hub.bots.find(b => b.id === q.id); return [me ? 'You' : coop.shared ? p?.name || 'Player' : b?.name, q.score, me ? '#fff' : coop.shared ? p?.color : PEER_COLORS[q.id % 8]]; }).sort((a, b) => b[1] - a[1]); }
  else if (w) rows = [...link.peers.values()].slice(0, 5).map(p => [p.name, p.s.z === N.coopZone ? 'in co-op' : p.s.z === link.state.z ? 'here' : p.s.k ? `ch. ${p.s.k}` : '', p.color]);
  const key = JSON.stringify(rows); if (key !== netLabel.k) { netLabel.k = key; $('crew').replaceChildren(...rows.map(([a, b, c]) => { const li = el('li', { textContent: `${a} · ${typeof b === 'number' ? fmt(b) : b}` }); li.style.color = c || ''; return li; })); }
}
const RUNS = Object.keys(SPARK_LEVELS); let netT = 0;
function netFrame(dt) {
  const s = link.state; let list = [];
  if (game) {
    const c = game.chal; s.k = game.ch.n;
    if (c?.kind === 'core') { s.z = 101 + RUNS.indexOf(c.level); s.p = [c.p.x * 100, c.p.z * 100, 0]; }
    else if (game.me) { s.z = 1 + ZONES.indexOf(game.sc.set); s.p = [game.me.x * 100, game.me.z * 100, wrap(game.me.yaw) * 100]; }
    else s.z = 1 + ZONES.indexOf(game.sc.set);
    if (link.live && (c?.kind === 'core' || game.me)) list = link.here().map(p => ({ id: p.id, name: p.name, color: p.color, x: p.s.p[0] / 100, z: p.s.p[1] / 100 }));
  } else if (coop) list = coop.shared ? link.here().map(p => ({ id: p.id, color: p.color, n: p.s.n })) : hub.bots.map(b => ({ id: b.id, color: PEER_COLORS[b.id % 8], n: b.s.n }));
  link.update(dt);
  if (!view.loading) view.setPeers(list);
  netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
}

// ---------------------------------------------------------------- loop
function playInput(c, i) {
  if (AUTO) return c.bot();
  const sp = view.space;
  if (c.kind === 'net') { if (i.tap) i.pick = sp?.pick?.(i.tap[0] / innerWidth, i.tap[1] / innerHeight) ?? -1; else i.pick = -1; if (sp?.nav) i.nav = sp.nav(i.nav); if (i.nav) view.showCursor = true; }
  else if (board.on) {
    if (i.tap) i.pick = board.pick(...i.tap); else if (!ctl?.num) i.pick = -1;
    i.nav = board.nav(i.nav); if (i.nav) board.cursor = true; if (i.tap) board.cursor = false;
    if (c.kind === 'lattice' && input.pointing && input.ptr) i.at = board.at(...input.ptr);
  }
  return i;
}
function readInput(dt) {
  const i = input.read(), g = game;
  if (coop) return playInput(coop, i);
  i.camYaw = view.yaw; i.auto = prefs.autoText;
  if (g.mode === 'say') {
    if (i.bP) again();
    i.hold = voice.hold(g.line, g.lineT);
    skipT = i.skip ? skipT + dt : 0; $('skip').firstChild.style.setProperty('--v', Math.min(1, skipT / T.skipHoldSec));
    if (skipT > T.skipHoldSec) { skipT = 0; g.skipTalk(); input.clear(); voice.stop(); i.aP = false; }
    if (i.aP && hud.line === g.line && hud.finishLine()) i.aP = false;
  } else if (g.mode === 'ask') {
    if (i.nav) hud.moveSel(i.nav[1] < 0 || i.nav[0] > 0 ? 1 : -1);
    // presses carried over from skipping dialogue must not choose for the player
    if (i.aP && i.pick < 0 && !i.click && g.lineT > T.chooseGraceSec) i.pick = hud.sel;
  } else if (g.mode === 'play') return playInput(g.chal, i);
  else if (g.mode === 'failed') i.aP = false;
  return i;
}
function mapNote(c) {
  if (c?.kind !== 'net') return;
  const sp = view.space; let i = -1;
  if (input.device === 'keys' && input.hover && sp?.pick) i = sp.pick(input.hover[0] / innerWidth, input.hover[1] / innerHeight);
  if (i < 0 && view.showCursor && input.device !== 'touch') i = c.cur;
  if (i < 0) i = c.work;
  const n = c.nodes[i]; hud.extra = n ? `${n.name}${n.purge > 0 ? (c.L.say ? ' · in trouble' : ' · under purge') : n.own ? ' · held' : i === c.work ? ` · ${Math.round(n.k * 100)}%` : n.target ? ' · target' : ''}` : '';
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.pollPad();
  if (screen === 'title') { voice.update(dt); sound.update(dt, 0.5); if (!view.loading && view.K) { view.update(dt); view.render(dt); } return; }
  if (screen !== 'play' || busy) { if (screen === 'paused' || busy) { voice.update(dt); sound.update(dt, 0.2); } return; }
  const [lx, ly] = input.takeLook(dt); if (game?.mode === 'walk') view.look(lx, ly);
  const scale = coop ? 1 : QUICK ? 2 : game?.mode === 'play' || game?.mode === 'walk' ? prefs.speed : 1;
  acc += dt * scale; let n = 0; const max = QUICK ? 12 : T.maxSteps + 1;
  while (acc >= T.stepSec && n++ < max) {
    acc -= T.stepSec; const inp = readInput(T.stepSec);
    if (coop) { coop.step(T.stepSec, inp); coopFrame(T.stepSec); }
    else if (game) { game.update(T.stepSec, inp); if (game.events.some(e => e.type === 'scene' || e.type === 'play' || e.type === 'playEnd' || e.type === 'say')) break; }
  }
  if (n >= max) acc = 0;
  if (game) pump(); if (coop) coopEvents();
  if (busy || screen !== 'play') return;
  syncInput(); netFrame(dt);
  view.autoFollow = input.device !== 'keys';
  const mouth = voice.mouth; view.mouth = mouth;
  const cur = voice.cur?.l; view.voice += ((cur && (CAST[cur.w]?.machine || view.abs) ? mouth || 0 : 0) - view.voice) * Math.min(1, dt * 12);
  view.update(dt);
  let level = 0.4, speed = 0;
  if (game) {
    const g = game, c = voice.cur;
    if (c && ((g.mode === 'say' && c.l !== g.line) || (g.mode !== 'say' && g.mode !== 'play'))) voice.stop();
    voice.update(dt);
    mapNote(active());
    hud.update(g, view, dt, keyA());
    if (g.mode === 'say' && hud.voiced && hud.line === g.line && c?.st === 'none') { hud.voiced = false; $('again').hidden = true; $('talk').classList.remove('mute'); }
    if (g.mode === 'say') hud.talkTick(dt, c?.buf ? voice.pos / c.buf.duration : 0, mouth);
    if (g.mode === 'walk') { const r = !!g.walk.near; $('t-a').classList.toggle('ready', r); $('t-a').classList.toggle('idle', !r); speed = g.me.speed; level = 0.6; }
    if (g.mode === 'play') level = 1;
    expose({ ch: g.ci, sc: g.si, score: Math.round(g.score), goal: g.chal ? g.chal.kind : g.walk ? (g.walk.stealth ? 'sneak' : 'walk') : '', prog: g.chal ? Math.round(g.chal.progress * 100) : 0, voice: voice.speaking ? 'play' : 'idle', voiced: voice.played, vpack: voice.state });
    if (result) { endT += dt; const k = Math.min(1, endT / (QUICK ? 0.2 : 1.2)); $('ends').textContent = fmt(result.score * (1 - (1 - k) ** 3)); if (QUICK && endT > 1.5) advance(); }
  } else if (coop) {
    voice.update(dt); mapNote(coop); $('hud').dataset.mode = 'coop'; $('hud').classList.add('acting');
    const h = coop.hud(); hud.tick(dt, coop.score); hud.objective(coop.S?.st === 1 ? 'The System holds' : coop.S?.st === 2 ? 'The operators held on' : 'Grow The System across the continent', h.count, coop.progress, h.bars, hud.extra);
    expose({ ch: -1, sc: coop.S?.depth || 0, score: coop.score, goal: 'coop', prog: Math.round(coop.progress * 100), held: coop.held, shared: coop.shared ? 1 : 0 });
    level = 1;
  }
  sound.update(dt, level, speed);
  // the scene behind a board needs fewer frames
  if (!board.on || (frameN++ & 1) === 0) view.render(board.on ? dt * 2 : dt);
  board.draw(dt);
  if (!params.has('q')) { const r = gov.sample(raw); if (r === 'resize') { view.R.dyn = gov.dyn; resize(); } else if (r === 'lower' && prefs.quality === 'auto' && view.R.tier !== 'min' && view.R.tier !== 'low') { autoTier = lowerTier(view.R.tier); ease(autoTier); setTier(autoTier); } }
}
let frameN = 0;
// A compact mirror of game state for automated checks.
function expose(o) { const d = $('hud').dataset; for (const k in o) { const v = String(o[k]); if (d[k] !== v) d[k] = v; } }
function again() { if (game?.mode === 'say') voice.play(game.line); }
function resize() { view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (board.on) board.resize(); if (screen === 'paused') { view.render(0); board.draw(0); } }

async function setTier(t) {
  if (t === view.R.tier || busy) return;
  const old = $('scene'), c = old.cloneNode(); view.dispose(); old.replaceWith(c);
  makeView(c, t); gov = new Governor(); input.bindSurface(c); ctxNow = null;
  if (game) {
    const g = game; voice.pause();
    await guard(view.enter(g).then(async ok => { if (ok && g.chal) { if (g.chal.kind === 'net' && !view.abs) await view.startAlt(g.chal); view.event({ type: 'play', c: g.chal }); } return ok; }), 'Adjusting graphics');
    if (screen === 'play') voice.resume();
  } else if (coop) await guard(view.coop(coop), 'Adjusting graphics');
  else { await view.backdrop(); view.fadeTo = 0; }
  // the loop stands still while paused, so show the rebuilt scene now
  if (screen === 'paused' && !view.loading) { view.fade = 0; view.update(0); view.render(0); }
}
function makeView(c, t) {
  view = new G.View(c, t); c.dataset.quality = t;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (view.R.canvas === c) { if (t !== 'min' && t !== 'low') ease(lowerTier(t)); keep(true); fail('The graphics context was lost. Reload to carry on from where you left off.'); } });
  Object.assign(view.opt, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1);
}

// ---------------------------------------------------------------- dialogs
function applyPrefs() {
  Object.assign(view.opt, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); board.shakeK = prefs.shake; board.calm = prefs.motion < 0.5; sound.apply();
  if (game && prefs.voice > 0) voice.enter(game.ch.n);
  if (!voice.on) voice.stop();
  $('autov').setAttribute('aria-pressed', String(prefs.autoText));
  document.documentElement.style.setProperty('--ts', prefs.textSize); if (game) game.assist = prefs.assist;
  if (hud.line) { if (!voice.on) { hud.voiced = false; $('again').hidden = true; } $('talk').classList.toggle('mute', hud.voiced && !prefs.subtitles); }
}
function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', { textContent: t }));
  const row = (label, c, note) => { const l = el('label', { textContent: label }); if (note) l.append(el('small', { textContent: note })); c[0].setAttribute('aria-label', label); box.append(el('div', { className: 'opt' }, l, el('div', { className: 'ctl' }, ...c))); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note, step = 0.05) => { const i = el('input', { type: 'range', min: lo, max: hi, step, value: prefs[k], id: 'o-' + k }), o = el('output'); const f = () => { o.textContent = Math.round(i.value * 100) + '%'; }; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button', { id: 'o-' + k }); const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  head('Sound'); slider('voice', 'Voices', 0, 1, 'Narration and every character. Zero turns voices off.'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('muted', 'Mute all'); toggle('captions', 'Sound captions');
  head('Story'); toggle('subtitles', 'Subtitles', 'Text for voiced lines. Lines without a voice always show.'); toggle('autoText', 'Advance dialogue automatically'); slider('textSize', 'Text size', 0.8, 1.4); slider('textSpeed', 'Typing speed', 0.5, 3, 'For lines read without a voice.', 0.25); toggle('hints', 'Control hints');
  head('Graphics');
  const s = el('select', { id: 'o-quality' }); for (const q of ['auto', ...TIERS]) s.add(new Option(q === 'auto' ? `Automatic (${TIER_NAMES[autoTier]})` : TIER_NAMES[q], q)); s.value = prefs.quality;
  s.onchange = () => { if (s.value === 'auto') store.del('eased-v1'); set('quality', s.value); if (!TIERS.includes(params.get('q'))) setTier(s.value === 'auto' ? autoTier : s.value); };
  row('Quality', [s], 'Lower this if the game runs slowly.');
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion');
  head('Assists'); toggle('assist', 'Gentler challenges', 'Less pressure and wider timing. Scores stay off the leaderboard.'); slider('speed', 'Game speed', 0.5, 1, 'Slows challenges and walking.', 0.1);
  head('Controls'); slider('sens', 'Look sensitivity', 0.4, 2); toggle('invert', 'Invert vertical look'); toggle('rumble', 'Vibration');
  toggle('online', 'Play online', 'Share a room with other players.');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', { id: 'k-' + a, textContent: prefs.keys[a].map(keyName).join(' / ') });
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) { const rest = prefs.keys[k].filter(c => c !== code); prefs.keys[k] = rest.length ? rest : prefs.keys[a].filter(c => c !== code); } prefs.keys[a] = [code]; if (!prefs.keys.pause.includes('Escape')) prefs.keys.pause.push('Escape'); savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    row('Defaults', [el('button', { textContent: 'Reset keys', onclick: () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); } })]);
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(c => `<kbd>${keyName(c)}</kbd>`).join('');
  const rows = [['Move / steer', k('up') + k('left') + k('down') + k('right'), 'Left stick', 'Left stick'], ['Look', `Drag · ${k('lookL')}${k('lookR')}`, 'Drag right side', 'Right stick'], ['Use / act / next', `${k('a')} · click`, 'Tap or button', 'A'], ['Burst / dodge', k('b'), 'Button', 'B / X'], ['Run', k('run'), 'Push the stick far', 'RB'], ['Hear a line again', '<kbd>F</kbd>', 'Again', 'B'], ['Skip dialogue', `Hold ${k('skip')}`, 'Hold Skip', 'Hold Y'], ['Choose', '<kbd>1</kbd>–<kbd>6</kbd>', 'Tap', 'D-pad + A'], ['Signal', k('signal'), 'Signal', 'Back'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}
function buildChapters() {
  const box = $('chlist'), d = progress.data; box.replaceChildren(); let grid;
  CHAPTERS.forEach((c, i) => {
    const p = PARTS.findIndex(q => q[0] === c.n); if (p >= 0) { grid = el('div', { className: 'chs' }); box.append(el('h3', { textContent: `Part ${p + 1} · ${PARTS[p][1]}` }), grid); }
    const b = el('button', { className: (isDone(d, i) ? 'done ' : '') + (started(d) && d.ch === i ? 'cur' : '') }, el('span', { textContent: String(c.n).padStart(2, '0') }), el('b', { textContent: c.title }), el('small', { textContent: c.blurb }));
    b.dataset.ch = i; b.onclick = () => { sound.play('ui'); $('dlg-ch').close(); startGame(i, 0); }; grid.append(b);
  });
}
function buildLog() {
  const box = $('loglist'); box.replaceChildren(...(game?.log || []).map(l => { const p = el('p'), n = speaker(l); if (n) p.append(el('b', { textContent: n + ': ' })); p.append(l.t); return p; }));
  if (!box.children.length) box.append(el('p', { textContent: 'Nothing said yet.' }));
  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd); fn(); });
  const open = (id, build) => () => { build(); $(id).showModal(); };
  on('play', () => { const d = bookmark(); startGame(d.ch, d.sc, d); }); on('coop', startCoop);
  for (const s of ['', '2']) { on('chapters' + s, open('dlg-ch', buildChapters)); on('settings' + s, open('dlg-settings', buildOptions)); on('help' + s, open('dlg-help', buildHelp)); }
  on('log', open('dlg-log', buildLog));
  on('pause', pause); on('resume', resume); on('quit', toTitle, 'back'); on('endq', toTitle, 'back'); on('go', advance);
  on('restart', () => startGame(game.ci, game.si, { ...FRESH, pts: game.entry || 0 })); on('skipg', skipGoal); on('skipg2', skipGoal);
  on('retry', () => { game?.retry(); input.clear(); $('retry').blur(); });
  const tap = () => { if (input.enabled) { input.edge.a = true; input.edge.click = true; } };
  // Touch advances on release so quick taps survive the double-tap guard.
  const onBtn = e => ['skip', 'autov', 'again'].some(id => e.composedPath().includes($(id)));
  on('again', () => { again(); $('again').blur(); });
  on('autov', () => { prefs.autoText = !prefs.autoText; savePrefs(); applyPrefs(); $('autov').blur(); });
  let talkTouch = false;
  $('talk').addEventListener('pointerdown', e => { talkTouch = e.pointerType !== 'mouse'; });
  $('talk').addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' && !onBtn(e)) tap(); });
  $('talk').addEventListener('click', e => { if (!onBtn(e) && !(talkTouch && e.detail)) tap(); talkTouch = false; });
  $('prompt').addEventListener('click', () => { tap(); $('prompt').blur(); });
  let sigT = 0; const signal = () => { if (performance.now() - sigT < 600) return; sigT = performance.now(); const i = sig++ % SIGNALS.length; if (link.live) { link.signal(i); hud.feed(`You: ${SIGNALS[i]}`); sound.play('signal'); } };
  $('signal').addEventListener('click', () => { signal(); $('signal').blur(); });
  for (const d of document.querySelectorAll('#game dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('cancel', e => { if (input.capture) { e.preventDefault(); input.capture('Escape'); input.capture = null; } });
  }
  addEventListener('keydown', e => { if (screen === 'paused' && !document.querySelector('dialog[open]') && !e.repeat && prefs.keys.pause.includes(e.code)) { e.preventDefault(); resume(); } });
  input.onPause = () => setTimeout(pause, 0); input.onSignal = signal; input.onDevice = () => { ctxNow = null; syncInput(); };
  input.onPadMenu = i => { const d = document.querySelector('dialog[open]'); if (d) { if (i === 1) d.close(); return; } if (screen === 'title' && (i === 0 || i === 9)) $('play').click(); else if (screen === 'paused' && [0, 1, 9].includes(i)) resume(); };
  hud.onPick = i => { if (input.enabled && game?.lineT > 0.3) input.edge.pick = i; };
  const hide = () => { keep(true); if (screen === 'play' && !QUICK) { if (busy) link.leave(); else pause(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else { last = performance.now(); if (screen === 'play') goOnline(); } });
  addEventListener('pagehide', hide);
}

async function boot() {
  setLoad(0.1);
  try {
    const fonts = Promise.race([Promise.all(['600 20px Fraunces', '700 20px "Courier Prime"', '600 20px Barlow', '20px VT323'].map(f => document.fonts?.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    const [V, R, A] = await Promise.all([import('./gfx/view.js'), import('./gfx/renderer.js'), import('./gfx/assets.js'), fonts]);
    G = V; const gpu = R.gpuName();
    if (gpu === null) return fail('The Adolescence of P-1 needs WebGL 2. Try a current browser with hardware acceleration turned on.');
    autoTier = autoQuality({ gpu, mobile: coarse, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8, side: Math.min(window.screen?.width || 0, window.screen?.height || 0), cap: TRAILER || !coarse ? null : eased() });
    const q = params.get('q'); makeView($('scene'), TIERS.includes(q) ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? autoTier : prefs.quality);
    const poll = setInterval(() => { const p = A.progress; if (p.asked) setLoad(0.15 + 0.8 * p.got / p.asked); }, 100);
    hud = new Hud(prefs); input = new Input(prefs); board = new Board($('board')); input.bindSurface($('scene')); input.bindSurface($('board')); input.bindTouch($('touch'));
    if (TRAILER) { clearInterval(poll); const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, hud, board, prefs }); return; }
    sound = new Sound(prefs); voice = new Voices(sound, prefs); voice.off = QUICK || params.get('voice') === '0';
    link = new Link({ status: netLabel, surge: () => { if (game) game.surge = N.surgeMs / 1000; hud.combo('Surge!'); hud.feed('Shared charge full: bonus points for everyone', '#f0a83a'); sound.play('surge'); }, signal: (p, t) => { hud.feed(`${p.name}: ${t}`, p.color); sound.play('signal'); } });
    applyPrefs();
    await view.backdrop(); clearInterval(poll);
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  bindUi(); addEventListener('resize', resize);
  addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  window.visualViewport?.addEventListener('resize', () => { if (innerWidth !== view.R.cw || innerHeight !== view.R.ch) resize(); });
  try { const mod = await import('../../progress.js'); progress = mod.createProgress(SLUG, { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { const d = store.get('local-v1'); if (d && validSave(d)) progress.data = d; }
  setLoad(1); view.fadeTo = 0; view.update(0.016); view.render(0.016);
  refresh(); show('title'); loading(false); sound.setMood('title'); sound.setAmb('machine');
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { 'chapter-v1': 'Best chapter score', 'coop-v1': 'Best co-op score' }, describe, apply: (d, gone) => { if (gone) store.del('mark-v1'); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.P1 = { get game() { return game; }, get coop() { return coop; }, get view() { return view; }, get screen() { return screen; }, get busy() { return busy; }, get save() { return progress.data; }, input, hud, board, link, prefs, sound, voice, startGame, startCoop, skipGoal, advance, pump, T, FEEL, CHAPTERS };
  const ch = +params.get('ch'); if (ch >= 1 && ch <= CHAPTERS.length) startGame(ch - 1, Math.max(0, (+params.get('sc') || 1) - 1), +params.get('step') ? { ...FRESH, step: +params.get('step') } : null);
}
boot();
