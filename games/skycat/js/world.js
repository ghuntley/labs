// Super Realistic 3D Skydiving World:
// - Custom Rayleigh/Mie Atmospheric Sky Dome + Sun Disc
// - Twin-Prop Skydiving Plane with spinning props & open rear ramp at 14,000 ft (Y=1400)
// - Instanced Volumetric-Feeling Cumulus Cloud Decks + Towering Thunderhead Anvil (Visual Weenie)
// - Coastal Island, Shimmering Ocean, Lighthouse, Airstrip & Bullseye Target at Y=0
// - Sightline Sky-Rings, Storm Supercharge Rings, Hot-Air Balloons, Thermals,
//   Target Drones, Loot Orbs, Storm Hazards, and Rubber-Banding Rivals
import * as THREE from "three";
import { LOOT_TIERS } from "./systems.js";

function makeOceanTex() {
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#0b3f6b";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const w = 8 + Math.random() * 20;
    ctx.fillStyle = i % 7 === 0 ? "rgba(165,225,255,0.16)" : i % 3 === 0 ? "rgba(8,42,74,0.28)" : "rgba(255,255,255,0.06)";
    ctx.fillRect(x, y, w, 1.6);
    if (x + w > 512) ctx.fillRect(x - 512, y, w, 1.6); // wrap seamlessly!
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBullseyeTex() {
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 512;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#2b4f33";
  ctx.fillRect(0, 0, 512, 512);
  const rings = [
    { r: 240, col: "#e8eef5" },
    { r: 185, col: "#1f6feb" },
    { r: 130, col: "#f7fafc" },
    { r: 80,  col: "#ff4d5a" },
    { r: 36,  col: "#ffbe3b" }
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(256, 256, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.col;
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(256, 16); ctx.lineTo(256, 496);
  ctx.moveTo(16, 256); ctx.lineTo(496, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBalloonTex(colA, colB) {
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 128;
  const ctx = cv.getContext("2d");
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colA : colB;
    ctx.fillRect((256 / stripes) * i, 0, 256 / stripes + 1, 128);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SKY_VERT = [
  "varying vec3 vWorldDir;",
  "void main() {",
  "  vec4 wp = modelMatrix * vec4(position, 1.0);",
  "  vWorldDir = normalize(position);",
  "  gl_Position = projectionMatrix * viewMatrix * wp;",
  "}"
].join("\n");

const SKY_FRAG = [
  "uniform vec3 uSunDir;",
  "varying vec3 vWorldDir;",
  "void main() {",
  "  vec3 d = normalize(vWorldDir);",
  "  float h = clamp(d.y, -0.25, 1.0);",
  "  vec3 zenith  = vec3(0.05, 0.19, 0.48);",
  "  vec3 midSky  = vec3(0.24, 0.56, 0.88);",
  "  vec3 horizon = vec3(0.84, 0.92, 0.99);",
  "  vec3 nadir   = vec3(0.07, 0.25, 0.44);",
  "  vec3 col = h >= 0.0",
  "    ? mix(horizon, mix(midSky, zenith, pow(h, 0.65)), pow(h, 0.42))",
  "    : mix(horizon, nadir, clamp(-h * 4.0, 0.0, 1.0));",
  "  float sunDot = max(dot(d, uSunDir), 0.0);",
  "  col += vec3(1.0, 0.82, 0.55) * pow(sunDot, 10.0) * 0.42;",
  "  col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9985, 0.9996, sunDot) * 2.2;",
  "  gl_FragColor = vec4(col, 1.0);",
  "}"
].join("\n");

export class SkyWorld {
  constructor(scene) {
    this.scene = scene;
    this.sunDir = new THREE.Vector3(0.55, 0.42, -0.72).normalize();

    this.rings = [];
    this.balloons = [];
    this.thermals = [];
    this.drones = [];
    this.loots = [];
    this.hazards = [];
    this.cloudZones = [];
    this.rivals = [];
    this.particles = [];
    this.projectiles = [];

    this.buildSkyDome();
    this.buildLighting();
    this.buildCoastAndLandmarks();
    this.buildPlane();
    this.buildCloudDecks();
    this.buildRivals();
    this.buildParticlePool();
  }

  buildSkyDome() {
    const geo = new THREE.SphereGeometry(4200, 32, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uSunDir: { value: this.sunDir.clone() } },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG
    });
    this.skyDome = new THREE.Mesh(geo, mat);
    this.scene.add(this.skyDome);
    this.scene.fog = new THREE.FogExp2(0x9ec8eb, 0.00026);
  }

  buildLighting() {
    this.sunLight = new THREE.DirectionalLight(0xfff3db, 2.7);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(1800);
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x88ccff, 0x264866, 1.25);
    this.scene.add(this.hemiLight);

    // Silhouette Readability: dedicated back/rim light that follows the Ragdoll cat
    this.rimLight = new THREE.DirectionalLight(0xa6ecff, 1.8);
    this.rimLight.position.set(-40, 1410, 60);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);
  }

  buildCoastAndLandmarks() {
    this.oceanTex = makeOceanTex();
    const ocean = new THREE.Mesh(
      new THREE.CircleGeometry(6800, 64),
      new THREE.MeshStandardMaterial({ map: this.oceanTex, roughness: 0.28, metalness: 0.28 })
    );
    ocean.rotation.x = -Math.PI / 2;
    this.scene.add(ocean);

    const islandGroup = new THREE.Group();
    const sand = new THREE.Mesh(
      new THREE.CylinderGeometry(360, 440, 6, 36),
      new THREE.MeshStandardMaterial({ color: 0xe7d2a5, roughness: 0.9 })
    );
    sand.position.y = 1.5;
    islandGroup.add(sand);

    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(310, 355, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0x3b7a44, roughness: 0.88 })
    );
    grass.position.y = 4.5;
    islandGroup.add(grass);

    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(36, 1.2, 260),
      new THREE.MeshStandardMaterial({ color: 0x2c323b, roughness: 0.85 })
    );
    runway.position.set(-140, 8.8, -20);
    islandGroup.add(runway);

    // Giant Glowing Bullseye Target at (0, 9.1, 0)
    this.bullseyePos = new THREE.Vector3(0, 9.1, 0);
    const bullseye = new THREE.Mesh(
      new THREE.CircleGeometry(105, 40),
      new THREE.MeshStandardMaterial({ map: makeBullseyeTex(), roughness: 0.7 })
    );
    bullseye.rotation.x = -Math.PI / 2;
    bullseye.position.set(0, 9.1, 0);
    islandGroup.add(bullseye);

    // Sightline light beacon from bullseye
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 24, 240, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffbe3b, transparent: true, opacity: 0.12,
        side: THREE.DoubleSide, depthWrite: false
      })
    );
    beacon.position.set(0, 128, 0);
    islandGroup.add(beacon);

    // Coastal Lighthouse (Visual Weenie)
    const lh = new THREE.Group();
    lh.position.set(220, 8.5, -135);
    const lhTower = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 13, 68, 16),
      new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.6 })
    );
    lhTower.position.y = 34;
    lh.add(lhTower);
    const lhStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(9, 11, 18, 16),
      new THREE.MeshStandardMaterial({ color: 0xd93838, roughness: 0.6 })
    );
    lhStripe.position.y = 38;
    lh.add(lhStripe);
    const lhLamp = new THREE.Mesh(
      new THREE.SphereGeometry(7.5, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe48f })
    );
    lhLamp.position.y = 72;
    lh.add(lhLamp);
    islandGroup.add(lh);

    const isle2 = new THREE.Mesh(
      new THREE.ConeGeometry(280, 140, 10),
      new THREE.MeshStandardMaterial({ color: 0x2f6840, roughness: 0.9 })
    );
    isle2.position.set(-720, 50, -560);
    islandGroup.add(isle2);

    this.scene.add(islandGroup);
  }

  buildPlane() {
    this.plane = new THREE.Group();
    this.plane.position.set(0, 1400, 0);

    const hullMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.35, metalness: 0.28 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e56a0, roughness: 0.4, metalness: 0.3 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.85, side: THREE.DoubleSide });

    const frontHull = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 12, 18), hullMat);
    frontHull.rotation.x = Math.PI / 2;
    frontHull.position.set(0, 1.4, -7);
    this.plane.add(frontHull);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.5, 18), trimMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 1.4, -15.2);
    this.plane.add(nose);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.25, 7.5), cabinMat);
    floor.position.set(0, -0.65, 2.2);
    this.plane.add(floor);

    const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 4.4), cabinMat);
    ramp.position.set(0, -1.05, 7.6);
    ramp.rotation.x = 0.22;
    this.plane.add(ramp);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 7.5), hullMat);
      wall.position.set(side * 1.9, 1.0, 2.2);
      this.plane.add(wall);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.25, 7.5), hullMat);
    roof.position.set(0, 2.6, 2.2);
    this.plane.add(roof);

    this.jumpLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x4ef29e })
    );
    this.jumpLight.position.set(0, 2.2, 5.4);
    this.plane.add(this.jumpLight);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 3.2), hullMat);
    wing.position.set(0, 2.8, -5.5);
    this.plane.add(wing);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.8, 3.2), trimMat);
    tail.position.set(0, 4.8, 4.8);
    this.plane.add(tail);

    this.props = [];
    const propMat = new THREE.MeshBasicMaterial({ color: 0x1a202c, transparent: true, opacity: 0.55 });
    for (const side of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 2.8, 12), trimMat);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(side * 5.2, 2.2, -7.2);
      this.plane.add(eng);

      const propGroup = new THREE.Group();
      propGroup.position.set(side * 5.2, 2.2, -8.8);
      const blade1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.06), propMat);
      const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.06), propMat);
      propGroup.add(blade1, blade2);
      this.plane.add(propGroup);
      this.props.push(propGroup);
    }

    this.scene.add(this.plane);
  }

  buildCloudDecks() {
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xf7fbff, roughness: 0.92, metalness: 0.0,
      transparent: true, opacity: 0.92
    });

    const transforms = [];
    const dummy = new THREE.Object3D();

    const addCluster = (cx, cy, cz, radius, puffs, trackZone = true) => {
      if (trackZone) this.cloudZones.push({ x: cx, y: cy, z: cz, r: radius * 0.95 });
      for (let i = 0; i < puffs; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = Math.random() * radius * 0.75;
        const sx = radius * (0.35 + Math.random() * 0.4);
        const sy = sx * (0.55 + Math.random() * 0.35);
        dummy.position.set(
          cx + Math.cos(a) * dist,
          cy + (Math.random() - 0.35) * radius * 0.35,
          cz + Math.sin(a) * dist
        );
        dummy.scale.set(sx, sy, sx * (0.8 + Math.random() * 0.4));
        dummy.rotation.set(Math.random(), Math.random(), Math.random());
        dummy.updateMatrix();
        transforms.push(dummy.matrix.clone());
      }
    };

    // Descent spline shared with the rings/thermals in populateRun()
    const splinePos = (y) => {
      const t = (1400 - y) / 1400;
      const taper = 1 - t * 0.82;
      return [Math.sin(t * Math.PI * 3.2) * 85 * taper, Math.cos(t * Math.PI * 2.4) * 75 * taper];
    };

    // Interactive cloud puffs stepping down the descent path, alternating sides,
    // so cloud skims can be chained into combos
    for (let i = 0, y = 1250; y >= 180; y -= 100, i++) {
      const [sx, sz] = splinePos(y);
      const side = i % 2 ? 1 : -1;
      const off = 34 + Math.random() * 10;
      addCluster(sx + side * off, y, sz + (Math.random() - 0.5) * 24, 28 + Math.random() * 8, 7, true);
    }

    // Scenery clouds further out (not interactive)
    const layers = [1120, 880, 620, 360];
    for (const ly of layers) {
      for (let c = 0; c < 7; c++) {
        const angle = (c / 7) * Math.PI * 2 + ly * 0.01;
        const dist = 150 + Math.random() * 170;
        addCluster(Math.cos(angle) * dist, ly + (Math.random() - 0.5) * 40, Math.sin(angle) * dist, 38 + Math.random() * 34, 7, false);
      }
    }

    // Visual Weenie: Towering Golden-Lit Thunderhead Anvil
    for (let h = 0; h < 6; h++) {
      const r = h === 5 ? 190 : 85 + h * 12;
      addCluster(360, 260 + h * 150, -320, r, 10, false);
    }

    const mesh = new THREE.InstancedMesh(puffGeo, puffMat, transforms.length);
    for (let i = 0; i < transforms.length; i++) mesh.setMatrixAt(i, transforms[i]);
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
  }

  buildRivals() {
    const makeRival = (name, bodyCol, wingCol) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.45, 0.9, 6, 10),
        new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.6 })
      );
      body.rotation.x = Math.PI / 2;
      g.add(body);
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.12, 0.75),
        new THREE.MeshStandardMaterial({ color: wingCol, roughness: 0.5 })
      );
      g.add(wing);
      const tag = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.06, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0xff5b7e })
      );
      tag.rotation.x = Math.PI / 2;
      g.add(tag);
      this.scene.add(g);
      return { name, mesh: g, offsetAngle: Math.random() * Math.PI * 2, alt: 1320 };
    };

    this.rivals.push(makeRival("Tuxedo Rival", 0x181c24, 0xffffff));
    this.rivals.push(makeRival("Coastal Albatross", 0xf4f7fb, 0x3b4d63));
  }

  buildParticlePool() {
    const geo = new THREE.OctahedronGeometry(0.32, 0);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffbe3b });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.particles.push({ mesh: m, mat, vel: new THREE.Vector3(), life: 0, maxLife: 0.6 });
    }
  }

  spawnBurst(pos, colorHex, count = 14) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.life = 0.45 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.mat.color.setHex(colorHex);
      p.mesh.position.copy(pos);
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.9);
      p.vel.set(
        (Math.random() - 0.5) * 26,
        (Math.random() - 0.2) * 22,
        (Math.random() - 0.5) * 26
      );
      p.mesh.visible = true;
      if (++spawned >= count) break;
    }
  }

  populateRun() {
    const clearList = (arr) => {
      for (const item of arr) this.scene.remove(item.mesh);
      arr.length = 0;
    };
    clearList(this.rings);
    clearList(this.balloons);
    clearList(this.thermals);
    clearList(this.drones);
    clearList(this.loots);
    clearList(this.hazards);
    clearList(this.projectiles);

    const splinePos = (y) => {
      const t = (1400 - y) / 1400;
      const taper = 1 - t * 0.82;
      return new THREE.Vector3(
        Math.sin(t * Math.PI * 3.2) * 85 * taper,
        y,
        Math.cos(t * Math.PI * 2.4) * 75 * taper
      );
    };

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffbe3b, emissive: 0xff9a00, emissiveIntensity: 1.4, roughness: 0.25, metalness: 0.6
    });
    const stormMat = new THREE.MeshStandardMaterial({
      color: 0xc06bff, emissive: 0x9b30ff, emissiveIntensity: 2.1, roughness: 0.2, metalness: 0.7
    });
    for (let y = 1320; y >= 140; y -= 50) {
      const isStorm = y < 560 && y > 240 && ((Math.round(y / 50) % 2) === 0);
      const p = splinePos(y);
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(9.2, 0.75, 10, 28),
        isStorm ? stormMat.clone() : goldMat.clone()
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.position.copy(p);
      this.scene.add(mesh);
      this.rings.push({ mesh, pos: p, radius: 9.8, isStorm, hit: false });
    }

    const bColors = [
      ["#ff4d5a", "#fff4d6"],
      ["#2490ff", "#ffbe3b"],
      ["#9b4dff", "#4ef29e"],
      ["#ff8c2b", "#ffffff"]
    ];
    for (let i = 0; i < 13; i++) {
      const y = 1220 - i * 80;
      const base = splinePos(y);
      const angle = i * 1.9;
      const pos = base.clone().add(new THREE.Vector3(Math.cos(angle) * 18, 0, Math.sin(angle) * 18));
      const g = new THREE.Group();
      g.position.copy(pos);
      const [cA, cB] = bColors[i % bColors.length];
      const env = new THREE.Mesh(
        new THREE.SphereGeometry(11.5, 18, 14),
        new THREE.MeshStandardMaterial({ map: makeBalloonTex(cA, cB), roughness: 0.55 })
      );
      env.scale.set(1, 1.25, 1);
      g.add(env);
      const basket = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 2.6, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x7a5130, roughness: 0.9 })
      );
      basket.position.y = -17;
      g.add(basket);
      this.scene.add(g);
      this.balloons.push({ mesh: g, pos, radius: 13.5, popped: false });
    }

    const thermMat = new THREE.MeshBasicMaterial({
      color: 0x4ef29e, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false
    });
    for (let i = 0; i < 8; i++) {
      const y = 1140 - i * 135;
      const base = splinePos(y);
      const pos = base.clone().add(new THREE.Vector3((i % 2 ? 1 : -1) * 32, 0, -18));
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(14, 18, 95, 16, 1, true), thermMat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.thermals.push({ mesh, pos, radius: 17, halfH: 50 });
    }

    const droneMat = new THREE.MeshStandardMaterial({
      color: 0xff5b7e, emissive: 0xff2a55, emissiveIntensity: 1.2, roughness: 0.3, metalness: 0.6
    });
    for (let i = 0; i < 16; i++) {
      const y = 1290 - i * 72;
      const base = splinePos(y);
      const pos = base.clone().add(new THREE.Vector3(Math.sin(i * 2.1) * 16, -10, Math.cos(i * 1.7) * 16));
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(3.4, 1), droneMat.clone());
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.drones.push({ mesh, pos, radius: 4.5, alive: true, phase: i * 0.7 });
    }

    for (let i = 0; i < 18; i++) {
      const y = 1270 - i * 64;
      const base = splinePos(y);
      const pos = base.clone().add(new THREE.Vector3(Math.cos(i * 1.5) * 22, 0, Math.sin(i * 1.5) * 22));
      const previewTier = LOOT_TIERS[Math.min(4, Math.floor(Math.random() * 4))];
      const mesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.8, 0),
        new THREE.MeshStandardMaterial({
          color: previewTier.color, emissive: previewTier.color, emissiveIntensity: 1.1,
          roughness: 0.2, metalness: 0.5
        })
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.loots.push({ mesh, pos, radius: 4.2, collected: false });
    }

    const hazMat = new THREE.MeshStandardMaterial({
      color: 0x2a1f3d, emissive: 0xff3b5c, emissiveIntensity: 1.3, roughness: 0.7
    });
    for (let i = 0; i < 7; i++) {
      const y = 1020 - i * 115;
      const base = splinePos(y);
      const pos = base.clone().add(new THREE.Vector3((i % 2 ? -1 : 1) * 26, 0, 22));
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(6.8, 1), hazMat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.hazards.push({ mesh, pos, radius: 7.4, cool: 0 });
    }

    this.rivals[0].alt = 1340;
    this.rivals[1].alt = 1365;
  }

  spawnYarnBolt(origin, dir, targetRef) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0x38e0ff, emissive: 0x38e0ff, emissiveIntensity: 2.0, roughness: 0.3
      })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: dir.clone().multiplyScalar(145),
      target: targetRef || null,
      life: 1.35
    });
  }

  update(dt, playerPos, comboMult) {
    for (const p of this.props) p.rotation.z += dt * 38;
    this.oceanTex.offset.x += dt * 0.012;
    this.oceanTex.offset.y += dt * 0.008;

    this.rimLight.position.set(playerPos.x - 28, playerPos.y + 18, playerPos.z + 32);
    this.rimLight.target.position.copy(playerPos);

    for (const r of this.rings) {
      if (!r.hit) r.mesh.rotation.z += dt * (r.isStorm ? 2.4 : 0.9);
    }
    for (const d of this.drones) {
      if (!d.alive) continue;
      d.phase += dt * 2.5;
      d.mesh.rotation.y += dt * 2.2;
      d.mesh.position.x = d.pos.x + Math.sin(d.phase) * 3.5;
    }
    for (const l of this.loots) {
      if (!l.collected) l.mesh.rotation.y += dt * 2.6;
    }
    for (const h of this.hazards) {
      h.mesh.rotation.x += dt * 1.3;
      h.mesh.rotation.y += dt * 1.7;
      if (h.cool > 0) h.cool -= dt;
    }

    let closestGap = 999;
    for (let i = 0; i < this.rivals.length; i++) {
      const rv = this.rivals[i];
      const desiredAlt = playerPos.y + (i === 0 ? -12 + comboMult * 2.5 : 14 - comboMult * 2.0);
      rv.alt += (desiredAlt - rv.alt) * Math.min(1, dt * 1.35);
      rv.offsetAngle += dt * (0.55 + i * 0.25);
      const rad = 22 + i * 10;
      rv.mesh.position.set(
        playerPos.x + Math.cos(rv.offsetAngle) * rad,
        Math.max(25, rv.alt),
        playerPos.z + Math.sin(rv.offsetAngle) * rad
      );
      rv.mesh.rotation.y = -rv.offsetAngle;
      const gap = Math.round(playerPos.y - rv.alt);
      if (Math.abs(gap) < Math.abs(closestGap)) closestGap = gap;
    }

    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.visible = false; continue; }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      const s = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }

    return closestGap;
  }
}
