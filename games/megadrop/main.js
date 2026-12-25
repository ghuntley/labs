import { View } from './view.js';
import { clamp, smooth, tiers, rider, release, timing, step, points, PUMP, WINDOW, LAUNCH } from './physics.js';
import { input } from './input.js';
import { Sound } from './audio.js';
import { multiplayer } from './net.js';

const $ = id => document.getElementById(id);
const text = (id, value) => {
  if ($(id).textContent !== String(value)) $(id).textContent = value;
};
const fmt = n => n.toLocaleString('en-US');
const body = document.body, scene = $('scene'), sheet = $('sheet');
const trailer = body.classList.contains('trailer');
const view = new View(scene, trailer);
function gear(r, mode, time) {
  const helmet = $('gear'), air = r.phase === 'air';
  helmet.hidden = mode !== 'pov' || r.slam > .18;
  if (!helmet.hidden) {
    const s = helmet.style;
    s.setProperty('--lean', r.lean.toFixed(3));
    s.setProperty('--bob', Math.sin(time * 2.55).toFixed(3));
    s.setProperty('--tuck', (r.tuck + (r.phase === 'plunge' ? .52 * smooth(r.time * 2.5) : 0)).toFixed(3));
    s.setProperty('--grab', Math.sin(r.grab * Math.PI).toFixed(3));
    s.setProperty('--raise', air ? '1' : smooth((r.s - LAUNCH + 9) / 9).toFixed(3));
    s.setProperty('--roll', (air ? Math.sin(r.flip * Math.PI) : 0).toFixed(3));
  }
  $('lines').style.opacity = r.slam ? 0 : clamp((r.v - 16) / 45) * (.75 + .24 * Math.sin(time * 58));
  $('lines').style.transform = `scale(${1 + .065 * Math.cos(time * 38)})`;
}
if (trailer) {
  window.addEventListener('resize', () => view.resize());
  const { trailer: capture } = await import('./trailer.js');
  capture(view, gear);
} else play();

