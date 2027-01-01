// Boot, menus, settings and the frame loop.
import { createProgress, lifecycle } from '../../progress.js';
import { F, clamp } from './tuning.js';
import { FACTIONS, UNITS, POWERS, ROLE_INFO, BUILDINGS, DOCTRINES } from '../core/data.js';
import { MAPS } from '../core/map.js';
import { LEVELS } from '../core/ai.js';
import { R } from '../core/rules.js';
import { Scene } from './scene.js';
import { LocalSession } from './session.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Hud, clock, reasonText } from './hud.js';
import { Guide } from './guide.js';
import { Audio } from './audio.js';
import { Portraits } from './portraits.js';
import { Lobby, explain, admiral } from './net.js';
import { icon, ROLE_ICON } from './icons.js';
import { records, fold, score, LADDER, loadPrefs, savePrefs, ACTIONS, keyFor, keyName } from './records.js';

const $ = s => document.querySelector(s);
const Q = new URLSearchParams(location.search);
const app = { screen: 'loading', prefs: loadPrefs(), touch: matchMedia('(pointer: coarse)').matches, game: null, menuOpen: false };
const TEST = Q.has('quick') || Q.has('demo');

function fatal(msg) { document.body.dataset.screen = 'error'; $('#loading').hidden = true; if (msg) $('#fatal-msg').textContent = msg; $('#fatal').hidden = false; }

function pickQuality() {
  const q = Q.get('q') || app.prefs.quality;
  if (['min', 'low', 'medium', 'high'].includes(q)) return q;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  } catch {}
  return app.touch ? 'medium' : 'high';
}

