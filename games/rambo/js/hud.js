import { guns, SAW, SHIELD_TIME } from './rules.js';

export const $ = id => document.getElementById(id);
export function text(id, value) {
  const node = $(id);
  if (node.textContent !== String(value)) node.textContent = value;
}
export function show(id, visible) {
  $(id).hidden = !visible;
}
export const fmt = n => n.toLocaleString('en-US');
function minimap(walls) {
  const c = $('map').getContext('2d');
  const plan = document.createElement('canvas');
  plan.width = 250;
  plan.height = 214;
  const g = plan.getContext('2d');
  // WebKit can decline another canvas backing store under memory pressure.
  show('map', !!c && !!g);
  if (!c || !g) return () => {};
  g.fillStyle = '#081317bc';
  g.fillRect(0, 0, 250, 214);
  g.translate(125, 107);
  g.scale(6.25, 6.25);
  g.fillStyle = '#9bacaeaf';
  for (const b of walls) if (!b.bottom) g.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  return function map(p, targets) {
    c.clearRect(0, 0, 250, 214);
    c.drawImage(plan, 0, 0);
    c.save();
    c.translate(125, 107);
    c.scale(6.25, 6.25);
    for (const a of targets) {
      c.beginPath();
      c.arc(a.x, a.z, a.id ? 0.88 : 0.73, 0, Math.PI * 2);
      c.fillStyle = a.shield > 0 ? '#63ebff' : a.id ? '#ffa843' : a.wind ? '#ffffdb' : '#ff4935';
      c.fill();
    }
    c.translate(p.x, p.z);
    c.rotate(p.yaw);
    c.fillStyle = '#ffe8c72d';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-7, -12);
    c.lineTo(7, -12);
    c.fill();
    c.fillStyle = 'white';
    c.beginPath();
    c.moveTo(0, -1.51);
    c.lineTo(1.18, 1.12);
    c.lineTo(0, 0.72);
    c.lineTo(-1.18, 1.12);
    c.fill();
    c.restore();
  };
}
export function hud(walls) {
  const map = minimap(walls);
  let feedUntil = 0,
    callUntil = 0,
    eventUntil = 0,
    markUntil = 0,
    next = 0,
    equipped,
    protectedSpawn;
  function update(game) {
    const { player: p, record: r, npcs } = game,
      gun = guns[p.w],
      now = performance.now();
    text('status', !p.hp ? `Respawn ${Math.ceil(p.dead)}` : p.reload > 0 ? 'Reloading' : '');
    if (now > feedUntil) text('feed', '');
    $('hitmark').style.opacity = now < markUntil ? '1' : '0';
    if (now > eventUntil) text('event', '');
    if (now > callUntil) text('callout', '');
    const shield = p.shield > 0;
    if (shield !== protectedSpawn) {
      protectedSpawn = shield;
      show('shield', shield);
      show('buff', !shield);
      next = 0;
    }
    const saw = p.w === SAW;
    if (p.w !== equipped) {
      equipped = p.w;
      text('mag', saw ? '' : gun.mag);
      text('weapon', gun.name);
      show('capacity', !saw);
      show('reload-hint', !saw);
      show('rev-hint', saw);
      $('pump').style.display = p.w === 1 ? '' : 'none';
      $('lmg').style.display = p.w === 0 ? '' : 'none';
      $('saw').style.display = $('teeth').style.display = saw ? '' : 'none';
    }
    text('ammo', saw ? (p.rev > 0 ? 'REV' : 'INF') : p.rounds[p.w]);
    if (now < next) return;
    next = now + 48;
    if (shield) $('shield').style.setProperty('--remaining', `${(100 * p.shield) / SHIELD_TIME}%`);
    const targets = game.targets(),
      threat = targets.find(a => a.wind > 0);
    if (threat) {
      const diff = Math.atan2(threat.x - p.x, p.z - threat.z) - p.yaw;
      text(
        'callout',
        `⚠  ${Math.cos(diff) < -0.5 ? 'Behind you' : Math.sin(diff) < -0.33 ? 'Left flank' : Math.sin(diff) > 0.33 ? 'Right flank' : 'Incoming'}`
      );
      callUntil = now + 175;
    }
    $('health').style.width = `${p.hp}%`;
    text('hp', p.hp);
    $('swagger').style.width = `${100 * (p.boost > 0 ? p.boost / 5 : 1 - p.puffTimer / 15)}%`;
    text('buff', p.boost > 0 ? 'Swagger ×1.55' : p.puffTimer > 0 ? 'Recovering' : 'Swagger ready');
    text('boost', p.puffTimer > 0 ? Math.ceil(p.boost > 0 ? p.boost : p.puffTimer) : game.touch ? '' : 'F');
    $('puff').disabled = p.puffTimer > 0;
    text('wave', `Wave ${String(npcs.wave).padStart(2, '0')}`);
    text('enemies', npcs.left ? `${npcs.left} hostiles` : 'Reinforcements');
    text('life', p.life);
    text('streak', r.bestStreak);
    text('score', fmt(p.score));
    text('high', fmt(r.bestScore));
    map(p, targets);
  }
  return {
    update,
    live(count) {
      text('live', count ? `LIVE · ${count} IN YARD` : 'OFFLINE');
      $('live').classList.toggle('connected', !!count);
      if (!count) text('feed', '');
    },
    feed(msg) {
      text('feed', msg);
      feedUntil = performance.now() + 2100;
    },
    call(msg) {
      text('callout', msg);
      callUntil = performance.now() + 1570;
    },
    mark(kill) {
      markUntil = performance.now() + (kill ? 300 : 118);
      $('hitmark').classList.toggle('kill', kill);
    },
    event(msg) {
      text('event', msg);
      eventUntil = performance.now() + 1200;
    },
    clear() {
      feedUntil = callUntil = markUntil = eventUntil = next = 0;
    },
  };
}
