// Draws the journeys and the inside of a memory.
import * as THREE from './three.js';
import { Kit, N, S, E, W, ridged, vnoise } from './kit.js';
import { outdoor, cool } from './looks.js';
import { instance } from './models.js';
import { person, dropPerson, lightPerson } from './people.js';
import { holoMat, sprite } from './fx.js';
import { ribbon } from './sets3.js';
import { damp, rng, hashStr, lerp } from '../../core/util.js';

const _h = new THREE.Vector3();
const CARS = ['sedan', 'taxi', 'suv', 'van', 'sedan'];
const THEMES = {
  city: { sky: 'city', obs: CARS, pick: '#ffc060', amb: 'car', road: ['asphalt', '#4a4a50'] },
  suburb: { sky: 'night', obs: ['bin', 'bag', 'mailbox', 'crate'], pick: '#60e0e0', amb: 'suburb', road: ['paving', '#a0a0a0'], ground: ['grass', '#3a4a2a'] },
  coast: { sky: 'day', obs: ['rock', 'sedan', 'van', 'cone'], pick: '#ffd070', amb: 'car', road: ['asphalt', '#555'], ground: ['grass', '#7a7a48'] },
  country: { sky: 'dusk', obs: ['crate', 'rock', 'sedan', 'keg'], pick: '#ffd070', amb: 'car', road: ['asphalt', '#5a5450'], ground: ['grass', '#7a7a40'] },
  mountain: { sky: 'doom', obs: CARS, pick: '#ffd070', amb: 'car', road: ['asphalt', '#4a4644'], ground: ['grass', '#5a5a38'] },
  park: { sky: 'overcast', obs: ['barrier', 'cone', 'taxi', 'rock', 'bench', 'van'], pick: '#ffd070', amb: 'car', road: ['asphalt', '#555'], ground: ['grass', '#5a7a3a'] },
  tunnel: { sky: null, obs: ['crate', 'barrier', 'cone', 'barrel'], pick: '#80c8ff', amb: 'tunnel', road: ['asphalt', '#555'] },
  desert: { sky: 'morning', obs: ['cactus', 'drock', 'rock2'], pick: '#ffe0a0', amb: 'desert', road: ['sand', '#8e7054'], ground: ['desert', '#e8c8a8'] },
  hill: { sky: 'night', obs: ['rock', 'rock2', 'drift'], pick: '#ffd090', amb: 'moor', road: ['gravel', '#7a7060'], ground: ['grass', '#4a5a3a'] },
  ice: { sky: 'aurora', obs: ['rock', 'rock2'], pick: '#80e0ff', amb: 'ice', road: ['snow', '#a8b8d0'], ground: ['snow', '#b8c8e0'] },
  sea: { sky: 'overcast', obs: [], pick: '#ffd070', amb: 'heli' },
  cove: { sky: 'mist', obs: ['rock', 'rock2', 'drift', 'rock'], pick: '#ffe0a0', amb: 'sea' },
  line: { sky: 'mind', obs: [], pick: '#ffd090', amb: 'void' },
};
const SCALE = { bench: 1.3, rock: 1, rock2: 1, drock: 0.8, crate: 1.6, cactus: 1.3, bin: 1.1, bag: 1.5, drift: 0.6, cone: 1.6, keg: 1.4, barrel: 1.1 };

export class CourseView {
  constructor(R, fx) { this.R = R; this.fx = fx; this.group = new THREE.Group(); this.objs = []; this.figs = []; this.t = 0; this.camX = 0; this.shake = 0; }
  P(s, x = 0) { return [this.c.cx(s) + x, -s]; }

