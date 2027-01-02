// Boot, screens and the main loop.
import { T } from '../core/tuning.js';
import { CHAPTERS, BARKS } from '../core/story.js';
import { ACTS, missionFor } from '../core/missions.js';
import { Sim } from '../core/sim.js';
import { Bot } from '../core/bot.js';
import { Campaign, CAMPAIGN, isDone, markDone, countDone, unpackFlags, holdSec } from '../core/campaign.js';
import { makeContract, contractMission, resolveMonth, missionDM, ADV, REFITS } from '../core/contract.js';
import { N, LIMITS, SIGNALS, blank, validSave } from '../core/net.js';
import { Operation, LocalHub, Peers } from '../core/op.js';
import { CODEX } from '../core/codex.js';
import { WEAPONS } from '../core/units.js';
import { clamp, damp, wrap, yawTo, fwdX, fwdZ, dist2 } from '../core/util.js';
import { Renderer, QUALITY } from './gfx/render.js';
import { View, loadAssets } from './gfx/view.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Hud, fmt } from './hud.js';
import { Sound } from './audio.js';
import { Voice } from './voice.js';
import { Link } from './live.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const clone = o => JSON.parse(JSON.stringify(o));
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 plays a shortened game on autopilot for automated tests and saves nothing.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');

// ------------------------------------------------------------ preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const PREF = 'hammers-slammers.prefs-v1', FALLBACK = 'hammers-slammers.quality-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { quality: 'auto', difficulty: 'regular', voice: 0.9, music: 0.6, sfx: 0.8, muted: false, subtitles: true, captions: false, auto: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, rumble: true,
  sens: 1, invert: false, mouseLook: true, holdFire: true, autoFire: false, assist: true, speed: 1, textSize: 1, hints: true, online: true, keys: clone(DEFAULT_KEYS) };
const RANGES = { voice: [0, 1], music: [0, 1], sfx: [0, 1], shake: [0, 1], flash: [0, 1], sens: [0.3, 2.5], speed: [0.5, 1], textSize: [0.85, 1.4] };
{ const s = TRAILER ? null : store.get(PREF);
  if (s && typeof s === 'object') {
    for (const k in prefs) if (k !== 'keys' && typeof s[k] === typeof prefs[k]) prefs[k] = RANGES[k] ? clamp(s[k], ...RANGES[k]) : s[k];
    for (const k in DEFAULT_KEYS) if (Array.isArray(s.keys?.[k]) && s.keys[k].every(c => typeof c === 'string')) prefs.keys[k] = s.keys[k].slice(0, 2);
  }
  if (prefs.quality !== 'auto' && !QUALITY[prefs.quality]) prefs.quality = 'auto';
  if (!T.difficulty[prefs.difficulty]) prefs.difficulty = 'regular'; }

// ------------------------------------------------------------ progress
let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.checkpoint(d); }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };
const record = o => { const d = { ...progress.data }; for (const k in o) d[k] = clamp(Math.floor(o[k]) || 0, 0, LIMITS[k]); return d; };
const save = o => { if (!AUTO) progress.checkpoint(record(o)); };
const finishRun = (score, o) => { const d = record(o); progress.finish(score, d); progress.checkpoint(d); };
const describe = d => `${countDone(d)}/${CHAPTERS.length} missions · ${CHAPTERS[d.ch]?.title || ''} · ${fmt(d.kills)} kills`;
const started = d => d.ch > 0 || d.step > 0 || d.line > 0 || d.d0 > 0 || d.d1 > 0;

// ------------------------------------------------------------ state
let R, view, hud, input, sound, voice, link;
let screen = 'loading', mode = 'none', camp = null, sim = null, bot = null, op = null, hub = null, peers = null, contract = null;
let run = 0, acc = 0, last = 0, stopT = 0, slowT = 0, surgeT = 0, endT = 0, barkT = 5, idleT = 0, sig = 0, heat = 0, chatter = null, chatterQ = [], taught = {}, deaths = 0, lastBark = {}, govT = 0, govN = 0, govS = 0;
const aim = { x: 0, y: 0, z: 0, target: null, sx: 0, sy: 0 };
let lockT = null, zoomOn = false;

function loading(on, text) {
  const l = $('loading'); if (text) $('loadtext').textContent = text; clearTimeout(loading.h);
  if (on) { l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; }
  else { delete document.body.dataset.loading; l.classList.add('done'); loading.h = setTimeout(() => { l.hidden = true; }, 350); }
}
function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

const fighting = () => mode === 'contract' || mode === 'op' || (mode === 'camp' && camp?.mode === 'fight');
function show(name) {
  screen = name; document.body.dataset.screen = name; layout();
}
function layout() {
  const play = screen === 'play', f = fighting(), story = mode === 'camp' && camp && (camp.mode === 'talk' || camp.mode === 'choice');
  const D = document.body.dataset; D.mode = mode === 'camp' ? camp.mode : mode; D.ch = camp ? camp.ci : -1; D.step = camp ? camp.step : 0;
  $('title').hidden = screen !== 'title'; $('pausemenu').hidden = screen !== 'paused'; $('result').hidden = screen !== 'result';
  $('hud').hidden = !(f && (play || screen === 'paused')); $('story').hidden = !(story && play);
  const live = play && f;
  if (input.enabled !== live) { input.enabled = live; input.clear(); sim?.clearInput(); if (!live) input.unlock(); }
  const touch = input.device === 'touch';
  document.body.classList.toggle('touch', touch); $('touch').hidden = !(live && touch); hud.arrange();
}

const PADK = { fire: 'RT', alt: 'LT', jink: 'A', sweep: 'X', arty: 'Y', zoom: 'LB', lock: 'B', signal: 'RB' };
const MOUSEK = { fire: 'LMB', alt: 'RMB' };
const keyFor = a => input.device === 'pad' ? PADK[a] || '' : input.device === 'touch' ? { fire: 'Fire', alt: sim?.player.main.w.kind === 'auto' ? 'Missile' : 'Tri', jink: 'Jink', sweep: 'Sweep', arty: 'Barrage' }[a] || '' : MOUSEK[a] || keyName(prefs.keys[a][0]);

function applyPrefs() {
  document.documentElement.style.setProperty('--ts', prefs.textSize);
  if (view) { view.shakeK = prefs.shake; view.flashK = prefs.flash; if (view.fx) view.fx.flashK = prefs.flash; }
  T.on.aimAssist = prefs.assist;
  sound?.apply(); $('autob').setAttribute('aria-pressed', prefs.auto);
  if (!TRAILER && !QUICK) store.set(PREF, prefs);
}

// ------------------------------------------------------------ flow
function stop() {
  run++; link.leave(); voice.stop(); input.unlock();
  camp = sim = bot = op = hub = peers = contract = null; mode = 'none'; lockT = null; zoomOn = false; surgeT = 0; stopT = slowT = 0; chatter = null; chatterQ = []; endT = 0; deaths = 0; acc = 0;
  hud.scoreOverride = undefined; view.cam.mode = 'chase'; view.cam.side = 0; view.cam.aimZoom = 0; view.hideMarks = false;
}
async function deploy(s, text) {
  const id = run; loading(true, text);
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  try { await view.load(s); } catch (e) { console.warn(e); if (id === run) fail('The battlefield could not be loaded. Check your connection and try again.'); return false; }
  if (id !== run) return false;
  view.fx.onThunder = () => setTimeout(() => sound.play('thunder', 0.6), 600);
  loading(false); return true;
}
function enterFight(title) {
  hud.setup(sim, Object.fromEntries(Object.keys(ACTIONS).map(a => [a, keyFor(a)])), title);
  view.cam.mode = 'chase'; view.cam.side = 0; view.hideMarks = false; view.snap(); lockT = null; zoomOn = false; idleT = 0;
  peers = new Peers(sim, op ? op.c : undefined);
  if (AUTO) bot = new Bot(sim, { skill: 1 });
  if (prefs.online && !QUICK) link.attach();
  netLabel();
}

