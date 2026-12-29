import { cot, family } from './family.js';
import { Paint, cream, glint, gold, heart, ink, star } from './paint.js';
import { room } from './room.js';
import { clamp, T } from './tuning.js';

const $ = id => document.getElementById(id);
const pink = '#ff8a90';
const mint = '#90f8e2';

function lane(p, w, h, game, t, pressed, motion, color) {
  p.clear();
  p.begin(w / 2, h / 2);
  const c = p.c, half = w / 2, r = Math.min(h * .32, w * .081);
  const { cues, level, poses, steps } = game.chart;
  const speed = half / level.leadSec;
  const ring = game.hugging ? pink : gold;
  const track = c.createLinearGradient(-half, 0, half, 0);
  ['#16163400', '#171636b0', '#171636e6', '#171636b0', '#16163400'].forEach((v, i) => track.addColorStop(i / 4, v));
  p.box(-half, -r, w, r * 2, r, track);
  c.setLineDash([3, 9]); p.line(`M${-half + 15} 0H${half - 15}`, '#b8bbeb6b', 3); c.setLineDash([]);
  if (t >= poses.hushSec) {
    const f = clamp((t - poses.hushSec) / (poses.stillSec - poses.hushSec));
    const path = new Path2D();
    path.arc(0, 0, r, -Math.PI / 2, Math.PI * (2 * f - .5));
    p.oval(0, 0, r, r, ink, '#736b98', 4);
    p.paint(path, null, game.noisy ? pink : mint, 5);
    p.stamp(star, 0, 0, r / 34, game.noisy ? '#aa93ba' : cream);
  } else {
    const push = 1 - clamp((t - game.pressAt) / T.pressSec);
    const hit = push || Math.abs(game.delta) < level.perfectSec;
    // Downbeats and quarters pass under the same ring as the playable notes.
    for (let i = game.stepIndex - game.step.tick % 4; i < steps.length; i += 4) {
      const x = (steps[i].at - t) * speed;
      if (x > half) break;
      const size = steps[i].tick === 0 ? 7 : 4;
      p.line(`M${x} ${-r + 3}v${size}M${x} ${r - 3}v${-size}`, '#d4dcff9e', 2);
    }
    p.glow(0, 0, r * 2.1, '#ffbd5640');
    p.oval(0, 0, r, r, pressed ? '#97576a' : ink);
    if (t >= poses.hugSec - level.leadSec && t <= poses.releaseSec && game.cue?.kind !== 'tuck') {
      const left = Math.max(0, (poses.hugSec - t) * speed), right = Math.min(half, (poses.releaseSec - t) * speed);
      p.box(left, -6, right - left, 12, 6, game.hugging ? pink : '#a76482');
      p.box(left, -3, right - left, 4, 2, '#ffcbc1');
    }
    for (let i = game.next; i < cues.length; i++) {
      const { at, kind } = cues[i];
      const x = (at - t) * speed;
      if (x > half + r || kind === 'quiet') break;
      const isHeart = kind === 'hug' || kind === 'release';
      const gap = Math.min((cues[i + 1]?.at ?? Infinity) - at, at - (cues[i - 1]?.at ?? -Infinity));
      const size = Math.min(r, gap * speed * .55);
      c.globalAlpha = clamp((half + r - x) / (2 * r));
      p.stamp(isHeart ? heart : star, x, 0, size / 27, isHeart ? pink : gold, 0, ink, 3);
      p.oval(x - size * .26, -size * .25, 2, 2, cream);
      c.globalAlpha = 1;
    }
    if (motion && game.delta > 0 && game.delta < T.approachSec && game.cue.kind !== 'quiet') {
      const approach = r * (1 + .58 * game.delta / T.approachSec);
      p.oval(0, 0, approach, approach, null, '#fff1c896', 2);
    }
    const radius = r * (1 - motion * push * .12);
    p.oval(0, 0, radius, radius, null, hit ? cream : ring, pressed || hit ? 5 : 3.5);
    p.oval(0, 0, radius + 5, radius + 5, null, hit ? color : '#ffefca55', 1.5);
    for (const sign of [-1, 1]) p.stamp(glint, 0, sign * (radius + 10), .34, cream);
  }
  p.end();
}

