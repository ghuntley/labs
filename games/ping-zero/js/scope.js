import { T, TAU, clamp, delta, bearing } from './tuning.js';
import { surface, paintChart, paintLogo, line, circle, glow, ridge, flecks } from './chart.js';

const mint = '#53ffbc', cyan = '#59f6ff', amber = '#ffad3d', white = '#e3fff5';
const R = T.radiusPx, rim = R + 66;
const dial = (c, r, a, b) => { c.beginPath(); c.arc(0, 0, r, a, b); c.stroke(); };
function trace(c, coords) {
  c.beginPath();
  for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  c.stroke();
}
function clip(c) { c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip(); }

function face(c, unit, title) {
  c.save();
  const edge = c.createRadialGradient(0, 0, 0, 0, 0, rim);
  for (const [stop, value] of [[0, '#094631'], [.52, '#053425'], [.79, '#042c21'], [.86, '#031914'], [.89, '#031712'], [1, '#06231e00']]) edge.addColorStop(stop, value);
  c.fillStyle = edge; circle(c, 0, 0, rim, true);
  c.save(); clip(c);
  const tint = title ? '#45ca8c48' : '#45ca8c32';
  ridge(c, -328, -233, 233, 121, .65, tint);
  ridge(c, 308, 248, 311, 141, -.91, tint);
  ridge(c, -202, 412, 226, 132, -.12, tint);
  ridge(c, 205, -432, 284, 122, .2, tint);
  c.fillStyle = '#83ffad42'; flecks(c, -R, -R, 2 * R, 2 * R, 17800);
  c.strokeStyle = '#54e8ae16'; c.lineWidth = unit;
  for (let n = -350; n < 400; n += 50) {
    line(c, n, -R, n, R); line(c, -R, n, R, n);
  }
  c.lineWidth = Math.max(1, unit * .8);
  for (let i = 1; i <= 8; i++) {
    c.strokeStyle = i % 2 ? '#57e9ab52' : '#64ffb897';
    c.setLineDash(i % 2 ? [2, 6] : []);
    circle(c, 0, 0, 50 * i);
  }
  c.setLineDash([7, 7]); c.strokeStyle = '#67eeb543';
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 4); line(c, -R, 0, R, 0);
    if (i % 2 === 0) { c.setLineDash([]); c.strokeStyle = '#8cffc472'; }
    else { c.setLineDash([7, 7]); c.strokeStyle = '#67eeb543'; }
  }
  c.setLineDash([]);
  c.strokeStyle = '#99ffda94';
  for (let i = 0; i < 4; i++) {
    for (let n = 10; n < R; n += 10) {
      const h = n % 50 ? 2.8 : 6;
      line(c, n, -h, n, h);
    }
    c.rotate(Math.PI / 2);
  }
  c.rotate(Math.PI);
  c.fillStyle = '#9cfbd791'; c.font = `${Math.max(13, unit * 9)}px monospace`;
  if (unit < 2) for (let n = 100; n < 400; n += 100) c.fillText(n, 9, -n - 6);
  c.restore();
  c.strokeStyle = '#6fffbccc'; c.lineWidth = 1.5 * unit;
  circle(c, 0, 0, R);
  c.strokeStyle = '#62fbb875'; c.lineWidth = unit * .8;
  circle(c, 0, 0, R + 6); circle(c, 0, 0, R + 26);
  for (let i = 0; i < 360; i++) {
    const major = !(i % 10);
    c.strokeStyle = major ? '#a5ffda' : '#61edba8f';
    c.lineWidth = (major ? 1.55 : .82) * unit;
    line(c, 0, -R - 9, 0, -R - (major ? 23 : i % 5 ? 14 : 19));
    c.rotate(TAU / 360);
  }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `bold ${Math.max(16, unit * 10)}px monospace`;
  for (let n = 0; n < 360; n += 30) {
    const a = (n - 90) * Math.PI / 180;
    c.fillStyle = n % 90 ? '#85bfab' : '#c4ffe5';
    const horizontal = n === 90 || n === 270;
    const label = horizontal && unit > 2 ? `${n}` : `${n}`.padStart(3, '0');
    c.fillText(label, Math.cos(a) * 446, Math.sin(a) * 446, 38);
    c.strokeStyle = '#62bb9875'; c.lineWidth = unit * .85;
    dial(c, 436, a + .075, a + .447);
    if (!(n % 90)) {
      c.save(); c.rotate(a); c.fillStyle = mint;
      c.fill(new Path2D('M401 0 415 6V-6Z')); c.restore();
    }
  }
  c.restore();
}

