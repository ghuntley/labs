// Three.js 3D Engine: Basement Pegboard Workshop + Sunny Backyard Launch Pad + Space Flight
import * as THREE from "three";
import { PAINTS } from "./data.js";
import { computeRocketStats, getZoneForAlt } from "./state.js";

function makePegboardTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#b89f72";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#4d3e24";
  for (let y = 16; y < 256; y += 24) {
    for (let x = 16; x < 256; x += 24) {
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function makeGrassTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#5c9e31";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#6db53c" : "#4a8425";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  return tex;
}

function makeRocketBodyTexture(paintObj, decal) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = paintObj.color;
  ctx.fillRect(0, 0, 512, 512);
  // Classic soda label band / rocket stripe
  ctx.fillStyle = paintObj.accent;
  ctx.fillRect(0, 195, 512, 118);
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(0, 190, 512, 6);
  ctx.fillRect(0, 313, 512, 6);

  if (decal && decal !== "NONE") {
    ctx.fillStyle = paintObj.accent === "#ffffff" ? "#1c2a44" : "#111827";
    ctx.font = "900 58px -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = decal === "STAR" ? "★ ★ ★" : decal;
    ctx.fillText(label, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RocketScene {
  constructor(canvas, pipCanvas) {
    this.canvas = canvas;
    this.pipCanvas = pipCanvas;
    this.pipCtx = pipCanvas ? pipCanvas.getContext("2d") : null;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.08, 120000);
    this.pipCam = new THREE.PerspectiveCamera(62, 180 / 135, 0.08, 120000);

    this.mode = "workshop"; // workshop | pad | flight
    this.orbitYaw = 0.35;
    this.orbitPitch = 0.14;
    this.dragging = false;
    this.lastPtr = { x: 0, y: 0 };
    this.showCM = true;
    this.showCP = true;

    this.workshopGroup = new THREE.Group();
    this.worldGroup = new THREE.Group();
    this.rocketGroup = new THREE.Group();
    this.cmMarker = null;
    this.cpMarker = null;
    this.chuteMesh = null;
    this.flameMesh = null;
    this.stageBooster = null;

    this.particles = [];
    this.debris = [];
    this.clouds = [];
    this.stars = null;
    this.earthMesh = null;
    this.moonMesh = null;
    this.sunMesh = null;

    this.setupLights();
    this.buildWorkshopEnv();
    this.buildBackyardWorld();
    this.scene.add(this.workshopGroup);
    this.scene.add(this.worldGroup);
    this.scene.add(this.rocketGroup);

    this.bindInput();
    window.addEventListener("resize", () => this.onResize());
    this.setMode("workshop");
  }

  setupLights() {
    this.hemi = new THREE.HemisphereLight(0xd8ecff, 0x4b5d3b, 0.9);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff7e2, 1.5);
    this.sunLight.position.set(16, 28, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 90;
    const d = 14;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
  }

  buildWorkshopEnv() {
    // Pegboard back wall (matches ss-02.jpg)
    const pegMat = new THREE.MeshStandardMaterial({ map: makePegboardTexture(), roughness: 0.85 });
    const pegWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), pegMat);
    pegWall.position.set(0, 1.3, -1.3);
    pegWall.receiveShadow = true;
    this.workshopGroup.add(pegWall);

    // Wooden workbench table
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x6f4d30, roughness: 0.82 });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(8, 0.25, 3.2), benchMat);
    bench.position.set(0, -0.35, 0);
    bench.receiveShadow = true;
    this.workshopGroup.add(bench);

    // Props on pegboard: green wrench & tape roll
    const wrenchMat = new THREE.MeshStandardMaterial({ color: 0x269b6c, metalness: 0.45, roughness: 0.4 });
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.95, 0.05), wrenchMat);
    wrench.position.set(1.15, 1.9, -1.24);
    this.workshopGroup.add(wrench);
    const wrenchHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.07), new THREE.MeshStandardMaterial({ color: 0xb0bac5, metalness: 0.7, roughness: 0.3 }));
    wrenchHead.position.set(1.15, 1.44, -1.24);
    this.workshopGroup.add(wrenchHead);

    const tape = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 12, 24), new THREE.MeshStandardMaterial({ color: 0xe6d8b5, roughness: 0.7 }));
    tape.position.set(-1.35, 1.55, -1.22);
    this.workshopGroup.add(tape);

    // Warm workshop spotlight
    const lamp = new THREE.PointLight(0xffebc2, 2.2, 12);
    lamp.position.set(0, 3.1, 1.4);
    this.workshopGroup.add(lamp);
  }

  buildBackyardWorld() {
    // Sunny green lawn (matches ss-01.jpg & ss-03.jpg)
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      new THREE.MeshStandardMaterial({ map: makeGrassTexture(), roughness: 0.95 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.receiveShadow = true;
    this.worldGroup.add(lawn);

    // White wooden privacy fence around the backyard
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xebe9e1, roughness: 0.85 });
    const makeFence = (w, x, z, ry) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.3, 0.16), fenceMat);
      m.position.set(x, 1.15, z);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      this.worldGroup.add(m);
    };
    makeFence(16, 0, -8, 0);
    makeFence(16, -8, 0, Math.PI / 2);
    makeFence(16, 0, 8, 0);

    // Family house on the right with open white door
    const sidingMat = new THREE.MeshStandardMaterial({ color: 0xeae6dc, roughness: 0.82 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x7b5846, roughness: 0.9 });
    const house = new THREE.Mesh(new THREE.BoxGeometry(7, 5.2, 11), sidingMat);
    house.position.set(9.5, 2.6, 0);
    house.castShadow = true;
    house.receiveShadow = true;
    this.worldGroup.add(house);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.8, 4), roofMat);
    roof.position.set(9.5, 6.6, 0);
    roof.rotation.y = Math.PI / 4;
    this.worldGroup.add(roof);

    // Open white back door
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 1.15), new THREE.MeshStandardMaterial({ color: 0x202736 }));
    doorFrame.position.set(6.0, 1.1, 2.0);
    this.worldGroup.add(doorFrame);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.1, 0.08), new THREE.MeshStandardMaterial({ color: 0xf7f7f5 }));
    doorLeaf.position.set(5.5, 1.1, 1.48);
    doorLeaf.rotation.y = 0.25;
    this.worldGroup.add(doorLeaf);

    // Neighbor houses & trees
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028 });
    const treeLeafMat = new THREE.MeshStandardMaterial({ color: 0x45802e, roughness: 0.9 });
    const neighborCoords = [[-15, -14], [14, -18], [-18, 12], [20, 14], [-4, -26]];
    for (const [nx, nz] of neighborCoords) {
      const nh = new THREE.Mesh(new THREE.BoxGeometry(8, 4.8, 7), sidingMat);
      nh.position.set(nx, 2.4, nz);
      this.worldGroup.add(nh);
      const nr = new THREE.Mesh(new THREE.ConeGeometry(6.0, 2.6, 4), roofMat);
      nr.position.set(nx, 6.1, nz);
      nr.rotation.y = Math.PI / 4;
      this.worldGroup.add(nr);
    }
    const treeCoords = [[-10, -10], [-11, -3], [5, -12], [-5, -13], [13, -8], [-13, 7]];
    for (const [tx, tz] of treeCoords) {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.35, 3.2, 6), treeTrunkMat);
      tr.position.set(tx, 1.6, tz);
      this.worldGroup.add(tr);
      const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), treeLeafMat);
      lf.position.set(tx, 4.1, tz);
      this.worldGroup.add(lf);
    }

    // Distant blue lake & mountains
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(75, 32),
      new THREE.MeshStandardMaterial({ color: 0x2b7ec4, roughness: 0.25, metalness: 0.2 })
    );
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(-110, 0.08, -120);
    this.worldGroup.add(lake);

    // Metal tripod launch pad at origin (matches ss-01.jpg)
    const padPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.04, 18),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.35 })
    );
    padPlate.position.set(0, 0.32, 0);
    this.worldGroup.add(padPlate);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x262f3d, metalness: 0.5 });
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), legMat);
      leg.position.set(Math.cos(ang) * 0.24, 0.17, Math.sin(ang) * 0.24);
      leg.rotation.z = -Math.cos(ang) * 0.55;
      leg.rotation.x = Math.sin(ang) * 0.55;
      this.worldGroup.add(leg);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.2, 6), legMat);
    rod.position.set(0.16, 1.35, 0);
    this.worldGroup.add(rod);

    // Volumetric cloud layers (200m to 3500m)
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 48; i++) {
      const g = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let j = 0; j < puffs; j++) {
        const s = 14 + ((i * 7 + j * 13) % 18);
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 1), cloudMat);
        m.position.set((j - 1) * s * 0.75, (j % 2) * 4, (j - 1) * 5);
        g.add(m);
      }
      const alt = 180 + Math.pow(i / 47, 1.55) * 3200;
      const ang = i * 2.399;
      const dist = 45 + (i % 7) * 52;
      g.position.set(Math.cos(ang) * dist, alt, Math.sin(ang) * dist);
      this.worldGroup.add(g);
      this.clouds.push(g);
    }

    // Space elements: Starfield, glowing Earth horizon, Moon, Sun (matches ss-04.jpg)
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 18000;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = Math.abs(r * Math.cos(phi));
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 65, transparent: true, opacity: 0 }));
    this.scene.add(this.stars);

    this.earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(28000, 48, 32),
      new THREE.MeshStandardMaterial({ color: 0x2b7de9, emissive: 0x103b7a, emissiveIntensity: 0.45, roughness: 0.7 })
    );
    this.earthMesh.visible = false;
    this.scene.add(this.earthMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1100, 28, 24),
      new THREE.MeshStandardMaterial({ color: 0xd0d4dc, roughness: 0.95 })
    );
    this.moonMesh.visible = false;
    this.scene.add(this.moonMesh);

    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(550, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc })
    );
    this.sunMesh.visible = false;
    this.scene.add(this.sunMesh);
  }

  // Rebuild 3D rocket mesh whenever parts, symmetry, finPos, paint or decal change
  rebuildRocket(state) {
    while (this.rocketGroup.children.length) {
      this.rocketGroup.remove(this.rocketGroup.children[0]);
    }
    const stats = computeRocketStats(state);
    const { body, nose, fins, nozzle } = stats;
    const paint = PAINTS.find((p) => p.id === state.rocket.paint) || PAINTS[0];
    const bodyTex = makeRocketBodyTexture(paint, state.rocket.decal);

    const len = body.length;
    const rad = body.radius;

    // Main body cylinder (bottle silhouette for tier 1, sleek rocket stack for tier 2/3)
    const bodyMat = new THREE.MeshStandardMaterial({ map: bodyTex, roughness: body.kind === "water" ? 0.25 : 0.45, metalness: body.kind === "water" ? 0.05 : 0.25 });
    const bodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * (body.kind === "water" ? 0.92 : 1.0), len, 24), bodyMat);
    bodyMesh.position.y = len * 0.5 + 0.14;
    bodyMesh.castShadow = true;
    this.rocketGroup.add(bodyMesh);

    // Bottle neck taper at bottom for water rockets
    if (body.kind === "water") {
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.92, rad * 0.38, 0.18, 18), bodyMat);
      neck.position.y = 0.09;
      this.rocketGroup.add(neck);
    }

    // Optional side boosters (Orbital Heavy Stack)
    if (body.sideBoosters) {
      const bMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.2 });
      const bGroup = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const b = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.46, rad * 0.48, len * 0.62, 16), bMat);
        b.position.set(Math.cos(ang) * rad * 1.45, len * 0.35, Math.sin(ang) * rad * 1.45);
        bGroup.add(b);
        const bc = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.46, 0.32, 16), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
        bc.position.set(Math.cos(ang) * rad * 1.45, len * 0.66 + 0.16, Math.sin(ang) * rad * 1.45);
        bGroup.add(bc);
      }
      this.stageBooster = bGroup;
      this.rocketGroup.add(bGroup);
    } else {
      this.stageBooster = null;
    }

    // Nose cone
    const noseH = nose.id === "cap" ? 0.18 : 0.42 + rad * 0.8;
    const noseMesh = new THREE.Mesh(
      new THREE.ConeGeometry(rad * 1.01, noseH, 24),
      new THREE.MeshStandardMaterial({ color: nose.color, roughness: 0.35, metalness: 0.15 })
    );
    noseMesh.position.y = len + 0.14 + noseH * 0.5;
    noseMesh.castShadow = true;
    this.rocketGroup.add(noseMesh);

    // Nozzle / Cork
    const nozColor = nozzle.id === "cork" ? 0xb5895a : 0x334155;
    const nozMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.35, rad * (nozzle.id === "cork" ? 0.32 : 0.62), 0.22, 18),
      new THREE.MeshStandardMaterial({ color: nozColor, metalness: nozzle.id === "cork" ? 0.05 : 0.7, roughness: 0.35 })
    );
    nozMesh.position.y = 0.02;
    this.rocketGroup.add(nozMesh);

    // Fins (1..4 symmetry at finPos)
    const finMat = new THREE.MeshStandardMaterial({ color: fins.color, roughness: 0.65, side: THREE.DoubleSide });
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(rad * 1.35, -0.06);
    finShape.lineTo(rad * 1.15, 0.24);
    finShape.lineTo(0, 0.36);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.024, bevelEnabled: false });
    const finY = 0.14 + len * state.rocket.finPos;
    const count = state.rocket.finCount;
    for (let i = 0; i < count; i++) {
      const ang = (i * Math.PI * 2) / count;
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.set(Math.cos(ang) * rad * 0.92, finY, Math.sin(ang) * rad * 0.92);
      fin.rotation.y = -ang;
      fin.castShadow = true;
      this.rocketGroup.add(fin);
    }

    // Thrust flame / water plume cone (hidden when not burning)
    const flameColor = stats.mode === "water" ? 0x7dd3fc : 0xff8c2b;
    this.flameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(rad * 0.65, len * 1.15, 14),
      new THREE.MeshBasicMaterial({ color: flameColor, transparent: true, opacity: 0.88 })
    );
    this.flameMesh.rotation.x = Math.PI;
    this.flameMesh.position.y = -len * 0.55;
    this.flameMesh.visible = false;
    this.rocketGroup.add(this.flameMesh);

    // Parachute canopy (hidden until deployed)
    const chuteGroup = new THREE.Group();
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(rad * 3.8, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0xff5a36, side: THREE.DoubleSide, roughness: 0.7 })
    );
    canopy.position.y = len + 1.5;
    chuteGroup.add(canopy);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.4, 4), new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
      cord.position.set(Math.cos(ang) * rad * 1.2, len + 0.85, Math.sin(ang) * rad * 1.2);
      cord.rotation.z = -Math.cos(ang) * 0.35;
      cord.rotation.x = Math.sin(ang) * 0.35;
      chuteGroup.add(cord);
    }
    chuteGroup.visible = false;
    this.chuteMesh = chuteGroup;
    this.rocketGroup.add(chuteGroup);

    // CM (black/white sphere) & CP (red ring) indicators (workshop only)
    const totalH = len + noseH + 0.14;
    this.cmMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, depthTest: false })
    );
    this.cmMarker.renderOrder = 999;
    this.cmMarker.position.set(rad + 0.2, stats.cmNorm * totalH, 0);
    this.rocketGroup.add(this.cmMarker);

    this.cpMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.025, 10, 20),
      new THREE.MeshBasicMaterial({ color: 0xff3b5c, depthTest: false })
    );
    this.cpMarker.renderOrder = 999;
    this.cpMarker.position.set(rad + 0.2, stats.cpNorm * totalH, 0);
    this.rocketGroup.add(this.cpMarker);

    this.syncMarkers();
  }

  syncMarkers() {
    const inWs = this.mode === "workshop";
    if (this.cmMarker) this.cmMarker.visible = inWs && this.showCM;
    if (this.cpMarker) this.cpMarker.visible = inWs && this.showCP;
  }

  setMode(mode) {
    this.mode = mode;
    const isWs = mode === "workshop";
    this.workshopGroup.visible = isWs;
    this.worldGroup.visible = !isWs;
    this.clearParticles();
    if (isWs) {
      this.scene.background = new THREE.Color(0x2a231c);
      this.scene.fog = new THREE.Fog(0x2a231c, 6, 16);
      this.rocketGroup.position.set(0, 0.25, 0);
      this.rocketGroup.rotation.set(0, 0, -0.1);
      if (this.flameMesh) this.flameMesh.visible = false;
      if (this.chuteMesh) this.chuteMesh.visible = false;
      this.stars.visible = false;
      this.earthMesh.visible = false;
      this.moonMesh.visible = false;
      this.sunMesh.visible = false;
    } else {
      this.scene.background = new THREE.Color(0x6ec3ff);
      this.scene.fog = new THREE.FogExp2(0x9bd6ff, 0.0011);
      this.rocketGroup.position.set(0, 0.36, 0);
      this.rocketGroup.rotation.set(0, 0, 0);
      this.stars.visible = true;
    }
    this.syncMarkers();
  }

  spawnExhaust(pos, mode) {
    const mat = new THREE.MeshBasicMaterial({
      color: mode === "water" ? 0xdff6ff : 0xf1f5f9,
      transparent: true,
      opacity: mode === "water" ? 0.75 : 0.68,
    });
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(mode === "water" ? 0.16 : 0.28, 0), mat);
    m.position.copy(pos);
    m.position.x += (Math.random() - 0.5) * 0.16;
    m.position.z += (Math.random() - 0.5) * 0.16;
    this.scene.add(m);
    this.particles.push({ mesh: m, life: 1.0, vy: -3.5 - Math.random() * 4, grow: mode === "water" ? 2.2 : 3.4 });
  }

  spawnCrashBurst(pos) {
    const cols = [0xef4444, 0xf59e0b, 0x38bdf8, 0xe2e8f0];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.16, 0.08),
        new THREE.MeshStandardMaterial({ color: cols[i % cols.length] })
      );
      m.position.copy(pos);
      this.scene.add(m);
      this.debris.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 14,
        vy: 4 + Math.random() * 10,
        vz: (Math.random() - 0.5) * 14,
        life: 3.0,
      });
    }
  }

  clearParticles() {
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    for (const d of this.debris) this.scene.remove(d.mesh);
    this.debris = [];
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt * 1.45;
      p.mesh.position.y += p.vy * dt;
      p.mesh.scale.addScalar(dt * p.grow);
      p.mesh.material.opacity = Math.max(0, p.life * 0.7);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vy -= 18 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y = Math.max(0.1, d.mesh.position.y + d.vy * dt);
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += dt * 7;
      d.mesh.rotation.z += dt * 5;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.debris.splice(i, 1);
      }
    }
  }

  updateAtmosphere(alt, rocketPos) {
    const tSpace = Math.min(1, Math.max(0, (alt - 800) / 48000));
    const skyDay = new THREE.Color(0x5eb8ff);
    const skyHigh = new THREE.Color(0x0b2566);
    const skySpace = new THREE.Color(0x01030a);
    const bg = alt < 12000
      ? skyDay.clone().lerp(skyHigh, Math.min(1, alt / 12000))
      : skyHigh.clone().lerp(skySpace, Math.min(1, (alt - 12000) / 38000));
    this.scene.background = bg;
    if (this.scene.fog) {
      this.scene.fog.color.copy(bg);
      this.scene.fog.density = Math.max(0.00001, 0.0011 * (1 - tSpace));
    }
    if (this.stars) {
      this.stars.material.opacity = Math.min(1, Math.max(0, (alt - 6000) / 28000));
      this.stars.position.copy(rocketPos);
    }
    // Show glowing Earth curve, Moon & Sun at high altitude
    const showSpaceBodies = alt > 8000;
    this.earthMesh.visible = showSpaceBodies;
    this.moonMesh.visible = showSpaceBodies;
    this.sunMesh.visible = showSpaceBodies;
    if (showSpaceBodies) {
      this.earthMesh.position.set(rocketPos.x, rocketPos.y - 28500 - Math.min(1800, (alt - 8000) * 0.015), rocketPos.z - 2500);
      this.moonMesh.position.set(rocketPos.x + 3600, rocketPos.y + 2400, rocketPos.z - 9000);
      this.sunMesh.position.set(rocketPos.x - 4200, rocketPos.y + 4200, rocketPos.z - 12000);
    }
  }

  renderFrame(dt, flightObj, showPip) {
    this.updateParticles(dt);

    if (this.mode === "workshop") {
      if (!this.dragging) this.orbitYaw += dt * 0.25;
      const narrow = window.innerWidth < 820;
      const dist = narrow ? 3.65 : 2.9;
      const yOff = narrow ? 0.95 : 1.15;
      this.camera.position.set(
        Math.sin(this.orbitYaw) * dist,
        yOff + Math.sin(this.orbitPitch) * 1.1,
        Math.cos(this.orbitYaw) * dist
      );
      this.camera.lookAt(narrow ? 0 : 0.35, narrow ? 0.52 : 0.95, 0);
    } else if (this.mode === "pad") {
      this.camera.position.set(2.4, 1.45, 4.4);
      this.camera.lookAt(0, 1.05, 0);
    } else if (this.mode === "flight" && flightObj) {
      const rp = this.rocketGroup.position;
      this.updateAtmosphere(flightObj.alt, rp);
      // Third-person chase camera slightly behind and below rocket (matches ss-03 & ss-04)
      const camDist = 4.6 + Math.min(4.0, flightObj.speed * 0.008);
      this.camera.position.lerp(new THREE.Vector3(rp.x + 1.8, Math.max(1.2, rp.y - 1.4), rp.z + camDist), Math.min(1, dt * 8));
      this.camera.lookAt(rp.x, rp.y + 0.6, rp.z);
    }

    this.renderer.render(this.scene, this.camera);

    // Optional onboard Rocket-Cam PiP (when Camera Module installed in flight)
    if (showPip && this.pipCanvas && this.pipCtx && this.mode === "flight") {
      const rp = this.rocketGroup.position;
      this.pipCam.position.set(rp.x + 0.45, rp.y + 0.3, rp.z + 0.65);
      this.pipCam.lookAt(rp.x, rp.y + 20, rp.z - 6);
      this.renderer.setScissorTest(false);
      // Render small view into main canvas corner? Better: copy from temp render or draw HUD reticle
      // Lightweight crisp PiP: draw live telemetry & horizon view directly on 2D canvas without double WebGL stall
      this.drawPipCanvas(flightObj);
    }
  }

  drawPipCanvas(f) {
    const ctx = this.pipCtx;
    const w = this.pipCanvas.width;
    const h = this.pipCanvas.height;
    const alt = f ? f.alt : 0;
    const tSpace = Math.min(1, alt / 50000);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, tSpace > 0.6 ? "#030712" : "#1554b8");
    grad.addColorStop(1, tSpace > 0.6 ? "#0b2559" : "#8fd0ff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Stars & Moon in PiP
    if (tSpace > 0.25) {
      ctx.fillStyle = "#fff";
      for (let i = 0; i < 24; i++) {
        ctx.fillRect((i * 47) % w, (i * 29) % (h * 0.7), 1.5, 1.5);
      }
      ctx.fillStyle = "#d5dbe3";
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.28, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rocket nose silhouette looking up from side-mounted camera (matches ss-04.jpg bottom-right!)
    ctx.save();
    ctx.translate(w * 0.45, h * 1.05);
    ctx.rotate((f ? f.tilt : 0) * 0.7);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(-13, -86, 26, 90);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-13, -72, 26, 12);
    ctx.beginPath();
    ctx.moveTo(-13, -86);
    ctx.lineTo(0, -108);
    ctx.lineTo(13, -86);
    ctx.closePath();
    ctx.fillStyle = "#cbd5e1";
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(4, 4, 58, 14);
    ctx.fillStyle = "#ff4d6d";
    ctx.font = "bold 9px monospace";
    ctx.fillText("● REC CAM", 8, 14);
  }

  bindInput() {
    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.mode !== "workshop") return;
      this.dragging = true;
      this.lastPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.dragging || this.mode !== "workshop") return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.orbitYaw -= dx * 0.011;
      this.orbitPitch = Math.max(-0.55, Math.min(0.65, this.orbitPitch + dy * 0.008));
      this.lastPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointerup", () => { this.dragging = false; });
    window.addEventListener("pointercancel", () => { this.dragging = false; });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
