// Boot, screens and the frame loop.
import { T } from './tuning.js';
import { Sim, noInput } from './sim.js';
import { View } from './view.js';
import { TIERS, TIER_NAMES, autoQuality, lowerTier, Governor } from './gfx/quality.js';
import { progress as fetched } from './gfx/assets.js';
import { Input, keyName, PAD_NAMES } from './input.js';
import { Hud, $, fmt, el, ink } from './hud.js';
import { Sound, cuesFor, moodFor } from './audio.js';
import { Voices, roomFor } from './voice.js';
import { Link } from './net.js';
import { Pilot } from './pilot.js';
import { loadPrefs, buildSettings, buildHelp, buildContents, buildJournal, numeral } from './ui.js';
import { CHAPTERS, sceneById, TOTAL_PAGES } from './story/index.js';
import * as D from './story/dsl.js';
import { BOARD, LIM } from '../core/net.js';
import * as Save from './save.js';
import { CAST } from './cast.js';
import { BARK_PACK } from './lines.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), DEBUG = params.has('debug') || QUICK;
const PREFS = 'house-of-leaves.prefs-v1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const prefs = loadPrefs(TRAILER || QUICK ? null : store.get(PREFS));
const savePrefs = () => { if (!QUICK && !TRAILER) store.set(PREFS, prefs); };

