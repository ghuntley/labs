// The Nullarbor at night, built from primitives and canvas textures.
import * as THREE from "three";
import { tuning } from "./tuning.js";

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const glow = (color) => new THREE.MeshBasicMaterial({ color });

// Sky ------------------------------------------------------------------------

export function sky() {
  const map = canvasTex(2048, 1024, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h / 2);
    grad.addColorStop(0, "#02030a");
    grad.addColorStop(0.75, "#070b1c");
    grad.addColorStop(1, "#1a1d33");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#0c0f1e";
    g.fillRect(0, h / 2, w, h / 2);
    // The Milky Way: a tilted band of haze, star dust and dark rifts.
    const band = (x) => h * 0.37 + Math.sin((x / w) * TAU + 0.6) * h * 0.08;
    g.globalCompositeOperation = "lighter";
    for (let x = 0; x < w; x += 2) {
      const y = band(x), lg = g.createLinearGradient(0, y - 70, 0, y + 70);
      lg.addColorStop(0, "rgba(150,170,230,0)");
      lg.addColorStop(0.5, "rgba(190,200,240,0.16)");
      lg.addColorStop(1, "rgba(150,170,230,0)");
      g.fillStyle = lg;
      g.fillRect(x, y - 70, 2, 140);
    }
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * w, y = band(x) + (Math.random() - 0.5) * rnd(20, 140);
      const r = rnd(6, 34), a = rnd(0.02, 0.06);
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      const warm = Math.random() < 0.4;
      rg.addColorStop(0, warm ? `rgba(255,220,190,${a})` : `rgba(180,200,255,${a})`);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 14000; i++) {
      const x = Math.random() * w, y = band(x) + (Math.random() - 0.5) * (Math.random() * 120);
      g.fillStyle = `rgba(255,255,255,${rnd(0.15, 0.6)})`;
      g.fillRect(x, y, 1, 1);
    }
    g.globalCompositeOperation = "source-over";
    for (let i = 0; i < 300; i++) {
      const x = Math.random() * w, y = band(x) + rnd(-8, 8);
      g.fillStyle = "rgba(4,5,12,0.18)";
      g.beginPath();
      g.ellipse(x, y, rnd(10, 40), rnd(3, 8), 0.3, 0, TAU);
      g.fill();
    }
    // Field stars, a few bright with a hint of colour.
    for (let i = 0; i < 9000; i++) {
      const y = Math.random() ** 1.3 * h * 0.5, s = Math.random();
      g.fillStyle = s > 0.995 ? "#cfe0ff" : s > 0.99 ? "#ffe2b8" : `rgba(255,255,255,${rnd(0.2, 0.9)})`;
      const z = s > 0.99 ? 2.5 : s > 0.9 ? 1.6 : 1;
      g.fillRect(Math.random() * w, y, z, z);
    }
    // Horizon glow to meet the fog.
    const hz = g.createLinearGradient(0, h * 0.42, 0, h * 0.5);
    hz.addColorStop(0, "rgba(20,24,44,0)");
    hz.addColorStop(1, "rgba(20,24,44,1)");
    g.fillStyle = hz;
    g.fillRect(0, h * 0.42, w, h * 0.08);
  });
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  mesh.renderOrder = -1;

  // Moon with maria and a soft halo.
  const moonTex = canvasTex(256, 256, (g, w) => {
    g.fillStyle = "#f4f0e2";
    g.fillRect(0, 0, w, w);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(120,120,130,${rnd(0.08, 0.25)})`;
      g.beginPath();
      g.arc(rnd(0, w), rnd(0, w), rnd(6, 40), 0, TAU);
      g.fill();
    }
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16), new THREE.MeshBasicMaterial({ map: moonTex, fog: false }));
  const dir = new THREE.Vector3(-0.45, 0.32, -0.83).normalize();
  moon.position.copy(dir).multiplyScalar(820);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTex(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
      r.addColorStop(0, "rgba(220,230,255,0.6)");
      r.addColorStop(1, "rgba(220,230,255,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
    }),
    fog: false, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(220);
  halo.position.copy(moon.position);
  mesh.add(moon, halo);
  return { mesh, moonDir: dir };
}

// Ground and road ---------------------------------------------------------------

export const ROAD_HALF = 4;
export const TILE = 16;

export function ground() {
  const dirt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#7a3b1f";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) {
      const v = Math.random();
      g.fillStyle = v < 0.5 ? `rgba(160,80,40,${rnd(0.1, 0.4)})` : v < 0.8 ? `rgba(50,22,12,${rnd(0.1, 0.4)})` : `rgba(210,170,120,${rnd(0.1, 0.3)})`;
      g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4));
    }
  }, true);
  dirt.repeat.set(800 / TILE, 800 / TILE);
  const plain = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), std("#c9714a", { map: dirt, roughness: 1 }));
  plain.rotation.x = -Math.PI / 2;

  const shoulderTex = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = "#a8603a";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "230,190,150" : "60,30,20"},0.4)`;
      g.fillRect(rnd(0, w), rnd(0, h), 1.5, 1.5);
    }
  }, true);
  shoulderTex.repeat.set(4, 800 / 4);
  const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2 + 4, 800), std("#ffffff", { map: shoulderTex, roughness: 1 }));
  shoulder.rotation.x = -Math.PI / 2;
  shoulder.position.y = 0.03;

  // 12 m of bitumen per tile: dashed centre line, solid edge lines.
  const roadTex = canvasTex(256, 384, (g, w, h) => {
    g.fillStyle = "#2b2a2c";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "90,88,92" : "18,18,20"},0.5)`;
      g.fillRect(rnd(0, w), rnd(0, h), 2, 2);
    }
    g.fillStyle = "#e9e4d6";
    g.fillRect(10, 0, 7, h);
    g.fillRect(w - 17, 0, 7, h);
    g.fillRect(w / 2 - 4, 0, 8, h * 0.4);
  }, true);
  roadTex.repeat.set(1, 800 / 12);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 800), std("#ffffff", { map: roadTex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.07;

  const group = new THREE.Group();
  group.add(plain, shoulder, road);
  return {
    group,
    follow(z) {
      plain.position.z = Math.round(z / TILE) * TILE;
      shoulder.position.z = Math.round(z / 4) * 4;
      road.position.z = Math.round(z / 12) * 12;
    },
  };
}

// Recycled roadside scatter: saltbush, rocks, guide posts. One draw call each.
export function scatter() {
  const group = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const sets = [];
  const add = (geo, mat, count, span, place) => {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const zs = new Float32Array(count);
    const put = (i, z) => {
      const o = place(i);
      zs[i] = z;
      p.set(o.x, o.y ?? 0, z);
      q.setFromEuler(new THREE.Euler(0, o.ry ?? 0, 0));
      s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? o.sx ?? 1);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      if (o.color) mesh.setColorAt(i, o.color);
    };
    for (let i = 0; i < count; i++) put(i, 40 - (i / count) * span);
    mesh.frustumCulled = false;
    group.add(mesh);
    sets.push({ mesh, zs, span, put });
  };
  const side = () => (Math.random() < 0.5 ? -1 : 1);
  const bushCol = [new THREE.Color("#7d8a72"), new THREE.Color("#94977a"), new THREE.Color("#5f6f5c"), new THREE.Color("#a59c7a")];
  add(new THREE.IcosahedronGeometry(1, 1), std("#ffffff", { flatShading: true }), 700, 500, () => {
    const k = rnd(0.4, 1.1);
    return { x: side() * rnd(ROAD_HALF + 3, 120), y: k * 0.3, sx: k * rnd(0.9, 1.4), sy: k * 0.7, sz: k, ry: rnd(0, 6), color: bushCol[Math.floor(rnd(0, 4))] };
  });
  add(new THREE.DodecahedronGeometry(0.5, 0), std("#8a5034", { flatShading: true }), 160, 500, () => {
    const k = rnd(0.2, 1);
    return { x: side() * rnd(ROAD_HALF + 2.5, 80), y: k * 0.15, sx: k, sy: k * 0.5, ry: rnd(0, 6) };
  });
  // Guide posts every 40 m with reflectors that catch the headlights.
  const post = new THREE.BoxGeometry(0.12, 1.1, 0.12);
  post.translate(0, 0.55, 0);
  const posted = (i) => ({ x: (i % 2 ? -1 : 1) * (ROAD_HALF + 1.6) });
  add(post, std("#efeee8"), 40, 800, posted);
  const refl = new THREE.BoxGeometry(0.08, 0.14, 0.13);
  refl.translate(0, 0.95, 0);
  add(refl, new THREE.MeshStandardMaterial({ color: "#ff3a1c", emissive: "#ff2a10", emissiveIntensity: 0.4 }), 40, 800, posted);
  // Posts must stay paired on the 40 m grid.
  for (const set of sets.slice(2)) for (let i = 0; i < set.zs.length; i++) set.put(i, -Math.floor(i / 2) * 40);
  return {
    group,
    update(z) {
      for (const set of sets) {
        let dirty = false;
        for (let i = 0; i < set.zs.length; i++) {
          if (set.zs[i] > z + 30) {
            set.put(i, set.zs[i] - set.span);
            dirty = true;
          }
        }
        if (dirty) {
          set.mesh.instanceMatrix.needsUpdate = true;
          if (set.mesh.instanceColor) set.mesh.instanceColor.needsUpdate = true;
        }
      }
    },
  };
}

// Signs ------------------------------------------------------------------------

function silhouette(g, kind, x, y, k) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = "#111";
  const e = (ex, ey, rx, ry, r = 0) => { g.beginPath(); g.ellipse(ex, ey, rx, ry, r, 0, TAU); g.fill(); };
  if (kind === "roo") {
    e(0, 0, 22, 34, 0.5); e(22, -36, 10, 8, 0.3); e(16, -48, 3, 9, -0.3); e(-30, 30, 38, 6, 0.5);
    e(10, 30, 26, 7, 0.1); e(14, -8, 10, 3, 0.8);
  } else if (kind === "wombat") {
    e(0, 10, 40, 24); e(38, 4, 16, 13); e(40, -10, 4, 6);
    g.fillRect(-28, 26, 12, 16); g.fillRect(16, 26, 12, 16);
  } else {
    e(0, 0, 38, 18); e(-4, -16, 20, 14); g.fillRect(-30, 10, 8, 40); g.fillRect(-14, 10, 8, 40); g.fillRect(14, 10, 8, 40); g.fillRect(26, 10, 8, 40);
    g.beginPath(); g.moveTo(30, -4); g.quadraticCurveTo(60, -10, 56, -44); g.lineTo(46, -44); g.quadraticCurveTo(48, -16, 26, 8); g.fill();
    e(58, -46, 12, 6);
  }
  g.restore();
}

const SIGNS = [
  { kind: "diamond", animal: "roo", text: "NEXT 50 km" },
  { kind: "diamond", animal: "wombat", text: "NEXT 20 km" },
  { kind: "diamond", animal: "camel", text: "NEXT 77 km" },
  { kind: "green", lines: ["NEXT FUEL", "200 km"] },
  { kind: "blue", lines: ["90 MILE", "STRAIGHT", "146.6 km"] },
  { kind: "green", lines: ["EUCLA 312", "PERTH 1426"] },
  { kind: "white", lines: ["DROWSY", "DRIVERS", "DIE"] },
];

function signTexture(sg) {
  return canvasTex(256, 256, (g, w, h) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (sg.kind === "diamond") {
      g.fillStyle = "#f2c200";
      g.strokeStyle = "#111";
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(w / 2, 8); g.lineTo(w - 8, h / 2 - 20); g.lineTo(w / 2, h - 48); g.lineTo(8, h / 2 - 20); g.closePath();
      g.fill(); g.stroke();
      silhouette(g, sg.animal, w / 2 - 6, h / 2 - 20, 1.2);
      g.fillStyle = "#f2c200";
      g.fillRect(40, h - 44, w - 80, 40);
      g.strokeRect(40, h - 44, w - 80, 40);
      g.fillStyle = "#111";
      g.font = "bold 26px sans-serif";
      g.fillText(sg.text, w / 2, h - 23);
      return;
    }
    const bg = { green: "#0d6b3a", blue: "#1b4f9c", white: "#f4f4f0" }[sg.kind];
    g.fillStyle = bg;
    g.fillRect(8, 40, w - 16, h - 80);
    g.strokeStyle = sg.kind === "white" ? "#c00" : "#fff";
    g.lineWidth = 6;
    g.strokeRect(14, 46, w - 28, h - 92);
    g.fillStyle = sg.kind === "white" ? "#c00" : "#fff";
    g.font = "bold 34px sans-serif";
    sg.lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (sg.lines.length - 1) / 2) * 42));
  });
}

export function signs() {
  const mats = SIGNS.map((sg) => {
    const map = signTexture(sg);
    return new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.5, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.08, roughness: 0.4 });
  });
  const plate = new THREE.PlaneGeometry(2.4, 2.4);
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.2);
  const poleMat = std("#9a9a9a", { metalness: 0.6 });
  const list = [];
  const group = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 1.1;
    const face = new THREE.Mesh(plate, mats[0]);
    face.position.y = 3;
    g.add(pole, face);
    g.position.set(-(ROAD_HALF + 3), 0, -200 - i * 300);
    g.rotation.y = 0.15;
    group.add(g);
    list.push({ g, face });
  }
  let k = 0;
  return {
    group,
    update(z) {
      for (const s of list) {
        if (s.g.position.z > z + 20) {
          s.g.position.z -= 1200;
          s.face.material = mats[k++ % mats.length];
        }
      }
    },
  };
}

// The ute -------------------------------------------------------------------------

export function ute() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = std("#e7e2d6", { roughness: 0.5, emissive: "#2c2a26" });
  const dirty = std("#9c5a38", { roughness: 1 });
  const black = std("#151515", { roughness: 0.7 });
  const chrome = std("#c8c8c8", { metalness: 0.3, roughness: 0.3 });
  const glass = std("#0c1220", { roughness: 0.1, metalness: 0.6 });
  const box = (w, h, l, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    m.position.set(x, y, z);
    body.add(m);
    return m;
  };
  box(1.86, 0.5, 4.9, paint, 0, 0.82, 0); // Lower body.
  box(1.88, 0.22, 4.92, dirty, 0, 0.6, 0); // Red dust along the sills.
  box(1.8, 0.16, 1.25, paint, 0, 1.12, -1.8); // Bonnet.
  box(1.76, 0.68, 1.6, paint, 0, 1.4, -0.45); // Cab.
  const ws = box(1.66, 0.55, 0.06, glass, 0, 1.42, -1.27);
  ws.rotation.x = -0.45;
  box(1.78, 0.42, 1.5, glass, 0, 1.44, -0.45).scale.set(1.002, 1, 0.9);
  box(1.8, 0.5, 0.08, paint, 0, 1.32, 2.42); // Tailgate.
  box(0.08, 0.5, 2.05, paint, 0.88, 1.32, 1.4);
  box(0.08, 0.5, 2.05, paint, -0.88, 1.32, 1.4);
  box(0.6, 0.45, 0.35, std("#2f6b3a"), 0.45, 1.3, 1.2); // Jerry can.
  const spare = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 16), black);
  spare.position.set(-0.4, 1.2, 1.9);
  spare.rotation.x = Math.PI / 2;
  body.add(spare);
  box(1.2, 0.28, 0.5, std("#3b4f2a"), -0.2, 1.22, 0.9); // Swag.
  box(1.9, 0.18, 0.2, chrome, 0, 0.62, 2.5); // Rear bar.

  // Roo bar: hoop and uprights.
  const bar = new THREE.Group();
  const tube = (len, x, y, z, rz = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 8), black);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    bar.add(m);
  };
  tube(1.9, 0, 1.15, 0, Math.PI / 2);
  tube(1.9, 0, 0.62, 0, Math.PI / 2);
  for (const x of [-0.5, 0.5]) tube(0.95, x, 0.85, 0.12, 0, -0.25);
  for (const x of [-0.95, 0.95]) tube(0.6, x, 0.9, 0);
  bar.position.z = -2.6;
  body.add(bar);

  const lens = new THREE.MeshBasicMaterial({ color: "#fff6dc" });
  for (const x of [-0.66, 0.66]) box(0.34, 0.16, 0.05, lens, x, 0.92, -2.47);
  const tailMat = new THREE.MeshStandardMaterial({ color: "#400", emissive: "#ff1a10", emissiveIntensity: 0.8 });
  for (const x of [-0.82, 0.82]) box(0.18, 0.3, 0.06, tailMat, x, 1.05, 2.47);

  // Headlights: a spot for the beam plus lens flares.
  const beam = new THREE.SpotLight("#fff1d6", 300, 90, 0.5, 0.5, 1.2);
  beam.position.set(0, 1, -2.5);
  beam.target.position.set(0, 0, -30);
  body.add(beam, beam.target);
  const flare = new THREE.SpriteMaterial({
    map: canvasTex(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      r.addColorStop(0, "rgba(255,250,230,1)");
      r.addColorStop(0.3, "rgba(255,240,200,0.35)");
      r.addColorStop(1, "rgba(255,240,200,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    }),
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  for (const x of [-0.66, 0.66]) {
    const s = new THREE.Sprite(flare);
    s.position.set(x, 0.92, -2.55);
    s.scale.setScalar(0.9);
    body.add(s);
  }

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.32, 8);
  hubGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.85, -1.55], [0.85, -1.55], [-0.85, 1.5], [0.85, 1.5]]) {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(wheelGeo, black);
    tyre.add(new THREE.Mesh(hubGeo, chrome));
    w.add(tyre);
    w.position.set(x, 0.4, z);
    root.add(w);
    wheels.push({ w, tyre, front: z < 0 });
  }
  return { root, body, bar, beam, tailMat, wheels };
}

// Wildlife -------------------------------------------------------------------------

const eyeMat = new THREE.MeshBasicMaterial({ color: "#ffd27a" });
const eyeGeo = new THREE.SphereGeometry(0.045, 6, 4);
const ball = new THREE.SphereGeometry(1, 12, 8);
function part(parent, mat, sx, sy, sz, x, y, z, rx = 0) {
  const m = new THREE.Mesh(ball, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  parent.add(m);
  return m;
}
function eyes(parent, x, y, z) {
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.position.set(s * x, y, z);
    parent.add(e);
  }
}

const furRoo = std("#8f5d3f");
const furWom = std("#5c4a3b");
const furEmu = std("#4b4038", { flatShading: true });
const furCamel = std("#b78b57");
const legMat = std("#3a2f27");

// Each model faces -z; `rig` holds parts the animator bends.
export function animal(kind) {
  const g = new THREE.Group();
  const rig = new THREE.Group();
  g.add(rig);
  if (kind === "roo") {
    part(rig, furRoo, 0.32, 0.55, 0.38, 0, 1.0, 0.05, -0.5);
    part(rig, furRoo, 0.2, 0.24, 0.3, 0, 1.55, -0.32);
    part(rig, furRoo, 0.06, 0.16, 0.05, -0.1, 1.78, -0.22);
    part(rig, furRoo, 0.06, 0.16, 0.05, 0.1, 1.78, -0.22);
    part(rig, furRoo, 0.1, 0.1, 0.18, 0, 1.5, -0.55);
    const tail = part(rig, furRoo, 0.09, 0.09, 0.75, 0, 0.45, 0.75, -0.5);
    part(rig, furRoo, 0.14, 0.32, 0.2, -0.18, 0.55, 0.15, 0.6);
    part(rig, furRoo, 0.14, 0.32, 0.2, 0.18, 0.55, 0.15, 0.6);
    part(rig, legMat, 0.08, 0.05, 0.32, -0.18, 0.06, -0.05);
    part(rig, legMat, 0.08, 0.05, 0.32, 0.18, 0.06, -0.05);
    eyes(rig, 0.11, 1.6, -0.5);
    g.userData = { r: 0.45, tail };
  } else if (kind === "wombat") {
    part(rig, furWom, 0.45, 0.36, 0.7, 0, 0.36, 0);
    part(rig, furWom, 0.3, 0.26, 0.28, 0, 0.42, -0.72);
    eyes(rig, 0.14, 0.5, -0.96);
    g.userData = { r: 0.5 };
  } else if (kind === "emu") {
    part(rig, furEmu, 0.42, 0.45, 0.6, 0, 1.25, 0);
    part(rig, std("#6b6a7a"), 0.07, 0.5, 0.07, 0, 1.75, -0.45, 0.25);
    part(rig, std("#3a4a6a"), 0.1, 0.1, 0.16, 0, 2.25, -0.58);
    const l1 = part(rig, legMat, 0.05, 0.5, 0.05, -0.14, 0.5, 0);
    const l2 = part(rig, legMat, 0.05, 0.5, 0.05, 0.14, 0.5, 0);
    eyes(rig, 0.06, 2.28, -0.68);
    g.userData = { r: 0.45, legs: [l1, l2] };
  } else {
    part(rig, furCamel, 0.6, 0.55, 1.2, 0, 1.9, 0);
    part(rig, furCamel, 0.4, 0.45, 0.5, 0, 2.45, 0.05);
    part(rig, furCamel, 0.16, 0.7, 0.16, 0, 2.3, -1.35, -0.7);
    part(rig, furCamel, 0.18, 0.18, 0.4, 0, 2.75, -1.85);
    const legs = [];
    for (const [x, z] of [[-0.3, -0.8], [0.3, -0.8], [-0.3, 0.8], [0.3, 0.8]]) legs.push(part(rig, furCamel, 0.09, 0.75, 0.09, x, 0.75, z));
    eyes(rig, 0.12, 2.82, -2.05);
    g.userData = { r: 0.8, legs };
  }
  return g;
}

// Road train: prime mover plus three trailers, lit up like a Christmas tree.
export function roadTrain() {
  const g = new THREE.Group();
  const cabCol = ["#b3201b", "#e9e9e9", "#1f4fa0", "#d98a12"][Math.floor(rnd(0, 4))];
  const chrome = std("#d0d0d0", { metalness: 0.3, roughness: 0.3 });
  const add = (w, h, l, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  // Faces +z (it's coming at you).
  add(2.5, 2.2, 2.6, std(cabCol, { roughness: 0.5 }), 0, 2.4, 1.5);
  add(2.4, 1.2, 2, std(cabCol, { roughness: 0.5 }), 0, 1.6, 3.6);
  add(2.6, 1, 0.3, chrome, 0, 1, 4.7);
  add(2.0, 1.0, 0.05, std("#0c1220", { roughness: 0.1 }), 0, 3, 2.82);
  for (const x of [-1.15, 1.15]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8), chrome);
    st.position.set(x, 3.6, 0.3);
    g.add(st);
  }
  const sign = canvasTex(256, 64, (c, w, h) => {
    c.fillStyle = "#f2c200"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#111"; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = "#111"; c.font = "bold 40px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("ROAD TRAIN", w / 2, h / 2 + 2);
  });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.5), new THREE.MeshBasicMaterial({ map: sign }));
  sm.position.set(0, 3.75, 2.85);
  g.add(sm);
  const head = glow("#fff6dc");
  for (const x of [-0.95, 0.95]) add(0.4, 0.25, 0.05, head, x, 1.35, 4.62);
  const amber = glow("#ffa21a");
  for (const x of [-0.8, -0.3, 0.3, 0.8]) add(0.12, 0.08, 0.05, amber, x, 3.6, 2.83);
  const trailer = std("#9da3a8", { roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const z = -8.5 - i * 14;
    add(2.5, 2.8, 13, trailer, 0, 2.5, z);
    for (const x of [-1.27, 1.27]) add(0.04, 0.1, 12, amber, x, 1.2, z);
  }
  const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 2.4, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const tyre = std("#111");
  for (const z of [3.4, 0.2, -1.2, ...[0, 1, 2].flatMap((i) => [-13 - i * 14, -14.2 - i * 14])]) {
    const w = new THREE.Mesh(wheelGeo, tyre);
    w.position.set(0, 0.55, z);
    g.add(w);
  }
  // Headlight glare you can see from kilometres off.
  const glare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTex(64, 64, (c) => {
      const r = c.createRadialGradient(32, 32, 1, 32, 32, 32);
      r.addColorStop(0, "rgba(255,250,230,1)");
      r.addColorStop(0.25, "rgba(255,240,200,0.3)");
      r.addColorStop(1, "rgba(255,240,200,0)");
      c.fillStyle = r; c.fillRect(0, 0, 64, 64);
    }),
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  glare.scale.set(7, 3.5, 1);
  glare.position.set(0, 1.4, 4.9);
  g.add(glare);
  g.userData = { half: 26, len: 50 };
  return g;
}

// Roadhouse: forecourt, canopy, pumps, shop and a sign you can see for miles.
export function servo() {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.1, 44), std("#77726c", { roughness: 1 }));
  pad.position.set(-17, 0.03, 0);
  g.add(pad);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 18), std("#f2f2ee"));
  canopy.position.set(-12, 5, 0);
  g.add(canopy);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.25, 18.2), glow("#d22b2b"));
  strip.position.set(-12, 5.2, 0);
  g.add(strip);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(11, 17), glow("#fff8e0"));
  under.rotation.x = Math.PI / 2;
  under.position.set(-12, 4.69, 0);
  g.add(under);
  for (const [x, z] of [[-7, -8], [-17, -8], [-7, 8], [-17, 8]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 0.3), std("#ddd"));
    p.position.set(x, 2.5, z);
    g.add(p);
  }
  for (const z of [-4, 4]) {
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.7, 0.6), std("#c81e1e"));
    pump.position.set(-12, 0.85, z);
    g.add(pump);
  }
  const shop = new THREE.Mesh(new THREE.BoxGeometry(8, 3.4, 14), std("#c9b79c"));
  shop.position.set(-24, 1.7, 0);
  g.add(shop);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.6), glow("#ffd98a"));
  win.rotation.y = Math.PI / 2;
  win.position.set(-19.95, 1.6, 0);
  g.add(win);
  const signTex = canvasTex(256, 192, (c, w, h) => {
    c.fillStyle = "#0e2a5a"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffd23a"; c.font = "bold 42px sans-serif"; c.textAlign = "center";
    c.fillText("ROADHOUSE", w / 2, 60);
    c.fillStyle = "#fff"; c.font = "bold 30px sans-serif";
    c.fillText("FUEL · PIES", w / 2, 110);
    c.fillText("CHIKO ROLLS", w / 2, 155);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.75), new THREE.MeshBasicMaterial({ map: signTex, fog: false }));
  sign.position.set(-6.5, 9, -14);
  sign.rotation.y = 0.5;
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7.2, 0.3), std("#888"));
  pole.position.set(-6.5, 3.6, -14);
  g.add(sign, pole);
  return g;
}

// Dust kicked up behind the wheels: a recycled point cloud.
export function dust() {
  const N = 260;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: "#c07a50", size: 0.6, transparent: true, opacity: 0.25, depthWrite: false,
    map: canvasTex(32, 32, (c) => {
      const r = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      r.addColorStop(0, "rgba(255,255,255,1)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = r; c.fillRect(0, 0, 32, 32);
    }),
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let next = 0;
  return {
    points,
    emit(x, y, z, vx, vy, vz) {
      const i = next++ % N;
      pos.set([x, y, z], i * 3);
      vel.set([vx, vy, vz], i * 3);
      life[i] = 1.6;
    },
    update(dt) {
      const drag = Math.exp(-tuning.motion.dustDragPerSec * dt);
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) { pos[i * 3 + 1] = -50; continue; }
        life[i] -= dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
        vel[i * 3 + 1] += 0.4 * dt;
        vel[i * 3] *= drag;
        vel[i * 3 + 2] *= drag;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
