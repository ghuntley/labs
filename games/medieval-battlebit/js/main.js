// Boot, screens and the frame loop.
import { T, F } from '../core/tuning.js';
import { CLASSES, TEAMS, VEHICLES, WEAPONS } from '../core/data.js';
import { POINTS, ground } from '../core/map.js';
import { OP, AT, DEAD, ALIVE } from '../core/sim.js';
import { blankSave, validSave, record } from '../core/save.js';
import { clamp, damp } from '../core/util.js';
import { Game } from './game.js';
import { View } from './view.js';
import { Hud, esc, SQUAD } from './hud.js';
import { Input, keyName } from './input.js';
import { Sound } from './audio.js';
import { Cues } from './cues.js';
import { Link } from './net.js';
import { Pilot } from './pilot.js';
import { icon } from './icons.js';
import { loadPrefs, savePrefs, classPicker, rankHtml, buildSettings, buildHelp, paintSpawns, paintBoard } from './ui.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const DEBUG = Q.has('debug'), QUICK = Q.has('quick'), TRAILER = Q.has('trailer');
const body = document.body;

function pickQuality(prefs) {
  const q = Q.get('q') || prefs.quality;
  if (['min', 'low', 'medium', 'high'].includes(q)) return q;
  let soft = false, weak = false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) { const ext = gl.getExtension('WEBGL_debug_renderer_info'), r = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); soft = /swiftshader|llvmpipe|software|basic render/i.test(r); weak = /mali-[gt]?[0-5]\d?\b|adreno.{0,10}[1-5]\d\d\b|powervr/i.test(r); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  } catch { /* let the renderer report it */ }
  if (soft || weak) return 'low';
  return prefs.mobile ? 'medium' : 'high';
}

let progress = { data: blankSave(), checkpoint(d) { this.data = d; }, start() {}, finish(s, d) { if (d) this.data = d; }, hold() {}, menu() {} };

