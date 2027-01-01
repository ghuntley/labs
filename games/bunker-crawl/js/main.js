import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { T, STEP } from './tuning.js';
import { clamp, rng, dist } from './util.js';
import * as H from './hero.js';
import { CLASSES } from './classes.js';
import { RARITY, item, makeItem } from './loot.js';
import { ENEMIES, MAX_FLOOR, FLOORS, floorName, stratumOf, isBossFloor } from './bestiary.js';
import { createGame, step, press, moveTo, respawn, refresh, finishFloor, clearInput, checkClear, killFoe, hurtPlayer, damageFoe } from './sim.js';
import { addAlly } from './ai.js';
import { createBot, drive } from './bot.js';
import { $, h, ic, btn, text, fmt, wallet } from './dom.js';
import { icon } from './icons.js';
import { Hud } from './hud.js';
import { Input, DEFAULT_KEYS, keyName } from './input.js';
import { Sheet, TABS } from './sheet.js';
import { Creator, draft, planner, settings, help, maxFloor } from './menus.js';
import { Sound } from './audio.js';
import { Room, Crew, records } from './live.js';

const Q = new URLSearchParams(location.search);
const TRAILER = Q.has('trailer'), DEMO = Q.has('demo'), DEBUG = Q.has('debug') || DEMO;
const body = document.body;

// ---------- preferences ----------
const PREF = 'bunker-crawl.prefs-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = { quality: 'auto', zoom: 1, ui: 1, shake: reduced ? 0 : 0.8, flash: reduced ? 0.25 : 0.9, motion: reduced ? 0 : 1, hitStop: !reduced, haptics: true, music: 0.6, sfx: 0.85, muted: false, captions: false, chatter: true,
  attackMode: 'hold', dragAim: true, lefty: false, mouseAim: true, clickMove: true, speed: '1', salvage: '0', numbers: true, guide: true, hints: true, crew: 0, taught: 0 };
const prefs = { ...DEF };
{ const s = read(PREF); if (s && typeof s === 'object') for (const k in DEF) if (typeof s[k] === typeof DEF[k]) prefs[k] = s[k];
  prefs.keys = { ...DEFAULT_KEYS }; for (const k in DEFAULT_KEYS) if (typeof s?.keys?.[k] === 'string') prefs.keys[k] = s.keys[k]; }
for (const k of ['shake', 'flash', 'motion', 'music', 'sfx']) prefs[k] = clamp(prefs[k] || 0);
prefs.zoom = clamp(prefs.zoom || 1, 0.8, 1.25); prefs.ui = clamp(prefs.ui || 1, 0.85, 1.3); prefs.crew = clamp(prefs.crew | 0, 0, 3);
if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (!TRAILER) storage.set(PREF, JSON.stringify(prefs)); };

let touch = matchMedia('(pointer: coarse)').matches;
const setTouch = t => { if (t !== touch || !body.dataset.input) { touch = t; body.classList.toggle('touch', t); body.dataset.input = t ? 'touch' : 'mouse'; } };
setTouch(touch);

const sound = TRAILER ? { event() {}, play() {}, apply() {}, setScene() {}, setHeat() {} } : new Sound(prefs);
const progress = createProgress('bunker-crawl', records);
const hud = new Hud();

let view, camp, V, images, gpu;
let screen = 'loading', hero = null, g = null, run = null, crew = null, room = null, sheetOpen = false;
let acc = 0, last = 0, stop = 0, stopAt = 0, slow = 0, redraw = true, saveT = 0, dirty = false, shop = null, pity = 0, resultAt = 0, tally = null, loading = false;
const plan = { floor: 1 };
let floorsEntered = 0;
const showcase = H.createHero({ ...draft(0), look: { ...H.randomLook(rng(21), 0), ...CLASSES[0].look, back: 0, face: 0, skin: 2 } });

const newSeed = () => (Q.has('seed') ? Number(Q.get('seed')) >>> 0 : (Math.random() * 2 ** 32) >>> 0);
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const buzz = ms => { if (prefs.haptics && touch && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };
let toastT;
function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }

// ---------- persistence ----------
function loadHero(d) { hero = d ? H.unpack(d) : null; shop = null; if (hero) plan.floor = maxFloor(hero); }
function save() { if (!hero || DEMO) return; dirty = false; saveT = 0; const d = H.pack(hero); if (H.validSave(d)) progress.checkpoint(d); else console.warn('save rejected'); }

