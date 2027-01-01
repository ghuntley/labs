// Movable props: pickups, smashables, the news helicopter.
import * as THREE from 'three';
import { Geo } from './geo.js';
import { actorMaterial, signMaterial } from './mat.js';
import { Atlas, uvs, FONT, fitText, nineDots } from './signs.js';

let A;
function atlas() {
  if (A) return A;
  const at = new Atlas(1024, 1, 512);
  const no = at.get('noskate', 256, 320, (g, w, h) => {
    g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c8102e'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#111'; g.save(); g.translate(128, 112); g.rotate(-0.25);
    g.fillRect(-62, -8, 124, 14); g.beginPath(); g.arc(-36, 20, 11, 0, 7); g.arc(36, 20, 11, 0, 7); g.fill(); g.restore();
    g.lineWidth = 16; g.beginPath(); g.arc(128, 112, 82, 0, 7); g.stroke(); g.beginPath(); g.moveTo(70, 54); g.lineTo(186, 170); g.stroke();
    g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'NO SKATING', 128, 236, 220, 54); g.fillStyle = '#c8102e'; fitText(g, 'BY ORDER OF COUNCIL', 128, 284, 210, 24, FONT.body, '700');
  });
  const tape = at.get('tape', 256, 128, (g, w, h) => {
    g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8402a'; g.fillRect(0, 0, w, 26); g.fillStyle = '#f2a01a'; g.fillRect(0, 26, w, 10);
    g.fillStyle = '#1a2a8a'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'DO NOT TAPE OVER', 128, 78, 230, 34, FONT.hand);
  });
  const heli = at.get('heli', 512, 60, (g, w, h) => { g.fillStyle = '#2433c9'; g.fillRect(0, 0, w, h); nineDots(g, 150, 14, 16); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; fitText(g, 'NEWS 3', 205, 32, 200, 50); });
  A = { no, tape, heli, mat: signMaterial(at.texture()), body: actorMaterial({ rim: 0.3 }) };
  return A;
}
const cache = {};
function build(key, fn) {
  if (!cache[key]) { atlas(); const g = new Geo(), d = new Geo(); fn(g, d); cache[key] = { g: g.build(), d: d.count ? d.build() : null }; }
  const c = cache[key], root = new THREE.Group(), m = new THREE.Mesh(c.g, A.body); m.castShadow = true; root.add(m);
  if (c.d) root.add(new THREE.Mesh(c.d, A.mat));
  return root;
}
const both = (d, r, y, w, h, z) => {
  d.quad([-w / 2, y - h / 2, z], [w / 2, y - h / 2, z], [w / 2, y + h / 2, z], [-w / 2, y + h / 2, z], uvs(r));
  d.quad([w / 2, y - h / 2, -z], [-w / 2, y - h / 2, -z], [-w / 2, y + h / 2, -z], [w / 2, y + h / 2, -z], uvs(r));
};