async function toTitle() {
  const keep = sim && view.sim === sim;
  stop(); progress.menu(); mode = 'attract';
  if (keep) { sim = view.sim; attract(sim); }
  refresh();
  if (!keep) { show('deploy'); await startAttract(); if (mode !== 'attract') return; }
  refresh(); show('title');
  $('play').focus({ preventScroll: true });
}
function attractMission() { const m = missionFor(CHAPTERS.findIndex(c => c.id === 'pohwiel')); m.allies = ['tank', 'car', 'tank']; m.phases = [{ k: 'move', goal: '', foes: {} }, { k: 'move', goal: '', foes: {} }, { k: 'move', goal: '', foes: {} }]; return m; }
async function startAttract() {
  const s = new Sim(attractMission(), { god: true });
  if (!await deploy(s, 'Spinning up the fans')) return;
  sim = s; attract(s);
}
function attract(s) {
  for (const u of s.units) if (u.team === 1 || u.remote || u.puppet) { u.alive = false; u.gone = true; }
  s.shots.length = 0; s.events.length = 0; s.timers.length = 0; s.onNetDamage = null;
  if (!s.player.alive) { s.o.respawn = true; s.respawn(); }
  s.state = 'play'; s.god = true; s.o.manual = true; s.st = null; s.clearInput();
  bot = { update() { const P = s.player, W = s.world; const q = W.nearestS(P.x, P.z); this.dir ||= 1; if (q > W.length - 80) this.dir = -1; if (q < 60) this.dir = 1; const t = W.at(q + 50 * this.dir); const d = wrap(yawTo(t.x - P.x, t.z - P.z) - P.yaw); s.input.rel = false; s.input.steer = clamp(d * 2, -1, 1); s.input.throttle = 0.45; s.input.aim = { x: P.x + fwdX(P.yaw) * 100, y: P.y + 4, z: P.z + fwdZ(P.yaw) * 100 }; s.input.target = null; } };
  view.cam.mode = 'orbit'; view.cam.orbit = 2.4; view.cam.side = innerWidth > innerHeight ? 0.32 : 0; view.hideMarks = true; view.snap();
}
function refresh() {
  const d = progress.data, c = CHAPTERS[Math.min(d.ch, CHAPTERS.length - 1)], n = countDone(d);
  $('playt').textContent = started(d) ? 'Continue' : 'Enlist';
  $('plays').textContent = `${c.title} · ${c.world}`;
  $('chaps').textContent = `${n} of ${CHAPTERS.length} missions complete`;
  $('cons').textContent = d.cseed ? `${makeContract(d.cseed).world}, month ${d.cmon + 1}` : 'Generated wars, fought month by month';
}

// ------------------------------------------------------------ campaign
async function startChapter(ci, at) {
  stop(); const id = run; mode = 'camp';
  ci = clamp(ci, 0, CHAPTERS.length - 1);
  if (at && at.step >= CHAPTERS[ci].steps.length) at = { ...at, step: CHAPTERS[ci].steps.length - 1, line: 0 };
  voice.enter(CHAPTERS[ci].id);
  camp = new Campaign(ci, { step: at?.step || 0, line: at?.line || 0, pts: at?.pts || 0, flags: unpackFlags(progress.data.flags), difficulty: prefs.difficulty, quick: QUICK, god: AUTO, voiced: (l, t) => voice.held(l, t) });
  sim = camp.sim; show('deploy');
  if (!await deploy(sim, `Deploying to ${CHAPTERS[ci].world}`) || id !== run) return;
  progress.start('chapter-v1'); taught = {};
  const c = camp.ch; $('cardk').textContent = c.act < 5 ? `${ACTS[c.act].name} · ${c.year}` : ACTS[5].name; $('cardt').textContent = c.title; $('cards').textContent = c.world + (c.cfg.foe && c.cfg.foe !== 'none' ? ` · against ${c.cfg.foe}` : '');
  link.state.z = ci + 1;
  show('play'); pump();
  if (CHAPTERS[ci + 1]) setTimeout(() => { if (id === run) voice.load(CHAPTERS[ci + 1].id); }, 20000);
}
const chapterLabel = () => camp.ch.act < 5 ? `${camp.ci + 1}/${CAMPAIGN} · ${camp.ch.world}` : camp.ch.title;
function checkpoint() { if (camp && camp.mode !== 'done') save(camp.bookmark()); }

function pump() {
  if (!camp) return;
  for (const e of camp.events.splice(0)) {
    switch (e.t) {
      case 'step': checkpoint(); break;
      case 'line':
        if (view.cam.mode !== 'orbit') { view.cam.mode = 'orbit'; view.cam.orbit = 0.6; view.hideMarks = true; }
        $('card').hidden = e.k !== 'brief'; $('talk').hidden = false; $('choice').hidden = true;
        $('talk').classList.toggle('narr', !e.line.n); $('who').textContent = e.line.n || 'Chronicle'; $('line').textContent = e.line.x;
        if (camp.li > 0) checkpoint();
        voice.play(e.line); break;
      case 'choice':
        view.cam.mode = 'orbit'; view.hideMarks = true; $('card').hidden = true; $('talk').hidden = true; $('choice').hidden = false; $('ask').textContent = e.s.q;
        $('opts').replaceChildren(...e.s.opts.map((o, i) => el('button', { textContent: `${i + 1}. ${o.label}`, onclick: () => choose(i) })));
        voice.play(e.s.say); break;
      case 'retry': sim = camp.sim; rebind(sim); break;
      case 'fight': voice.stop(); if (view.cam.mode === 'orbit' || !peers || peers.sim !== sim) enterFight(chapterLabel()); idleT = 0; break;
      case 'say': hud.sub(e.line); voice.play(e.line, e.bark ? 'barks' : camp.ch.id, false); if (!e.bark && !['drummond', 'rook', 'ai', 'narr'].includes(e.line.v)) sound.play('radio', 0.4); break;
      case 'hush': hud.sub(null); break;
      case 'lost': voice.stop(); result({ lost: true, k: 'Knocked out', t: 'Vehicle lost', n: `${e.why || 'Your vehicle was destroyed'}. ${tip()}`, go: ['Retry objective', () => { camp.retry(); show('play'); pump(); }], alt: ['Skip objective', () => { show('play'); camp.skipFight(); pump(); }] }); break;
      case 'done': finishChapter(); break;
    }
  }
  layout();
}
// A press carried over from dialogue must not decide for the player.
function choose(i) { if (camp?.mode !== 'choice' || camp.t < T.choiceGuardSec) return; sound.play('confirm'); camp.choose(i); pump(); }
function rebind(s) { // same ground, fresh battle
  for (const e of view.ents.values()) view.drop(e); view.ents.clear(); view.sim = s; view.zones = []; peers = null;
}
const tip = () => ['Jink just before a red targeting line fires.', 'Keep your front armor toward the heaviest gun.', 'Call a barrage on dug-in positions.', 'Back off for a few seconds and the crew will patch the hull.', 'A sensor sweep marks targets for extra damage.'][Math.floor(Math.random() * 5)];

function finishChapter() {
  const c = camp, st = c.sim.stats, d = progress.data, score = Math.round(st.score), ci = c.ci;
  const lastMain = ci === CAMPAIGN - 1, lastAll = ci === CHAPTERS.length - 1, nx = lastMain || lastAll ? (lastMain ? 0 : ci) : ci + 1;
  voice.stop(); link.leave(); document.body.dataset.runs = +(document.body.dataset.runs || 0) + 1;
  if (!AUTO) finishRun(score > 0 && !c.skipped && prefs.speed === 1 ? Math.min(score, N.maxScore) : null, ({ ...markDone(d, ci), ch: nx, step: 0, line: 0, pts: 0, flags: c.bookmark().flags, best: Math.max(d.best, score), kills: d.kills + st.kills, spared: d.spared + st.spared }));
  result({ k: lastMain ? 'Campaign complete' : 'Mission complete', t: c.ch.title, n: lastMain ? 'You have ridden with the Slammers from Melpomone to Acrington. Detached duty and open contracts are still on offer.' : `${c.ch.world}${c.ch.act < 5 ? ', ' + c.ch.year : ''}`, stats: statRows(st),
    go: lastMain ? ['Detached duty', () => startChapter(CAMPAIGN)] : lastAll ? ['Open contracts', async () => { await toTitle(); openContracts(); }] : [`Next: ${CHAPTERS[ci + 1].title}`, () => startChapter(ci + 1)], alt: ['Replay', () => startChapter(ci)] });
}
const statRows = st => [['Score', fmt(st.score)], ['Destroyed', st.kills], ...(st.spared ? [['Surrenders accepted', st.spared]] : []), ['Accuracy', st.shots ? Math.round(Math.min(1, st.hits / st.shots) * 100) + '%' : '—'], ['Perfect dodges', st.dodges], ['Intercepts', st.intercepts], ['Time', `${Math.floor(st.time / 60)}:${String(Math.floor(st.time % 60)).padStart(2, '0')}`]];