// ---------- rendering ----------
function detect() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return { level: 'low', soft: true };
    if (/Mali-4|Mali-T|Mali-G5|Adreno \(TM\) [3-5]|PowerVR/i.test(name)) return { level: 'low' };
    return { level: touch ? 'medium' : 'high' };
  } catch { return null; }
}
const LEVELS = ['low', 'medium', 'high', 'ultra'];
const levelFor = () => (LEVELS.includes(Q.get('q')) ? Q.get('q') : TRAILER ? 'high' : prefs.quality === 'auto' ? gpu.level : prefs.quality);
const softRatio = () => Math.min(1, Math.sqrt(160e3 / (innerWidth * innerHeight)));
function makeView() {
  let c = $('scene');
  if (view) { view.dispose(); const n = c.cloneNode(); c.replaceWith(n); c = n; }
  view = new V.View(c, levelFor(), images, TRAILER ? { preserve: true, ratio: 1 } : gpu.soft && !Q.get('q') ? { ratio: softRatio() } : {});
  c.dataset.quality = view.level;
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (c === view.canvas) pause(); });
  c.addEventListener('webglcontextrestored', () => { if (c === view.canvas) rebuildView(); });
  camp = new V.Camp(view);
  applyPrefs();
}
function rebuildView() { const shot = camp.shot; makeView(); camp.shot = shot; if (g) view.setGame(g); redraw = true; perf.t = perf.n = perf.slow = 0; }
const perf = { t: 0, n: 0, slow: 0, settle: 4 };
function adapt(raw) {
  if (prefs.quality !== 'auto' || Q.get('q') || gpu.soft || screen !== 'play') return;
  if ((perf.settle -= raw) > 0) return;
  perf.t += raw; perf.n++; if (raw > 1 / 40) perf.slow++;
  if (perf.t < 3) return;
  const bad = perf.slow / perf.n, r = view.r;
  if (bad > 0.5) { if (r.scale > 0.7) { r.scale -= 0.1; view.resize(); } else if (view.level !== 'low') { gpu.level = LEVELS[LEVELS.indexOf(view.level) - 1]; rebuildView(); perf.settle = 5; } }
  else if (bad < 0.03 && r.scale < 1) { r.scale = Math.min(1, r.scale + 0.05); view.resize(); }
  perf.t = perf.n = perf.slow = 0;
}

function applyPrefs() {
  if (view) { Object.assign(view.comfort, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion }); view.zoomK = prefs.zoom; }
  Object.assign(hud.opts, { numbers: prefs.numbers, chatter: prefs.chatter, captions: prefs.captions, hints: prefs.hints, guide: prefs.guide, scale: prefs.ui });
  document.documentElement.style.setProperty('--ui', prefs.ui);
  body.classList.toggle('calm', prefs.motion === 0); body.classList.toggle('lefty', prefs.lefty);
  for (const k of document.querySelectorAll('kbd[data-key]')) k.textContent = keyName(prefs.keys[k.dataset.key]);
  $('mute').innerHTML = icon(prefs.muted ? 'mute' : 'sound'); $('mute').setAttribute('aria-pressed', String(!prefs.muted));
  if (g) { g.autoSalvage = +prefs.salvage; g.input.auto = prefs.attackMode === 'auto'; }
  sound.apply(); redraw = true;
}

// ---------- app facade for menus ----------
const app = {
  prefs, savePrefs, toast, binding: null,
  get hero() { return hero; }, get inCamp() { return !g; },
  sound: n => sound.play(n),
  applyPrefs: k => { applyPrefs(); if (k === 'quality' && levelFor() !== view.level) rebuildView(); },
  changed() { dirty = true; if (g) { refresh(g); hud.slowT = 0; } else { drawCamp(); } redraw = true; },
  built: i => { camp.load(hero.camp); camp.built(i); },
  shop: () => (shop ||= { n: 0, stock: H.shopStock(hero, hero.runs * 7919 + hero.kills) }),
  restock() { shop.n++; shop.stock = H.shopStock(hero, (Math.random() * 2 ** 31) >>> 0); },
  closeSheet: () => closeSheet(), toTitle: () => toTitle(), ranks: () => ranks(),
  redraw: () => { redraw = true; },
  cheer: () => camp.cheer(pickOne(['shout', 'raise', 'slash', 'cast'])),
  create(d) {
    const go = () => { hero = H.createHero(d); shop = null; plan.floor = 1; save(); sound.play('confirm'); if (pendingCoop) { pendingCoop = false; startCoop(); } else startRun(1); };
    if (hero && !DEMO) ask('Replace your survivor?', `${H.heroName(hero)}, your level ${hero.lv} ${CLASSES[hero.cls].name}, will be gone for good.`, 'Replace', go); else go();
  },
};
let pendingCoop = false;
const sheet = new Sheet($('sheet'), app), creator = new Creator(app);

function ask(title, msg, yes, fn) { text('askH', title); text('askB', msg); text('askYes', yes); $('askYes').onclick = () => { $('dlgAsk').close(); fn(); }; $('dlgAsk').showModal(); }
function openDlg(id) {
  if (id === 'dlgSettings') { app.binding = null; settings(app); }
  if (id === 'dlgHelp') help(touch);
  if (id === 'dlgPlan') { plan.floor = clamp(plan.floor, 1, maxFloor(hero)); planner(app, plan); }
  $(id).showModal(); sound.play('click');
}
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { app.binding = null; if (dirty && !g) save(); });
}
function ranks() { const b = $('labs-open'); if (b) { if (dirty) save(); b.click(); } else toast('Leaderboards need a connection. Progress is saved on this device.'); }