function boot() {
  try { app.scene = new Scene($('#scene'), Q.has('trailer') ? (Q.get('q') || 'high') : pickQuality()); }
  catch (e) { console.warn(e); fatal(); return; }
  $('#scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('The graphics context was lost. Reload the page to set sail again.'); });
  app.input = new Input(app, $('#stage'));
  app.hud = new Hud(app);
  app.portraits = app.scene.gfx.qname === 'min' ? null : new Portraits(app.scene.gfx);
  const resize = () => { app.scene.gfx.resize(innerWidth, innerHeight); app.hud.resize(); };
  addEventListener('resize', resize); resize();
  if (Q.has('trailer')) {
    app.audio = { play() {}, apply() {} }; app.setTouch = () => {}; app.escape = () => false; app.finish = () => {}; app.tutorialDone = () => {};
    document.body.dataset.screen = 'trailer'; $('#loading').hidden = true;
    import('./trailer.js').then(m => m.install(app));
    return;
  }
  app.audio = new Audio(app.prefs);
  init();
}

// ------------------------------------------------------------------ app flow
function init() {
  const P = app.prefs;
  app.progress = createProgress('rts-revival', records);
  app.edgeOk = !TEST && !navigator.webdriver;
  app.save = () => { if (!TEST) savePrefs(P); applyPrefs(); };
  app.setTouch = t => { if (app.touch !== t) { app.touch = t; document.body.classList.toggle('touch', t); if (app.game?.guide) { const i = app.game.guide.i, on = app.game.guide.on; app.game.guide = new Guide(app.game, on); app.game.guide.i = i; } app.hud.dirty = true; } };
  document.body.classList.toggle('touch', app.touch);
  app.tutorialDone = () => { if (P.tutorial) { P.tutorial = false; app.save(); } };
  applyPrefs();
  buildTitle(); buildPause();
  $('#panel-close').innerHTML = icon('close');
  $('#panel-close').onclick = closePanel;
  $('#panel').addEventListener('pointerdown', e => { if (e.target.id === 'panel') closePanel(); });

  app.pause = () => { if (app.screen !== 'play' || !app.game || app.game.over) return; app.input.clear(); showPause(); };
  app.escape = () => {
    if (!$('#panel').hidden) { closePanel(); return true; }
    if (app.screen === 'pause') { resume(); return true; }
    if (app.screen === 'lobby') { leaveLobby(); return true; }
    const g = app.game; if (app.screen !== 'play' || !g) return false;
    if (g.mode) g.cancelMode(); else if (g.sel.size) g.select([]); else app.pause();
    return true;
  };
  app.finish = finish;
  app.connectionLost = (g, r) => { openPanel('Duel interrupted', `<p>${explain(r)} This battle won’t be recorded.</p><div class="btns"><button class="btn primary" id="lost-ok">Return to harbour</button></div>`); $('#lost-ok').onclick = () => { closePanel(); toTitle(); }; app.panelLock = true; };

  lifecycle(() => { app.input.clear(); if (app.game && !app.game.s.online && app.screen === 'play' && !TEST) app.pause(); }, () => { last = performance.now(); });

  attract();
  setScreen('title');
  $('#loading').hidden = true;
  let last = performance.now(), slow = 0, frames = 0, acc = 0;
  const loop = now => {
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000; last = now;
    const dt = clamp(raw, 0, 0.1);
    // automated checks keep pace with the wall clock even on slow software rendering
    if (TEST && app.game && raw > dt) app.game.s.acc += (Math.min(raw, 1) - dt) * app.game.s.speed;
    frame(dt);
    // trade resolution for frame rate, then drop a tier
    if (F.on.dynRes && P.quality === 'auto' && !Q.has('q') && raw < 0.5) {
      acc += raw; frames++;
      if (acc > 3) {
        const avg = acc / frames; acc = 0; frames = 0; const G = app.scene.gfx;
        if (avg > 1 / 32) { if (G.dyn > 0.7) { G.dyn -= 0.15; G.resize(innerWidth, innerHeight); } else if (++slow > 1 && G.qname !== 'low' && G.qname !== 'min') { G.dyn = 1; slow = 0; setQuality(G.qname === 'high' ? 'medium' : 'low'); } }
        else if (avg < 1 / 55 && G.dyn < 1) { G.dyn = Math.min(1, G.dyn + 0.05); G.resize(innerWidth, innerHeight); }
      }
    }
  };
  requestAnimationFrame(loop);

  app.progress.mount({
    hosts: [$('#m-help'), $('#r-menu')], boards: { 'conquest-v1': 'Conquest score' }, describe: records.describe,
    apply: () => refreshTitle(),
    ready: client => { app.client = client; app.lobby = new Lobby(client, lobbyHooks); refreshTitle(); const code = Q.get('join'); if (code && app.screen === 'title') joinLobby({ code: clean(code) }); },
  });
  exposeProbe();
}
const clean = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function setQuality(q) { const g = app.game || app.bg; app.scene.setQuality(q); if (g) { app.scene.started = false; app.scene.sync(g.v || g.s.view, 0.1); } }
function applyPrefs() {
  const P = app.prefs;
  app.scene.shakeK = P.shake; app.scene.flashK = P.flash; app.scene.setPalette(P.palette);
  document.documentElement.style.setProperty('--ui', P.ui);
  document.body.classList.toggle('calm', P.shake === 0);
  app.audio.apply();
}
function setScreen(s) {
  app.screen = s; document.body.dataset.screen = s;
  $('#title').hidden = s !== 'title'; $('#pause').hidden = s !== 'pause'; $('#results').hidden = s !== 'results'; $('#lobby').hidden = s !== 'lobby';
  app.menuOpen = s !== 'play' || !$('#panel').hidden;
}

// ------------------------------------------------------------------ attract mode
function attract() {
  const f = (Math.random() * 3) | 0;
  const s = new LocalSession({ faction: f, enemy: (f + 1) % 3, map: app.prefs.map % 3, level: 2, auto: 2, seed: (Math.random() * 1e6) | 0 });
  s.sim.reveal = true; s.skip(app.scene.gfx.qname === 'min' ? 20 : 150);
  app.scene.load(s.view.map, 0); app.scene.started = false; app.scene.sync(s.view, 0.1);
  app.bg = { s, t: Math.random() * 10, x: 48, z: 48 };
}
function frame(dt) {
  const sc = app.scene, g = app.game;
  if (g) {
    const paused = !g.s.online && (app.screen === 'pause');
    app.input.frame();
    let sdt = 0;
    if (!paused) { sdt = g.update(dt); if (app.game !== g) return; g.guide.update(dt); }
    if (app.screen === 'results') { sc.frame(dt, { noFog: false }); return; }
    sc.frame(sdt, g.ui);
    app.hud.update(paused ? 0 : dt);
    app.hud.drawOverlay(g, g.over && g.endT > 1);
    app.audio.target = g.over ? 0 : clamp(0.15 + g.heat + (g.v.t > 200 ? 0.15 : 0), 0, 1);
    return;
  }
  const b = app.bg; if (!b) return;
  app.audio.target = 0.1;
  b.t += dt;
  const gap = b.s.update(dt);
  if (gap) { for (const e of b.s.drain()) sc.onEvent(e); sc.sync(b.s.view, gap); }
  if (b.s.view.winner >= 0 || b.s.view.t > 600) { attract(); return; }
  // drift after the action
  let x = 0, z = 0, n = 0; for (const u of b.s.view.units.values()) if (u.role && (u.fl & 2)) { x += u.x; z += u.z; n++; }
  if (n < 3) { x = z = n = 0; for (const u of b.s.view.units.values()) if (u.role && u.side === 0) { x += u.x; z += u.z; n++; } }
  if (n) { const k = 1 - Math.exp(-0.5 * dt); b.x += (x / n - b.x) * k; b.z += (z / n - b.z) * k; }
  const a = b.t * 0.05, d = 34;
  sc.cam.free = { pos: [b.x + Math.sin(a) * d, 24, b.z + Math.cos(a) * d], at: [b.x, 0, b.z], fov: 42, r: 50 };
  sc.frame(dt, { noFog: true });
}

// ------------------------------------------------------------------ starting & ending
function startGame(session, meta) {
  closePanel(true);
  app.bg = null; app.input.clear(); app.input.boxMode = false;
  const g = app.game = new Game(app, session, meta);
  if (meta.speed) session.speed = meta.speed;
  g.guide = new Guide(g, !!meta.tutorial);
  app.hud.mount(g);
  setScreen('play');
  if (!TEST) app.progress.start('conquest-v1');
  app.audio.play('horn', { vip: true });
  app.hud.banner(MAPS[g.v.map].name, meta.intro || `${FACTIONS[g.f].name} against ${FACTIONS[g.ef].name}. Take the spires or raze their Citadel.`, 'intro');
}
const rnd = n => (Math.random() * n) | 0;
function solo(o = {}) {
  const P = app.prefs, L = o.ladder !== undefined ? LADDER[o.ladder] : null;
  const faction = o.faction ?? (P.faction > 2 ? rnd(3) : P.faction);
  const enemy = L ? L.faction : o.enemy ?? (P.enemy > 2 ? rnd(3) : P.enemy);
  const level = L ? L.level : o.level ?? P.level, map = L ? L.map : o.map ?? (P.map > 2 ? rnd(3) : P.map);
  const assist = P.assist, quick = Q.has('quick');
  const cfg = { faction, enemy, level, map, steward: P.steward, hpBonus: assist ? 1.5 : 1, income: assist ? 1.5 : 1, style: L?.style };
  if (quick) Object.assign(cfg, { seed: 7, enemy: 1, enemyHp: 0.05, hpBonus: 3, income: 4, auto: Q.has('auto') ? 3 : null, map: 0 });
  if (Q.has('demo')) Object.assign(cfg, { seed: 11, auto: 2, level: 2 });
  const s = new LocalSession(cfg);
  // ?quick=1 is a short, lopsided, unrecorded battle for automated checks.
  if (quick) { for (let i = 0; i < 6; i++) s.sim.addUnit(0, 1 + (i % 3), 24 + i, 68); s.sim.sides[0].aether = 300; s.sim.limit = clamp(+Q.get('limit') || 150, 20, 600); if (!Q.has('auto')) { s.sim.sides[0].gold = 1500; s.sim.sides[0].offer = s.sim.draft[s.sim.sides[0].offers++].slice(); s.sim.sides[0].offerT = 0; } s.snap(); }
  if (Q.has('demo')) s.skip(+Q.get('demo') || 0);
  const ranked = !assist && P.speed >= 1;
  startGame(s, { ...cfg, ladder: o.ladder, ranked, speed: quick ? clamp(+Q.get('speed') || 4, 1, 8) : TEST ? 1 : P.speed, quick, noReveal: TEST, tutorial: !L && (P.tutorial || Q.has('guide')) && !Q.has('demo'), again: o,
    intro: L ? `${L.name}: “${L.line}”` : undefined, rival: L ? L.name : `${LEVELS[level].name} ${FACTIONS[enemy].name}` });
}

function finish(g) {
  const v = g.v, st = v.stats?.[g.me], foe = v.stats?.[1 - g.me], m = g.meta;
  const sc = score({ won: g.won, t: v.t, stats: st, level: m.level ?? 1, reason: v.reason });
  const before = app.progress.data;
  const ranked = !!m.ranked && !g.s.online;
  if (!TEST) app.progress.finish(ranked && g.won ? sc : null, fold(before, { won: g.won, online: g.s.online, ranked: ranked && g.won, score: sc, ladder: m.ladder, kills: st?.kills || 0 }));
  const rec = app.progress.data;
  // what went wrong, in plain words
  let lesson = '';
  if (st) {
    const worst = st.lostTo.indexOf(Math.max(...st.lostTo));
    const counter = [0, 3, 1, 2, 2, 3][worst] || 3;
    if (!g.won && st.lost > 5) lesson = worst === 6 ? 'Towers and powers claimed most of your losses. Bring Siege to crack defences and spread out before diving in.' : `Enemy ${ROLE_INFO[worst].role}s claimed most of your army. Answer them with ${ROLE_INFO[counter].role}s (${UNITS[g.f][counter].name}).`;
    else if (!g.won && v.reason === 'dominion') lesson = 'The spires decided this war. Keep a few fighters contesting them.';
    else if (g.won && m.ladder !== undefined && rec.ladder > before.ladder) lesson = rec.ladder >= 6 ? 'The Gauntlet is yours. Every crown on the sea bows to you.' : `${LADDER[rec.ladder].name} now awaits in the Gauntlet.`;
    else if (g.won && ranked && sc > before.best && before.best > 0) lesson = 'A new personal best!';
  }
  const rows = st ? [['Units trained', 'trained'], ['Enemies slain', 'kills'], ['Units lost', 'lost'], ['Buildings razed', 'razed'], ['Gold mined', 'mined'], ['Salvage & treasure', 'salvage'], ['Spires captured', 'caps'], ['Powers cast', 'powers']] : [];
  const next = m.ladder !== undefined && g.won && m.ladder < 5;
  const body = $('#r-body');
  $('#results').className = 'screen modal ' + (g.won ? 'won' : 'lost');
  body.innerHTML = `<h1>${g.won ? 'Victory' : 'Defeat'}</h1><p class="lede">${reasonText(v.reason, g.won)} · ${clock(v.t)}</p>
    ${!g.s.online ? `<div class="score"><b id="r-score">${sc.toLocaleString('en-US')}</b><span>${ranked ? 'Conquest score' : 'Unranked (assists on)'}</span></div>` : ''}
    ${lesson ? `<p class="lesson">${lesson}</p>` : ''}
    ${st && st.tl.length > 2 ? '<canvas id="r-chart" width="560" height="110" aria-label="Army strength over time"></canvas><p class="fine center">Army strength over time</p>' : ''}
    <table class="stats"><thead><tr><th></th><th style="color:${g.sc.teamCss[0]}">You</th><th style="color:${g.sc.teamCss[1]}" id="r-foe"></th></tr></thead><tbody>${rows.map(([l, k]) => `<tr><td>${l}</td><td>${Math.round(st[k]).toLocaleString('en-US')}</td><td>${Math.round(foe[k]).toLocaleString('en-US')}</td></tr>`).join('')}</tbody></table>`;
  $('#r-foe').textContent = g.s.online ? g.s.rival : FACTIONS[g.ef].name;
  const again = $('#r-again');
  again.textContent = next ? 'Next rival' : g.s.online ? (app.lastLobby?.quick ? 'Find another duel' : 'New private duel') : g.won ? 'Battle again' : 'Try again';
  again.onclick = () => { const o = next ? { ladder: m.ladder + 1 } : m.again; const online = g.s.online; endSession(); if (online) { attract(); setScreen('title'); joinLobby({ quick: !!app.lastLobby?.quick }); } else solo(o || {}); };
  app.hud.unmount();
  setScreen('results');
  const ch = $('#r-chart');
  if (ch) {
    const x = ch.getContext('2d'), mx = Math.max(100, ...st.tl, ...foe.tl), n = Math.max(st.tl.length, 2) - 1;
    [[foe.tl, g.sc.teamCss[1]], [st.tl, g.sc.teamCss[0]]].forEach(([tl, c], j) => {
      x.beginPath(); tl.forEach((val, i) => x.lineTo(i / n * 556 + 2, 106 - val / mx * 100)); x.strokeStyle = c; x.lineWidth = 3; x.setLineDash(j ? [] : [8, 5]); x.stroke();
      x.lineTo(558, 108); x.lineTo(2, 108); x.globalAlpha = 0.15; x.fillStyle = c; x.fill(); x.globalAlpha = 1;
    });
  }
  again.focus({ preventScroll: true });
}
function endSession() { if (app.game) { app.game.s.leave(); app.game = null; } app.hud.unmount(); app.input.clear(); app.scene.onBoom = null; }
function toTitle() { endSession(); app.progress.menu(); attract(); refreshTitle(); setScreen('title'); }

// ------------------------------------------------------------------ title
function buildTitle() {
  const P = app.prefs;
  $('#title').innerHTML = `<div class="title-wrap scroll">
    <div class="brand"><div class="crest"></div><h1>Crownswell</h1><p class="tag">Raise the land. Command the tide. Take the crown.</p></div>
    <div class="title-grid">
      <nav class="menu" aria-label="Main menu">
        <button id="play" class="btn primary big"><span>To battle</span><small id="play-sub"></small></button>
        <button id="m-ladder" class="btn">${icon('champion')}<span>Gauntlet</span><small id="ladder-sub"></small></button>
        <button id="m-quick" class="btn">${icon('striker')}<span>Live duel</span><small>Find a rival online</small></button>
        <button id="m-private" class="btn">${icon('army')}<span>Private duel</span><small>Invite a friend</small></button>
        <div class="menu-row"><button id="m-settings" class="btn small">Settings</button><button id="m-help" class="btn small">Field guide</button></div>
        <p id="record" class="fine"></p>
      </nav>
      <div class="setup plate">
        <h2>Choose your faction</h2>
        <div class="factions" role="radiogroup" aria-label="Faction">${[...FACTIONS, { key: 'random', name: 'Random', color: '#c8d0d8' }].map((f, i) => `<button class="fac" role="radio" data-f="${i}" id="fac-${i}" style="--fc:${f.color}">${icon(f.key)}<span>${f.name}</span></button>`).join('')}</div>
        <div id="fac-info"></div>
        <div class="opts">
          <label>Rival<select id="o-enemy">${FACTIONS.map((f, i) => `<option value="${i}">${f.name}</option>`).join('')}<option value="3">Random</option></select></label>
          <label>Difficulty<select id="o-level">${LEVELS.map((l, i) => `<option value="${i}">${l.name}</option>`).join('')}</select></label>
          <label>Battlefield<select id="o-map">${MAPS.map((m, i) => `<option value="${i}">${m.name}</option>`).join('')}<option value="3">Random</option></select></label>
        </div>
        <p id="map-blurb" class="fine"></p>
      </div>
    </div></div>`;
  $('#results').innerHTML = `<div class="sheet"><div id="r-body" class="scroll"></div><div class="btns"><button id="r-again" class="btn primary">Battle again</button><button id="r-menu" class="btn">Harbour</button></div></div>`;
  $('#r-menu').onclick = toTitle;
  const click = (id, fn) => { $(id).onclick = e => { app.audio.play('click'); fn(e); }; };
  click('#play', () => solo());
  click('#m-ladder', showLadder);
  click('#m-quick', () => joinLobby({ quick: true }));
  click('#m-private', showPrivate);
  click('#m-settings', showSettings); click('#m-help', showHelp);
  for (const b of document.querySelectorAll('.fac')) b.onclick = () => { P.faction = +b.dataset.f; app.audio.play('select', { f: P.faction % 3 }); app.save(); refreshTitle(); };
  for (const k of ['enemy', 'level', 'map']) $('#o-' + k).onchange = e => { P[k] = +e.target.value; app.save(); refreshTitle(); };
  refreshTitle();
}
function refreshTitle() {
  const P = app.prefs, d = app.progress.data;
  for (const b of document.querySelectorAll('.fac')) b.setAttribute('aria-checked', String(+b.dataset.f === P.faction));
  $('#o-enemy').value = P.enemy; $('#o-level').value = P.level; $('#o-map').value = P.map;
  $('#map-blurb').textContent = MAPS[P.map]?.blurb || 'The winds decide where you fight.';
  $('#play-sub').textContent = `${FACTIONS[P.faction]?.name || 'Random'} vs ${LEVELS[P.level].name} AI`;
  $('#ladder-sub').textContent = d.ladder >= 6 ? 'Conquered' : `${d.ladder} of 6 rivals defeated`;
  $('#record').textContent = d.games ? `${d.wins} ${d.wins === 1 ? 'victory' : 'victories'} · ${d.games} ${d.games === 1 ? 'battle' : 'battles'}${d.best ? ` · best ${d.best.toLocaleString('en-US')}` : ''}` : 'First time? Press To battle and follow the objectives.';
  const info = $('#fac-info');
  if (info._f === P.faction) return; info._f = P.faction;
  const f = FACTIONS[P.faction];
  if (!f) { info.innerHTML = '<h3>Fortune’s pick</h3><p>Take whichever banner the tide brings you.</p>'; return; }
  const pic = app.portraits?.get(`u:${P.faction}:5`, '#2f8cff');
  info.style.setProperty('--fc', f.color);
  info.innerHTML = `${pic ? `<img src="${pic}" alt="${UNITS[P.faction][5].name}">` : ''}<div><h3>${f.title}</h3><p>${f.tag}</p><p><b>${f.trait}.</b> ${f.traitText}</p><p><b>${icon(f.power.key)} ${f.power.name}.</b> ${f.power.blurb}</p><p><b>${icon('champion')} ${UNITS[P.faction][5].name}.</b> ${UNITS[P.faction][5].text}</p></div>`;
}
function showLadder() {
  const n = app.progress.data.ladder;
  openPanel('The Gauntlet', `<p>Six commanders bar the way to the crown. You sail as <b>${FACTIONS[app.prefs.faction]?.name || 'a random faction'}</b>.</p><ol class="ladder">${LADDER.map((l, i) => `<li><button class="rung ${i < n ? 'done' : ''}" id="rung-${i}" ${i > n ? 'disabled' : ''} style="--fc:${FACTIONS[l.faction].color}"><span class="num">${i < n ? icon('check') : i + 1}</span><span class="who"><b>${l.name}</b><small>${l.line}</small><small>${icon(FACTIONS[l.faction].key)} ${FACTIONS[l.faction].name} · ${MAPS[l.map].name} · ${LEVELS[l.level].name}</small></span></button></li>`).join('')}</ol>`);
  LADDER.forEach((l, i) => { $('#rung-' + i).onclick = () => solo({ ladder: i }); });
}

// ------------------------------------------------------------------ pause
function buildPause() {
  $('#pause').innerHTML = `<div class="sheet narrow"><h2 id="pause-h">Paused</h2><p id="pause-p" class="fine"></p><div id="pause-doc"></div>
  <div class="col"><button id="resume" class="btn primary">Resume</button><button id="p-settings" class="btn">Settings</button><button id="p-help" class="btn">Field guide</button><button id="p-restart" class="btn">Restart battle</button><button id="p-quit" class="btn danger">Abandon battle</button></div></div>`;
  $('#resume').onclick = resume; $('#p-settings').onclick = showSettings; $('#p-help').onclick = showHelp;
  $('#p-restart').onclick = () => { const o = app.game.meta.again; endSession(); solo(o || {}); };
  $('#p-quit').onclick = () => {
    const g = app.game, b = $('#p-quit');
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = g.s.online ? 'Confirm surrender' : 'Confirm: leave battle'; return; }
    if (g.s.online && g.s.connected && !g.s.over) { g.s.send({ t: 'surrender' }); resume(); setTimeout(() => { if (app.game === g && !g.over) toTitle(); }, 3000); }
    else toTitle();
  };
}
function showPause() {
  const g = app.game, on = g.s.online, q = $('#p-quit');
  $('#pause-h').textContent = on ? 'Duel menu' : 'Paused';
  $('#pause-p').textContent = on ? 'The battle continues while this menu is open.' : 'Destroy the enemy Citadel or fill your dominion by holding spires.';
  $('#p-restart').hidden = on; delete q.dataset.sure; q.textContent = on ? 'Surrender' : 'Abandon battle';
  const docs = (s, who) => g.v.docs[s].length ? `<p><b>${who}:</b> ${g.v.docs[s].map(d => DOCTRINES[d].name).join(', ')}</p>` : '';
  $('#pause-doc').innerHTML = docs(g.me, 'Your doctrines') + docs(1 - g.me, 'Theirs');
  setScreen('pause'); $('#resume').focus({ preventScroll: true });
}
function resume() { if (app.game) setScreen('play'); }