function result(o) {
  $('result').classList.toggle('lost', !!o.lost); $('resk').textContent = o.k; $('rest').textContent = o.t; $('resn').textContent = o.n || '';
  $('ress').replaceChildren(...(o.stats || []).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
  $('resgo').textContent = o.go[0]; $('resgo').onclick = () => { sound.play('confirm'); o.go[1](); };
  $('resalt').hidden = !o.alt; if (o.alt) { $('resalt').textContent = o.alt[0]; $('resalt').onclick = () => { sound.play('click'); o.alt[1](); }; }
  show('result'); setTimeout(() => screen === 'result' && $('resgo').focus({ preventScroll: true }), 400);
}

// ------------------------------------------------------------ contracts
let offers = [];
const newSeed = () => 1 + Math.floor(Math.random() * 2e9);
let quickSave = null; // contract state while testing
const cdata = () => (AUTO ? (quickSave ||= { ...blank() }) : progress.data);
const csave = o => { if (AUTO) Object.assign(cdata(), o); else save(o); };
function sideBox(s, v, cls, extra) { return el('div', { className: 'side ' + cls }, el('div', { className: 'lbl', textContent: cls ? 'Opposition' : 'Client' }), el('b', { textContent: `${s.name} (${s.role})` }), el('div', { className: 'n', textContent: v }), el('small', { textContent: 'Strength' + (extra ? ' · ' + extra : '') }), el('ul', {}, ...s.adv.map(a => el('li', { textContent: `${ADV[a][0]}: ${ADV[a][1]}` })))); }
function openContracts() {
  const d = cdata(), b = $('conbody'); b.replaceChildren();
  if (!d.cseed) {
    if (!offers.length) offers = [newSeed(), newSeed(), newSeed()];
    b.append(el('p', { textContent: 'The Hiring Hall in Bremen lists three wars looking for a regiment. Each month you fight one battle, and its result sways the wider war. Pay buys refits that last.' }),
      el('div', { className: 'offers' }, ...offers.map(s => { const C = makeContract(s); return el('button', { onclick: () => { sound.play('confirm'); offers = []; csave({ cseed: s, cmon: 0, ca: C.us.str, cb: C.them.str, cscore: 0 }); openContracts(); } },
        el('b', { textContent: `${C.world}: ${C.kind}` }), el('span', { textContent: C.blurb }), el('small', { textContent: `Client: ${C.us.name} (${C.us.str}) · Enemy: ${C.them.name} (${C.them.str}) with ${C.merc.name} · ${C.pay} cr a month` })); })),
      el('p', {}, el('button', { textContent: 'Other offers', onclick: () => { offers = []; openContracts(); } })));
  } else {
    const C = makeContract(d.cseed), m = contractMission(C, d.cmon, d.cup);
    b.append(el('div', { className: 'lbl', textContent: `${C.kind} · month ${d.cmon + 1}` }), el('h3', { textContent: C.world, style: 'margin-top:4px' }), el('p', { textContent: C.blurb }),
      el('div', { className: 'sides' }, sideBox(C.us, d.ca, '', "Hammer's Slammers +9"), sideBox(C.them, d.cb, 'them', `${C.merc.name} +${C.merc.dm}`)),
      el('p', {}, el('b', { textContent: (m.critical ? 'Critical mission: ' : 'Orders: ') }), m.phases.map(p => p.goal).join(' → ') + `. ${m.veh === 'car' ? 'Combat car' : 'Blower tank'}.`),
      el('div', { className: 'row' }, el('button', { id: 'congo', className: 'primary', textContent: 'Deploy', onclick: () => { $('dlg-con').close(); startContract(); } }), el('button', { textContent: 'Abandon contract', onclick: () => { csave({ cseed: 0, cmon: 0 }); openContracts(); } })));
  }
  b.append(el('h3', { textContent: `Refits · ${fmt(d.cbank)} cr` }), el('div', { className: 'refits' }, ...REFITS.map((r, i) => { const own = d.cup & (1 << i); return el('button', { className: own ? 'own' : '', disabled: !!own || d.cbank < r.cost, onclick: () => { sound.play('secure'); csave({ cup: d.cup | (1 << i), cbank: d.cbank - r.cost }); openContracts(); } }, el('b', { textContent: r.name }), el('small', { textContent: `${r.text} ${own ? 'Fitted.' : r.cost + ' cr'}` })); })));
  if (d.cwon) b.append(el('p', { textContent: `Wars won: ${d.cwon}` }));
  openDlg('dlg-con');
}
async function startContract(phase = 0, world, carry) {
  const d = cdata(), C = makeContract(d.cseed), m = contractMission(C, d.cmon, d.cup), keepDeaths = world ? deaths : 0;
  if (!world) { stop(); mode = 'contract'; show('deploy'); voice.enter('barks'); }
  contract = C; deaths = keepDeaths;
  sim = new Sim(m, { phase, world, difficulty: prefs.difficulty, god: AUTO }); sim.ease = Math.max(0.7, 1 - deaths * T.easePerDeath);
  if (carry) Object.assign(sim.stats, carry);
  if (world) rebind(sim); else { if (!await deploy(sim, `Lifting for ${C.world}`)) return; progress.start('contract-v1'); }
  link.state.z = 0; endT = 0; chatter = null; chatterQ = [];
  enterFight(m.title); show('play');
  if (!world) say(m.bark, true);
}
const strength = (was, now, lost, cost) => `${was} → ${now} (${[lost && `${lost} lost`, cost && `${cost} upkeep`].filter(Boolean).join(', ') || 'no losses'})`;
function endContract(won) {
  const d = cdata(), st = sim.stats, dm = missionDM(won, st, sim.m.critical), r = resolveMonth(contract, d.cmon, d.ca, d.cb, dm), total = d.cscore + st.score;
  const o = { ca: r.a, cb: r.b, cmon: d.cmon + 1, cbank: d.cbank + r.pay, cpay: d.cpay + r.pay, cscore: total, kills: d.kills + st.kills, spared: d.spared + st.spared };
  if (r.result) { o.cseed = 0; o.cmon = 0; if (r.result === 'won') o.cwon = d.cwon + 1; }
  link.leave(); document.body.dataset.runs = +(document.body.dataset.runs || 0) + 1;
  if (AUTO) csave(o); else if (r.result) finishRun(total > 0 ? Math.min(Math.round(total), N.maxScore) : null, o); else save(o);
  say(r.result === 'won' ? 'c_won' : r.result === 'lost' ? 'c_lost' : 'c_month', true);
  const verdict = ['Dismal failure', 'Failure', 'Partial success', 'Success', 'Exceptional success', 'Exceptional success'][clamp(dm + 2, 0, 5)];
  result({ lost: r.result === 'lost' || (!won && !r.result), k: r.result ? (r.result === 'won' ? 'Contract fulfilled' : 'Client collapsed') : `Month ${d.cmon + 1} on ${contract.world}`, t: r.result === 'won' ? 'The war is won' : r.result === 'lost' ? 'The war is lost' : r.diff >= 0 ? 'Ground gained' : 'Ground lost',
    n: [`Your battle: ${verdict.toLowerCase()}.`, ...r.notes, r.result === 'lost' && won ? 'You won your fight, but the client could not hold.' : ''].join(' '),
    stats: [['Conflict check', `${r.ta} vs ${r.tb}`], [`${contract.us.name} strength`, strength(d.ca, r.a, r.la, r.costA)], [`${contract.them.name} strength`, strength(d.cb, r.b, r.lb, r.costB)], ['Pay', `${r.pay} cr`]],
    go: [r.result ? 'Find another contract' : 'Next month', async () => { await toTitle(); openContracts(); }] });
}

// ------------------------------------------------------------ joint operation
async function startOp() {
  stop(); mode = 'op'; show('deploy'); voice.enter('barks');
  op = new Operation({ difficulty: prefs.difficulty, god: AUTO, seed: Date.now() & 0xffff }); hub = new LocalHub(Date.now() & 0xffff); sim = op.sim; op.setBots(2);
  if (!await deploy(sim, 'Joining the operation')) return;
  progress.start('op-v1'); enterFight('Joint operation'); show('play');
  if (link.live) joinOp();
}
function joinOp() { op.bind(link.state); op.place(link.seat); view.snap(); op.report(); link.flush(); }
function opEvents() {
  for (const e of op.events.splice(0)) {
    if (e.t === 'round') { hud.alert(`Operation ${e.depth} · hold six waves`, 3, true); progress.start('op-v1'); say('start', true); }
    if (e.t === 'wave') { hud.alert(`Wave ${e.n} of ${N.waves}`, 2.5); if (e.n === 1) say('c_brief3', true); }
    if (e.t === 'won' || e.t === 'lost') {
      sound.play(e.t === 'won' ? 'win' : 'lose'); hud.alert(e.t === 'won' ? `Firebase held · ${fmt(e.score)}` : `Firebase overrun · ${fmt(e.score)}`, 6, e.t === 'won');
      hud.feed('Next operation in 12 seconds'); say(e.t === 'won' ? 'win' : 'dead', true);
      if (!AUTO) finishRun(e.t === 'won' && e.score > 0 ? e.score : null, { op: Math.max(progress.data.op, e.score) });
    }
  }
  hud.scoreOverride = op.score;
}

// ------------------------------------------------------------ chatter outside the campaign
function pickBark(k) {
  let L = BARKS[k]; if (!L) return null;
  if (sim?.m.solo) L = L.filter(l => l.v === 'ai' || l.v === 'central' || l.v === 'foe2');
  if (!L.length) return null;
  let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === lastBark[k]) i = (i + 1) % L.length; lastBark[k] = i; return L[i];
}
function say(k, force) {
  if (sim?.m.holdFire && k !== 'found') return;
  const l = pickBark(k); if (!l) return;
  if (camp) { if ((force || barkT <= 0) && camp.bark(l)) { barkT = T.barkGapSec; return true; } return; }
  if (force) { if (chatter) { if (chatterQ.length < 2) chatterQ.push(l); return; } } else if (chatter || barkT > 0) return;
  speak(l); return true;
}
function speak(l) { chatter = { l, t: 0 }; barkT = T.barkGapSec; hud.sub(l); voice.play(l, 'barks', false); }
function tickChatter(dt) {
  barkT -= dt; if (!chatter) return; chatter.t += dt;
  if (chatter.t > (QUICK ? 0.2 : holdSec(chatter.l, voice.held(chatter.l, chatter.t)))) { chatter = null; hud.sub(null); const n = chatterQ.shift(); if (n) speak(n); }
}