let view, input, hud, sound, voices, link, sim = null, pilot = null;
let screen = 'loading', live = false, last = 0, acc = 0, token = 0, idleT = 0, footT = 0, saveT = 0, shownAt = 0, pending = null, run = null, fromJournal = false;
let progress = { data: Save.blankSave(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, hold() {}, menu() {} };
const perf = { gov: new Governor(), forced: TIERS.includes(params.get('q')) ? params.get('q') : null, n: 0 };
const ASSIST = { gentle: { dmgMul: 0.55, foeHp: 0.8, adapt: true }, normal: {}, hard: { diff: 1.35, foeHp: 1.25 }, story: { god: true } };

const SCREENS = { title: ['title'], play: ['hud'], paused: ['hud', 'pausemenu'], results: ['results'], travel: [] };
function show(s) {
  screen = s; document.body.dataset.screen = s; shownAt = performance.now();
  for (const id of ['title', 'hud', 'pausemenu', 'results']) $(id).hidden = !SCREENS[s]?.includes(id);
  input.enabled = s === 'play'; input.clear();
  if (s !== 'play') { input.unlock(); document.body.classList.remove('choosing'); input.choosing = false; }
  syncTouch();
  if (sound) { sound.duck = s === 'paused'; if (s !== 'play') sound.heat = 0; if (s === 'paused') { voices.hold(); sound.talk = false; } else if (s !== 'play') { voices.stop(); voices.kept = null; sound.talk = false; } sound.apply(); }
}
function syncTouch() { const t = input.device === 'touch'; document.body.classList.toggle('touch', t); $('touch').hidden = !(t && screen === 'play'); if (view) view.autoK = t ? 1 : 0.5; }
const TOUCH = { move: 'Left thumb', look: 'Drag right side', strike: 'Strike', dodge: 'Dodge', flash: 'Flash', call: 'Call', flare: 'Flare', use: 'Use', sprint: 'Push further', ping: '—', join: 'Join', journal: 'Journal' };
function label(a) {
  if (input.device === 'touch') return TOUCH[a] || a;
  if (input.device === 'pad') return PAD_NAMES[a] || a;
  if (a === 'move') return ['up', 'left', 'down', 'right'].map(k => keyName(prefs.keys[k][0])).join(' ');
  if (a === 'look') return 'Mouse';
  return keyName(prefs.keys[a]?.[0]);
}
const focus = id => { if (input.device !== 'touch') $(id)?.focus({ preventScroll: true }); };
const keep = d => { if (Save.validSave(d)) progress.checkpoint(d); };
const where = s => { const c = CHAPTERS[s.ch]; return `${/^[IVX]+$/.test(c.num) ? c.num + ' · ' : ''}${c.title}`; };

// ------------------------------------------------------------------ title
const TITLE = { ...D.scene('title', { who: 'navy', look: 'night', weather: 'leaves', mods: { ...D.calm, torch: 0 }, map: D.home(['road', 'front'], { biome: 'autumn', seed: 'title', shut: true }) }), key: 'title' };
function attractCam(g) {
  const t = idleT, a = g.L.spots.front, portrait = innerWidth < innerHeight;
  const x = a.x - 16 + Math.sin(t * 0.05) * 3;
  if (portrait) return { eye: [x + 3, 3 + Math.sin(t * 0.13) * 0.2, a.z + 14], at: [a.x - 10, 5, a.z - 20], fov: 1.25, lift: 0.5, focus: [a.x - 10, 0, a.z - 14] };
  return { eye: [x, 2.4 + Math.sin(t * 0.13) * 0.2, a.z + 12], at: [a.x - 9, 4.2, a.z - 18], fov: 0.85, shift: -0.35, focus: [a.x - 10, 0, a.z - 14] };
}
function paintTitle() {
  const d = progress.data, b = Save.bookmark(d), on = Save.started(d);
  $('playlbl').textContent = on ? 'Continue' : 'Begin';
  $('playsub').textContent = on ? `${Save.chapterName(CHAPTERS[b.c])}${b.k || d.mid.length ? ' · ' + CHAPTERS[b.c].scenes[b.k].title : ''} · live expedition` : 'Live expedition · up to four readers';
  $('contentsub').textContent = on ? `${Save.cleared(d)} of ${CHAPTERS.length} chapters · ${Save.pageCount(d)}/${TOTAL_PAGES} pages` : `${CHAPTERS.length} chapters, all open`;
}
function curtain(on, num = '', title = '', sub = '') {
  if (on) { $('cnum').textContent = num; ink($('ctitle'), title); ink($('csub'), sub); }
  $('curtain').classList.toggle('on', on);
}
function toTitle() {
  token++; link.bind(null); link.leave(); live = false; pilot = null; run = null;
  progress.menu(); paintTitle();
  sim = new Sim(TITLE); view.load(sim); view.override = attractCam; view.hideHero = true; view.fade = 1;
  curtain(false); show('title'); sound.music('title'); sound.bed('wind'); focus('play');
}

// ------------------------------------------------------------------ expedition
function begin(online, c, k = 0, place = null) {
  if (run && sim) { frameEvents(); bank(); }
  run = null;
  live = online; run = { c, score: 0, kills: 0, deaths: 0, pages: 0, perfect: 0, time: 0, from: k, assisted: false, skipped: false, ...place?.run };
  progress.start(BOARD);
  if (live) { if (!link.on) link.attach(); } else link.leave();
  pilot = QUICK ? new Pilot({ skip: true, gap: 0.05, think: 0.2, pages: 12 }) : null;
  document.body.dataset.runs = +(document.body.dataset.runs || 0) + 1;
  enter(c, k, place?.snap);
}
async function enter(c, k, resume = null) {
  const my = ++token, ch = CHAPTERS[c], sc = ch.scenes[k];
  if (run.c !== c) { progress.finish(null, progress.data); progress.start(BOARD); Object.assign(run, { c, score: 0, kills: 0, deaths: 0, pages: 0, perfect: 0, time: 0, from: k, assisted: false, skipped: false }); }
  link.bind(null);
  const fresh = k === 0 || screen !== 'play', opens = k === 0 && !resume?.si;
  show('travel');
  curtain(true, opens ? (/^[IVX]+$/.test(ch.num) ? `Chapter ${ch.num}` : ch.part) : where(sc), opens ? ch.title : sc.title, opens ? ch.blurb : '');
  const wait = new Promise(r => setTimeout(r, QUICK ? 30 : opens ? 2600 : fresh ? 1200 : 1500));
  // never hold the player hostage to a slow download
  const heard = QUICK || !voices.on ? null : Promise.race([voices.load(c), new Promise(r => setTimeout(r, T.voiceWaitSec * 1000))]);
  if (heard && !sc.mods?.calm) voices.load(BARK_PACK);
  await Promise.race([view.preload(sc).catch(() => {}), new Promise(r => setTimeout(r, 8000))]);
  await heard;
  await new Promise(r => setTimeout(r, QUICK ? 0 : 350));
  if (my !== token) return;
  const A = QUICK ? { god: true, quick: true } : ASSIST[prefs.assist] || {};
  if (!QUICK && (prefs.assist === 'gentle' || prefs.assist === 'story')) run.assisted = true;
  try {
    sim = new Sim(sc, { ...A, perks: Save.perksOf(progress.data), found: Save.foundIn(progress.data, sc), read: prefs.read, voice: id => voices.secs(c, id), resume, autoBeat: autoBeat(), pace: prefs.pace });
    view.override = null; view.hideHero = false; view.load(sim);
  } catch (e) { console.error(e); return fail('This scene could not be opened. Reload the page to try again.'); }
  pending = null; acc = 0; saveT = 0;
  hud.reset(sim, where(sc));
  if (live) link.bind(sim);
  view.draw(sim, 0, 0);
  await wait;
  if (my !== token) return;
  const m = moodFor(sc, sim.L); sound.music(m.music); sound.bed(m.amb); voices.room = roomFor(sc, m.amb);
  curtain(false); show('play'); document.activeElement?.blur?.(); last = performance.now();
  hud.banner(where(sc), sc.title, sim.resumed && sim.si > 0 ? `Continuing as ${CAST[sc.who].name}` : `as ${CAST[sc.who].name}`);
  frameEvents(0); drawHud(0);
  const nx = ch.scenes[k + 1] || CHAPTERS[c + 1]?.scenes[0];
  if (nx && !QUICK) setTimeout(() => { view.preload(nx).catch(() => {}); if (nx.ch !== c && voices.on) voices.load(nx.ch); }, 4000);
}
// fold the current scene's tallies into the run and the bookmark
function bank() {
  if (!run || !sim || sim.scene.key === 'title' || sim.banked) return;
  sim.banked = true;
  const s = sim.stats; run.score += s.score; run.kills += s.kills; run.deaths += s.deaths; run.pages += s.pages; run.perfect += s.perfect; run.time += sim.t;
  if (s.kills) keep(Save.addKills(progress.data, s.kills));
}
const autoBeat = () => prefs.autoBeat || prefs.assist === 'story';
// Keep the exact place: on each objective, now and then, and whenever play stops.
function autosave() {
  if (!run || !sim || sim.banked || sim.scene.ch === undefined || sim.ending || (sim.t < 3 && !sim.resumed && !sim.si && !sim.step?.objs.some(o => o.done))) return;
  saveT = 0;
  const s = sim.stats;
  keep(Save.withPlace(progress.data, sim.scene.ch, sim.scene.k, sim.snapshot(), { ...run, score: run.score + s.score, kills: run.kills + s.kills, deaths: run.deaths + s.deaths, time: run.time + sim.t }));
}
function sceneDone(skipped) {
  const sc = sim.scene, ch = CHAPTERS[sc.ch];
  frameEvents(); bank(); if (skipped) run.skipped = true;
  if (sc.k + 1 < ch.scenes.length) { keep(Save.withPlace(progress.data, sc.ch, sc.k + 1, { si: 0, mask: 0, x: 0, z: 0, hp: 0, flares: 0 }, run)); enter(sc.ch, sc.k + 1); return; }
  chapterDone(ch);
}
function chapterDone(ch) {
  link.bind(null);
  const before = progress.data, first = !Save.doneOf(before, ch.i), whole = run.from === 0 && !run.skipped;
  const flawless = whole && run.deaths === 0;
  const score = Math.min(T.maxScore, Math.round(run.score + T.score.chapter + (flawless ? T.score.noDeath : 0)));
  const next = Save.finishChapter(before, ch.i, score, flawless);
  const ranked = whole && !run.assisted;
  progress.finish(ranked ? score : null, next);
  const R = $('results'); R.dataset.score = score; R.dataset.ch = ch.i;
  $('reyebrow').textContent = `${/^[IVX]+$/.test(ch.num) ? 'Chapter ' + ch.num : ch.part} · finished`;
  ink($('rtitle'), ch.title); $('rscore').textContent = fmt(score);
  if (!QUICK && prefs.shake > 0) { const t0 = performance.now(), roll = now => { const k = Math.min(1, Math.max(0, (now - t0) / T.countUpMs)); $('rscore').textContent = fmt(score * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(roll); }; roll(t0); }
  $('rbest').textContent = !whole ? 'Partial chapter, unranked' : run.assisted ? 'Assisted, unranked' : score > before.best && before.best ? 'New best' : flawless ? 'Unbroken' : '';
  const rows = [['Pages found', `${Save.pagesIn(next, ch.i)} / ${ch.pages}`], ['Foes banished', run.kills], ['Times fallen', run.deaths], ['Time', `${Math.floor(run.time / 60)}:${String(Math.floor(run.time % 60)).padStart(2, '0')}`]];
  $('rstats').replaceChildren(...rows.map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))));
  const gifts = first ? Save.offer(next, ch.i) : [], have = Save.perksOf(next);
  $('perkbox').hidden = !gifts.length;
  $('perks').replaceChildren(...gifts.map(g => {
    const b = el('button', { className: 'perk' }, el('b', { textContent: g.name }), el('span', { textContent: g.text }), el('small', { textContent: `Rank ${(have[g.id] || 0) + 1} of ${g.max}` }));
    b.dataset.perk = g.id; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => { sound.play('chime'); keep(Save.withPerk(progress.data, g.id)); for (const o of $('perks').children) { o.disabled = o !== b; o.setAttribute('aria-pressed', String(o === b)); o.onclick = null; } focus('next'); };
    return b;
  }));
  const nx = CHAPTERS[ch.i + 1];
  ink($('rnext'), nx ? `Next: ${Save.chapterName(nx)}. ${nx.blurb}` : 'You have reached the last page.');
  $('next').hidden = !nx;
  show('results'); sound.play('win'); sound.music('title');
  if (!gifts.length) focus(nx ? 'next' : 'home'); else if (input.device !== 'touch') $('perks').firstChild.focus({ preventScroll: true });
}