export class View {
  constructor() {
    this.bg = new Paint($('room'));
    this.art = new Paint($('scene'));
    this.track = new Paint($('lane'));
    this.dpr = Math.min(devicePixelRatio, T.maxDpr);
    this.elapsed = this.frames = 0;
    this.reset();
  }
  reset() {
    this.color = gold;
    this.sparkAt = this.messageAt = this.lightAt = -Infinity;
    this.particles = [];
    $('feedback').textContent = '';
  }
  resize() {
    this.lastPose = -Infinity;
    const { width: w, height: h } = $('game').getBoundingClientRect();
    const safe = $('safe').getBoundingClientRect();
    const playing = !$('hud').hidden;
    const compact = safe.height < 550 && safe.width > safe.height;
    const cover = !$('title').hidden;
    const bottom = (playing ? $('prompt') : document.querySelector(cover ? '#title .menu' : '#result .menu')).getBoundingClientRect().top;
    const top = playing ? safe.top + (compact ? .17 : .22) * safe.height :
      cover ? $('title').querySelector('h1').getBoundingClientRect().bottom : document.querySelector('.report').getBoundingClientRect().bottom + 8;
    const beside = compact && !playing && !cover;
    const artTop = beside ? safe.top + safe.height * .17 : top;
    const scale = Math.max(.1, Math.min(safe.width * (beside ? .47 : 1) / 820, (bottom - artTop) / 580));
    const y = (artTop + bottom) / 2 + scale * 4;
    const x = safe.left + safe.width * (beside ? .74 : .5);
    this.bg.size(w, h, x, y, scale);
    room(this.bg, w / scale, h / scale);
    cot(this.bg);
    // Only repaint the family and its halo, not a whole Retina display.
    const left = Math.max(0, x - 490 * scale), topEdge = Math.max(0, y - 526 * scale);
    const width = Math.min(w, x + 490 * scale) - left;
    const height = Math.min(h, y + 304 * scale) - topEdge;
    Object.assign($('scene').style, { left: `${left}px`, top: `${topEdge}px`, width: `${width}px`, height: `${height}px` });
    this.bounds = [width, height, x - left, y - topEdge, scale];
    this.art.size(...this.bounds, this.dpr);
    if (playing) {
      const rect = $('lane').getBoundingClientRect();
      this.laneW = rect.width; this.laneH = rect.height;
      this.track.size(rect.width, rect.height);
    }
  }
  budget(dt) {
    if (!dt || this.lightweight) return;
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < T.measureSec) return;
    if (this.elapsed / this.frames > T.frameBudgetSec * T.overBudgetRatio) {
      if (this.dpr <= T.dprFloor) this.lightweight = true;
      else {
        this.dpr = Math.max(T.dprFloor, this.dpr * T.dprCutRatio);
        this.art.size(...this.bounds, this.dpr);
      }
    }
    this.elapsed = this.frames = 0;
  }
  event(game, prefs, kind, grade) {
    if (kind === 'press') return;
    const success = grade && grade !== 'miss';
    const love = kind === 'hug' || kind === 'release' || kind === 'reach';
    let message = { wait: 'A little early…', letgo: 'Hold a little longer', shh: 'Shhh…', reach: 'Big squeeze!' }[kind];
    if (grade) {
      const timing = game.earlyHit ? 'Early' : 'Late';
      message = { perfect: 'Perfect!', great: `Great · ${timing}`, good: `Good · ${timing}`, shared: 'Shared star!', miss: 'Miss' }[grade];
      if (success && love) message = `${kind === 'hug' ? 'Big squeeze' : 'Mwah'} · ${message}`;
      if (kind === 'quiet') message = game.noisy ? 'Miss · Shhh…' : 'Asleep!';
    }
    this.color = grade === 'shared' || grade === 'great' ? mint : love || grade === 'miss' ? pink : grade === 'perfect' ? gold : cream;
    this.messageAt = game.t;
    $('feedback').textContent = message;
    $('feedback').style.color = this.color;
    if ((!success && kind !== 'reach') || prefs.reduced) return;
    this.sparkAt = game.t;
    if (game.t - this.lightAt > T.minFlashSec) this.lightAt = game.t;
    this.love = love;
    this.particles = Array.from({ length: love ? 12 : 7 }, (_, i) => ({
      dx: (Math.random() - .5) * (love ? 330 : 180), dy: -45 - Math.random() * (love ? 150 : 89),
      size: .22 + Math.random() * .61, shape: i % 2 ? glint : love ? heart : star,
    }));
  }
  draw(game, prefs, clock, screen, pressed) {
    const p = this.art, title = screen === 'title', motion = prefs.reduced ? 0 : 1;
    const t = game.t, poses = game.chart.poses;
    if (screen === 'play' || screen === 'paused') {
      if (t - this.messageAt >= T.feedbackSec && $('feedback').textContent) $('feedback').textContent = '';
      lane(this.track, this.laneW, this.laneH, game, t, pressed, motion, this.color);
      // If compositing both layers still misses budget at minimum DPR,
      // thin only ambient poses. Keep the lane and new input at full rate.
      if (this.lightweight && clock - this.lastPose < T.ambientIntervalSec &&
          t - Math.max(game.pressAt, this.messageAt) > T.pressSec) return;
    }
    this.lastPose = clock;
    const impact = 1 - clamp((t - this.sparkAt) / T.popSec);
    const offset = Math.sin(impact * 10) * impact ** 2 * prefs.shake * motion * T.shakePx;
    p.clear();
    p.begin(0, offset);
    // Drifting dust in the moonlight.
    for (let i = 0; i < 26; i++) {
      const phase = clock * motion * .6 + i * 1.7;
      const x = 900 * ((i * .39) % 1 - .5) + 18 * Math.sin(phase);
      const y = 696 * ((i * .23) % 1 - .63) + 16 * Math.cos(phase);
      p.stamp(i % 4 ? glint : star, x, y, .24 + Math.sin(phase) * .13, i % 3 ? '#ffeebc9c' : '#bce0ff99', i);
    }
    const warmth = title ? .91 : game.hug;
    if (warmth > .01) {
      p.c.globalAlpha = warmth;
      p.glow(9, -111, 414, '#ff976eca');
      p.c.globalAlpha = 1;
    }
    const pos = family(p, game, clock, motion, title);
    if (warmth > .12) {
      p.c.globalAlpha = warmth;
      const sway = motion * Math.sin(clock * Math.PI * 2 / T.swaySec);
      for (const [x, y, s, rot] of [[-108,-235,.89,-.32],[-169,-172,.54,-.48],[234,-208,.65,.36]]) {
        p.stamp(heart, x, y + sway * 7, s, pink, rot, ink, 4);
        p.oval(x - 8 * s, y - 6 * s + sway * 7, s * 3, s * 3, cream);
      }
      p.c.globalAlpha = 1;
    }
    if (!title && (t < poses.stirSec || (t > poses.hushSec && t < poses.peekSec))) {
      for (let i = 0; i < 3; i++) {
        const f = (clock * motion / T.breathSec + (i + .5) / 3) % 1;
        p.c.globalAlpha = Math.sin(Math.PI * f) * .85;
        p.begin(pos.x - 14 - Math.sin(f * 5) * 15, pos.y - 110 - f * 100, -.16, .5 + f * .6);
        p.line('M-10 -12H10L-10 10H12', cream, 5); p.end();
      }
      p.c.globalAlpha = 1;
    }
    if (!title && (t >= poses.peekSec || (t > poses.turnSec && t < poses.hugSec && !warmth))) {
      p.begin(pos.x - 38, pos.y - 136, -.1);
      p.box(-57, -35, 114, 66, 28, cream, ink, 5);
      p.path('M8 27l20 26 4 -26', cream);
      p.c.fillStyle = ink; p.c.font = 'bold 33px Barlow, sans-serif'; p.c.textAlign = 'center'; p.c.fillText('Dad?', 0, 9);
      p.end();
    }
    const x = this.love ? 0 : pos.handX, y = this.love ? -138 : pos.handY;
    const f = clamp((t - this.sparkAt) / (this.love ? T.heartSec : T.sparkleSec));
    if (motion && t - this.lightAt < T.glowSec && prefs.flash) {
      p.c.globalAlpha = (1 - clamp((t - this.lightAt) / T.glowSec)) * prefs.flash;
      p.glow(x, y, 128, '#ffdf93b9'); p.c.globalAlpha = 1;
    }
    if (motion && f < 1) for (const b of this.particles) {
      const travel = 1 - (1 - f) ** 3;
      p.stamp(b.shape, x + b.dx * travel, y + b.dy * travel, b.size * (1 - f * f), b.shape === glint ? cream : this.color, f * b.dx / 170);
    }
    p.end();
  }
}
