import { rideControls } from './input.js';
import { tuning } from './tuning.js';
import { View } from './view.js';
import { racer, step, disarm, TICK, TOP, score, comboName, unsafe } from './race.js';
import { clamp, truckX, block, sector, LIP, RUN, OPEN, LANES } from './course.js';
import { Field } from './net.js';
import { Effects } from './audio.js';

const $ = id => document.getElementById(id);
const demo = new URLSearchParams(location.search).has('demo');
const fmt = value => value.toLocaleString('en-US');
const distance = s => s < 1000 ? `${Math.floor(s)} m` : `${(Math.floor(s) / 1000).toFixed(3)} km`;
function text(id, str) {
  if ($(id).textContent !== String(str)) $(id).textContent = str;
}
function rows(id, list) {
  $(id).replaceChildren(...list.map(([name, result]) => {
    const li = document.createElement('li'), b = document.createElement('b');
    li.textContent = name; b.textContent = result; li.append(b);
    return li;
  }));
}
export class Game {
  constructor(fail) {
    this.view = new View($('scene'));
    this.audio = new Effects();
    this.press = this.press.bind(this);
    this.run = this.best = 0;
    this.chase = false;
    try { this.best = Math.max(0, Number(localStorage.getItem('gapshift.best-v1')) || 0); } catch { /* memory only */ }
    this.input = rideControls(this.press, () => this.audio.unlock(), name => {
      if (this.r) disarm(this.r, name);
    });
    this.motionSettings();
    this.show('title');
    this.view.title(0);
    $('scene').dataset.engine = 'webgl2';
    $('board').addEventListener('close', () => { this.unwatch?.(); this.unwatch = null; });
    const suspend = () => {
      if (this.screen === 'play') this.press('pause');
      this.field?.leave(); this.last = 0;
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else this.last = 0; });
    window.addEventListener('pagehide', e => {
      suspend();
      if (!e.persisted) { this.stopped = true; this.field?.client.close(); this.view.renderer.dispose(); }
    });
    window.addEventListener('pageshow', () => { this.last = 0; });
    window.addEventListener('resize', () => { this.view.resize(); this.last = 0; });
    $('scene').addEventListener('webglcontextlost', () => { this.stopped = true; suspend(); fail(Error('Lost WebGL context')); });
    const frame = now => {
      if (this.stopped) return;
      try { if (!document.hidden) this.frame(now); }
      catch (err) { this.stopped = true; suspend(); fail(err); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // Never block local riding on WebSocket, guest authentication or storage.
    if (!demo) import('/sdk/labs.js').then(({ createLabs }) => {
      if (this.stopped) return;
      this.field = new Field(createLabs({ game: 'gapshift' }));
      if (this.screen === 'play') this.field.play();
      if ($('board').open) this.watch();
    }).catch(() => {});
  }
  motionSettings() {
    const system = matchMedia('(prefers-reduced-motion: reduce)');
    const switches = [$('reduceMotion'), $('pauseMotion')];
    const key = 'gapshift.reduce-motion';
    let requested = false;
    try { requested = localStorage.getItem(key) === 'true'; } catch { /* memory only */ }
    const apply = () => {
      const forced = system.matches || !tuning.motionEffectsEnabled;
      this.view.reduced = forced || requested;
      document.body.dataset.motion = this.view.reduced ? 'reduced' : 'full';
      for (const input of switches) { input.checked = this.view.reduced; input.disabled = forced; }
      if (this.screen === 'title') this.last = 0;
    };
    for (const input of switches) input.addEventListener('change', () => {
      requested = input.checked;
      try { localStorage.setItem(key, String(requested)); } catch { /* memory only */ }
      apply();
    });
    system.addEventListener('change', apply);
    apply();
  }
  watch() {
    rows('leaders', []);
    $('publish').disabled = !this.field;
    if (!this.field) return text('boardStatus', 'Offline · Local riding available');
    text('boardStatus', 'Loading scores…');
    this.unwatch = this.field.board.watch({ period: 'all-time', limit: 8 }, view => {
      rows('leaders', view.rows.map(p => [p.name, fmt(p.score)]));
      text('boardStatus', view.rows.length ? '' : 'No scores yet. Set the first mark!');
    }, () => text('boardStatus', 'Leaderboard offline. Scores may be stale.'));
  }
  show(screen) {
    this.screen = document.body.dataset.screen = screen;
    for (const id of ['title', 'hud', 'paused', 'result']) $(id).hidden = id !== (screen === 'play' ? 'hud' : screen);
    if (screen === 'title') {
      $('record').hidden = !this.best;
      text('record', `Best · ${fmt(this.best)} pts`);
    }
    $('standings').hidden = true;
    this.input.clear(); this.last = 0;
  }
  now() { return (this.field?.client.now() ?? Date.now()) / 1000; }
  start() {
    this.clock = demo ? 0 : this.now();
    this.r = racer(this.clock); this.run++;
    this.submitId = this.field && $('publish').checked ? crypto.randomUUID?.() : null;
    this.fall = this.accumulator = 0;
    this.lastSent = this.lastBoard = -1000;
    this.resume();
  }
  resume() {
    this.show('play');
    this.audio.unlock();
    this.hud([]);
    if (!document.hidden) this.field?.play(); else this.press('pause');
  }
  finish(crash) {
    const r = this.r, total = score(r), record = total > this.best;
    this.best = Math.max(this.best, total);
    try { localStorage.setItem('gapshift.best-v1', String(this.best)); } catch { /* memory only */ }
    this.audio.update(null);
    this.field?.leave();
    const runId = this.submitId, run = this.run; this.submitId = null;
    if (runId && total) this.field.board.submit({ runId, score: total, stats: {} }).catch(() => {
      if (this.run === run && this.screen === 'result') text('best', `Best ${fmt(this.best)} · Score unconfirmed`);
    });
    this.show(crash ? 'result' : 'title');
    if (!crash) return;
    text('reason', r.reason); text('points', fmt(total)); text('distance', distance(r.s)); text('gates', r.cleared);
    text('releaseNote', r.release?.missed ? r.release.label : '');
    text('best', record ? 'New personal best' : `Best · ${fmt(this.best)} pts`);
  }
  press(id) {
    if (id === 'closeHelp') return $('guide').close();
    if (id === 'closeBoard') return $('board').close();
    if (document.querySelector('dialog[open]')) return;
    if (id === 'ranking' || id === 'boards') { $('board').showModal(); this.watch(); }
    if (id === 'help') $('guide').showModal();
    if (id === 'sound') {
      if (this.audio.enabled) this.audio.mute();
      else { this.audio.enabled = true; this.audio.unlock(); }
      $('sound').setAttribute('aria-pressed', String(this.audio.enabled));
      $('sound').querySelector('use').setAttribute('href', this.audio.enabled ? '#speaker' : '#silent');
    }
    if (['play', 'again', 'restart'].includes(id)) {
      if (id === 'play') this.chase = false;
      this.start();
    }
    if (id === 'quit' && this.screen === 'paused') this.finish(false);
    if (id === 'home') this.show('title');
    if (id === 'resume' && this.screen === 'paused') this.resume();
    if (id === 'camera' && this.screen === 'play') this.chase = !this.chase;
    if (id === 'live') { $('standings').hidden = !$('standings').hidden; this.lastBoard = -1000; }
    if (id === 'pause' && this.screen === 'play') {
      if (this.r.crash) return this.finish(true);
      text('pauseStats', `${distance(this.r.s)} · ${fmt(score(this.r))} pts`);
      this.audio.update(null); this.field?.leave(); this.show('paused');
    }
  }
  feedback(r, d) {
    const g = r.gate, left = g.x - r.x, near = Math.abs(left) < g.radius;
    const kicker = block(sector(r.s)).kicker;
    const aim = near ? 'Hold line' : left < 0 ? '← Steer left' : 'Steer right →';
    if (r.crash) return ['risk', r.reason, r.release?.missed ? r.release.label : ''];
    if (r.slow || (r.boost && r.cleared && d < 0 && d > -LIP - RUN)) return ['bank', r.tunnel ? 'Tunnel stunt' : r.launch ? 'Threaded!' : r.bonus,
      `${g.width.toFixed(2)}s window · ${r.margin.toFixed(2)}s spare${r.launch ? '' : ` · ×${r.chain}`}`];
    if (r.combo.length) return [unsafe(r) ? 'risk' : 'air', comboName(r.combo), `×${r.combo.length} · ${unsafe(r) ? 'Rotating' : 'Upright'}`];
    if (r.flight) return r.launch ? [] : ['air', 'Big air', `${r.flight.toFixed(2)}s`];
    if (r.boost && !r.tow && !r.armed) return ['bank', r.bonus,
      `×${r.chain} · +${fmt(r.bank)} pts · ${r.bonus === 'Threaded!' ? `${r.margin.toFixed(2)}s spare` : 'Boost'}`];
    if (r.armed) {
      const lip = `${Math.max(0, Math.ceil(d - LIP))} m to lip`;
      return [near && !r.release?.missed ? 'tow' : 'risk', aim, r.release ? `${r.release.label} · ${lip}` : lip];
    }
    if (r.green) return ['go', 'Green — Release!', aim];
    if (kicker && kicker - r.s > 0 && kicker - r.s < 27) return ['air', `Kicker · ${Math.ceil(kicker - r.s)} m`];
    if (d < 0 || d > 132) return [];
    if (!r.tow) return ['tow', 'Hold Tuck', matchMedia('(pointer:coarse)').matches ? 'Release on green' : 'Space · Release on green'];
    if (r.target !== null && r.error < 0) return ['risk', 'Too late', 'Missed release'];
    return ['stop', 'Red — Hold', near ? 'Release on green' : aim];
  }
  hud(peers) {
    const r = this.r, g = r.gate, d = g.s - r.s;
    const hud = $('hud');
    hud.dataset.camera = this.chase ? 'chase' : 'pov';
    hud.dataset.cleared = r.cleared;
    hud.dataset.air = String(!!r.flight);
    hud.style.setProperty('--charge', r.charge);
    $('tuck').classList.toggle('go', r.green);
    for (const id of ['flip', 'trick']) $(id).classList.toggle('ready', !!r.flight);
    text('speed', Math.round(r.v * 3.6)); text('meters', distance(r.s)); text('score', `${fmt(score(r))} pts`);
    $('meters').dataset.m = Math.floor(r.s);
    $('rev').firstElementChild.style.width = `${100 * r.v / TOP}%`;
    $('flash').style.opacity = !this.view.reduced && tuning.flashSec > 0 ? tuning.flashOpacityRatio * r.flash / tuning.flashSec : 0;
    $('wind').style.opacity = this.view.reduced ? 0 : clamp((r.v - 17) / 21 + (r.boost ? 0.38 : 0));
    const online = this.field?.online, size = online ? this.field.peers.size + 1 : 1;
    const rank = peers.filter(p => p.s > r.s).length + 1;
    text('live', online ? `Live · ${rank}/${size}` : 'Solo');
    $('live').classList.toggle('online', !!online);
    if (!$('standings').hidden && performance.now() - this.lastBoard > 180) {
      this.lastBoard = performance.now();
      rows('standings', [r, ...peers].sort((a,b) => b.s - a.s).map(p => [p.name || 'You', p === r ? distance(r.s) : `${p.s < r.s ? '−' : '+'}${distance(Math.abs(p.s - r.s))}`]));
    }
    text('crossing', `Gap ${String(g.index + 1).padStart(2, '0')} · ${Math.max(0, Math.ceil(d))} m`);
    text('window', `${g.width.toFixed(2)}s`);
    // While under tension show the two predicted contacts in release
    // seconds. After release follow the actual sides of the moving trucks.
    const track = $('track'), predict = r.tow && r.target !== null;
    const width = predict ? g.width : OPEN / g.speed;
    track.classList.toggle('open', r.green);
    for (const [i, lane] of LANES.entries()) {
      const bar = track.children[i];
      const shift = predict ? lane * g.direction * 2 * r.error : (truckX(g, this.clock, lane) - r.x) / g.speed;
      bar.style.width = `${50 * width}%`; bar.style.left = `${50 + 50 * clamp(shift, -1, 1) - 25 * width}%`;
    }
    $('align').firstElementChild.style.cssText = `left:${50 + (g.x - g.radius) * 12.5}%;width:${g.radius * 25}%`;
    $('align').lastElementChild.style.left = `${50 + r.x * 12.5}%`;
    const [kind, cue, detail] = this.feedback(r, d);
    $('callout').hidden = !kind; $('callout').dataset.kind = kind || '';
    text('cue', cue || ''); text('detail', detail || '');
  }
  tick(endSec) {
    const r = this.r, k = this.input.sample(endSec);
    const { flight, green, flip, trick, s, gate, slow } = r;
    this.clock += TICK;
    step(r, k, this.clock);
    if (r.crash) { this.input.clear(); this.audio.hit('bail'); this.fall = 0.001; return; }
    if (!green && r.green) this.audio.hit('green');
    if (!flight && r.flight) this.audio.hit('ramp');
    if (flight && !r.flight) this.audio.hit('land');
    if (!slow && r.slow) this.audio.hit('chime');
    if ((r.flip && !flip) || (r.trick && !trick)) this.audio.hit('spin');
    if ((!r.flip && flip) || (!r.trick && trick)) this.audio.hit('chime');
    if (s < gate.s - 9 && r.s >= gate.s - 9) this.audio.hit('horn');
  }
  frame(now) {
    const dt = this.last ? clamp((now - this.last) / 1000, 0, tuning.maxCatchUpSec) : 0;
    if (this.screen === 'title') {
      if (!this.last || (!this.view.reduced && dt > 1 / (this.view.soft ? 7 : 28))) {
        this.last = now; this.view.title(this.view.reduced ? 0 : now / 1000);
      }
      return;
    }
    if (this.screen !== 'play') return;
    this.last = now;
    const r = this.r;
    if (r.crash) {
      this.fall += dt;
      if (this.fall > 0.64) return this.finish(true);
    } else {
      this.accumulator += dt;
      // Backdate individual physics samples from the server's frame-end
      // clock. A slow render must not move the window or skip either lane.
      if (!demo) this.clock = this.now() - this.accumulator;
      while (this.accumulator + tuning.clockToleranceSec >= TICK && !r.crash) {
        this.accumulator -= TICK;
        this.tick(now / 1000 - this.accumulator); // input uses the local DOM clock
      }
    }
    if (now - this.lastSent >= 100) {
      this.lastSent = now; this.field?.send(r, this.run);
    }
    const peers = this.field?.sample(now) ?? [];
    this.audio.update(r.crash ? null : r, this.clock);
    this.hud(peers);
    this.view.adapt(dt);
    this.view.draw(r, peers, this.clock, this.chase, this.fall);
  }
}
export let game;
export function init(fail) { game = new Game(fail); return game.press; }