function pause() {
  if (screen !== 'play') return;
  const sc = sim.scene;
  $('pauseeye').textContent = where(sc); ink($('pausetitle'), sc.title);
  ink($('pausenote'), (sim.step ? sim.step.text + '.' : sim.lull ? 'Someone is speaking.' : 'This scene is ending.').replace(/([.?!])\.$/, '$1') + (live && link.roster.size ? ' Your companions carry on without you.' : ''));
  autosave();
  if (live) link.leave();
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); document.activeElement?.blur?.(); last = performance.now(); acc = 0; voices.release();
  if (sim.choice) { input.choosing = true; document.body.classList.add('choosing'); }
  if (live) { link.attach(); link.bind(sim); }
}
function otherScene() { if (!live || !sim) return null; for (const r of link.roster.values()) if (r.scene !== sim.scene.id && sceneById(r.scene)) return r; return null; }
function joinOther() { const r = otherScene(); if (!r || screen !== 'play') return; const s = sceneById(r.scene); frameEvents(); bank(); enter(s.ch, s.k); }

// ------------------------------------------------------------------ frame
function buzz(ms) { if (prefs.vibrate && input.device === 'touch') navigator.vibrate?.(ms); }
function frameEvents() {
  const ev = sim.events.splice(0); if (!ev.length) return;
  view.handle(sim, ev); hud.handle(sim, ev);
  for (const e of ev) {
    if (!QUICK) for (const [n, v, k, x, cap, delay, pan] of cuesFor(e, sim)) { sound.play(n, v, k, x, delay, pan); if (cap) hud.caption(cap); }
    if (e.type === 'page') { keep(Save.withPage(progress.data, sim.scene.ch, sim.scene.page0 + e.o.idx)); link.feed(3); }
    else if (e.type === 'kill') { link.feed(e.f.D.boss ? 10 : 1); buzz(20); }
    else if (e.type === 'hurt') buzz(50);
    else if (e.type === 'beat') buzz(e.grade === 'miss' ? 8 : 18);
    else if (e.type === 'photo') buzz(25);
    else if (e.type === 'stepDone' || (e.type === 'used' && !e.remote)) saveT = Math.max(saveT, T.autosaveSec - 0.5);
  }
}
function netInfo() {
  const st = link.status, n = link.count;
  const net = !live ? 'ALONE' : st === 'live' ? (n > 1 ? `EXPEDITION · ${n}` : 'EXPEDITION OPEN') : st === 'connecting' ? 'CONNECTING' : st === 'retrying' ? 'RECONNECTING' : 'OFFLINE';
  const roster = live ? [...link.roster.entries()].map(([seat, r]) => { const s = sceneById(r.scene); return `${r.name} · ${r.scene === sim.scene.id ? (sim.peers.get(seat)?.down ? 'down' : 'here') : s ? numeral(CHAPTERS[s.ch]) : ''}`; }) : [];
  const o = otherScene();
  return { net, live: live && st === 'live', ping: live && st === 'live' && roster.length > 0 && input.device === 'touch', roster, beacon: (link.world?.b || 0) / LIM.beacon, join: o ? `Join ${o.name}` : '' };
}
function drawHud(dt) {
  const sc = sim.scene, got = sim.objs.reduce((n, o) => n + (o.kind === 'page' && o.done ? 1 : 0), 0);
  hud.update(sim, view, dt, { ...netInfo(), score: run.score + (sim.banked ? 0 : sim.stats.score), pages: sc.notes.length ? `Pages ${got}/${sc.notes.length}` : '' });
}
function toWorld(r) {
  const y = view.cam.yaw, fx = Math.sin(y), fz = Math.cos(y), I = noInput();
  I.mx = fx * r.y - fz * r.x; I.mz = fz * r.y + fx * r.x;
  for (const k of ['sprint', 'strike', 'strikeHeld', 'dodge', 'flash', 'call', 'flare', 'use', 'pick']) I[k] = r[k];
  if (input.locked) I.aim = y;
  I.view = y;
  return I;
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), rdt = Math.min(0.1, raw); last = now;
  input.poll();
  if (!sim) return;
  if (screen === 'play') {
    const shared = sim.peers.size > 0, speed = QUICK ? (shared ? 3 : 12) : shared ? 1 : prefs.speed, dt = 1 / T.stepHz;
    if (!QUICK && speed < 1) run.assisted = true;
    const r = input.read(rdt);
    if (r.lx || r.ly) view.look(r.lx, r.ly);
    if (!pilot) { const I = toWorld(r); if (pending) for (const k of ['strike', 'dodge', 'flash', 'call', 'flare', 'use']) I[k] ||= pending[k]; if (pending && I.pick < 0) I.pick = pending.pick; pending = I; }
    acc += rdt * speed; let n = 0; const cap = QUICK ? 80 : T.maxCatchUpSteps + 1;
    while (acc >= dt && n < cap) {
      const I = pilot ? pilot.input(sim, dt) : pending;
      sim.update(dt, I); acc -= dt; n++;
      if (!pilot) { for (const k of ['strike', 'dodge', 'flash', 'call', 'flare', 'use']) I[k] = false; I.pick = -1; }
    }
    if (n >= cap) acc = 0;
    link.update(rdt); frameEvents(); if (!QUICK) voices.follow(sim, rdt);
    const p = sim.p;
    if (p.speed > 1.5 && p.st === 'move' && !sim.mods.float && !sim.mods.ride && (footT -= rdt * p.speed) <= 0) { footT = 1.7; sound.play('foot', 0.8, sim.L.roomAt(p.x, p.z)?.out ? 0.7 : 1.2); }
    let foes = 0; for (const f of sim.foes) if (!f.dead && f.aware) foes++;
    sound.heat = sim.bossFoe || sim.step?.flee ? 1 : foes ? Math.min(0.8, 0.35 + foes * 0.12) : 0;
    const sdt = sim.stop > 0 ? rdt * 0.1 : sim.slow > 0 ? rdt * T.perfectSlowScale : rdt;
    view.draw(sim, sdt * (QUICK ? 2 : speed), rdt);
    drawHud(rdt); govern(raw);
    if ((saveT += rdt) > T.autosaveSec) autosave();
    if (sim.done) sceneDone(false);
  } else if (screen === 'title') { idleT += rdt; view.draw(sim, rdt, rdt); govern(raw); }
  else if (screen === 'results' && (perf.n++ & 1) === 0) view.draw(sim, rdt * 2, rdt * 2);
}
function govern(dt) {
  if (prefs.quality !== 'auto' || perf.forced) return;
  const act = perf.gov.sample(dt), R = view.R;
  if (act === 'resize') R.dyn = perf.gov.dyn;
  else if (act === 'lower' && R.tier !== 'min') { const q = lowerTier(R.tier); setQuality(q); if (screen === 'play') hud.toast(`Graphics lowered to ${TIER_NAMES[q]}`); }
}
function setQuality(q) {
  if (q === view.R.tier) return;
  view.R.setTier(q); view.R.dyn = 1; perf.gov.reset(); document.body.dataset.quality = q;
  view.R.loadMaterials().catch(() => {});
  if (sim) { const o = view.override, cam = { ...view.cam }; view.load(sim); view.override = o; Object.assign(view.cam, cam); view.draw(sim, 0, 0); }
}
function applyPrefs(k) {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, sens: prefs.sens, invert: prefs.invert, autoCam: prefs.autoCam, cine: prefs.cine, bright: prefs.bright, dof: prefs.dof });
  sound.vol.voice = prefs.voice; sound.setVol('music', prefs.music); sound.setVol('sfx', prefs.sfx); sound.mute(prefs.muted || TRAILER);
  voices.on = prefs.voice > 0 && !prefs.muted;
  if (!voices.on) { voices.silence(); if (sim?.line) sim.line.held = false; } else if (k && sim?.scene.ch !== undefined && !QUICK) voices.load(sim.scene.ch);
  hud.opts.hints = prefs.hints && !QUICK; hud.opts.subs = prefs.subs; hud.opts.captions = prefs.captions;
  document.documentElement.style.setProperty('--u', prefs.text);
  document.body.classList.toggle('still', prefs.shake === 0 && prefs.flash < 0.5);
  if (k === 'keys') { input.rebind(); hud.relabel(); }
  if (k === 'seen') hud.seen.clear();
  if (k === 'read' && sim) sim.o.read = prefs.read;
  if (k === 'pace' && sim) sim.o.pace = prefs.pace;
  if ((k === 'autoBeat' || k === 'assist') && sim) sim.o.autoBeat = autoBeat();
  if (k === 'quality') { perf.forced = null; setQuality(pickQuality()); }
  if ((k === 'bright' || k === 'dof') && sim && screen === 'paused') view.draw(sim, 0, 0);
  if (k) savePrefs();
}

