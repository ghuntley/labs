import { soldier, topple } from './rambo.js';
import { move, range, trace, angle } from './rules.js';
import { vec } from './kit.js';

const entries = [
  [0.6, 3],
  [-4, -2],
  [3, -6],
  [-10, 5],
  [15, 4],
  [-7, -10],
  [8, 14],
  [-18, 0],
  [11, -12],
  [1, -14],
  [17, 12],
  [-11, 14],
];
const shouts = ['CONTACT!', 'FLANK HIM!', 'OPEN FIRE!', 'MOVING UP!'];
const roll = (a, b) => a + Math.random() * (b - a);

// Flood once from the player, then sample the shared field for every NPC.
// Cover is a reachable cell with the compound between it and the threat.
function navigation(walls) {
  const cells = [];
  for (let z = -16; z <= 16; z++)
    for (let x = -19; x <= 19; x++) {
      const open = !walls.some(
        w => w.bottom < 2 && Math.abs(x - w.x) < w.w / 2 + 0.42 && Math.abs(z - w.z) < w.d / 2 + 0.42
      );
      cells.push(open ? { x, z, links: [], cost: Infinity } : null);
    }
  for (const [i, c] of cells.entries())
    if (c) {
      for (const d of [-39, 39, 1, -1]) if (cells[i + d] && range(c, cells[i + d]) === 1) c.links.push(cells[i + d]);
    }
  const open = cells.filter(Boolean);
  const closest = p => open.reduce((a, b) => (range(p, a) < range(p, b) ? a : b));
  function flood(p) {
    for (const c of open) {
      c.cost = Infinity;
      c.next = null;
    }
    const root = closest(p),
      queue = [root];
    root.cost = 0;
    for (const c of queue)
      for (const n of c.links)
        if (n.cost === Infinity) {
          n.next = c;
          n.cost = c.cost + 1;
          queue.push(n);
        }
  }
  return { open, closest, flood };
}
function sight(walls, from, to, height = 1.44, pad = 0) {
  const t = range(from, to) || 0.01;
  const d = { x: (to.x - from.x) / t, y: 0, z: (to.z - from.z) / t };
  return !trace(walls, { x: from.x, y: height, z: from.z }, d, t, pad).obstacle;
}

