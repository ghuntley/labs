// Boot, menus, settings and the frame loop.
import { createProgress, lifecycle } from '../../progress.js';
import { F, clamp } from './tuning.js';
import { HEROES, ITEMS, TEAMS, RUNES } from '../core/data.js';
import { R, control } from '../core/rules.js';
import { LADDER, OPENINGS, ratingFor, starsFor } from '../core/ladder.js';
import { OPT, withStage } from '../core/wire.js';
import { MAP } from '../core/map.js';
import { Scene } from './scene.js';
import { LocalSession } from './session.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Hud, clock, face, scoreTable, abilityTip, clockRules } from './hud.js';
import { rivalCard, ladderPanel, resultBlock } from './ladder-ui.js';
import { Guide } from './guide.js';
import { Sound } from './audio.js';
import { Portraits } from './portraits.js';
import { Net, explain, callsign } from './net.js';
import { icon } from './icons.js';
import { records, fold, score, mastery, upgrade, current, unlocked, hasOpening, totalStars, titleOf, BOARD, loadPrefs, savePrefs, ACTIONS, keyFor, keyName } from './records.js';

const $ = s => document.querySelector(s);
const Q = new URLSearchParams(location.search);
const TEST = Q.has('quick') || Q.has('demo');
const app = { screen: 'loading', prefs: loadPrefs(), touch: matchMedia('(pointer: coarse)').matches, game: null, menuOpen: false, stage: -1, testRec: records.initial };

function fatal(msg) { document.body.dataset.screen = 'error'; $('#loading').hidden = true; if (msg) $('#fatal-msg').textContent = msg; $('#fatal').hidden = false; }
function pickQuality() {
  const q = Q.get('q') || app.prefs.quality;
  if (['min', 'low', 'medium', 'high'].includes(q)) return q;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  } catch { /* fall through */ }
  return app.touch ? 'medium' : 'high';
}

function boot() {
  const trailer = Q.has('trailer');
  try { app.scene = new Scene($('#scene'), trailer ? Q.get('q') || 'high' : pickQuality(), trailer); }
  catch (e) { console.warn(e); fatal(); return; }
  $('#scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('The graphics context was lost. Reload the page to return to the board.'); });
  app.input = new Input(app, $('#stage'));
  app.hud = new Hud(app);
  app.portraits = app.scene.gfx.qname === 'min' ? null : new Portraits(app.scene.gfx);
  const resize = () => { app.scene.resize(innerWidth, innerHeight); app.hud.resize(); };
  addEventListener('resize', resize); resize();
  if (trailer) {
    Object.assign(app, { audio: { play() {}, apply() {} }, setTouch() {}, escape: () => false, finish() {}, pause() {}, save() {}, skipGuide() {}, guideDone() {} });
    document.body.dataset.screen = 'trailer'; $('#loading').hidden = true;
    import('./trailer.js').then(m => m.install(app));
    return;
  }
  app.audio = new Sound(app.prefs);
  init();
}

function init() {
  const P = app.prefs;
  app.progress = createProgress('chess-dota', records);
  app.save = () => { if (!TEST) savePrefs(P); applyPrefs(); };
  app.setTouch = t => { if (app.touch !== t) { app.touch = t; document.body.classList.toggle('touch', t); } };
  document.body.classList.toggle('touch', app.touch);
  app.guideDone = () => { if (P.tutorial) { P.tutorial = false; app.save(); } };
  app.skipGuide = () => { const g = app.game; if (!g?.guide) return; if (g.guide.on) { g.guide.on = false; app.guideDone(); } g.guide.tip = g.guide.cur = null; };
  applyPrefs(); buildTitle(); buildPause();
  $('#panel-close').innerHTML = icon('close'); $('#panel-close').onclick = () => closePanel();
  $('#panel').addEventListener('pointerdown', e => { if (e.target.id === 'panel') closePanel(); });

  app.pause = () => { if (app.screen !== 'play' || !app.game || app.game.over) return; app.input.clear(); showPause(); };
  app.escape = () => {
    if (!$('#panel').hidden) { closePanel(); return true; }
    if (app.screen === 'pause') { resume(); return true; }
    if (app.screen === 'lobby') { leaveLobby(); return true; }
    const g = app.game; if (app.screen !== 'play' || !g) return false;
    if (g.aim) g.aim = null; else if (app.hud.pingMode) app.hud.setPing(0); else if (!app.hud.closeTransient()) app.pause();
    return true;
  };
  app.finish = finish;
  app.rebound = (g, fresh) => {
    g.guide = new Guide(g, false); g.meta.recorded = false;
    app.hud.mount(g); setScreen('play');
    if (!TEST) app.progress.start(BOARD);
    if (fresh) { app.audio.play('horn', { vip: true }); intro(g); } else app.hud.toast(`You now fight for the ${TEAMS[g.team].name}`, 'good');
  };
  app.netStatus = g => {
    if (g.s.online) {
      if (!g.s.connected) return 'Reconnecting…';
      if (g.self.pilot) return 'A bot is minding your piece. Move to take over';
      const n = g.v.heroes.filter(h => !h.bot).length;
      return n > 1 ? `Live · ${n} players` : 'Live · waiting for challengers';
    }
    return g.meta.seeking ? (app.net?.want ? 'Seeking a live court…' : '') : '';
  };

  lifecycle(() => { app.input.clear(); if (app.game && !app.game.s.online && app.screen === 'play' && !TEST && !app.game.meta.seeking) app.pause(); }, () => { last = performance.now(); });

  attract(); setScreen('title'); $('#loading').hidden = true;
  let last = performance.now(), acc = 0, frames = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000; last = now;
    const dt = clamp(raw, 0, 0.1);
    // automated checks keep up with the wall clock on slow software rendering
    if (TEST && app.game && !app.game.s.online && raw > dt) { app.game.s.acc = Math.min(1.5, app.game.s.acc + (Math.min(raw, 1) - dt) * app.game.s.speed); if (app.game.over) app.game.endT += raw; }
    frame(dt);
    if (F.on.dynRes && P.quality === 'auto' && !Q.has('q') && raw < 0.25) {
      acc += raw; frames++;
      if (acc > 3) { const avg = acc / frames, G = app.scene.gfx; acc = frames = 0; const d = avg > 1 / 40 ? Math.max(0.6, G.dyn - 0.1) : avg < 1 / 57 ? Math.min(1, G.dyn + 0.05) : G.dyn; if (d !== G.dyn) { G.dyn = d; G.resize(innerWidth, innerHeight); } }
    }
  };
  requestAnimationFrame(loop);

  app.progress.mount({
    hosts: [$('#m-help'), $('#r-menu')], boards: { [BOARD]: 'Blitz score' }, describe: records.describe,
    apply: () => refreshTitle(),
    ready: client => { app.client = client; app.net = new Net(client, netHooks); refreshTitle(); const code = Q.get('join'); if (code && app.screen === 'title') joinRoom('join', clean(code)); if (app.pendingLive && app.game?.meta.seeking) seek(); },
  });
  exposeProbe();
}
const clean = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function applyPrefs() {
  const P = app.prefs;
  app.scene.shakeK = P.shake; app.scene.flashK = P.flash; app.scene.setPalette(P.palette);
  document.documentElement.style.setProperty('--ui', P.ui);
  document.body.classList.toggle('calm', P.shake === 0);
  if (app.game) app.scene.fogOn = P.fog;
  app.audio.apply();
}
function setScreen(s) {
  app.screen = s; document.body.dataset.screen = s;
  for (const id of ['title', 'pause', 'results', 'lobby']) $('#' + id).hidden = s !== id;
  app.menuOpen = s !== 'play' || !$('#panel').hidden;
}