// ------------------------------------------------------------ network
function netLabel() {
  const s = link.status, box = $('netbox');
  box.className = s === 'live' ? 'live' : 'off';
  hud.text('netlabel', s === 'live' ? `Net · ${link.count} online` : s === 'connecting' ? 'Connecting…' : s === 'retrying' ? 'Reconnecting…' : 'Offline');
  $('signal').hidden = s !== 'live'; document.body.dataset.net = s;
}
let toldLive = false;
function onWorld(w, seat) {
  if (op) { if (op.state !== link.state) joinOp(); op.sync(w, seat, link.now()); op.setBots(link.here().length ? 0 : 2); }
  peers?.sync(link.here());
  if (link.count > 1 && !toldLive && fighting() && say('live', true)) toldLive = true;
  const crew = [...link.peers.values()].slice(0, 5).map(p => { const sc = op && w.seats.find(s => s.id === p.id); const where = p.s.z === N.opZone ? (sc && op ? fmt(sc.score) : 'Joint op') : CHAPTERS[p.s.z - 1]?.world || 'Contract'; return [p, `${p.name} · ${where}`]; });
  const key = crew.map(c => c[1]).join('|');
  if (key !== hud.crewKey || !$('crew').children.length !== !crew.length) { hud.crewKey = key; $('crew').replaceChildren(...crew.map(([p, t]) => el('li', { textContent: t, style: `color:${p.color}` }))); }
  document.body.dataset.peers = peers ? peers.map.size : 0;
}
function onPeerEvent(p, e) {
  const u = peers?.map.get(p.id), t = { x: e.t[0], y: e.t[1], z: e.t[2] };
  if (e.e < 4) { hud.feed(`${p.name}: ${SIGNALS[e.e]}`, p.color); sound.play('radio', 0.6); if (u) view.fx.wave(u.x, u.z, 30, [0.4, 1.2, 1.6], 1); return; }
  if (!u) return;
  if (e.e === 6) { view.event({ t: 'arty', x: t.x, z: t.z, r: T.artyRadiusM, delay: T.artyDelaySec }); for (let i = 0; i < 5; i++) view.fx.later(T.artyDelaySec + i * 0.25, () => { const x = t.x + (Math.random() - 0.5) * 40, z = t.z + (Math.random() - 0.5) * 40, b = { t: 'boom', x, y: sim.world.surf(x, z), z, size: 1.5, dirt: true }; view.event(b); sound.event(b, sim); }); return; }
  const w = e.e === 4 ? WEAPONS.main20 : WEAPONS.tri; u.recoil = e.e === 4 ? 1 : 0;
  for (let i = 0; i < (e.e === 4 ? 1 : 4); i++) { const b = { t: 'beam', u, w, a: sim.muzzle(u), b: t, hit: 'ground' }; if (i) view.fx.later(i * 0.09, () => view.event(b)); else { view.event(b); sound.event(b, sim); } }
}
function surge() { if (!sim || !fighting()) return; surgeT = N.surgeMs / 1000; sim.surge(true); hud.alert('Combined fire · all batteries linked', 3, true); sound.play('surge'); say('surge', true); }