export function mercenaries(game) {
  const { scene, walls, player } = game,
    nav = navigation(walls);
  const roster = Array.from({ length: 9 }, (_, i) => {
    const heavy = i % 3 === 2,
      rig = soldier(scene, false, heavy);
    rig.root.visible = false;
    return { rig, w: +heavy, hp: 0 };
  });
  let wave, flowTimer, intermission, shoutTimer;
  function spawn() {
    wave++;
    intermission = 0;
    const count = Math.min(3 + wave, roster.length);
    let start = wave === 1 ? 0 : Math.floor(Math.random() * entries.length);
    const positions = Array.from({ length: entries.length }, (_, i) => entries[(i + start) % entries.length]).filter(
      ([x, z]) => range(player, { x, z }) > 5
    );
    for (let i = 0; i < count; i++) {
      const a = roster[i],
        [x, z] = positions[i] || entries[i];
      Object.assign(a, {
        x,
        z,
        yaw: Math.atan2(player.x - x, z - player.z),
        hp: a.w ? 142 : 88,
        alert: false,
        stagger: 0,
        fall: 0,
        corpse: 0,
        kick: 0,
        flash: 0,
        cool: 1.9 + i * 0.56,
        wind: 0,
        crouch: 0,
        cover: null,
        think: 0,
        step: roll(0, 6),
        patrol: null,
        speed: 0,
      });
      a.rig.reset();
      a.rig.pose(a, 0, game.time);
    }
  }
  function reset() {
    wave = flowTimer = shoutTimer = 0;
    for (const a of roster) {
      a.rig.root.visible = false;
      a.hp = a.corpse = 0;
    }
    spawn();
  }
  function seekCover(a) {
    let best = 6,
      cover = null;
    for (const c of nav.open) {
      const dist = range(a, c);
      if (dist > best || dist < 1.4 || !c.next || !sight(walls, a, c, 0.68, 0.31) || sight(walls, c, player, 0.75))
        continue;
      cover = c;
      best = dist;
    }
    a.cover = cover;
    a.hide = roll(1.4, 2.7);
  }
  function attack(a, distance) {
    a.flash = 0.09;
    a.kick = 1;
    a.cool = roll(2.5, 4.2) * Math.max(0.59, 1 - wave * 0.046);
    game.audio.shot(a.w, true);
    const pos = a.rig.flame.getWorldPosition(vec());
    game.light(pos, 0.4);
    if (Math.random() < Math.max(0.26, 0.9 - distance * 0.026))
      game.damage(a.w ? (distance < 6 ? 19 : 10) : 8, distance, a);
    else game.fx.impact({ x: player.x + roll(-1, 1), y: 0, z: player.z + roll(-1, 1), nx: 0, ny: 1, nz: 0 });
    if (!a.w && Math.random() < 0.48) seekCover(a);
  }
  function tick(a, dt) {
    const dist = range(a, player);
    a.cool -= dt;
    a.flash -= dt;
    a.kick *= Math.exp(-dt * 12);
    a.think -= dt;
    a.hide -= dt;
    a.stagger = Math.max(0, a.stagger - dt * 1.75);
    const visible = sight(walls, a, player);
    if (!a.alert && (game.time > 6 || player.f > 0 || (visible && dist < 13))) {
      a.alert = true;
      if (shoutTimer <= 0) {
        game.audio.alert();
        game.hud.call(`${a.w ? 'Heavy' : 'Rifleman'}: “${shouts[Math.floor(Math.random() * 4)]}”`);
        shoutTimer = 4;
      }
    }
    if (a.think <= 0) {
      a.path = nav.closest(a).next;
      a.think = 0.34;
      if (!a.alert && (!a.patrol || range(a, a.patrol) < 1)) a.patrol = nav.closest(a).links[0];
    }
    if (a.hide <= 0) a.cover = null;
    const hiding = a.cover && range(a, a.cover) < 0.6;
    a.crouch = hiding ? -0.49 : 0;
    let goal = null;
    a.speed = 0;
    if (!a.alert) goal = a.patrol;
    else if (!a.stagger && !a.wind && !hiding) {
      if (a.cover) goal = a.cover;
      else if (!visible || dist > (a.w ? 4 : 10)) goal = sight(walls, a, player, 0.65, 0.33) ? player : a.path;
      if (!a.cover && visible && dist < (a.w ? 9 : 24) && a.cool <= 0 && player.hp > 0) a.wind = 0.74;
    }
    if (a.wind > 0) {
      a.wind = Math.max(0, a.wind - dt);
      if (!a.wind && visible && player.hp > 0) attack(a, dist);
    }
    if (a.stagger > 0) {
      move(a, Math.sin(a.yaw) * -dt * 1.84, Math.cos(a.yaw) * dt * 1.84, walls);
    } else if (goal && range(a, goal) > 0.27) {
      const delta = range(a, goal),
        speed = a.alert ? (a.w ? 2.47 : 1.88) : 1;
      const step = (dt * speed) / delta;
      a.speed = move(a, (goal.x - a.x) * step, (goal.z - a.z) * step, walls) / dt;
    }
    for (const b of [player, ...roster])
      if (b !== a && b.hp && range(b, a) < (b === player ? 1.06 : 0.8)) {
        const step = (dt * 3.1) / (range(a, b) || 1);
        move(a, (a.x - b.x) * step, (a.z - b.z) * step, walls);
      }
    const look = a.alert ? player : goal;
    if (look) a.yaw += angle(Math.atan2(look.x - a.x, a.z - look.z) - a.yaw) * Math.min(dt * 8, 1);
    a.rig.pose(a, dt, game.time);
  }
  function update(dt) {
    if ((flowTimer -= dt) <= 0) {
      nav.flood(player);
      flowTimer = 0.46;
    }
    shoutTimer -= dt;
    let alive = 0;
    for (const a of roster) {
      if (a.hp > 0) {
        tick(a, dt);
        alive++;
        continue;
      }
      if (a.corpse > 0) {
        a.corpse -= dt;
        a.speed = 0;
        a.kick = a.stagger = a.flash = 0;
        topple(a, dt);
        move(a, -Math.sin(a.yaw) * dt * 2.7 * (1 - a.fall), Math.cos(a.yaw) * dt * 2.7 * (1 - a.fall), walls);
        a.rig.pose(a, dt, game.time);
        a.rig.root.visible = a.corpse > 0;
      }
    }
    if (!alive) {
      if (!intermission) {
        intermission = 3.5;
        player.hp = Math.min(100, player.hp + 25);
        game.hud.call('Sector clear   /   +25 health');
        game.save();
      }
      if ((intermission -= dt) <= 0) spawn();
    }
  }
  return {
    roster,
    reset,
    update,
    get wave() {
      return wave;
    },
    get left() {
      return roster.filter(a => a.hp > 0).length;
    },
  };
}