// ------------------------------------------------------------ attract mode
function attract() {
  const s = new LocalSession({ spectate: true, level: 2, seed: TEST ? 3 : (Math.random() * 1e6) | 0 });
  s.skip(app.scene.gfx.qname === 'min' ? 10 : 40);
  app.scene.onSound = null; app.scene.fogOn = false; app.scene.reset(s.view, -1);
  const h = s.view.heroes[0];
  app.bg = { s, t: Math.random() * 20, x: h.x, z: h.z, follow: 0, sw: 0 };
}
function frame(dt) {
  const sc = app.scene, g = app.game;
  if (g) {
    const paused = !g.s.online && !g.over && app.menuOpen;
    if (g.s.online) app.net?.pump();
    app.input.frame(dt);
    let sdt = 0;
    if (!paused) { sdt = g.update(dt); if (app.game !== g) return; g.guide?.update(dt); }
    sc.frame(sdt);
    if (app.screen !== 'results') { app.hud.update(paused ? 0 : dt); app.hud.drawOverlay(); }
    const k = g.v.kings;
    app.audio.target = g.over ? 0 : clamp(0.3 + g.heat * 0.7 + (k[0].check || k[1].check || g.v.trouble ? 0.5 : 0) + (g.v.t > 80 ? 0.1 : 0) + (Math.min(...g.v.clock) < 60 ? 0.3 : 0), 0, 1);
    return;
  }
  const b = app.bg; if (!b) return;
  app.audio.target = 0.2; b.t += dt;
  if (b.s.update(dt)) { sc.sync(b.s.view); for (const e of b.s.drain()) sc.event(e); }
  if (b.s.view.winner >= 0 || b.s.view.t > 200) { attract(); return; }
  if ((b.sw -= dt) <= 0 || b.s.view.heroes[b.follow].dead) { b.sw = 14; const alive = b.s.view.heroes.filter(h => !h.dead); const hot = alive.find(h => h.target && b.s.view.byId.get(h.target)?.k === 0) || alive[(Math.random() * alive.length) | 0]; if (hot) b.follow = hot.slot; }
  const h = b.s.view.heroes[b.follow], k = 1 - Math.exp(-0.8 * dt);
  b.x += (h.x - b.x) * k; b.z += (h.z - b.z) * k;
  const a = Math.sin(b.t * 0.07) * 0.9, d = 15;
  sc.cam.free = { pos: [b.x + Math.sin(a) * d, 10.5, b.z + Math.cos(a) * d], at: [b.x, 0.5, b.z], fov: 40, ext: 20, haze: 0.5 };
  sc.frame(dt);
}

// ------------------------------------------------------------ starting and ending
const chosen = () => (app.prefs.hero > 4 ? (Math.random() * 5) | 0 : app.prefs.hero);
// ?quick keeps its progress in memory so automated checks never touch a save.
const rec = () => (TEST ? app.testRec : upgrade(app.progress.data));
const stageSel = () => (unlocked(rec(), app.stage) ? app.stage : current(rec()));
const openingSel = () => (hasOpening(rec(), app.prefs.opening) ? app.prefs.opening : 0);
function intro(g) {
  const lane = ['Queenside', 'Centre', 'Kingside'][g.self.lane], r = g.rival, ctl = control(g.v.base[g.team], g.v.inc);
  if (r) app.hud.banner(`${r.name} · ${ctl}`, r.i === 0 ? `“${r.taunt}”` : `${r.twist}: ${r.rule}`, 'intro', 3.2);
  else app.hud.banner(`Blitz ${ctl}`, g.v.t > 15 ? `You take over the ${g.def.name} in a battle already joined` : `Hold the ${lane} lane. Mate the ${TEAMS[1 - g.team].short} King before your flag falls.`, 'intro', 3.2);
}
function startGame(session, meta) {
  closePanel(true); app.bg = null; app.input.clear();
  const g = app.game = new Game(app, session, meta);
  if (meta.speed) session.speed = meta.speed;
  g.guide = new Guide(g, !!meta.tutorial);
  app.hud.mount(g); setScreen('play');
  if (!TEST) app.progress.start(BOARD);
  app.audio.play('horn', { vip: true }); app.audio.play('clockhit', { vip: true, v: 0.7 });
  intro(g);
  return g;
}
function solo(o = {}) {
  const P = app.prefs, quick = Q.has('quick'), demo = Q.has('demo');
  const stage = o.seeking || demo ? -1 : unlocked(rec(), o.stage) ? o.stage : stageSel();
  const cfg = { hero: o.hero ?? chosen(), level: 1, stage, opening: stage >= 0 ? openingSel() : 0, auto: P.autoLearn, autoBuy: P.autoBuy, assist: P.assist && !o.seeking };
  const calm = Q.get('quick') === 'calm', flag = Q.get('quick') === 'flag';
  if (quick) Object.assign(cfg, { seed: 7, pilot: Q.has('auto') && 'fight', sim: calm ? { hpBonus: [4, 1] } : flag ? { clock: [34, 180], troubleSec: 20 } : { structMult: [3, 0.5], hpBonus: [2.5, 0.7], income: [2, 0.6], troubleAt: 50, clock: [180, clamp(+Q.get('limit') || 150, 30, 300)] } });
  if (demo) Object.assign(cfg, { seed: 11, pilot: true, level: 2 });
  const s = new LocalSession(cfg);
  // ?quick is a short, lopsided match with throwaway progress for automated checks.
  if (quick) { s.skip(20); const h = s.hero; s.sim.giveXp(h, 300); h.gold += 1500; h.x = 19.5; h.z = 31; if (!calm && !flag) for (const e of s.sim.heroes) if (e.team === 1) { e.x = 19.5 + (e.slot - 4) * 1.5; e.z = 24; } s.snap(); }
  if (demo) s.skip(clamp(+Q.get('demo') || 0, 0, 300));
  const g = startGame(s, { ...cfg, ranked: !cfg.assist && P.speed >= 1 && stage >= 0, speed: quick ? clamp(+Q.get('speed') || 1, 0.5, 8) : TEST ? 1 : P.speed, quick, seeking: !!o.seeking, tutorial: (P.tutorial || Q.has('guide')) && !demo && !o.seeking && !(quick && !Q.has('guide')) });
  // With &hold=1 the enemy King waits, for a while, until the scripted inputs have landed.
  if (quick && Q.has('hold')) {
    const tick = s.tick.bind(s), k = s.sim.kings[1];
    s.tick = () => { const st = g.stats; if (s.sim.t < 110 && !(st.buys && st.casts && st.gambits && st.moves)) { k.hp = Math.max(k.hp, k.max * 0.9); k.net = 0; s.sim.clock[1] = Math.max(s.sim.clock[1], 20); } tick(); };
  }
  return g;
}
function endGame(keepNet) {
  const g = app.game; app.game = null; app.pendingLive = false;
  for (const t of app.later || []) clearTimeout(t); app.later = [];
  if (g) { if (!keepNet) { if (g.s.online) g.s.leave(); else if (g.meta.seeking) app.net?.leave(); } }
  app.input.clear(); app.hud.unmount(); app.scene.onSound = null;
}
function toTitle() { endGame(); app.net?.leave(); app.progress.menu(); app.stage = -1; attract(); refreshTitle(); setScreen('title'); }

