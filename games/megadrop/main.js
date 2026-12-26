import { View } from './view.js';
import { clamp, smooth, tiers, rider, release, timing, step, clearActions, stuntNames, multiplier, PUMP, WINDOW, LAUNCH } from './physics.js';
import { tuning } from './tuning.js';
import { leave } from './bowling.js';
import { scorecard, guidance } from './scorecard.js';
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
  helmet.hidden = mode !== 'pov' || ['impact', 'result'].includes(r.phase);
  if (!helmet.hidden) {
    const s = helmet.style;
    s.setProperty('--lean', r.lean.toFixed(3));
    s.setProperty('--bob', view.reducedMotion ? '0' : Math.sin(time * 2.55).toFixed(3));
    s.setProperty('--tuck', (r.tuck + (r.phase === 'plunge' ? .52 * smooth(r.time * 2.5) : 0)).toFixed(3));
    s.setProperty('--grab', Math.sin(r.grab * Math.PI).toFixed(3));
    s.setProperty('--raise', air ? '1' : r.phase === 'lane' ? '0' : smooth((r.s - LAUNCH + 9) / 9).toFixed(3));
    s.setProperty('--roll', (air && !view.reducedMotion ? Math.sin(r.flip * Math.PI) : 0).toFixed(3));
  }
  // Tie the peripheral lines to speed, not a high-frequency flash.
  const m = tuning.motion;
  $('lines').style.opacity = view.reducedMotion || r.slam ? 0 :
    clamp((r.v - m.speedLinesStartMps) / m.speedLinesRangeMps) * m.speedLinesOpacityRatio;
}
if (trailer) {
  window.addEventListener('resize', () => view.resize());
  const { trailer: capture } = await import('./trailer.js');
  capture(view, gear);
} else play();

