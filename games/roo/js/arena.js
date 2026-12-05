// Arenas: sky, ground, lights, props and a crowd of galahs and magpies.
import * as THREE from "three";

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const glow = (color) => new THREE.MeshBasicMaterial({ color });

function sign(text, { w = 2, h = 0.5, bg = "#c8102e", fg = "#fff", font = "900 110px Impact, 'Arial Black', sans-serif", lit = true } = {}) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = Math.round(1024 * (h / w));
  const g = c.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  const lines = text.split("\n");
  let size = parseInt(font.match(/(\d+)px/)[1], 10);
  const fit = () => g.font = font.replace(/\d+px/, size + "px");
  fit();
  while (lines.some((l) => g.measureText(l).width > c.width * 0.92) || size * lines.length > c.height * 0.9) { size -= 4; fit(); }
  lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * size * 1.05));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55 }) : new THREE.MeshBasicMaterial({ map: t }));
  return m;
}

function sky(top, bottom, sun, sunDir) {
  const g = new THREE.SphereGeometry(80, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) }, sun: { value: new THREE.Color(sun) }, dir: { value: sunDir.clone().normalize() } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 top, bottom, sun, dir; varying vec3 vP;
      void main(){ float h = clamp(vP.y * 1.6 + 0.12, 0.0, 1.0);
        vec3 c = mix(bottom, top, pow(h, 0.7));
        float s = max(dot(vP, dir), 0.0);
        c += sun * (pow(s, 64.0) * 1.5 + pow(s, 6.0) * 0.35);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  return new THREE.Mesh(g, m);
}

function gumTree(x, z, s = 1) {
  const t = new THREE.Group();
  const bark = std(0xd9d0c0);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.32 * s, 4 * s, 9), bark);
  trunk.position.y = 2 * s; trunk.rotation.z = 0.08;
  t.add(trunk);
  const leaf = std(0x3f5a3a);
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry((0.9 + Math.random() * 0.8) * s, 1), leaf);
    b.position.set((Math.random() - 0.5) * 3.2 * s, (3.6 + Math.random() * 1.8) * s, (Math.random() - 0.5) * 2.4 * s);
    b.scale.y = 0.6;
    t.add(b);
  }
  t.position.set(x, 0, z);
  return t;
}

function fence(radius, arc, color, lights) {
  const g = new THREE.Group();
  const n = Math.round(radius * arc * 2.2);
  const paling = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 1.6, 0.04), std(color), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const a = -arc / 2 + (i / (n - 1)) * arc - Math.PI / 2;
    e.set(0, -a - Math.PI / 2, 0);
    m.compose(new THREE.Vector3(Math.cos(a) * radius, 0.8 + (i % 2) * 0.03, Math.sin(a) * radius), q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
    paling.setMatrixAt(i, m);
    if (lights && i % 7 === 0) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow(0xfff4c0));
      l.position.set(Math.cos(a) * (radius - 0.05), 1.7, Math.sin(a) * (radius - 0.05));
      g.add(l);
    }
  }
  g.add(paling);
  return g;
}

function house(x, z, w, color) {
  const h = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, 2.6, 6), std(color));
  body.position.y = 1.3;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.8, 1.8, 4), std(0x2a2a30));
  roof.position.y = 3.5; roof.rotation.y = Math.PI / 4; roof.scale.z = 0.8;
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), glow(0xffd48a));
  win.position.set(0, 1.6, 3.01);
  h.add(body, roof, win);
  h.position.set(x, 0, z);
  h.lookAt(0, 0, 0);
  return h;
}

function hillsHoist(x, z) {
  const g = new THREE.Group();
  const metal = std(0x9aa0a6, { metalness: 0.7, roughness: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.1, 8), metal);
  pole.position.y = 1.05;
  g.add(pole);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 6), metal);
    arm.rotation.z = Math.PI / 2 - 0.12; arm.position.set(0, 2.15, 0);
    const pivot = new THREE.Group();
    pivot.rotation.y = (i * Math.PI) / 2;
    pivot.add(arm);
    g.add(pivot);
  }
  const towel = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0), std(0xffd200, { side: THREE.DoubleSide }));
  towel.position.set(0.7, 1.6, 0.02);
  const towel2 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.9), std(0x00843d, { side: THREE.DoubleSide }));
  towel2.position.set(-0.6, 1.65, 0.3);
  g.add(towel, towel2);
  g.position.set(x, 0, z);
  return g;
}