function play() {
  const sound = new Sound(), controls = input(press, () => sound.unlock(), () => r.phase);
  let r, run = 0, mode = 'pov', time = 0, last = 0, debt = 0, stopped = false, paused = false;
  let live, client, me, peers = [], watch, runId, tab, receipt = '', cue = '', until = 0;
  let showRanks, lastRanks;
  const key = 'megadrop.records.v1';
  const records = tiers.map(() => ({ best: 0, peak: 0 }));
  try {
    const local = JSON.parse(localStorage.getItem(key));
    records.forEach((entry, i) => {
      for (const k of ['best', 'peak']) {
        const n = local?.[i]?.[k];
        if (Number.isInteger(n) && n >= 0 && n <= (k === 'best' ? 100000 : 180)) entry[k] = n;
      }
    });
    sound.enabled = localStorage.getItem('megadrop.mute') !== '1';
  } catch { /* Memory-only records. */ }
  const unlocked = i => !i || records[i - 1].best >= tiers[i - 1].goal;
  const board = () => client.board(`drop-${tiers[r.tier].height}-v1`);
  const playing = () => !['lip', 'result'].includes(r.phase);
  const soundIcon = () => {
    $('sound').setAttribute('aria-pressed', sound.enabled);
    $('sound').querySelector('use').setAttribute('href', sound.enabled ? '#audio' : '#silent');
  };
  function presence(self, online) {
    me = self; peers = online;
    $('presence').classList.toggle('online', !!self);
    text('live', self ? `${online.length + 1}/8 Live` : 'Solo');
    if (tab === 'room') roomTable();
    updateRanks();
  }
  function updateRanks() {
    const panel = $('rampRanks');
    panel.hidden = !(showRanks ?? peers.length);
    if (panel.hidden) return;
    const ranks = [['You', Math.max(r.score, records[r.tier].best), r.tier], ...peers.map(p =>
      [p.name, Math.max(p.latest?.best || 0, p.latest?.score || 0), p.latest?.tier])].sort((a, b) => b[1] - a[1]);
    const key = JSON.stringify(ranks);
    if (key === lastRanks) return;
    lastRanks = key;
    panel.replaceChildren(...ranks.map(([name, points, tier]) => {
      const row = document.createElement('div'), value = document.createElement('b');
      value.textContent = fmt(points);
      row.append(`${name} · ${tiers[tier]?.height ?? '–'}m`, value);
      row.classList.toggle('own', name === 'You');
      return row;
    }));
  }
  function table(rows) {
    $('standings').replaceChildren(...rows.map(([name, score, detail], i) => {
      const row = document.createElement('div'), pts = document.createElement('strong'), info = document.createElement('small');
      pts.textContent = fmt(score); info.textContent = detail;
      row.append(`${i + 1}. ${name}`, info, pts);
      return row;
    }));
  }
  function roomTable() {
    const own = records[r.tier];
    const rows = [[me ? `${me.name} · You` : 'You', own.best, `${tiers[r.tier].height}m · ${Math.max(Math.round(r.peak), own.peak)} km/h`]];
    for (const p of peers) {
      const s = p.latest;
      rows.push([p.name, s?.best || 0, s ? `${tiers[s.tier].height}m · ${s.peak} km/h` : 'Joining']);
    }
    table(rows.sort((a, b) => b[1] - a[1]));
    text('connection', me ? 'Best scores at each rider’s current height. Up to 8 riders share the ramp.' : 'Solo for now. Your records stay on this device.');
  }
  function standings(next) {
    watch?.(); watch = null;
    tab = next;
    $('roomTab').setAttribute('aria-selected', next === 'room');
    $('topTab').setAttribute('aria-selected', next === 'top');
    if (next === 'room') return roomTable();
    table([]);
    text('connection', client ? 'Connecting…' : 'Leaderboard unavailable offline.');
    if (client) watch = board().watch({ period: 'all-time', limit: 8 }, v => {
      table(v.rows.map(row => [row.name, row.score, row.playerId === client.playerId ? 'You' : '']));
      text('connection', v.rows.length ? `Casual · ${tiers[r.tier].height} m${v.me ? ` · Your rank #${v.me.rank}` : ''}` : 'No published runs at this height yet.');
    }, () => text('connection', 'Offline · Scores may be out of date.'));
  }
  function pause() {
    if (paused) return;
    paused = true;
    controls.clear(); live?.leave(); sound.stop();
    last = debt = 0;
  }
  function modal(id, title) {
    controls.clear();
    if (playing()) pause();
    for (const section of sheet.querySelectorAll('section')) section.hidden = section.id !== id;
    text('kicker', `Mega Drop  /  ${tiers[r.tier].height} m`);
    text('heading', title);
    sheet.dataset.view = id;
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
  }
  function close() {
    if (sheet.dataset.view === 'boards' && r.phase === 'result') {
      watch?.(); watch = tab = null;
      return results();
    }
    if (r.phase === 'result') return reset(r.tier);
    dismiss();
  }
  function dismiss() {
    watch?.(); watch = tab = null;
    sheet.close(); sheet.dataset.view = '';
    if (paused && !document.hidden) {
      paused = false; last = 0; live?.play(); sound.unlock();
    }
  }
  function reset(tier) {
    dismiss();
    controls.clear();
    r = rider(tier, ++run);
    until = debt = last = 0; cue = receipt = ''; runId = null; showRanks = undefined;
    view.reset(tier);
    text('height', tiers[tier].height + ' M'); text('tierName', tiers[tier].name);
    updateRanks();
    text('statLabel', 'Best score');
    body.classList.remove('riding');
    $('tier').disabled = $('launch').hidden = $('help').hidden = false;
    $('controls').hidden = $('pause').hidden = $('guide').hidden = true;
    hud();
  }
  function start() {
    if (r.phase !== 'lip') return;
    runId = $('publish').checked && client && crypto.randomUUID ? crypto.randomUUID() : null;
    release(r);
    body.classList.add('riding');
    $('tier').disabled = $('launch').hidden = $('help').hidden = true;
    $('controls').hidden = $('pause').hidden = $('guide').hidden = false;
    text('statLabel', 'Run score');
    sound.hit('drop', r);
    message(r.push >= .96 ? 'Perfect push!' : r.push > .5 ? 'Clean push' : 'Off balance', .92);
    hud();
  }
  function results() {
    modal('result', r.bull ? 'Bullseye!' : r.boxes ? 'Wall smashed' : 'Short landing');
    text('final', fmt(r.score) + ' PTS');
    const stats = [['Peak speed', `${r.peak.toFixed(1)} km/h`], ['Air height', `${r.air.toFixed(1)} m`],
      ['Trick combo', r.busted ? 'Unfinished' : r.moves.length ? `×${r.moves.length}` : 'No tricks'], ['Boxes smashed', r.boxes]];
    $('stats').replaceChildren(...stats.map(([name, value]) => {
      const el = document.createElement('div'), b = document.createElement('b'); b.textContent = value; el.append(b, name); return el;
    }));
    const next = tiers[r.tier + 1], cleared = r.score >= tiers[r.tier].goal;
    text('summary', [r.moves.length && !r.busted ? r.moves.join(' + ') : '', r.record ? 'New personal best!' : `Best: ${fmt(records[r.tier].best)}`,
      cleared ? next ? `${next.height} m unlocked` : 'Apex cleared!' : `${fmt(tiers[r.tier].goal)} pts to clear`, receipt].filter(Boolean).join(' · '));
    text('next', next && unlocked(r.tier + 1) ? `Next · ${next.height} m` : 'Heights');
  }
  function finish() {
    const entry = records[r.tier];
    r.record = r.score > entry.best;
    entry.peak = Math.max(entry.peak, Math.round(r.peak));
    entry.best = Math.max(entry.best, r.score);
    try { localStorage.setItem(key, JSON.stringify(records)); } catch { /* storage denied */ }
    if (runId) {
      const current = r, id = runId;
      runId = null;
      board().submit({ runId: id, score: r.score, stats: {} }).then(() => 'Published', () => 'Score unconfirmed').then(status => {
        if (r !== current) return;
        receipt = status;
        if (sheet.dataset.view === 'result') results();
      });
    }
    results();
  }
  function heights() {
    modal('tiers', 'Drop height');
    $('choices').replaceChildren(...tiers.map(({ name, height, goal }, i) => {
      const button = document.createElement('button'), detail = document.createElement('small');
      button.disabled = !unlocked(i);
      detail.textContent = button.disabled ? 'Locked' : `${fmt(records[i].best)} / ${fmt(goal)}`;
      button.append(`${height} m · ${name}`, detail);
      button.onclick = () => reset(i);
      return button;
    }));
  }
  function press(id) {
    if (id !== 'sound') sound.unlock();
    switch (id) {
      case 'drop': start(); break;
      case 'presence':
        if (playing()) { showRanks = $('rampRanks').hidden; updateRanks(); }
        else { modal('boards', 'Leaderboard'); standings('room'); }
        break;
      case 'ranking': case 'boardBtn': modal('boards', 'Leaderboard'); standings('top'); break;
      case 'roomTab': case 'topTab': standings(id === 'roomTab' ? 'room' : 'top'); break;
      case 'close': case 'resume': close(); break;
      case 'camera': mode = mode === 'pov' ? 'chase' : 'pov'; break;
      case 'sound':
        sound.enabled = !sound.enabled;
        if (sound.enabled) sound.unlock(); else sound.stop();
        try { localStorage.setItem('megadrop.mute', sound.enabled ? '0' : '1'); } catch { /* session only */ }
        soundIcon(); break;
      case 'pause':
        if (playing()) {
          text('pauseInfo', `${Math.round(r.v * 3.6)} km/h · ${fmt(points(r))} pts`);
          modal('paused', 'Paused');
        } else if (r.phase === 'lip') modal('manual', 'How to play');
        break;
      case 'help': modal('manual', 'How to play'); break;
      case 'retry': case 'again': reset(r.tier); break;
      case 'tier': heights(); break;
      case 'next':
        if (r.tier < tiers.length - 1 && unlocked(r.tier + 1)) reset(r.tier + 1);
        else heights();
        break;
    }
  }
  function message(value, seconds) { cue = value; until = time + seconds; }
  function effect(event) {
    sound.hit(event, r);
    if (event === 'smash') { view.wall.burst(r, time, true); message(r.bull ? 'Bullseye!' : 'Smash!', 1.66); }
    if (event === 'bail') message('Short landing', 1.66);
    if (event === 'pump') message(r.pump > .96 ? 'Perfect pump!' : 'Pumped!', .73);
    if (event === 'miss') message('Missed pump', .43);
    if (event === 'rail') message('Rail scrape!', .52);
    if (event === 'air') message('Big air', .2);
  }
  function marker(id, value) { $(id).style.setProperty('--mark', `${50 + 47 * clamp(value, -1, 1)}%`); }
  function hud() {
    body.dataset.phase = r.phase; body.dataset.camera = mode;
    const kmh = r.slam ? 0 : Math.round(r.v * 3.6);
    text('speed', kmh);
    $('ticks').firstElementChild.style.width = `${Math.min(100, 5 + kmh * .55)}%`;
    text('score', fmt(r.phase === 'lip' ? records[r.tier].best : points(r)));
    if (r.phase === 'lip') return marker('pushMeter', timing(r));
    const zone = r.phase === 'plunge' && r.pump < 0 && r.s >= PUMP - WINDOW;
    $('pumpMeter').hidden = !zone;
    $('pump').classList.toggle('ready', zone);
    if (zone) marker('pumpMeter', (r.s - PUMP) / WINDOW);
    let headline = time < until ? cue : '', tip = '';
    if (r.slam) tip = `${r.boxes} boxes · ${fmt(r.score)} pts`;
    else if (r.phase === 'air') {
      const active = [r.flip && 'Backflip', r.spin && '360 Spin', r.grab && 'Grab'].filter(Boolean);
      const moves = [...r.moves, ...active];
      headline = moves.length ? moves.join(' + ') : 'Flip + Trick';
      tip = `${r.air.toFixed(1)} m air` + (moves.length ? ` · ×${moves.length}` : '');
    } else if (zone) {
      headline = 'Pump!'; tip = 'Hit the yellow zone';
    } else if (r.pump >= 0) tip = 'Flip + Trick on takeoff';
    else if (r.s < -30) tip = r.tuck > .5 ? 'Tucked' : 'Hold tuck';
    else tip = `Get ready to pump · ${(Math.cos(r.a) + r.v ** 2 / (25 * 9.81)).toFixed(1)} G`;
    text('callout', headline); text('tip', tip);
  }
  let sent = -Infinity;
  function frame(now) {
    if (stopped) return;
    if (!paused && !document.hidden) {
      const dt = last ? Math.min(.25, (now - last) / 1000) : 0;
      debt += dt;
      last = now;
      // Fixed simulation steps. Brief time dilation gives aerial and crash
      // inputs room to read, without weakening gravity or changing scores.
      while (debt >= 1 / 120) {
        const seconds = (r.phase === 'air' ? .63 : r.phase === 'impact' && r.slam < .38 ? .5 : 1) / 120;
        const previous = r.phase;
        time += seconds;
        step(r, controls.keys, seconds, effect);
        controls.consume();
        debt -= 1 / 120;
        if (previous !== 'result' && r.phase === 'result') finish();
      }
      const others = live?.sample(now, peer => view.wall.burst(peer, time, false)) || [];
      if (now - sent >= 100) { live?.send(r, records[r.tier]); sent = now; }
      sound.update(r);
      hud(); gear(r, mode, time);
      scene.dataset.rivals = others.length;
      view.draw(r, mode, time, others);
    }
    requestAnimationFrame(frame);
  }
  function suspend() {
    if (playing() && !sheet.open) press('pause');
    pause();
  }
  function focus() {
    last = 0;
    if (!document.hidden && !playing()) { paused = false; live?.play(); }
  }
  window.addEventListener('pagehide', e => {
    suspend();
    if (!e.persisted) { stopped = true; client?.close(); view.renderer.dispose(); }
  });
  window.addEventListener('pageshow', focus);
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : focus());
  window.addEventListener('resize', () => { view.resize(); last = 0; });
  scene.addEventListener('webglcontextlost', () => { stopped = true; pause(); $('error').hidden = false; });
  for (const b of document.querySelectorAll('button[id]')) if (!$('controls').contains(b)) b.onclick = () => press(b.id);
  sheet.addEventListener('cancel', e => { e.preventDefault(); close(); });
  reset(0); soundIcon();
  frame(performance.now());
  scene.dataset.ready = 'true'; $('drop').disabled = false;
  import('/sdk/labs.js').then(({ createLabs }) => {
    if (stopped) return;
    client = createLabs({ game: 'megadrop' });
    live = multiplayer(client, presence);
    if (!paused && !document.hidden) live.play();
    if (tab === 'top') standings('top');
  }).catch(() => presence(null, []));
}
