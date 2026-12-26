import { View } from './view.js';
import { kits } from './bike.js';
import { controls } from './input.js';
import { Effects } from './audio.js';
import { chunk, sector, clamp, track, place } from './course.js';
import { racer, pacers, disarm, step, pace, distance, score, rank, ordinal, records, unsafe, comboName, comboScore, MAX_SPEED, PUMP_ZONE } from './race.js';
import { tuning } from './tuning.js';
import { encode, liveRidge, Peer } from './net.js';

const $ = id => document.getElementById(id);
function text(id, value) {
  const node = $(id), str = String(value);
  if (node.textContent !== str) node.textContent = str;
}
function optional(fn) {
  try { return fn(); } catch { /* Local riding never depends on storage or the service. */ }
}
const motionKey = 'skyspine.reduceMotion';
const blank = { bestDistance: 0, bestScore: 0, runs: 0, classic: null };

export class Race {
  constructor(storage, unavailable) {
    this.view = new View($('scene'));
    this.audio = new Effects();
    this.press = this.press.bind(this);
    this.input = controls(this.press, () => this.audio.unlock(), name => {
      if (this.r) disarm(this.r, name);
    }, tuning);
    // Apply before the first title draw, even if progress never loads.
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.motionChoice = optional(() => localStorage.getItem(motionKey));
    this.motionQuery.addEventListener('change', () => this.syncMotion());
    this.syncMotion();
    this.progress = { data: blank };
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
    window.addEventListener('pagehide', event => {
      suspend();
      // A BFCache restore reuses the same context, scene and targets.
      if (!event.persisted) {
        this.stopped = true;
        this.view.dispose();
      }
    });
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
    // The local frame loop and gesture handlers are ready before optional
    // storage, IndexedDB, guest bootstrap or the WebSocket can delay play.
    Promise.resolve(storage).then(module => this.attach(module)).catch(() => {});
  }
  attach(storage) {
    if (!storage || this.stopped || this.progress.data !== blank) return;
    this.storage = storage.storage;
    this.audio.enabled = this.storage.get('skyspine.muted') !== 'yes';
    if (!this.audio.enabled) this.audio.mute();
    this.soundIcon();
    this.progress = storage.createProgress('skyspine');
    if (this.screen !== 'title') this.progress.hold();
    this.record(this.progress.data);
    this.progress.mount({
      hosts: [$('host')], boards: { 'distance-v1': 'Longest descent', 'score-v2': 'Endless score' },
      describe: storage.formats.skyspine.describe,
      formatScore: (n, id) => id === 'distance-v1' ? distance(n) : `${n.toLocaleString()} pts`,
      apply: data => this.record(data),
      ready: (client, panel) => {
        this.panel = panel;
        this.live = liveRidge(client, members => this.receive(members), () => this.clearPeers());
        if (this.screen === 'play') this.live.play();
      },
    });
  }
  record(data) {
    $('record').hidden = !data.bestDistance;
    text('best', distance(data.bestDistance || 0));
  }
  syncMotion() {
    const reduced = this.motionChoice == null ? this.motionQuery.matches || tuning.steadyCameraEnabled : this.motionChoice === 'yes';
    this.view.steady = reduced;
    document.body.dataset.motion = reduced ? 'reduced' : 'full';
    for (const id of ['motion', 'pauseMotion']) $(id).setAttribute('aria-pressed', String(reduced));
    if (this.screen !== 'play') this.last = 0;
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
    optional(() => this.live?.leave());
  }
  start() {
    this.run++;
    this.split = this.milestone = 0;
    this.personalBest = this.progress.data.bestDistance || 0;
    this.r = racer();
    this.bots = pacers();
    this.accumulator = 0;
    this.lastSent = -1000;
    this.view.start();
    optional(() => this.progress.hold?.());
    this.scoreReceipt = optional(() => this.panel?.begin('score-v2'));
    this.distanceReceipt = optional(() => this.panel?.begin('distance-v1'));
    this.resume();
  }
  resume() {
    this.show('play');
    this.audio.unlock();
    this.hud(this.field(performance.now()));
    if (document.hidden) return this.press('pause');
    optional(() => this.live?.play());
  }
  checkpoint(ended) {
    const save = records(this.progress.data, this.r, ended);
    this.record(save);
    if (!this.progress.checkpoint) this.progress.data = save;
    else optional(() => this.progress.checkpoint(save));
    return save;
  }
  finish() {
    if (this.screen !== 'paused') return;
    const r = this.r, value = score(r), metres = Math.floor(r.s);
    this.show('result');
    const save = this.checkpoint(true);
    this.audio.hit('finish');
    text('place', `${r.jumps} jumps · ${distance(this.drop())} drop`);
    text('total', distance(metres));
    text('points', value.toLocaleString());
    text('peakSpeed', Math.round(r.peak * 3.6));
    text('air', `${r.airtime.toFixed(1)}s`);
    text('falls', r.falls);
    text('resultBest', metres > this.personalBest ? 'New longest descent' : `Best ${distance(save.bestDistance)}`);
    // Only an explicit End run can consume the opt-in captured on Play.
    if (metres) {
      optional(() => this.distanceReceipt?.(metres));
      optional(() => this.scoreReceipt?.(value));
    }
    this.distanceReceipt = this.scoreReceipt = null;
  }
  drop() { return Math.max(0, -place(this.r.s, this.r.x, this.r.air).y); }
  press(id) {
    if (id === 'closeHelp') return $('guide').close();
    if (id === 'motion' || id === 'pauseMotion') {
      this.motionChoice = this.view.steady ? 'no' : 'yes';
      optional(() => localStorage.setItem(motionKey, this.motionChoice));
      return this.syncMotion();
    }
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
    if (id === 'endRun') return this.finish();
    if (id === 'pause' && this.screen === 'play') {
      text('pauseStats', `${distance(this.r.s)} · ${score(this.r).toLocaleString()} pts`);
      this.show('paused');
      this.stopLive();
      this.audio.update(null);
    }
    if (id === 'resume' && this.screen === 'paused') this.resume();
    if (id === 'camera' && this.screen === 'play') this.chase = !this.chase;
  }
  hud(riders) {
    const r = this.r, c = chunk(sector(r.s)), start = this.split * 1000;
    text('rank', ordinal(rank(r, riders)));
    text('field', `/ ${1 + riders.length}`);
    text('live', this.online ? `Live · ${this.peers.size + 1} racer${this.peers.size ? 's' : ''}` : 'AI pacers');
    $('live').classList.toggle('online', !!this.online);
    const closest = riders.reduce((a, b) => (!a || (b.live && !a.live) ||
      Boolean(a.live) === Boolean(b.live) && Math.abs(b.s - r.s) < Math.abs(a.s - r.s)) ? b : a, null);
    const gap = Math.abs(closest.s - r.s);
    text('delta', gap < 0.5 ? 'Side by side' : `${distance(Math.round(gap))} ${r.s < closest.s ? 'behind' : 'ahead'}`);
    text('sector', `${String(c.id + 1).padStart(2, '0')} · ${c.name}`);
    text('meters', distance(r.s));
    $('meters').dataset.metres = Math.floor(r.s);
    $('distance').style.width = `${(r.s - start) / 10}%`;
    this.dots.forEach((dot, i) => {
      const rider = i === 0 ? r : riders[i - 1];
      dot.hidden = !rider;
      if (!rider) return;
      dot.style.left = `${clamp((rider.s - start) / 1000) * 100}%`;
      if (i) dot.style.setProperty('--dot', `#${kits[rider.color][0].toString(16).padStart(6, '0')}`);
    });
    text('speed', Math.round(r.v * 3.6));
    $('rev').firstElementChild.style.width = `${r.v / MAX_SPEED * 100}%`;
    $('hud').style.setProperty('--charge', r.charge);
    $('flip').classList.toggle('ready', !!r.air);
    $('trick').classList.toggle('ready', !!r.air);
    text('score', score(r).toLocaleString());
    text('dropMetres', distance(this.drop()));
    $('hud').dataset.camera = this.chase ? 'chase' : 'pov';
    $('lines').style.opacity = clamp((r.v - 16) * 0.078 + r.air * 0.031 + (r.bank ? r.land * 0.65 : 0));
    const count = r.combo.length || r.bankCount, risk = unsafe(r), toLip = c.lip - r.s;
    const prompt = toLip > PUMP_ZONE ? `${Math.ceil(toLip)} m` : r.tuck ? 'Release!' : 'Tap tuck!';
    const hint = r.crash ? `${r.bonus} · Resetting` :
      r.bank ? r.bonus : count ? comboName(r.combo) :
      this.milestone > r.time ? `${this.split} km · Checkpoint` :
      r.air && r.flight > 0.33 ? `${r.whip > 0.24 ? 'Whip' : r.flight > 0.8 ? 'Big air' : 'Air'} · ${r.flight.toFixed(1)}s` :
      r.flash ? r.bonus : Math.abs(r.x) > track(r.s).width * 1.27 ? 'Back to trail' :
      r.pump ? 'Pump ready' : toLip < 28 && toLip > 0 ? `${c.kind} · ${prompt}` : '';
    $('callout').classList.toggle('crash', !!r.crash);
    $('callout').classList.toggle('bank', !!r.bank);
    $('callout').classList.toggle('chain', !!count);
    $('callout').classList.toggle('risk', risk);
    $('callout').hidden = !hint;
    text('cue', hint);
    $('combo').hidden = !count;
    text('value', count ? `×${count}   +${(r.bank || comboScore(r.combo)).toLocaleString()}` : '');
    text('catch', !count ? '' : r.bank ? 'Boost' : risk ? 'Rotating' : 'Upright');
  }
  frame(now) {
    const dt = this.last ? clamp((now - this.last) / 1000, 0, tuning.maxCatchUpSec) : 0;
    if (this.screen === 'title') {
      if (!this.last || (!this.view.steady && dt > 1 / 24)) { this.last = now; this.view.title(now / 1000); }
      return;
    }
    if (this.screen !== 'play') {
      if (!this.last) { this.last = now; this.view.draw(this.r, this.field(now), this.chase, 0); }
      return;
    }
    this.last = now;
    const r = this.r, keys = this.input.keys;
    this.accumulator += dt;
    // A fractional remainder one rounding error below a whole step must
    // not delay an edge until the next render (notably at exactly 60 Hz).
    const { stepSec, clockToleranceSec } = tuning;
    while (this.accumulator + clockToleranceSec >= stepSec) {
      const prev = r.s, air = r.air, down = r.crash, flip = r.flip, trick = r.trick;
      step(r, keys, stepSec);
      keys.jump = keys.flipTap = keys.trickTap = false;
      if (!!down !== !!r.crash) this.input.clear();
      this.bots.forEach((b, i) => pace(b, i, r, stepSec));
      if (!air && r.air) this.audio.hit('jump');
      if ((!flip && r.flip) || (!trick && r.trick)) this.audio.hit('spin');
      if (r.air && ((flip && !r.flip) || (trick && !r.trick))) this.audio.hit('catch');
      if ((air && !r.air) || (!down && r.crash)) this.audio.hit('thud');
      if (air && !r.air && r.bank) this.audio.hit('bank');
      const c = chunk(sector(r.s));
      if (c.flock.length && prev < c.start + 3 && r.s >= c.start + 3) this.audio.hit('sheep');
      if (r.s >= (this.split + 1) * 1000) {
        this.split = Math.floor(r.s / 1000);
        this.milestone = r.time + 1.5;
        this.checkpoint(false);
      }
      this.accumulator -= stepSec;
    }
    const riders = this.field(now);
    this.audio.update(r);
    if (now - this.lastSent >= 100) {
      this.lastSent = now;
      optional(() => this.live?.send(encode(r, this.run)));
    }
    this.view.adapt(dt);
    this.hud(riders);
    this.view.draw(r, riders, this.chase, Math.min(dt, 0.1));
  }
}
export function init(storage, unavailable) { return new Race(storage, unavailable).press; }
