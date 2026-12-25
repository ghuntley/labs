import { View } from './view.js';
import { kits } from './bike.js';
import { controls } from './input.js';
import { Effects } from './audio.js';
import { LENGTH, SECTORS, KICKER, sector, clamp, track } from './course.js';
import { racer, pacers, step, pace, clock, score, rank, ordinal } from './race.js';
import { encode, liveRidge, Peer } from './net.js';

const $ = id => document.getElementById(id);
function text(id, value) {
  const node = $(id), str = String(value);
  if (node.textContent !== str) node.textContent = str;
}
function optional(fn) {
  try { return fn(); } catch { /* Local riding never depends on storage or the service. */ }
}
const TICK = 1 / 120;
const deadline = 600000; // Highest integer wins: invert elapsed milliseconds for the time board.
const blank = { bestMs: 0, bestScore: 0, runs: 0 };

export class Race {
  constructor(storage, unavailable) {
    this.view = new View($('scene'));
    this.audio = new Effects();
    this.press = this.press.bind(this);
    this.input = controls(this.press, () => this.audio.unlock());
    this.progress = optional(() => storage?.createProgress('skyspine')) || { data: blank };
    this.storage = storage?.storage;
    this.audio.enabled = this.storage?.get('skyspine.muted') !== 'yes';
    this.soundIcon();
    this.peers = new Map();
    this.chase = false;
    this.run = 0;
    this.stopped = false;
    this.last = 0;
    this.dots = Array.from({ length: 8 }, (_, i) => {
      const b = document.createElement('b');
      if (!i) b.className = 'you';
      $('dots').append(b);
      return b;
    });
    this.show('title');
    this.record(this.progress.data);
    this.view.title(0);
    $('scene').dataset.engine = 'webgl2';
    const suspend = () => {
      this.press('pause');
      this.stopLive();
      this.last = 0;
    };
    const fail = err => {
      if (this.stopped) return;
      this.stopped = true;
      suspend();
      unavailable(err);
    };
    // Register before the SDK's pagehide listener to free seats on BFCache.
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', () => { this.last = 0; });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) suspend();
      else this.last = 0;
    });
    $('scene').addEventListener('webglcontextlost', () => fail(Error('WebGL context lost')));
    window.addEventListener('resize', () => { this.view.resize(); this.last = 0; });
    const frame = now => {
      if (this.stopped) return;
      try {
        if (!document.hidden) this.frame(now);
        requestAnimationFrame(frame);
      } catch (err) { fail(err); }
    };
    requestAnimationFrame(frame);
    optional(() => this.progress.mount({
      hosts: [$('host')], boards: { 'time-v1': 'Fastest descent', 'score-v1': 'Run score' },
      describe: storage.formats.skyspine.describe,
      formatScore: (n, id) => id === 'time-v1' ? clock(deadline - n) : `${n.toLocaleString()} pts`,
      apply: data => this.record(data),
      ready: (client, panel) => {
        this.panel = panel;
        this.live = liveRidge(client, members => this.receive(members), () => this.clearPeers());
        if (this.screen === 'play') this.live.play();
      },
    }));
  }
  record(data) {
    $('record').hidden = !data.bestMs;
    text('best', clock(data.bestMs));
  }
  soundIcon() {
    $('sound').setAttribute('aria-pressed', String(this.audio.enabled));
    $('sound').querySelector('use').setAttribute('href', this.audio.enabled ? '#audio' : '#muted');
  }
  show(screen) {
    this.screen = document.body.dataset.screen = screen;
    for (const id of ['title', 'hud', 'paused', 'result']) $(id).hidden = id !== (screen === 'play' ? 'hud' : screen);
    this.input.clear();
    this.last = 0;
    $('notice').hidden = true;
  }
  clearPeers() {
    this.online = false;
    this.peers.clear();
  }
  receive(members) {
    if (this.screen !== 'play') return;
    this.online = true;
    const now = performance.now();
    for (const seat of this.peers.keys()) if (!members.some(m => m.seatId === seat)) this.peers.delete(seat);
    for (const m of members) {
      if (!this.peers.has(m.seatId)) {
        const used = [...this.peers.values()].map(p => p.color);
        const color = [0, 2, 3, 4, 5, 6, 7].find(c => !used.includes(c));
        this.peers.set(m.seatId, new Peer(m.name, color));
      }
      this.peers.get(m.seatId).push(m, now);
    }
  }
  field(now) {
    const riders = [];
    for (const peer of this.peers.values()) {
      const r = peer.sample(now);
      if (r) riders.push(r);
    }
    // Pacers keep running off camera, so transport loss never resets the pack.
    for (const bot of this.bots) {
      if (riders.length >= 3) break;
      if (!riders.some(o => o.color === bot.color)) riders.push(bot);
    }
    return riders;
  }
  stopLive() {
    clearTimeout(this.leaveTimer);
    optional(() => this.live?.leave());
  }
  start() {
    clearTimeout(this.leaveTimer);
    this.run++;
    this.r = racer();
    this.bots = pacers();
    this.accumulator = 0;
    this.lastSent = -1000;
    this.view.start();
    optional(() => this.progress.hold?.());
    this.timeReceipt = optional(() => this.panel?.begin('time-v1'));
    this.scoreReceipt = optional(() => this.panel?.begin('score-v1'));
    this.resume();
  }
  resume() {
    this.show('play');
    this.audio.unlock();
    this.hud(this.field(performance.now()));
    if (document.hidden) return this.press('pause');
    optional(() => this.live?.play());
  }
  finish(riders) {
    if (this.screen !== 'play') return;
    const r = this.r, value = score(r), old = this.progress.data;
    const elapsed = Math.round(r.time * 1000), quicker = !old.bestMs || elapsed < old.bestMs;
    const bestMs = quicker && elapsed <= deadline ? elapsed : old.bestMs;
    const save = { bestMs, bestScore: Math.max(value, old.bestScore), runs: Math.min(1000000, old.runs + 1) };
    this.show('result');
    this.audio.update(null);
    this.audio.hit('finish');
    text('place', `${ordinal(rank(r, riders))} of ${riders.length + 1} · Finish`);
    text('total', clock(elapsed));
    text('points', value.toLocaleString());
    text('peakSpeed', Math.round(r.peak * 3.6));
    text('air', `${r.airtime.toFixed(1)}s`);
    text('falls', r.falls);
    text('resultBest', bestMs === elapsed && quicker ? 'New personal best' : bestMs ? `Best ${clock(bestMs)}` : 'Descent complete');
    this.record(save);
    if (!this.progress.checkpoint) this.progress.data = save;
    optional(() => this.live?.send(encode(r, this.run)));
    this.leaveTimer = setTimeout(() => this.stopLive(), 1800);
    optional(() => this.progress.checkpoint?.(save));
    if (elapsed <= deadline) optional(() => this.timeReceipt?.(deadline - elapsed));
    optional(() => this.scoreReceipt?.(value));
    this.timeReceipt = this.scoreReceipt = null;
  }
  press(id) {
    if (id === 'closeHelp') return $('guide').close();
    if (document.querySelector('dialog[open]')) return;
    if (id === 'ranking' || id === 'boards') {
      if ($('labs-open')) return $('labs-open').click();
      text('notice', 'Records offline · local riding available');
      $('notice').hidden = false;
      setTimeout(() => { $('notice').hidden = true; }, 2400);
      return;
    }
    if (id === 'sound') {
      if (this.audio.enabled) this.audio.mute();
      else { this.audio.enabled = true; this.audio.unlock(); }
      this.storage?.set('skyspine.muted', this.audio.enabled ? 'no' : 'yes');
      this.soundIcon();
    }
    if (id === 'help') return $('guide').showModal();
    if (id === 'play' || id === 'again' || id === 'restart') return this.start();
    if (id === 'home' || id === 'quit') {
      this.stopLive();
      this.show('title');
      this.chase = false;
      this.view.start();
      optional(() => this.progress.menu?.());
    }
    if (id === 'pause' && this.screen === 'play') {
      this.show('paused');
      this.stopLive();
      this.audio.update(null);
    }
    if (id === 'resume' && this.screen === 'paused') this.resume();
    if (id === 'camera' && this.screen === 'play') this.chase = !this.chase;
  }
  hud(riders) {
    const r = this.r, sectorId = sector(r.s);
    text('rank', ordinal(rank(r, riders)));
    text('field', `/ ${1 + riders.length}`);
    text('live', this.online ? `Live · ${this.peers.size + 1} racer${this.peers.size ? 's' : ''}` : 'AI pacers');
    $('live').classList.toggle('online', !!this.online);
    const closest = riders.reduce((a, b) => (!a || (b.live && !a.live) ||
      Boolean(a.live) === Boolean(b.live) && Math.abs(b.s - r.s) < Math.abs(a.s - r.s)) ? b : a, null);
    const gap = Math.abs(closest.s - r.s);
    text('delta', gap < 0.5 ? 'Side by side' : `${Math.round(gap)} m ${r.s < closest.s ? 'behind' : 'ahead'}`);
    text('sector', SECTORS[sectorId][1]);
    text('meters', `${Math.ceil(LENGTH - r.s)} m`);
    $('distance').style.width = `${100 * r.s / LENGTH}%`;
    this.dots.forEach((dot, i) => {
      const rider = i === 0 ? r : riders[i - 1];
      dot.hidden = !rider;
      if (!rider) return;
      dot.style.left = `${clamp(rider.s / LENGTH) * 100}%`;
      if (i) dot.style.setProperty('--dot', `#${kits[rider.color][0].toString(16).padStart(6, '0')}`);
    });
    text('speed', Math.round(r.v * 3.6));
    $('rev').firstElementChild.style.width = `${r.v / 30 * 100}%`;
    text('time', clock(r.time * 1000));
    $('hud').dataset.camera = this.chase ? 'chase' : 'pov';
    $('lines').style.opacity = clamp((r.v - 19) * 0.048);
    const hint = r.crash ? `${r.bonus} · Resetting` : r.air && r.flight > 0.33 ?
      `${r.whip > 0.24 ? 'Whip' : 'Air'} · ${r.flight.toFixed(1)}s` : r.flash ? r.bonus :
      r.drift ? 'Drift' : Math.abs(r.x) > track(r.s).width * 1.27 ? 'Back to trail' :
      r.s > KICKER - 25 && r.s < KICKER ? 'Hop at the lip' : '';
    $('callout').classList.toggle('crash', !!r.crash);
    $('callout').hidden = !hint;
    text('callout', hint);
  }
  frame(now) {
    const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.5) : 0;
    if (this.screen === 'title') {
      if (!this.last || dt > 1 / 24) { this.last = now; this.view.title(now / 1000); }
      return;
    }
    if (this.screen !== 'play') {
      if (!this.last) { this.last = now; this.view.draw(this.r, this.field(now), this.chase, 0); }
      return;
    }
    this.last = now;
    const r = this.r, keys = this.input.keys;
    this.accumulator += dt;
    while (this.accumulator >= TICK && !r.finished) {
      const prev = r.s, air = r.air, down = r.crash;
      step(r, keys, TICK);
      keys.hop = false;
      this.bots.forEach((b, i) => pace(b, i, r, TICK));
      if (!air && r.air) this.audio.hit('jump');
      if ((air && !r.air) || (!down && r.crash)) this.audio.hit('thud');
      if (prev < 865 && r.s >= 865 || prev < 913 && r.s >= 913) this.audio.hit('sheep');
      this.accumulator -= TICK;
    }
    const riders = this.field(now);
    this.audio.update(r);
    if (now - this.lastSent >= 100 && !r.finished) {
      this.lastSent = now;
      optional(() => this.live?.send(encode(r, this.run)));
    }
    this.view.adapt(dt);
    this.view.draw(r, riders, this.chase, Math.min(dt, 0.1));
    this.hud(riders);
    if (r.finished) this.finish(riders);
  }
}
export function init(storage, unavailable) { return new Race(storage, unavailable).press; }
