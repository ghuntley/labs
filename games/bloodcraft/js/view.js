import * as THREE from 'three';
import { CLASSES, NPCS, T } from './tuning.js';

function mat(color, extras = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08, ...extras });
}

function heroMesh(cls, infused) {
  const c = CLASSES[cls].color;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.85, 4, 8), mat(0x5a3038));
  body.position.y = 0.95;
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.45, 7), mat(c, { roughness: 0.45, emissive: c, emissiveIntensity: 0.18 }));
  cloak.position.y = 0.85;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mat(0xe8c4a8));
  head.position.y = 1.72;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), mat(0x2a1010));
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.09, 1.76, 0.22);
  eyeR.position.set(0.09, 1.76, 0.22);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 12), mat(infused ? 0xff3355 : 0xd4a017, { emissive: infused ? 0x661122 : 0x332200, emissiveIntensity: 0.6 }));
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 1.15;
  g.add(body, cloak, head, trim, eyeL, eyeR);
  g.userData.cloak = cloak;
  return g;
}

function mobMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'wolf') {
    const fur = mat(0x8a3840);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 3, 6), fur);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.52;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), fur);
    head.position.set(0, 0.62, 0.55);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 6), mat(0x5a2428));
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.55, 0.78);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), mat(0xffee88, { emissive: 0xffcc44, emissiveIntensity: 1.2 }));
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.1, 0.7, 0.72);
    eyeR.position.set(0.1, 0.7, 0.72);
    for (const x of [-0.18, 0.18]) for (const z of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.38, 5), fur);
      leg.position.set(x, 0.19, z);
      g.add(leg);
    }
    g.add(body, head, snout, eyeL, eyeR);
  } else if (kind === 'bog') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), mat(0x6b2d8a, { emissive: 0x3a1058, emissiveIntensity: 0.7, transparent: true, opacity: 0.9 }));
    core.position.y = 1.1;
    g.add(core);
  } else if (kind === 'golem') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.8), mat(0x5a4038));
    body.position.y = 0.85;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.1), mat(0xff3355, { emissive: 0xaa1122, emissiveIntensity: 1 }));
    rune.position.set(0, 1.05, 0.42);
    g.add(body, rune);
  } else if (kind === 'guard') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1, 4, 8), mat(0x3a1820));
    body.position.y = 1;
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.4, 6), mat(0x88715a));
    helm.position.y = 1.85;
    g.add(body, helm);
  } else {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 3.2, 8), mat(0x2a0c14, { emissive: 0x4a0810, emissiveIntensity: 0.35 }));
    body.position.y = 1.7;
    const crown = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 6, 10), mat(0xff2244, { emissive: 0xff1133, emissiveIntensity: 1.1 }));
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 3.4;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), mat(0xffeeaa, { emissive: 0xffcc66, emissiveIntensity: 1.4 }));
    eye.position.set(0, 2.3, 1.15);
    g.add(body, crown, eye);
  }
  return g;
}

function house(x, z, w, d, h, color) {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  walls.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.4, 4), mat(0x4a1420));
  roof.position.y = h + 0.6;
  roof.rotation.y = Math.PI / 4;
  g.add(walls, roof);
  g.position.set(x, 0, z);
  return g;
}