// ---------- screens ----------
const SCREENS = ['title', 'create', 'camp', 'hud', 'paused', 'dead', 'result'];
function show(name) {
  screen = name; body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = !(s === name || (s === 'hud' && ['play', 'dead', 'trailer'].includes(name)));
  $('loading').hidden = true;
  const inRun = !!g;
  sound.setScene(inRun ? 'run' : 'camp', name === 'paused');
  if (name !== 'play') dropInput();
  else if (document.activeElement && document.activeElement !== body) document.activeElement.blur();
  redraw = true;
}
function leaveRun() {
  if (g && hero) save();
  room?.leave(); crew = null; g = null; run = null; body.dataset.mode = '';
  if (sheetOpen) { sheetOpen = false; $('sheet').hidden = true; body.classList.remove('sheet'); }
}
function toTitle() {
  leaveRun(); pendingCoop = false; progress.menu();
  drawTitle(); camp.shot = 'title'; camp.spin = 0.35; show('title');
}
function drawTitle() {
  const has = !!hero;
  text('playLbl', has ? 'Continue' : 'Create survivor');
  text('playSub', has ? `${H.heroName(hero)} · level ${hero.lv} ${CLASSES[hero.cls].name}` : 'Six callings, endless builds');
  $('newHero').hidden = !has; $('quick').hidden = has;
  text('record', has ? `Deepest floor B${Math.max(1, hero.deep)} · ${fmt(hero.kills)} evicted${hero.best ? ` · best haul ${fmt(hero.best)}` : ''}` : '');
}
function toCreate(coop) { pendingCoop = !!coop; creator.open(); camp.shot = 'create'; camp.spin = 0.3; show('create'); }
function toCamp() { leaveRun(); progress.menu(); if (!hero) return toTitle(); plan.floor = clamp(plan.floor, 1, maxFloor(hero)); camp.shot = 'camp'; drawCamp(); show('camp'); }
function drawCamp() {
  if (!hero) return;
  const C = CLASSES[hero.cls];
  $('campWho').style.setProperty('--c', C.color);
  $('campWho').replaceChildren(ic(C.id), h('div', h('b', H.heroName(hero)), h('small', `Level ${hero.lv} ${C.name}`)));
  $('campWallet').replaceChildren(wallet(hero));
  const badge = { stats: H.attrFree(hero), skills: H.skillFree(hero), gear: hero.bag.filter(c => H.compare(hero, c) > 0).length };
  $('campNav').replaceChildren(...TABS.map(([id, n, i]) => { const b = btn(h('span', n), () => openSheet(id), { i, data: { tab: id } }); if (badge[id]) b.append(h('i.badge', badge[id])); return b; }));
  const heat = H.heatLevel(hero.heat);
  text('descendSub', `B${plan.floor} · ${floorName(plan.floor)}${heat ? ` · heat ${heat}` : ''}`);
  $('camp').dataset.floor = plan.floor;
}

function openSheet(tab) {
  if (!hero) return;
  sheetOpen = true; dropInput();
  if (!g) progress.hold();
  $('sheet').hidden = false; body.classList.add('sheet');
  if (screen !== 'camp' && screen !== 'play') $(screen).hidden = true;
  sheet.open(tab); sound.play('page'); redraw = true;
}
function closeSheet() {
  if (!sheetOpen) return;
  sheetOpen = false; $('sheet').hidden = true; body.classList.remove('sheet'); sound.play('back');
  save(); last = 0; redraw = true;
  if (screen === 'camp') { progress.menu(); drawCamp(); }
  else if (screen !== 'play') { $(screen).hidden = false; if (screen === 'result') drawResultButtons(); }
}

// ---------- runs ----------
function fadeTo(fn) {
  if (loading) return; loading = true;
  const f = $('fade'); f.classList.add('on');
  setTimeout(() => { try { fn(); } finally { loading = false; requestAnimationFrame(() => f.classList.remove('on')); } }, gpu.soft || DEMO ? 30 : T.feel.fadeSec * 1000);
}
function enterFloor(floor, seed, coop) {
  const ng = createGame(hero, { floor, seed, coop, small: DEMO, god: DEMO, pity, autoSalvage: +prefs.salvage });
  g = ng; acc = stop = slow = 0;
  g.input.auto = prefs.attackMode === 'auto';
  run.floor = floor; run.lv0 = hero.lv; run.bag0 = new Set(hero.bag.map(c => c[0])); run.idle = 0; run.ended = false; run.best0 = hero.best; run.deadT = 0; run.n = ++floorsEntered;
  run.bot = DEMO ? createBot({ loot: false }) : null;
  if (DEMO && hero.lv < 2) { H.gainXp(hero, 400); refresh(ng); }
  if (!coop) for (let i = 0; i < prefs.crew; i++) addAlly(ng, i);
  if (coop && crew) crew.attach(ng);
  progress.start(coop ? 'crew-haul-v1' : 'haul-v1');
  if (sheetOpen) { sheetOpen = false; $('sheet').hidden = true; body.classList.remove('sheet'); }
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  view.setGame(ng); hud.reset(ng); perf.settle = 3;
  $('hud').dataset.run = run.n; $('hud').dataset.state = 'live';
  $('abRally').hidden = $('abEmote').hidden = $('live').hidden = !coop;
  body.dataset.mode = coop ? 'coop' : 'solo';
  if (!coop) $('hud').dataset.live = 0;
  show('play');
  const st = stratumOf(floor);
  hud.banner(`B${floor} · ${st.name}`, floorName(floor), isBossFloor(floor) ? 'Something important lives down here.' : (floor - 1) % 3 === 0 ? st.desc : '', 3.2, 'now');
  if (!(prefs.taught & 1)) hud.hint(touch ? 'Drag on the left side to move' : 'WASD to move, or click where you want to go', 8);
  return ng;
}
function startRun(floor) { fadeTo(() => { room?.leave(); crew = null; run = { coop: false }; enterFloor(floor, newSeed(), false); }); }
function startCoop() {
  fadeTo(() => {
    run = { coop: true };
    const link = { get online() { return !!room?.online; }, send: s => !!room?.send(s), emit: (k, r, d) => !!room?.emit(k, r, d), clock: () => performance.now() };
    crew = new Crew(link, { move: (seed, floor, advanced) => {
      const prev = g;
      if (advanced && prev.done) bank(); else save();
      const ng = enterFloor(floor, seed, true);
      if (advanced && prev.done) hud.feed(`B${prev.floor} cleared · ${prev.stats.kills} evicted · haul ${fmt(prev.score)}`, '#ffd34d', 'stairs');
      else hud.feed('Joined a crew already inside', '#8fd8ff', 'crew');
      return ng;
    } });
    enterFloor(clamp(plan.floor, 1, maxFloor(hero)), newSeed(), true);
    setLive(); room?.enter();
  });
}
function setLive() {
  const n = crew?.live ? crew.humans + 1 : 0;
  $('hud').dataset.live = n; text('live', n ? `${n} live` : 'Offline'); $('live').classList.toggle('on', n > 0);
}