function esky(x, z, ry = 0) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.42), std(0x1565c0));
  box.position.y = 0.21;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.44), std(0xffffff));
  lid.position.y = 0.46;
  g.add(box, lid);
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  return g;
}

function table(x, z) {
  const g = new THREE.Group();
  const wood = std(0x8b5a2b);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2, 0.06, 0.8), wood);
  top.position.y = 0.75;
  g.add(top);
  for (const s of [-1, 1]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2, 0.05, 0.3), wood);
    bench.position.set(0, 0.45, s * 0.6);
    g.add(bench);
  }
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), std(0x0b6b2e, { metalness: 0.6, roughness: 0.3 }));
  can.position.set(0.3, 0.84, 0.1);
  g.add(can);
  g.position.set(x, 0, z);
  g.lookAt(0, 0, 0);
  return g;
}

function bird(kind) {
  const g = new THREE.Group();
  const galah = kind === "galah";
  const bodyM = std(galah ? 0x9ea3ab : 0x111111);
  const chestM = std(galah ? 0xe9658b : 0xf2f2f2);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), bodyM);
  body.scale.set(0.9, 0.85, 1.3);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), galah ? chestM : bodyM);
  chest.position.set(0, 0.01, 0.06);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), galah ? chestM : bodyM);
  head.position.set(0, 0.12, 0.09);
  const crest = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), galah ? std(0xffd3de) : chestM);
  crest.position.set(0, 0.17, 0.07);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 6), std(galah ? 0xe8e0c8 : 0xb8c0c8));
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.11, 0.17);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.18), galah ? bodyM : chestM);
  tail.position.set(0, -0.02, -0.17); tail.rotation.x = 0.4;
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.14), bodyM);
    w.geometry.translate(s * 0.1, 0, 0);
    w.position.set(s * 0.07, 0.03, 0);
    g.add(w);
    wings.push(w);
  }
  g.add(body, chest, head, crest, beak, tail);
  g.userData = { wings, head, kind };
  return g;
}

