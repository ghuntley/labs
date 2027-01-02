// Boot, screens, flow between scenes and the main loop.
import { T } from './core/tuning.js';
import { Director } from './core/director.js';
import { pilot } from './core/pilot.js';
import { clamp, wrap } from './core/world.js';
import { CHAPTERS, ACTS, chapterIndex } from './core/chapters.js';
import { loadChapter, loadLayout, prepare, override } from './core/load.js';
import { blank, validSave, isDone, countDone, where, mark, record, recordLeague, describe } from './core/save.js';
import { MODE, NET, ACT, EV, encode, decode, sceneKey, buddyName } from './core/net.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './app/input.js';
import { Link } from './app/live.js';
import { Voices } from './app/voice.js';
import { Hud, hintFor } from './app/hud.js';
import { Sound, CAPTIONS } from './sound/index.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 hurries an autopilot through the story for automated tests; nothing is saved or voiced.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'big-lebowski.prefs-v1', MARK = 'big-lebowski.bookmark-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, subs: true, captions: false, auto: true, assist: false, hints: true, text: 1,
  shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, rumble: true, invert: false, sens: 1, toggleRun: false, live: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };

// ---------------------------------------------------------------- state
let V, S, view, stage, hud, input, sound, voices, link;
let game = null, demo = null, screen = 'loading', autoQ = 'high', runId = 0, acc = 0, last = 0, result = null, chain = Promise.resolve();
let stopT = 0, slowT = 0, slowK = 1, saveT = 0, netT = 0, aidCd = 0, isLeague = false, heard = [];
const perf = { t: 0, n: 0, good: 0, slow: 0 }, taught = new Set();
let bookmark = TRAILER ? null : store.get(MARK);

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; l.hidden = false; l.classList.remove('done'); }
  else { l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 380); }
}
function build(fn) { const job = chain.then(fn); chain = job.catch(() => {}); return job; }