export function makeSmash(kind) {
  return build(kind, (g, d) => {
    if (kind === 'sign') {
      g.set('#8a8f96', 0, { gloss: 0.5 }); g.cyl(0, 0, 0, 0.035, 0.035, 1.9, 6); g.set('#222'); g.cyl(0, 0, 0, 0.28, 0.22, 0.12, 10);
      g.set('#ddd'); g.cbox(0, 1.55, 0, 0.84, 1.04, 0.04); d.set([1, 1, 1], 0, { emit: 0.25 }); both(d, A.no, 1.55, 0.8, 1.0, 0.025);
    } else if (kind === 'cone') {
      g.set('#ff5a14', 0, { emit: 0.15 }); g.box(0, 0, 0, 0.42, 0.04, 0.42); g.cyl(0, 0.04, 0, 0.16, 0.03, 0.66, 10);
      g.set('#fff', 0, { emit: 0.2 }); g.cyl(0, 0.36, 0, 0.1, 0.075, 0.13, 10, '');
    } else {
      g.set('#2f5a3a'); g.cyl(0, 0.05, 0, 0.3, 0.38, 0.95, 4, 'b'); g.set('#c8302a'); g.push(0, 1.0, 0, 0); g.cyl(0, 0, 0, 0.42, 0.4, 0.07, 4, 'tb'); g.pop();
      g.set('#111'); g.rod([-0.3, 0.1, -0.25], [0.3, 0.1, -0.25], 0.1, 0.1, 8, 'tb');
    }
  });
}
export function makeTape() {
  return build('tape', (g, d) => {
    g.set('#17171c', 0, { gloss: 0.6 }); g.cbox(0, 0, 0, 0.75, 0.42, 0.11);
    g.set('#ffcc33', 0, { emit: 1.5 }); g.cbox(0, 0.215, 0, 0.77, 0.02, 0.12); g.cbox(0, -0.215, 0, 0.77, 0.02, 0.12);
    for (const s of [-1, 1]) for (const z of [-1, 1]) { g.set('#ddd', 0, { emit: 0.4 }); g.rod([s * 0.27, -0.1, z * 0.05], [s * 0.27, -0.1, z * 0.062], 0.06, 0.06, 10, 't'); }
    d.set([1, 1, 1], 0, { emit: 0.8 }); both(d, A.tape, 0.07, 0.5, 0.22, 0.06);
  });
}
export function canGeometry(gold) {
  const g = new Geo(), h = 0.5, r = 0.15;
  g.set('#d0d4da', 0, { gloss: 0.8 }); g.cyl(0, -h / 2, 0, r * 0.8, r, 0.05, 10, 'b'); g.cyl(0, h / 2 - 0.05, 0, r, r * 0.82, 0.05, 10, 't');
  g.set(gold ? '#ffc21a' : '#e0202c', 0, { gloss: 0.6, emit: gold ? 0.9 : 0.45 }); g.cyl(0, -h / 2 + 0.05, 0, r, r, h - 0.1, 10, '');
  g.set(gold ? '#2433c9' : '#ffffff', 0, { emit: 0.5 }); g.cyl(0, -0.05, 0, r * 1.03, r * 1.03, 0.1, 10, '');
  return g.build();
}
export function makeArrow(col) {
  return build('arrow' + col, g => {
    g.set(col, 0, { emit: 1.4 });
    g.push(0, 0, 0, 0, Math.PI); g.cyl(0, -0.6, 0, 0.45, 0, 0.6, 4, 'b'); g.pop();
    g.cyl(0, 0.6, 0, 0.18, 0.18, 0.5, 4);
  });
}
export function makeHeli() {
  const root = build('heli', (g, d) => {
    g.set('#f0f0f0', 0, { gloss: 0.6 }); g.ball(0, 0, 0, 1.2, 1.2, 2.3, 14, 10);
    g.set('#1a2230', 0, { gloss: 1 }); g.ball(0, 0.25, 1.0, 1.05, 0.85, 1.45, 12, 8);
    g.set('#2433c9', 0, { gloss: 0.5 }); g.rod([0, 0.3, -1.5], [0, 0.6, -6.5], 0.5, 0.18, 8, 't'); g.cbox(0, 1.2, -6.4, 0.1, 1.8, 0.9); g.cbox(0, 0.6, -5.2, 2.2, 0.08, 0.6);
    g.set('#333'); for (const s of [-1, 1]) { g.rod([s * 1.1, -1.5, -1.4], [s * 1.1, -1.5, 1.8], 0.06); g.rod([s * 1.1, -1.5, -0.7], [s * 0.7, -0.9, -0.7], 0.05); g.rod([s * 1.1, -1.5, 0.9], [s * 0.7, -0.9, 0.9], 0.05); }
    g.cyl(0, 1.1, 0, 0.15, 0.12, 0.6, 8); g.set('#ddd'); g.ball(0, 1.05, -0.4, 0.6, 0.4, 1.1);
    g.set('#222'); g.ball(0.5, -1.1, 1.6, 0.3);
    d.set([1, 1, 1], 0, { emit: 0.4 });
    for (const s of [-1, 1]) { const x = s * 1.22; d.quad([x, -0.55, s * 1.6], [x, -0.55, -s * 1.6], [x, -0.15, -s * 1.6], [x, -0.15, s * 1.6], uvs(A.heli)); }
  });
  const rotor = build('rotor', g => { g.set('#1c1c1c'); g.cbox(0, 0, 0, 11, 0.04, 0.35); g.cbox(0, 0, 0, 0.35, 0.04, 11); });
  rotor.position.y = 1.75; root.add(rotor);
  const tail = build('tailrotor', g => { g.set('#1c1c1c'); g.cbox(0, 0, 0, 0.04, 1.8, 0.18); g.cbox(0, 0, 0, 0.04, 0.18, 1.8); });
  tail.position.set(0.25, 0.9, -6.5); root.add(tail);
  return { root, rotor, tail };
}
export const propMaterial = () => atlas().body;
