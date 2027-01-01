// Boot, menus, persistence and the frame loop.
import { Game, PERKS, freshSave, bitCount, NO_INPUT } from './game.js';
import { T, QUALITY } from './tuning.js';
import { View, softwareGL } from './gfx/view.js';
import { Hud, $, el, rupees } from './hud.js';
import { Input } from './input.js';
import { Sound } from './audio/sound.js';
import { STATIONS } from './audio/radio.js';
import { Live } from './live.js';
import { MapView } from './map.js';
import { Autopilot } from './auto.js';
import { STORY, CAST } from './story.js';
import { SHOUTS } from './street.js';
import { KITES } from './places.js';
import { city, nearestEdge } from './city.js';
import { lerp } from './util.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), DEMO = params.has('demo');
// `?quick=1` is for automated flow tests: a stand-in driver, a sped-up clock and nothing saved.
const QUICK = params.has('quick'), EPHEMERAL = DEMO || TRAILER || QUICK;
const body = document.body;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('india-traffic.' + k)); } catch { return null; } },
  set(k, v) { if (EPHEMERAL) return; try { localStorage.setItem('india-traffic.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

// ------------------------------------------------------------ settings & save
const coarse = matchMedia('(pointer: coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const settings = { quality: coarse ? 'medium' : 'high', sound: true, musicVol: 0.8, sfxVol: 0.9, shake: calm ? 0 : 0.7, flash: calm ? 0.2 : 0.8, motion: !calm, captions: true, radioSubs: true, online: true, autoGas: false, assist: false, guide: true, sens: 1, station: 0, vibrate: true };
const saved = QUICK ? null : store.get('settings');
// Without a GPU the city is drawn sparingly while the simulation keeps real time.
const SOFT = !TRAILER && !params.has('q') && softwareGL();
if (SOFT) settings.quality = 'low';
if (saved && typeof saved === 'object') for (const k in settings) if (typeof saved[k] === typeof settings[k]) settings[k] = saved[k];
if (!QUALITY[settings.quality]) settings.quality = 'medium';
if (!(settings.station >= 0 && settings.station <= STATIONS.length)) settings.station = 0;
if (QUALITY[params.get('q')]) settings.quality = params.get('q');
else if (SOFT) settings.quality = 'low';

function loadSave() {
  const s = freshSave(), d = EPHEMERAL ? null : store.get('save');
  if (d && typeof d === 'object') for (const k in s) if (Number.isSafeInteger(d[k]) && d[k] >= 0) s[k] = Math.min(d[k], k === 'cash' || k === 'best' ? 9999999 : k === 'done' ? 127 : k === 'perks' ? 31 : 0x7fffffff);
  return s;
}
let save = loadSave();
if (QUICK) save.cash = 1000;
const persist = () => { if (game && mode !== 'title') store.set('save', game.save); };

// ------------------------------------------------------------ state
let view, hud, input, sound, game, live, pilot = null;
let runs = 0, drawnAt = 0, drawGap = 0, autoQuality = !(saved && saved.quality) && !params.has('q');
let mode = 'title', paused = false, linger = 0, held = false, tab = 'jobs', acc = 0, last = 0, saveT = 0, hints = new Set(!QUICK && Array.isArray(store.get('hints')) ? store.get('hints') : []);

const screen = (s) => { body.dataset.screen = s; };
const isTouch = () => body.classList.contains('touch');
function setTouch(on) { if (on !== isTouch()) { body.classList.toggle('touch', on); if (view) view.touch = on; if (hud) { hud.c = {}; hud.layout(); } } }

function onEvent(type, d) {
  if (mode !== 'play') { if (type === 'crash' || type === 'launch' || type === 'land' || type === 'nearMiss' || type === 'honk' || type === 'smash') view.fx(type, d, game); return; }
  view.fx(type, d, game); hud.on(type, d, game); sound.fx(type, d, game);
  if (settings.vibrate && isTouch() && navigator.vibrate) {
    const ms = type === 'crash' && d.self ? 20 + d.k * 80 : type === 'ko' || type === 'hurt' ? 40 : type === 'hit' ? 15 : type === 'missionPass' ? [60, 40, 120] : 0;
    if (ms) try { navigator.vibrate(ms); } catch { /* unsupported */ }
  }
  if (type === 'missionStart' && QUICK && d.i === 0) queueMicrotask(() => { const st = game.missions.cur?.st; if (st?.left) { st.left = st.left.slice(0, 1); st.n = 3; } });
  if (type === 'buy' || type === 'missionStart' || type === 'missionPass' || type === 'enter' || type === 'exit') queueMicrotask(() => { if (mode === 'play') { hud.slowUpdate(game); expose(true); } });
  if (['missionPass', 'kite', 'stunt', 'buy', 'eventEnd', 'bank', 'respawn'].includes(type) || (type === 'fare' && d.stage === 2)) persist();
  teach(type, d);
}

// One-time nudges, shown the moment they matter.
function teach(type, d) {
  if (EPHEMERAL) return;
  const once = (k, kb, touch, pad) => {
    if (hints.has(k)) return; hints.add(k); store.set('hints', [...hints]);
    if (isTouch()) { if (touch) hud.toast(touch, '#6fd8ff'); } else hud.hint(input.usingPad && pad ? pad : kb, 7);
  };
  if (type === 'missionStart' && d.i === 0) setTimeout(() => mode === 'play' && once('horn', 'Press <kbd>H</kbd> or click to honk. Traffic shuffles out of your way.', 'Tap HORN and traffic moves aside for you.', 'Click the left stick to honk and part the traffic.'), 9000);
  if (type === 'style' && game.boost > 0.6) once('boost', 'Near misses fill your <b>Josh</b>. Hold <kbd>Shift</kbd> to boost, <kbd>Space</kbd> to drift.', 'Near misses fill Josh. Hold BOOST to use it.', 'Hold A to boost with your Josh.');
  if (type === 'exit') once('foot', '<kbd>Shift</kbd> sprint · <kbd>Space</kbd> jump · <kbd>Click</kbd>/<kbd>J</kbd> swing · <kbd>Q</kbd> dodge · drag to look', 'Push the stick fully to sprint. Drag the right side to look around.');
  if (type === 'windup') once('fight', 'Red ring? <kbd>Q</kbd> to dodge. From afar, <kbd>Click</kbd> throws a coconut.', 'When a red ring appears, tap DODGE. HIT from far away throws a coconut.', 'B dodges. X attacks or throws.');
  if (type === 'heat' && d.up) once('heat', 'Lose the cops: break sight in back lanes, or respray at a <b>G</b> garage on the map.', 'Lose the cops in back lanes or at a G garage on the map.');
  if (type === 'missionPass' && d.i === 0) setTimeout(() => mode === 'play' && once('fare', 'Between jobs, press <kbd>E</kbd> in an auto or taxi to take fares. <kbd>M</kbd> opens the map, <kbd>R</kbd> changes radio.', 'Between jobs, tap FARE in an auto or taxi for side money.'), 6000);
}

function makeGame(attract) {
  const q = QUALITY[settings.quality];
  const g = new Game({ seed: DEMO || QUICK ? 5 : (Date.now() % 100000) + 1, save: attract ? freshSave() : { ...save }, traffic: q.traffic, peds: q.peds, crew: !attract, onEvent: (t, d) => { if (g === game) onEvent(t, d); } });
  g.assist = settings.assist;
  return g;
}

function toTitle() {
  if (live) { live.dispose(); live = null; }
  if (game && mode === 'play') { save = { ...game.save }; persist(); }
  mode = 'title'; paused = false; linger = 0; input.enabled = false; input.clear();
  game = makeGame(true); game.noHeat = true; game.spectator = true; game.freezeClock = true; game.street.suspend(true);
  game.exit(true); for (const c of game.traffic.cars) if (c.keep) c.dead = true;
  pilot = null; view.cine = null; view.snap = true; view.clean = true; view.hidePlayer = true; view.parts.length = 0; view.skids.length = 0;
  cutTo(0);
  sound.silence();
  $('hud').hidden = true; $('title').hidden = false; screen('title');
  const n = bitCount(save.done);
  $('play').textContent = n ? 'Continue' : 'Hit the road';
  $('titleStats').textContent = n || save.kites ? `${rupees(save.cash)} · ${n}/${STORY.length} jobs · ${bitCount(save.kites)}/${KITES.length} kites` : 'Best with sound on. Headphones recommended, earplugs not included.';
  syncOnline();
}
function syncOnline() { const b = $('tOnline'); b.setAttribute('aria-pressed', settings.online); b.lastChild.textContent = settings.online ? 'Live city: on' : 'Live city: off (solo)'; }

function play() {
  if (mode === 'play') return;
  mode = 'play'; runs++; drawnAt = 0;
  game = makeGame(false);
  pilot = DEMO ? new Autopilot(game, { events: params.get('demo') === 'events' ? 'always' : false, jobs: params.get('demo') !== 'events' }) : QUICK ? new Autopilot(game, { events: false, manual: true }) : null;
  view.cine = null; view.clean = false; view.hidePlayer = false; view.snap = true; view.parts.length = 0; view.skids.length = 0; view.mode = 0;
  hud.reset(game); hud.track = -1;
  $('title').hidden = true; $('hud').hidden = false; screen('play');
  input.clear(); input.enabled = true; acc = 0;
  document.activeElement?.blur?.();
  live = new Live(game, netStatus); netStatus('off');
  if (settings.online && !DEMO) live.start();
  expose(true);
  if (!isTouch()) hud.hint('<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive · <kbd>H</kbd> horn · <kbd>Space</kbd> drift · <kbd>F</kbd> get out · <kbd>E</kbd> use', 8);
  else if (!hints.has('touch')) { hints.add('touch'); store.set('hints', [...hints]); hud.toast('Left thumb drives. Follow the marker to your first job!', '#6fd8ff'); }
}
function netStatus(s) {
  const n = $('net'); n.className = s === 'live' ? 'live' : s === 'connecting' ? 'wait' : '';
  body.dataset.net = s;
  $('netText').textContent = s === 'live' ? liveLabel() : s === 'connecting' ? 'Connecting…' : settings.online && !DEMO ? 'Offline · solo' : 'Solo';
}
const liveLabel = () => ((live?.count || 1) > 1 ? `${live.count} live` : 'Live · waiting');

// ------------------------------------------------------------ attract camera
// Slow tracking shots over busy stretches of the city. [focus x, z, heading, eye from, eye to, look at, hour]
const SHOTS = [
  { at: [-40, 0, Math.PI / 2], from: [-62, 4.5, 7.5], to: [-52, 6.5, 6], look: [0, 8, -2], hour: 17.0 },
  { at: [-112, -50, 0], from: [-108, 4.6, -94], to: [-109, 5.4, -84], look: [-114, 3, -30], hour: 16.4 },
  { at: [-330, 120, Math.PI], from: [-323, 3, 175], to: [-324, 5, 162], look: [-336, 3, 100], hour: 17.7 },
  { at: [190, 0, Math.PI / 2], from: [150, 5, 8], to: [165, 8, 7], look: [205, 12, -45], hour: 18.3 },
  { at: [0, 160, Math.PI], from: [-7, 3, 200], to: [-6, 5, 188], look: [2, 6, 120], hour: 20.6 },
];
const SHOT_SEC = 11;
let attractT = 0, shot = 0;
function cutTo(i) {
  shot = i % SHOTS.length; attractT = 0;
  const S = SHOTS[shot];
  game.hour = S.hour;
  game.teleport(S.at[0], S.at[1], S.at[2]);
  game.camYaw = Math.atan2(S.look[0] - S.from[0], S.look[2] - S.from[2]);
  // pack the stretch in front of the lens
  const tr = game.traffic;
  for (let k = 0; k < 90; k++) {
    const u = 0.12 + game.R() * 1.3, n = nearestEdge(lerp(S.from[0], S.look[0], u) + game.R.range(-25, 25), lerp(S.from[2], S.look[2], u) + game.R.range(-25, 25));
    if (n.s < n.e.t0 + 4 || n.s > n.e.len - n.e.t1 - 4) continue;
    const dir = game.R() < 0.5 ? 1 : -1;
    tr.spawnOn(n.e, dir, dir > 0 ? n.s : n.e.len - n.s);
  }
  for (let k = 0; k < 30; k++) game.step({ ...NO_INPUT, camYaw: game.camYaw }, T.stepSec);
}
function attract(dt) {
  attractT += dt;
  if (attractT > SHOT_SEC) cutTo(shot + 1);
  const S = SHOTS[shot], t = attractT / SHOT_SEC, e = t * t * (3 - 2 * t) * 0.4 + t * 0.6;
  view.cine ||= { eye: view.eye.clone(), at: view.at.clone(), fov: 55 };
  view.cine.eye.set(lerp(S.from[0], S.to[0], e), lerp(S.from[1], S.to[1], e), lerp(S.from[2], S.to[2], e));
  view.cine.at.set(...S.look); view.cine.fov = 55;
  // push the subject clear of the title card
  view.cine.shift = innerWidth > innerHeight && innerHeight > 520 ? -0.16 : 0;
  view.cine.lift = innerWidth < innerHeight ? 0.22 : 0;
  view.r.fx.fade = Math.min(1, 0.15 + attractT * 1.6, (SHOT_SEC - attractT) * 2.5);
}

// ------------------------------------------------------------ panel
const panel = $('panel');
// Alone, the menu pauses and frees the seat. With company in town the city keeps
// rolling behind the menu for a while, so a glance at the map costs nothing.
function freeze() { linger = 0; live?.stop(); sound.pause(true); if (panel.open && mode === 'play') $('panelTitle').textContent = 'Paused'; }
function openPanel(t) {
  if (!game) return;
  if (mode === 'play' && !paused) {
    paused = true; input.enabled = false; input.clear(); game.clearInput(); persist(); $('shouts').hidden = true;
    if (live?.company && !document.hidden) linger = T.menuLingerSec; else freeze();
  }
  tab = t; renderPanel();
  if (!panel.open) panel.showModal();
  screen(mode === 'play' ? 'paused' : 'menu');
  $('close').focus({ preventScroll: true });
  if (mode === 'play') expose(true);
}
function closePanel() {
  if (panel.open) panel.close();
  if (mode === 'play' && paused) {
    paused = false; input.enabled = true; input.clear();
    if (linger > 0) { linger = 0; if (!settings.online) { live.stop(); netStatus('off'); } }
    else { acc = 0; sound.pause(false); if (settings.online && !DEMO) live.start(); else netStatus('off'); }
    screen('play'); document.activeElement?.blur?.(); expose(true);
  } else if (mode === 'title') screen('title');
}
const TABS = [['jobs', 'Jobs'], ['map', 'Map'], ['garage', 'Garage'], ['help', 'Controls'], ['settings', 'Settings']];
function renderPanel() {
  const inGame = mode === 'play';
  body.dataset.tab = tab;
  $('panelTitle').textContent = inGame ? (linger > 0 ? 'Menu' : 'Paused') : tab === 'help' ? 'How to play' : 'Settings';
  $('close').textContent = inGame ? 'Resume' : 'Done';
  $('tabs').replaceChildren(...(inGame ? TABS.map(([id, name]) => el('button', { role: 'tab', 'aria-selected': String(id === tab), 'data-tab': id, onclick: () => { tab = id; sound.play('ui'); renderPanel(); } }, name)) : []));
  const b = $('panelBody'); b.className = tab === 'map' ? 'mapping' : ''; b.scrollTop = 0;
  b.replaceChildren(...({ jobs: jobsTab, map: mapTab, garage: garageTab, help: helpTab, settings: settingsTab }[tab])());
}
const btn = (text, fn, cls = '', o = {}) => el('button', { class: 'btn ' + cls, onclick: () => { sound.play('ui'); fn(); }, ...o }, text);

function jobsTab() {
  const M = game.missions, s = game.save, out = [];
  out.push(el('div', { class: 'stats' }, ...[[rupees(s.cash), 'Cash'], [`${bitCount(s.done)}/${STORY.length}`, 'Jobs done'], [`${bitCount(s.kites)}/${KITES.length}`, 'Lost kites'], [`${bitCount(s.jumps)}/${city.ramps.length}`, 'Stunt jumps'], [s.best.toLocaleString('en-IN'), 'Best style chain']].map(([v, l]) => el('div', {}, el('b', { text: v }), el('span', { text: l })))));
  const acts = el('div', { class: 'actions' });
  if (M.cur) acts.append(btn('Restart job', () => { const i = M.cur.i; closePanel(); M.cleanup(); game.police.clear(); M.retry = { i, t: 2 }; M.restart(); }, 'go'), btn('Abandon job', () => { closePanel(); M.abandon(); }));
  if (M.fare) acts.append(btn('Cancel fare', () => { M.endFare(); closePanel(); }));
  if (!M.cur && game.has(16)) acts.append(btn('Call golden auto', () => { closePanel(); if (game.player.ride) game.street.hopOff(); if (game.player.car) game.exit(true); game.callRide(); }));
  acts.append(btn('Unstick me', () => { closePanel(); unstick(); }), btn('Quit to title', () => { panel.close(); paused = false; linger = 0; sound.pause(false); toTitle(); }, '', { id: 'quit' }));
  out.push(acts);
  const crew = [...game.peers.values()].filter((q) => q.ready);
  if (crew.length) {
    out.push(el('h3', { text: 'Drivers in town' }));
    for (const q of crew) {
      const d = Math.round(Math.hypot(q.x - game.player.x, q.z - game.player.z));
      out.push(el('div', { class: 'card', style: `--c:#${q.color.toString(16).padStart(6, '0')}` }, el('div', { class: 'grow' }, el('b', { text: q.name }), el('p', { text: `${d} m away${q.f & 64 ? ' · on a job' : q.heat ? ' · wanted' : ''}` })),
        M.cur || d < 40 ? null : btn('Meet up', () => { closePanel(); meet(q); }, 'go')));
    }
  }
  out.push(el('h3', { text: 'The job book' }));
  const av = M.available();
  STORY.forEach((m, i) => {
    const who = CAST[m.giver], done = M.done(i), open = av.includes(i), cur = M.cur?.i === i;
    let act = null;
    if (cur) act = el('b', { text: 'In progress' });
    else if (!M.cur && (open || done)) act = btn(open ? 'Go' : 'Replay', () => { closePanel(); travel(i); }, open ? 'go' : '');
    else if (done) act = el('span', { text: '✓ Done' });
    out.push(el('div', { class: `card${done ? ' done' : !open && !cur ? ' lock' : ''}`, style: `--c:${who.color}` }, el('div', { class: 'badge', text: done ? '✓' : who.tag }),
      el('div', { class: 'grow' }, el('b', { text: open || done || cur ? m.title : '???' }), el('p', { text: open || done || cur ? `${who.name} · ${rupees(m.reward)} — ${m.blurb}` : `Finish “${(m.needs || []).filter((n) => !M.done(n)).map((n) => STORY[n].title).join('” and “')}” first.` })), act));
  });
  return out;
}
function travel(i) {
  const g = game, m = STORY[i];
  if (g.police.stars) return hud.toast('Lose the police before taking a job.', '#ff5252');
  if (g.player.down) return;
  if (g.player.ride) g.street.hopOff();
  const n = nearestEdge(m.start.x, m.start.z), side = Math.sign((m.start.x - n.x) * n.e.dz - (m.start.z - n.z) * n.e.dx) || 1;
  const a = Math.atan2(n.e.dx * side, n.e.dz * side);
  g.missions.endFare(true);
  g.teleport(m.start.x, m.start.z, a);
  if (g.player.car?.wrecked) g.exit(true);
  if (!g.player.car) { const c = g.spawnCar('auto', g.player.x, g.player.z, a, 1); c.mine = true; g.enter(c, true); }
  hud.track = i; g.missions.start(i);
}
function meet(q) {
  const g = game, p = g.player; if (p.down) return;
  if (g.police.stars) return hud.toast('Lose the police before meeting up.', '#ff5252');
  if (p.ride) g.street.hopOff();
  g.missions.endFare(true);
  const n = nearestEdge(q.x, q.z), dir = Math.sin(q.a) * n.e.dx + Math.cos(q.a) * n.e.dz >= 0 ? 1 : -1;
  const s = Math.min(n.e.len - 16, Math.max(16, n.s - dir * 12)), off = Math.min(3, n.e.w / 2) * dir;
  g.teleport(n.e.a.x + n.e.dx * s + n.e.dz * off, n.e.a.z + n.e.dz * s - n.e.dx * off, Math.atan2(n.e.dx * dir, n.e.dz * dir));
}
function unstick() {
  const g = game, p = g.player; if (p.down) return;
  if (g.police.stars) { hud.toast('No shortcuts while the police are watching.'); return; }
  if (p.ride) g.street.hopOff();
  const n = nearestEdge(p.x, p.z), s = Math.min(n.e.len - 20, Math.max(20, n.s));
  g.teleport(n.e.a.x + n.e.dx * s + n.e.dz * 3, n.e.a.z + n.e.dz * s - n.e.dx * 3, Math.atan2(n.e.dx, n.e.dz));
}

let bigMap = null;
function mapTab() {
  const cv = el('canvas', { id: 'bigmap', width: 1000, height: 1000, role: 'button', 'aria-label': 'City map. Tap to set a waypoint.' });
  bigMap = new MapView(cv);
  const draw = () => bigMap.drawFull(game, hud.markers.filter((m) => !m.wp), hud.path, hud.goal?.color);
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect(), w = MapView.toWorld((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    game.waypoint = game.waypoint && Math.hypot(game.waypoint.x - w.x, game.waypoint.z - w.z) < 25 ? null : w;
    game.street.track = false;
    hud.routeT = 0; hud.slow = 0; hud.update(game, view, 0); draw(); sound.play('ui');
  });
  draw();
  const L = (c, t) => el('div', {}, el('i', { style: `--c:${c}` }), t);
  return [el('div', { class: 'mapwrap' }, cv, el('div', { class: 'legend' }, el('b', { text: 'Tap the map to drop a waypoint.' }),
    L('#ff8a3d', 'U · S · P — job givers'), L('#ffc928', '◆ Objective'), L('#40ffb0', '■ G — garage: repair and respray to clear heat'), L('#ff8a3d', '▲ Stunt jump'), L('#c68642', '● Cutting chai (heal)'), L('#ffb300', 'Street event'), L('#00e5ff', 'Other drivers'), L('#ff3030', '▲ Police'), L('#e040fb', '◆ Your waypoint'),
    el('p', { text: 'Narrow grey lanes through blocks are galis: shortcuts only small rides and runners can use.' })))];
}
function garageTab() {
  return [el('h3', { text: `Ustad Motors · ${rupees(game.save.cash)}` }), el('p', { text: 'Permanent upgrades. They follow you into every ride.' }),
    ...PERKS.map((k, i) => { const own = game.has(k.bit); const b = btn(own ? 'Owned' : rupees(k.cost), () => { if (game.buy(i)) renderPanel(); }, own ? '' : 'go'); b.disabled = own || game.save.cash < k.cost; return el('div', { class: 'card', style: `--c:${own ? '#5dffa0' : '#ffb300'}` }, el('div', { class: 'grow' }, el('b', { text: k.name }), el('p', { text: k.desc })), b); })];
}
function helpTab() {
  const dl = (rows) => el('dl', { class: 'keys' }, ...rows.flatMap(([k, v]) => [el('dt', {}, ...k.split(' ').map((x) => el('kbd', { text: x }))), el('dd', { text: v })]));
  const touch = [el('h3', { text: 'Touch' }), el('p', { text: 'Left thumb: steer and drive, or run. Push anywhere but down to accelerate; pull down to brake and reverse; push to the edge on foot to sprint. Drag anywhere on the right to look around. Tap the minimap for the full map.' })];
  const keys = [el('div', {}, el('h3', { text: 'Driving' }), dl([['W S', 'Accelerate, brake, reverse'], ['A D', 'Steer'], ['Space', 'Handbrake drift'], ['Shift', 'Josh boost'], ['H', 'Horn (or click): parts the traffic'], ['F', 'Get in / out, or ride with a friend'], ['R', 'Next radio station'], ['C', 'Change camera']])),
    el('div', {}, el('h3', { text: 'On foot' }), dl([['W A S D', 'Move'], ['Shift', 'Sprint'], ['Space', 'Jump'], ['J', 'Swing the bat (or click). From range, hurl a coconut'], ['Q C', 'Dodge roll (or right-click)'], ['E', 'Interact, start jobs, take fares'], ['Drag', 'Look around']])),
    el('div', {}, el('h3', { text: 'Everywhere' }), dl([['M', 'Map'], ['B', 'Route to the street event'], ['T', 'Shout to your crew (then 1–6)'], ['V', 'Camera distance'], ['G', 'Call golden auto (upgrade)'], ['N', 'Mute'], ['Esc', 'Pause']])),
    el('div', {}, el('h3', { text: 'Gamepad' }), dl([['RT LT', 'Gas / brake'], ['A', 'Boost · jump'], ['X', 'Drift · attack'], ['B', 'Boost · dodge'], ['Y', 'Enter / exit'], ['RB', 'Horn · interact'], ['L3', 'Horn · sprint'], ['LB', 'Route to event · attack'], ['D-pad', '↑ use · ← radio · → shout · ↓ camera']]))];
  return [...(isTouch() ? touch : []), el('div', { class: 'cols' }, ...keys),
    el('h3', { text: 'Rules of the road (loosely)' }),
    el('p', { text: 'India drives on the left. Mostly. Skim past traffic, drift and catch air to build a style chain; it pays out in rupees when the chain ends, and fills your Josh boost. Crashing hard throws the chain away.' }),
    el('p', { text: 'Cause enough chaos and the traffic police come looking. Break their line of sight and stay hidden until the stars stop flashing, or drive through a garage marked G. Back lanes and courtyards hide you faster. If they pin you down, that’s a challan.' }),
    el('p', { text: 'Cows have right of way. Always. On foot you can pat one for a small blessing. Cutting chai refills health and boost.' }),
    el('h3', { text: 'Playing together' }),
    el('p', { text: 'With Live city on you share Kesarabad with up to seven other drivers. Street events kick off every couple of minutes: rescue mangoes together, gang up on a runaway tow truck, or race. Walk up to a friend’s ride and press F to hop in as a passenger. If a friend has the cops on them, get close and press E to draw the heat away. Use “Meet up” in the menu to catch up with them. Whenever you’re the only one in town, a local crew joins in instead.' })];
}
function settingsTab() {
  const changed = (k) => {
    store.set('settings', settings); applySettings();
    if (k === 'quality') { autoQuality = false; view.setQuality(settings.quality); const q = QUALITY[settings.quality]; game.traffic.target = q.traffic; game.crowd.target = q.peds; }
    if (k === 'assist' && game) game.assist = settings.assist;
  };
  const row = (label, sub, ctl) => el('label', { class: 'set' }, el('span', {}, label, sub ? el('small', { text: sub }) : null), ctl);
  const sw = (k, label, sub) => { const b = el('button', { class: 'sw', id: 'set-' + k, 'aria-pressed': String(settings[k]), 'aria-label': label, onclick: (e) => { e.preventDefault(); settings[k] = !settings[k]; b.setAttribute('aria-pressed', settings[k]); b.textContent = settings[k] ? 'On' : 'Off'; changed(k); } }, settings[k] ? 'On' : 'Off'); return row(label, sub, b); };
  const sl = (k, label, sub, min = 0, max = 1) => { const i = el('input', { type: 'range', id: 'set-' + k, min, max, step: 0.05 }); i.value = settings[k]; i.addEventListener('input', () => { settings[k] = +i.value; changed(k); }); return row(label, sub, i); };
  const q = el('select', { id: 'set-quality' }, ...Object.entries(QUALITY).map(([k, v]) => el('option', { value: k }, v.label))); q.value = settings.quality; q.onchange = () => { settings.quality = q.value; changed('quality'); };
  const out = [el('div', { class: 'cols' },
    el('div', {}, el('h3', { text: 'Sound' }), sw('sound', 'Sound'), sl('musicVol', 'Radio volume'), sl('sfxVol', 'Effects volume'), sw('radioSubs', 'Radio subtitles'), sw('captions', 'Show honks as text')),
    el('div', {}, el('h3', { text: 'Picture & comfort' }), row('Graphics', 'Lower this if the frame rate struggles', q), sl('shake', 'Screen shake'), sl('flash', 'Flashing lights'), sw('motion', 'Speed effects', 'Field-of-view kick and motion blur'), sl('sens', 'Look sensitivity', '', 0.3, 2.5)),
    el('div', {}, el('h3', { text: 'Play' }), sw('online', 'Live city', 'Share the streets with other players'), sw('guide', 'Guide me to the next job'), sw('autoGas', 'Auto-accelerate'), sw('assist', 'Relaxed mode', 'Half damage and more time on the clock'), sw('vibrate', 'Vibration', 'On supported phones')))];
  if (mode === 'title' && (save.done || save.kites)) { let armed = false; const b = btn('Erase saved progress', () => { if (!armed) { armed = true; b.textContent = 'Really erase? Tap again'; return; } save = freshSave(); store.set('save', save); hints = new Set(); store.set('hints', []); closePanel(); toTitle(); }); out.push(el('div', { class: 'actions' }, b)); }
  return out;
}
function applySettings() {
  sound?.vol();
  body.classList.toggle('calm', settings.flash < 0.3);
  const b = $('btnSound'); b.firstChild.firstChild.setAttribute('href', settings.sound ? '#i-sound' : '#i-mute'); b.setAttribute('aria-label', settings.sound ? 'Mute' : 'Unmute');
}

// ------------------------------------------------------------ wiring
function toggleShouts(force) {
  const s = $('shouts'); s.hidden = force === undefined ? !s.hidden : !force;
}
function shout(i) { toggleShouts(false); game.street.shout(i); }
function meta(a, code) {
  if (!game || TRAILER) return false;
  if (panel.open) {
    if (a === 'pause') { closePanel(); return true; }
    if (a === 'map' && tab === 'map' && code !== 'Tab') { closePanel(); return true; }
    if (a === 'confirm') { (document.activeElement?.closest?.('#panel') ? document.activeElement : $('close')).click(); return true; }
    return false;
  }
  if (a === 'mute') { settings.sound = !settings.sound; store.set('settings', settings); applySettings(); return true; }
  if (mode === 'title') { if (a === 'confirm' || (a === 'start' && !document.activeElement?.closest?.('button'))) { play(); return true; } return false; }
  switch (a) {
    case 'pause': if (!$('shouts').hidden) toggleShouts(false); else openPanel('jobs'); break;
    case 'map': openPanel('map'); break;
    case 'radio': if (game.player.car || game.player.ride) { sound.nextStation(); store.set('settings', settings); expose(true); } else hud.toast('The radio lives in your ride. Hop in something first.'); break;
    case 'track': { const on = game.street.toggleTrack(); hud.routeT = hud.slow = 0; if (on) sound.play('ui'); break; }
    case 'cam': view.mode = (view.mode + 1) % 3; break;
    case 'shout': if (input.usingPad) shout(Math.floor(Math.random() * SHOUTS.length)); else toggleShouts(); break;
  }
  return true;
}

function wire() {
  $('play').onclick = () => { sound.play('ui'); play(); };
  $('tHelp').onclick = () => openPanel('help');
  $('tSettings').onclick = () => openPanel('settings');
  $('tOnline').onclick = () => { settings.online = !settings.online; store.set('settings', settings); syncOnline(); sound.play('ui'); };
  $('close').onclick = closePanel;
  panel.addEventListener('cancel', (e) => { e.preventDefault(); closePanel(); });
  panel.addEventListener('click', (e) => { if (e.target === panel) { const r = panel.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closePanel(); } });
  const click = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
  click('btnPause', () => meta('pause')); click('btnSound', () => meta('mute')); click('btnRadio', () => meta('radio')); click('btnCam', () => meta('cam')); click('btnShout', () => toggleShouts()); click('mapBtn', () => meta('map')); click('evGo', () => meta('track'));
  click('prompt', () => game.press(hud.promptAct || 'use'));
  $('shouts').replaceChildren(...SHOUTS.map((s, i) => el('button', { onclick: () => shout(i) }, el('kbd', { text: String(i + 1) }), ' ', s)));
  addEventListener('resize', () => view?.resize());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); if (mode === 'play' && !paused && !DEMO) openPanel('jobs'); else if (linger > 0) freeze(); else live?.stop(); } last = 0; });
  addEventListener('pagehide', () => { persist(); if (linger > 0) freeze(); else live?.stop(); });
  $('scene').addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (mode === 'play' && !paused) openPanel('jobs'); });
}