function teach(bit, msg, dur = 5) { if (prefs.taught & bit || DEMO) return; prefs.taught |= bit; savePrefs(); hud.hint(msg, dur); }
const key = a => keyName(prefs.keys[a]);

function pause() {
  if (screen !== 'play' || !g || g.done) return;
  if (sheetOpen) closeSheet();
  text('pauseKick', crew?.live ? 'The crew fights on without you' : 'Paused');
  text('pauseTitle', `B${g.floor} · ${floorName(g.floor)}`);
  text('pauseInfo', `${$('goal').textContent} · ${g.stats.kills} evicted · ${fmt(g.stats.scrip)} scrip`);
  save(); show('paused'); if (!touch) $('resume').focus({ preventScroll: true });
}
function resume() { if (screen === 'paused') { last = 0; show('play'); } }

const TIPS = { charge: 'Chargers lock their direction just before they rush. Step sideways.', tank: 'Brutes hit hard but slowly. Dodge out of the circle, then punish the recovery.', bomb: 'Bloats burst when they reach you. Pop them from range or dodge away.', lob: 'Keep moving when things are being lobbed at you.', shoot: 'Gunners show a thin aiming line. Strafe across it.', heal: 'Take out healers first.', summon: 'Summoners keep calling help until you deal with them.', boss: 'Bosses telegraph everything. Save a dodge charge and learn the rhythm.', swarm: 'Swarmers come in packs. Area skills thin them fast.' };
function showDead() {
  const f = ENEMIES.find(e => g.p.cause.endsWith(e.name));
  text('deadBy', `Felled by ${g.p.cause}`);
  const lost = Math.floor(Math.min(hero.scrip, g.stats.scrip * T.death.dropRatio));
  text('deadTip', (g.allies.length ? 'A crewmate standing beside you can help you up. ' : '') + (TIPS[f?.ai] || 'Watch for red telegraphs and keep a flask in reserve.') + (lost ? ` Getting up alone leaves ${fmt(lost)} scrip here to recover.` : ''));
  $('reviveBar').hidden = !g.allies.length;
  if (sheetOpen) closeSheet();
  show('dead'); $('hud').dataset.state = 'down';
  if (!touch) $('respawn').focus({ preventScroll: true });
}

function bank() {
  if (run.ended) return; run.ended = true;
  pity = g.pity;
  const ranked = !DEMO && (run.coop || (+prefs.speed === 1));
  run.ranked = ranked;
  if (DEMO) progress.finish(null); else { dirty = false; progress.finish(ranked ? g.score : null, H.pack(hero)); }
  shop = null;
}
const QUIPS = ['Another floor redistributed.', 'The shareholders have been notified.', 'Asset reallocation complete.', 'Somebody’s inheritance just became a community garden.', 'Consider this a hostile audit.'];
function showResult() {
  bank();
  const s = g.stats, won = g.floor === FLOORS && !run.coop, best = g.score > (run.best0 || 0);
  if (sheetOpen) closeSheet();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  text('resKick', won ? 'Elysium Deep is yours' : `B${g.floor} cleared`);
  text('resTitle', won ? 'The wealth came home' : floorName(g.floor));
  text('resQuip', won ? 'Chairman Vane’s empire now belongs to everyone he locked out. The Offshore Depths are open below.' : pickOne(QUIPS));
  $('total').dataset.v = g.score; text('total', '0'); tally = { t: 0, to: g.score };
  text('resBest', DEMO ? 'Demo · not ranked' : !run.ranked ? 'Reduced speed · not ranked' : best ? 'New best haul!' : `Best haul ${fmt(hero.best)}`);
  const st = [['Evicted', s.kills], ['Time', `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`], ['Scrip', fmt(s.scrip)], ['Experience', fmt(s.xp)], ['Items', s.items], ['Best streak', s.streak]];
  $('stats').replaceChildren(...st.map(([k, v]) => h('div', h('dd', v), h('dt', k))));
  const got = hero.bag.filter(c => !run.bag0.has(c[0])).sort((a, b) => b[2] - a[2]).slice(0, 4);
  $('haul').replaceChildren(...(hero.lv > run.lv0 ? [h('p.gain', ic('up'), `Reached level ${hero.lv}`)] : []), ...got.map(c => h('span.loot', { style: `--c:${RARITY[c[2]].color}` }, ic(item(c).slot), `${RARITY[c[2]].mark} ${item(c).name}`)));
  drawResultButtons();
  if (!run.coop) plan.floor = Math.min(MAX_FLOOR, g.floor + 1);
  $('hud').dataset.state = 'done';
  show('result'); resultAt = performance.now(); sound.play(won ? 'victory' : 'levelup', 0.7);
  if (!touch) $('again').focus({ preventScroll: true });
}
function drawResultButtons() {
  const pts = H.attrFree(hero) + H.skillFree(hero);
  text('again', g.floor >= MAX_FLOOR ? 'Delve again' : `Descend to B${g.floor + 1}`);
  text('resSheet', pts ? `Spend ${pts} points` : 'Check gear');
}