export function createView(canvas, settings) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.quality !== 'low', alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 1 : 1.6));
  renderer.shadowMap.enabled = settings.quality !== 'low';
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3a1822);
  scene.fog = new THREE.FogExp2(0x3a1820, 0.012);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 180);
  scene.add(new THREE.HemisphereLight(0xffd8cc, 0x3a1820, 1.15));
  const sun = new THREE.DirectionalLight(0xffc8a0, 1.45);
  sun.position.set(18, 28, 10);
  sun.castShadow = settings.quality !== 'low';
  scene.add(sun);
  const moon = new THREE.PointLight(0xff3355, 1.4, 40);
  moon.position.set(0, 8, -56);
  scene.add(moon);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(78, 48), mat(0x4a3028));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const town = new THREE.Mesh(new THREE.CircleGeometry(14, 24), mat(0x3a2820));
  town.rotation.x = -Math.PI / 2;
  town.position.y = 0.02;
  scene.add(town);
  const copse = new THREE.Mesh(new THREE.CircleGeometry(16, 20), mat(0x3a1218));
  copse.rotation.x = -Math.PI / 2;
  copse.position.set(0, 0.02, 34);
  scene.add(copse);
  const fen = new THREE.Mesh(new THREE.CircleGeometry(14, 20), mat(0x241828));
  fen.rotation.x = -Math.PI / 2;
  fen.position.set(34, 0.03, 0);
  scene.add(fen);
  const ridge = new THREE.Mesh(new THREE.CircleGeometry(14, 20), mat(0x3a2a22));
  ridge.rotation.x = -Math.PI / 2;
  ridge.position.set(-36, 0.04, 0);
  scene.add(ridge);
  const keep = new THREE.Mesh(new THREE.CircleGeometry(16, 20), mat(0x220810));
  keep.rotation.x = -Math.PI / 2;
  keep.position.set(0, 0.03, -56);
  scene.add(keep);

  scene.add(house(-8, 3, 4, 3.4, 2.6, 0x4a3028));
  scene.add(house(8, 2, 3.6, 3.2, 2.4, 0x3e2824));
  scene.add(house(-7, -6, 3.8, 3, 2.5, 0x45302a));
  scene.add(house(7.5, -6.5, 4.2, 3.4, 2.8, 0x3a2420));
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.7, 10), mat(0x5a5048));
  well.position.y = 0.35;
  scene.add(well);
  const innSign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.1), mat(0xd4a017, { emissive: 0x664400, emissiveIntensity: 0.4 }));
  innSign.position.set(-5.5, 2.4, 3.4);
  scene.add(innSign);

  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 18 + (i % 5) * 3;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.4, 5), mat(0x3a2418));
    trunk.position.y = 0.7;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 6), mat(i % 2 ? 0x4a1820 : 0x2a2018));
    crown.position.y = 2.3;
    tree.add(trunk, crown);
    tree.position.set(Math.cos(a) * r, 0, Math.sin(a) * r + 8);
    scene.add(tree);
  }
  for (let i = 0; i < 8; i++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + (i % 3) * 0.3, 0), mat(0x5a4a42));
    rock.position.set(-38 + (i % 4) * 3, 0.4, -6 + Math.floor(i / 4) * 8);
    scene.add(rock);
  }
  const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 5, 7), mat(0x3a2024));
  pillarL.position.set(-5, 2.5, -50);
  const pillarR = pillarL.clone();
  pillarR.position.x = 5;
  scene.add(pillarL, pillarR);
  const mural = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.2), mat(0x6a2030, { emissive: 0x401018, emissiveIntensity: 0.5 }));
  mural.position.set(-2.2, 1.3, -7.2);
  scene.add(mural);

  const telegraph = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 3.4, 24),
    new THREE.MeshBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0.0, side: THREE.DoubleSide }),
  );
  telegraph.rotation.x = -Math.PI / 2;
  telegraph.position.y = 0.06;
  scene.add(telegraph);

  let hero = heroMesh(0, false);
  let heroKey = '0:0';
  scene.add(hero);
  const npcMeshes = NPCS.map(n => {
    const m = heroMesh(2, false);
    m.position.set(n.x, 0, n.z);
    m.scale.setScalar(0.92);
    scene.add(m);
    return m;
  });
  let mobMeshes = [];
  let botMeshes = [];
  const lootMeshes = [];
  const peerMeshes = new Map();

  const cam = { x: 0, y: 6, z: 10 };
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  function ensureMobs(g) {
    if (mobMeshes.length === g.mobs.length) return;
    for (const m of mobMeshes) scene.remove(m);
    mobMeshes = g.mobs.map(mob => {
      const mesh = mobMesh(mob.kind);
      scene.add(mesh);
      return mesh;
    });
  }
  function ensureBots(g) {
    if (botMeshes.length === g.bots.length) return;
    botMeshes = g.bots.map(b => {
      const mesh = heroMesh(b.cls, false);
      scene.add(mesh);
      return mesh;
    });
  }

  function draw(g, dt) {
    ensureMobs(g);
    ensureBots(g);
    const h = g.hero;
    const key = `${h.cls}:${h.infuse}`;
    if (key !== heroKey) {
      scene.remove(hero);
      hero = heroMesh(h.cls, h.infuse);
      scene.add(hero);
      heroKey = key;
    }
    hero.position.set(h.x, 0, h.z);
    hero.rotation.y = h.yaw;
    hero.visible = !h.dead;
    const bob = Math.sin(g.time * 8) * (Math.hypot(h.vx, h.vz) > 0.4 ? 0.06 : 0.02);
    hero.position.y = bob;
    if (hero.userData.cloak) hero.userData.cloak.rotation.y = Math.sin(g.time * 2) * 0.08;

    g.mobs.forEach((m, i) => {
      const mesh = mobMeshes[i];
      mesh.visible = !m.dead;
      mesh.position.set(m.x, m.kind === 'bog' ? Math.sin(g.time * 2 + i) * 0.15 : 0, m.z);
      mesh.rotation.y = m.yaw;
      mesh.traverse(ch => {
        if (ch.isMesh && ch.material?.emissive) {
          ch.material.emissiveIntensity = m.flash > 0 ? 1.6 : (m.kind === 'boss' ? 0.5 : 0.2);
        }
      });
    });
    g.bots.forEach((b, i) => {
      const mesh = botMeshes[i];
      mesh.visible = !b.dead;
      mesh.position.set(b.x, 0, b.z);
      mesh.rotation.y = b.yaw;
    });
    npcMeshes.forEach((m, i) => {
      m.position.y = Math.sin(g.time * 1.6 + i) * 0.03;
    });

    while (lootMeshes.length < g.loot.length) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat(0xffcc66, { emissive: 0xaa7722, emissiveIntensity: 0.8 }));
      scene.add(gem);
      lootMeshes.push(gem);
    }
    lootMeshes.forEach((mesh, i) => {
      const drop = g.loot[i];
      mesh.visible = !!drop;
      if (drop) {
        mesh.position.set(drop.x, 0.5 + Math.sin(g.time * 3) * 0.1, drop.z);
        mesh.rotation.y += dt;
      }
    });

    const seen = new Set();
    for (const [id, peer] of g.peers) {
      seen.add(id);
      let mesh = peerMeshes.get(id);
      if (!mesh) {
        mesh = heroMesh(peer.cls ?? 0, false);
        scene.add(mesh);
        peerMeshes.set(id, mesh);
      }
      mesh.position.set(peer.x, 0, peer.z);
      mesh.rotation.y = peer.yaw;
      mesh.visible = peer.hp > 0;
    }
    for (const [id, mesh] of peerMeshes) if (!seen.has(id)) { scene.remove(mesh); peerMeshes.delete(id); }

    const boss = g.mobs[16];
    telegraph.position.set(boss.x, 0.06, boss.z);
    const warn = g.bossCast && settings.flash > 0;
    telegraph.material.opacity = warn ? 0.25 + settings.flash * 0.45 : 0;
    telegraph.scale.setScalar(g.bossCast === 2 ? 1.6 : g.bossCast === 3 ? 2.1 : 1.2);
    telegraph.material.color.set(g.bossCast === 3 ? 0xffcc66 : 0xff3355);

    const dist = T.cameraDistM;
    const pitch = g.camPitch;
    const yaw = g.camYaw;
    const focus = g.hero;
    const shake = settings.shake * g.shake;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake * 0.6;
    const tx = focus.x - Math.sin(yaw) * dist * Math.cos(pitch);
    const tz = focus.z - Math.cos(yaw) * dist * Math.cos(pitch);
    const ty = T.cameraHeightM + Math.sin(pitch) * dist * 0.7;
    const k = 1 - Math.exp(-T.cameraLag * dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.z += (tz - cam.z) * k;
    camera.position.set(cam.x + sx, cam.y + sy, cam.z);
    camera.lookAt(focus.x, 1.55, focus.z);
    renderer.render(scene, camera);
  }

  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * canvas.clientHeight, behind: v.z > 1 };
  }

  return { draw, resize, project, renderer };
}