function finish(g) {
  const v = g.v, h = g.self, m = g.meta, st = v.final?.st[g.me];
  const online = g.s.online, humans = v.heroes.filter(o => !o.bot).length;
  const isLive = online && app.net?.want?.kind === 'live', stage = v.stage, r = g.rival;
  const left = v.clock[g.team], theirs = v.clock[1 - g.team];
  const sc = score({ won: g.won, t: v.t, left, h, st, stage, reason: v.reason });
  const before = rec(), ranked = !!m.ranked && !online && g.won && stage >= 0;
  // Dropping into the tail of a public match doesn't move your rating.
  const rated = !!isLive && g.joinedAt <= 60;
  const result = { won: g.won, online: online && humans > 1, ranked, score: sc, kills: h.kills, hero: h.type, stage, coop: online, reason: v.reason, t: v.t, rated };
  let after = before;
  if (!m.recorded) {
    m.recorded = true;
    if (TEST) after = app.testRec = fold(before, result);
    else { app.progress.finish(ranked ? sc : null, fold(before, result)); after = rec(); }
  }
  refreshTitle();
  const climbed = after.rung > before.rung, got = r ? starsFor(stage, g.won, v.reason, v.t) : 0;
  const first = g.won && !(before.mates & (1 << h.type));
  let lesson = '';
  if (first && !TEST && !climbed) lesson = mastery(after) === 5 ? 'Master of every piece. All five have won for you.' : `First victory with the ${g.def.name}. ${mastery(after)} of 5 pieces mastered.`;
  else if (ranked && sc > before.best && before.best > 0) lesson = 'A new personal best!';
  else if (!g.won && v.reason === 'time') lesson = `You earned ${Math.round(v.banked[g.team])}s of increment to their ${Math.round(v.banked[1 - g.team])}s. Land gambits on champions, take runes and topple towers to keep your clock alive.`;
  else if (!g.won) lesson = h.deaths >= 4 ? 'You fell often, and every fall hands them tempo. Watch the minimap and recall before the fight turns.' : h.lh < v.t / 10 ? 'Last-hit more pawns. They pay gold and clock time.' : st && st[1] < 500 ? 'Towers win blitz. Push with your wave after every won fight.' : 'Stay with your court in the endgame and guard your King’s escape squares.';
  else lesson = `${h.kills} ${h.kills === 1 ? 'capture' : 'captures'}, ${h.assists} ${h.assists === 1 ? 'assist' : 'assists'} and ${st ? st[4] || 0 : 0}s won for your clock.${r && got < 3 ? ` Checkmate within ${clock(r.par)} earns three stars.` : ''}`;
  const foe = r ? r.name : 'The enemy';
  const how = v.reason === 'mate' ? (g.won ? `Checkmate in ${clock(v.t)}` : `Checkmated in ${clock(v.t)}`) : g.won ? `${foe} ran out of time` : 'You ran out of time';
  const delta = after.rating - before.rating;
  const side = online ? (isLive ? `<div class="score"><b id="r-rating">${after.rating}</b><span>${rated ? `Live rating <em class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : '−'}${Math.abs(delta)}</em>` : 'Live rating · joined too late to count'}</span></div>` : '')
    : `<div class="score"><b id="r-score">${sc.toLocaleString('en-US')}</b><span>${m.ranked ? 'Blitz score' : 'Unranked'}</span></div>`;
  $('#results').className = 'screen modal ' + (g.won ? 'won' : 'lost');
  $('#r-body').innerHTML = `<div class="r-head">${app.hud.face(h, 'r-face')}<div><h1>${g.won ? 'Victory' : 'Defeat'}</h1><p class="lede" id="r-how">${how}</p></div>${side}</div>
    <div class="r-clocks"><div class="ally ${left <= 0 ? 'flagged' : ''}"><small>Your clock</small><b id="r-ca">${face(left)}</b><span>+${v.banked[g.team]}s earned</span></div><div class="foe ${theirs <= 0 ? 'flagged' : ''}"><small>${r ? r.name + '’s' : 'Their'} clock</small><b id="r-cb">${face(theirs)}</b><span>+${v.banked[1 - g.team]}s earned</span></div></div>
    ${r ? resultBlock(app.portraits, before, after, stage, g.won, got) : ''}<p class="lesson">${lesson}</p>${scoreTable(g, app.hud)}`;
  $('#r-body').scrollTop = 0;
  const again = $('#r-again'), nextStage = climbed ? current(after) : stage;
  again.textContent = isLive ? 'Next live match' : online ? 'New private court' : climbed && after.rung < LADDER.length ? `Face ${LADDER[nextStage].name}` : g.won ? 'Play again' : 'Try again';
  put('#r-next', isLive ? 'The next match begins shortly.' : '');
  again.onclick = () => {
    if (isLive && app.net?.want) { again.disabled = true; again.textContent = 'Starting soon…'; return; }
    endGame();
    if (online) { attract(); refreshTitle(); setScreen('title'); joinRoom('create'); } else { if (stage >= 0) app.stage = nextStage; solo({ hero: m.hero, stage: nextStage }); }
  };
  again.disabled = false;
  app.input.clear(); closePanel(true);
  $('#hud').hidden = true; app.hud.clearOverlay();
  setScreen('results'); again.focus({ preventScroll: true });
  app.later = [];
  for (let i = 0; i < got; i++) app.later.push(setTimeout(() => app.audio.play('award', { step: i, vip: true }), 250 + i * F.starGapMs));
  if (climbed) app.later.push(setTimeout(() => app.audio.play('unlock', { vip: true }), 350 + got * F.starGapMs));
}
const put = (s, t) => { $(s).textContent = t; };