// ---------- input ----------
const active = () => screen === 'play' && g && !g.done && !sheetOpen && !loading;
function foeAt(x, y) {
  let best = null, bd = 1e9; const P = [0, 0, 0];
  for (const f of g.foes) {
    if (f.hp <= 0 || dist(f, g.p) > 22) continue;
    view.r.project(f.x, 1, f.z, P);
    const d = Math.hypot(P[0] - x, P[1] - y), r = 34 + f.r * 30 * (view.h / 800);
    if (d < r && d < bd) { bd = d; best = f; }
  }
  return best;
}
function useAt(x, y) {
  const P = [0, 0, 0];
  for (const o of [...g.chests.filter(c => !c.open), ...g.shrines.filter(s => !s.used), ...g.notes.filter(n => !n.read), ...(g.open ? [g.lv.exit] : [])]) {
    view.r.project(o.x, 0.6, o.z, P); if (Math.hypot(P[0] - x, P[1] - y) < 40 && dist(o, g.p) < 20) return o;
  }
  return null;
}
function mouseAim() { const m = input.mouse; if (!m) return null; const e = foeAt(m.x, m.y); return e ? { x: e.x, z: e.z, e } : view.r.pick(m.x, m.y); }
let emoteI = 0, clickHold = null;
function dropInput() { input.clear(); clickHold = null; if (g) clearInput(g); }
function quickEquip() {
  const c = hud.quick, i = c ? hero.bag.indexOf(c) : -1; if (i < 0) return;
  H.equip(hero, i); refresh(g); dirty = true; hud.quick = null; $('quickEquip').hidden = true; hud.slowT = 0; sound.play('equip'); hud.feed(`Equipped ${item(c).name}`, RARITY[c[2]].color, 'check');
}
function act(a, aim) {
  if (a === 'pause') return screen === 'paused' ? resume() : pause();
  if (a === 'confirm') { const b = { title: 'play', camp: 'descend', paused: 'resume', dead: 'respawn', result: 'again', create: 'createGo' }[screen]; if (b && !sheetOpen) $(b).click(); return; }
  if (a === 'gear' || a === 'skills' || a === 'stats') { if (sheetOpen) return closeSheet(); if (['play', 'camp', 'paused', 'result'].includes(screen)) openSheet(a); return; }
  if (!active()) return;
  if (a === 'map') { hud.big = !hud.big; $('mapBtn').classList.toggle('big', hud.big); hud.drawMap(g); return; }
  if (a === 'equip') return quickEquip();
  if (a === 'rally') { if (crew && !crew.rally()) { hud.refuse('rally'); sound.play('refuse'); } return flush(); }
  if (a === 'emote') { crew?.emote(g.open ? 4 : g.p.hp < g.p.s.maxHp * 0.4 ? 2 : [0, 3, 1, 5][emoteI++ % 4]); return flush(); }
  let target = null;
  if (aim === 'mouse') target = mouseAim();
  else if (aim) { const sk = g.p.s.skills[+a[1]]; if (sk) { const d = Math.max(2, (sk.range || 8) * aim.m); target = { x: g.p.x + aim.x * d, z: g.p.z + aim.z * d }; } }
  const what = /^s\d$/.test(a) ? +a[1] : a;
  if (typeof what === 'number' && !g.p.s.skills[what]) { hud.refuse(what); sound.play('refuse'); hud.hint('Empty slot. Learn a new skill in the Skills tab.', 2.5); return; }
  if (run.bot) return;
  const [mx, mz] = input.move(); g.input.mx = mx; g.input.mz = mz;
  press(g, what, target); flush();
}
const input = new Input(prefs, {
  active, act,
  // Only skills that are ready and have somewhere to point wait for release.
  aimable(i) { const p = g.p, sk = p.s.skills[i]; return !!sk && p.cds[i] <= 0.2 && p.moxie >= sk.cost * (1 - p.s.thrift) && sk.at !== 'self' && !(['nova', 'whirl', 'buff', 'orbit', 'summon', 'cone', 'beam'].includes(sk.kind) && sk.at !== 'target'); },
  yaw: () => view?.yaw ?? Math.PI / 4, mode: setTouch,
  key(e, a) {
    if (e.code === 'Escape' || (e.code === 'KeyP' && !a)) {
      if (sheetOpen) { e.preventDefault(); closeSheet(); return true; }
      if (screen === 'play') { e.preventDefault(); pause(); return true; }
      if (screen === 'paused') { e.preventDefault(); resume(); return true; }
      if (screen === 'create' && e.code === 'Escape') { toTitle(); return true; }
      return false;
    }
    if (['gear', 'skills', 'stats'].includes(a) && !e.repeat && (sheetOpen || ['play', 'camp'].includes(screen))) { e.preventDefault(); if (sheetOpen && sheet.tab !== a) sheet.open(a); else act(a); return true; }
    if (screen === 'title' && e.code === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); $('play').click(); return true; }
    return false;
  },
  tap(x, y) {
    if (run.bot) return;
    const u = useAt(x, y); if (u) return moveTo(g, u.x, u.z, { use: u });
    const f = foeAt(x, y); if (f) moveTo(g, f.x, f.z, { foe: f });
  },
  click(x, y, phase, force) {
    if (phase === 'up') { if (clickHold) { input.attack.delete('mouse'); if (g?.p.goal?.foe) g.p.goal.hold = false; } clickHold = null; return; }
    if (run.bot) return;
    const f = foeAt(x, y), u = !f && useAt(x, y);
    if (u && !force) return moveTo(g, u.x, u.z, { use: u });
    if (f && !force) { clickHold = 'foe'; moveTo(g, f.x, f.z, { foe: f, hold: true }); return; }
    if (force || !prefs.clickMove) { clickHold = 'attack'; g.input.aim = mouseAim(); input.attack.add('mouse'); press(g, 'attack', g.input.aim); flush(); return; }
    const q = view.r.pick(x, y); clickHold = 'move'; moveTo(g, q.x, q.z); view.fx.ring(q.x, q.z, 0.8, [1, 0.85, 0.5], 0.3, { i: 2 });
  },
});
addEventListener('keydown', e => {
  if (!app.binding) return;
  e.preventDefault(); e.stopPropagation();
  if (e.code !== 'Escape') { const k = app.binding, other = Object.keys(prefs.keys).find(o => prefs.keys[o] === e.code); if (other) prefs.keys[other] = prefs.keys[k]; prefs.keys[k] = e.code; savePrefs(); applyPrefs(); }
  app.binding = null; app.rebound?.();
}, true);