  async load(c, look) {
    this.c = c; const cfg = c.cfg, th = this.th = THEMES[cfg.course] || THEMES.city, M = c.M;
    const k = this.K = new Kit('course-' + c.st.id, cfg.course, { areas: [[-10, -10, 10, 10]], marks: {}, blocks: [] }, this.R.q);
    const g = k.g, r = k.r, L = c.len, far = M.v * 12, s0 = -40, s1 = L + far, step = M.v > 15 ? 10 : 5;
    this.y0 = cfg.mode === 'heli' ? 30 : cfg.mode === 'line' ? 0 : 0;
    if (th.sky === 'aurora') { k.sky('aurora', { top: '#02040a', hor: '#0c1a2a', bot: '#0c1a2a', p: [1.2, 0, 0, 0] }); k.look = { out: true, env: 'night', envI: 0.15, bg: '#0c1a2a', fog: ['#0c1a2a', 0.008], sun: ['#80c0c0', 1.1, [0.3, 0.6, 0.6]], bake: 2.5, rim: ['#60ffa0', 0.6], fill: ['#90b0e0', 0.3], amb: '#5070a0', ambI: 0.5, grade: { exposure: 1.2, bloom: 0.1 } }; k.night = true; }
    else if (th.sky === 'mind') { k.sky('mind', { top: '#020208', hor: '#1c1434', bot: '#c08040', sun: '#ffd8a0', p: [0.6, 0, 0, 0] }); k.look = cool({ fog: null, env: 'night', grade: { bloom: 0.14, vig: 0.5 } }); }
    else if (th.sky) outdoor(k, cfg.snow ? 'snow' : th.sky, { fogD: th.sky === 'mist' ? 0.012 : M.v > 15 ? (k.night || th.sky === 'city' ? 0.008 : 0.0035) : 0.012, shadowR: M.v > 15 ? 30 : 16, ...(cfg.course === 'city' ? { wet: 0.8, refl: 0 } : {}) });
    else k.look = cool({ fog: ['#2a1c14', 0.03], rim: ['#ffa060', 0.6], fill: ['#ffc8a0', 0.3] });
    const strip = (mat, col, a, b, y = 0, o) => { g.set(mat, col, o); const n = Math.ceil((s1 - s0) / step); g.surf(1, n, (u, v) => { const s = s0 + v * (s1 - s0); return [c.cx(s) + lerp(a, b, u), y, -s]; }, { su: b - a, sv: s1 - s0 }); };
    const each = (gap, f) => { for (let s = s0, i = 0; s < s1; s += gap, i++) f(s, c.cx(s), i); };
    const W2 = M.w + 1.5, dens = k.d ? 1 : 0.5;
    const hill = { mountain: 60, coast: 40, hill: 20, desert: 12, ice: 8 }[cfg.course] || 3;
    const ground = (sd, d, s) => { const w = Math.sin(s * 0.02 + d * 0.03) + 0.5 * Math.sin(s * 0.07 + d * 0.1);
      if (cfg.course === 'coast' && sd < 0) return -Math.min(40, Math.max(0, d - 4) * 2.5); if (cfg.course === 'hill') return -d * 0.25 + w * Math.min(1, d / 10);
      return -0.05 + Math.max(0, d - 6) / 300 * hill * (0.8 + w * 0.4 + ridged(s * 0.012 + sd * 9, d * 0.012) * 0.9); };
    if (th.ground) {
      const n = Math.ceil((s1 - s0) / (step * 2));
      for (const sd of [-1, 1]) {
        g.set(...th.ground).surf(k.d ? 16 : 10, n, (u, v) => { const s = s0 + v * (s1 - s0), d = (sd > 0 ? u : 1 - u) ** 2 * 300; return [c.cx(s) + sd * (W2 + d), ground(sd, d, s), -s]; }, { su: 300, sv: s1 - s0, shade: (u, v) => 0.8 + 0.4 * vnoise(u * 9 + sd * 20, v * (s1 - s0) / 25) });
      }
    }
    if (th.road) strip(th.road[0], th.road[1], -W2, W2, 0);
    switch (cfg.course) {
      case 'city':
        for (const sd of [-1, 1]) strip('paving', '#a0a0a0', sd > 0 ? W2 : -W2 - 4, sd > 0 ? W2 + 4 : -W2, 0.12);
        each(8, (s, x) => g.plain('#c8a030').floor(x - 0.1, -s - 4, x + 0.1, -s, 0.01, { seg: 1e9 }));
        each(14, (s, x, i) => { const x2 = c.cx(s + 14), ry = Math.atan2(-(x2 - x), 14), len = Math.hypot(x2 - x, 14);
          for (const sd of [-1, 1]) { const mat = r.pick(['brick', 'stone', 'facade']), h = r.range(14, 40);
            // wall space: x along the street, z toward the road
            g.push((x + x2) / 2 + sd * (W2 + 4), 0, -s - 7, ry + (sd > 0 ? W : E)); const hw = len / 2 + 0.4;
            g.set(mat, mat === 'facade' ? '#6a6c70' : '#c0b8b0').box(-hw, 0, -14, hw, h, 0, 'yz', { seg: 1e9 });
            g.set('win', r.pick(['#ffc890', '#ffd8a8', '#a8c8ff']), { e: 1.3, r: 0.4, w: i }).panel(0, h / 2 + 2, 0.05, 13, h - 5, S, [0, 0, 5, Math.floor(h / 3.5)]);
            k.sign(k.atlas.goods(i % 6, i % 2 > 0), 0, 1.8, 0.1, 10, 2.6, S, 0.8);
            if (k.d) { g.plain('#2a2a2e', 0.6).box(-hw, 3.4, 0, hw, 3.7, 0.3, 'z', { seg: 1e9 }).box(-hw, h - 0.8, 0, hw, h, 0.5, 'z', { seg: 1e9 }); g.set('fabric', r.pick(['#6a2020', '#204a30', '#20304a'])).quad([-5, 2.7, 1.2], [10, 0, 0], [0, 0.6, -1.2], { seg: 1e9 }); }
            g.pop(); } });
        each(30, (s, x, i) => { const sd = i % 2 ? 1 : -1; k.post(x + sd * (W2 + 0.6), -s, sd > 0 ? W : E, 7); });
        k.skyline(0, -s1 - 100, 50, 300, 30, { h0: 80, h1: 250, on: 0.4 });
        if (cfg.snow) k.weather('snow', 2500, '#fff', 40);
        break;
      case 'suburb':
        strip('asphalt', '#4a4a50', -W2 - 9, -W2, -0.01);
        each(18, (s, x, i) => { k.house(x + W2 + 12, -s, W, { c: r.pick(['#b0a898', '#8a98a8', '#a8b098']), lit: 0.7, floors: 1 + (i % 2) }); k.house(x - W2 - 22, -s - 8, E, { c: '#a8a090', lit: 0.6 }); k.tree(x + W2 + 3, -s - 8, 10, 0, '#c0c0c0', 'gold'); k.lamp(x + W2 + 7, 2.5, -s, '#ffb070', 5, 14, { f: 0.1 }); });
        each(28, (s, x) => k.post(x - W2 - 0.3, -s, W, 8));
        each(25, (s, x) => k.car(x - W2 - 1.5, -s - 10, N, 'sedan'));
        break;
      case 'coast': case 'country': case 'mountain': case 'park':
        each(10, (s, x) => g.plain('#d8c060').floor(x - 0.1, -s - 5, x + 0.1, -s, 0.015, { seg: 1e9 }));
        each(cfg.course === 'park' ? 7 / dens : 14 / dens, (s, x) => { for (const sd of [-1, 1]) { if (cfg.course === 'coast' && sd < 0) continue; const d = r.range(5, 40), px = x + sd * (W2 + d);
          if (cfg.course === 'park' || cfg.course === 'country') { if (cfg.course === 'park' || r() < 0.5) k.tree(px, -s, r.range(9, 15), -0.3); } else k.m('pine', px, ground(sd, d, s) - 0.6, -s, r() * 6, r.range(1, 1.8)); } });
        for (const sd of [-1, 1]) strip('plain', '#c8c8c0', sd * (W2 - 0.5) - 0.07, sd * (W2 - 0.5) + 0.07, 0.015);
        if (k.d) each(6, (s, x) => { for (const sd of [-1, 1]) { if (cfg.course === 'coast' && sd < 0) continue; const d = r.range(0.3, 8); k.grass(x + sd * (W2 + d) - 1, -s - 3, x + sd * (W2 + d) + 1, -s + 3, 5, 0.9, cfg.course === 'park' ? '#ffffff' : '#c8c0a0', (px, pz) => ground(sd, Math.abs(px - c.cx(-pz)) - W2, -pz)); } });
        if (cfg.course === 'coast') { k.water(-1500, -s1 - 1500, 200, 1500, -38, '#16384a', { scale: 0.2, wave: 0.5 }); g.set('metal', '#a0a4a8').surf(1, Math.ceil((s1 - s0) / step), (u, v) => { const s = s0 + v * (s1 - s0); return [c.cx(s) - W2 - 0.5, 0.55 + u * 0.3, -s]; }, { su: 0.3, sv: s1 - s0, flip: true });
          g.plain('#4a4440', 0.8); each(5, (s, x) => g.cbox(x - W2 - 0.6, -0.1, -s, 0.14, 0.95, 0.14));
          each(40, (s, x) => k.m('rock', x - W2 - r.range(30, 80), -42, -s, r() * 6, r.range(6, 16))); }
        else if (cfg.course !== 'park') k.peaks(1200, 300, cfg.course === 'mountain' ? '#4a3a40' : '#5a5470', { cz: -L / 2, snow: cfg.course === 'country' ? '#f0d0c0' : null });
        if (cfg.course === 'park') { k.skyline(0, -L / 2, 250, 700, 60, { h0: 60, h1: 220, on: 0, c: '#80848a', mat: 'facade' }); each(24, (s, x, i) => { const sd = i % 2 ? 1 : -1; k.m('bench', x + sd * (W2 + 1.5), 0, -s, sd > 0 ? W : E); g.plain('#1e2a22', 0.5, 0.6).cyl(x - sd * (W2 + 1), 0, -s - 8, 0.07, 3.6, 6); g.glow('#fff0d0', 1.5).sphere(x - sd * (W2 + 1), 3.8, -s - 8, 0.22, 8); if (i % 3 === 0) k.m('rock', x + sd * (W2 + 14), -0.8, -s, r() * 6, 4); }); }
        if (cfg.course === 'country') each(6, (s, x) => { for (const sd of [-1, 1]) { g.set('planks', '#a89888').cbox(x + sd * (W2 + 3), 0, -s, 0.12, 1.2, 0.12); const x2 = c.cx(s + 6) + sd * (W2 + 3); for (const y of [0.6, 1.05]) g.rod([x + sd * (W2 + 3), y, -s], [x2, y, -s - 6], 0.04, 4); } });
        if (cfg.course === 'country') each(120, (s, x, i) => k.house(x + (i % 2 ? 30 : -30), -s, i % 2 ? W : E, { lit: 1, c: i % 3 ? '#d8d0c0' : '#8a2a20' }));
        if (cfg.course === 'mountain') { k.halo(200, 150, -s1 - 600, '#ffb070', 700, 1.5); k.weather('embers', 200, '#ffa060', 40); }
        break;
      case 'tunnel': {
        const w = 7; g.set('tiles', '#c8c0a8').room(-w, 0, -s1, w, 6, -s0, 'yzZY'); g.set('concrete', '#444').ceil(-w, -s1, w, -s0, 6); g.set('asphalt', '#555').floor(-w, -s1, w, -s0);
        each(10, (s, x, i) => { for (const sd of [-1, 1]) k.strip(sd * 3, 5.9, -s, sd * 3, -s - 4, '#ffc080', 4, 0.15); k.lamp(0, 5, -s, '#ffb070', 5, 14, { f: 0.1 }); k.car((i % 2 ? 1 : -1) * 5.6, -s - 3, N + r.range(-0.15, 0.15)); });
        g.glow('#fff4e0', 6).panel(0, 3, -L - 40, 14, 6, S); k.halo(0, 3, -L - 38, '#fff0d0', 30, 1.5); k.halo(0, 3, 30, '#ff6020', 30, 2);
        break; }
      case 'desert': each(5 / dens, (s, x) => { for (const sd of [-1, 1]) { const d = r.range(2, 50); k.m(r() < 0.5 ? 'saguaro' : r() < 0.5 ? 'cactus' : 'drock', x + sd * (W2 + d), -0.2, -s, r() * 6, r.range(0.7, 1.4)); } }); k.peaks(900, 220, '#8a6a5a', { cz: -L / 2 }); k.house(c.cx(L), -L - 25, S, { w: 14, mat: 'clay', c: '#b88a68', roof: '#c08060' }); break;
      case 'hill': each(8 / dens, (s, x) => { for (const sd of [-1, 1]) { const d = r.range(3, 40); k.tree(x + sd * (W2 + d), -s, r.range(7, 12), -d * 0.25 - 0.5, '#9098a8'); } }); each(20, (s, x) => { g.glow('#ffc080', 5).sphere(x + W2 + 0.5, 1, -s, 0.1, 6); k.lamp(x + W2, 2, -s, '#ffc080', 5, 16, { f: 0.1 }); }); k.house(c.cx(L), -L - 20, S, { lit: 1, floors: 2 }); k.lamp(c.cx(L), 4, -L - 12, '#ffc080', 10, 30, { f: 0.03 }); k.skyline(0, -s1 - 500, 100, 500, 50, { y: -80, on: 0.6, e: 2, h1: 200 }); break;
      case 'ice': each(8, (s, x, i) => { const sd = i % 2 ? 1 : -1; g.plain('#333').rod([x + sd * (W2 + 0.5), 0, -s], [x + sd * (W2 + 0.5), 1.8, -s], 0.03); g.glow('#ff5030', 4).sphere(x + sd * (W2 + 0.5), 1.9, -s, 0.08, 6); if (i % 3 === 0) k.lamp(x + sd * W2, 2, -s, '#ff8060', 4, 14, { f: 0.1 }); if (r() < 0.6) k.m('rock', x + sd * r.range(10, 60), -0.5, -s, r() * 6, r.range(1.5, 5), { tint: '#a0c0ff' }); }); k.m('polar', c.cx(L), 0, -L - 30, S); k.lamp(c.cx(L), 6, -L - 15, '#ffc080', 12, 50, { f: 0.02 }); k.weather('snow', 1500, '#c0d0ff', 30); break;
      case 'sea': k.water(-1500, -s1 - 1500, 1500, 1500, 0, '#16303c', { wave: 0.8, scale: 0.15 });
        { const x = c.cx(L), z = -L - 80; g.set('grate', '#6a6e72').cbox(x, 28, z, 40, 2, 40, ''); for (const a of [-15, 15]) for (const b of [-15, 15]) g.set('rust').cyl(x + a, -5, z + b, 2, 33, 10); g.set('metal', '#b8bcc0').cbox(x, 30, z - 10, 18, 14, 8); k.m('derrick', x + 15, 30, z, 2); g.glow('#ffd080', 5).cbox(x, 45, z - 10, 1, 1, 1); }
        break;
      case 'cove': k.water(-1000, -s1 - 1000, 1000, 1000, 0, '#2a3a40', { wave: 0.25, scale: 0.6 });
        for (const sd of [-1, 1]) g.set('rock', '#5a5c60').surf(6, 60, (u, v) => { const s = s0 + v * (s1 - s0 + 100), q = sd > 0 ? u : 1 - u, d = 14 + q * 80 + Math.sin(s * 0.05) * 4; return [c.cx(s) + sd * d, -2 + Math.min(10, q * 40) + Math.sin(s * 0.3 + q * 9) * 1.5, -s]; }, { su: 80, sv: s1 });
        each(5 / dens, (s, x) => { for (const sd of [-1, 1]) k.m('pine', x + sd * r.range(32, 70), 6, -s, r() * 6, r.range(1, 1.6)); });
        g.set('rock', '#5a5c60').sphere(c.cx(L), -10, -L - 70, 50, 16, 0.4); k.house(c.cx(L), -L - 60, S, { c: '#8a8e90', y: 8, floors: 2, lit: 1 }); k.lamp(c.cx(L), 12, -L - 50, '#ffc080', 10, 40, { f: 0.03 });
        break;
      case 'line':
        for (let i = 0; i < 10; i++) { const P = [], a = i / 10 * 6.283; for (let s = -50; s < s1 + 200; s += 60) { const R = 16 + 6 * Math.sin(s * 0.01 + i); P.push([c.cx(s) + Math.cos(a + s * 0.004) * R, Math.sin(a + s * 0.004) * R * 0.7, -s]); } ribbon(k, P, ['#ffc070', '#80b0ff', '#ff90b0', '#90ffd0'][i % 4], 0.08, 2); }
        each(25, (s, x, i) => { const a = r() * 6.283, R = r.range(13, 24); k.sign(k.atlas.photo(i % 8, { n: 1 + (i % 3), land: i % 4 === 0 }), x + Math.cos(a) * R, Math.sin(a) * R * 0.6, -s, 6, 4.5, -Math.cos(a) * 0.6, 1.2); });
        k.weather('motes', 1500, '#ffd090', 60); k.halo(c.cx(L), 0, -L - 300, '#ffd8a0', 300, 1.5);
        break;
    }
    await k.finish(); this.group.add(k.group);
    // the traveller
    const me = this.me = new THREE.Group(); this.group.add(me);
    const lit = o => { o.userData.mat?.userData.u?.uLoc.value.setScalar(k.night || !th.sky ? 0.5 : 0.1); return o; };
    if (cfg.mode === 'car') { const m = lit(instance(cfg.car || 'sedan')); m.rotation.y = N; me.add(m); this.body = m;
      if (cfg.siren) { this.sir = [sprite('#ff1010', 2.5, 2), sprite('#1040ff', 2.5, 2)]; this.sir[0].position.set(-0.35, 1.7, 0.2); this.sir[1].position.set(0.35, 1.7, 0.2); me.add(...this.sir); } }
    else if (cfg.mode === 'heli') { const m = lit(instance('heli')); m.rotation.y = N; me.add(m); this.rotor = instance('rotor'); this.rotor.position.set(0, 3.2, 0.2); me.add(this.rotor); }
    else if (cfg.mode === 'kayak') { const m = lit(instance('kayak')); m.rotation.y = N; me.add(m); this.fig = await person(look); me.add(this.fig.root); this.figs.push(this.fig); this.paddle = lit(instance('paddle')); this.paddle.position.set(0, 0.85, -0.35); me.add(this.paddle); }
    else if (cfg.mode === 'foot') { this.fig = await person(look); me.add(this.fig.root); this.figs.push(this.fig); if (cfg.chase) { this.prey = await person(cfg.chase); this.group.add(this.prey.root); this.figs.push(this.prey); } }
    else { me.add(sprite('#ffd8a0', 3, 2), sprite('#ffffff', 1, 3)); }
    // obstacles
    const puff = cfg.mode === 'heli' ? new THREE.SpriteMaterial({ map: sprite('#fff').material.map, color: '#59616c', transparent: true, opacity: 0.6, depthWrite: false }) : null;
    if (puff) this.puff = puff;
    for (const it of c.items) {
      if (it.k !== 'o') continue; const [x, z] = this.P(it.s, it.x); let o;
      if (puff) { o = new THREE.Group(); for (let i = 0; i < 12; i++) { const sp = new THREE.Sprite(puff); sp.position.set(r.range(-4.5, 4.5), r.range(-6, 8), r.range(-3, 3)); sp.scale.setScalar(r.range(10, 18)); o.add(sp); } o.position.set(x, this.y0, z); }
      else { const n = th.obs[it.v % th.obs.length], car = CARS.includes(n); o = lit(instance(n, { tint: n === 'sedan' ? r.pick(['#ffffff', '#505860', '#904040', '#405080']) : cfg.course === 'ice' ? '#a0c8ff' : '#ffffff', shadow: k.d > 1 }));
        o.scale.setScalar((SCALE[n] || 1) * (cfg.mode === 'car' && !car ? 1.5 : cfg.mode === 'kayak' && n === 'rock' ? 1.6 : 1)); o.position.set(x, cfg.mode === 'kayak' ? -0.4 : 0, z); o.rotation.y = car ? N + r.range(-0.2, 0.2) : r() * 6; }
      o.userData.it = it; o.visible = false; this.group.add(o); this.objs.push(o);
    }
    this.R.scene.add(this.group); await this.R.setLook(k.look); this.R.lamps = k.lamps;
    this.R.cam.near = 0.2; this.R.cam.far = 3000; this.R.cam.updateProjectionMatrix();
    return this;
  }
  event(e) {
    const c = this.c, [x, z] = this.P(c.s, c.x), y = this.y0 + 1;
    if (e.type === 'hit') { this.shake = 1; this.fx.burst(x, y, z - 1, '#ffb060', { n: 30, sp: 6, s: 0.08, life: 0.6 }); this.fx.smoke(x, y, z - 1, '#808080', { n: 6 }); }
    if (e.type === 'pick') { const [px, pz] = this.P(e.it.s, e.it.x); this.fx.burst(px, y, pz, this.th.pick, { n: 14, sp: 4, s: 0.1 * (c.M.v / 10), g: 0, life: 0.5 }); }
  }
  update(dt, o = {}) {
    const c = this.c, M = c.M, cam = this.R.cam, mode = c.cfg.mode; this.t += dt;
    const [x, z] = this.P(c.s, c.x), ahead = c.cx(c.s + 5) - c.cx(c.s), yaw = -Math.atan2(ahead, 5), lean = c.vx / M.steer;
    const bob = mode === 'heli' ? Math.sin(this.t * 1.3) * 0.6 : mode === 'kayak' ? Math.sin(this.t * 2) * 0.04 : 0;
    this.me.position.set(x, this.y0 + bob, z); this.me.rotation.set(0, yaw - lean * 0.18, 0);
    this.me.rotateZ(-lean * (mode === 'heli' ? 0.5 : mode === 'car' ? 0.04 : 0.12)); if (mode === 'heli') this.me.rotateX(-0.12);
    if (this.rotor) this.rotor.rotation.y += dt * 30;
    if (this.sir) { const on = (this.t * 3) % 1 < 0.5; this.sir[0].visible = on; this.sir[1].visible = !on; }
    const l = this.K.lightAt(x, 1.2, z); for (let i = 0; i < 3; i++) l[i] = Math.min(2.5, l[i] + (this.K.night || !this.th.sky ? 0.35 : 0));
    if (this.fig) { lightPerson(this.fig, l); if (mode === 'kayak') { const a = Math.sin(this.t * 4) * 0.5, b = Math.cos(this.t * 4) * 0.45, P = this.paddle; P.rotation.set(0, a, b); P.updateMatrix();
        // the figure faces -z, so its frame is the hull's turned about
        const grip = q => { const v = _h.set(q, 0, -0.07).applyMatrix4(P.matrix); return [-v.x, v.y + 0.12, 0.1 - v.z]; };
        this.fig.update(dt, { x: 0, y: -0.12, z: 0.1, yaw: N, pose: 'sit', hands: [grip(-0.3), grip(0.3)] }); } else this.fig.update(dt, { x: 0, y: 0, z: 0, yaw: N, speed: c.done ? 0 : c.v }); }
    if (this.prey) { const s = Math.min(c.len + 6, c.s + lerp(45, 5, c.progress ** 1.5)), [px, pz] = this.P(s, 0.5); lightPerson(this.prey, [0.8, 0.8, 0.9]); this.prey.update(dt, { x: px, y: 0, z: pz, yaw: N, speed: 1.6 }); this.fx.glow(px, 2.3, pz, 0.25, '#60e0e0', 0.8, 2); }
    if (mode === 'line') { this.fx.glow(x, 0, z, 1.5, '#ffc070', 0.6, 2); this.fx.burst(x, 0, z, '#ffc070', { n: 2, sp: 1, s: 0.15, g: 0, life: 0.6 }); }
    if (mode === 'kayak' && Math.random() < 0.5) this.fx.burst(x + (Math.random() - 0.5) * 2, 0.1, z, '#c0d0d8', { n: 1, sp: 1, s: 0.06, e: 0.6, life: 0.5 });
    const view = M.v * 9;
    for (const ob of this.objs) { const d = ob.userData.it.s - c.s; ob.visible = d > -15 && d < view; }
    const sc = mode === 'car' ? 1 : mode === 'heli' ? 3 : mode === 'line' ? 2.5 : 0.5, py = this.y0 + (mode === 'line' ? 0 : 1.1 * Math.max(1, sc * 0.6));
    for (const it of c.items) {
      if (it.k !== 'p' || it.hit) continue; const d = it.s - c.s; if (d > view) break; if (d < -2) continue;
      const [px, pz] = this.P(it.s, it.x); this.fx.glow(px, py, pz, 0.9 * sc, this.th.pick, 0.9, 2.5); this.fx.glow(px, py, pz, 0.3 * sc, '#ffffff', 1, 3);
      if (mode !== 'line' && mode !== 'heli') this.fx.ring(px, 0.05, pz, 1.2 * sc + 0.3, this.th.pick, 0.7);
    }
    // chase camera
    const [back, up, look] = { car: [7.5, 2.8, 8], foot: [4.2, 2.1, 6], heli: [17, 5, 20], kayak: [5.5, 2.2, 8], line: [10, 2.5, 20] }[mode];
    this.camX = o.snap ? c.x : damp(this.camX, c.x, 5, dt);
    const [cx, cz] = this.P(c.s - back, this.camX * 0.85), [ax, az] = this.P(c.s + look, this.camX * 0.7);
    this.shake = Math.max(0, this.shake - dt * 2); const sh = this.shake * this.shake * (o.shake ?? 1) * 0.3;
    cam.position.set(cx + Math.sin(this.t * 50) * sh, this.y0 + up + Math.cos(this.t * 43) * sh, cz); cam.up.set(0, 1, 0); cam.lookAt(ax, this.y0 + up * 0.45, az);
    const fov = (c.boost > 0 && o.motion !== 0 ? 70 : 62) * (cam.aspect < 1 ? 1.25 : 1); this.fov = o.snap || !this.fov ? fov : damp(this.fov, fov, 4, dt);
    cam.fov = this.fov; cam.updateProjectionMatrix(); o.camHook?.(cam, this);
    for (const f of this.K.ticks) f(this.t, dt, cam.position);
    this.R.focus(this.me.position);
  }
  dispose() { this.group.removeFromParent(); for (const f of this.figs) dropPerson(f); this.group.traverse(o => { if (o.userData.mat?.userData.u) o.userData.mat.dispose(); }); this.puff?.dispose(); this.K?.dispose(); }
}