// ------------------------------------------------------------------ wiring
function openDlg(id) {
  const cur = run && sim?.scene.ch !== undefined ? sim.scene.ch : null;
  if (id === 'dlg-settings') buildSettings($('setbody'), prefs, input, applyPrefs, view.R.tier);
  else if (id === 'dlg-help') buildHelp($('helpbody'), label);
  else if (id === 'dlg-journal') buildJournal($('jbody'), progress.data, cur, cur !== null ? hud.log : null, voices.on && !QUICK ? async (c, vid, over) => {
    const on = await voices.preview(c, vid), mine = voices.cur;
    if (on) { const w = setInterval(() => { if (voices.cur !== mine || mine.done) { clearInterval(w); over(); } }, 200); }
    return on;
  } : null);
  else buildContents($('toclist'), $('tocdetail'), progress.data, cur ?? Save.bookmark(progress.data).c, (c, k, on, again) => { fromJournal = false; $(id).close(); sound.play('confirm'); begin(on, c, k, again ? Save.placeOf(progress.data) : null); }, cur !== null ? live : true);
  $(id).showModal();
  const sc = $(id).querySelector('.scroll'); sc.scrollTop = 0;
  if (id === 'dlg-contents') $('toclist').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' });
}
function openJournal() { if (screen !== 'play') return; pause(); fromJournal = true; openDlg('dlg-journal'); }