// ------------------------------------------------------------------ lobby
const lobbyHooks = {
  lobby(v, L) {
    if (app.screen !== 'lobby') return;
    const others = v.members.filter(m => m.playerId !== app.client.playerId);
    const st = $('#l-status');
    if (v.phase === 'lobby') {
      if (L.quick) st.textContent = others.length ? `${admiral(others[0].name)} approaches!` : 'Searching the seas for a rival…';
      else { st.textContent = others.length ? `${admiral(others[0].name)} has arrived.` : v.ownerId === app.client.playerId ? 'Share this code. The duel starts when your friend joins.' : 'Joining…'; if (v.code) { $('#l-code').textContent = v.code; $('#l-share').hidden = false; } }
    } else { st.textContent = `${admiral(others[0]?.name)} accepts your challenge. Prepare for battle!`; $('#l-share').hidden = true; $('#l-alt').hidden = true; if (!app.vsSound) { app.vsSound = true; app.audio.play('horn'); } }
  },
  start(s) { app.vsSound = false; if (app.game) endSession(); startGame(s, { online: true, intro: `${FACTIONS[s.view.factions[s.me]].name} against ${s.rival}’s ${FACTIONS[s.view.factions[1 - s.me]].name}.`, tutorial: false }); },
  closed(r) {
    if (app.screen !== 'lobby') return;
    const quick = app.lastLobby?.quick;
    $('#l-status').textContent = r === 'expired' && quick ? 'No rivals are searching right now.' : explain(r);
    $('#l-spin').hidden = true; $('#l-share').hidden = true; $('#l-alt').hidden = false; $('#l-retry').hidden = !quick;
  },
  status(ok) { if (app.screen === 'lobby' && !ok && app.lobby?.room) $('#l-status').textContent = 'Reconnecting…'; },
};
function joinLobby(o) {
  closePanel(true);
  app.lastLobby = o; app.vsSound = false;
  $('#lobby').innerHTML = `<div class="sheet narrow center"><h2>${o.quick ? 'Live duel' : 'Private duel'}</h2><div id="l-spin" class="spin">${icon('tide')}</div><p id="l-status" role="status">Connecting…</p>
    <div id="l-share" hidden><output id="l-code"></output><button id="l-copy" class="btn small">Copy invite link</button></div>
    <div class="col"><div id="l-alt" class="col" ${o.quick ? '' : 'hidden'}><button id="l-retry" class="btn" hidden>Search again</button><button id="l-ai" class="btn primary">Fight the AI instead</button></div><button id="l-cancel" class="btn">Back</button></div></div>`;
  setScreen('lobby');
  $('#l-cancel').onclick = leaveLobby;
  $('#l-retry').onclick = () => joinLobby({ quick: true });
  $('#l-ai').onclick = () => { app.lobby?.leave(); solo(); };
  $('#l-copy').onclick = async () => { const u = `${location.origin}${location.pathname}?join=${$('#l-code').textContent}`; try { await navigator.clipboard.writeText(u); $('#l-copy').textContent = 'Link copied'; } catch { $('#l-copy').textContent = u; } };
  if (!app.lobby) { lobbyHooks.closed('offline'); return; }
  app.lobby.enter({ ...o, faction: app.prefs.faction, steward: app.prefs.steward });
}
function leaveLobby() { app.lobby?.leave(); if (Q.has('join')) { Q.delete('join'); history.replaceState(null, '', location.pathname); } setScreen('title'); }
function showPrivate() {
  openPanel('Private duel', `<p>A one-on-one battle refereed by the server. Each side sees only what its own troops can see.</p>
    <div class="col"><button id="pv-create" class="btn primary">Create a duel</button>
    <form id="pv-form" class="joinrow"><input id="pv-code" maxlength="8" placeholder="ENTER CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Invite code"><button id="pv-join" class="btn">Join</button></form><p id="pv-err" class="bad" role="alert"></p></div>`);
  $('#pv-create').onclick = () => joinLobby({});
  $('#pv-form').onsubmit = e => { e.preventDefault(); const c = clean($('#pv-code').value); if (c.length !== 8) { $('#pv-err').textContent = 'Codes have eight letters and numbers.'; app.audio.play('refuse'); return; } joinLobby({ code: c }); };
}