const SCREENS = ['title', 'select', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused'); if ($('hud').hidden) hud.clearMarks();
  input.enabled = name === 'play'; input.clear(); syncInput();
  if (name !== 'play') sound.update(null, 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

function syncInput() {
  const t = input.device === 'touch', g = game, m = !g || result ? '' : g.ctl;
  if (m !== input.mode) { input.mode = m; input.clear(); }
  document.body.classList.toggle('touch', t); hud.data('ctl', m);
  const on = t && screen === 'play' && ['walk', 'move', 'tap', 'hold', 'drive', 'drag'].includes(m);
  hud.vis('touch', on); hud.cls('hud', 'ctl', on); hud.cls('hud', 'nostick', on && !['walk', 'move', 'drive'].includes(m)); if (!on) return;
  $('touch').dataset.mode = m; hud.vis('stickzone', ['walk', 'move', 'drive'].includes(m));
  const L = m === 'walk' ? { act: g.focus ? 'Use' : '' } : g.hud.buttons || (m === 'tap' || m === 'hold' ? { act: 'Go' } : {});
  for (const b of $('pads').children) { const l = L[b.dataset.act]; b.hidden = !l; if (l && b.firstChild.textContent !== l) b.firstChild.textContent = l; }
}

// ---------------------------------------------------------------- saving
const begun = () => !!bookmark || progress.data.ch > 0 || progress.data.sc > 0 || progress.data.mark > 0 || progress.data.done > 0;
function autosave() {
  saveT = T.autosaveSec; const g = game; if (AUTO || !g || isLeague || result?.won) return;
  const r = g.resume(); bookmark = { ch: g.ch.i, sc: g.si, ...r, flags: { ...r.flags } }; store.set(MARK, bookmark);
  progress.checkpoint(mark(progress.data, g.ch.i, g.si, r.until));
}
function forget() { bookmark = null; store.set(MARK, null); }
function carryOn() {
  const w = where(progress.data), b = bookmark;
  if (b && b.ch === w.ch && b.sc === w.sc && CHAPTERS[b.ch]) launch(b.ch, b.sc, { until: clamp(Number.isInteger(b.until) ? b.until : -1, -1, 254), score: clamp(+b.score || 0, 0, 20000), mellow: clamp(+b.mellow || T.mellowStart, 0, 1), picks: b.picks || {}, flags: b.flags || {}, stats: b.stats && typeof b.stats === 'object' ? { perfect: 0, good: 0, miss: 0, found: 0, fails: 0, ...b.stats } : undefined, resumed: true });
  else launch(w.ch, w.sc, { until: w.until, resumed: begun() });
}

// ---------------------------------------------------------------- title and chapters
function startDemo() {
  if (params.get('q') === 'min' || demo) return;
  const id = runId;
  build(async () => {
    if (id !== runId) return;
    const { attract } = await import('./app/attract.js');
    const ch = prepare({ id: 'attract', n: 0, i: 0, title: '' }, attract), g = new Director(ch, 0, await loadLayout(ch.scenes[0].set)); g.start();
    if (id !== runId) return; await stage.load(g); if (id !== runId) return;
    demo = g; stage.noBars = true;
  }).catch(e => console.warn(e));
}
function drop() { runId++; link.leave(); voices.stop(); if (game) game.ch.leave?.(); game = null; result = null; stopT = slowT = 0; isLeague = false; }
function toTitle() { autosave(); drop(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play'); startDemo(); }
function refresh() {
  const d = progress.data, w = where(d), c = CHAPTERS[w.ch];
  $('playlabel').textContent = begun() ? 'Continue' : 'Start';
  $('playsub').textContent = `${c.n}. ${c.title}`;
  $('chapsub').textContent = `${CHAPTERS.length} chapters, all open`;
  $('leaguesub').textContent = d.league ? `Best game ${d.league}` : prefs.live ? 'Bowl with up to three others' : 'Bowl against the regulars';
  $('record').textContent = begun() ? describe(d) : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
  document.body.dataset.cleared = countDone(d);
}
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function openSelect() {
  const at = game && !isLeague ? game.ch.i : where(progress.data).ch;
  if (game) { autosave(); drop(); progress.menu(); }
  show('select'); sound.score('theme'); startDemo();
  const d = progress.data, box = $('chaplist'); box.textContent = ''; $('selcount').textContent = `${countDone(d)} / ${CHAPTERS.length}`;
  for (const A of ACTS) {
    const ol = el('ol'); box.append(el('h3', '', A.title), ol);
    for (const c of CHAPTERS.filter(c => c.act === A.id)) {
      const li = el('li', (isDone(d, c.i) ? 'done ' : '') + (c.i === at && begun() ? 'here' : '')), b = el('button'); b.dataset.ch = c.i;
      b.append(el('em', '', String(c.n)), el('b', '', c.title), el('small', '', c.blurb), el('i', '', `${clock(c.film[0])} – ${clock(c.film[1])}`));
      b.onclick = async () => {
        sound.play('ui');
        if (li.querySelector('.scenes') || QUICK) return launch(c.i, 0);
        const ch = await loadChapter(c.i).catch(() => null);
        if (!ch || ch.scenes.length < 2) return launch(c.i, 0);
        box.querySelector('.scenes')?.remove();
        const row = el('div', 'scenes');
        ch.scenes.forEach((s, i) => { const k = el('button', i ? '' : 'primary', i ? s.title : `▶ ${s.title}`); k.dataset.sc = i; k.onclick = () => { sound.play('ui'); launch(c.i, i); }; row.append(k); });
        li.append(row); if (!coarse) row.firstChild.focus();
      };
      li.append(b); ol.append(li);
    }
  }
  document.querySelector(`[data-ch="${at}"]`)?.scrollIntoView({ block: 'center' }); focus('back');
}

// ---------------------------------------------------------------- flow
const hooks = id => ({
  dur: QUICK ? undefined : l => voices.dur(l),
  busy: s => voices.busy(s),
  beat: () => (game && sound.cur?.n === game.music ? sound.musicTime() : null),
  on: (e, x) => { if (id === runId && game) handle(game, e, x); },
});

async function enter(id, getCh, si, o = {}) {
  try {
    const ch = await getCh(); if (id !== runId) return;
    si = clamp(si, 0, ch.scenes.length - 1);
    const sc = ch.scenes[si];
    if (!QUICK) sound.warm(sc.music);
    await build(async () => {
      if (id !== runId) return;
      if (perf.down && prefs.quality === 'auto') { autoQ = perf.down; perf.down = null; makeView(autoQ); applyPrefs(); await view.init(); }
      const [layout] = await Promise.all([loadLayout(sc.set), !QUICK && (!isLeague || Object.keys(ch.blocks).length) && voices.id !== ch.id ? voices.load(ch.id, T.voiceWaitSec) : null]);
      if (id !== runId) return;
      const pending = [], h = hooks(id);
      const g = new Director(ch, si, layout, { ...h, on: (e, x) => pending.push([e, x]) }, { assist: prefs.assist, autoTalk: prefs.auto || AUTO, quick: QUICK, aspect: innerWidth / innerHeight, ...o });
      g.start();
      if (g.mode === 'end') { game = g; queueMicrotask(() => id === runId && ended(g)); return; }
      stage.noBars = false; await stage.load(g); if (id !== runId) return;
      game = g; g.h = h; acc = 0; last = performance.now(); result = null;
      hud.reset(isLeague ? ch.title : `${ch.n}. ${ch.title}`);
      document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
      if (screen !== 'paused') show('play'); loading(false);
      if (!isLeague) {
        if (o.resumed) hud.banner(`${ch.n}. ${ch.title}`, sc.title, 'Picking up where you left off', 3);
        else if (!sc.quiet) hud.banner(si === 0 ? `Chapter ${ch.n}` : ch.title, si === 0 ? ch.title : sc.title, si === 0 && sc.title !== ch.title ? sc.title : '', QUICK ? 0.5 : 3.4);
        autosave();
        const nx = ch.scenes[si + 1]; if (nx && !QUICK) setTimeout(() => { if (game === g) { S.preload(nx).catch(() => {}); sound.warm(nx.music); } }, 6000);
      }
      sound.score(g.music); attach();
      for (const [e, x] of pending) if (e === 'line' || e === 'ahead' || e === 'game' || e === 'cueLine' || e === 'banner' || e === 'cue' || e === 'toast') handle(g, e, x);
      stamp(g);
    });
  } catch (e) { console.error(e); if (id === runId) fail('This scene failed to load. Check your connection and try again.'); }
}
function launch(ci, si = 0, o = {}) {
  const c = CHAPTERS[clamp(ci, 0, CHAPTERS.length - 1)], fresh = !o.carry;
  if (fresh) { drop(); heard = []; if (!AUTO) progress.start(MODE); show('loading'); }
  else { voices.stop(); game = null; result = null; input.enabled = false; input.clear(); }
  demo = null; loading(true, `Chapter ${c.n}`, c.title);
  enter(runId, () => loadChapter(c.i), si, o);
}
function launchLeague() {
  drop(); demo = null; isLeague = true; heard = []; const id = runId;
  show('loading'); loading(true, 'League Night', 'Finding a lane');
  enter(id, async () => {
    const { league, LEAGUE } = await import('./bowl/league.js');
    const def = league({ link, live: prefs.live, best: progress.data.league, seed: 1 + Math.floor(Math.random() * 99999), quick: QUICK,
      board: { start: () => { if (!AUTO) progress.start(LEAGUE); }, finish: s => { if (!AUTO) progress.finish(s > 0 && !prefs.assist ? s : null, recordLeague(progress.data, s)); } } });
    return prepare({ id: 'league', n: 0, i: 63, title: 'League Night' }, { noMellow: true, ...def });
  }, 0);
}
function again(ahead) {
  const g = game; if (!g) return;
  if (isLeague) return launchLeague();
  const r = g.resume(ahead); launch(g.ch.i, g.si, { ...r, carry: true, fails: ahead ? 0 : g.fails + (g.mode === 'fail' ? 1 : 0) });
}
function ended(g) {
  const ch = g.ch;
  if (g.si + 1 < ch.scenes.length) return launch(ch.i, g.si + 1, { carry: true, score: g.score, mellow: g.mellow, stats: g.stats, flags: g.flags });
  if (isLeague) return toTitle();
  const score = Math.min(20000, g.score + T.scoreChapter), d = progress.data, best = score > d.best && d.best > 0;
  if (!AUTO) { forget(); progress.finish(!prefs.assist ? score : null, record(d, ch.i, score, g.stats.found)); }
  net.n.c++; link.flush(); sound.play('done');
  const nx = CHAPTERS[ch.i + 1], st = g.stats, tries = st.perfect + st.good + st.miss;
  showResult({ won: true, score, kicker: best ? 'Personal best' : `Chapter ${ch.n} complete`, title: ch.title, go: nx ? 'Continue' : 'Finish',
    rows: [['Nailed it', st.perfect], ['Good timing', tries ? `${st.perfect + st.good} of ${tries}` : ''], ['Things found', st.found]], next: nx ? `Next: ${nx.title}` : 'That’s the whole story.' });
}
function showResult(r) {
  result = r; r.t = 0; voices.stop();
  $('result').classList.toggle('lost', !r.won); $('result').dataset.won = r.won ? '1' : '0'; $('result').dataset.score = r.score || 0;
  $('rkicker').textContent = r.kicker; $('rtitle').textContent = r.title; $('rnext').textContent = r.next;
  $('rstats').replaceChildren(...(r.rows || []).filter(x => x[1]).flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('rgo').textContent = r.go; $('ralt').hidden = !!r.won; $('rscore').textContent = '0';
  if (screen === 'loading') show('play'); loading(false);
  hud.vis('result', true); hud.cls('hud', 'over', true); hud.clearMarks(); input.enabled = false; syncInput(); focus('rgo');
}
function onward() {
  if (!result || !game) return;
  if (!result.won) return again(false);
  const n = game.ch.i + 1; if (n < CHAPTERS.length) launch(n, 0); else ending();
}
function ending() {
  drop(); progress.menu(); const d = progress.data;
  $('estats').replaceChildren(...[['Chapters played', `${countDone(d)} / ${CHAPTERS.length}`], ['Total score', fmt(d.total)], ['Best chapter', fmt(d.best)], ['Things found', fmt(d.found)]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)]));
  show('ending'); sound.score('credits'); focus('eleague'); startDemo();
}
function pause() {
  if (screen !== 'play' || !game) return;
  const here = sceneKey(game.ch.i, game.si), others = isLeague ? [] : [...net.peers.values()].filter(p => p.scene !== here && CHAPTERS[p.ch]);
  autosave(); link.leave(); voices.pause();
  $('pausekicker').textContent = isLeague ? 'League Night' : `${game.ch.n}. ${game.ch.title}`;
  $('pausenote').textContent = [game.hud.goal || game.sc.title, isLeague || AUTO ? '' : 'Your place is saved.'].filter(Boolean).join(' · ');
  $('follow').replaceChildren(...others.slice(0, 3).map(p => { const b = el('button', '', `Join ${p.name}: ${CHAPTERS[p.ch].title}`); b.onclick = () => launch(p.ch, p.sc, { until: p.mark - 1 }); return b; }));
  $('skipstep').hidden = isLeague || !!result; $('restart').hidden = !!result?.won; $('log').hidden = isLeague;
  show('paused'); focus('resume');
}
function resume() { if (screen !== 'paused') return; show('play'); last = performance.now(); acc = 0; voices.resume(); attach(); if (result) { input.enabled = false; focus('rgo'); } }

function handle(g, e, x) {
  stage.handle(e, x); hud.handle(e, x);
  switch (e) {
    case 'line': voices.say(x); heard.push({ who: x.name, text: x.line.text }); if (heard.length > 200) heard.shift(); break;
    case 'ahead': voices.warm(x); break;
    case 'cueLine': voices.warm([x.line]); break;
    case 'hush': voices.stop(); break;
    case 'sfx': sound.play(x.n, x.v, x.r); hud.caption(CAPTIONS[x.n]); break;
    case 'music': sound.score(x); break;
    case 'mark': saveT = 0; break;
    case 'goal': sound.play('goal', 0.5); break;
    case 'judge': if (x.q) { net.n.d++; input.rumble(x.q === 2 ? 0.4 : 0.2, 40); } else input.rumble(0.3, 90); break;
    case 'use': net.n.d++; link.flush(); input.rumble(0.2, 30); break;
    case 'shake': input.rumble(x, 150); break;
    case 'rumble': input.rumble(x.k, x.ms); break;
    case 'slow': if (prefs.motion > 0.3) { slowT = x.sec; slowK = x.k; } break;
    case 'freeze': stopT = x.sec; break;
    case 'game': if (!AUTO) { hud.hint(hintFor(g, input.device, prefs.keys), taught.has(x.kind) ? 3.5 : 8); taught.add(x.kind); } break;
    case 'gameEnd': hud.hint(''); break;
  }
}

// ---------------------------------------------------------------- company
const net = { peers: new Map(), n: { d: 0, c: 0, k: 0, o: 0 } };
const steady = k => { if (game && !isLeague) { game.chill(0.25 * k); if (game.game?.left) game.game.left += 10 * k; } };
const session = {
  mode: MODE, hz: () => (net.peers.size ? T.sendHz : 1),
  state: () => (game && !isLeague ? encode(game, net.n) : null),
  on: {
    status: s => { if (s !== 'live') net.peers.clear(); netLabel(); },
    reset: s => { net.peers.clear(); net.n = { d: s?.d || 0, c: s?.c || 0, k: s?.k || 0, o: 0 }; },
    view(v, first, others) {
      const seen = new Set();
      for (const m of others) {
        seen.add(m.seatId); const q = decode(m.state); let p = net.peers.get(m.seatId);
        if (!p) { net.peers.set(m.seatId, p = { id: m.seatId, name: buddyName(m.name), buf: [], seq: -1, speed: 0, ...q }); if (!first) hud.feed(`${p.name} dropped by`); }
        if (m.seq !== p.seq) { p.seq = m.seq; if (q.scene !== p.scene) { p.buf = []; Object.assign(p, q); } p.buf.push({ t: v.serverMs, ...q }); if (p.buf.length > 8) p.buf.shift(); Object.assign(p, { act: q.act, mark: q.mark, mask: q.mask }); }
      }
      for (const [id, p] of net.peers) if (!seen.has(id)) { net.peers.delete(id); hud.feed(`${p.name} headed out`); }
    },
    world(b, a) {
      if (!a) return;
      if (b.rounds > a.rounds && b.by !== link.seat) { steady(1); hud.feed(`${net.peers.get(b.by)?.name || 'Someone'} bought a round`); sound.play('aid'); }
      if (b.glows > a.glows) { steady(2); hud.feed('Good vibes all round'); sound.play('done', 0.5); }
      if (b.toast.live && (!a.toast.live || a.toast.n !== b.toast.n)) { hud.feed('Somebody’s calling a toast'); sound.play('clink'); }
      if (!b.toast.live && b.toast.n && (a.toast.live || a.toast.n !== b.toast.n) && b.toast.ok && game) { game.award(100); steady(1); hud.feed('Cheers! +100'); sound.play('cheer', 0.6); }
    },
    event(e, seat) { const p = net.peers.get(seat); if (p) { p.emote = 1.6; p.gesture = ['wave', 'cheer', 'shrug', 'toast'][e.k]; } },
  },
};
function attach() { if (!prefs.live || !game) return netLabel(); const s = isLeague ? game.ch.session : session; if (s) link.attach(s); netLabel(); }
function aid() {
  if (!game || screen !== 'play' || isLeague || !link.live || !net.peers.size) return;
  const w = link.world;
  if (w?.toast.live && !w.toast.by.includes(link.seat) && net.n.o !== w.toast.n) { net.n.o = w.toast.n; link.flush(); hud.feed('You raise your glass'); sound.play('clink'); return; }
  if (aidCd > 0) return sound.play('deny');
  net.n.k++; link.flush(); aidCd = T.aidCooldownSec; hud.feed('This round’s on you'); sound.play('aid'); link.emit({ k: EV.cheer });
}
function netLabel() {
  if (!game) return;
  const s = link.status, n = isLeague ? Math.max(0, (link.view?.members.filter(m => m.online).length || 1) - 1) : net.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live'); hud.data('peers', n);
  const w = link.world, on = s === 'live' && n > 0 && !!w && !isLeague; hud.vis('party', on); if (!on) return;
  hud.bar('vibes', w.vibes / NET.goal);
  const here = sceneKey(game.ch.i, game.si), key = here + '|' + [...net.peers.values()].map(p => p.id + ':' + p.scene).join();
  if (key !== netLabel.key) { netLabel.key = key; $('roster').replaceChildren(...[...net.peers.values()].map(p => { const li = el('li', p.scene === here ? 'here' : ''); li.append(el('span', '', p.name), el('span', '', p.scene === here ? 'here' : `Ch. ${p.ch + 1}`)); return li; })); }
  const t = w.toast, joined = t.live && (t.by.includes(link.seat) || net.n.o === t.n), k = input.device === 'keys' ? ` (${keyName(prefs.keys.aid[0])})` : '';
  hud.cls('aid', 'toast', t.live && !joined);
  hud.text('aid', t.live ? (joined ? `Cheers ${t.by.length}/${t.need}` : `Join the toast${k}`) : aidCd > 0 ? `Next round in ${Math.ceil(aidCd)}` : `Buy a round${k}`);
  $('aid').disabled = t.live ? joined : aidCd > 0;
}
function peersHere(dt) {
  if (!link.live || isLeague) return game?.peers || [];
  const at = link.now() - T.interpSec * 1000, here = sceneKey(game.ch.i, game.si), out = [];
  for (const p of net.peers.values()) {
    const b = p.buf; if (!b.length || p.scene !== here) continue;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > at) i--;
    const B = b[i], A = b[Math.max(0, i - 1)], u = B.t > A.t && Math.hypot(B.x - A.x, B.z - A.z) < 30 ? clamp((at - A.t) / (B.t - A.t), 0, 1) : 1;
    const x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u;
    if (dt > 0) p.speed += (Math.min(20, Math.hypot(x - p.x, z - p.z) / dt) - p.speed) * Math.min(1, dt * 8);
    p.x = x; p.z = z; p.y = A.y + (B.y - A.y) * u; p.ry = A.ry + wrap(B.ry - A.ry) * u;
    if (p.mark === game.markAt + 1 && p.mask && game.free) game.shared = (game.shared || 0) | p.mask;
    if (p.act !== ACT.hidden && game.free) out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t; perf.t = perf.n = 0; let d = view.dynScale || 1;
  const low = coarse ? 26 : 38, high = coarse ? 50 : 57;
  if (fps < low && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps < 20 && d <= 0.6 && autoQ !== 'low') { if (++perf.slow > 3) { perf.slow = 0; perf.down = autoQ === 'high' ? 'medium' : 'low'; } }
  else if (fps > high && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; perf.slow = 0; }
  if (d !== (view.dynScale || 1)) { view.dynScale = d; view.resize(); }
}
function stamp(g) { hud.data('chap', g.ch.i); hud.data('scene', g.si); hud.data('mark', g.markAt); hud.data('score', g.score); hud.data('mellow', g.mellow.toFixed(2)); hud.data('voiced', voices.played); hud.data('game', g.game?.kind || ''); hud.data('mode', g.mode); hud.data('lens', Math.round(stage.fov)); hud.data('cam', Number.isFinite(stage.pos.x + stage.pos.y + stage.pos.z + stage.at.x + stage.at.y + stage.at.z) ? 1 : 0); }
function draw(dt) { view.render(dt); if (!view.post) $('veil').style.opacity = view.grade.fade.toFixed(2); }

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.25);
  input.pollPad(dt);
  if (demo && stage.g === demo && ['title', 'ending', 'select'].includes(screen)) { demo.update(dt, {}); stage.update(dt); draw(dt); adapt(raw); return; }
  if (screen !== 'play' || !game || stage.g !== game) return;
  const g = game, h = 1 / T.stepHz;
  const [lx, ly] = input.takeLook(dt); if (input.mode === 'walk') stage.look(lx, ly);
  if (input.zoom) { stage.zoom = clamp(stage.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  stage.autoFollow = AUTO || input.device !== 'keys';
  let speed = QUICK ? 8 : 1;
  if (slowT > 0) { slowT -= dt; speed *= slowK; } if (stopT > 0) { stopT -= dt; speed = 0; }
  acc += dt * speed; let n = 0; const maxN = QUICK ? 160 : 15;
  try {
    while (acc >= h - 1e-6 && n++ < maxN) {
      if (!result) syncMode(g);
      g.update(h, result ? {} : AUTO ? pilot(g, { pace: QUICK ? 0.1 : Infinity }) : input.read()); acc -= h;
      if (game !== g) return;
    }
  } catch (e) { console.error(e); drop(); return fail('Something went wrong in this scene. Your progress is saved.'); }
  if (n >= maxN) acc = 0;
  if (g.mode === 'end' && !result) { ended(g); if (game !== g) return; }
  if (g.mode === 'fail' && !result && g.failT * 1000 > (QUICK ? 0 : T.retryDelayMs)) {
    if (AUTO) return again(g.fails >= 2);
    showResult({ won: false, kicker: 'That got away from you', title: g.why, next: g.fails ? 'Each try is a little more forgiving.' : 'Have another go, or let it slide.', go: 'Try again' });
  }
  aidCd = Math.max(0, aidCd - dt); link.update(dt);
  if ((netT -= dt) <= 0) { netT = 0.25; netLabel(); stamp(g); }
  if ((saveT -= dt) <= 0) autosave();
  if (result) { result.t += dt; const k = Math.min(1, result.t / 0.8); hud.text('rscore', fmt((result.score || 0) * (1 - (1 - k) ** 3))); if (QUICK && result.t > 1.5 && result.won) return onward(); }
  const was = input.mode; syncInput();
  if (was !== 'walk' && input.mode === 'walk' && !AUTO) { hud.hint(hintFor(g, input.device, prefs.keys), taught.has('walk') ? 0 : 7); taught.add('walk'); }
  stage.level = voices.level;
  sound.update(result ? null : { amb: g.amb, indoor: g.w.indoor, loops: g.loops, walk: g.free ? g.me.b.speed : 0, g }, dt);
  stage.update(dt * (slowT > 0 ? slowK : 1), peersHere(dt));
  draw(dt);
  const cur = g.dlg || g.bg;
  hud.update(g, dt, input.device, stage, !!cur?.line && prefs.voice > 0 && !prefs.muted && !!sound.c && voices.dur(cur.line) > 0);
  adapt(raw);
}
const syncMode = g => { if (g.ctl !== input.mode) syncInput(); };

// ---------------------------------------------------------------- settings
function pickQuality() {
  if (coarse) return ios || ((navigator.hardwareConcurrency || 4) >= 8 && (navigator.deviceMemory || 8) >= 6) ? 'medium' : 'low';
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(r)) return 'low';
    if (/intel/i.test(r) && !/arc/i.test(r)) return 'medium';
  } catch { /* fall through */ }
  return 'high';
}
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? (TRAILER ? 'high' : autoQ) : prefs.quality);
function makeView(q) {
  if (view) { const old = $('scene'); stage.unload(); old.replaceWith(old.cloneNode()); try { view.r.dispose(); view.r.forceContextLoss(); } catch { /* gone */ } }
  const c = $('scene'); view = new V.View(c, q); c.dataset.quality = q;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (c.isConnected) fail('The graphics context was lost. Reload to carry on; your progress is saved.'); });
  stage = new S.Stage(view); stage.voices = voices || null;
}
function applyPrefs() {
  Object.assign(stage.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply(); if (prefs.voice <= 0) voices.stop();
  if (game) { game.assist = prefs.assist; game.autoTalk = prefs.auto || AUTO; }
}
async function setQuality() {
  params.delete('q'); const q = wantQuality(); if (q === view.qname) return;
  const g = game; loading(true, 'Settings', 'Adjusting the picture');
  await build(async () => { demo = null; makeView(q); applyPrefs(); await view.init(); if (g && game === g) await stage.load(g); }).catch(e => { console.error(e); fail('The picture could not be changed. Reload to carry on.'); });
  loading(false); if (!g) startDemo();
}
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => set(k, +i.value); };
  const toggle = (k, label) => { const f = () => { b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); }; const b = row(label, el('button')); b.id = 'o-' + k; f(); b.onclick = e => { e.preventDefault(); set(k, !prefs[k]); f(); }; };
  o.append(el('h3', '', 'Sound')); range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  o.append(el('h3', '', 'Story')); toggle('subs', 'Subtitles'); toggle('auto', 'Dialogue moves on by itself'); toggle('captions', 'Captions for sounds'); range('text', 'Text size', 0.85, 1.4);
  toggle('assist', 'Take it easy (gentler timing, no limits)'); toggle('hints', 'Show hints');
  o.append(el('h3', '', 'Picture'));
  const cap = l => l[0].toUpperCase() + l.slice(1), s = row('Graphics quality', el('select')); s.id = 'o-quality';
  for (const l of LEVELS) if (l !== 'min' || prefs.quality === 'min') { const op = el('option', '', l === 'auto' ? `Automatic (${cap(autoQ)})` : cap(l)); op.value = l; s.append(op); }
  s.value = prefs.quality; s.onchange = () => { set('quality', s.value); setQuality(); };
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion');
  o.append(el('h3', '', 'Controls')); range('sens', 'Look sensitivity', 0.3, 2.5, 0.1); toggle('invert', 'Invert look'); toggle('toggleRun', 'Toggle hurrying'); toggle('rumble', 'Vibration');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) { const b = row(label, el('button', '', prefs.keys[a].map(keyName).join(' / '))); b.onclick = e => { e.preventDefault(); b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; }; }
    row('Restore default keys', el('button', '', 'Reset')).onclick = e => { e.preventDefault(); prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); };
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' '), 'Left thumb', 'Left stick'], ['Look', `Drag, ${k('lookL')} ${k('lookR')}`, 'Drag the right side', 'Right stick'],
    ['Act, speak, continue', `${k('act')}, click`, 'Tap', 'A'], ['Second action', k('alt'), 'Second button', 'X'], ['Hurry', k('run'), 'Push the stick far', 'RT'], ['Choose', '1 2 3', 'Tap', 'D-pad, A'],
    ['Skip conversation', k('skip'), 'Skip', 'Y'], ['Buy a round', k('aid'), 'Buy a round', 'LB'], ['Pause', k('pause'), 'Pause button', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}