function beam(c) {
  const trail = T.sweepTrailRad;
  if (c.createConicGradient) {
    const g = c.createConicGradient(-trail, 0, 0);
    for (const [n, a] of [[0, '00'], [.34, '0d'], [.72, '31'], [.94, '68'], [1, 'ac']]) g.addColorStop(n * trail / TAU, '#39ff99' + a);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, -trail, 0); c.fill();
  } else {
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(40,255,150,${.48 * (1 - i / 40) ** 2})`;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, -(i + 1) * trail / 40, -i * trail / 40); c.fill();
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = -trail * i / 25;
    c.strokeStyle = '#9affcf13'; line(c, 0, 0, R * Math.cos(a), R * Math.sin(a));
  }
  c.shadowColor = mint; c.shadowBlur = 12;
  c.strokeStyle = '#84ffb8'; c.lineWidth = 3; line(c, 0, 0, R, 0);
}

function brackets(c, x, y, r, color) {
  c.save(); c.translate(x, y); c.strokeStyle = color;
  for (let i = 0; i < 4; i++) {
    trace(c, [-r, -r * .55, -r, -r, -r * .55, -r]); c.rotate(Math.PI / 2);
  }
  c.restore();
}

// The long wake, cruciform planes and raised conning tower show the bow
// even at small sizes. Only the central pressure hull is vulnerable.
function boat(c, size, speed, time, exposed, shield) {
  c.save(); c.scale(size, size);
  const color = exposed ? amber : mint;
  glow(c, 0, 0, 48, color, .35);
  if (speed) {
    for (let i = 0; i < 30; i++) {
      const k = (i / 30 + time * .92) % 1;
      const y = Math.sin(i * 51) * (3 + 7 * k);
      c.fillStyle = `rgba(126,255,226,${(1 - k) * .85})`;
      c.fillRect(-21 - k * speed, y, 2.8, 1.3);
    }
  }
  if (shield) { c.strokeStyle = white; c.lineWidth = 1.7; circle(c, 0, 0, 25); }
  c.fillStyle = color;
  c.fill(new Path2D('M-19 0 -20-8 -16-7 -13 0 -16 7 -20 8ZM2 0 7-10 10-10 10 10 7 10Z'));
  const grad = c.createLinearGradient(0, -7, 0, 7);
  grad.addColorStop(0, white); grad.addColorStop(.46, '#95e2d2'); grad.addColorStop(1, '#31847b');
  c.fillStyle = grad; c.strokeStyle = white; c.lineWidth = 1.3;
  const hull = new Path2D('M-20-1Q-8-7 7-6Q20-6 20 0Q20 6 7 6Q-8 7-20 1Z');
  c.fill(hull); c.stroke(hull);
  c.fillStyle = '#073a34'; c.fillRect(-4,-2.5,11,5); c.fillRect(-15,-.8,8,1.6);
  c.fillStyle = white; c.fillRect(-1,-1,6,2);
  c.strokeStyle = color; c.lineWidth = 2; trace(c, [25,-5,31,0,25,5]);
  c.restore();
}
function echo(c, x, y, size, color, power, angle, lock, seat) {
  c.save(); c.translate(x, y); c.scale(size, size);
  c.globalAlpha *= power;
  glow(c, 0, 0, 33, color, .56);
  c.strokeStyle = color; c.lineWidth = 1.6;
  if (lock) brackets(c, 0, 0, 21, color);
  if (seat) { c.rotate(Math.PI / 4); c.strokeRect(-10, -10, 20, 20); c.rotate(-Math.PI / 4); }
  c.rotate(angle);
  c.globalAlpha *= .72;
  line(c, 9, 0, 19, 0);
  for (let n = 0; n < 5; n++) {
    c.fillStyle = color; circle(c, -13 - n * 7, 0, 2.3 - n * .28, true); c.globalAlpha *= .72;
  }
  c.globalAlpha = power;
  c.fillStyle = color; circle(c, 0, 0, 7, true);
  c.fillStyle = '#fff5bd'; circle(c, 0, 0, 3.3, true);
  c.restore();
}
function box(c, x, y, size, phase) {
  c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.scale(size, size);
  glow(c, 0, 0, 23 + 5 * phase, cyan, .56);
  c.strokeStyle = cyan; c.lineWidth = 2; c.strokeRect(-7, -7, 14, 14);
  c.fillStyle = '#baffff'; c.fillRect(-3, -3, 6, 6); c.restore();
}
function wreck(c, w, unit) {
  c.save(); c.translate(w.x, w.y); c.rotate(w.angle);
  c.globalAlpha *= w.opened ? .55 : 1;
  c.scale((w.half + T.wreckRadiusPx) / 45, 1);
  c.fillStyle = '#17483d'; c.lineWidth = unit; c.strokeStyle = '#82ba99';
  const keel = new Path2D('M-42-8L-28-12H-9L-6-5 -11 3 -7 11 -36 10 -44 5ZM-1-11H21L35-7 45 0 28 10 -1 12 3 2 -4-2 2-5Z');
  c.fill(keel); c.stroke(keel);
  c.strokeStyle = '#76ae8eab';
  for (let x = 5; x <= 27; x += 5) line(c, x, -7, x, 7);
  c.strokeRect(-32, -5, 14, 10); line(c, -25, -4, -25, -14);
  c.restore();
}
function vent(c, v, t) {
  glow(c, v.x, v.y, T.ventRadiusPx, '#61e5c0', .15);
  c.save(); c.strokeStyle = '#61e5c0'; c.lineWidth = 1.5;
  for (let i = 1; i <= 30; i++) {
    const k = (i * .137 + t * .29) % 1, a = 8 * i + k;
    c.globalAlpha = (1 - k) * .63;
    circle(c, v.x + Math.cos(a) * 47 * k, v.y + Math.sin(a) * 51 * k, 1 + i % 5);
  }
  c.restore();
}
function projectile(c, t, unit) {
  c.save(); c.translate(t.x, t.y); c.rotate(Math.atan2(t.vy, t.vx));
  const hot = t.own ? amber : '#ff6640';
  glow(c, 0, 0, 15 * unit, hot, .7);
  const tail = c.createLinearGradient(-66, 0, 0, 0);
  tail.addColorStop(0, hot + '00'); tail.addColorStop(1, hot);
  c.strokeStyle = tail; c.lineWidth = unit * 2.8;
  for (const side of [-1, 1]) line(c, -66, side * 5, 0, 0);
  c.fillStyle = t.own ? white : hot; c.fillRect(-10, -2 * unit, 14, 4 * unit);
  if (!t.own) { c.strokeStyle = hot; trace(c, [0, -8, 8, 0, 0, 8]); }
  c.restore();
}
function debris(c, e, unit, flash) {
  const k = clamp(e.age / T.debrisSec), heavy = e.type === 'sunk';
  const color = e.type === 'box' || e.type === 'boost' ? cyan : amber;
  c.save(); c.translate(e.x, e.y);
  if (k < 1) {
    c.globalAlpha = 1 - k;
    c.strokeStyle = color; c.lineWidth = unit * (heavy ? 2 : 1);
    if (e.type === 'launch') {
      line(c, 0, 0, 118 * Math.cos(e.angle), 118 * Math.sin(e.angle));
    } else circle(c, 0, 0, 8 + (heavy ? 83 : 47) * Math.sqrt(k));
    if (flash && e.flash && e.age * 1000 < T.flashMs) glow(c, 0, 0, heavy ? 61 : 33, white, flash);
    c.fillStyle = color;
    for (let i = 0; i < T.debrisCount * (heavy ? 1 : .6); i++) {
      const a = e.angle + Math.sin(i * 13) * (heavy ? 3.2 : 1.36);
      const r = (1 - (1 - k) ** 3) * (18 + i * 4);
      c.fillRect(Math.cos(a) * r, Math.sin(a) * r, 4 * unit * (1 - k), 2 * unit);
    }
  }
  if (e.text) {
    c.globalAlpha = clamp((T.feedbackSec - e.age) * 3);
    c.font = `bold ${15 * unit}px monospace`; c.textAlign = 'center';
    c.fillStyle = color; c.fillText(e.text, 0, -25 - e.age * 33);
  }
  c.restore();
}

const demo = [[142, -186, -.42], [-237, -86, .59], [217, 134, 2.7], [-102, 248, -1.86], [313, -43, 1.22]];
function preview(c, t, sweep, unit) {
  const size = Math.max(1.1, unit * .74);
  vent(c, { x: -91, y: -280 }, t);
  c.save(); c.globalAlpha = .68;
  wreck(c, { x: -238, y: 142, angle: -.75, half: 31 }, unit);
  wreck(c, { x: 103, y: 294, angle: .26, half: 22 }, unit);
  c.restore();
  for (let i = 0; i < demo.length; i++) {
    const [x0, y0, angle] = demo[i], d = 18 * Math.sin(t * .23 + i);
    const x = x0 + d * Math.cos(angle), y = y0 + d * Math.sin(angle);
    const age = (sweep - Math.atan2(y, x) + TAU) % TAU;
    const power = (i ? .68 : .94) + .32 * Math.exp(-2 * age);
    echo(c, x, y, size, amber, Math.min(1, power), angle, !i);
    c.strokeStyle = `rgba(255,180,72,${clamp(1 - age)})`; c.lineWidth = unit;
    circle(c, x, y, 10 + 33 * clamp(age));
    if (!i) {
      c.strokeStyle = '#ffb44ccc';
      trace(c, [x + 10, y - 11, x + 47, y - 48, x + 143, y - 48]);
      c.fillStyle = '#ffbd63'; c.font = `bold ${Math.max(16, unit * 9)}px monospace`;
      c.fillText('ECHO 01', x + 48, y - 56);
    }
  }
  for (const [x, y] of [[-148, -190], [93, 154], [-315, 46]]) box(c, x, y, size, Math.sin(t * 3 + x));
  c.save(); c.rotate(-.87);
  c.strokeStyle = '#6affaac4'; c.lineWidth = unit; c.setLineDash([4, 9]); line(c, 70, 0, 176, 0);
  c.setLineDash([]); boat(c, Math.max(1.88, unit), 64, t, false, false); c.restore();
}

function hunt(c, g, t, unit, settings, sweep) {
  const size = Math.max(1, unit * .8), s = g.sub;
  for (const v of g.vents) vent(c, v, t);
  for (const w of g.wrecks) {
    c.globalAlpha = .27 + .73 * clamp(w.echo / T.scopeFadeSec);
    wreck(c, w, unit);
  }
  for (const b of g.boxes) {
    c.globalAlpha = clamp(b.echo / T.scopeFadeSec);
    if (b.echo) box(c, b.x, b.y, size, Math.sin(4 * t));
  }
  c.globalAlpha = 1;
  c.save(); clip(c);
  for (const w of g.waves) {
    c.strokeStyle = w.own ? mint : amber;
    c.globalAlpha = clamp(1 - w.radius / (2 * R)) * (w.own ? 1 : .55);
    c.lineWidth = unit * (w.own ? 2 : 1); circle(c, w.x, w.y, w.radius);
    c.globalAlpha *= .18; c.lineWidth *= 5; circle(c, w.x, w.y, Math.max(0, w.radius - 6));
  }
  c.restore();
  const lock = g.lock(s.angle, T.lockConeDeg), labels = [];
  for (const p of g.contacts) {
    if (!p.hull) continue;
    if (!p.echo && p.tick > 0) {
      c.save(); c.translate(s.x, s.y); c.rotate(bearing(s, p));
      c.strokeStyle = cyan; c.lineWidth = unit * 1.6; c.globalAlpha = p.tick / T.tickSec * .8;
      dial(c, 43 * size, -.22, .22); c.restore();
    }
    if (!p.echo) continue;
    if (p.wind) {
      c.save(); clip(c); c.translate(p.x, p.y); c.rotate(p.angle);
      c.strokeStyle = '#ff784b'; c.lineWidth = unit * 2; c.setLineDash([8, 7]);
      line(c, 0, 0, T.patrolRangePx + 100, 0); c.restore();
    }
    const age = (sweep - Math.atan2(p.y, p.x) + TAU) % TAU;
    echo(c, p.x, p.y, size * (1 + .35 * Math.exp(-4 * age)), amber, clamp(p.echo / T.scopeFadeSec), p.angle, p === lock, p.seat);
    if (p.seat) {
      // Don't cover the player's boat or another callsign in a tight pack.
      const x = clamp(p.x, -300, 300), y = p.y + (p.y < s.y ? -24 : 34) * size;
      const short = unit > 2, width = (short ? 37 : 110) * unit;
      if (labels.some(l => Math.abs(x - l.x) < width && Math.abs(y - l.y) < 15 * unit)) continue;
      labels.push({ x, y });
      c.fillStyle = '#ffcd79'; c.textAlign = 'center'; c.font = `bold ${unit * 12}px monospace`;
      c.fillText(short ? p.name.slice(-4) : p.name, x, clamp(y, -R, R));
    }
  }
  for (const b of g.shots) projectile(c, b, unit);
  if (s.hull) {
    c.save(); c.translate(s.x, s.y); c.rotate(s.angle);
    if (g.cool.boost) {
      c.lineWidth = unit * 2; c.strokeStyle = cyan;
      dial(c, 28 * size, 0, TAU * (1 - g.cool.boost * 1000 / T.boostCooldownMs));
    }
    boat(c, size, g.dash ? 68 : g.speed * .27, t, g.noise, g.mercy);
    c.restore();
  }
  for (const e of g.effects) debris(c, e, unit, settings.flash);
}

export class Scope {
  constructor(settings) {
    this.settings = settings;
    this.canvas = document.getElementById('scope');
    this.wave = document.getElementById('wave');
    this.plate = document.createElement('canvas');
    this.sweep = document.createElement('canvas');
  }
  resize(title) {
    paintChart(document.getElementById('chart'));
    if (title) paintLogo(document.getElementById('logo'));
    const glass = this.canvas.parentElement, side = Math.max(1, Math.min(glass.clientWidth, glass.clientHeight));
    this.canvas.style.width = this.canvas.style.height = side + 'px';
    this.unit = rim * 2 / side;
    const setup = canvas => {
      const c = surface(canvas, side, side);
      c.translate(side / 2, side / 2); c.scale(1 / this.unit, 1 / this.unit);
      return c;
    };
    face(setup(this.plate), this.unit, title);
    beam(setup(this.sweep));
    this.c = setup(this.canvas);
    this.line = surface(this.wave, this.wave.clientWidth, this.wave.clientHeight);
  }
  aim(s, x, y) {
    const rect = this.canvas.getBoundingClientRect();
    return bearing(s, { x: (x - rect.left) * this.unit - rim, y: (y - rect.top) * this.unit - rim });
  }
  draw(g, t) {
    const c = this.c, sweep = delta(t / T.sweepPeriodSec * TAU - .85);
    c.clearRect(-rim, -rim, rim * 2, rim * 2);
    c.save();
    if (g?.trauma) {
      const k = g.trauma ** 2 * T.shakePx * this.unit * this.settings.shake;
      c.translate(Math.sin(t * 109) * k, Math.cos(t * 138) * k);
    }
    c.drawImage(this.plate, -rim, -rim, rim * 2, rim * 2);
    c.save(); c.rotate(sweep); c.globalAlpha = g ? .46 : 1;
    c.drawImage(this.sweep, -rim, -rim, rim * 2, rim * 2); c.restore();
    c.lineWidth = this.unit;
    if (g) hunt(c, g, t, this.unit, this.settings, sweep);
    else preview(c, t, sweep, this.unit);
    c.restore();
    this.hydrophone(g, t);
  }
  hydrophone(g, t) {
    const c = this.line, w = this.wave.clientWidth, h = this.wave.clientHeight;
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#51efa529';
    for (let i = 0; i < w; i += 16) line(c, i, 2, i, h - 2);
    for (let i = 1; i < 4; i++) line(c, 0, h * i / 4, w, h * i / 4);
    const peaks = [];
    if (!g) peaks.push([.18, .55], [.44, .82], [.56, .32], [.79, .72]);
    else for (const p of g.contacts) {
      const power = p.tick / T.tickSec + clamp(p.echo / T.echoSec);
      if (p.hull && power) peaks.push([.5 + bearing(g.sub, p) / TAU, power]);
    }
    c.strokeStyle = mint; c.lineWidth = 1.15; c.beginPath();
    for (let x = 0; x <= w; x += 1.4) {
      const u = x / w, v = x + t * 52;
      let a = .05 + .05 * Math.sin(10 * u + t) ** 2;
      for (const [at, volume] of peaks) a += volume / (1 + ((u - at) * 45) ** 2);
      const signal = Math.sin(v * .38) + Math.cos(v * .91 + t) + Math.sin(x * 2.11 - t * 6);
      c.lineTo(x, h / 2 + signal * h * .18 * clamp(a));
    }
    c.stroke();
  }
}