// drag to spin the hero in menus
{
  const sp = $('spin'); let d = null;
  sp.addEventListener('pointerdown', e => { d = { id: e.pointerId, x: e.clientX }; try { sp.setPointerCapture(e.pointerId); } catch {} });
  sp.addEventListener('pointermove', e => { if (d?.id !== e.pointerId) return; const dx = e.clientX - d.x; d.x = e.clientX; camp.spin += dx * 0.012; camp.spinV = dx * 0.5; redraw = true; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) sp.addEventListener(t, () => (d = null));
}

for (const e of document.querySelectorAll('[data-i]')) e.insertAdjacentHTML('afterbegin', icon(e.dataset.i));
const on = (id, fn) => $(id).addEventListener('click', e => { sound.play('click'); fn(e); });
on('play', () => (hero ? toCamp() : DEMO ? app.create(draft(1)) : toCreate(false)));
on('quick', () => app.create(draft(Math.floor(Math.random() * 6))));
on('newHero', () => toCreate(false));
on('coop', () => (hero ? startCoop() : DEMO ? (hero = H.createHero(draft(3)), startCoop()) : toCreate(true)));
on('campCoop', startCoop); on('campBack', toTitle);
on('descend', () => startRun(plan.floor)); on('plan', () => openDlg('dlgPlan')); on('planGo', () => { $('dlgPlan').close(); startRun(plan.floor); });
on('ranks', ranks); on('campRanks', ranks); on('help', () => openDlg('dlgHelp')); on('pauseHelp', () => openDlg('dlgHelp'));
for (const id of ['settings', 'campSettings', 'pauseSettings']) on(id, () => openDlg('dlgSettings'));
on('mute', () => { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); });
on('pause', pause); on('resume', resume); on('quit', toCamp); on('giveUp', toCamp); on('home', toCamp);
on('openGear', () => openSheet('gear')); on('openSkills', () => openSheet(H.skillFree(hero) || !H.attrFree(hero) ? 'skills' : 'stats'));
on('pauseSheet', () => openSheet()); on('resSheet', () => openSheet(H.skillFree(hero) ? 'skills' : H.attrFree(hero) ? 'stats' : 'gear'));
on('respawn', () => { if (g?.p.dead) { respawn(g); flush(); } });
on('again', () => { if (performance.now() - resultAt < T.feel.retryLockSec * 1000) return; const f = Math.min(MAX_FLOOR, g.floor + 1); if (run.coop) startCoop(); else { const r = run; fadeTo(() => { run = r; enterFloor(f, newSeed(), false); }); } });
$('quickEquip').addEventListener('click', quickEquip);
$('mapBtn').addEventListener('click', () => act('map'));

// ---------- simulation events ----------
function flush() { if (g?.events.length) for (const e of g.events.splice(0)) handle(e); }
function hitStop(s) { if (!T.switches.hitStop || !prefs.hitStop || crew || gpu.soft) return; const now = performance.now() / 1000; if (now - stopAt < T.feel.hitStopGapSec && s < T.feel.hitStopHeavySec) return; stopAt = now; stop = Math.max(stop, s); }
function handle(e) {
  const F = T.feel;
  view.event(e, g); hud.event(e, g); sound.event(e, g); crew?.local(e);
  switch (e.type) {
    case 'hit': if (e.mine && !e.dot) { hitStop(e.heavy ? F.hitStopHeavySec : F.hitStopLightSec * (e.crit ? 1.5 : 0.6)); if (e.heavy) buzz(F.vibrateHitMs); } break;
    case 'kill': run.idle = 0; dirty = true; if (e.elite) { hitStop(F.hitStopBossSec * 0.7); buzz(F.vibrateHurtMs); } else hitStop(F.hitStopKillSec * 0.6); break;
    case 'hurt': if (!e.dot) { buzz(e.heavy ? F.vibrateBigMs : F.vibrateHurtMs); if (g.p.hp < g.p.s.maxHp * 0.5 && g.p.flasks) teach(8, touch ? 'Hurt? Tap the flask to heal' : `Hurt? Press ${key('flask')} to drink from your flask`); } break;
    case 'windup': if (dist(e, g.p) < 10) { if (!(prefs.taught & 2)) teach(2, touch ? 'Hold the big button to attack. Tap skills around it.' : `Click a foe or hold ${key('attack')} to attack. ${key('s0')} and ${key('s1')} use skills.`, 6); else if (e.heavy) teach(4, touch ? 'Red on the floor means danger. Tap dodge to roll clear!' : `Red on the floor means danger. ${key('dodge')} to dodge!`); } break;
    case 'cast': if (!e.basic) teach(16, 'Chain different skills quickly for bonus damage', 3.5); break;
    case 'perfect': if (T.switches.slowMo && !crew) slow = T.dodge.perfectSlowSec * 0.6; buzz(30); break;
    case 'bossdead': if (T.switches.slowMo && !crew) slow = F.slowMoSec * 2; hitStop(F.hitStopBossSec); buzz(F.vibrateBigMs); break;
    case 'rampage': buzz(F.vibrateBigMs); break;
    case 'rampageReady': teach(32, touch ? 'Rampage is full. Unleash it!' : `Rampage is full. Press ${key('rampage')}!`); break;
    case 'levelup': buzz(60); setTimeout(() => g && teach(64, touch ? 'You have points to spend. Open Skills at the top right.' : `Points to spend. Press ${key('skills')} for skills or ${key('stats')} for attributes.`), 2500); break;
    case 'pickup': dirty = true; break;
    case 'down': $('hud').dataset.state = 'down'; run.deadT = T.death.respawnSec * 0.8; buzz(200); dropInput(); break;
    case 'revive': run.deadT = 0; $('hud').dataset.state = 'live'; if (screen === 'dead') show('play'); break;
  }
}