const ARENAS = {
  backyard: {
    name: "The Backyard, Dusk",
    sky: [0x223355, 0xe0905a, 0xffb070], sunDir: [-0.6, 0.08, -1], fog: 0x5a5060, ground: 0x2f4a26,
    hemi: [0x9ab0d0, 0x2a2a1a, 1.4], key: [0xffc89a, 2.2],
    props(g) {
      g.add(fence(11, 2.6, 0x8a5a3a, true));
      g.add(gumTree(-5, -8, 1.2), gumTree(7, -9.5, 0.9));
      g.add(house(-9, -16, 8, 0x8c7b6a), house(4, -18, 10, 0x6f6458), house(14, -14, 7, 0x7d6e5e));
      g.add(hillsHoist(5.5, -5));
      g.add(esky(-2.6, -2.2, 0.4));
      const ute = sign("BEWARE OF\nTHE ROO", { w: 1.2, h: 0.8, bg: "#f5d000", fg: "#111", lit: false });
      ute.position.set(-4, 1.1, -10.1);
      g.add(ute);
      return [[-6, 1.6, -9.7], [-4.5, 1.6, -10.3], [-3, 1.6, -10.7], [3, 1.6, -10.6], [4.2, 1.6, -10.2], [6, 1.6, -9.3], [7.5, 1.6, -8.4], [-7.5, 1.6, -8.4], [5.5, 2.2, -5.2], [6.6, 2.2, -4.6]];
    },
  },
  servo: {
    name: "Servo Forecourt, 2am",
    sky: [0x05060f, 0x1d1830, 0x334466], sunDir: [0.3, 0.6, -1], fog: 0x14121f, ground: 0x4a4a4e,
    hemi: [0x7a88c0, 0x221a10, 0.9], key: [0xe8f0ff, 2.6],
    props(g) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 7), std(0xffffff));
      canopy.position.set(0, 4.5, -3);
      const under = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 6.5), glow(0xf0f4ff));
      under.rotation.x = Math.PI / 2; under.position.set(0, 4.24, -3);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.05, 0.2, 7.05), glow(0xffc400));
      stripe.position.set(0, 4.62, -3);
      g.add(canopy, under, stripe);
      for (const x of [-5, 5]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.3, 0.4), std(0xdddddd));
        p.position.set(x, 2.15, -5.5);
        g.add(p);
        const bowser = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.6), std(0xd32f2f));
        bowser.position.set(x * 0.7, 0.85, -6);
        const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), glow(0x55ff88));
        disp.position.set(x * 0.7, 1.3, -5.69);
        g.add(bowser, disp);
      }
      const shop = new THREE.Mesh(new THREE.BoxGeometry(16, 3.6, 4), std(0x30343a));
      shop.position.set(0, 1.8, -13);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), glow(0xcfe8ff));
      glass.position.set(-1, 1.4, -10.99);
      g.add(shop, glass);
      const s1 = sign("SERVO 24/7", { w: 5, h: 1, bg: "#111", fg: "#ffcc00" });
      s1.position.set(0, 3.15, -10.98);
      const s2 = sign("PIES $4.50\nCHIKO ROLL $3", { w: 2.2, h: 1.1, bg: "#fff", fg: "#c00" });
      s2.position.set(4.8, 1.5, -10.97);
      const s3 = sign("UNLEADED 2.19\nDIESEL 2.39\nROO KICKS FREE", { w: 1.6, h: 1.6, bg: "#0a0a0a", fg: "#ff3b2f" });
      s3.position.set(-7.5, 3.2, -8);
      g.add(s1, s2, s3);
      g.add(esky(3.5, -4, -0.3));
      return [[-6.5, 4.8, -0.5], [-4.5, 4.8, -0.2], [-2, 4.8, 0.3], [2.5, 4.8, 0.3], [4.6, 4.8, -0.1], [6.4, 4.8, -0.6], [-1, 3.6, -11], [1.5, 3.6, -11]];
    },
  },
  pub: {
    name: "Royal Hotel Beer Garden",
    sky: [0x0b1030, 0x3a2050, 0xff6a3d], sunDir: [0.8, 0.05, -1], fog: 0x2a1c30, ground: 0x6b4a3a,
    hemi: [0xc0a0ff, 0x302010, 1.0], key: [0xffb36b, 2.4],
    props(g) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 5, 0.6), std(0x8a3b24));
      wall.position.set(0, 2.5, -11);
      g.add(wall);
      const s = sign("THE ROYAL HOTEL", { w: 7, h: 1.1, bg: "#1b3a1b", fg: "#f4d27a", font: "900 120px Georgia, serif" });
      s.position.set(0, 4, -10.68);
      const s2 = sign("PARMA NIGHT $22\nSCHOONERS $9\nNO THONGS AFTER 7\n(EXCEPT ROOS)", { w: 2.4, h: 1.6, bg: "#111", fg: "#fff" });
      s2.position.set(-6.5, 1.8, -10.68);
      const s3 = sign("MEAT TRAY RAFFLE 8PM", { w: 3, h: 0.6, bg: "#c8102e", fg: "#fff" });
      s3.position.set(6, 2.4, -10.68);
      g.add(s, s2, s3);
      for (const [x, z] of [[-6, -6], [6, -6], [-7.5, -1.5], [7.5, -1.5]]) g.add(table(x, z));
      const bulbs = new THREE.Group();
      for (let k = 0; k < 3; k++) for (let i = 0; i <= 20; i++) {
        const t = i / 20, x = -9 + 18 * t, z = -9 + k * 3;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), glow([0xffd27a, 0xff8a6a, 0x9ad0ff][i % 3]));
        b.position.set(x, 4.2 - Math.sin(t * Math.PI) * 0.9, z);
        bulbs.add(b);
      }
      g.add(bulbs);
      g.add(gumTree(-10, -7, 1));
      return [[-6.2, 0.95, -6], [-5.6, 0.95, -6.1], [6, 0.95, -6], [6.7, 0.95, -5.9], [-7.4, 0.95, -1.4], [7.4, 0.95, -1.6], [-3, 5.1, -11], [-1, 5.1, -11], [2, 5.1, -11], [4, 5.1, -11]];
    },
  },
  bunnings: {
    name: "Hardware Carpark Sausage Sizzle",
    sky: [0x3d7cc9, 0xbfe0ff, 0xfff4d0], sunDir: [0.5, 0.7, -0.6], fog: 0xb8d0e8, ground: 0x3c3f44,
    hemi: [0xdfefff, 0x3a3020, 1.6], key: [0xfff2dd, 2.8],
    props(g) {
      const store = new THREE.Mesh(new THREE.BoxGeometry(30, 7, 6), std(0x0d6b3a));
      store.position.set(0, 3.5, -20);
      g.add(store);
      const s = sign("SAUSAGE SIZZLE $3.50", { w: 4.4, h: 0.8, bg: "#c8102e", fg: "#fff" });
      s.position.set(-4, 2.3, -7.4);
      const s2 = sign("ONION ON TOP.\nNOT UP FOR DEBATE.", { w: 2.4, h: 0.9, bg: "#fff", fg: "#0d6b3a" });
      s2.position.set(3.5, 1.6, -7.9);
      const s3 = sign("LOWEST PRICES ARE JUST THE BEGINNING OF YOUR BEATING", { w: 14, h: 1.2, bg: "#0d6b3a", fg: "#fff" });
      s3.position.set(0, 5, -16.95);
      g.add(s, s2, s3);
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1, 4), std(0xc8102e));
      tent.position.set(-4, 3.1, -8.5); tent.rotation.y = Math.PI / 4;
      g.add(tent);
      for (const x of [-5.8, -2.2]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), std(0xcccccc));
        leg.position.set(x, 1.3, -7.6);
        g.add(leg);
      }
      const bbq = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.8), std(0x222222, { metalness: 0.5 }));
      bbq.position.set(-4, 0.45, -8.4);
      g.add(bbq);
      for (let i = 0; i < 8; i++) {
        const snag = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.18, 4, 8), std(0x7a3b1a, { roughness: 0.5 }));
        snag.rotation.z = Math.PI / 2;
        snag.position.set(-4.7 + i * 0.2, 0.93, -8.4 + (i % 2) * 0.15);
        g.add(snag);
      }
      for (let i = 0; i < 6; i++) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 4), glow(0xf0f0f0));
        line.rotation.x = -Math.PI / 2;
        line.position.set(-10 + i * 4, 0.01, -3);
        g.add(line);
      }
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.9), std(0xaaaaaa, { metalness: 0.8, roughness: 0.3, wireframe: true }));
      trolley.position.set(5, 0.7, -4);
      g.add(trolley, esky(-6.5, -5, 0.6));
      return [[-5.8, 2.75, -7.5], [-5, 3.4, -8.5], [-3, 3.4, -8.5], [-2.2, 2.75, -7.5], [5, 1.0, -4], [-8, 7.1, -20], [-3, 7.1, -20], [3, 7.1, -20], [8, 7.1, -20]];
    },
  },
  beach: {
    name: "Bondi at Sunset",
    sky: [0x2b3a7a, 0xff9a5a, 0xffd08a], sunDir: [0, 0.06, -1], fog: 0xd08a6a, ground: 0xe0c48a,
    hemi: [0xffd0b0, 0x806040, 1.3], key: [0xffb070, 2.6],
    props(g, t) {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 60, 80, 20), new THREE.MeshStandardMaterial({ color: 0x1f6a8a, roughness: 0.25, metalness: 0.2 }));
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, 0.02, -40);
      g.add(sea);
      this.sea = sea;
      for (const x of [-6, 6]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), std(0x777777));
        pole.position.set(x, 1.2, -9);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshStandardMaterial({ color: 0xffd200, side: THREE.DoubleSide }));
        flag.position.set(x + 0.4, 2.15, -9);
        const red = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.25), new THREE.MeshStandardMaterial({ color: 0xd50000, side: THREE.DoubleSide }));
        red.position.set(x + 0.4, 2.27, -8.99);
        g.add(pole, flag, red);
      }
      // The Big Thong, as is tradition for oversized regional landmarks.
      const thong = new THREE.Group();
      const sole = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 2.6, 6, 16), std(0x1e88e5));
      sole.scale.set(1, 1, 0.15);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 8, 24, Math.PI), std(0xffeb3b));
      strap.position.set(0, 0.6, 0.15);
      strap.rotation.x = -0.4;
      thong.add(sole, strap);
      thong.position.set(9, 2.6, -14);
      thong.rotation.set(0.2, -0.5, 0.25);
      g.add(thong);
      const s = sign("THE BIG THONG", { w: 3.5, h: 0.7, bg: "#ffeb3b", fg: "#1e3a8a" });
      s.position.set(9, 0.6, -12.2);
      s.rotation.y = -0.5;
      g.add(s);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), std(0xf5f5f5));
      tower.position.set(-9, 2.6, -13);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), std(0xf5f5f5));
      legs.position.set(-9, 0.8, -13);
      g.add(tower, legs, esky(-3, -3.5, 0.2));
      const umb = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.5, 12), std(0xff4081));
      umb.position.set(4, 2, -5);
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2, 6), std(0xffffff));
      up.position.set(4, 1, -5);
      g.add(umb, up);
      return [[-9.6, 3.8, -13], [-8.8, 3.8, -12.6], [-8.2, 3.8, -13.2], [4, 2.3, -5], [-3, 0.5, -3.5], [-6, 2.5, -9], [6, 2.5, -9]];
    },
    update(t) {
      if (!this.sea) return;
      const p = this.sea.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.3 + t * 1.5) * 0.15 + Math.cos(p.getY(i) * 0.6 - t) * 0.12);
      p.needsUpdate = true;
    },
  },
};