// ------------------------------------------------------------------ panels
function openPanel(title, html, wide) {
  $('#panel-title').textContent = title; $('#panel-body').innerHTML = html; $('#panel-body').scrollTop = 0;
  $('#panel').hidden = false; $('#panel .sheet').classList.toggle('wide', !!wide); app.menuOpen = true; app.panelLock = false; app.input.clear();
  $('#panel-body').scrollTop = 0;
  $('#panel-close').focus({ preventScroll: true });
}
function closePanel(force) { if ($('#panel').hidden) return; if (app.panelLock && force !== true) { app.panelLock = false; $('#panel').hidden = true; toTitle(); return; } app.panelLock = false; app.capture = null; $('#panel').hidden = true; app.menuOpen = app.screen !== 'play'; }

function showSettings() {
  const P = app.prefs;
  const range = (k, l, min = 0, max = 1, step = 0.05) => `<label class="set"><span>${l}</span><input type="range" id="set-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${P[k]}"><output>${Math.round(P[k] * 100)}%</output></label>`;
  const tog = (k, l, d = '') => `<label class="set"><span>${l}${d ? `<small>${d}</small>` : ''}</span><input type="checkbox" id="set-${k}" data-k="${k}" ${P[k] ? 'checked' : ''}></label>`;
  const sel = (k, l, opts, d = '') => `<label class="set"><span>${l}${d ? `<small>${d}</small>` : ''}</span><select id="set-${k}" data-k="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(P[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  openPanel('Settings', `
  <h3>Command</h3>
  ${sel('steward', 'Steward at battle start', [[0, 'Off'], [1, 'Economy'], [2, 'Full: builds and trains']], 'The Steward can run your base while you lead the army.')}
  ${sel('engage', 'Move orders', [['smart', 'Smart: fight on the way, disengage when pulling back'], ['always', 'Always fight on the way'], ['move', 'Classic: never stop to fight']])}
  ${tog('tutorial', 'Show opening objectives')}${tog('hints', 'Advisor tips and counter hints')}
  ${sel('speed', 'Solo game speed', [[0.6, '60%'], [0.8, '80%'], [1, '100%'], [1.25, '125%']], 'Below 100% is unranked.')}
  ${tog('assist', 'Reinforced forces (solo)', '+50% health and income. Unranked.')}
  <h3>Sound</h3>${tog('muted', 'Mute all')}${range('music', 'Music')}${range('sfx', 'Effects')}${tog('captions', 'Captions for threats')}
  <h3>Display & comfort</h3>
  ${sel('quality', 'Graphics quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}
  ${range('shake', 'Screen shake')}${range('flash', 'Hit flashes')}${range('ui', 'Interface size', 0.8, 1.3, 0.05)}
  ${sel('palette', 'Team colours', [['standard', 'Blue and red'], ['contrast', 'High contrast: gold and violet']])}
  ${sel('bars', 'Health bars', [['auto', 'When hurt or selected'], ['always', 'Always']])}
  ${tog('haptics', 'Vibration')}${tog('edgePan', 'Pan at screen edges')}${range('panSpeed', 'Camera speed', 0.5, 2, 0.1)}
  <h3>Keys</h3><p class="fine">Arrow keys always pan. Click a binding, then press a key.</p>
  <div class="keys">${Object.entries(ACTIONS).map(([a, [l]]) => `<button class="keyrow" data-a="${a}"><span>${l}</span><kbd>${keyName(keyFor(P, a))}</kbd></button>`).join('')}</div>
  <p id="key-msg" class="fine" role="status"></p><button id="keys-reset" class="btn small">Reset keys</button>`);
  const body = $('#panel-body');
  body.oninput = e => {
    const k = e.target.dataset.k; if (!k) return;
    const t = e.target; P[k] = t.type === 'checkbox' ? t.checked : typeof P[k] === 'number' ? +t.value : t.value;
    if (t.type === 'range') t.nextElementSibling.textContent = Math.round(P[k] * 100) + '%';
    if (k === 'quality') { app.scene.gfx.dyn = 1; setQuality(pickQuality()); }
    if (k === 'tutorial' && app.game) app.game.guide.on = P[k];
    app.save();
  };
  body.onchange = e => { if (e.target.dataset.k === 'sfx') app.audio.play('coin'); };
  const paint = () => { for (const b of body.querySelectorAll('.keyrow')) b.lastElementChild.textContent = keyName(keyFor(P, b.dataset.a)); };
  for (const b of body.querySelectorAll('.keyrow')) b.onclick = () => {
    b.lastElementChild.textContent = '…';
    app.capture = code => {
      app.capture = null; const a = b.dataset.a;
      if (/^(Control|Shift|Alt|Meta|OS)/.test(code) || !code) { $('#key-msg').textContent = 'Pick a letter or another single key.'; }
        else if (code !== 'Escape') {
        const clash = Object.keys(ACTIONS).find(o => o !== a && keyFor(P, o) === code);
        if (clash) { P.keys = { ...P.keys, [clash]: keyFor(P, a) }; $('#key-msg').textContent = `Swapped with “${ACTIONS[clash][0]}”.`; } else $('#key-msg').textContent = '';
        P.keys = { ...P.keys, [a]: code }; app.save();
        if (app.game) for (const [sel_, act] of [...[0, 1, 2, 3].map(i => ['#p-' + i, 'p' + i]), ...[1, 2, 3, 4, 5].map(i => ['#t-' + i, 't' + i]), ['#c-army', 'army'], ['#c-home', 'home']]) { const kb = $(sel_ + ' kbd'); if (kb) kb.textContent = keyName(keyFor(P, act)); }
      }
      paint();
    };
  };
  $('#keys-reset').onclick = () => { P.keys = {}; app.save(); paint(); };
}
function showHelp() {
  const K = a => `<kbd>${keyName(keyFor(app.prefs, a))}</kbd>`;
  openPanel('Field guide', `<div class="help">
  <h3>How to win</h3><p>Destroy the enemy <b>Citadel</b>, or hold more <b>Tide Spires</b> than your rival until your dominion reaches 100. After ${R.matchLimitSec / 60} minutes the stronger side wins. The first time a Citadel falls below ${R.windAtFrac * 100}%, its owner gains a <b>Second Wind</b>: fresh troops, a hardened Citadel and recharged powers.</p>
  <h3>Counters</h3><div class="triangle">${[1, 2, 3, 4, 5].map(r => `<div><span class="role r${r}">${icon(ROLE_ICON[r])}</span><b>${ROLE_INFO[r].role}</b><span>${ROLE_INFO[r].blurb}</span><small><i class="good">▲ ${ROLE_INFO[r].beats.length ? ROLE_INFO[r].beats.map(x => ROLE_INFO[x].role).join(', ') : r === 4 ? 'Buildings, crowds' : 'Crowds, light troops'}</i> <i class="bad">▼ ${ROLE_INFO[r].weak.map(x => ROLE_INFO[x].role).join(', ')}</i></small></div>`).join('')}</div>
  <h3>The living sea</h3><p>Sandy fords are quick shortcuts at <b>low tide</b>. At <b>high tide</b> they flood: wading troops slow to ${R.wadeSpeed * 100}% and suffer ${Math.round(R.wadeDamageTaken * 100 - 100)}% more damage. Spend aether to reshape the fight.</p>
  <ul>${POWERS[0].slice(0, 3).map(p => `<li>${icon(p.key)} <b>${p.name}.</b> ${p.blurb}</li>`).join('')}</ul>
  <h3>Economy</h3><ul>${[1, 2, 3, 5, 4].map(b => `<li>${icon(BUILDINGS[b].key)} <b>${['', 'Outpost', 'Barracks', 'Foundry', 'Tower', 'Aether well'][b]}.</b> ${BUILDINGS[b].blurb}</li>`).join('')}<li>${icon('attack')} <b>Research.</b> Arms and Plating each add 10% per level, up to three levels.</li><li>${icon('salvage')} <b>Salvage.</b> Fallen units drop gold. Whoever holds the field collects it.</li><li>${icon('star')} <b>Veterans & doctrines.</b> Survivors gain up to three ranks. Twice a battle, choose one of three doctrines.</li></ul>
  <h3>Factions</h3><ul>${FACTIONS.map((f, i) => `<li style="color:${f.color}">${icon(f.key)} <b>${f.name}.</b> <span class="plain">${f.traitText} ${f.power.name}: ${f.power.blurb} Champion: ${UNITS[i][5].name}.</span></li>`).join('')}</ul>
  <h3>Controls</h3><div class="cols"><div><h4>Mouse & keyboard</h4><dl class="ctl">
  <dt>Select</dt><dd>Click or drag. Double-click selects all of a kind. Shift adds.</dd><dt>Command</dt><dd>Right-click. Shift queues. Ctrl forces a plain move.</dd>
  <dt>Camera</dt><dd>${K('up')}${K('left')}${K('down')}${K('right')}, arrows, screen edge, middle-drag. Wheel zooms.</dd>
  <dt>Army</dt><dd>${K('army')} all · ${K('attack')} attack-move · ${K('retreat')} fall back · ${K('hold')} hold · ${K('stop')} stop</dd>
  <dt>Powers</dt><dd>${K('p0')} ${K('p1')} ${K('p2')} ${K('p3')}</dd><dt>Train</dt><dd>${[1, 2, 3, 4, 5].map(i => K('t' + i)).join(' ')} · Alt-click to auto-train</dd>
  <dt>Groups</dt><dd>Press a free number to store a group, again to recall. Ctrl+number overwrites.</dd><dt>Jump</dt><dd>${K('alert')} alert · ${K('home')} base · ${K('idle')} idle unit</dd></dl></div>
  <div><h4>Touch</h4><dl class="ctl"><dt>Select</dt><dd>Tap a unit, tap again for its kind, or hold and drag a box.</dd><dt>Command</dt><dd>Tap the ground or an enemy.</dd><dt>Camera</dt><dd>Drag with one finger, pinch to zoom.</dd><dt>Auto-train</dt><dd>Hold a unit portrait.</dd></dl></div></div></div>`, true);
}

// Read-only hooks for automated checks.
function exposeProbe() {
  window.crownProbe = {
    get screen() { return app.screen; },
    cam: () => ({ ...app.scene.cam }),
    look: (x, z) => app.game?.lookAt(x, z, true),
    at: (x, z) => app.scene.toScreen(x, Math.max(app.scene.ground(x, z), 0), z),
    units: (mine = true) => app.game ? [...app.game.v.units.values()].filter(u => (u.side === app.game.me) === mine).map(u => { const e = app.scene.ents.get(u.id); const p = app.scene.toScreen(e?.x ?? u.x, (e?.y ?? 1) + 0.8, e?.z ?? u.z); return { id: u.id, role: u.role, x: u.x, z: u.z, sx: p.x, sy: p.y, order: u.order, fl: u.fl }; }) : [],
    blds: () => app.game ? [...app.game.v.blds.values()].map(b => ({ id: b.id, type: b.type, mine: b.side === app.game.me, x: b.x, z: b.z, built: b.built })) : [],
    info: () => app.game && { me: app.game.me, t: app.game.v.t, home: app.game.map.homes[app.game.me], foe: app.game.map.homes[1 - app.game.me], spires: app.game.map.spires, loot: app.game.v.loot, roads: app.game.v.roads.length, zones: app.game.v.zones.length, offer: app.game.v.offer, doc: app.game.v.doc, winner: app.game.v.winner, site: app.game.mode?.site },
  };
}

boot();