// ------------------------------------------------------------ control
function candidates() {
  const P = sim.player, out = [];
  for (const u of sim.units) if (u.alive && u.team === 1 && !u.hidden && u.ai.mode !== 'rout' && dist2(u, P) < 520) out.push(u);
  for (const s of sim.shots) if (s.alive && s.team === 1 && s.kind === 'lob') out.push(s);
  return out;
}
const tpos = (t, o) => { o.x = t.x; o.y = t.isShot ? t.y : sim.center(t); o.z = t.z; return o; };
function bestTarget(skip) {
  const P = sim.player; let best = null, bs = 1e9;
  for (const t of candidates()) {
    if (t === skip) continue; const d = dist2(t, P), a = Math.abs(wrap(yawTo(t.x - P.x, t.z - P.z) - view.cam.yaw));
    let s = d + a * 160 + (t.optional ? 120 : 0) - (t.quarry ? 150 : 0) - (t.isShot ? (sim.st?.k === 'sky' ? 200 : -100) : 0);
    if (!t.isShot && !sim.world.los(P.x, P.y + P.h, P.z, t.x, sim.center(t), t.z)) s += 250;
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}
let losT = 0, losOk = true, burstT = 0;
function control(dt) {
  const I = sim.input, P = sim.player, C = view.cam, dev = input.device, assisted = dev !== 'keys';
  // look
  let lx = input.look[0] - input.padLook[0] * 2.4 * prefs.sens * dt * (lockT ? 0.3 : 1), ly = input.look[1] - input.padLook[1] * 1.5 * dt * (prefs.invert ? -1 : 1);
  lx += (input.turnKey || 0) * 1.8 * dt;
  const free = dev === 'keys' && !input.locked;
  if (free && input.mouseIn && !input.wantLock) { const m = input.mouse[0]; if (Math.abs(m) > 0.55) lx -= Math.sign(m) * (Math.abs(m) - 0.55) * 4 * dt; }
  const zk = zoomOn ? 0.5 : 1; if (aim.target && prefs.assist && input.locked) { lx *= 0.7; ly *= 0.7; }
  C.yaw = wrap(C.yaw + lx * zk); C.pitch = clamp(C.pitch + ly * zk, -0.6, 0.75);
  if (input.wheel) C.zoom = clamp(C.zoom + input.wheel * 0.1, 0.7, 1.6);
  zoomOn = input.held('zoom'); C.aimZoom = damp(C.aimZoom || 0, zoomOn ? 1 : 0, 12, dt);

  // drive
  const kx = input.axis('right', 'left'), ky = input.axis('back', 'fwd');
  const mv = dev === 'touch' ? input.stick : input.padMove;
  if (!kx && !ky && (mv[0] || mv[1])) { I.rel = true; I.allowReverse = true; const fx = fwdX(C.yaw), fz = fwdZ(C.yaw); I.mx = fx * mv[1] - fz * mv[0]; I.mz = fz * mv[1] + fx * mv[0]; }
  else { I.rel = false; I.mx = I.mz = 0; I.throttle = ky; I.steer = kx; }

  // target lock
  if (lockT && (!lockT.alive || lockT.hidden || dist2(lockT, P) > 650)) lockT = null;
  if (input.taps.has('lock')) { lockT = bestTarget(lockT) || (assisted ? lockT : null); if (!lockT) sound.play('deny', 0.5); }
  if (input.tapAt) {
    let bd = 70; for (const t of candidates()) { const p = view.project(t.x, t.isShot ? t.y : sim.center(t), t.z, {}); const d = Math.hypot(p.x - input.tapAt[0], p.y - input.tapAt[1]); if (p.vis && d < bd) { bd = d; lockT = t; } }
  }
  const manualLook = performance.now() - (input.lookAt || -1e9) < 2500 || Math.abs(input.padLook[0]) > 0.5;
  if (assisted && prefs.assist) {
    if (manualLook && Math.hypot(lx, ly) > 0.02) { lockT = null; aim.free = 2.5; }
    aim.free = (aim.free || 0) - dt;
    if ((losT -= dt) <= 0) { losT = 0.4; if (lockT && !lockT.isShot) { losOk = sim.world.los(P.x, P.y + P.h, P.z, lockT.x, sim.center(lockT), lockT.z); aim.blind = losOk ? 0 : (aim.blind || 0) + 0.4; if (aim.blind > 1.5) lockT = null; } if (!lockT && aim.free <= 0) { lockT = bestTarget(); losOk = true; aim.blind = 0; } }
  }
  if (lockT) {
    tpos(lockT, aim); aim.target = lockT;
    const want = yawTo(aim.x - P.x, aim.z - P.z), d = Math.hypot(aim.x - P.x, aim.z - P.z);
    C.yaw = wrap(C.yaw + wrap(want - C.yaw) * Math.min(1, dt * 5)); C.pitch = damp(C.pitch, clamp(Math.atan2(aim.y - (P.y + 7), d + 18) - 0.02, -0.4, 0.7), 4, dt);
    if (!assisted && Math.abs(input.look[0]) > 0.08) lockT = null;
    const p = view.project(aim.x, aim.y, aim.z, {}); aim.sx = p.vis ? p.x : innerWidth / 2; aim.sy = p.vis ? p.y : innerHeight / 2;
  } else {
    const useCursor = free && input.mouseIn;
    const nx = useCursor ? input.mouse[0] : 0, ny = useCursor ? input.mouse[1] : 0;
    view.pick(nx, ny, aim); aim.sx = (nx + 1) / 2 * innerWidth; aim.sy = (1 - ny) / 2 * innerHeight;
    if (assisted && !manualLook && Math.hypot(mv[0], mv[1]) > 0.3 && mv[1] > -0.3) C.yaw = wrap(C.yaw + wrap(P.yaw - C.yaw) * Math.min(1, dt * 0.8));
    if (assisted && !manualLook) C.pitch = damp(C.pitch, -0.08, 1.5, dt);
  }
  I.aim = { x: aim.x, y: aim.y, z: aim.z }; I.target = aim.target; I.assist = assisted ? T.touchAssistDeg : T.aimAssistDeg;
  I.holdRepeat = prefs.holdFire || assisted;
  let fire = input.get('fire'), alt = input.get('alt');
  if (prefs.autoFire && aim.target && P.onTarget && !sim.holdFire && (losOk || !assisted)) { const soft = aim.target.isShot || aim.target.def.soft; if (soft && P.alt.w.kind === 'auto') alt ||= P.alt.heat < 0.8; else fire ||= P.main.heat < 0.85; }
  I.fire = fire; I.alt = alt; I.jink = input.get('jink'); I.sweep = input.get('sweep'); I.arty = input.get('arty');
  if (input.taps.has('signal')) signal();
}
function signal() { const i = sig++ % 4; if (link.emit(i, sim.player)) { hud.feed(`You: ${SIGNALS[i]}`, '#6fd8ff'); sound.play('radio', 0.6); } }
function botView(dt) {
  const I = sim.input, P = sim.player, C = view.cam;
  Object.assign(aim, I.aim, { target: I.target });
  C.yaw = wrap(C.yaw + wrap(yawTo(I.aim.x - P.x, I.aim.z - P.z) - C.yaw) * Math.min(1, dt * 4));
  C.pitch = damp(C.pitch, clamp(Math.atan2(I.aim.y - P.y - 8, Math.hypot(I.aim.x - P.x, I.aim.z - P.z) + 20) * 0.8 - 0.04, -0.3, 0.6), 3, dt);
  const p = view.project(aim.x, aim.y, aim.z, {}); aim.sx = p.x; aim.sy = p.y;
}

// ------------------------------------------------------------ teaching
function hints(dt) {
  const st = sim.st, P = sim.player; let h = '', g = null;
  if (prefs.hints && st && !st.done && !AUTO) {
    const k = a => keyFor(a), touch = input.device === 'touch', tut = sim.m.tutorial, car = P.main.w.kind === 'auto';
    const tele = sim.units.some(u => u.alive && u.team === 1 && u.guns.some(q => q.tele > 0 && q.tgt === P && q.w.kind !== 'missile'));
    idleT += dt;
    if (tele && (taught.jink || 0) < 3) { h = `${k('jink')}: jink aside to dodge`; g = 'jink'; }
    else if (st.k === 'sweep' && sim.foesLeft().some(u => u.hidden) && dist2(P, st.A) < 300) { h = `${k('sweep')}: sweep for hidden contacts`; g = 'sweep'; }
    else if (tut && sim.phase === 0 && st.t < 14) h = touch ? 'Left thumb drives. Drag the right side to look.' : input.device === 'pad' ? 'Left stick drives, right stick aims' : `${k4()} to drive · ${input.locked ? 'mouse to aim' : input.wantLock ? 'click the view to aim with the mouse' : 'mouse to aim, ← → to turn'}`;
    else if (tut && sim.phase === 1 && st.t < 16) { h = `${k('fire')}: fire the main gun${touch ? ' · tap an enemy to target it' : ''}`; g = 'fire'; }
    else if (tut && sim.phase === 2 && st.t < 14) { h = `${k('alt')}: tribarrel for infantry and light vehicles`; g = 'alt'; }
    else if ((tut ? sim.phase >= 3 : true) && !taught.arty && !sim.noArty && P.artyCd <= 0 && aim.target && !aim.target.isShot && (tut || idleT > 20)) { h = `${k('arty')}: call in a barrage`; g = 'arty'; }
    else if (car && !taught.car && st.t < 8 && st.k !== 'move' && !sim.holdFire) { h = `${k('fire')}: tribarrel · ${k('alt')}: guided missiles`; }
    else if (st.k === 'sky' && st.t < 10) h = touch ? 'Tap incoming rounds, or let the gunner track them' : 'Shoot down incoming rounds and aircraft';
    else if (st.k === 'escort' && st.t < 8) h = 'Stay near the convoy. It halts under fire.';
    else if (sim.holdFire && st.t < 8) h = 'Weapons hold. Find your people and get out.';
    else if (idleT > T.stuckHintSec) h = 'Follow the gold marker. The pause menu can skip this objective.';
  }
  hud.text('hint', h); if (g !== hud.g0) { hud.g0 = g; hud.glow(g); }
}
const k4 = () => ['fwd', 'left', 'back', 'right'].map(a => keyName(prefs.keys[a][0])).join(' ');

// ------------------------------------------------------------ events
function handle(e) {
  view.event(e);
  if (mode === 'attract') return;
  if (camp && e.t === 'phaseDone' && e.last) sound.play('objective', 0.8); else if (!(camp && e.t === 'won')) sound.event(e, sim);
  hud.event(e, sim);
  const P = sim.player;
  switch (e.t) {
    case 'beam':
      if (e.u.isPlayer && !e.pd) {
        if (e.w.heavy) { input.rumble(0.7, 160); link.emit(4, e.b); if (e.hit === 'unit' && T.on.hitStop) stopT = T.hitStopSec; }
        else if (burstT <= 0) { burstT = 0.5; link.emit(5, e.b); input.rumble(0.15, 50); }
      }
      if (e.w.heavy) heat = Math.max(heat, 0.8); break;
    case 'launch': if (e.u.isPlayer) taught.car = 1; else if (e.warn) say('buzz'); break;
    case 'hit':
      if (e.u.isPlayer) { heat = 1; if (e.amt > 15) { input.rumble(1, 220); say(P.hp < P.maxHp * 0.3 ? 'low' : 'hurt'); } }
      else if (e.src?.isPlayer && e.face > 0 && e.amt > 60 && !e.killed && Math.random() < 0.3) say('flank'); break;
    case 'kill':
      if (e.src?.isPlayer && e.u.team === 1) {
        idleT = 0; heat = 1; if (!op) link.charge(1);
        if (T.on.hitStop && !e.u.def.soft) stopT = T.killStopSec;
        if ((e.last || e.u.def.boss) && T.on.slowMo && !op) slowT = T.slowMoSec;
        if (!e.u.def.soft) say(e.u.maxHp > 280 ? 'killheavy' : 'kill');
      }
      if (e.u.isPlayer) { input.rumble(1, 400); if (op) hud.alert('Knocked out · redeploying', 4); else if (!sim.m.solo) say('dead', true); } break;
    case 'respawn': view.snap(); break;
    case 'jink': if (e.perfect) { taught.jink = (taught.jink || 0) + 1; say('dodge'); if (T.on.slowMo && !op) slowT = 0.35; } break;
    case 'contact': heat = Math.max(heat, 0.7); say('contact'); break;
    case 'arty': taught.arty = 1; say('arty', true); link.emit(6, e); break;
    case 'deny': if (e.what === 'arty') say('noarty'); break;
    case 'intercept': if (Math.random() < 0.3) say('air'); break;
    case 'mines': say('mines', true); break;
    case 'found': say('found'); break;
    case 'checkfire': if (!e.shrine) say('checkfire', barkT < 4); break;
    case 'surrender': say('surrender', true); link.charge(1); break;
    case 'overheat': say('heat'); break;
    case 'secured': case 'reveal': idleT = 0; break;
    case 'phase': if (e.i === 0 && camp && !sim.ph.lines?.length) say('start', true); break;
    case 'phaseDone': idleT = 0; link.charge(2); if (!e.last && Math.random() < 0.5) say('objective'); checkpoint(); break;
    case 'won': if (mode === 'contract') say('win', true); break;
  }
}

// ------------------------------------------------------------ loop
function step(dt) {
  if (bot && (mode === 'attract' || fighting())) bot.update(dt);
  if (camp) { if (camp.mode === 'fight' || camp.mode === 'lost') { camp.update(dt); if (camp.mode === 'lost') sim.update(dt); } else { camp.update(dt, prefs.auto); sim.update(dt); } }
  else if (op) {
    if (op.state !== link.state || !link.live) { if (op.state === link.state) { hub = new LocalHub(7); op.bind({ ...link.state, h: [0, 0, 0, 0, 0, 0] }); op.setBots(2); } op.sync(hub.step(dt, op.report()), 1, hub.now); }
    else op.report();
    op.update(dt);
  } else sim.update(dt);
  peers?.update(dt);
  for (const e of sim.events) handle(e);
  sim.events.length = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.poll(); voice.update(dt); tickChatter(dt);
  if (!sim || view.sim !== sim || document.body.dataset.loading) { input.endFrame(); return; }
  if (screen === 'paused') { if (now - (frame.p || 0) > 250) { frame.p = now; view.frame(0, 0); } input.endFrame(); return; }
  govern(raw);
  let sdt = dt * (mode === 'attract' ? 1 : prefs.speed);
  if (stopT > 0) { stopT -= dt; sdt *= 0.05; } else if (slowT > 0) { slowT -= dt; sdt *= T.slowMoScale + (1 - T.slowMoScale) * Math.max(0, 1 - slowT / 0.3); }
  const live = screen === 'play' && fighting();
  if (live) { if (bot) botView(dt); else control(dt); sim.viewYaw = view.cam.yaw; }
  acc += sdt * (QUICK && live ? 6 : 1);
  let n = 0; const cap = QUICK ? 40 : T.maxCatchUpSteps;
  const s0 = sim;
  while (acc >= T.stepSec && n < cap) { step(T.stepSec); acc -= T.stepSec; n++; if (n === 1 && live) input.taps.clear(); if (QUICK && live && sim.st && sim.st.t > 6 && !sim.st.done && sim.st.k !== 'op') { for (const u of sim.foesLeft()) sim.kill(u, sim.player); sim.completePhase(); } if (sim !== s0) break; }
  if (n >= cap) acc = 0;
  if (camp) { if (camp.events.length) pump(); if (camp?.mode === 'talk') { const h = camp.held(camp.line, camp.t); $('vbar').style.setProperty('--v', isFinite(h) ? clamp(camp.t / h, 0, 1) : 0); } }
  if (op) opEvents();
  { const D = document.body.dataset, vs = voice.cur ? (voice.cur.st === 'play' ? 'play' : voice.cur.st === 'wait' || voice.cur.st === 'ready' ? 'wait' : 'idle') : 'idle', vn = String(voice.played), vp = voice.state;
    if (D.voice !== vs) D.voice = vs; if (D.voiced !== vn) D.voiced = vn; if (D.vpack !== vp) D.vpack = vp; }
  if (mode === 'contract' && sim.state !== 'play' && screen === 'play' && (endT += dt) > (QUICK ? 0.2 : 2.5)) {
    if (sim.state === 'won') endContract(true);
    else { const ph = sim.phase, w = sim.world, st = { ...sim.stats }; result({ lost: true, k: 'Knocked out', t: 'Vehicle lost', n: `${sim.why}. ${tip()}`, go: ['Retry objective', () => { deaths++; startContract(ph, w, st); }], alt: ['Withdraw', () => endContract(false)] }); }
  }
  if (surgeT > 0 && (surgeT -= dt) <= 0) sim.surge(false);
  burstT -= dt;
  if (link.live) {
    if (!op) { const P = sim.player; link.state.p = [P.x * 10, P.z * 10, wrap(P.yaw) * 100, wrap(P.tyaw) * 100]; link.state.f = (P.alive && live ? 1 : 0) | (P.type === 'car' ? 2 : 0); }
    link.update(dt);
    const w = link.world; hud.bar($('netbar'), surgeT > 0 ? surgeT / (N.surgeMs / 1000) : w.net / N.goal); $('netbox').classList.toggle('surge', surgeT > 0);
    hud.text('netlabel', surgeT > 0 ? 'Combined fire' : `Net · ${link.count} online`);
  }
  view.frame(sdt, dt);
  if (live && fighting()) { hud.update(dt, sim, view, aim); hints(dt); if (sim.st && sim.time - (sim.contactT || -99) > 40 && Math.random() < dt / 60) say('idle'); }
  // audio follows the fight
  const P = sim.player, near = live && sim.units.some(u => u.alive && u.team === 1 && !u.hidden && u.ai.mode === 'attack' && dist2(u, P) < 400);
  heat = Math.max(near ? 0.75 : live ? 0.3 : 0, heat - dt * 0.08);
  sound.ear.x = P.x; sound.ear.z = P.z; sound.ear.yaw = view.cam.yaw;
  const L = view.look || {};
  sound.update(dt, { heat: live ? heat : 0, engine: live && P.alive ? 1 : 0.25, speed: clamp(Math.abs(P.speed) / 35, 0, 1), wind: 1, rain: L.rain ? 1 : 0, battle: live && !sim.holdFire ? 0.8 : 0.2, fire: sim.m.fire ? 1 : 0 });
  if (n || !live) input.endFrame(); else { input.look[0] = input.look[1] = 0; input.wheel = 0; input.tapAt = null; }
}
// Trade resolution for frame rate.
function govern(raw) {
  if (R.fixed || raw > 1.5) return;
  govT += raw; govN++; govS += raw;
  if (govT < 2.5) return;
  const avg = govS / govN; govT = govN = govS = 0;
  let d = R.dyn; if (avg > 1 / 28) d = Math.max(0.6, d - 0.1); else if (avg < 1 / 52) d = Math.min(1, d + 0.05);
  // Still slow at the lowest resolution: drop a level, and remember it for a week.
  govLow = avg > 1 / 24 && R.dyn <= 0.6 ? govLow + 1 : 0;
  if (govLow >= 3 && prefs.quality === 'auto' && !QUALITY[params.get('q')]) {
    const L = Object.keys(QUALITY), i = L.indexOf(R.level); govLow = 0;
    if (i > 0) { R.auto = L[i - 1]; store.set(FALLBACK, { q: R.auto, at: Date.now() }); setQuality(R.auto); return; }
  }
  if (d !== R.dyn) { R.dyn = d; R.resize(R.cw, R.ch); }
}
let govLow = 0;
function setQuality(v) { R.setQuality(v); if (view.look) R.setLook(view.m.sky, view.look); }

// ------------------------------------------------------------ menus
function pause() {
  if (screen !== 'play') return;
  checkpoint(); voice.pause(true); link.leave(); peers?.clear();
  $('pausenote').textContent = camp ? `${camp.ch.title}${camp.mode === 'fight' ? ': ' + sim.ph.goal : ''}` : op ? 'Joint operation. The battle carries on without you.' : sim.m.title;
  $('restart').hidden = $('skipf').hidden = !(camp?.mode === 'fight');
  $('quit').firstChild.textContent = camp ? 'Save and quit' : 'Leave battle';
  show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { if (screen !== 'paused') return; show('play'); voice.pause(false); last = performance.now(); if (prefs.online && !QUICK && (peers || fighting())) link.attach(); }
function openDlg(id) { const d = $(id); if (!d.open) d.showModal(); }

function openChapters() {
  const d = progress.data, box = $('chlist'); box.replaceChildren();
  for (let a = 1; a < ACTS.length; a++) {
    box.append(el('div', { className: 'act' }, el('h3', { textContent: ACTS[a].name }), el('span', { textContent: ACTS[a].years })));
    const g = el('div', { className: 'grid' });
    CHAPTERS.forEach((c, i) => { if (c.act !== a) return; const done = isDone(d, i); const b = el('button', { className: (done ? 'done ' : '') + (i === d.ch && started(d) ? 'cur' : ''), onclick: () => { sound.play('confirm'); $('dlg-ch').close(); startChapter(i); } }, el('i', { textContent: done ? '✓' : i + 1 }), el('b', { textContent: c.title }), el('small', { textContent: `${c.world}${a < 5 ? ' · ' + c.year : ''} · ${c.cfg.veh === 'car' ? 'combat car' : 'tank'}` })); b.dataset.ch = i; g.append(b); });
    box.append(g);
  }
  openDlg('dlg-ch');
}
function openCodex(tab = 'Controls') {
  const tabs = ['Controls', ...Object.keys(CODEX), 'Credits'];
  $('tabs').replaceChildren(...tabs.map(t => { const b = el('button', { className: 'mini', textContent: t, onclick: () => { sound.play('click'); openCodex(t); } }); b.setAttribute('aria-pressed', t === tab); return b; }));
  const b = $('codexbody'); b.replaceChildren(); b.scrollTop = 0;
  if (tab === 'Controls') {
    const k = a => prefs.keys[a].map(keyName).join(' / ');
    const rows = [['Drive', k4(), 'Left stick', 'Left stick'], ['Aim', 'Mouse, ← →', 'Drag right side; tap to target', 'Right stick'], ['Main gun', `Left mouse / ${k('fire')}`, 'Fire', 'RT'], ['Secondary', `Right mouse / ${k('alt')}`, 'Tri / Missile', 'LT'], ['Jink (dodge)', k('jink'), 'Jink', 'A'], ['Sensor sweep', k('sweep'), 'Sweep', 'X'], ['Barrage', k('arty'), 'Barrage', 'Y'], ['Next target', k('lock'), 'Automatic', 'B'], ['Gun sight', k('zoom'), '—', 'LB'], ['Signal allies', k('signal'), 'Signal', 'RB'], ['Pause', k('pause'), 'II', 'Start']];
    b.append(el('table', {}, el('tr', {}, ...['', 'Keyboard', 'Touch', 'Gamepad'].map(t => el('th', { textContent: t }))), ...rows.map(r => el('tr', {}, ...r.map(t => el('td', { textContent: t }))))),
      el('h3', { textContent: 'Reading the field' }), el('ul', {}, ...['Red triangles mark enemies, green dots allies, gold diamonds objectives. A pale shield marks civilians and prisoners; your guns hold fire near them.', 'A red line means a heavy gun is about to fire at you. Jink before it does. Red circles on the ground are incoming shells.', 'Missiles are met automatically by your defence strips while charges last. Your tribarrel handles air defence whenever you are not firing it.', 'Out of combat for a few seconds, the crew repairs the hull up to 60%.', 'Every line is voiced. Progress saves itself, and any objective can be skipped from the pause menu.'].map(t => el('li', { textContent: t }))),
      el('h3', { textContent: 'Regiment net' }), el('p', { textContent: 'Online, you share a net with up to five other commanders. Those on the same mission drive beside you. Kills and objectives from anyone charge the net, and a full net gives everyone fifteen seconds of combined fire. In a joint operation you defend one firebase together against six shared waves; AI wingmen fill in when you are alone.' }));
  } else if (tab === 'Credits') {
    b.innerHTML = `<p>An unofficial fan game based on the <i>Hammer's Slammers</i> stories by David Drake and the 2009 sourcebook by Gareth Hanrahan (Mongoose Publishing). Not affiliated with the authors or publishers. All text here is newly written. Contains war and its consequences.</p>
<p>Vehicles and buildings modelled in Blender for this game. Music and sound synthesised in the browser. Scanned ground and surface materials and skies from Poly Haven (CC0). Fonts Saira Stencil One and Barlow Semi Condensed (SIL Open Font License). Rendering with three.js (MIT).</p>
<p>Voices: Built with Fish Audio. Original synthetic voices designed with Qwen3-TTS (Apache 2.0) and performed with Fish Audio Drama 3. No real person's voice was cloned. <a href="assets/CREDITS.txt" target="_blank" rel="noopener">Full credits and licences</a></p>`;
  } else for (const [t, x] of CODEX[tab]) b.append(el('h3', { textContent: t }), el('p', { textContent: x }));
  openDlg('dlg-codex');
}
function openSettings() {
  const b = $('setbody'); b.replaceChildren();
  const set = (k, v) => { prefs[k] = v; applyPrefs(); };
  const row = (label, input, note) => b.append(el('label', { className: 'opt' }, el('span', {}, label, note ? el('small', { textContent: note }) : null), input));
  const head = t => b.append(el('h3', { textContent: t }));
  const slider = (k, label, note, st = 0.05) => row(label, el('input', { type: 'range', min: RANGES[k][0], max: RANGES[k][1], step: st, value: prefs[k], id: 'o-' + k, oninput: e => set(k, +e.target.value) }), note);
  const check = (k, label, note) => row(label, el('input', { type: 'checkbox', checked: prefs[k], id: 'o-' + k, onchange: e => set(k, e.target.checked) }), note);
  const pick = (k, label, opts, note, fn) => { const s = el('select', { id: 'o-' + k, onchange: e => { set(k, e.target.value); fn?.(e.target.value); } }, ...opts.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = prefs[k]; row(label, s, note); };
  head('Sound'); slider('voice', 'Voice volume'); slider('music', 'Music volume'); slider('sfx', 'Effects volume'); check('muted', 'Mute everything'); check('subtitles', 'Subtitles in battle'); check('captions', 'Captions for warning sounds'); check('auto', 'Advance dialogue automatically');
  head('Game'); pick('difficulty', 'Difficulty', [['recruit', 'Recruit'], ['regular', 'Regular'], ['veteran', 'Veteran']], 'Applies from the next deployment or retry.');
  slider('speed', 'Game speed', 'Slow the whole battle down.', 0.1); check('assist', 'Aim assist', 'Bends near misses onto targets and tracks targets on touch and gamepad.'); check('autoFire', 'Fire automatically at targets'); check('holdFire', 'Hold to keep firing the main gun'); check('hints', 'Show hints'); check('online', 'Join the live regiment net');
  head('Display'); pick('quality', 'Graphics quality', [['auto', `Automatic (${QUALITY[R.auto].name})`], ...Object.entries(QUALITY).map(([k, q]) => [k, q.name])], 'Scenery detail changes on the next deployment.', v => { if (!QUALITY[params.get('q')]) setQuality(v === 'auto' ? R.auto : v); });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('textSize', 'Text size'); check('rumble', 'Vibration');
  head('Controls'); slider('sens', 'Look sensitivity'); check('invert', 'Invert vertical look'); check('mouseLook', 'Capture the mouse for aiming', 'Off: aim with a free cursor.');
  for (const a in ACTIONS) { if (a === 'pause') continue; const btn = el('button', { id: 'k-' + a, className: 'mini', textContent: keyName(prefs.keys[a][0]), onclick: e => { e.preventDefault(); btn.textContent = 'Press a key…'; input.capture = code => { input.capture = null; if (code !== 'Escape') { for (const o in prefs.keys) prefs.keys[o] = prefs.keys[o].filter(c => c !== code); prefs.keys[a] = [code, ...prefs.keys[a].slice(1)]; applyPrefs(); } btn.textContent = keyName(prefs.keys[a][0]); }; } }); row(ACTIONS[a], btn); }
  b.append(el('p', {}, el('button', { textContent: 'Reset keys', onclick: () => { set('keys', clone(DEFAULT_KEYS)); openSettings(); } })));
  openDlg('dlg-set');
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = () => { sound.play('click'); f(); }; };
  on('play', () => { sound.play('confirm'); const d = progress.data; startChapter(d.ch, d); });
  on('chapters', openChapters); on('contracts', openContracts); on('coop', startOp);
  on('codex', () => openCodex()); on('codex2', () => openCodex()); on('settings', openSettings); on('settings2', openSettings);
  on('pausebtn', pause); on('storypause', pause); on('resume', resume); on('quit', () => { checkpoint(); voice.pause(false); toTitle(); }); on('resq', toTitle);
  on('restart', () => { voice.pause(false); show('play'); camp.retry(); pump(); });
  on('skipf', () => { voice.pause(false); show('play'); camp.skipFight(); pump(); });
  on('signal', signal);
  on('nextb', () => { camp?.next(); pump(); }); on('skipb', () => { voice.stop(); camp?.skip(); pump(); });
  on('autob', () => { prefs.auto = !prefs.auto; applyPrefs(); });
  $('line').onclick = () => { camp?.next(); pump(); };
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { sound.play('click'); b.closest('dialog').close(); };
  $('dlg-set').addEventListener('close', () => { input.capture = null; });
  input.onDevice = () => layout();
  input.onUnlock = () => pause();
  input.onPress = a => { if (a === 'pause') pause(); };
  input.onKey = (e, a) => {
    if (document.querySelector('dialog[open]')) return false;
    if (screen === 'paused' && a === 'pause') { resume(); return true; }
    if (screen !== 'play') return false;
    if (a === 'pause') { pause(); return true; }
    if (camp?.mode === 'talk' && ['Space', 'Enter', 'ArrowRight', 'KeyE'].includes(e.code)) { if (e.code !== 'ArrowRight' && e.code !== 'KeyE' && document.activeElement?.closest?.('#talkbar') && document.activeElement.id !== 'nextb') return false; camp.next(); pump(); return true; }
    if (camp?.mode === 'choice' && /^Digit[1-3]$/.test(e.code)) { choose(+e.code[5] - 1); return true; }
    return false;
  };
  input.onPad = i => {
    if (screen === 'play' && camp?.mode === 'talk') { if (i === 0) { camp.next(); pump(); } else if (i === 3) { camp.skip(); pump(); } else if (i === 9) pause(); return true; }
    if (screen === 'paused' && (i === 9 || i === 1)) { resume(); return true; }
    if (input.enabled) return false;
    const root = document.querySelector('dialog[open]') || [...document.querySelectorAll('#game > section:not([hidden]), #title:not([hidden]), #choice:not([hidden])')][0];
    if (!root) return true; const bs = [...root.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent), at = bs.indexOf(document.activeElement);
    if (i === 12 || i === 14) bs[(at - 1 + bs.length) % bs.length]?.focus(); else if (i === 13 || i === 15) bs[(at + 1) % bs.length]?.focus(); else if (i === 0) (bs[at] || bs[0])?.click(); else if (i === 1 && root.close) root.close();
    return true;
  };
  const hide = () => { if (screen === 'play' && !AUTO) pause(); else checkpoint(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', () => { checkpoint(); hide(); });
}
function resize() { R.resize(innerWidth, innerHeight); hud.resize(innerWidth, innerHeight); }

async function boot() {
  try {
    const q = params.get('q');
    R = new Renderer($('scene'), QUALITY[q] ? q : TRAILER ? 'high' : prefs.quality);
    const fb = TRAILER ? null : store.get(FALLBACK), L = Object.keys(QUALITY);
    if (fb && QUALITY[fb.q] && Date.now() - fb.at < 7 * 864e5 && L.indexOf(fb.q) < L.indexOf(R.auto)) { R.auto = fb.q; if (!QUALITY[q] && prefs.quality === 'auto') R.setQuality(fb.q); }
    hud = new Hud(prefs); resize();
    const [, assets] = await Promise.all([R.init(), loadAssets()]);
    view = new View(R, assets);
  } catch (e) { console.warn(e); return fail('This game needs WebGL 2 and a working connection. Check both and try again.'); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); checkpoint(); fail('The graphics context was lost. Your progress is saved.'); });
  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ R, view, hud, prefs }); return; }
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); voice = new Voice(sound, prefs); voice.off = QUICK || params.get('voice') === '0';
  link = new Link({ status: netLabel, world: onWorld, event: onPeerEvent, surge, lost: () => { peers?.clear(); $('crew').replaceChildren(); document.body.dataset.peers = 0; } });
  applyPrefs(); bindUi();
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 300));
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('hammers-slammers', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* play on without saving */ }
  last = performance.now(); requestAnimationFrame(frame);
  if (params.has('debug') || QUICK) window.HS = { get camp() { return camp; }, get sim() { return sim; }, get op() { return op; }, get screen() { return screen; }, get mode() { return mode; }, get save() { return progress.data; }, get peers() { return peers; }, R, view, hud, input, sound, voice, link, aim, T, startChapter, startOp, startContract, pump, prefs, CHAPTERS,
    seek(want) { for (let i = 0; i < 60 && camp && camp.mode !== want && camp.mode !== 'done'; i++) { if (camp.mode === 'talk') camp.skip(); else if (camp.mode === 'choice') camp.choose(0); else camp.skipFight(); pump(); } },
    win() { for (let i = 0; i < 80 && sim; i++) { if (camp) { if (camp.mode === 'done') break; if (camp.mode === 'talk') camp.skip(); else if (camp.mode === 'choice') camp.choose(0); else { camp.radio = []; camp.say = null; sim.completePhase(); camp.say = null; camp.wait = 99; this.advance(0.05); } pump(); } else { if (sim.state !== 'play') break; sim.completePhase(); sim.gap = 0; this.advance(0.05); } } },
    // Run the simulation ahead without drawing.
    advance(sec) { for (let i = 0; i < sec / T.stepSec && sim; i++) { step(T.stepSec); if (camp?.events.length) pump(); if (op) opEvents(); } if (sim && fighting()) hud.update(0.1, sim, view, aim); } };
  const ch = params.get('ch');
  const ci = ch ? (/^\d+$/.test(ch) ? +ch - 1 : CHAPTERS.findIndex(c => c.id === ch)) : -1;
  if (ci >= 0 && ci < CHAPTERS.length) { const f = params.get('fight'); let at; if (f !== null) { let n = -1; const s = CHAPTERS[ci].steps.findIndex(s => s.t === 'fight' && ++n === +f); at = { step: Math.max(0, s) }; } startChapter(ci, at); }
  else if (params.has('op')) startOp();
  else await toTitle();
  progress.mount?.({ hosts: [$('host')], boards: { 'chapter-v1': 'Best mission score', 'contract-v1': 'Best contract', 'op-v1': 'Best joint operation' }, describe, apply: () => refresh(), formatScore: fmt, ready: c => link.setClient(c) });
  const off = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  if (!progress.mount) off(); else setTimeout(off, 8000);
}
boot();
