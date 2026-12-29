import { T, TAU, clamp, teams, signs, random } from './tuning.js';
import { tile, fromId, span, columns, ink, origin } from './walk.js';
import { makeStick } from './kit.js';
import { materials, oval } from './paint.js';
import { street } from './street.js';

const $ = id => document.getElementById(id);
const length = 2 * Math.SQRT2, breadth = Math.SQRT2;
const seed = t => Math.imul(2654435761, t.row * 9 + t.col + 1) >>> 0;

function onTile(c, t, f) {
  c.save(); c.translate(t.x, t.y); c.rotate(t.dir * Math.PI / 4);
  f(); c.restore();
}
function outline(c, t, colour, width, dashed) {
  onTile(c, t, () => {
    c.strokeStyle = colour; c.lineCap = 'round'; c.lineWidth = width;
    if (dashed) c.setLineDash([.18, .14]);
    c.beginPath(); c.roundRect(-1.24, -.54, 2.48, 1.08, .09); c.stroke();
  });
}
function brick(c, mat, t, mark, move) {
  const s = seed(t);
  onTile(c, t, () => {
    const stamp = image => c.drawImage(image, -breadth, -breadth / 2, length, breadth);
    function rub(code) {
      // The contact groove chooses the grain and the direction of the rub.
      // A late join and a live stroke leave exactly the same finished texture.
      const groove = code % 9;
      c.save();
      if (groove < 4) c.scale(-1, 1);
      stamp(mat.powder(s + (Math.abs(groove - 4) << 8), ink(code)));
      c.restore();
    }
    stamp(mat.clay(s, t.dir));
    if (mark === undefined) return;
    if (move) {
      if (move.previous !== undefined) rub(move.previous);
      // A quick dry-brush edge sweeping away from the contact. Never wait
      // for this reveal to finish before accepting another stroke.
      const u = (1 - move.progress) ** 2;
      const centre = move.origin * u, radius = 1.52 - u * 1.2;
      c.save(); c.beginPath();
      for (let i = 0; i <= 20; i++) c.lineTo(centre + radius + Math.sin(i * 9) * .09, -1 + i / 10);
      for (let i = 20; i >= 0; i--) c.lineTo(centre - radius + Math.cos(i * 8) * .09, -1 + i / 10);
      c.clip();
    }
    rub(mark);
    if (move) c.restore();
  });
}

// Badges and marks live on the light overlay, not the baked rub texture.
// Their positions use the very same world transform as hit testing.
function badge(c, x, y, r, label, fill, edge, ink) {
  oval(c, x, y + 1.5, r, r, '#34202e9c');
  oval(c, x, y, r, r, fill);
  c.lineWidth = 1.8; c.strokeStyle = edge; c.stroke();
  c.fillStyle = ink; c.fillText(label, x, y);
}
function pigeon(c, x, y, size, time) {
  const hop = T.birdHopPx * Math.abs(Math.sin(time * Math.PI * T.birdHopHz));
  oval(c, x, y + size * .6, size * .73, size * .24, '#331c3885');
  c.save(); c.translate(x, y - hop); c.scale(size, size);
  c.lineWidth = .1; c.strokeStyle = '#292739'; c.lineJoin = 'round';
  c.fillStyle = '#9aa1be'; c.beginPath(); c.moveTo(-.3, .48); c.lineTo(-1, -.12);
  c.bezierCurveTo(.35, .23, -.2, -.72, .55, -.44); c.quadraticCurveTo(.93, .84, -.3, .48); c.fill(); c.stroke();
  oval(c, -.15, .12, .54, .24, '#515979', -.14);
  oval(c, .39, -.28, .3, .34, '#65bba9');
  oval(c, .39, -.58, .4, .39, '#c2c5db'); c.stroke();
  oval(c, .5, -.63, .13, .13, '#252536'); oval(c, .54, -.68, .05, .05, '#fff');
  c.fillStyle = '#ffb02e'; c.beginPath(); c.moveTo(.69, -.6); c.lineTo(1.1, -.4); c.lineTo(.72, -.35); c.fill();
  c.restore();
}

