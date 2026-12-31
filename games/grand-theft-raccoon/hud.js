import { T, RIDES, dist, clamp, ease } from './tuning.js';
import { JOBS } from './rules.js';
import { keyLabel } from './input.js';
import { obstruction } from './world.js';

export const $ = (id) => document.getElementById(id);
export function text(el, s) {
  if (el.textContent !== String(s)) el.textContent = s;
}
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const touch = () => getComputedStyle($('controls')).display !== 'none';
function radar(g) {
  const ctx = $('map').getContext('2d'),
    scale = 166 / T.radarM,
    { world: w, p, orbit } = g;
  ctx.setTransform(1, 0, 0, 1, 182, 182);
  ctx.clearRect(-182, -182, 364, 364);
  function disc(x, y, r, c, outline, width = 3) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = width;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
  }
  disc(0, 0, 175, '#140e27', '#fff5db', 4);
  disc(0, 0, 166, '#554c67');
  ctx.save();
  ctx.clip();
  ctx.rotate(-orbit);
  ctx.scale(scale, scale);
  for (const c of g.stream.local) {
    const dx = c.x - p.x,
      dz = c.z - p.z;
    ctx.fillStyle = '#211f36';
    ctx.fillRect(dx + 6, dz + 6, 52, 52);
    const park = c.point(44, 44);
    ctx.fillStyle = '#2a574c';
    ctx.fillRect(park.x - p.x - 11.5, park.z - p.z - 11.5, 23, 23);
    ctx.fillStyle = '#39324e';
    for (const b of c.buildings) ctx.fillRect(b.x - p.x - b.w * 0.5, b.z - p.z - b.d * 0.5, b.w, b.d);
    for (const o of c.objects) {
      const x = o.x - p.x,
        y = o.z - p.z;
      if (g.tipped.has(o.id) || dist(o, p) > T.radarM) continue;
      if (o.ride) {
        if (w.cars.some((car) => car.id === o.id)) continue;
        ctx.fillStyle = '#55dcff';
        ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
      } else if (o.kind === 'vault') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = '#ffd244';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      } else if (o.k < 12) disc(x, y, 0.77, '#ffefe0');
    }
  }
  if (g.target) {
    const x = g.target.x - p.x,
      y = g.target.z - p.z;
    const colour = w.job?.stage === 3 ? '#60ffda' : '#ffca37';
    ctx.strokeStyle = colour;
    ctx.lineWidth = 0.74;
    ctx.setLineDash([1, 1]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
    const d = Math.min(1, 45 / (Math.hypot(x, y) || 1));
    ctx.save();
    ctx.translate(x * d, y * d);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = colour;
    ctx.fillRect(-3.28, -3.28, 6.56, 6.56);
    ctx.fillStyle = '#191326';
    ctx.fillRect(-1.38, -1.38, 2.76, 2.76);
    ctx.restore();
  }
  if (w.bag) disc(w.bag.x - p.x, w.bag.z - p.z, 2, '#ffb84a', '#e7ffcd', 0.75);
  for (const car of w.cars)
    if (!car.owner) {
      ctx.fillStyle = '#55dcff';
      ctx.fillRect(car.x - p.x - 1, car.z - p.z - 1, 2, 2);
    }
  for (const e of g.enemies) {
    ctx.save();
    ctx.translate(e.x - p.x, e.z - p.z);
    ctx.rotate(orbit + 0.785);
    ctx.fillStyle = e.wind > 0 ? '#fff' : '#ff505c';
    ctx.fillRect(-2.3, -0.85, 4.6, 1.7);
    ctx.fillRect(-0.85, -2.3, 1.7, 4.6);
    ctx.restore();
  }
  for (const peer of g.peers.values())
    if (peer.pose) {
      const d = Math.min(1, 46 / (dist(p, peer.pose) || 1));
      disc((peer.pose.x - p.x) * d, (peer.pose.z - p.z) * d, 2.5, '#2ce1c5', '#e6fffa', 0.75);
    }
  ctx.rotate(p.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(-4.28, 4.77);
  ctx.lineTo(0, 3.19);
  ctx.lineTo(4.28, 4.77);
  ctx.closePath();
  ctx.lineWidth = 1.67;
  ctx.strokeStyle = '#151228';
  ctx.stroke();
  ctx.fillStyle = 'white';
  ctx.fill();
  ctx.restore();
  const nx = -Math.sin(orbit) * 148,
    ny = -Math.cos(orbit) * 148;
  disc(nx, ny, 17, '#130f25');
  ctx.fillStyle = '#fff';
  ctx.font = '900 24px Barlow,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', nx, ny + 8);
}
export class HUD {
  bank = 0;
  toastSec = 0;
  captionSec = 0;
  bannerSec = 0;
  mapSec = 0;
  constructor(settings) {
    this.settings = settings;
    $('heat').innerHTML = '<svg><use href="#paw"/></svg>'.repeat(5);
    $('lives').innerHTML = '<i></i>'.repeat(3);
    this.keys();
  }
  keys() {
    const bar = $('keys'),
      cfg = this.settings.keys;
    bar.replaceChildren();
    for (const [key, label] of [
      ['forward', 'Move'],
      ['boost', 'Boost'],
      ['jump', 'Jump'],
      ['grab', 'Grab'],
      ['ride', 'Ride'],
      ['honk', 'Honk'],
    ]) {
      const el = document.createElement('span'),
        kbd = document.createElement('kbd');
      kbd.textContent =
        key === 'forward' ? ['forward', 'left', 'back', 'right'].map((k) => keyLabel(cfg[k])).join('') : keyLabel(cfg[key]);
      el.append(kbd, label);
      bar.append(el);
    }
  }
  message(s) {
    text($('toast'), s);
    this.toastSec = T.toastSec;
  }
  caption(s) {
    if (this.settings.captions) {
      text($('caption'), s);
      this.captionSec = T.captionSec;
    }
  }
  banner(s, sub) {
    text($('banner').firstElementChild, s);
    text($('banner').lastElementChild, sub);
    $('banner').hidden = false;
    this.bannerSec = T.bannerSec;
    this.toastSec = 0;
  }
  fx(type, data, g) {
    switch (type) {
      case 'miss':
        this.message(data === 'ride' ? 'Get closer to a blue square' : 'Move closer to the loot');
        break;
      case 'ride':
        this.message(RIDES[data]?.name || 'Back on paws');
        break;
      case 'trick':
        this.message('Clean ollie!  ·  Speed burst');
        break;
      case 'tip':
        this.message(
          '+' +
            money(data.amount) +
            '  ·  ' +
            ({ bin: 'Bin flipped', cooler: 'Secret stash!', picnic: 'Picnic pinched', dumpster: 'Dumpster dive' }[data.kind] ||
              'Wrecking crew')
        );
        break;
      case 'recovered':
        this.message('Bag recovered  +' + money(data));
        break;
      case 'job':
        this.message(['', JOBS[data.venue] + '  ·  Lock cracked!', 'Guards distracted!', 'Jackpot secured!'][data.stage]);
        break;
      case 'passed':
        this.banner('Heist passed', 'Crew payout  +' + money(data));
        break;
      case 'busted':
        this.banner('Busted', data + ' caught you · Back at the hideout');
        break;
      case 'hit':
        this.message(data + '  ·  Run for cover!');
        break;
      case 'alarm':
      case 'warning': {
        const dx = data.x - g.p.x,
          dz = data.z - g.p.z;
        const side = dx * Math.cos(g.orbit) + dz * Math.sin(g.orbit);
        const direction =
          Math.abs(side) < Math.hypot(dx, dz) * 0.49
            ? dx * Math.sin(g.orbit) - dz * Math.cos(g.orbit) > 0
              ? 'ahead'
              : 'behind'
            : side < 0
              ? 'left'
              : 'right';
        const say = ['“Get off my lawn!”', 'Barking', 'Net out', 'Siren'][data.type];
        if (type === 'warning') this.message(`${data.name} ${direction} · Dodge!`);
        else this.caption(`${data.name} ${direction} · ${say}`);
        break;
      }
    }
  }
  update(g, view, dt) {
    const { world: w, p, progress, grab, vehicle, target } = g,
      keys = this.settings.keys;
    const { stage = 0 } = w.job || {};
    const hud = $('hud');
    const counts = {
      ...progress,
      stage,
      heat: w.heat,
      ride: p.ride,
      snacks: w.snacks,
      cash: w.cash,
      hot: w.hot,
      combo: w.combo,
      jobs: w.jobs,
      chunks: g.stream.active.size,
      online: +!!g.online,
      crew: g.peers.size + 1,
      lives: p.lives,
      seed: w.seed,
      tipped: w.tips.length,
    };
    for (const k in counts) if (hud.dataset[k] !== String(counts[k])) hud.dataset[k] = counts[k];
    this.toastSec -= dt;
    this.captionSec -= dt;
    this.bannerSec -= dt;
    if (this.toastSec <= 0) text($('toast'), '');
    if (this.captionSec <= 0) text($('caption'), '');
    if (this.bannerSec <= 0) $('banner').hidden = true;
    const amount = w.cash + progress.bank;
    this.bank += (amount - this.bank) * ease(dt, T.counterSec * 0.32);
    if (Math.abs(amount - this.bank) < 1) this.bank = amount;
    text($('cash'), money(this.bank));
    text($('snacks'), w.snacks + progress.meals);
    text($('hot'), w.hot ? '+' + money(w.hot) + ' hot' : '');
    text($('job'), (stage ? `${stage}/3  ·  ` : '') + g.title);
    text($('task'), g.task);
    text($('chain'), w.combo > 1 ? '×' + w.combo + '  chain' : '');
    text($('live'), g.online ? `Crew ${g.peers.size + 1} / 6` : 'Solo');
    text($('location'), g.stream.active.get(`${g.stream.i},${g.stream.j}`).name);
    const cooling = w.heat > 0 && !g.seen;
    $('heat').style.opacity = cooling
      ? String(1 - this.settings.flash * (0.27 + 0.27 * Math.sin(g.time * T.flashHz * Math.PI * 2)))
      : '1';
    for (let i = 0; i < 5; i++) $('heat').children[i].classList.toggle('lit', i < w.heat);
    for (let i = 0; i < 3; i++) $('lives').children[i].classList.toggle('lost', i >= p.lives);
    text($('cool'), g.hidden ? 'Hidden · ' + g.hidden : w.heat ? (cooling ? 'Losing heat' : 'Spotted') : '');
    const pad = touch();
    const hint = (key, s) => (pad ? s : `${keyLabel(keys[key])}  ${s}`);
    const prompt =
      stage === 1 ? hint('honk', p.ride ? 'Honk to distract' : 'Taunt guards') : grab ? hint('grab', g.grabLabel) : '';
    const ride = vehicle && !p.ride ? hint('ride', RIDES[vehicle.ride].name) : '';
    text($('prompt'), [prompt, ride].filter(Boolean).join('   ·   '));
    text($('speed'), p.ride ? `${Math.round(p.speed * 3.6)} km/h` : '');
    for (const [name, label, active] of [
      ['ride', p.ride ? 'Exit' : 'Ride', vehicle || p.ride],
      ['grab', grab ? { vault: stage ? 'Loot' : 'Crack', drop: 'Stash', bin: 'Tip' }[grab.kind] || 'Grab' : 'Grab', grab],
      ['honk', p.ride ? 'Honk' : 'Taunt', stage === 1],
      ['jump', p.ride >= 3 ? 'Brake' : p.ride ? 'Hop' : 'Jump', false],
    ]) {
      const b = $(name);
      text(b.lastElementChild, label);
      b.classList.toggle('active', !!active);
    }
    const way = $('waypoint');
    way.hidden = !target || this.bannerSec > 0;
    if (!way.hidden) {
      const d = dist(target, p),
        v = view.project(target, stage === 3 ? 1.68 : 2.97);
      const left = Math.sin(Math.atan2(target.x - p.x, p.z - target.z) - g.orbit) < 0;
      const edge = !v.visible || v.x < 40 || v.x > innerWidth - 40;
      const sky = innerHeight < 530 ? 61 : 106;
      way.classList.toggle('off', edge);
      way.style.left = (edge ? (left ? 45 : innerWidth - 45) : v.x) + 'px';
      way.style.top = (edge ? innerHeight * 0.52 : clamp(v.y, sky, innerHeight * 0.82)) + 'px';
      text($('distance'), (edge && left ? '◀ ' : '') + Math.round(d) + ' m' + (edge && !left ? ' ▶' : ''));
      way.firstElementChild.style.fill = stage === 3 ? '#60ffda' : '#ffcd49';
    }
    let i = 0;
    const tags = $('tags');
    for (const peer of g.peers.values()) {
      if (!peer.pose || dist(p, peer.pose) > 35 || obstruction(view.eye, peer.pose, g.stream.walls) < 1) continue;
      const v = view.project(peer.pose, peer.pose.y + 2.16);
      if (!v.visible) continue;
      const tag = tags.children[i++] || tags.appendChild(document.createElement('span'));
      text(tag, peer.name);
      tag.style.left = v.x + 'px';
      tag.style.top = v.y + 'px';
    }
    while (tags.children.length > i) tags.lastElementChild.remove();
    this.mapSec -= dt;
    if (this.mapSec <= 0) {
      radar(g);
      this.mapSec = 1 / T.radarHz;
    }
  }
}