export class Arena {
  constructor(scene, kind) {
    const a = Object.create(ARENAS[kind]);
    this.def = a;
    this.name = a.name;
    this.group = new THREE.Group();
    scene.add(this.group);
    scene.fog = new THREE.Fog(a.fog, 14, 60);
    const sunDir = new THREE.Vector3(...a.sunDir);
    this.group.add(sky(a.sky[0], a.sky[1], a.sky[2], sunDir));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), std(a.ground, { roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);
    const hemi = new THREE.HemisphereLight(a.hemi[0], a.hemi[1], a.hemi[2]);
    const key = new THREE.DirectionalLight(a.key[0], a.key[1]);
    key.position.set(3, 7, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
    key.shadow.bias = -0.0008;
    const rim = new THREE.DirectionalLight(a.sky[2], 1.4);
    rim.position.set(sunDir.x * 10, 4, sunDir.z * 10);
    this.group.add(hemi, key, key.target, rim);
    const perches = a.props(this.group) ?? [];
    this.birds = perches.map((p, i) => {
      const b = bird(i % 3 === 2 ? "magpie" : "galah");
      b.position.set(...p);
      b.lookAt(0, p[1], 0);
      b.userData.home = b.position.clone();
      b.userData.phase = Math.random() * 10;
      b.userData.fly = 0;
      this.group.add(b);
      return b;
    });
  }

  // Big moment: the crowd takes off and squawks.
  scare(amount = 1) {
    for (const b of this.birds) if (Math.random() < amount) b.userData.fly = 1.2 + Math.random();
  }

  update(dt, t) {
    this.def.update?.call(this.def, t);
    for (const b of this.birds) {
      const u = b.userData;
      u.fly = Math.max(0, u.fly - dt);
      const f = u.fly > 0 ? Math.sin((u.fly / 2.2) * Math.PI) : 0;
      b.position.y = u.home.y + f * 1.4 + Math.abs(Math.sin(t * 3 + u.phase)) * 0.02;
      u.head.rotation.z = Math.sin(t * 1.3 + u.phase) * 0.4;
      u.head.position.y = 0.12 + (Math.sin(t * 5 + u.phase) > 0.95 ? -0.03 : 0);
      const flap = u.fly > 0 ? Math.sin(t * 40) * 0.9 : 0;
      u.wings[0].rotation.z = flap; u.wings[1].rotation.z = -flap;
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
    });
  }
}