// ---------- loop ----------
function tick(dt) {
  const live = !!crew;
  if (g.done) { if (!run.coop || !crew?.live) { if (screen !== 'result' && !run.ended) showResult(); } return dt; }
  if (run.deadT > 0 && (run.deadT -= dt) <= 0 && g.p.dead && !run.bot) showDead();
  if (screen === 'dead') {
    $('reviveFill').style.transform = `scaleX(${clamp(g.p.revive)})`;
    if (live && g.p.downT > T.death.bleedSec) { respawn(g); flush(); }
  }
  if (stop > 0) { stop -= dt; return 0; }
  let k = live ? 1 : clamp(+prefs.speed || 1, 0.5, 1);
  if (slow > 0) { slow -= dt; k *= T.feel.slowMoScale; }
  if (DEMO) k = clamp(+Q.get('demo') || 3, 1, 8);
  if (!run.bot) {
    const [mx, mz] = active() ? input.move() : [0, 0];
    g.input.mx = mx; g.input.mz = mz; g.input.attack = active() && input.attacking;
    if ((mx || mz) && !(prefs.taught & 1)) { prefs.taught |= 1; savePrefs(); hud.hintT = Math.min(hud.hintT, 0.5); }
    g.input.aim = !touch && input.mouseAim && prefs.mouseAim && input.mouse && (clickHold === 'attack' || g.p.act?.kind === 'chan') ? mouseAim() : null;
    if (clickHold === 'move' && (run.re = (run.re || 0) - dt) <= 0 && input.mouse) { run.re = 0.15; const q = view.r.pick(input.mouse.x, input.mouse.y); moveTo(g, q.x, q.z); }
    if (clickHold === 'foe' && !g.p.goal) { clickHold = 'attack'; input.attack.add('mouse'); }
  }
  acc += dt * k;
  let n = 0; const cap = DEMO ? 60 : 20;
  const cur = g;
  while (acc >= STEP && n++ < (gpu.soft ? Math.max(cap, 60) : cap)) {
    if (run.bot) drive(run.bot, g);
    step(g); acc -= STEP;
    if (g.events.length) { flush(); if (g !== cur || g.done) { acc = 0; break; } if (stop > 0) { acc = 0; break; } }
  }
  if (n >= cap) acc = 0;
  if (g.done) return dt;
  // ambience and housekeeping
  let near = 0; for (const f of g.foes) if (f.awake && f.hp > 0 && Math.abs(f.x - g.p.x) < 16 && Math.abs(f.z - g.p.z) < 16) near++;
  sound.setHeat(g.boss?.awake && !g.boss.dead || g.p.rampageT > 0 ? 1 : near ? 0.5 + near * 0.1 : 0);
  run.idle += dt;
  if (run.idle > T.feel.idleHintSec && !near) { run.idle = -30; hud.hint(g.open ? 'The lift is open. Follow the green arrow.' : 'Follow the arrow to find more residents.'); }
  if (g.p.hp < g.p.s.maxHp * 0.3 && !g.p.dead && (run.beat = (run.beat || 0) - dt) <= 0) { run.beat = 1.1; sound.play('heart', 0.8); }
  if (g.p.moving > 0.4 && !g.p.act && (run.stepT = (run.stepT || 0) - dt) <= 0) { run.stepT = 0.3; sound.play('step' + ((Math.random() * 3) | 0), 0.8, 0.9 + Math.random() * 0.2); }
  if (crew?.live && crew.world?.liftAt && room) { const s = Math.ceil((crew.world.liftAt - room.client.now()) / 1000); if (s > 0 && s !== run.liftS) { run.liftS = s; hud.hint(`Lift leaves in ${s}…`, 1.2, true); } }
  if ((saveT += dt) > T.feel.autosaveSec && dirty) save();
  return dt * k;
}