// Move focus to the nearest control in a direction, for gamepads.
function walkFocus(dir) {
  const root = document.querySelector('dialog[open]') || (screen === 'play' ? $('choiceopts') : $(SCREENS[screen]?.at(-1) || 'game'));
  const cur = document.activeElement, [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  if (dx && cur?.type === 'range') { cur.stepUp(dx); cur.dispatchEvent(new Event('input')); return; }
  if (dx && cur?.tagName === 'SELECT') { cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + dx)); cur.dispatchEvent(new Event('change')); return; }
  const all = [...root.querySelectorAll('button:not(:disabled), input, select, summary')].filter(e => e.getClientRects().length);
  if (!all.length) return;
  let best = null;
  if (all.includes(cur)) {
    const mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = mid(cur); let bs = 1e9;
    for (const e of all) { if (e === cur) continue; const [u, v] = mid(e), along = (u - x) * dx + (v - y) * dy, off = Math.abs((u - x) * dy + (v - y) * dx); if (along > 4 && along + off * 2 < bs) { bs = along + off * 2; best = e; } }
    // choices sit side by side or stacked, so either way works
    if (!best && root.id === 'choiceopts') best = all[(all.indexOf(cur) + (dx + dy) + all.length) % all.length];
  } else best = all.find(e => e.classList.contains('primary')) || all[0];
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); sound.play('ui', 0.4); }
}