export class View {
  mat = materials();
  ctx = $('paving').getContext('2d', { alpha: false });
  fx = $('street').getContext('2d');
  moves = new Map();
  dust = [];
  tags = new Map();
  trauma = 0;
  flashAt = -Infinity;
  extraSticks = [6, 7].map(i => makeStick(i, random(i)));
  resize(competing) {
    const w = innerWidth, h = innerHeight, wide = !matchMedia('(max-aspect-ratio: 23/20)').matches;
    const heightRatio = wide ? T.wideUnitRatio : T.tallUnitRatio;
    const unit = Math.min(w * (wide ? .045 : .069), h * (competing ? heightRatio : .077));
    const rise = unit * T.foreshorten, left = (w - span * unit) / 2;
    const dpr = Math.min(devicePixelRatio, T.maxDpr, Math.sqrt(T.pixelBudget / (w * h)));
    const anchor = competing ? h * (wide ? T.wideAnchorRatio : T.tallAnchorRatio) :
      Math.min(h * .525, $('tray').getBoundingClientRect().top - rise * 2.2);
    const reuse = w === this.w && h === this.h && unit === this.unit && dpr === this.dpr;
    Object.assign(this, { w, h, wide, unit, rise, left, right: w - left, anchor, dpr });
    document.body.style.setProperty('--road', (left - (wide ? 2.26 : 1.1) * unit) + 'px');
    this.pad = Math.ceil(T.overscanRatio * h / (2 * rise));
    this.extent = h + this.pad * 2 * rise;
    for (const [c, height, ratio] of [[this.ctx, this.extent, dpr], [this.fx, h, Math.min(dpr, T.fxDpr)]]) {
      c.canvas.width = Math.round(w * ratio); c.canvas.height = Math.round(height * ratio);
      c.setTransform(c.canvas.width / w, 0, 0, c.canvas.height / height, 0, 0);
    }
    this.ctx.canvas.style.height = this.extent + 'px';
    if (!reuse) this.ground = street(this, this.mat);
    const hint = $('hint'), width = Math.min(unit * 5.1, h * .336, 350);
    hint.style.width = width + 'px';
    hint.style.left = (w / 2 - width * .08) + 'px';
    hint.style.top = (anchor - rise * 1.35) + 'px';
    this.head = null;
  }
  point(x, y, g) {
    return { x: (x - this.left) / this.unit, y: (y - this.anchor) / this.rise - g.camera * 2 };
  }
  resetPavement() {
    this.moves.clear(); this.dust.length = 0; this.trauma = 0;
    this.flashAt = -Infinity; this.head = null;
    this.victory = this.blocked = this.star = null;
  }
  impact(e, g, prefs) {
    if (e.type === 'push') {
      this.victory = { ...e, until: g.time + T.pushGlowSec };
      return;
    }
    if (prefs.reduced || (e.victim !== g.tool && e.colour !== g.tool)) return;
    if (e.victim === g.tool) { this.trauma = T.cutTrauma; this.star = null; }
    this.light(fromId(e.id), g.time, teams[e.colour][1]);
  }
  light(t, time, colour) {
    if (time - this.flashAt < T.flashGapSec) return;
    this.flashAt = time; this.flash = t; this.flashColour = colour;
  }
  refuse(t, time) { this.blocked = { t, until: time + T.blockedSec }; }
  animating(g, prefs, now) {
    return g.time >= this.victory?.until || g.time >= this.blocked?.until || (g.match?.pigeon && !prefs.reduced) ||
      ((g.match?.ward || g.match?.pigeon) && now - this.lastTimer >= T.timerStepMs);
  }
  peer(seat, name, score, point, time) {
    const old = this.tags.get(seat);
    const label = old?.label ?? document.createElement('span');
    if (!label.isConnected) $('neighbours').append(label);
    label.style.color = teams[point.colour][1];
    label.dataset.drawing = point.down;
    const caption = `${teams[point.colour][0]} · ↑${score}`;
    if (!old) { label.textContent = caption; label.setAttribute('aria-label', name); }
    const from = old && time - old.time < T.peerHoldSec ? old : point;
    this.tags.set(seat, { label, point, time, name: caption,
      x: from.x, y: from.y, x0: from.x, y0: from.y });
  }
  mark(m, time) {
    this.moves.set(m.t.id, { ...m, time, origin: origin(m.stamp ?? 4), progress: 0 });
  }
  prune(seats) {
    for (const [id, tag] of this.tags) if (!seats.has(id)) {
      tag.label.remove(); this.tags.delete(id);
    }
  }
  touch(m, g, prefs, x, y, dx, dy) {
    const { t, colour } = m, pigment = teams[colour][1];
    this.mark(m, g.time);
    if (prefs.reduced) return;
    const bearing = Math.atan2(dy, dx);
    if (m.milestone) { this.trauma = 1; this.star = t; }
    if (!g.match) this.light(t, g.time, '#fff9e0');
    for (let i = 0; i < T.dustCount * (m.advanced ? 2 : 1); i++) {
      const a = dx || dy ? bearing + (Math.random() - .5) * T.dustSpreadRad : Math.random() * TAU;
      const speed = T.dustSpeedPxSec * (.4 + Math.random());
      this.dust.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, ink: i % 3 ? pigment : '#fff6cf',
        r: T.dustRadiusPx * (.25 + Math.random()), time: g.time, life: T.dustLifeSec * (.5 + Math.random() * .6) });
    }
    if (this.dust.length > T.dustLimit) this.dust.splice(0, this.dust.length - T.dustLimit);
  }
  // Keep extra sidewalk above the viewport. Scroll the finished artwork as
  // one layer; between refills, rasterise only the bricks under the chalk.
  pavement(g, reduced, offset) {
    const { ctx, rise, unit, left, anchor, extent } = this;
    const refill = this.head === null || this.head < g.camera || this.head - g.camera > this.pad;
    // Anchor each cached strip to the same world rows on a hot join and a
    // continuous scroll, including sub-pixel sampling of the chalk grain.
    if (refill) this.head = Math.max(1, Math.ceil(g.camera / this.pad)) * this.pad;
    const scroll = (g.camera - this.head) * 2 * rise;
    ctx.canvas.style.transform = `translateY(${scroll + offset}px)`;
    this.lastCamera = g.camera;
    if (!refill && !this.moves.size) return;
    const y = anchor + this.head * 2 * rise;
    if (refill) this.ground(ctx, y - anchor, extent);
    ctx.save(); ctx.translate(left, y); ctx.scale(unit, rise);
    ctx.beginPath(); ctx.rect(0, -y / rise, span, extent / rise); ctx.clip();
    if (refill) {
      for (let row = Math.floor((y - extent) / (2 * rise)); row <= Math.ceil(y / (2 * rise)); row++) {
        for (let col = -1; col <= columns; col++) {
          const t = tile(row, col), edge = col < 0 || col === columns;
          if (edge || !this.moves.has(t.id)) brick(ctx, this.mat, t, edge ? undefined : g.stamp(t));
        }
      }
    }
    for (const [id, m] of this.moves) {
      m.progress = reduced ? 1 : (g.time - m.time) / T.revealSec;
      brick(ctx, this.mat, m.t, m.stamp, m.progress < 1 ? m : null);
      if (m.progress >= 1) this.moves.delete(id);
    }
    ctx.restore();
  }
  arena(g, prefs, y, now) {
    const { fx: c, unit: u, rise, left, right } = this, m = g.match;
    const r = clamp(u * .5, 10, 21), dark = '#282835', white = '#fff9e4', gold = '#ffe389';
    const top = y - (T.arenaRows - .5) * 2 * rise, bottom = y + rise;
    c.save();
    c.fillStyle = '#2b1d3945';
    c.fillRect(left, 0, right - left, top - rise);
    c.fillRect(left, bottom + rise, right - left, this.h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${Math.round(r * 1.25)}px Barlow, sans-serif`;
    const won = this.victory;
    if (won && g.time >= won.until) this.victory = null;
    if (this.blocked && g.time >= this.blocked.until) this.blocked = null;
    for (let i = this.victory ? -T.pushRows : 0; i < T.arenaRows; i++) {
      const row = g.front + i, cy = y - (row * 2 + .5) * rise;
      const { colour, run } = i < 0 ? { colour: won.colour, run: T.pushRows + i + 1 } : g.lines[i];
      const hue = run ? teams[colour][1] : white;
      const ward = m.ward?.row === row ? m.ward : null;
      // A continuous zig-zag links the five centres belonging to each line.
      c.beginPath(); c.moveTo(left, cy);
      for (let col = 0; col < columns; col++) {
        const t = tile(row, col); c.lineTo(left + t.x * u, y + t.y * rise);
      }
      c.lineTo(right, cy); c.lineJoin = c.lineCap = 'round';
      c.strokeStyle = run ? dark : '#592b265e'; c.lineWidth = run ? 5 : 3; c.stroke();
      if (!run) c.setLineDash([3, 6]);
      c.strokeStyle = run ? hue : '#fff8ddaa'; c.lineWidth = run ? 3 : 1.7; c.stroke(); c.setLineDash([]);
      const side = u * .68;
      if (i >= 0) badge(c, left - side, cy, r, i + 1, dark, ward ? gold : hue, hue);
      if (run) badge(c, right + side, cy, r, run, hue, dark, dark);
      for (let col = 0; col < columns; col++) {
        const t = tile(row, col), x = left + t.x * u, py = y + t.y * rise, team = g.colour(t);
        const isWard = ward && ward.colour === team;
        if (run || isWard || t.id === this.blocked?.t.id) {
          c.save(); c.translate(left, y); c.scale(u, rise);
          outline(c, t, isWard ? gold : dark, 4 / u, false);
          outline(c, t, this.blocked?.t.id === t.id ? dark : isWard ? white : hue, 2 / u, false);
          c.restore();
        }
        const find = t.id === m.engraving ? 'E' : t.id === m.mystery ? '?' : '';
        if (find) badge(c, x, py, r, find, dark, gold, gold);
        else if (team !== undefined) {
          const mark = signs[team];
          c.lineWidth = 2.4; c.strokeStyle = '#fff8e2e6'; c.strokeText(mark, x, py);
          c.fillStyle = dark; c.fillText(mark, x, py);
          if (isWard) {
            const sec = Math.max(1, Math.ceil((ward.until - now) / 1000));
            c.save(); c.font = `bold ${Math.round(r * .91)}px Barlow, sans-serif`;
            badge(c, x + u * .61, py + t.dir * rise * .61, r * .7, `E${sec}`, dark, gold, gold);
            c.restore();
          }
        } else oval(c, x, py, 2, 2, white);
        if (m.pigeon?.id === t.id) {
          pigeon(c, x, py, r * 1.25, prefs.reduced ? 0 : g.time);
          badge(c, x + r, py + r, r * .76, Math.max(1, Math.ceil((m.pigeon.at - now) / 1000)), dark, gold, gold);
        }
      }
    }
    c.restore();
    this.lastTimer = performance.now();
  }
  draw(g, prefs, dt, now = Date.now()) {
    const { w, h, anchor, unit, rise, left, fx } = this;
    const y = anchor + g.camera * 2 * rise;
    if (prefs.reduced) { this.dust.length = 0; this.trauma = 0; }
    this.trauma = Math.max(0, this.trauma - dt * T.shakeDecayPerSec);
    const kick = T.shakePx * prefs.shake * this.trauma ** 2;
    const offset = kick * Math.sin(T.shakeHz * TAU * g.time);
    this.pavement(g, prefs.reduced, offset);
    fx.clearRect(0, 0, w, h);
    if (g.match) this.arena(g, prefs, y + offset, now);
    fx.save(); fx.translate(left, y + offset); fx.scale(unit, rise);
    const intro = !g.match && !g.marks.size && !this.focus;
    $('hint').hidden = !intro;
    if (this.focus) outline(fx, this.focus, '#fff9e2', 3 / unit, false);
    else if (intro || (!g.match && g.time - g.lastFresh >= T.hintDelaySec && g.camera === g.front)) {
      outline(fx, g.next(), '#fffcdd', clamp(3 / unit, .046, .082), true);
    }
    if (!prefs.reduced && g.time - this.flashAt < T.flashSec) {
      fx.globalAlpha = prefs.flash * (g.match ? T.cutFlashAlpha : T.flashAlpha);
      onTile(fx, this.flash, () => {
        fx.fillStyle = this.flashColour; fx.fillRect(-1.33, -.61, 2.66, 1.22);
      });
      fx.globalAlpha = 1;
    }

    if (this.trauma && this.star) {
      fx.fillStyle = '#fff6ac'; fx.globalAlpha = this.trauma;
      for (let i = 0; i < 7; i++) {
        fx.save(); fx.translate(this.star.x, this.star.y); fx.rotate(i * TAU / 7);
        fx.translate(0, 1.85 - this.trauma ** 2); fx.scale(.19, .27);
        fx.beginPath(); fx.moveTo(0, -1);
        for (let j = 0; j < 4; j++) { fx.quadraticCurveTo(0, 0, 1, 0); fx.rotate(TAU / 4); }
        fx.fill(); fx.restore();
      }
    }
    fx.restore();
    if (this.dust.length) {
      this.dust = this.dust.filter(p => g.time - p.time < p.life);
      for (const p of this.dust) {
        const age = g.time - p.time, scale = 1 - age / p.life;
        const travel = (1 - Math.exp(-T.dustDragPerSec * age)) / T.dustDragPerSec;
        const px = left + p.x * unit + p.vx * travel, py = y + p.y * rise + p.vy * travel;
        fx.globalAlpha = scale;
        oval(fx, px, py, p.r * scale, p.r * scale, p.ink);
        if (age < T.puffSec) {
          fx.globalAlpha = .19 * (1 - age / T.puffSec);
          oval(fx, px, py, p.r * 4, p.r * 3, p.ink);
        }
      }
      fx.globalAlpha = 1;
    }
    const size = clamp(unit * .47, T.cursorMinPx, T.cursorMaxPx);
    for (const [id, tag] of this.tags) {
      const { label, point, time, name } = tag, age = g.time - time;
      if (age >= T.peerSec) { label.remove(); this.tags.delete(id); continue; }
      const blend = prefs.reduced ? 1 : clamp(age / T.peerBlendSec);
      tag.x = tag.x0 + (point.x - tag.x0) * blend;
      tag.y = tag.y0 + (point.y - tag.y0) * blend;
      const cx = left + tag.x * unit, cy = y + tag.y * rise;
      const text = cy < 0 ? `↑ ${name}` : cy > h ? `↓ ${name}` : name;
      if (label.textContent !== text) label.textContent = text;
      label.style.opacity = fx.globalAlpha = clamp((T.peerSec - age) / T.peerFadeSec);
      label.style.transform = `translate(${clamp(cx, 82, w - 82)}px,${clamp(cy - size * 1.4, this.wide ? 45 : h * .23, h * .72)}px) translate(-50%,-100%)`;
      if (point.down) oval(fx, cx, cy, size * .36, size * .36, teams[point.colour][1]);
      this.stick(cx, cy, point.colour, size * .86, -T.cursorAngleRad);
    }
    fx.globalAlpha = 1;
    if (this.tip) this.stick(this.tip.x, this.tip.y, g.match ? g.tool : g.choice, size, T.cursorAngleRad, !g.match);
  }
  stick(x, y, choice, size, angle, solo = false) {
    const fx = this.fx;
    const image = (!solo && this.extraSticks[choice - 6]) || $(`chalk${choice}`).firstElementChild;
    fx.save(); fx.translate(x, y); fx.rotate(angle);
    fx.drawImage(image, -size / 2, -1.65 * size, size, size * 1.82);
    fx.restore();
  }
}