async function boot() {
  const prefs = loadPrefs();
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const canvas = $('scene'); if (TRAILER) canvas.dataset.keep = '1';
  let view;
  try { view = new View(canvas, TRAILER && !Q.get('q') ? 'high' : pickQuality(prefs)); }
  catch (err) { console.error(err); body.dataset.screen = 'error'; $('bootmsg').textContent = 'Bannerbreak needs WebGL 2. Try a current browser with hardware acceleration turned on.'; return; }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); body.dataset.screen = 'error'; $('bootmsg').textContent = 'The graphics context was lost. Reload the page to rejoin the fight.'; });

  if (TRAILER) { const { startTrailer } = await import('./trailer.js'); startTrailer(view); return; }

  const sound = new Sound({ master: prefs.master, music: prefs.music, sfx: prefs.sfx });
  let screen = 'loading', game = null, attract = null, mode = 'solo', pilot = QUICK ? new Pilot() : null, cues = new Cues();
  let runs = 0, acc = 0, last = performance.now(), deadT = 0, endT = 0, sel = AT.auto, boardOn = false, slowT = 0, ranked = true, recorded = false, pausedFrom = 'play', uiT = 0;

  const input = new Input(canvas, $('touch'), {
    noLock: Q.has('nolock') || QUICK,
    pause: why => onPauseKey(why),
    ui: (a, on) => { if (screen !== 'play') return; if (a === 'map') { if (on) showBoard(!boardOn); } else showBoard(on); },
    device: d => { applyDevice(d); if (hud) hud.kitFor = ''; },
    context: () => !!game?.p.ctx,
    menuKey: (code, e) => {
      if (document.querySelector('dialog[open]')) return;
      if (code === 'Enter' || code === 'NumpadEnter') { if (e && e.target?.closest?.('button')) return; if (screen === 'deploy') deploy(); else if (screen === 'title') start('live'); else if (screen === 'paused' && !e) resume(); else if (screen === 'results' && !e) again(); }
    },
  });
  const hud = new Hud(view, input);
  view.onCrumble = ids => { const out = []; cues.crumble(ids, out); for (const c of out) sound.play(c); };

  const link = new Link({
    status: (s, n) => {
      const t = { live: `LIVE · ${n} ${n === 1 ? 'PLAYER' : 'PLAYERS'}`, connecting: 'CONNECTING…', retrying: 'RECONNECTING…', offline: 'OFFLINE · BOTS', full: 'LIVE FULL · BOTS', replaced: 'PLAYING ELSEWHERE', off: mode === 'live' ? 'OFFLINE · BOTS' : 'SOLO' }[s] || 'SOLO';
      $('net').textContent = mode === 'solo' ? 'SOLO' : t; $('net').classList.toggle('live', s === 'live'); hud.data('online', s === 'live' ? 1 : 0); hud.data('net', s);
    },
    joined: m => { hud.toast(`Live battle · ${TEAMS[m.me.team].name}`, link.count > 1 ? `${link.count - 1} other ${link.count === 2 ? 'player is' : 'players are'} on the field` : 'Others can drop in at any time', SQUAD); view.setSky(m.seed % 3); if (game.holdDeploy) game.wantDeploy = false; },
    peer: (name, on) => hud.toast(on ? `${name} joined the battle` : `${name} left the battle`, '', '#ffe09a', 2.5),
  });

  // ------------------------------------------------------------ settings
  function applyPrefs(k) {
    input.sens = prefs.sens; input.invert = prefs.invert; input.toggleAim = prefs.toggleAim; input.toggleSprint = prefs.toggleSprint; input.rebind(prefs.keys);
    Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, fov: prefs.fov });
    hud.scale = prefs.ui; hud.opts.hints = prefs.hints && !QUICK; hud.opts.captions = prefs.captions;
    document.documentElement.style.setProperty('--ui', prefs.ui);
    for (const v of ['master', 'music', 'sfx']) sound.setVol(v, prefs[v]);
    for (const n of document.querySelectorAll('kbd[data-k]')) n.textContent = keyName(input.keys[n.dataset.k]);
    if (game && !QUICK) game.autoRespawn = prefs.autoRespawn;
    hud.cache = {}; hud.kitFor = '';
    if (k) savePrefs(prefs);
  }
  function applyDevice(d) { body.classList.toggle('touch', d === 'touch'); body.classList.toggle('pad', d === 'pad'); syncTouch(); }
  function syncTouch() { $('touch').hidden = !(input.device === 'touch' && screen === 'play' && !boardOn); }
  applyPrefs(); applyDevice(input.device);
  buildSettings($('setbody'), prefs, input, applyPrefs);

  const resize = () => { const w = innerWidth, h = innerHeight; view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h); };
  addEventListener('resize', resize); resize();

  // ------------------------------------------------------------ screens
  const SCREENS = { title: 'title', deploy: 'deploy', paused: 'pausemenu', results: 'results' };
  function show(s) {
    screen = s; body.dataset.screen = s;
    for (const k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('hud').hidden = !(s === 'play' || (s === 'paused' && pausedFrom === 'play'));
    input.enabled = s === 'play'; input.clear();
    if (s !== 'play') { input.unlock(); showBoard(false); game?.p.clearInput(); }
    if (s !== 'play' && s !== 'paused') hud.clearMarks();
    syncTouch();
    if (s === 'play') input.lock();
    else if (input.device === 'keys') { const f = { title: 'play', deploy: 'go', paused: 'resume', results: 'again' }[s]; if (f && s !== 'title') setTimeout(() => { if (screen === s) $(f).focus({ preventScroll: true }); }, 30); }
    if (s === 'play') document.activeElement?.blur?.();
  }
  function showBoard(on) { boardOn = on; $('board').hidden = !on; body.classList.toggle('boarding', on); if (on && game) { paintBoard(game); hud.drawBigMap($('boardmap'), game); $('boardfoot').textContent = input.device === 'touch' ? 'Tap anywhere to close' : ''; } syncTouch(); }

  const setCls = c => { prefs.cls = c; savePrefs(prefs); sound.ui(); if (game) game.p.wantCls = c; paintA(); paintB(); };
  const paintA = classPicker($('classes'), $('classinfo'), () => prefs.cls, setCls), paintB = classPicker($('classes2'), $('classinfo2'), () => prefs.cls, setCls);
  const SIDES = ['With friends', 'Against them', TEAMS[0].name, TEAMS[1].name], DIFFS = ['Recruits', 'Soldiers', 'Veterans'], DIFFK = [0.65, 1, 1.4];
  function paintTitle() {
    $('side').lastElementChild.textContent = SIDES[prefs.side]; $('diff').lastElementChild.textContent = DIFFS[prefs.diff];
    const d = progress.data;
    $('career').innerHTML = d.battles ? `${rankHtml(d.xp)}<div style="margin-top:6px">${d.wins} won of ${d.battles} · ${d.kills.toLocaleString()} felled · best ${d.best.toLocaleString()}</div>` : rankHtml(0);
  }

  function newAttract() {
    attract = new Game({ spectate: true, seed: (Math.random() * 1e6) | 0, tickets: 100000 });
    // skip ahead so the lines have met
    const n = view.q.detail === 0 ? 10 : 24;
    for (let i = 0; i < n * T.simHz; i++) attract.sim.step(1 / T.simHz);
    attract.sim.events.length = 0; view.reset(); view.setSky(1);
  }
  function toTitle() {
    link.leave(); game = null; mode = 'solo'; progress.menu();
    if (!attract || attract.time > 400) newAttract(); else view.reset();
    view.setSky(1); paintTitle(); show('title'); sound.music('camp');
  }

  function start(m) {
    mode = m; runs++; body.dataset.runs = runs; sound.ui('horn');
    const side = prefs.side === 3 ? 1 : 0;
    ranked = !(m === 'solo' && (prefs.tough || prefs.diff === 0)) && !QUICK;
    const diff = m === 'solo' ? DIFFK[prefs.diff] * (prefs.tough ? 0.5 : 1) : 1;
    game = new Game({ cls: prefs.cls, side, diff, tickets: QUICK ? T.quickTickets : T.tickets, seed: Q.has('seed') ? +Q.get('seed') : QUICK ? 7 : undefined, limitS: QUICK ? T.quickLimitS : undefined });
    game.autoRespawn = prefs.autoRespawn; game.camRay = () => view.ray || { o: game.p.eyePos(), d: game.p.aimDir() };
    if (QUICK) {
      // a compressed battle for automated runs: straight to the front, one trip through the deploy screen
      game.me.god = true; pilot = new Pilot({ turn: 10 });
      for (let i = 0; i < 16 * T.simHz; i++) game.sim.step(1 / T.simHz);
      game.sim.events.length = 0; game.sim.tickets = [T.quickTickets, T.quickTickets];
      const mate = game.squad.men.find(m => m !== game.me && m.st === ALIVE && m.veh < 0) || game.sim.men.find(m => m.team === game.me.team && m !== game.me && m.st === ALIVE && m.veh < 0);
      if (mate) { Object.assign(game.p, { x: mate.x, y: mate.y, z: mate.z, yaw: mate.yaw }); game.p.push(); }
      game.autoRespawn = false; game.quickDrop = false;
    }
    cues = new Cues(); hud.reset(); hud.killedBy = null; view.reset(); view.setSky(game.opts.seed % 3);
    deadT = endT = slowT = 0; sel = AT.auto; recorded = false; acc = 0;
    progress.start('valor-v1');
    $('net').textContent = 'SOLO'; $('net').classList.remove('live'); hud.data('online', 0); hud.data('net', 'off');
    show('play');
    if (m === 'live') link.attach(game, prefs.side);
    sound.music('war');
    const k = a => hud.key(a), C = CLASSES[prefs.cls], touch = input.device === 'touch';
    hud.hint('move', touch ? 'Left thumb moves, right thumb looks. Take the banners marked on your screen.' : `${k('forward')}${k('left')}${k('back')}${k('right')} move · ${k('sprint')} sprint · Take the enemy banners to win.`);
    hud.hint('kit' + C.id, `${k('fire') || 'Attack: '}${WEAPONS[C.w[0]].name}${C.id === 'ranger' ? ' (hold to draw)' : ''} · ${k('aim') || 'Guard/aim: '}${C.id === 'knight' ? 'raise shield' : 'aim'} · ${k('gadget')}${C.gadgetName} · ${k('throw')}${WEAPONS[C.tw].name}`, 6);
  }

  function openDeploy() {
    const k = hud.killedBy;
    $('killedby').innerHTML = k ? (k.name ? `<b>Felled by ${esc(k.name)}</b>${esc(k.cls)} · ${esc(k.w || '')}${k.hp > 0 ? ` · had ${k.hp} health left` : ''}` : `<b>You fell</b>${esc(k.w || '')}`) : '<b>Choose your ground</b>';
    game.p.wantCls = prefs.cls; paintB(); $('spawnlist').dataset.key = ''; refreshDeploy(); show('deploy');
  }
  const pickSpawn = at => { sel = at; sound.ui(); refreshDeploy(); };
  function refreshDeploy() {
    sel = paintSpawns(game, sel, pickSpawn); hud.drawBigMap($('bigmap'), game);
    const wait = Math.ceil(game.me.respawnT);
    $('go').disabled = wait > 0; $('go').firstElementChild.textContent = wait > 0 ? `Deploy in ${wait}` : game.wantDeploy && game.live ? 'Deploying…' : 'Deploy';
    $('gosub').textContent = `${CLASSES[prefs.cls].name} · ${$('spawnlist').querySelector('[aria-pressed=true]')?.textContent || ''}`;
  }
  function deploy() { if (!game || game.me.respawnT > 0 || screen !== 'deploy') return; sound.ui(); game.deploy(prefs.cls, sel); if (sel >= AT.veh) sel = AT.auto; input.lock(); }

  function pause() {
    if (screen !== 'play' && screen !== 'deploy') return;
    pausedFrom = screen;
    const liveNow = mode === 'live';
    $('pausenote').textContent = liveNow && game.live ? 'You step out of the live battle while paused. Resume to drop back in.' : `Take more banners than ${TEAMS[1 - game.me.team].name} and hold them.`;
    show('paused');
    if (liveNow) link.leave();
  }
  function resume() {
    if (screen !== 'paused') return;
    last = performance.now(); acc = 0;
    show(game.p.st === DEAD && !game.wantDeploy ? 'deploy' : 'play');
    if (screen === 'deploy') openDeploy();
    if (mode === 'live') link.attach(game, prefs.side);
  }
  function onPauseKey(why) {
    if (document.querySelector('dialog[open]')) return false;
    if (boardOn && why !== 'unlock') { showBoard(false); return true; }
    if (screen === 'play' || screen === 'deploy') { pause(); return true; }
    if (screen === 'paused' && why !== 'unlock') { resume(); return true; }
    return false;
  }

  function finish() {
    const r = game.result; if (!r || recorded) return; recorded = true;
    const before = progress.data, after = record(before, r, ranked);
    progress.finish(ranked && r.score > 0 ? r.score : null, after);
    const el = $('results'); el.classList.toggle('lost', !r.won); el.dataset.score = r.score; el.dataset.won = r.won ? 1 : 0;
    $('rkicker').textContent = r.draw ? 'Neither crown yields' : `${TEAMS[r.winner].name} holds the Wend`;
    $('rtitle').textContent = r.won ? 'Victory' : r.draw ? 'Stalemate' : 'Defeat';
    const t = game.me.team; $('rsub').textContent = `${r.tickets[t]} tickets to ${r.tickets[1 - t]} after ${Math.floor(r.t / 60)}:${String(Math.floor(r.t % 60)).padStart(2, '0')}`;
    $('rstats').innerHTML = [['Felled', r.k], ['Deaths', r.d], ['Assists', r.a], ['Banners', r.caps], ['Revives', r.rev], ['Best streak', r.best]].map(([l, v]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    $('rrank').innerHTML = rankHtml(after.xp, after.xp - before.xp);
    const top = [...game.world.men].sort((a, b) => b.score - a.score), place = top.indexOf(game.me) + 1;
    $('rbest').textContent = `${place ? `You placed ${place} of ${top.length}. ` : ''}${!ranked ? 'Assisted battle: renown kept, score not ranked.' : r.score > before.best && r.score > 0 ? 'A new personal best!' : `Personal best ${before.best.toLocaleString()}.`}`;
    $('againsub').textContent = ''; $('again').firstElementChild.textContent = game.live ? 'Next battle' : 'Fight again';
    const t0 = performance.now(), roll = now => { const u = clamp((now - t0) / 1200, 0, 1); $('rscore').textContent = Math.round(r.score * (1 - (1 - u) ** 3)).toLocaleString(); if (u < 1 && screen === 'results') requestAnimationFrame(roll); else $('rscore').textContent = r.score.toLocaleString(); };
    show('results'); requestAnimationFrame(roll); sound.music(null);
  }
  function again() {
    if (screen !== 'results') return;
    if (game?.live) { sound.ui(); $('again').firstElementChild.textContent = 'Ready'; return; } // the next round starts for everyone
    start(mode);
  }

  // ------------------------------------------------------------ wiring
  const on = (id, f) => $(id).addEventListener('click', e => { f(e); });
  on('play', () => start('live')); on('solo', () => start('solo'));
  on('side', () => { prefs.side = (prefs.side + 1) % 4; savePrefs(prefs); sound.ui(); paintTitle(); });
  on('diff', () => { prefs.diff = (prefs.diff + 1) % 3; savePrefs(prefs); sound.ui(); paintTitle(); });
  const openDlg = id => { sound.ui(); if (id === 'dlg-help') buildHelp($('helpbody'), input.keys); $(id).showModal(); };
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help')); on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  for (const d of document.querySelectorAll('dialog.dlg')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { input.capture = null; }); }
  on('pause', pause); on('resume', resume); on('quit', () => { sound.ui(); toTitle(); });
  on('redeploy', () => {
    resume(); const g = game; hud.killedBy = null; g.death = null; g.holdDeploy = true;
    if (g.me.st !== DEAD) g.world.cmd(g.me, OP.GIVEUP, 1);
    g.p.sync(); g.wantDeploy = false; deadT = 1;
  });
  on('go', deploy); on('again', again); on('home', toTitle);
  on('giveup', () => { if (game) game.p.givingUp = true; });
  on('mapbtn', () => showBoard(!boardOn)); on('board', () => showBoard(false));
  const hide = () => { if ((screen === 'play' || screen === 'deploy') && !QUICK) pause(); else if (mode === 'live' && (QUICK || screen === 'results')) link.leave(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else { last = performance.now(); if (QUICK && game && mode === 'live' && !link.game) link.attach(game, prefs.side); } });
  addEventListener('pagehide', hide); addEventListener('pageshow', () => { last = performance.now(); });

  // touch buttons
  const TB = {}; for (const b of document.querySelectorAll('#touch .tb')) { TB[b.id.slice(2)] = b; }
  const setIcon = (k, ic, n) => { const b = TB[k], key = ic + '|' + (n ?? ''); if (b.dataset.key === key) return; b.dataset.key = key; b.innerHTML = icon(ic) + (n !== undefined && n !== '' ? `<i>${n}</i>` : ''); };
  setIcon('jump', 'jump'); setIcon('swap', 'swap'); setIcon('reload', 'reload'); setIcon('order', 'order'); setIcon('crouch', 'crouch'); setIcon('barrage', 'barrage');
  function paintTouch() {
    if ($('touch').hidden || !game) return;
    const P = game.p, C = P.C, alive = P.st === ALIVE, veh = P.veh >= 0, V = veh && VEHICLES[P.v.type], W = P.W, melee = W.kind === 'melee';
    const vis = (k, v) => { if (TB[k].hidden === !!v) TB[k].hidden = !v; };
    for (const k of ['fire', 'aim', 'jump', 'order', 'crouch']) vis(k, alive);
    for (const k of ['gadget', 'throw', 'swap', 'bandage']) vis(k, alive && !veh);
    vis('reload', alive && !veh && !melee && W.mag > 1); vis('barrage', alive && game.squad.renown >= T.renownMax);
    if (!alive) { vis('use', false); return; }
    // vehicles and the horse use a held or tapped alt button; on foot it toggles
    const tap = veh && (V.air || V.id === 'horse'); if (tap === (TB.aim.dataset.toggle !== undefined)) { if (tap) { delete TB.aim.dataset.toggle; input.latch.aim = false; } else TB.aim.dataset.toggle = ''; }
    if (veh) { setIcon('fire', V.id === 'horse' ? 'sword' : V.air ? 'bow' : 'barrage'); setIcon('aim', V.air ? 'firepot' : V.id === 'horse' ? 'charge' : 'aim'); }
    else {
      const a = P.ammo[P.slot]; setIcon('fire', melee ? 'sword' : 'bow', melee ? '' : a.mag); setIcon('aim', melee ? 'guard' : 'aim');
      setIcon('gadget', C.gadget, P.gadCd > 0 ? Math.ceil(P.gadCd) : ''); setIcon('throw', C.thrown, P.throws); setIcon('bandage', 'bandage', P.bandages);
      TB.gadget.classList.toggle('cd', P.gadCd > 0); TB.throw.classList.toggle('cd', !P.throws); TB.bandage.classList.toggle('cd', !P.bandages);
    }
    TB.aim.classList.toggle('on', !!input.latch.aim); TB.crouch.classList.toggle('on', P.crouch);
    const c = P.ctx; vis('use', !!c && !P.chan || !!P.chan && P.chan.kind === 'revive');
    if (c) { const t = P.chan ? 'Reviving…' : c.kind === 'exit' ? 'Dismount' : c.kind === 'revive' ? '✚ Revive' : `${VEHICLES[game.world.vehs[c.i].type].id === 'horse' ? 'Ride' : 'Board'} ${VEHICLES[game.world.vehs[c.i].type].name}`; if (TB.use.textContent !== t) TB.use.textContent = t; }
  }

  // ------------------------------------------------------------ teaching moments
  function teach(evs) {
    const g = game, P = g.p, k = a => hud.key(a);
    for (const e of evs) {
      if (e.type === 'mounted') { const V = VEHICLES[g.world.vehs[e.v].type]; hud.hintQ.length = 0; hud.hintT = Math.min(hud.hintT, 0.01); hud.hint('v' + V.id, `${V.name}: ${V.blurb} ${V.air ? `${k('jump') || 'Jump to'} climb, ${k('crouch') || 'crouch to'} descend. ` : ''}${k('use') ? k('use') + ' dismount.' : ''}`, 6); input.latch = {}; }
      if (e.type === 'spawned' || e.type === 'dismounted') input.latch = {};
      if (e.type === 'swap') input.latch.aim = false;
      if (prefs.rumble) { if (e.type === 'hit' && e.melee) input.rumble(0.4, 50); else if (e.type === 'hurt' && e.s === g.me.i) input.rumble(0.6, 90); else if (e.type === 'kill' && e.by === g.me.i) input.rumble(0.7, 120); }
    }
    if (g.time > 25) hud.hint('order', `${k('order')}Look at a banner and give an order to send your squad there.`);
    if (P.ctx?.kind === 'veh') hud.hint('ride', `${k('use')}Engines and horses are waiting at camp. Take one into battle.`);
    if (P.ctx?.kind === 'revive') hud.hint('revive', `${k('use')}An ally is down. Revive them to save a ticket.`);
  }

  // ------------------------------------------------------------ loop
  // Slow tracking shots from chosen vantage points: [x, height, z, look x, look z, drift x, drift z]
  const VANTAGE = [[-72, 12, 6, -10, 0, 6, -12], [70, 11, -18, 10, -2, -4, 12], [-128, 12, -30, -95, -62, 14, 6], [124, 14, 36, 96, 62, -8, -6], [-56, 12, 40, -84, 60, -8, -8], [56, 13, -36, 84, -60, 10, 4]];
  const orbit = { a: 0.6, k: (Math.random() * 2) | 0, t: 0 };
  function attractCam(g, dt) {
    orbit.t += dt;
    if (orbit.t > 16) {
      // cut to whichever view has the most fighting in it
      let best = (orbit.k + 1) % VANTAGE.length, bn = -1;
      VANTAGE.forEach((v, i) => { if (i === orbit.k) return; let n = Math.random() * 6; for (const s of g.world.men) if (s.st === ALIVE && Math.hypot(s.x - v[3], s.z - v[4]) < 35) n++; if (n > bn) { bn = n; best = i; } });
      orbit.k = best; orbit.t = 0;
    }
    const v = VANTAGE[orbit.k], u = orbit.t / 16, x = v[0] + v[5] * u, z = v[2] + v[6] * u;
    const y = Math.max(ground(v[0], v[2]), ground(v[0] + v[5], v[2] + v[6])) + v[1], ty = ground(v[3], v[4]) + 3, r = Math.hypot(v[3] - x, v[4] - z);
    // keep the subject right of the menu on wide screens
    const yaw = Math.atan2(-(v[3] - x), -(v[4] - z)) + (innerWidth > 820 ? 0.3 : 0);
    return { x, y, z, yaw, pitch: Math.atan2(ty - y, r), fov: 55, shadowR: 70 };
  }

  let skipN = 0, perfT = 0, perfN = 0, perfSlow = 0;
  function adapt(dt) {
    if (view.q.detail === 0 || Q.has('q')) return;
    perfT += dt; perfN++;
    if (perfT < 2) return;
    const avg = perfT / perfN; perfT = perfN = 0;
    if (avg > 1 / 40 && view.R.dyn > 0.55) { view.R.dyn = Math.max(0.55, view.R.dyn - 0.15); perfSlow = 0; resize(); }
    else if (avg < 1 / 57 && view.R.dyn < 1 && ++perfSlow > 4) { view.R.dyn = Math.min(1, view.R.dyn + 0.1); perfSlow = 0; resize(); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    let dt = Math.min(raw, 0.1);
    if (body.dataset.screen === 'error') return;
    adapt(raw);
    if (screen === 'title') {
      if (document.querySelector('dialog[open]') && view.q.detail < 2) return;
      input.poll(dt); input.flush();
      attract.update(dt); const evs = attract.take(); view.handle(attract, evs);
      view.frame(attract, dt, { override: attractCam(attract, dt), skip: QUICK && (skipN = (skipN + 1) % 4) !== 0 }); sound.ambience(0.25, 0.12);
      return;
    }
    if (!game) return;
    const g = game;
    if (screen === 'paused') { input.poll(dt); input.flush(); sound.ambience(0.1, 0); return; }

    // slow motion as the battle is decided
    let scale = 1; if (slowT > 0) { slowT -= dt; scale = F.slowMo && !g.live ? T.slowMoScale + (1 - T.slowMoScale) * clamp(1 - slowT / T.slowMoS, 0, 1) ** 2 : 1; }
    const sdt = QUICK && !g.live ? Math.min(raw, 0.25) * 2 : dt * scale;
    const inp = input.poll(dt);
    g.p.assist = prefs.assist && input.device !== 'keys';
    // look is applied at once, outside the fixed step
    if (screen === 'play' && !pilot) { g.p.look(inp.lookX, inp.lookY); view.look[0] = inp.lookX; view.look[1] = inp.lookY; }
    inp.lookX = inp.lookY = 0;
    const h = 1 / T.stepHz; acc += sdt; let n = 0; const maxN = QUICK ? 32 : T.maxCatchUpSteps;
    while (acc >= h - 1e-6 && n < maxN) {
      if (QUICK && !g.live && !g.quickDrop && g.sim.t > 24 && g.me.st === ALIVE) { g.quickDrop = true; g.world.cmd(g.me, OP.GIVEUP, 1); g.p.sync(); }
      const i = pilot && screen === 'play' && !(QUICK && g.me.st === DEAD) ? pilot.input(g, h) : screen === 'play' ? inp : undefined;
            g.update(h, i); if (i === inp) inp.pressed.clear();
      acc -= h; n++;
    }
    if (n >= maxN) acc = 0;
    if (n === 0 && screen !== 'play') inp.pressed.clear();
    link.update(dt);

    const evs = g.take();
    link.observe(evs);
    for (const e of evs) {
      if (e.type === 'end') { endT = 0; slowT = T.slowMoS * 2; hud.toast(e.w === g.me.team ? 'Victory!' : e.w < 0 ? 'Stalemate' : 'Defeat', '', e.w === g.me.team ? '#f2c14e' : '#ff5446', 3); }
      if (e.type === 'round') { recorded = false; endT = 0; hud.reset(); progress.start('valor-v1'); g.wantDeploy = true; g.p.wantCls = prefs.cls; if (screen !== 'play') show('play'); sound.music('war'); hud.toast('A new battle begins', '', '#f2c14e'); }
      if (e.type === 'kill' && e.s === g.me?.i) input.latch = {};
    }
    if (g.me) {
      view.handle(g, evs); hud.handle(g, evs); teach(evs);
      for (const c of cues.frame(g, evs, dt, view.cam)) { sound.play(c); if (c.cap) hud.caption(c.cap, c.dir); }
    }

    // flow between play, deploy and results
    if (g.ended) {
      endT += dt;
      if (screen === 'deploy') show('play');
      if (endT > (QUICK ? 1 : 3.2) && screen !== 'results') finish();
      if (screen === 'results' && g.live) $('againsub').textContent = `Next battle in ${Math.max(0, Math.ceil(T.intermissionS - g.world.overT))}s`;
    } else if (screen === 'results') $('againsub').textContent = ''; // dropped out of a finished live battle
    else if (g.me) {
      if (g.p.st === DEAD) {
        deadT += dt;
        if (screen === 'play' && !g.wantDeploy && deadT > (g.death && g.time - g.death.t < 10 ? 1.6 : 0.2)) { if (g.autoRespawn && !g.holdDeploy) g.deploy(prefs.cls, AT.auto); else openDeploy(); }
      } else { deadT = 0; if (screen === 'deploy') { hud.killedBy = null; g.holdDeploy = false; show('play'); } }
    }
    uiT -= dt;
    if (uiT <= 0) { uiT = 0.2; if (screen === 'deploy') refreshDeploy(); if (boardOn) { paintBoard(g); hud.drawBigMap($('boardmap'), g); } paintTouch();
      $('lockhint').hidden = !(screen === 'play' && input.device === 'keys' && !input.locked && !input.noLock && g.p.st === ALIVE && !g.ended); }

    // how hot is it around here
    let near = 0; if (g.me) for (const s of g.world.men) if (s.st === ALIVE && s.team !== g.me.team && Math.abs(s.x - g.p.x) < 40 && Math.abs(s.z - g.p.z) < 40) near++;
    sound.heat(Math.max(cues.heat, near > 2 ? 0.6 : 0)); sound.ambience(0.18, g.ended ? 0 : 0.12 + Math.min(0.3, near * 0.04) + cues.heat * 0.15);

    const over = g.ended || screen === 'results';
    // automated runs on software rendering draw one frame in three
    view.frame(g, sdt, { ...(over && g.me ? { override: endCam(g, dt) } : {}), skip: QUICK && (skipN = (skipN + 1) % 3) !== 0 });
    if (screen === 'play' && g.me) hud.update(g, dt); else if (screen !== 'play') hud.clearMarks();
  }
  function endCam(g, dt) {
    orbit.a += dt * 0.12; const P = g.p, r = 16, x = P.x + Math.cos(orbit.a) * r, z = P.z + Math.sin(orbit.a) * r, y = Math.max(ground(x, z), P.y) + 7;
    return { x, y, z, yaw: Math.atan2(-(P.x - x), -(P.z - z)), pitch: Math.atan2(P.y + 1 - y, r), fov: 60 };
  }

  // ------------------------------------------------------------ go
  try {
    const mod = await import('../../progress.js');
    const real = mod.createProgress('medieval-battlebit', { initial: blankSave(), valid: validSave, legacy: () => null });
    progress = QUICK ? { data: blankSave(), checkpoint() {}, finish() {}, menu() {}, hold() {}, start: () => real.hold(), mount: real.mount } : real;
  } catch { /* memory only */ }
  toTitle();
  requestAnimationFrame(t => { last = t; frame(t); });
  import('./synth.js').then(S => setTimeout(() => sound.prepare(Object.keys(S.SFX)), 100));
  let got = false;
  if (progress.mount) {
    progress.mount({ hosts: [$('host'), $('host2')], boards: { 'valor-v1': 'Most valor in one battle' },
      describe: d => d ? `${rankHtml(d.xp).replace(/<[^>]+>/g, '')} · ${d.wins}/${d.battles} won · best ${d.best}` : 'No battles yet',
      apply: () => { if (screen === 'title') paintTitle(); }, ready: c => { got = true; link.setClient(c); } });
    const watch = setInterval(() => { if (got) clearInterval(watch); else if (document.querySelector('.labs-offline')) { clearInterval(watch); link.unavailable(); } }, 300);
  } else link.unavailable();

  if (DEBUG || QUICK) window.BB = { get game() { return game; }, get screen() { return screen; }, get attract() { return attract; }, view, hud, input, link, sound, prefs, T, F, start, pause, resume, deploy, openDeploy, progress, setPilot: (on, o) => { pilot = on ? new Pilot(o) : null; } };
}
boot();
