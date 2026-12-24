import * as T from '../vendor/three-0.170.0.module.min.js';
import { Kit, group, iron, bright, texture } from './kit.js';
import { cast, guns, range } from './rules.js';

export function gun(parent, shotgun) {
  const root = group(parent),
    k = new Kit();
  const blued = 0x343b3f,
    metal = 0x737675,
    stock = shotgun ? 0x704428 : 0x292c2b;
  const b = (color, x, y, z, w, h, d, a = 0) => k.box(color, x, y, z, w, h, d, iron, [a, 0, 0]);
  const barrel = (y, start, end, r, color) => k.rod(color, [0, y, start], [0, y, end], r, iron);
  b(stock, 0, -0.035, 0.225, 0.083, 0.124, 0.32, 0.11);
  b(0x151819, 0, -0.06, 0.397, 0.092, 0.159, 0.035);
  b(blued, 0, 0, -0.061, 0.11, 0.12, 0.34);
  b(stock, 0, -0.104, 0.013, 0.063, 0.16, 0.083, -0.28);
  b(metal, 0.055, 0.012, -0.078, 0.009, 0.038, 0.115);
  b(blued, 0, -0.068, -0.059, 0.025, 0.013, 0.113);
  barrel(0.026, -0.214, -0.99, 0.029, blued);
  barrel(0.026, -0.972, -1.04, 0.036, metal);
  b(blued, 0, 0.075, -0.922, 0.023, 0.069, 0.038);
  barrel(-0.031, -0.22, -0.81, 0.028, metal);
  if (!shotgun) {
    b(metal, 0, 0.073, -0.075, 0.112, 0.033, 0.3);
    b(blued, 0, 0.091, 0.05, 0.067, 0.07, 0.037);
    b(0x4b513b, -0.09, -0.135, -0.145, 0.205, 0.176, 0.197);
    b(stock, 0, 0, -0.411, 0.123, 0.121, 0.37);
    for (let i = 0; i < 11; i++) {
      b(blued, 0, 0, -0.283 - 0.028 * i, 0.134, 0.131, 0.014);
      const t = i / 10;
      k.rod(
        0xd29b49,
        [-0.058 - 0.15 * Math.sin(t * 2), 0.05 - 0.26 * t * t, -0.098],
        [-0.058 - 0.15 * Math.sin(t * 2), 0.05 - 0.26 * t * t, -0.194],
        0.012,
        iron
      );
    }
    for (const s of [-1, 1]) k.rod(blued, [s * 0.035, -0.022, -0.782], [s * 0.087, -0.107, -0.422], 0.014, iron);
    b(blued, 0, 0.116, -0.306, 0.026, 0.041, 0.175);
    b(metal, 0, 0.094, -0.369, 0.024, 0.06, 0.03);
  }
  k.finish(root);
  const pump = group(root);
  if (shotgun) {
    b(stock, 0, -0.036, -0.472, 0.113, 0.098, 0.274);
    for (let j = 0; j < 9; j++) b(0x482d20, 0, -0.036, -0.36 - 0.028 * j, 0.118, 0.103, 0.014);
    k.finish(pump);
  }
  return { root, pump };
}

let glowMap;
export function glow(parent, color, width) {
  // Don't allocate canvases during module evaluation: a transient failure
  // there would poison every subsequent import on the page.
  glowMap ??= texture(96, 96, c => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.14, '#ffffffc4');
    g.addColorStop(0.48, '#ffffff4b');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
  });
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map: glowMap, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false })
  );
  sprite.scale.setScalar(width);
  sprite.renderOrder = 3;
  parent.add(sprite);
  return sprite;
}
export function flash(parent) {
  const root = group(parent, 0, 0.026, -1.06),
    k = new Kit();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI * 0.25;
    k.rock(i % 2 ? 0xff7e0d : 0xffc13c, Math.sin(a) * 0.075, Math.cos(a) * 0.075, -0.13, 0.039, 0.042, 0.28, bright, [
      Math.cos(a) * 0.53,
      -Math.sin(a) * 0.53,
      0,
    ]);
  }
  k.oval(0xfffac2, 0, 0, -0.12, 0.09, 0.09, 0.36, bright);
  glow(root, 0xffac4f, 1.18);
  glow(root, 0xffecd4, 0.48);
  k.finish(root, false);
  root.visible = false;
  return root;
}

// Accumulate pellets per actor so that a shotgun kill, a shared hit and its
// dismemberment are each processed once, even when multiple pellets connect.
export function shoot(game, origin, aim) {
  const { player, walls, fx } = game,
    spec = guns[player.w];
  const muzzle = { x: player.x, z: player.z, y: 1.36 };
  const targets = game.targets();
  const hits = new Map();
  for (let i = 0; i < spec.pellets; i++) {
    const spread = player.w && !i ? 0 : Math.sqrt(Math.random()) * spec.spread;
    const a = Math.random() * Math.PI * 2;
    const dir = aim.clone();
    dir.x += spread * Math.cos(a) * Math.cos(player.yaw);
    dir.z += spread * Math.cos(a) * Math.sin(player.yaw);
    dir.y += spread * Math.sin(a);
    const hit = cast(walls, origin, dir.normalize(), muzzle, targets, game.touch ? 0.12 : 0.035);
    if (!hit.actor) {
      if ((hit.obstacle || hit.ny) && i < 5) fx.impact(hit);
      continue;
    }
    const distance = range(player, hit.actor);
    const damage =
      spec.damage * (player.boost > 0 ? 1.55 : 1) * (hit.head ? 3.4 : 1) * (player.w ? Math.min(1, 8 / distance) : 1);
    const prev = hits.get(hit.actor);
    hits.set(hit.actor, { hit, distance, head: hit.head || !!prev?.head, damage: (prev?.damage ?? 0) + damage });
  }
  const rivals = [];
  for (const [actor, info] of hits) {
    const hit = game.hit(actor, { ...info, damage: Math.ceil(info.damage) });
    if (hit) rivals.push(hit);
  }
  return rivals;
}