function openLog() { $('logbody').replaceChildren(...(heard.length ? heard.map(l => { const p = el('p'); p.append(el('b', '', l.who), l.text); return p; }) : [el('p', 'note', 'Nothing said yet.')])); $('dlg-log').showModal(); $('logbody').scrollTop = 1e9; }

function menu(a, i) {
  if (document.querySelector('dialog[open]')) return;
  if (a === 'back') { if (screen === 'play' && result) pause(); else if (screen === 'paused') resume(); else if (screen === 'select') toTitle(); return; }
  if (a === 'pad') {
    const root = screen === 'play' ? (result ? $('result') : $('choicelist')) : $(screen === 'paused' ? 'pausemenu' : screen); if (!root) return;
    const bs = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.getClientRects().length), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[at < 0 ? bs.length - 1 : (at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus();
    else if (i === 9 && screen === 'play') pause(); else if (i === 0) { if (at >= 0) bs[at].click(); else if (root.id === 'choicelist') bs[0]?.focus(); else bs[0]?.click(); }
    else if (i === 1 || i === 9) menu('back');
    return;
  }
  if (screen !== 'play' || !game) return;
  if (a === 'pause') pause(); else if (a === 'aid') aid(); else if (a === 'skip' && game.talking) { game.skipTalk = true; voices.stop(); }
}

function bindUi() {
  const on = (id, f, s = 'ui') => { $(id).onclick = e => { sound.play(s); f(e); }; };
  on('play', carryOn); on('chapters', openSelect); on('league', launchLeague); on('eleague', launchLeague); on('back', toTitle, 'back'); on('ehome', toTitle);
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); }); on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); }
  on('log', openLog);
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume, 'back');
  on('restart', () => { const g = game; if (isLeague) launchLeague(); else { show('play'); launch(g.ch.i, g.si, { carry: true, flags: g.flags }); } });
  on('skipstep', () => { show('play'); again(true); });
  on('quit', toTitle); on('tochapters', openSelect);
  on('rgo', onward); on('ralt', () => again(true)); on('rquit', openSelect);
  $('aid').onclick = () => { aid(); $('aid').blur(); netLabel(); };
  $('skip').onclick = () => { $('skip').blur(); menu('skip'); };
  $('prompt').onclick = () => { $('prompt').blur(); if (screen === 'play') input.tap('act'); };
  $('docclose').onclick = () => { if (screen === 'play') input.tap('act'); };
  $('cue').addEventListener('pointerdown', e => { e.preventDefault(); if (input.enabled) input.tap('act'); });
  $('cue').onclick = e => { if (e.detail === 0 && input.enabled) input.tap('act'); };
  hud.onPick = i => { input.pick = i; };
  input.onMenu = menu; input.onDevice = () => syncInput();
  const suspend = () => { input.clear(); autosave(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && screen === 'play') attach(); } });
}
function resize() { view.resize(); hud.resize(); if (game) game.aspect = innerWidth / innerHeight; }