function bind() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd, 0.8); fn(); });
  const cont = online => { const b = Save.bookmark(progress.data); begin(online, b.c, b.k, Save.placeOf(progress.data)); };
  on('play', () => cont(true), 'confirm'); on('solo', () => cont(false), 'confirm');
  on('contents', () => openDlg('dlg-contents')); on('contents2', () => openDlg('dlg-contents'));
  on('journalbtn', () => openDlg('dlg-journal')); on('journal2', () => openDlg('dlg-journal')); on('jbtn', openJournal);
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  on('pause', pause); on('resume', resume); on('quit', () => { frameEvents(); bank(); toTitle(); });
  on('restart', () => { frameEvents(); bank(); keep(Save.moveTo(progress.data, sim.scene.ch, sim.scene.k)); if (live) link.attach(); enter(sim.scene.ch, sim.scene.k); });
  on('skipscene', () => { if (live) link.attach(); sceneDone(true); });
  on('joinbtn', joinOther); on('pingbtn', () => input.onAction('ping'));
  on('skip', () => { if (sim?.ending) sim.update(0.001, { ...noInput(), skipAll: true }); else if (sim?.line) { sim.skipLine(); $('skip').blur(); } });
  const guard = fn => () => { if (performance.now() - shownAt > 500) fn(); };
  on('next', guard(() => { const c = run.c + 1; run = null; begin(live, c, 0); }), 'confirm');
  on('home', guard(() => { toTitle(); openDlg('dlg-contents'); }));
  $('prompt').addEventListener('click', () => { if (screen === 'play') input.pressed.add(sim.focus ? 'use' : ({ flash: 'flash', call: 'call', strike: 'strike' })[sim.target()?.how] || 'use'); $('prompt').blur(); });
  hud.onPick = i => { input.pick = i; };
  hud.onCard = o => { if (o && sim) sim.hush(l => l.note === o); };
  hud.onChoice = open => { input.choosing = open; if (open) { input.clear(); input.unlock(); if (input.device !== 'touch') $('choiceopts').firstChild?.focus({ preventScroll: true }); } else document.activeElement?.blur?.(); };
  hud.seen = new Set(prefs.seen); hud.onHint = id => { if (!prefs.seen.includes(id)) { prefs.seen.push(id); savePrefs(); } };
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => d.close();
    d.addEventListener('close', () => { input.capture = null; if (d.id === 'dlg-journal' && screen !== 'play') voices.stop(); if (fromJournal && d.id === 'dlg-journal') { fromJournal = false; resume(); } });
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('keydown', e => { if (d.id === 'dlg-journal' && fromJournal && prefs.keys.journal.includes(e.code) && e.code !== 'Tab') { e.preventDefault(); d.close(); } });
  }
  document.addEventListener('pointerlockchange', () => { if (!input.locked) { if (input.releasing) input.releasing = false; else if (screen === 'play' && !sim?.choice) pause(); } });
  input.onDevice = () => { syncTouch(); hud.relabel(); };
  input.onAction = a => {
    if (a === 'pause') { if (document.querySelector('dialog[open]')) return false; if (screen === 'play') { pause(); return true; } if (screen === 'paused') { resume(); return true; } return false; }
    if (a === 'mute') { prefs.muted = !prefs.muted; applyPrefs('muted'); if (screen === 'play') hud.toast(prefs.muted ? 'Sound off' : 'Sound on'); }
    if (a === 'journal') openJournal();
    if (a === 'join') joinOther();
    if (a === 'ping' && live && link.roster.size) { link.ping(); hud.toast('You signalled the expedition', '#9fd8ff'); }
    if (a.startsWith('nav-')) { walkFocus(a.slice(4)); return false; }
    if (a === 'confirm') { const dlg = document.querySelector('dialog[open]'), f = document.activeElement; if (dlg) { if (f && dlg.contains(f) && /^(BUTTON|INPUT|SUMMARY)$/.test(f.tagName) && f.type !== 'range') f.click(); else dlg.close(); } else (document.activeElement?.tagName === 'BUTTON' ? document.activeElement : $({ title: 'play', paused: 'resume', results: 'next' }[screen]))?.click(); }
    if (a === 'back') { const dlg = document.querySelector('dialog[open]'); if (dlg) dlg.close(); else if (screen === 'paused') resume(); }
    return false;
  };
  const hide = () => { if (screen === 'play') pause(); else if (screen === 'paused') autosave(); input.clear(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
  addEventListener('pageshow', () => { last = performance.now(); });
  addEventListener('resize', () => { if (sim && screen === 'paused') view.draw(sim, 0, 0); });
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); autosave(); if (!perf.forced && prefs.quality === 'auto') { prefs.ceiling = lowerTier(view.R.tier); savePrefs(); } link.leave(); sim = null; fail('The picture was lost. Reload the page to carry on from where you were.'); });
}