function play() {
  let r, run = 0, mode = 'pov', time = 0, last = 0, debt = 0, stopped = false, paused = false;
  const sound = new Sound();
  const controls = input(press, () => sound.unlock(), () => r.phase, action => { if (r) clearActions(r, action); });
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)'), motion = $('reduceMotion');
  let reduceMotion = false;
  let live, client, me, peers = [], watch, runId, tab, receipt = '', cue = '', until = 0;
  let showRanks, lastRanks;
  const key = 'megadrop.bowling.v1';
  const records = tiers.map(() => ({ best: 0, peak: 0 }));
  try {
    const local = JSON.parse(localStorage.getItem(key));
    records.forEach((entry, i) => {
      for (const k of ['best', 'peak']) {
        const n = local?.[i]?.[k];
        if (Number.isInteger(n) && n >= 0 && n <= (k === 'best' ? 90 : 180)) entry[k] = n;
      }
    });
    sound.enabled = localStorage.getItem('megadrop.mute') !== '1';
    reduceMotion = localStorage.getItem('megadrop.reduceMotion') === '1';
  } catch { /* Memory-only records. */ }
  function syncMotion() {
    motion.disabled = systemMotion.matches || !tuning.motion.enabled;
    view.reducedMotion = motion.checked = motion.disabled || reduceMotion;
    body.classList.toggle('reduced', view.reducedMotion);
    $('lines').hidden = view.reducedMotion;
    if (r) gear(r, mode, time);
  }
  motion.onchange = () => {
    reduceMotion = motion.checked;
    try { localStorage.setItem('megadrop.reduceMotion', reduceMotion ? '1' : '0'); } catch { /* session only */ }
    syncMotion();
  };
  systemMotion.addEventListener('change', syncMotion);
  syncMotion();
  const unlocked = i => !i || records[i - 1].best >= tiers[i - 1].goal;
  const board = () => client.board(`bowl-${tiers[r.tier].height}-v1`);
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
  function standingsRows() {
    const row = (name, s) => [name, s?.frame ? s.score : 0, !s ? 'Joining' : s.frame ?
      `${tiers[s.tier].height}m · F${s.frame} · ${s.strikes}X · ${s.pins} pins` : 'Classic ramp'];
    const self = { ...r.game, tier: r.tier, frame: r.frame, pins: r.game.pins + (r.result ? 0 : r.down) };
    return [row('You', self), ...peers.map(p => row(p.name, p.latest))].sort((a, b) => b[1] - a[1]);
  }
  function updateRanks() {
    const panel = $('rampRanks');
    panel.hidden = !(showRanks ?? peers.length);
    if (panel.hidden) return;
    const ranks = standingsRows();
    const key = JSON.stringify(ranks);
    if (key === lastRanks) return;
    lastRanks = key;
    panel.replaceChildren(...ranks.map(([name, points, detail]) => {
      const row = document.createElement('div'), value = document.createElement('b');
      value.textContent = fmt(points);
      row.append(`${name} · ${detail}`, value);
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
    table(standingsRows());
    text('connection', me ? `You’re ${me.name}. Live series · F = frame · X = strikes.` : 'Solo for now. Your records stay on this device.');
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
    $('motion').hidden = id !== 'manual' && id !== 'paused';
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
  function reset(tier, game) {
    dismiss();
    controls.clear();
    r = rider(tier, ++run, 0, game);
    until = debt = last = 0; cue = '';
    if (!game) { receipt = ''; runId = null; showRanks = undefined; }
    view.reset(r);
    text('height', tiers[tier].height + ' M'); text('tierName', tiers[tier].name);
    updateRanks();
    text('statLabel', 'Best series');
    text('stat', records[tier].best); text('unit', ' PTS');
    body.classList.remove('riding');
    $('tier').disabled = $('launch').hidden = $('help').hidden = false;
    $('controls').hidden = $('pause').hidden = $('guide').hidden = true;
    hud();
  }
  function start() {
    if (r.phase !== 'lip') return;
    if (r.frame === 1 && r.ball === 1) runId = $('publish').checked && client && crypto.randomUUID ? crypto.randomUUID() : null;
    release(r);
    body.classList.add('riding');
    $('tier').disabled = $('launch').hidden = $('help').hidden = true;
    $('controls').hidden = $('pause').hidden = $('guide').hidden = false;
    text('unit', '');
    sound.hit('drop', r);
    message(r.push >= .96 ? 'Perfect push!' : r.push > .5 ? 'Clean push' : 'Off balance', .92);
    hud();
  }
  function results() {
    const { game } = r;
    modal('result', game.score === 90 ? 'Perfect game!' : 'Series complete');
    text('final', fmt(game.score) + ' PTS');
    $('recap').replaceChildren(...$('frames').cloneNode(true).children);
    const stats = [['Peak speed', `${game.peak.toFixed(1)} km/h`], ['Pins down', game.pins],
      ['Strikes / Spares', `${game.strikes} / ${game.spares}`], ['Style points', fmt(game.style)]];
    $('stats').replaceChildren(...stats.map(([name, value]) => {
      const el = document.createElement('div'), b = document.createElement('b'); b.textContent = value; el.append(b, name); return el;
    }));
    const next = tiers[r.tier + 1], cleared = game.score >= tiers[r.tier].goal;
    text('summary', [r.record ? 'New personal best!' : `Best: ${fmt(records[r.tier].best)}`,
      cleared ? next ? `${next.height} m unlocked` : 'Apex cleared!' : `${fmt(tiers[r.tier].goal)} pts to clear`, receipt].filter(Boolean).join(' · '));
    text('next', next && unlocked(r.tier + 1) ? `Next · ${next.height} m` : 'Heights');
  }
  function finish() {
    scorecard(r); updateRanks();
    if (!r.game.done) return reset(r.tier, r.game);
    const entry = records[r.tier];
    r.record = r.game.score > entry.best;
    entry.peak = Math.max(entry.peak, Math.round(r.game.peak));
    entry.best = Math.max(entry.best, r.game.score);
    try { localStorage.setItem(key, JSON.stringify(records)); } catch { /* storage denied */ }
    if (runId) {
      const current = r, id = runId;
      runId = null;
      board().submit({ runId: id, score: r.game.score, stats: {} }).then(() => 'Published', () => 'Score unconfirmed').then(status => {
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
          text('pauseInfo', `Frame ${r.frame} · Ball ${r.ball} · ${r.game.score} pts`);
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
    if (event === 'earlyPump') return message('Too early to pump', tuning.pump.earlyHintSec);
    sound.hit(event, r);
    if (event === 'pin' || event === 'strike' || event === 'spare') {
      if (event !== 'pin' || r.down === 1) view.deck.burst(r, time);
      updateRanks();
    }
    if (event === 'bail') message('Bail!', 4);
    if (event === 'boost') message(`Boost +${r.boosts}`, .67);
    if (event === 'pump') message(r.pump > .96 ? 'Perfect pump!' : 'Pumped!', .73);
    if (event === 'miss') message('Missed pump', .43);
    if (event === 'air') message('Big air', .2);
  }
  function marker(id, value) { $(id).style.setProperty('--mark', `${50 + 47 * clamp(value, -1, 1)}%`); }
  function hud() {
    body.dataset.phase = r.phase; body.dataset.camera = mode;
    body.dataset.frame = r.frame; body.dataset.ball = r.ball;
    body.dataset.gutter = r.gutter;
    scorecard(r); guidance(r);
    const kmh = r.slam ? 0 : Math.round(r.v * 3.6);
    text('speed', kmh);
    $('ticks').firstElementChild.style.width = `${Math.min(100, 5 + kmh * .55)}%`;
    if (r.phase === 'lip') {
      $('pumpMeter').hidden = true;
      return marker('pushMeter', timing(r));
    }
    text('statLabel', `${fmt(r.game.style)} style`);
    text('stat', `×${(r.result?.multiplier ?? multiplier(r)).toFixed(1)}`);
    const zone = !r.gutter && r.phase === 'plunge' && r.pump < 0 && r.s >= PUMP - WINDOW;
    $('pumpMeter').hidden = !zone;
    $('pump').classList.toggle('ready', zone);
    if (zone) marker('pumpMeter', (r.s - PUMP) / WINDOW);
    let headline = time < until ? cue : '', tip = '';
    if (r.gutter) {
      headline = 'Gutter ball'; tip = 'G · 0 pins';
    } else if (r.phase === 'impact' || r.phase === 'result') {
      const left = r.pins.filter(p => !p.down).map(p => p.id);
      const mark = r.result?.mark;
      const open = r.ball === 2 && r.game.frames[r.frame - 1][0]?.mark !== 'X';
      headline = mark === 'X' ? 'Strike!' : mark === '/' ? 'Spare!' : r.slam < .55 ? (r.pocket ? 'Pocket!' : `${r.down} down`) :
        open ? 'Open frame' : leave(left) || `${left.length} standing`;
      tip = r.result?.split ? 'Split conversion · +1×' : r.result ? `${r.down} pins · ${r.game.score} pts` : `${r.down} of ${r.pins.length} pins`;
    } else if (r.phase === 'lane') {
      headline = r.busted ? 'Bail!' : '';
      tip = r.busted ? 'Lost momentum' : r.pins.length < 10 ? 'Clear the leave' : 'Hook into the green';
    } else if (r.phase === 'air') {
      const active = Object.keys(stuntNames).filter(move => r[move]).map(move => stuntNames[move]);
      const moves = [...r.moves, ...active];
      headline = moves.length ? moves.join(' + ') : 'Flip + Trick';
      tip = r.up < 0 ? 'Land upright!' : `${r.air.toFixed(1)} m air`;
    } else if (zone) {
      headline = 'Pump!'; tip = 'Hit the yellow zone';
    } else if (r.pump >= 0) {
      const queued = [r.queue.rotation, r.queue.grab].filter(Boolean).map(request => stuntNames[request.move]);
      tip = queued.length ? `${queued.join(' + ')} queued` : 'Flip + Trick on takeoff';
    } else if (r.s < -30) tip = r.tuck > .5 ? 'Carve to load hook' : 'Hold tuck';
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
        const speed = r.phase === 'impact' ? (r.slam < .4 ? .38 : 1) :
          r.phase === 'air' ? .63 : r.phase === 'lane' ? .57 : 1;
        const seconds = (r.gutter && r.phase !== 'impact' ? 1.6 : speed) / 120;
        const previous = r.phase;
        time += seconds;
        step(r, controls.keys, seconds, effect);
        controls.consume();
        debt -= 1 / 120;
        if (previous !== 'result' && r.phase === 'result') finish();
      }
      const others = live?.sample(now, peer => view.deck.burst(peer, time, false)) || [];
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
