// Procedural PBR Ragdoll Breed Cat + Active Ragdoll Spring-Damper Physics
// + Diegetic Altimeter Collar + Wingtip Combo Ribbons + Multi-Cell Parachute Canopy
import * as THREE from "three";
import { CANOPY_PALETTES } from "./systems.js";
import { tuning } from "./tuning.js";

function makeFurTexture(baseHex, tipHex, streakHex) {
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft plush tonal clouds
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, tipHex);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine directional fur strokes
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const len = 5 + Math.random() * 10;
    ctx.strokeStyle = i % 3 === 0 ? tipHex : streakHex;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFurBump() {
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 128;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    const v = 90 + Math.floor(Math.random() * 110);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 2, y + 6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Ragdoll face mask texture: ivory cheeks with rich seal-point dark mask around nose/eyes
function makeRagdollFaceTex() {
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#f4ebdd";
  ctx.fillRect(0, 0, 256, 256);

  // Soft seal-point mask centered on the front (+Z maps around u=0.25 or 0.5 depending on sphere)
  const g = ctx.createRadialGradient(128, 134, 14, 128, 132, 96);
  g.addColorStop(0, "#2f2520");
  g.addColorStop(0.45, "#463730");
  g.addColorStop(0.75, "#9c8776");
  g.addColorStop(1, "rgba(244,235,221,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fur hairs
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    ctx.strokeStyle = i % 2 ? "#f9f3e9" : "#3a2d27";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 4, y + 6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCanopyTex(palette) {
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 256;
  const ctx = cv.getContext("2d");
  const cells = 7;
  const w = 512 / cells;
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i % 3 === 0 ? palette.a : i % 3 === 1 ? palette.b : palette.c;
    ctx.fillRect(i * w, 0, w + 1, 256);
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 3;
    ctx.strokeRect(i * w, 0, w, 256);
  }
  // Subtle ripstop fabric weave
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 1D spring-damper helper for Active Ragdoll joints
class SpringJoint {
  constructor(val = 0) { this.p = val; this.v = 0; }
  step(target, stiffness, damping, dt, impulse = 0) {
    this.v += impulse;
    const f = (target - this.p) * stiffness - this.v * damping;
    this.v += f * dt;
    this.p += this.v * dt;
    return this.p;
  }
}

export class RagdollCat {
  constructor(canopyIdx = 0) {
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    // PBR Fur Materials (Ragdoll breed: plush cream torso + seal-point ears/mask/paws/tail)
    const bump = makeFurBump();
    this.creamMat = new THREE.MeshStandardMaterial({
      map: makeFurTexture("#f6eee0", "#fffaf0", "#d8c7b0"),
      bumpMap: bump, bumpScale: 0.035,
      roughness: 0.86, metalness: 0.02
    });
    this.sealMat = new THREE.MeshStandardMaterial({
      map: makeFurTexture("#3a2d27", "#5a473e", "#221916"),
      bumpMap: bump, bumpScale: 0.04,
      roughness: 0.82, metalness: 0.04
    });
    this.faceMat = new THREE.MeshStandardMaterial({
      map: makeRagdollFaceTex(),
      bumpMap: bump, bumpScale: 0.03,
      roughness: 0.84, metalness: 0.02
    });
    this.mittenMat = new THREE.MeshStandardMaterial({
      color: 0xfaf4ea, roughness: 0.85, metalness: 0.02
    });
    this.harnessMat = new THREE.MeshStandardMaterial({
      color: 0x1d2638, roughness: 0.45, metalness: 0.35,
      emissive: 0x143a56, emissiveIntensity: 0.45 // subtle rim readability
    });

    // --- Torso (plush Ragdoll barrel + ruff chest) ---
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.82, 12, 20), this.creamMat);
    torso.rotation.x = Math.PI / 2;
    this.bodyPivot.add(torso);

    // Fluffy white neck ruff (iconic Ragdoll feature!)
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), this.mittenMat);
    ruff.scale.set(1.06, 0.92, 0.86);
    ruff.position.set(0, -0.02, 0.46);
    this.bodyPivot.add(ruff);

    // Skydiving Harness + Backpack container
    const strap1 = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.045, 8, 20), this.harnessMat);
    strap1.position.set(0, 0, 0.16);
    this.bodyPivot.add(strap1);
    const strap2 = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 8, 20), this.harnessMat);
    strap2.position.set(0, 0, -0.24);
    this.bodyPivot.add(strap2);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.72), this.harnessMat);
    pack.position.set(0, 0.42, -0.06);
    this.bodyPivot.add(pack);

    // --- Diegetic UI: Glowing Altimeter Collar ---
    this.collarMat = new THREE.MeshStandardMaterial({
      color: 0x38e0ff, emissive: 0x38e0ff, emissiveIntensity: 2.2,
      roughness: 0.25, metalness: 0.4
    });
    this.collar = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.055, 10, 24), this.collarMat);
    this.collar.position.set(0, 0.04, 0.54);
    this.bodyPivot.add(this.collar);

    // --- Articulated Head ---
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.14, 0.68);
    this.bodyPivot.add(this.headPivot);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 18), this.faceMat);
    skull.rotation.y = -Math.PI / 2; // align radial mask onto +Z face
    skull.scale.set(1.06, 0.96, 0.98);
    this.headPivot.add(skull);

    // Fluffy cheeks
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), this.creamMat);
      cheek.position.set(side * 0.24, -0.09, 0.22);
      this.headPivot.add(cheek);
    }

    // Seal-point muzzle + cute nose
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), this.sealMat);
    muzzle.scale.set(1.15, 0.85, 0.9);
    muzzle.position.set(0, -0.08, 0.34);
    this.headPivot.add(muzzle);

    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x452725, roughness: 0.35 })
    );
    nose.scale.set(1.2, 0.85, 0.7);
    nose.position.set(0, -0.04, 0.46);
    this.headPivot.add(nose);

    // Vivid Ragdoll Sapphire-Blue Eyes with specular catchlight
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0x2aa8ff, emissive: 0x0c4a80, emissiveIntensity: 0.45,
      roughness: 0.08, metalness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.05
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050912 });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), eyeMat);
      eye.position.set(side * 0.16, 0.06, 0.34);
      this.headPivot.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), pupilMat);
      pupil.scale.set(0.75, 1.15, 0.5);
      pupil.position.set(side * 0.16, 0.06, 0.415);
      this.headPivot.add(pupil);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glintMat);
      glint.position.set(side * 0.185, 0.095, 0.435);
      this.headPivot.add(glint);
    }

    // Whiskers
    const whiskMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const side of [-1, 1]) {
      for (let w = -1; w <= 1; w++) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.003, 0.36, 4), whiskMat);
        wh.rotation.z = Math.PI / 2 + side * (0.12 + w * 0.14);
        wh.rotation.y = -side * 0.25;
        wh.position.set(side * 0.25, -0.07 + w * 0.035, 0.36);
        this.headPivot.add(wh);
      }
    }

    // Aviator Goggles perched stylishly across the brow
    const gogFrame = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.7, roughness: 0.3 });
    const gogLens = new THREE.MeshPhysicalMaterial({
      color: 0xffb347, roughness: 0.12, metalness: 0.25, transmission: 0.4, transparent: true, opacity: 0.85
    });
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 18), gogFrame);
      rim.position.set(side * 0.16, 0.21, 0.33);
      rim.rotation.x = -0.35;
      this.headPivot.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.105, 16), gogLens);
      lens.position.set(side * 0.16, 0.21, 0.335);
      lens.rotation.x = -0.35;
      this.headPivot.add(lens);
    }

    // Articulated Seal-Point Ears (floppy in wind!)
    this.ears = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.24, 0.32, 0.06);
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.30, 8), this.sealMat);
      outer.position.y = 0.12;
      outer.rotation.z = -side * 0.22;
      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.20, 6),
        new THREE.MeshStandardMaterial({ color: 0xd9a8a8, roughness: 0.9 })
      );
      inner.position.set(0, 0.10, 0.045);
      inner.rotation.z = -side * 0.22;
      earPivot.add(outer, inner);
      this.headPivot.add(earPivot);
      this.ears.push(earPivot);
    }

    // --- 4 Articulated Active-Ragdoll Limbs (Seal-point legs + Cream mittens) ---
    this.limbs = [];
    const limbSpecs = [
      { name: "fl", x: -0.38, y: -0.04, z: 0.38, side: -1, front: true },
      { name: "fr", x:  0.38, y: -0.04, z: 0.38, side:  1, front: true },
      { name: "bl", x: -0.36, y: -0.05, z: -0.44, side: -1, front: false },
      { name: "br", x:  0.36, y: -0.05, z: -0.44, side:  1, front: false }
    ];
    for (const sp of limbSpecs) {
      const hip = new THREE.Group();
      hip.position.set(sp.x, sp.y, sp.z);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.34, 8, 12), this.creamMat);
      upper.rotation.z = sp.side * Math.PI / 2;
      upper.position.x = sp.side * 0.22;
      hip.add(upper);

      const knee = new THREE.Group();
      knee.position.set(sp.side * 0.44, 0, 0);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 8, 12), this.sealMat);
      lower.rotation.z = sp.side * Math.PI / 2;
      lower.position.x = sp.side * 0.18;
      knee.add(lower);

      // Cute Ragdoll cream mitten paw
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), this.mittenMat);
      paw.scale.set(1.2, 0.78, 1.05);
      paw.position.set(sp.side * 0.36, 0, 0.03);
      knee.add(paw);

      hip.add(knee);
      this.bodyPivot.add(hip);
      this.limbs.push({
        ...sp, hip, knee, paw,
        jY: new SpringJoint(0),
        jZ: new SpringJoint(0),
        jKnee: new SpringJoint(0)
      });
    }

    // --- 7-Segment Bushy Seal-Point Tail ---
    this.tailSegs = [];
    let parent = this.bodyPivot;
    for (let i = 0; i < 7; i++) {
      const piv = new THREE.Group();
      piv.position.set(0, i === 0 ? 0.12 : 0, i === 0 ? -0.62 : -0.22);
      const rad = 0.14 - i * 0.011 + (i === 3 || i === 4 ? 0.025 : 0);
      const seg = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), i < 2 ? this.creamMat : this.sealMat);
      seg.scale.set(1, 1, 1.45);
      seg.position.z = -0.11;
      piv.add(seg);
      parent.add(piv);
      this.tailSegs.push({ piv, jX: new SpringJoint(0), jY: new SpringJoint(0) });
      parent = piv;
    }

    // Head & ear springs
    this.headJX = new SpringJoint(0);
    this.headJY = new SpringJoint(0);
    this.earJ = [new SpringJoint(0), new SpringJoint(0)];

    // --- Parachute Canopy (7-cell ram-air wing + suspension lines) ---
    this.chuteGroup = new THREE.Group();
    this.chuteGroup.position.set(0, 0.45, 0);
    this.chuteGroup.visible = false;
    this.root.add(this.chuteGroup);

    // Build a true overhead ram-air airfoil arch spanning X in [-3.4..3.4], Z in [-1.2..1.2], peaking at Y = 5.4
    const canopyGeo = new THREE.PlaneGeometry(6.8, 2.4, 21, 3);
    const cPos = canopyGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const px = cPos.getX(i); // -3.4..3.4
      const py = cPos.getY(i); // -1.2..1.2 (becomes Z chord)
      const normX = px / 3.4;  // -1..1
      const archY = 5.4 - normX * normX * 1.15 - Math.abs(py / 1.2) * 0.12;
      cPos.setXYZ(i, px, archY, py);
    }
    canopyGeo.computeVertexNormals();
    const initCanopyTex = makeCanopyTex(CANOPY_PALETTES[canopyIdx % CANOPY_PALETTES.length]);
    this.canopyMat = new THREE.MeshStandardMaterial({
      map: initCanopyTex,
      emissive: 0xffffff, emissiveMap: initCanopyTex, emissiveIntensity: 0.42,
      side: THREE.DoubleSide, roughness: 0.52, metalness: 0.05
    });
    this.canopyMesh = new THREE.Mesh(canopyGeo, this.canopyMat);
    this.chuteGroup.add(this.canopyMesh);

    // 8 suspension lines from harness pack cleanly to the overhead canopy arch
    const lineMat = new THREE.LineBasicMaterial({ color: 0xdde8f5, transparent: true, opacity: 0.75 });
    const linePts = [];
    const anchorPts = [
      [-3.3, 4.2,  1.1], [-1.3, 5.15,  1.1], [1.3, 5.15,  1.1], [3.3, 4.2,  1.1],
      [-3.3, 4.2, -1.1], [-1.3, 5.15, -1.1], [1.3, 5.15, -1.1], [3.3, 4.2, -1.1]
    ];
    for (const [ax, ay, az] of anchorPts) {
      linePts.push(new THREE.Vector3(ax < 0 ? -0.22 : 0.22, 0.05, az < 0 ? -0.15 : 0.15));
      linePts.push(new THREE.Vector3(ax, ay, az));
    }
    const linesGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    this.chuteLines = new THREE.LineSegments(linesGeo, lineMat);
    this.chuteGroup.add(this.chuteLines);

    // --- Diegetic Wingtip/Paw Airflow & Combo Ribbons ---
    this.ribbons = [];
    const maxPts = 22;
    for (let r = 0; r < 2; r++) {
      const arr = new Float32Array(maxPts * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x38e0ff, transparent: true, opacity: 0.72
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      this.ribbons.push({ line, mat, pts: arr, lastPaw: new THREE.Vector3(), sampleSec: 0,
        history: Array.from({ length: maxPts - 1 }, () => new THREE.Vector3()) });
    }

    this.ragdollTimer = 0; // >0 = floppy ragdoll tumble!
    this.chuteDeploy = 0;
    this.time = 0;
    this.collarState = "CYAN";
  }

  setCanopyPalette(idx) {
    const pal = CANOPY_PALETTES[idx % CANOPY_PALETTES.length];
    const tex = makeCanopyTex(pal);
    this.canopyMat.map = tex;
    this.canopyMat.emissiveMap = tex;
    this.canopyMat.needsUpdate = true;
  }

  triggerRagdollImpulse(dur = 0.85, strength = 10) {
    this.ragdollTimer = Math.max(this.ragdollTimer, dur);
    for (const l of this.limbs) {
      l.jY.v += (Math.random() - 0.5) * strength;
      l.jZ.v += (Math.random() - 0.5) * strength;
      l.jKnee.v += (Math.random() - 0.5) * strength;
    }
    this.headJX.v += (Math.random() - 0.5) * strength * 0.8;
    this.headJY.v += (Math.random() - 0.5) * strength * 0.8;
  }

  resetTrails(worldPos) {
    for (const r of this.ribbons) {
      r.sampleSec = 0;
      r.lastPaw.copy(worldPos);
      for (const p of r.history) p.copy(worldPos);
    }
  }

  update(dt, state) {
    this.time += dt;
    const t = this.time;
    const isFloppy = this.ragdollTimer > 0;
    if (this.ragdollTimer > 0) this.ragdollTimer = Math.max(0, this.ragdollTimer - dt);

    // Active Ragdoll stiffness & damping
    const stiff = isFloppy ? 18 : 115;
    const damp  = isFloppy ? 3.2 : 11.5;

    const wind = Math.max(0.2, state.speed01 || 0);
    const carveX = state.steerX || 0;
    const carveY = state.steerY || 0;
    const grabbing = !!state.grabbing;
    const canopy = !!state.canopyOpen;
    const onRamp = !!state.onRamp;

    // Frame the paws on the ramp floor without changing the launch altitude.
    const { rampPawClearanceM, exitSettleSec } = tuning.camera;
    this.bodyPivot.position.y = onRamp ? rampPawClearanceM :
      Math.max(0, this.bodyPivot.position.y - rampPawClearanceM * dt / exitSettleSec);

    // Body trick spin & weight-transfer banking
    this.bodyPivot.rotation.set(
      state.trickRotX + (canopy ? -0.95 : carveY * 0.42),
      state.trickRotY,
      state.trickRotZ - carveX * 0.58
    );

    // Head looks into the turn with wind bob
    const hTX = onRamp ? -0.1 : (canopy ? 0.35 : -0.25 + carveY * 0.25);
    const hTY = carveX * 0.45 + Math.sin(t * 7) * 0.04 * wind;
    this.headPivot.rotation.x = this.headJX.step(hTX, stiff * 0.8, damp * 0.9, dt);
    this.headPivot.rotation.y = this.headJY.step(hTY, stiff * 0.8, damp * 0.9, dt);

    // Ears flutter in the windstream
    for (let i = 0; i < 2; i++) {
      const targetEar = -0.35 - wind * 0.55 + Math.sin(t * (16 + i * 3)) * 0.14 * wind;
      this.ears[i].rotation.x = this.earJ[i].step(targetEar, 85, 8, dt);
    }

    // Articulated 4 Limbs (spread-eagle skydiving, tucked dive, paw-grab, canopy hang, or floppy ragdoll!)
    for (let i = 0; i < this.limbs.length; i++) {
      const l = this.limbs[i];
      let tY = 0, tZ = 0, tK = 0;
      if (onRamp) {
        tZ = -l.side * 1.15;
        tY = l.front ? 0.15 : -0.15;
        tK = -l.side * 0.25;
      } else if (canopy) {
        tZ = l.front ? l.side * 0.55 : -l.side * 0.95;
        tY = l.front ? 0.4 : -0.2;
        tK = l.side * 0.3;
      } else if (grabbing) {
        // Tony Hawk Paw Grab pose: limbs tucked tight!
        tZ = -l.side * 0.9;
        tY = l.front ? -0.75 * l.side : 0.75 * l.side;
        tK = -l.side * 1.1;
      } else {
        // Heroic skydiving arch + wind flutter + carve weight transfer
        const flutter = Math.sin(t * (14 + i * 2.3)) * 0.16 * wind;
        const diveTuck = Math.max(0, carveY) * 0.55;
        tZ = l.side * (0.28 - diveTuck + flutter) - carveX * 0.24;
        tY = l.front ? -l.side * (0.22 + diveTuck * 0.5) : l.side * (0.32 + diveTuck * 0.4);
        tK = l.side * (0.35 + flutter * 0.7);
      }
      l.hip.rotation.y = l.jY.step(tY, stiff, damp, dt);
      l.hip.rotation.z = l.jZ.step(tZ, stiff, damp, dt);
      l.knee.rotation.z = l.jKnee.step(tK, stiff * 0.9, damp * 0.85, dt);
    }

    // 7-segment bushy Ragdoll tail whipping realistically in the airstream
    for (let i = 0; i < this.tailSegs.length; i++) {
      const seg = this.tailSegs[i];
      const waveX = (canopy ? -0.18 : 0.22) + Math.sin(t * 13 - i * 0.65) * 0.16 * wind;
      const waveY = -carveX * 0.26 + Math.cos(t * 11 - i * 0.7) * 0.18 * wind;
      seg.piv.rotation.x = seg.jX.step(waveX, isFloppy ? 24 : 90, isFloppy ? 3 : 9, dt);
      seg.piv.rotation.y = seg.jY.step(waveY, isFloppy ? 24 : 90, isFloppy ? 3 : 9, dt);
    }

    // Diegetic Altimeter Collar color & pulse
    const alt = state.altFt || 14000;
    if (alt > 4800) {
      this.collarMat.color.setHex(0x38e0ff);
      this.collarMat.emissive.setHex(0x38e0ff);
      this.collarMat.emissiveIntensity = 1.8 + (state.supercharged ? Math.sin(t * 18) * 1.2 : 0);
      this.collarState = state.supercharged ? "2× STORM" : "CYAN";
    } else if (alt > 2200) {
      this.collarMat.color.setHex(0xffbe3b);
      this.collarMat.emissive.setHex(0xffbe3b);
      this.collarMat.emissiveIntensity = 2.0 + Math.sin(t * 8) * 0.7;
      this.collarState = "AMBER";
    } else {
      const pulse = canopy ? 1.5 : (1.5 + Math.sin(t * 18) * 1.5);
      const col = canopy ? 0x4ef29e : 0xff3b5c;
      this.collarMat.color.setHex(col);
      this.collarMat.emissive.setHex(col);
      this.collarMat.emissiveIntensity = pulse;
      this.collarState = canopy ? "CHUTE OK" : "PULL!";
    }

    if (state.reduced) this.collarMat.emissiveIntensity = 1.8;

    // Parachute inflation & billowing animation
    this.chuteGroup.visible = canopy;
    if (canopy) {
      this.chuteDeploy = Math.min(1, this.chuteDeploy + dt * 3.8);
      const s = 0.25 + 0.75 * Math.sin(this.chuteDeploy * Math.PI * 0.5);
      this.chuteGroup.scale.set(s, s, s);
      this.chuteGroup.rotation.z = -carveX * 0.28;
      this.chuteGroup.rotation.x = state.flaring ? -0.35 : carveY * 0.16;
    } else {
      this.chuteDeploy = 0;
    }

    // Update Diegetic Paw Airflow / Combo Ribbons in world space
    const pawWorld = new THREE.Vector3();
    const comboMult = state.comboMult || 0;
    const ribbonCol = state.supercharged ? 0xffbe3b : comboMult >= 4 ? 0xff5b7e : comboMult >= 2 ? 0x4ef29e : 0x38e0ff;
    for (let r = 0; r < 2; r++) {
      const rib = this.ribbons[r];
      rib.mat.color.setHex(ribbonCol);
      rib.mat.opacity = onRamp ? 0 : Math.min(0.92, 0.28 + comboMult * 0.12 + wind * 0.2);
      this.limbs[r].paw.getWorldPosition(pawWorld);
      // Sample a fixed length of flight time, not a history of display frames.
      rib.sampleSec += dt;
      while (rib.sampleSec >= tuning.timing.trailSampleSec) {
        rib.sampleSec -= tuning.timing.trailSampleSec;
        const p = rib.history.pop();
        rib.history.unshift(p.lerpVectors(rib.lastPaw, pawWorld, 1 - rib.sampleSec / dt));
      }
      rib.lastPaw.copy(pawWorld);
      pawWorld.toArray(rib.pts);
      rib.history.forEach((p, i) => p.toArray(rib.pts, (i + 1) * 3));
      rib.line.geometry.attributes.position.needsUpdate = true;
    }
  }
}