// ------------------------------------------------------------ title
function buildTitle() {
  const P = app.prefs;
  $('#title').innerHTML = `<div class="title-wrap scroll">
    <div class="brand"><h1><span>Gambit</span><span>fall</span></h1><p class="tag">${icon('bolt')} Blitz chess at full speed. Beat the clock. Climb the ladder.</p></div>
    <div class="title-grid">
      <nav class="menu" aria-label="Main menu">
        <div id="rival" class="plate"></div>
        <button id="play" class="btn primary big">${icon('bolt')}<span><b>Play blitz</b><small id="play-sub"></small></span></button>
        <button id="m-ladder" class="btn">${icon('ladder')}<span><b>Blitz ladder</b><small id="ladder-sub"></small></span></button>
        <div class="menu-row duo"><button id="m-live" class="btn">${icon('globe')}<span><b>Live blitz</b><small id="live-sub">Rated drop-in</small></span></button>
        <button id="m-private" class="btn">${icon('friends')}<span><b>Private</b><small>Invite friends</small></span></button></div>
        <div class="menu-row"><button id="m-settings" class="btn small">${icon('gear')}Settings</button><button id="m-help" class="btn small">${icon('book')}How to play</button></div>
        <p id="record" class="fine"></p>
      </nav>
      <div class="picker plate">
        <div class="roster" role="radiogroup" aria-label="Choose your piece">${HEROES.map((h, i) => `<button class="pick" role="radio" id="hero-${i}" data-h="${i}" style="--hc:${h.color}">${pic(i)}<span>${h.name}</span><i class="won">${icon('king')}</i></button>`).join('')}<button class="pick rnd" role="radio" id="hero-5" data-h="5" style="--hc:#d8d0c0"><span class="face glyph">${icon('dice')}</span><span>Random</span></button></div>
        <div id="hero-info"></div>
      </div>
    </div></div>`;
  $('#results').innerHTML = `<div class="sheet wide"><div id="r-body" class="scroll"></div><p id="r-next" class="fine center"></p><div class="btns"><button id="r-again" class="btn primary">Play again</button><button id="r-menu" class="btn">Main menu</button></div></div>`;
  $('#r-menu').onclick = toTitle;
  const click = (id, fn) => { $(id).onclick = () => { app.audio.play('click'); fn(); }; };
  click('#play', () => solo()); click('#m-ladder', showLadder); click('#m-live', showLive); click('#m-private', showPrivate); click('#m-settings', showSettings); click('#m-help', showHelp);
  for (const b of document.querySelectorAll('.pick')) b.onclick = () => { P.hero = +b.dataset.h; app.audio.play('select'); app.save(); refreshTitle(); };
  $('#rival').onclick = e => {
    const b = e.target.closest('.rung'); if (!b) return;
    const i = +b.dataset.r, d = rec();
    if (!unlocked(d, i)) { app.audio.play('refuse'); $('#record').textContent = `${LADDER[i].name} is locked. Beat ${LADDER[d.rung].name} first.`; b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
    app.stage = i; app.audio.play('click'); refreshTitle(); $('#rung-' + i)?.focus({ preventScroll: true });
  };
  refreshTitle();
}
function showLadder() {
  const draw = () => ladderPanel(app.portraits, rec(), stageSel(), openingSel());
  openPanel('Blitz ladder', draw(), true);
  const body = $('#panel-body');
  body.onclick = e => {
    const go = e.target.closest('[data-go]'), op = e.target.closest('[data-o]');
    if (e.target.closest('[data-jump]')) { app.audio.play('click'); $('#lad-ops').scrollIntoView({ block: 'start' }); return; }
    if (go) { app.audio.play('click'); app.stage = +go.dataset.go; solo({ stage: app.stage }); return; }
    if (!op) return;
    const i = +op.dataset.o;
    if (!hasOpening(rec(), i)) { app.audio.play('refuse'); op.classList.remove('nope'); void op.offsetWidth; op.classList.add('nope'); return; }
    app.prefs.opening = i; app.audio.play('select'); app.save();
    for (const b of body.querySelectorAll('[data-o]')) b.setAttribute('aria-checked', String(+b.dataset.o === i));
    $('#lad-op').textContent = OPENINGS[i].name;
    refreshTitle();
  };
  (body.querySelector('.step.now') || body.querySelector('.step'))?.scrollIntoView({ block: 'center' });
}
function pic(i, full) { const u = app.portraits?.get(HEROES[i].key, 0, full); return u ? `<img class="face" src="${u}" alt="">` : `<span class="face glyph">${icon(HEROES[i].key)}</span>`; }
function refreshTitle() {
  const P = app.prefs, d = rec(), i = stageSel(), r = LADDER[i], op = OPENINGS[openingSel()];
  for (const b of document.querySelectorAll('.pick')) { b.setAttribute('aria-checked', String(+b.dataset.h === P.hero)); b.classList.toggle('mastered', !!(d.mates & (1 << +b.dataset.h)) && +b.dataset.h < 5); }
  const card = $('#rival'), key = `${i}|${d.rung}|${d.stars}`;
  if (card._k !== key) { card._k = key; card.innerHTML = rivalCard(app.portraits, d, i); }
  $('#title').dataset.rung = d.rung; $('#title').dataset.stage = i;
  $('#play-sub').textContent = `${HEROES[P.hero]?.name || 'Random piece'} vs ${r.name} · ${r.control}${op.i ? ` · ${op.name}` : ''}`;
  $('#ladder-sub').textContent = `${titleOf(d)} ${ratingFor(d.rung)} · ${d.rung}/${LADDER.length} beaten · ${totalStars(d)} ${totalStars(d) === 1 ? 'star' : 'stars'}`;
  $('#live-sub').textContent = d.rated ? `Rated ${d.rating}` : 'Rated drop-in';
  $('#record').textContent = d.games ? `${d.wins} ${d.wins === 1 ? 'win' : 'wins'} in ${d.games} · ${mastery(d)}/5 pieces mastered${d.best ? ` · best ${d.best.toLocaleString('en-US')}` : ''}` : 'New here? Press Play. Beat each rival to unlock the next.';
  const info = $('#hero-info'); if (info._h === P.hero) return; info._h = P.hero;
  const h = HEROES[P.hero];
  if (!h) { info.style.setProperty('--hc', '#d8d0c0'); info.innerHTML = `<div class="hero-art rndart">${icon('dice')}</div><div class="hero-txt"><h2>Fortune’s Gambit</h2><p class="role">Any piece</p><p>Let fate choose your champion when the horn sounds.</p></div>`; return; }
  info.style.setProperty('--hc', h.color);
  const names = ['Damage', 'Toughness', 'Mobility', 'Support'];
  info.innerHTML = `<div class="hero-art">${pic(P.hero, true)}</div><div class="hero-txt"><h2>${h.name}</h2><p class="role">${h.title} · <b>${h.role}</b></p><p>${h.blurb}</p>
    <div class="meters">${h.stats.map((s, i) => `<span>${names[i]}<i>${[1, 2, 3].map(n => `<u class="${n <= s ? 'on' : ''}"></u>`).join('')}</i></span>`).join('')}</div>
    <div class="kit">${[4, 0, 1, 2, 3].map(i => `<button class="kitb ${i === 3 ? 'ult' : i === 4 ? 'gam' : ''}" data-i="${i}" aria-label="${i === 4 ? h.gambit.name : h.abilities[i].name}">${icon(i === 4 ? 'g_' + h.key : h.abilities[i].id)}</button>`).join('')}</div>
    <div id="kit-info"></div></div>`;
  const sel = i => { for (const b of info.querySelectorAll('.kitb')) b.classList.toggle('sel', +b.dataset.i === i); $('#kit-info').innerHTML = abilityTip(P.hero, i, 1, 1) + (i === 4 ? `<p class="fine"><b>${h.passive.name}.</b> ${h.passive.text}</p>` : ''); };
  for (const b of info.querySelectorAll('.kitb')) { b.onclick = () => sel(+b.dataset.i); b.onpointerenter = e => { if (e.pointerType === 'mouse') sel(+b.dataset.i); }; }
  sel(4);
}

// ------------------------------------------------------------ online
const netOpts = extra => (app.prefs.autoLearn ? 0 : OPT.manual) | (app.prefs.autoBuy ? OPT.autobuy : 0) | extra;
function showLive() {
  const d = rec();
  openPanel('Live blitz', `<p>Drop straight into a public ${control(R.clockSec, R.incSec)} blitz 3v3. Bots hold every empty seat and hand over when players arrive.</p>
    <p class="fine" id="live-rating">Live rating <b>${d.rating}</b>${d.rated ? ` after ${d.rated} rated ${d.rated === 1 ? 'match' : 'matches'}` : ''}. Public matches move this rating. To climb the ladder with friends, open a private court.</p>
    <div class="choice"><button class="opt" id="live-coop">${icon('friends')}<b>Fight together</b><span>Join the side with other players against bots.</span></button>
    <button class="opt" id="live-vs">${icon('sword')}<b>Fight each other</b><span>Take the opposite side from whoever is waiting.</span></button></div>`);
  $('#live-coop').onclick = () => goLive(0); $('#live-vs').onclick = () => goLive(1);
}
function goLive(side) {
  app.prefs.side = side; app.save(); closePanel(true);
  const hero = chosen();
  // Play starts here at once; the hub's match replaces it when the seat is ready.
  solo({ hero, seeking: true });
  app.liveReq = { pick: hero, opt: netOpts(side ? OPT.versus : OPT.coop) };
  seek();
}
function seek() {
  if (!app.net) { app.pendingLive = true; setTimeout(() => { if (app.pendingLive && !app.net && app.game?.meta.seeking) { app.pendingLive = false; app.game.meta.seeking = false; app.hud.toast(explain('offline')); } }, 4000); return; }
  app.pendingLive = false; app.net.enter('live', app.liveReq);
}
const netHooks = {
  start(s) {
    endGame(true);
    startGame(s, { online: true, level: 1 });
  },
  waiting(code) { if (app.game?.meta.seeking && app.net.tries >= 1) { app.net.leave(); app.game.meta.seeking = false; app.hud.toast(explain(code)); } },
  lost(code, started, s) {
    if (app.screen === 'lobby') { lobbyError(code); return; }
    const g = app.game; if (!g) return;
    if (!started) { g.meta.seeking = false; app.hud.toast(explain(code)); return; }
    if (g.over || app.screen === 'results') { if (app.screen === 'results') { const a = $('#r-again'); a.disabled = false; put('#r-next', ''); if (code === 'finished' || s?.link.heartbeat) { a.textContent = 'New private court'; } else { a.textContent = 'Find another live match'; a.onclick = () => { endGame(); goLive(app.prefs.side); }; } } return; }
    openPanel('Connection lost', `<p>${explain(code)} This match won’t be recorded.</p><div class="btns"><button class="btn primary" id="lost-solo">Play with bots</button><button class="btn" id="lost-menu">Main menu</button></div>`);
    const hero = g.self.type; app.afterClose = toTitle;
    $('#lost-solo').onclick = () => { app.afterClose = null; closePanel(true); endGame(); solo({ hero }); };
    $('#lost-menu').onclick = () => closePanel();
  },
  lobby(v) {
    if (app.screen !== 'lobby') return;
    const host = v.ownerId === app.client.playerId, st = $('#l-status'), list = $('#l-list');
    if (v.code) { $('#l-code').textContent = v.code; $('#l-share').hidden = false; }
    list.replaceChildren(...v.members.map((m, i) => { const li = document.createElement('li'); li.textContent = (m.playerId === app.client.playerId ? 'You' : callsign(m.name)) + (m.playerId === v.ownerId ? ' (host)' : ''); if (host) { const t = document.createElement('small'); t.textContent = TEAMS[app.versus ? i % 2 : i < 3 ? 0 : 1].short; li.append(t); } return li; }));
    $('#l-mode').hidden = !host || v.phase !== 'lobby';
    $('#l-stage').hidden = !host || v.phase !== 'lobby' || app.versus;
    $('#l-note').textContent = app.roomStage < 0 ? 'A friendly match with no effect on the ladder.' : v.members.length > R.teamSize ? 'More than three players: this will be a friendly match on two sides.' : 'Win together and each of you climbs one rung, if this rival is at or above your own.';
    const go = $('#l-start'); go.hidden = !host || v.phase !== 'lobby'; go.disabled = v.members.length < 2 || v.members.some(m => !m.online);
    st.textContent = v.phase !== 'lobby' ? 'The match is starting…' : v.members.length < 2 ? 'Share the code. Bots will fill the remaining seats.' : host ? `${v.members.length} players seated. Start when ready.` : 'Waiting for the host to start. The host picks the sides and any ladder rival.';
  },
};
function showPrivate() {
  openPanel('Private court', `<p>Up to six players. Climb the blitz ladder together, up to three on one side, or split into rival courts. Bots take any empty seats.</p>
    <div class="col"><button id="pv-create" class="btn primary">Create a court</button>
    <form id="pv-form" class="joinrow"><input id="pv-code" maxlength="8" placeholder="ENTER CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Invite code"><button id="pv-join" class="btn">Join</button></form><p id="pv-err" class="bad" role="alert"></p></div>`);
  $('#pv-create').onclick = () => joinRoom('create');
  $('#pv-form').onsubmit = e => { e.preventDefault(); const c = clean($('#pv-code').value); if (c.length !== 8) { $('#pv-err').textContent = 'Codes have eight letters and numbers.'; app.audio.play('refuse'); return; } joinRoom('join', c); };
}
function joinRoom(kind, code) {
  closePanel(true); app.versus = false; app.roomStage = current(rec());
  $('#lobby').innerHTML = `<div class="sheet narrow center"><h2>Private court</h2><p id="l-status" role="status">Connecting…</p>
    <div id="l-share" hidden><output id="l-code"></output><button id="l-copy" class="btn small">Copy invite link</button></div>
    <ul id="l-list"></ul>
    <div id="l-mode" class="seg" hidden><button id="mode-coop" aria-checked="true">Same side</button><button id="mode-vs" aria-checked="false">Rival sides</button></div>
    <div id="l-stage" hidden><label for="l-pick">Ladder rival</label><select id="l-pick">${LADDER.filter(r => unlocked(rec(), r.i)).map(r => `<option value="${r.i}" ${r.i === app.roomStage ? 'selected' : ''}>${r.i + 1}. ${r.name} (${r.rating}) · ${r.control}</option>`).join('')}<option value="-1">None · friendly ${control(R.clockSec, R.incSec)}</option></select><p id="l-note" class="fine"></p></div>
    <div class="col"><button id="l-start" class="btn primary" hidden>Start match</button><button id="l-ai" class="btn primary" hidden>Play with bots instead</button><button id="l-cancel" class="btn">Back</button></div></div>`;
  setScreen('lobby');
  const pick = chosen();
  const roomOpt = () => (kind !== 'create' ? netOpts(0) : app.versus ? netOpts(OPT.versus) : withStage(netOpts(0), app.roomStage));
  const mode = vs => { app.versus = vs; $('#mode-coop').setAttribute('aria-checked', String(!vs)); $('#mode-vs').setAttribute('aria-checked', String(vs)); if (app.net?.session) app.net.session.opt = roomOpt(); if (app.net?.last) netHooks.lobby(app.net.last); };
  $('#l-pick').onchange = e => { app.roomStage = +e.target.value; mode(app.versus); };
  $('#mode-coop').onclick = () => mode(false); $('#mode-vs').onclick = () => mode(true);
  $('#l-start').onclick = () => { app.net?.start()?.catch(e => { $('#l-status').textContent = explain(e.code); }); };
  $('#l-cancel').onclick = leaveLobby; $('#l-ai').onclick = () => { app.net?.leave(); solo(); };
  $('#l-copy').onclick = async () => { const u = `${location.origin}${location.pathname}?join=${$('#l-code').textContent}`; try { await navigator.clipboard.writeText(u); $('#l-copy').textContent = 'Link copied'; } catch { $('#l-copy').textContent = u; } };
  if (!app.net) { lobbyError('offline'); return; }
  app.net.last = null;
  app.net.enter(kind, { code, pick, opt: roomOpt() });
}
function lobbyError(code) { $('#l-status').textContent = explain(code); for (const id of ['#l-share', '#l-mode', '#l-stage', '#l-start']) $(id).hidden = true; $('#l-list').replaceChildren(); $('#l-ai').hidden = false; }
function leaveLobby() { app.net?.leave(); if (Q.has('join')) { Q.delete('join'); history.replaceState(null, '', location.pathname); } setScreen('title'); }

// ------------------------------------------------------------ pause
function buildPause() {
  $('#pause').innerHTML = `<div class="sheet narrow"><h2 id="pause-h">Paused</h2><p id="pause-p" class="fine"></p><div id="pause-kit"></div>
  <div class="col"><button id="resume" class="btn primary">Resume</button><button id="p-side" class="btn">${icon('swap')}Switch sides</button><button id="p-settings" class="btn">Settings</button><button id="p-help" class="btn">How to play</button><button id="p-restart" class="btn">Restart match</button><button id="p-quit" class="btn danger">Leave match</button></div></div>`;
  $('#resume').onclick = resume; $('#p-settings').onclick = showSettings; $('#p-help').onclick = showHelp;
  $('#p-side').onclick = () => { app.game.order({ t: 'side' }); resume(); };
  $('#p-restart').onclick = () => { const m = app.game.meta; endGame(); solo({ hero: m.hero, stage: m.stage }); };
  $('#p-quit').onclick = () => { const b = $('#p-quit'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirm: leave match'; return; } toTitle(); };
}
function showPause() {
  const g = app.game, on = g.s.online, q = $('#p-quit'), d = g.def;
  $('#pause-h').textContent = on ? 'Match menu' : 'Paused';
  const r = g.rival, clocks = `Your clock ${face(g.v.clock[g.team])} · theirs ${face(g.v.clock[1 - g.team])}.`;
  $('#pause-p').textContent = `${clocks} ${on ? 'The clocks keep running while this menu is open.' : 'Topple an inner tower and checkmate the King before your flag falls.'}`;
  $('#p-restart').hidden = on || !!g.meta.seeking;
  $('#p-side').hidden = !(on && !r && g.v.t < 30 && g.v.heroes.some(h => h.team !== g.team && h.bot));
  delete q.dataset.sure; q.textContent = 'Leave match';
  $('#pause-kit').innerHTML = (r ? `<p><b>${r.name}: ${r.twist}.</b> ${r.rule}</p>` : '') + (!on && g.meta.opening ? `<p><b>${OPENINGS[g.meta.opening].name}.</b> ${OPENINGS[g.meta.opening].text}</p>` : '') + `<p style="--hc:${d.color}"><b>${d.passive.name}.</b> ${d.passive.text}</p>` + [0, 1].map(t => [0, 1].map(c => (g.self.talents & (1 << (t * 2 + c)) ? `<p><b>${d.talents[t][c].name}.</b> ${d.talents[t][c].text}</p>` : '')).join('')).join('');
  setScreen('pause'); $('#resume').focus({ preventScroll: true });
}
function resume() { if (app.game) { setScreen('play'); document.activeElement?.blur?.(); } }

// ------------------------------------------------------------ panels
function openPanel(title, html, wide) {
  $('#panel-title').textContent = title; const b = $('#panel-body'); b.innerHTML = html; b.oninput = b.onchange = b.onclick = null; b.scrollTop = 0;
  $('#panel').hidden = false; $('#panel .sheet').classList.toggle('wide', !!wide); app.menuOpen = true; app.input.clear();
  $('#panel-close').focus({ preventScroll: true }); b.scrollTop = 0;
}
function closePanel(force) {
  if ($('#panel').hidden) return;
  app.capture = null; $('#panel').hidden = true; app.menuOpen = app.screen !== 'play';
  const f = app.afterClose; app.afterClose = null; if (f && force !== true) f();
}
function showSettings() {
  const P = app.prefs;
  const range = (k, l, min = 0, max = 1, step = 0.05) => `<label class="set"><span>${l}</span><input type="range" id="set-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${P[k]}"><output>${Math.round(P[k] * 100)}%</output></label>`;
  const tg = (k, l, d = '') => `<label class="set"><span>${l}${d ? `<small>${d}</small>` : ''}</span><input type="checkbox" id="set-${k}" data-k="${k}" ${P[k] ? 'checked' : ''}></label>`;
  const sel = (k, l, opts, d = '') => `<label class="set"><span>${l}${d ? `<small>${d}</small>` : ''}</span><select id="set-${k}" data-k="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(P[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  openPanel('Settings', `
  <h3>Controls</h3>
  ${tg('quickCast', 'Quick cast', 'Abilities fire at the cursor on key press. Off: press, then click to confirm.')}
  ${tg('leftMove', 'Left click also moves', 'Off: only right click moves, as in classic battle arenas.')}
  ${tg('assistAim', 'Aim assist', 'Leads moving targets for touch and gamepad.')}
  ${tg('autoLearn', 'Upgrade abilities automatically', 'Off: spend points yourself with the + buttons or Ctrl + key.')}
  ${tg('autoBuy', 'Buy recommended items automatically')}
  <h3>Guidance & challenge</h3>
  ${tg('tutorial', 'Show opening objectives')}${tg('hints', 'Show advice during play')}${tg('tiles', 'Mark legal gambit squares')}
  ${sel('speed', 'Solo game speed', [[0.7, '70%'], [0.85, '85%'], [1, '100%']], 'Slower speeds still climb the ladder but post no score.')}
  ${tg('assist', 'Reinforced court (solo)', '+40% health and +30% income for your side. Still climbs the ladder but posts no score.')}
  <h3>Sound</h3>${tg('muted', 'Mute all')}${range('music', 'Music')}${range('sfx', 'Effects')}${tg('captions', 'Captions for important sounds')}
  <h3>Display & comfort</h3>
  ${sel('quality', 'Graphics quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], 'Applies the next time the game loads.')}
  ${range('shake', 'Screen shake')}${range('flash', 'Flashes')}${range('ui', 'Interface size', 0.8, 1.3, 0.05)}
  ${sel('palette', 'Team colours', [['standard', 'Blue and red'], ['contrast', 'High contrast: gold and violet']])}
  ${tg('numbers', 'Damage numbers')}${tg('fog', 'Fog of war')}${tg('haptics', 'Vibration')}
  <h3>Keys</h3><p class="fine">Arrow keys always move. Choose a binding, then press a key.</p>
  <div class="keys">${Object.entries(ACTIONS).map(([a, [l]]) => `<button class="keyrow" data-a="${a}"><span>${l}</span><kbd>${keyName(keyFor(P, a))}</kbd></button>`).join('')}</div>
  <p id="key-msg" class="fine" role="status"></p><button id="keys-reset" class="btn small">Reset keys</button>`);
  const body = $('#panel-body');
  const relabel = () => { for (const b of body.querySelectorAll('.keyrow')) b.lastElementChild.textContent = keyName(keyFor(P, b.dataset.a)); if (app.game) app.hud.mount(app.game); };
  body.oninput = e => {
    const t = e.target, k = t.dataset.k; if (!k) return;
    P[k] = t.type === 'checkbox' ? t.checked : typeof P[k] === 'number' ? +t.value : t.value;
    if (t.type === 'range') t.nextElementSibling.textContent = Math.round(P[k] * 100) + '%';
    const g = app.game;
    if (g) { if (k === 'autoLearn') g.s.send({ t: 'auto', i: P[k] ? 1 : 0 }); if (k === 'autoBuy') g.s.send({ t: 'autobuy', i: P[k] ? 1 : 0 }); if (k === 'tutorial' && !P[k]) g.guide.on = false; if (k === 'speed' && !g.s.online && !TEST) { g.s.speed = P[k]; if (P[k] < 1) g.meta.ranked = false; } }
    app.save();
    if (g && k === 'palette') app.hud.mount(g);
  };
  body.onchange = e => { if (e.target.dataset.k === 'sfx') app.audio.play('coin'); };
  for (const b of body.querySelectorAll('.keyrow')) b.onclick = () => {
    b.lastElementChild.textContent = '…';
    app.capture = code => {
      app.capture = null; const a = b.dataset.a;
      if (/^(Control|Shift|Alt|Meta|OS|Arrow)/.test(code) || !code) $('#key-msg').textContent = 'Pick a single key other than the arrows or modifiers.';
      else if (code !== 'Escape') {
        const clash = Object.keys(ACTIONS).find(o => o !== a && keyFor(P, o) === code);
        $('#key-msg').textContent = clash ? `Swapped with “${ACTIONS[clash][0]}”.` : '';
        if (clash) P.keys = { ...P.keys, [clash]: keyFor(P, a) };
        P.keys = { ...P.keys, [a]: code }; app.save();
      }
      relabel();
    };
  };
  $('#keys-reset').onclick = () => { P.keys = {}; app.save(); relabel(); };
}
function showHelp() {
  const K = a => `<kbd>${keyName(keyFor(app.prefs, a))}</kbd>`;
  openPanel('How to play', `<div class="help">
  <h3>Blitz clocks</h3><p>Every match is blitz. Each side has its own chess clock, usually <b>${control(R.clockSec, R.incSec)}</b>: ${R.clockSec / 60} minutes plus a ${R.incSec}-second increment. Both clocks run down together. <b>If yours reaches 0:00, your flag falls and you lose on time.</b></p>
  <p>Strong moves press your clock and add increment:</p>${clockRules(R.incSec)}
  <ul><li>A clock can’t rise above its starting time. Long after the base time has passed, <b>sudden death</b> ends all increment.</li>
  <li>When either clock runs low, <b>time trouble</b> exposes both Kings and walls crumble faster.</li></ul>
  <h3>The ladder</h3><p>${LADDER.length} rivals stand between you and the crown, from ${LADDER[0].name} (${LADDER[0].rating}) to ${LADDER.at(-1).name} (${LADDER.at(-1).rating}). Only beating your current rival unlocks the next. Wins earn stars and new openings to prepare. Friends can climb together in a private court; public live blitz has its own rating.</p>
  <h3>The goal</h3><p>Two courts of three champions fight across three lanes. Waves of pawns march down each lane. Destroy an <b>outer tower</b>, then the <b>inner tower</b> behind it, to strip the ward from the enemy <b>King</b>.</p>
  <h3>Check and checkmate</h3><ul>
  <li>Each champion controls squares in the shape of its chess move. Foes standing on your squares take ${R.threatBonus * 100}% more damage.</li>
  <li>Cover the King’s square to give <b>check</b>. A King in check takes ${Math.round(R.checkDamageMult * 100 - 100)}% more damage and soon steps to a safe square. Gold markers show where you can give check from.</li>
  <li>As the King weakens, the court crumbles and fewer squares remain. Cover every escape to close a <b>mating net</b>. Hold it and the game is won.</li>
  <li>Defenders break check by driving attackers away or standing in the line of a rook, bishop or queen.</li>
</ul>
  <h3>Growing stronger</h3><ul>
  <li>Land the killing blow on pawns for gold. Nearby deaths give experience. Your ultimate unlocks at level ${R.ultLevel}; choose talents at levels ${R.talentLevels.join(' and ')}.</li>
  <li>Buy up to six of ${ITEMS.length} items from anywhere. The clock keeps running in the shop. Out of combat you move faster and recover; your fountain heals you fully.</li>
  <li>A rune surfaces in the kingside pool every ${R.runeEverySec}s: ${RUNES.map(r => `<b style="color:${r.color}">${r.name.replace(' Rune', '')}</b> (${r.text.toLowerCase()})`).join(', ')}.</li>
  <li>Wild camps in the gardens pay gold. From ${clock(R.bossFirstSec)} <b>the Automaton</b> guards the queenside pool. Slaying it empowers your court and grants its slayer one return from death.</li></ul>
  <h3>Champions</h3><div class="champs">${HEROES.map(h => `<details><summary style="color:${h.color}">${icon(h.key)}<b>${h.name}</b> <span>${h.role}</span></summary><p>${h.blurb}</p><ul><li><b>${h.passive.name}</b> (passive). ${h.passive.text}</li><li><b>${h.gambit.name}</b> (gambit). ${h.gambit.text}</li>${h.abilities.map((a, i) => `<li>${icon(a.id)} <b>${a.name}</b>${i === 3 ? ' (ultimate)' : ''}. ${a.text}</li>`).join('')}</ul></details>`).join('')}</div>
  <h3>Controls</h3><div class="cols"><div><h4>Mouse & keyboard</h4><dl class="ctl">
  <dt>Move / attack</dt><dd>Click or right-click. Shift-click attack-moves. Arrow keys also move.</dd>
  <dt>Abilities</dt><dd>${K('a0')} ${K('a1')} ${K('a2')} ${K('a3')}</dd><dt>Gambit</dt><dd>${K('gambit')}</dd>
  <dt>Orders</dt><dd>${K('attack')} attack-move · ${K('stop')} stop · ${K('recall')} recall</dd>
  <dt>Items</dt><dd>${K('shop')} shop · ${K('buy')} quick buy · ${K('i0')} ${K('i1')} ${K('i2')} use</dd>
  <dt>Team</dt><dd>${K('ping')} or Alt-click ping · ${K('scores')} scores</dd><dt>Camera</dt><dd>Wheel zooms, middle-drag or minimap looks around, ${K('center')} recentres.</dd></dl></div>
  <div><h4>Touch & gamepad</h4><dl class="ctl"><dt>Move</dt><dd>Left stick, or tap the ground.</dd><dt>Attack</dt><dd>Hold the sword. The small pawn button picks off pawns.</dd><dt>Abilities</dt><dd>Tap to auto-aim, or drag to aim and release. Drag onto ✕ to cancel.</dd><dt>Camera</dt><dd>Drag the board to look, pinch to zoom.</dd><dt>Gamepad</dt><dd>X Y B RB abilities, RT gambit, A attack, LT pawns.</dd></dl></div></div></div>`, true);
}

// Read-only hooks for automated checks.
function exposeProbe() {
  window.gambitProbe = {
    get screen() { return app.screen; },
    info: () => { const g = app.game; if (!g) return null; const h = g.self, p = g.pos; return { me: g.me, team: g.team, t: g.v.t, x: p.x, z: p.z, sx: h.x, sz: h.z, online: g.s.online, type: h.type, hp: h.hp, gold: h.gold, cds: [...h.cds], charges: h.charges, items: [...h.items], aim: g.aim ? g.aim.i : -1, target: g.target || h.target, cam: { x: app.scene.cam.x, z: app.scene.cam.z, d: app.scene.cam.tdist }, free: !!g.free, stats: { ...g.stats }, heroes: g.v.heroes.map(o => ({ slot: o.slot, team: o.team, type: o.type, bot: o.bot, x: o.x, z: o.z, name: g.name(o), id: o.id })), home: MAP.fountains[g.team], clock: [...g.v.clock], base: [...g.v.base], inc: g.v.inc, stage: g.v.stage, reason: g.v.reason }; },
    ladder: () => ({ ...rec(), sel: stageSel() }),
    at: (x, z) => app.scene.toScreen(x, 0, z),
    foes: () => { const g = app.game; if (!g) return []; return [...app.scene.ents.values()].filter(e => e.team !== g.team && !e.o.dead && e.seen && e.k < 3).map(e => { const p = app.scene.toScreen(e.x, (e.top || 1) * 0.5, e.z); return { id: e.id, k: e.k, x: e.x, z: e.z, sx: p.x, sy: p.y, d: Math.hypot(e.x - g.pos.x, e.z - g.pos.z) }; }).sort((a, b) => a.d - b.d); },
  };
}

requestAnimationFrame(() => setTimeout(boot, 0));