async function boot() {
  try {
    if (TRAILER) window.__capture = 1;
    [V, S] = await Promise.all([import('./gfx/view.js'), import('./app/stage.js')]);
    autoQ = pickQuality();
    try { makeView(wantQuality()); } catch (e) { console.warn(e); return fail('This game needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    await view.init();
  } catch (e) { console.error(e); return fail('The game failed to load. Check your connection and try again.'); }
  hud = new Hud(prefs); input = new Input(prefs); input.attach($('surface')); input.attach($('track')); input.bindTouch($('touch'));
  sound = new Sound(prefs); voices = new Voices(sound); stage.voices = voices; link = new Link();
  sound.onReady = () => { const s = game && (game.dlg || game.bg); if (s?.line && screen === 'play' && !s.over) { s.dur = game.length(s.line); s.t = 0; voices.say(s); } };
  applyPrefs(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 300));
  if (TRAILER) { const { installTrailer } = await import('./app/trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, stage, hud, voices, draw }); return; }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('big-lebowski', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const ch = params.has('ch') ? chapterIndex(params.get('ch')) : -1;
  if (ch >= 0) launch(ch, parseInt(params.get('s'), 10) || 0, { until: params.has('m') ? parseInt(params.get('m'), 10) : -1 });
  else if (params.has('league')) launchLeague();
  else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Best chapter', 'league-v1': 'Best league game' }, describe, apply: (_, reset) => { if (reset) forget(); refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || AUTO) window.BL = { get game() { return game; }, get screen() { return screen; }, get demo() { return demo; }, get progress() { return progress.data; }, get view() { return view; }, get stage() { return stage; }, hud, input, link, net, prefs, sound, voices, launch, launchLeague, override, loadChapter, autosave, carryOn, again, T, CHAPTERS, pilot };
}
boot();