// Inside a memory: drift between fragments and link them.
export class MindView {
  constructor(R, fx) { this.R = R; this.fx = fx; this.group = new THREE.Group(); this.t = 0; this.cam = new THREE.Vector3(); }
  async load(c) {
    this.c = c; const dark = !!c.cfg.dark, k = this.K = new Kit('mind-' + c.st.id, '', { areas: [[-10, -10, 10, 10]], marks: {}, blocks: [] }, this.R.q);
    this.col = dark ? '#ff9a60' : '#ffc860';
    k.sky('mind', { top: '#010208', hor: dark ? '#1a0a14' : '#0a1430', bot: dark ? '#802040' : '#2a60c0', sun: '#ffd8a0', p: [0.5, 0, 0, 0] });
    k.look = cool({ fog: null, env: 'night', grade: { bloom: 0.14, vig: 0.5 } }); k.amb = 'mind';
    k.weather('motes', 900, dark ? '#ff9080' : '#80b0ff', 40);
    // a web of dendrites underfoot
    const r = rng(hashStr(c.st.id)), P = [], nodes = [];
    for (let i = 0; i < 160; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 30; nodes.push([Math.cos(a) * d, -3 - r() * 4 + Math.sin(a * 3) , Math.sin(a) * d]); }
    nodes.forEach((a, i) => { for (let j = i + 1; j < nodes.length; j++) { const b = nodes[j]; if (Math.hypot(a[0] - b[0], a[2] - b[2]) < 5) P.push(...a, ...b); } });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    k.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: dark ? '#a04060' : '#4080e0', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })));
    k.add(new THREE.Mesh(new THREE.RingGeometry(c.R + 2, c.R + 2.15, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(dark ? '#ff6080' : '#60a0ff').multiplyScalar(1.5), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
    // faint photographs of other moments drifting far below
    for (let i = 0; i < (this.R.q.detail ? 22 : 8); i++) {
      const a = r() * 6.283, d = r.range(8, 46), x = Math.cos(a) * d, z = Math.sin(a) * d, y = -9 - r() * 14, w = r.range(3, 6);
      k.g.push(x, y, z, r() * 6.28, 1, r.range(-0.3, 0.3)); k.g.set('add', dark ? [0.5, 0.22, 0.2] : [0.22, 0.32, 0.55]); k.g.quad([-w / 2, 0, w * 0.37], [w, 0, 0], [0, 0, -w * 0.75], { uv: k.atlas.photo(i % 8, { n: 1 + (i % 3), land: i % 4 === 0, gray: true }) }); k.g.pop();
    }
    for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = r.range(4, 40); k.halo(Math.cos(a) * d, -4 - r() * 10, Math.sin(a) * d, dark ? '#ff4060' : i % 3 ? '#4080ff' : '#ffb060', r.range(2, 7), 0.25); }
    await k.finish(); this.group.add(k.group);
    this.geo = new THREE.IcosahedronGeometry(0.9, 1); this.geo2 = new THREE.OctahedronGeometry(0.8, 0);
    this.good = holoMat(this.col, 1.6, { fill: 0.3 }); this.dim = holoMat('#8090a0', 0.6, { wire: true }); this.bad = holoMat('#ff3050', 1.8, { fill: 0.4 });
    this.bits = c.bits.map(b => { const m = new THREE.Mesh(b.fake ? this.geo2 : this.geo, b.fake ? this.bad : this.good); this.group.add(m); return { b, m }; });
    this.R.scene.add(this.group); await this.R.setLook(k.look); this.R.lamps = [];
    this.R.cam.near = 0.2; this.R.cam.far = 500; this.R.cam.updateProjectionMatrix();
    return this;
  }
  event(e) {
    if (e.type === 'bit') { this.fx.burst(e.b.x, 0.5, e.b.z, this.col, { n: 50, sp: 6, s: 0.15, g: 0, life: 1 }); this.fx.wave(e.b.x, 0, e.b.z, this.col, 8, 0.8); }
    if (e.type === 'spark') this.fx.burst(e.s.x, 0.3, e.s.z, this.col, { n: 12, sp: 3, s: 0.1, g: 0, life: 0.5 });
    if (e.type === 'fake') { this.fx.burst(e.b.x, 0.5, e.b.z, '#ff3050', { n: 40, sp: 6, s: 0.15, g: 0, life: 0.7 }); this.fx.wave(e.b.x, 0, e.b.z, '#ff3050', 6, 0.6); }
  }
  update(dt, o = {}) {
    const c = this.c, fx = this.fx, cam = this.R.cam; this.t += dt;
    const pc = c.stun > 0 ? '#ff4060' : '#a0e0ff';
    fx.glow(c.x, 0.4, c.z, 1.6, pc, 0.8, 2); fx.glow(c.x, 0.4, c.z, 0.5, '#ffffff', 1, 4); fx.ring(c.x, 0, c.z, 1.3 + Math.sin(this.t * 5) * 0.1, pc, 0.8);
    if (Math.hypot(c.vx, c.vz) > 1) fx.burst(c.x, 0.4, c.z, pc, { n: 1, sp: 0.5, s: 0.15, g: 0, life: 0.6 });
    for (const s of c.sparks) if (!s.taken && c.live(s.b)) { const y = 0.3 + Math.sin(this.t * 3 + s.x) * 0.15; fx.glow(s.x, y, s.z, 0.8, this.col, 0.9, 2.5); fx.glow(s.x, y, s.z, 0.25, '#fff', 1, 3); }
    for (const { b, m } of this.bits) {
      const live = c.live(b), on = !b.taken && (live || !b.fake); m.visible = on;
      if (!on) continue;
      const y = 0.6 + Math.sin(this.t * 1.5 + b.ph) * 0.25; m.position.set(b.x, y, b.z); m.rotation.set(this.t * 0.5, this.t * 0.7 + b.ph, 0);
      if (!b.fake) m.material = live && !b.need ? this.good : this.dim;
      m.scale.setScalar(b.fake ? 1 : live && !b.need ? 1.2 + Math.sin(this.t * 4) * 0.1 : 0.8);
      if (live && (b.fake || !b.need)) { fx.glow(b.x, y, b.z, 2.6, b.fake ? '#ff3050' : this.col, 0.6, 1.5); fx.ring(b.x, 0, b.z, 1.8, b.fake ? '#ff3050' : this.col, 0.7); }
    }
    for (let i = 1; i < c.chain.length; i++) { const [a, b] = [c.chain[i - 1], c.chain[i]]; fx.beam(a[0], 0.3, a[1], b[0], 0.3, b[1], 0.12, this.col, 0.8, 2); fx.glow(b[0], 0.3, b[1], 1.2, this.col, 0.8, 2); }
    const tall = cam.aspect < 1 ? 1.5 : 1, tx = c.x * 0.8, tz = c.z * 0.8;
    if (o.snap) this.cam.set(tx, 0, tz); else { this.cam.x = damp(this.cam.x, tx, 4, dt); this.cam.z = damp(this.cam.z, tz, 4, dt); }
    cam.position.set(this.cam.x, 17 * tall, this.cam.z + 13 * tall); cam.up.set(0, 1, 0); cam.lookAt(this.cam.x, 0, this.cam.z - 1);
    cam.fov = 55; cam.updateProjectionMatrix(); o.camHook?.(cam, this);
  }
  dispose() { this.group.removeFromParent(); for (const d of [this.geo, this.geo2, this.good, this.dim, this.bad]) d?.dispose(); this.K?.dispose(); }
}