let idleT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = 0; return; }
  const raw = last ? Math.max(0, (now - last) / 1000) : 1 / 60; last = now;
  const dt = Math.min(raw, gpu.soft ? 0.5 : T.clock.maxCatchUpSec);
  input.poll();
  if (g) {
    const frozen = !crew?.live && (screen === 'paused' || sheetOpen || screen === 'result');
    if (crew) { crew.update(dt); setLive(); if (g.events.length) flush(); }
    if (screen === 'result' && tally) { tally.t += dt; const u = clamp(tally.t / T.feel.countUpSec); text('total', fmt(tally.to * (1 - (1 - u) ** 3))); if (u >= 1) tally = null; }
    if (frozen || g.done) { if (!frozen) tick(dt); if (redraw) { redraw = false; view.draw(g, 0); } return; }
    adapt(raw);
    const vdt = tick(dt);
    if (!g) return;
    view.draw(g, Math.min(vdt, 0.1), { aim: input.aiming });
    if (!$('hud').hidden) hud.update(g, view, dt, crew);
    return;
  }
  if (!['title', 'create', 'camp'].includes(screen)) return;
  idleT += dt;
  if (!redraw && ((gpu.soft && idleT < 1) || (prefs.motion === 0 && idleT < 0.5) || (sheetOpen && sheet.tab !== 'look' && sheet.tab !== 'camp' && sheet.tab !== 'pet'))) return;
  const who = screen === 'create' ? creator.hero : hero || showcase;
  camp.shot = screen === 'camp' && sheetOpen ? (sheet.tab === 'camp' ? 'build' : 'side') : screen;
  camp.load(screen === 'create' ? [1, 1, 0, 0, 0, 1, 0, 0] : hero ? hero.camp : [2, 2, 1, 1, 0, 2, 1, 0]);
  const step_ = Math.min(idleT, gpu.soft ? 0.25 : 0.1); idleT = 0; redraw = false;
  camp.draw(who, step_, { snap: gpu.soft || prefs.motion === 0 });
}

// ---------- boot ----------
async function boot() {
  gpu = detect(); if (!gpu) throw new Error('webgl');
  const fonts = Promise.race([Promise.all([document.fonts.load('40px "TD Serif"'), document.fonts.load('700 16px Barlow')]), new Promise(r => setTimeout(r, 2000))]).catch(() => {});
  const [v, r, c] = await Promise.all([import('./view.js'), import('./render.js'), import('./camp.js'), fonts]);
  images = await r.loadImages(); V = { View: v.View, Camp: c.Camp };
  await new Promise(res => setTimeout(res, 20));
  makeView();
  if (TRAILER) { const { director } = await import('./trailer.js'); show('trailer'); window.__TRAILER__ = director({ view, hud, camp }); return; }
  addEventListener('resize', () => { if (gpu.soft && view.r.opts.ratio) view.r.opts.ratio = softRatio(); view.resize(); hud.resize(); redraw = true; });
  lifecycle(() => { dropInput(); if (dirty) save(); if (g) { if (crew) room?.leave(); pause(); } }, () => { last = 0; redraw = true; if (crew) room?.enter(); });
  if (!DEMO) loadHero(progress.data);
  toTitle();
  camp.load(hero ? hero.camp : [2, 2, 1, 1, 0, 2, 1, 0]);
  for (let i = 0; i < 20; i++) camp.draw(hero || showcase, 0.1, { noRender: true });
  requestAnimationFrame(frame);
  progress.mount({
    hosts: [$('labsHost')], boards: { 'haul-v1': 'Best solo haul', 'crew-haul-v1': 'Best co-op haul' }, describe: records.describe,
    apply: d => { if (DEMO || g) return; loadHero(d); if (screen === 'title') drawTitle(); else if (screen === 'camp') { if (hero) drawCamp(); else toTitle(); } redraw = true; },
    ready(client) {
      const panel = $('labs-panel');
      if (panel) new MutationObserver(() => {
        const bad = ['conflict', 'blocked'].includes(panel.dataset.save);
        if (bad && !$('ranks').classList.contains('alert')) toast('Your saved progress needs attention. Open Leaderboard and progress.');
        for (const id of ['ranks', 'campRanks']) $(id).classList.toggle('alert', bad);
      }).observe(panel, { attributes: true, attributeFilter: ['data-save'] });
      room = new Room(client, { joined: () => crew?.joined(), lost: () => { crew?.lost(); setLive(); }, view: (v, me) => { crew?.view(v, me); setLive(); }, event: (e, from) => crew?.remote(e, from) });
      if (crew) room.enter();
    },
  });
  if (DEBUG) window.__td = {
    get g() { return g; }, get hero() { return hero; }, get view() { return view; }, get crew() { return crew; }, get room() { return room; }, get run() { return run; }, prefs, H, T,
    act, flush, sound, start: f => startRun(f),
    hurt(i, frac) { const e = g.roster[i]; damageFoe(g, e, e.maxHp * frac, { crit: true }); flush(); },
    down() { g.god = false; g.p.iframe = 0; g.p.barrier = 0; g.p.sliverAt = g.t; for (let i = 0; i < 20 && !g.p.dead; i++) hurtPlayer(g, 1e7, g.roster[0], { heavy: true }); flush(); },
    clear() { for (const e of g.roster) if (!e.dead) { if (g.net?.live) g.net.hit(Object.assign(e, { hp: 0 }), 1); killFoe(g, e); } checkClear(g); flush(); },
    finish() { if (g.net?.live) g.net.descend(); else finishFloor(g); flush(); },
    give(n = 5000) { H.earn(hero, 'scrip', n); H.earn(hero, 'scrap', 500); H.earn(hero, 'gilt', 50); H.gainXp(hero, 3000); const r = rng(9); for (let i = 0; i < 12; i++) H.addItem(hero, makeItem(r, hero.lv, { r: i % 6 })); H.addGem(hero, 1, 3); H.addGem(hero, 6, 1); app.changed(); },
  };
}
boot().catch(err => {
  console.error(err);
  text('loadMsg', err?.message === 'webgl' ? 'Trickle Down needs WebGL 2. Try a recent Chrome, Safari or Firefox with hardware acceleration on.' : 'Something went wrong opening the bunker. Please reload.');
});