function pickQuality() {
  const q = perf.forced || prefs.quality;
  if (TIERS.includes(q)) return q;
  if (TRAILER) return 'high';
  let gpu = '';
  try { const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) || ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* fall through */ }
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
  const best = autoQuality({ gpu, mobile, tablet: Math.min(window.screen.width, window.screen.height) >= 700, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8 });
  // after the picture was lost once, ask less of the device
  return TIERS.includes(prefs.ceiling) && TIERS.indexOf(prefs.ceiling) < TIERS.indexOf(best) ? prefs.ceiling : best;
}
function fail(msg) { token++; screen = 'error'; document.body.dataset.screen = 'error'; $('bootmsg').textContent = msg; curtain(false); for (const id of ['title', 'hud', 'pausemenu', 'results', 'touch']) $(id).hidden = true; }

async function boot() {
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  if (typeof DecompressionStream === 'undefined' || typeof createImageBitmap === 'undefined') return fail('This game needs a newer browser. Update Safari, Chrome or Firefox and try again.');
  if (TRAILER) $('scene').dataset.keep = 1;
  try { view = new View($('scene'), pickQuality()); }
  catch (e) { console.warn(e); return fail(/WebGL/.test(e.message) ? 'House of Leaves needs WebGL 2. Try a current browser with hardware acceleration turned on.' : 'The game failed to start: ' + e.message); }
  document.body.dataset.quality = view.R.tier;
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  hud = new Hud(label); sound = new Sound(); voices = new Voices(sound); voices.onSpeak = n => { document.body.dataset.heard = n; }; applyPrefs();
  const meter = setInterval(() => { if (fetched.asked) $('bootbar').style.setProperty('--v', Math.min(0.95, fetched.got / Math.max(fetched.asked, 45)).toFixed(2)); }, 100);
  const loading = Promise.all([view.init(), TRAILER ? null : view.preload({ ...TITLE, who: '' })]);
  loading.catch(() => {});
  if (!TRAILER) {
    link = new Link({
      joined: r => { if (screen === 'play') hud.toast(`${r.name} joined the expedition`, '#9fd8ff'); },
      left: r => { if (screen === 'play') hud.toast(`${r.name} left the expedition`, '#888'); },
      ping: r => { const s = sceneById(r.scene); if (screen === 'play') { hud.toast(`${r.name} signals from ${s ? s.title : 'afar'}`, '#9fd8ff'); sound.play('chime', 0.5); } },
    });
    bind();
    try {
      const mod = await import('../../progress.js');
      const real = mod.createProgress('house-of-leaves', { initial: Save.blankSave(), valid: Save.validSave, legacy: () => null });
      progress = QUICK ? { data: Save.blankSave(), start: () => real.hold(), finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, hold() {}, menu() {}, mount: real.mount } : real;
    } catch { /* memory only */ }
  }
  try { await loading; } catch (e) { clearInterval(meter); console.warn(e); return fail('The game could not be downloaded. Check your connection and reload the page.'); }
  clearInterval(meter);
  if (TRAILER) { const { install } = await import('./trailer.js'); document.body.dataset.screen = 'trailer'; await install({ view, hud }); return; }
  toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  let got = false;
  progress.mount?.({
    hosts: [$('host'), $('host2')], boards: { [BOARD]: 'Best chapter' }, describe: Save.describe, formatScore: fmt,
    apply: () => { if (screen === 'title') paintTitle(); },
    ready: client => { got = true; link.setClient(client); },
  });
  const watch = setInterval(() => { if (got) clearInterval(watch); else if (document.querySelector('.labs-offline') || !progress.mount) { clearInterval(watch); link.unavailable(); } }, 300);
  if (DEBUG) window.HOL = { get sim() { return sim; }, get screen() { return screen; }, get run() { return run; }, get data() { return progress.data; }, T, view, link, input, hud, prefs, sound, voices, CHAPTERS, begin, setQuality, sceneDone, autosave, setPilot: (on, o) => { pilot = on ? new Pilot(o) : null; } };
}
boot();