// ------------------------------------------------------------ loop
const playerMode = () => (game.player.car ? 'drive' : game.player.ride ? 'riding' : 'foot');
let shownMode = '';
function syncMode() {
  const pm = playerMode();
  if (pm === shownMode) return;
  shownMode = pm; body.classList.remove('drive', 'foot', 'riding'); body.classList.add(pm);
  const h = $('tHand'); h.lastChild.textContent = pm === 'foot' ? 'Jump' : 'Drift'; h.querySelector('use').setAttribute('href', pm === 'foot' ? '#i-jump' : '#i-drift');
  if (pm === 'foot') { view.yaw = view.heading; view.orbit = 0; }
  hud.slow = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = last ? (now - last) / 1000 : 1 / 60; last = now;
  const cap = SOFT ? 0.5 : T.maxCatchUpSec, dt = Math.min(raw, cap);
  if (!game || document.hidden || held) return;
  input.poll(dt);
  if (paused) { if (linger <= 0) return; linger -= raw; if (linger <= 0) { freeze(); return; } }
  let scale = 1;
  if (game.slowMo > 0) { game.slowMo -= dt; scale = 0.35; }
  const warp = QUICK && pilot && game.missions.cur?.t > 1 ? 4 : 1;
  acc += dt * scale * warp;
  let n = 0;
  const maxN = Math.ceil((cap / T.stepSec) * warp) + 1;
  const [lx, ly] = input.takeLook();
  if (mode === 'play') {
    if (lx || ly) view.look(lx, ly);
    syncMode();
    hud.pad = input.usingPad;
  }
  while (acc >= T.stepSec - 1e-6 && n < maxN) {
    const inp = pilot ? pilot.step(T.stepSec) : mode === 'play' ? input.read(playerMode(), view.heading, settings.autoGas) : NO_INPUT;
    game.step(inp, T.stepSec);
    acc -= T.stepSec; n++;
  }
  if (n === maxN) acc = 0;
  if (mode === 'play') {
    live.update(dt);
    if (live.status === 'live') { const t = liveLabel(); if ($('netText').textContent !== t) $('netText').textContent = t; }
    view.r.fx.fade = 1;
    view.autoFollow = pilot ? 4 : 0;
    if ((saveT += dt) > 20) { saveT = 0; persist(); }
  } else attract(dt);
  if (SOFT) {
    if (now - drawnAt >= drawGap) {
      const t0 = performance.now();
      view.draw(game, Math.min(1, (now - drawnAt) / 1000));
      view.r.sync();
      drawGap = Math.min(4000, Math.max(250, (performance.now() - t0) * 5)); drawnAt = now;
    } else view.follow(game, dt * scale);
  } else view.draw(game, dt * scale);
  if (mode === 'play') { hud.update(game, view, dt); sound.update(game, dt, view.heading); expose(); }
  if (!SOFT && view.adapt(raw) && autoQuality && settings.quality !== 'low') {
    settings.quality = settings.quality === 'high' ? 'medium' : 'low';
    view.setQuality(settings.quality); const q = QUALITY[settings.quality]; game.traffic.target = q.traffic; game.crowd.target = q.peds;
  }
}
// A few plain facts for automated checks and curious players.
let expT = 0;
function expose(now) {
  if (!now && (expT -= 1) > 0) return; expT = 6;
  const d = body.dataset, g = game, p = g.player;
  d.mode = playerMode(); d.cash = g.save.cash; d.stars = g.police.stars; d.job = g.missions.cur ? g.missions.cur.m.id : ''; d.step = g.missions.cur ? g.missions.cur.si : -1;
  d.x = p.x.toFixed(1); d.z = p.z.toFixed(1); d.speed = Math.round(Math.abs(p.car ? p.car.v : p.v || 0) * 3.6); d.peers = g.peers.size; d.honks = g.stats.honks; d.cars = g.traffic.cars.length; d.done = bitCount(g.save.done); d.hp = Math.round(p.hp);
  d.event = g.street.w.phase; d.ride = p.ride || 0; d.shared = g.street.local ? 0 : 1; d.runs = runs; d.perks = g.save.perks; d.down = p.down ? p.downKind : ''; d.ctx = g.context()?.short || ''; d.station = settings.station; d.tab = panel.open ? tab : '';
}

