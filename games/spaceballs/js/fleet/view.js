// Views of the shared models. Each factory returns { root, update?(dt, prop, V), dispose?() }.
import * as THREE from '../gfx/three.js';
import { models as M } from './index.js';

const mats = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.3, ...o })); return mats.get(k); };
const glow = c => mat(0, { emissive: c, emissiveIntensity: 4 });
const box = (g, w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const ball = (g, r, x, y, z, m, s = [1, 1, 1]) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), m); o.position.set(x, y, z); o.scale.set(...s); o.castShadow = true; g.add(o); return o; };
const cyl = (g, r, r2, h, x, y, z, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 20), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };

const make = {
  spaceball1(g) { const h = mat(0x6a6e74); box(g, 160, 70, 1400, 0, 0, -100, h); box(g, 100, 50, 200, 0, -5, 700, h); box(g, 60, 40, 300, 0, 50, 300, h); box(g, 120, 40, 5, 0, 0, -802, glow(0xff8030)); },
  megamaid(g) { const h = mat(0x7a8088), w = mat(0xd8d8d0); cyl(g, 150, 80, 500, 0, -150, 0, h); cyl(g, 80, 90, 200, 0, 180, 0, h); ball(g, 70, 0, 330, 0, h); box(g, 140, 250, 20, 0, -100, 120, w); const bag = ball(g, 60, -150, -150, 60, mat(0x806040)); box(g, 120, 30, 80, -180, -420, 260, h); return (dt, p) => bag.scale.setScalar(0.5 + (p.st.bag || 0)); },
  maidHead(g) { ball(g, 30, 0, 35, 0, mat(0x7a8088), [1, 1.2, 1]); },
  eagle5(g) { box(g, 2.5, 2.8, 9, 0, 0, 0, mat(0xd8ccb0)); box(g, 2.55, 0.4, 9.02, 0, -0.3, 0, mat(0x7a4a28)); box(g, 9, 0.15, 2, 0, -0.6, -1, mat(0xb0a890)); box(g, 2.2, 0.8, 0.1, 0, 0.5, 4.5, mat(0x101820)); const j = [box(g, 0.6, 0.6, 0.4, 1.6, -0.8, -4.2, glow(0xff9040)), box(g, 0.6, 0.6, 0.4, -1.6, -0.8, -4.2, glow(0xff9040))]; return (dt, p) => j.forEach(o => { o.visible = !!p.st.thrust; }); },
  mercedes(g) { box(g, 1.9, 0.8, 5.2, 0, -0.3, 0, mat(0xf0f0f0)); box(g, 1.6, 0.6, 2.6, 0, 0.4, -0.3, mat(0xe0e0e0)); },
  cruiser(g) { box(g, 2.6, 0.8, 5.5, 0, 0.8, 0, mat(0x8a7a60)); },
  pod(g) { ball(g, 1.2, 0, 0, 0, mat(0x808890), [1, 1, 1.6]); },
  fighter(g) { box(g, 2, 1.5, 9, 0, 0, 0, mat(0x505860)); box(g, 8, 0.3, 3, 0, 0, -1, mat(0x505860)); },
  druidia(g) { ball(g, 1000, 0, 0, 0, mat(0x3070c0, { metalness: 0, roughness: 0.8 })); const s = ball(g, 1060, 0, 0, 0, new THREE.MeshBasicMaterial({ color: 0x60c0ff, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false })); s.castShadow = false; return (dt, p) => { s.visible = !!p.st.shield; }; },
  spaceballWorld(g) { ball(g, 1000, 0, 0, 0, mat(0x504850, { metalness: 0, roughness: 0.9 })); },
  vega(g) { ball(g, 1000, 0, 0, 0, mat(0xc09060, { metalness: 0, roughness: 0.9 })); },
  comb(g) { const m = mat(0x151515); box(g, 8, 1, 0.5, 0, 3.5, 0, m); for (let i = 0; i < 16; i++) box(g, 0.2, 3, 0.4, -3.75 + i * 0.5, 1.5, 0, m); },
  luggage(g) { box(g, 0.7, 0.5, 0.25, 0, 0.25, 0, mat(0x6a4a2a)); },
  trunk(g) { box(g, 1.4, 0.9, 0.8, 0, 0.45, 0, mat(0x6a4a2a)); },
  cart(g) { box(g, 0.9, 0.1, 1.2, 0, 0.3, 0, mat(0xc0a040)); box(g, 0.7, 1, 1, 0, 0.85, 0, mat(0x6a4a2a)); },
  statue(g) { const m = mat(0x8a7458, { metalness: 0, roughness: 0.9 }); cyl(g, 2.5, 1.8, 5.5, 0, 2.75, 0, m); ball(g, 1.8, 0, 7, 0, m); },
  horse(g) { const m = mat(0x5a3a24, { metalness: 0 }); box(g, 0.7, 0.8, 1.8, 0, 1.2, 0, m); box(g, 0.4, 0.8, 0.5, 0, 1.7, 1, m); for (const x of [-0.25, 0.25]) for (const z of [-0.7, 0.7]) box(g, 0.15, 0.9, 0.15, x, 0.45, z, m); },
  merch(g) { const o = box(g, 0.35, 0.35, 0.35, 0, 0.6, 0, glow(0xffb020)); return (dt, p, V) => { o.rotation.y = V.time * 2; o.position.y = 0.6 + Math.sin(V.time * 3) * 0.1; }; },
};

export const models = Object.fromEntries(Object.keys(M).map(id => [id, async (V, prop) => { const root = new THREE.Group(); const update = make[id](root); return { root, update }; }]));