async function boot() {
  if (coarse) setTouch(true);
  const fonts = ['40px Shrikhand', '20px Teko', '20px Baloo', '700 20px Kalam'].map((f) => document.fonts.load(f, 'aअ').catch(() => {}));
  await Promise.race([Promise.all(fonts), new Promise((r) => setTimeout(r, 2500))]);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  try {
    if (TRAILER) { settings.quality = QUALITY[params.get('q')] ? params.get('q') : 'high'; Object.assign(settings, { shake: 0.5, flash: 0.8, motion: true, captions: true }); }
    view = new View($('scene'), settings);
  } catch (err) {
    console.error(err);
    $('loadText').textContent = 'Kesarabad needs WebGL 2 to run. Try enabling hardware acceleration, or open this page in a recent Chrome, Safari or Firefox.';
    screen('error'); return;
  }
  view.touch = isTouch();
  hud = new Hud(settings);
  if (TRAILER) { const { director } = await import('./trailer.js'); $('loading').hidden = true; director({ view, hud, settings }); return; }
  sound = new Sound(settings, { station: (s, t) => hud.station(s, t), radio: (w, t, c) => hud.radioLine(w, t, c) });
  input = new Input($('scene'), { press: (a) => game.press(a), meta, touch: () => setTouch(true), mode: playerMode, sens: () => settings.sens, digit: (i) => { if ($('shouts').hidden) return false; shout(i); return true; } });
  addEventListener('keydown', (e) => { if (isTouch() && /^Key[WASD]$/.test(e.code) && !coarse) setTouch(false); });
  wire(); applySettings();
  toTitle();
  $('loading').hidden = true;
  // Test and capture handle: drive the simulation without waiting on the renderer.
  window.hornOK = {
    get game() { return game; }, view, settings, hud, get live() { return live; }, get sound() { return sound; },
    auto(o) { pilot = o ? new Autopilot(game, o) : null; return pilot; },
    hold(on = true) { held = on; },
    attract(i, t = 2) { cutTo(i); attractT = t; attract(0); view.draw(game, 1 / 30); },
    run(sec, inp) { for (let i = 0, n = Math.round(sec / T.stepSec); i < n; i++) { game.step(pilot ? pilot.step(T.stepSec) : inp ? { ...NO_INPUT, camYaw: view.heading, ...inp } : input.read(playerMode(), view.heading, settings.autoGas), T.stepSec); if (i % 6 === 0) { view.updateCamera(game, 0.1); hud.update(game, view, 0.1); } } syncMode(); view.draw(game, 1 / 30); hud.slow = hud.mapT = 0; hud.update(game, view, 1 / 30); expose(true); },
  };
  if (SOFT) { view.r.scale = 0.6; view.resize(); body.classList.add('lite'); }
  body.dataset.ready = '1';
  if (DEMO || params.has('play')) play();
  requestAnimationFrame(frame);
}
boot();
