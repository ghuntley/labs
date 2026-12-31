// Interactive WebGL2 3D Pentagram (K5) & K_N Hypergraph Visualiser for Multiquine (mqc)
// Dual-layer renderer:
//   1. WebGL2 3D core (starfield, ritual rings, pentagram chords, 20 curved directed edges,
//      5 self-loop halos, K_N Fibonacci-sphere hypergraph shell, additive plasma laser pulses)
//   2. Crisp DPR-scaled 2D overlay (clickable node badges, shockwave tags, optional crimson drips)
// Responds to global window mouse parallax (even unfocused) + pointer drag orbit.

const DEFAULT_CORE = [
  { id: "ruby", name: "Ruby", short: "RB", color: "#ff2a55" },
  { id: "python", name: "Python", short: "PY", color: "#ffd94a" },
  { id: "lua", name: "Lua", short: "LUA", color: "#38b6ff" },
  { id: "js", name: "JavaScript", short: "QJS", color: "#00e676" },
  { id: "php", name: "PHP", short: "PHP", color: "#b072ff" },
];

function hexToRgb(hex) {
  const clean = String(hex || "#ff2a55").replace("#", "");
  const n = parseInt(clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Minimal 4x4 matrix math (column-major)
function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function mat4Translate(x, y, z) {
  const m = mat4Identity();
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}

function mat4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = mat4Identity();
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
  return m;
}

function mat4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = mat4Identity();
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
  return m;
}

function mat4RotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = mat4Identity();
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
  return m;
}

function projectPoint(mvp, p, width, height) {
  const x = p[0], y = p[1], z = p[2];
  const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
  const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
  const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
  if (cw <= 0.001) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (-ndcY * 0.5 + 0.5) * height,
    w: cw,
  };
}

function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vecLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vecNorm(a) {
  const l = vecLen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function vecCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function evalQuadBezier(p0, p1, p2, t) {
  const mt = 1 - t;
  return [
    mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
    mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
    mt * mt * p0[2] + 2 * mt * t * p1[2] + t * t * p2[2],
  ];
}

function createShader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || "Shader compile failed");
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, createShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, createShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || "Program link failed");
  }
  return prog;
}

const LINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;
uniform mat4 uMVP;
out vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const LINE_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  fragColor = vCol;
}`;

const POINT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;
layout(location = 2) in float aSize;
uniform mat4 uMVP;
uniform float uDpr;
out vec4 vCol;
void main() {
  vCol = aCol;
  vec4 clip = uMVP * vec4(aPos, 1.0);
  gl_Position = clip;
  float dist = max(0.8, clip.w);
  gl_PointSize = clamp(aSize * uDpr / dist, 1.5, 110.0);
}`;

const POINT_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  if (d > 1.0) discard;
  float core = pow(max(0.0, 1.0 - d), 2.8);
  float glow = pow(max(0.0, 1.0 - d), 1.35) * 0.55;
  float alpha = (core + glow) * vCol.a;
  vec3 col = mix(vCol.rgb, vec3(1.0), core * 0.65);
  fragColor = vec4(col * alpha, alpha);
}`;

const BG_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.999, 1.0);
}`;

const BG_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform float uHyper;
uniform vec2 uMouse;
uniform float uPulseFlash;
out vec4 fragColor;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  vec2 center = uMouse * 0.14;
  float r = length(p - center);

  // Obsidian-crimson void shifting toward electric indigo in KN hypergraph mode
  vec3 coreColA = vec3(0.18, 0.015, 0.045);
  vec3 coreColB = vec3(0.03, 0.06, 0.18);
  vec3 edgeCol = vec3(0.02, 0.005, 0.018);

  vec3 base = mix(mix(coreColA, coreColB, uHyper), edgeCol, smoothstep(0.0, 1.35, r));
  float wave = 0.5 + 0.5 * sin(r * 10.0 - uTime * 1.4);
  base += mix(vec3(0.05, 0.005, 0.012), vec3(0.008, 0.03, 0.06), uHyper) * wave * (1.0 - smoothstep(0.0, 1.4, r));

  // Subtle plasma flash when a Wasm transition fires
  base += vec3(0.14, 0.03, 0.05) * uPulseFlash * (1.0 - smoothstep(0.0, 1.2, r));

  // Fine retro radial vignette
  float vig = smoothstep(1.65, 0.45, length(p));
  fragColor = vec4(base * vig + vec3(0.012, 0.004, 0.01), 1.0);
}`;

export class Pentagram3D {
  constructor(glCanvas, overlayCanvas, { onSelectNode } = {}) {
    this.glCanvas = glCanvas;
    this.ovCanvas = overlayCanvas;
    this.ovCtx = overlayCanvas.getContext("2d");
    this.onSelectNode = onSelectNode || (() => {});

    this.nodes = DEFAULT_CORE.map((n, i) => ({ ...n, index: i }));
    this.tierACount = 5;
    this.tierANodes = [];
    this.mode = "k5"; // "k5" | "kn"
    this.hyperBlend = 0; // animated 0 -> 1
    this.dripsEnabled = true;

    // Matrix state: verified edges & active highlight
    this.verifiedEdges = new Set(); // "from:to"
    this.edgeStatus = new Map(); // "from:to" -> { ok, execMs, bytes }
    this.hoveredEdge = null; // { from, to } | null
    this.activeEdge = null; // { from, to, startedAt, label }
    this.pulses = []; // live laser projectiles
    this.shockwaves = []; // { nodeIdx, color, age }
    this.nodeFlash = new Float32Array(5);
    this.globalFlash = 0;

    // Camera / interaction
    this.mouseX = 0; // normalized -1..1 from global window
    this.mouseY = 0;
    this.dragYaw = 0;
    this.dragPitch = 0;
    this.dragging = false;
    this.dragMoved = false;
    this.lastPtrX = 0;
    this.lastPtrY = 0;
    this.projectedNodes = [];

    // Geometry constants
    this.pentRadius = 1.55;
    this.pentVerts = this._computePentagramVertices(5, this.pentRadius);
    this.selfLoops = this._computeSelfLoops(this.pentVerts);
    this.directedCurves = this._computeDirectedCurves(this.pentVerts);
    this.stars = this._createStarfield(380);
    this.knShell = this._createFibonacciShell(240, 2.85);
    this.drips = this._createDrips(26);

    // WebGL2 init (with graceful 2D fallback)
    this.gl = null;
    this.useFallback2D = false;
    try {
      this._initGL();
    } catch {
      this.useFallback2D = true;
    }

    this._bindEvents();
    this.resize();
    this.rafId = null;
    this.tStart = performance.now();
    this.lastFrame = this.tStart;
    this.start();
  }

  _computePentagramVertices(n, radius) {
    const verts = [];
    for (let i = 0; i < n; i++) {
      // Point upright: node 0 at top (-90° -> +pi/2)
      const angle = Math.PI / 2 - (i * 2 * Math.PI) / n;
      verts.push([
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        Math.sin(angle * 2) * 0.14,
      ]);
    }
    return verts;
  }

  _computeSelfLoops(verts) {
    return verts.map((v) => {
      const radial = vecNorm([v[0], v[1], 0]);
      const tang = [-radial[1], radial[0], 0];
      const up = [0, 0, 1];
      const loopR = 0.34;
      const center = vecAdd(v, vecScale(radial, loopR * 1.12));
      const pts = [];
      const segs = 32;
      for (let k = 0; k <= segs; k++) {
        const a = (k / segs) * Math.PI * 2;
        const p = vecAdd(
          center,
          vecAdd(
            vecScale(radial, -Math.cos(a) * loopR),
            vecAdd(vecScale(tang, Math.sin(a) * loopR * 0.85), vecScale(up, Math.sin(a) * 0.16))
          )
        );
        pts.push(p);
      }
      return { center, pts };
    });
  }

  _computeDirectedCurves(verts) {
    const curves = new Map();
    const n = verts.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const p0 = verts[i];
        const p2 = verts[j];
        const mid = vecScale(vecAdd(p0, p2), 0.5);
        const dir = vecNorm(vecSub(p2, p0));
        const perp = vecNorm(vecCross(dir, [0, 0, 1]));
        // Bow (i->j) and (j->i) opposite ways so both directed edges read clearly
        const archZ = 0.24 + ((i + j) % 2) * 0.14;
        const offset = vecAdd(vecScale(perp, 0.22), [0, 0, archZ * (i < j ? 1 : -1)]);
        const p1 = vecAdd(mid, offset);
        const pts = [];
        const segs = 22;
        for (let k = 0; k <= segs; k++) {
          pts.push(evalQuadBezier(p0, p1, p2, k / segs));
        }
        curves.set(`${i}:${j}`, { p0, p1, p2, pts });
      }
    }
    return curves;
  }

  _createStarfield(count) {
    const pts = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const r = 4.2 + rand() * 7.5;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      pts.push({
        pos: [
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta),
        ],
        size: 1.5 + rand() * 5.2,
        tint: rand(),
        phase: rand() * Math.PI * 2,
      });
    }
    return pts;
  }

  _createFibonacciShell(count, radius) {
    const nodes = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / Math.max(1, count - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      const r = radius * (0.94 + (i % 7) * 0.025);
      const pos = [Math.cos(theta) * rad * r, y * r, Math.sin(theta) * rad * r];
      const hub = i % 5;
      nodes.push({ pos, hub, phase: i * 0.37 });
    }
    return nodes;
  }

  _createDrips(count) {
    const drips = [];
    for (let i = 0; i < count; i++) {
      drips.push({
        xFrac: (i + 0.5) / count + ((i % 3) - 1) * 0.008,
        speed: 14 + (i % 5) * 6,
        maxLen: 24 + ((i * 19) % 58),
        phase: (i * 1.7) % 6.28,
        width: 1.5 + (i % 3) * 0.9,
      });
    }
    return drips;
  }

  _initGL() {
    const gl = this.glCanvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;

    this.bgProg = createProgram(gl, BG_VS, BG_FS);
    this.lineProg = createProgram(gl, LINE_VS, LINE_FS);
    this.pointProg = createProgram(gl, POINT_VS, POINT_FS);

    this.lineVAO = gl.createVertexArray();
    this.lineVBO = gl.createBuffer();
    gl.bindVertexArray(this.lineVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);

    this.pointVAO = gl.createVertexArray();
    this.pointVBO = gl.createBuffer();
    gl.bindVertexArray(this.pointVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);

    this.emptyVAO = gl.createVertexArray();
    gl.bindVertexArray(null);

    this.uBg = {
      time: gl.getUniformLocation(this.bgProg, "uTime"),
      hyper: gl.getUniformLocation(this.bgProg, "uHyper"),
      mouse: gl.getUniformLocation(this.bgProg, "uMouse"),
      flash: gl.getUniformLocation(this.bgProg, "uPulseFlash"),
    };
    this.uLineMVP = gl.getUniformLocation(this.lineProg, "uMVP");
    this.uPointMVP = gl.getUniformLocation(this.pointProg, "uMVP");
    this.uPointDpr = gl.getUniformLocation(this.pointProg, "uDpr");
  }

  _bindEvents() {
    // Global mouse parallax — responds even when unfocused / hovering UI panels!
    this._onMouseMove = (ev) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.mouseX = (ev.clientX / w) * 2 - 1;
      this.mouseY = (ev.clientY / h) * 2 - 1;
      if (this.dragging) {
        const dx = ev.clientX - this.lastPtrX;
        const dy = ev.clientY - this.lastPtrY;
        if (Math.hypot(dx, dy) > 3) this.dragMoved = true;
        this.dragYaw += dx * 0.0065;
        this.dragPitch = Math.max(-1.0, Math.min(1.0, this.dragPitch + dy * 0.0065));
        this.lastPtrX = ev.clientX;
        this.lastPtrY = ev.clientY;
      }
    };
    this._onPtrDown = (ev) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPtrX = ev.clientX;
      this.lastPtrY = ev.clientY;
    };
    this._onPtrUp = (ev) => {
      const wasClick = this.dragging && !this.dragMoved;
      this.dragging = false;
      if (wasClick) {
        const rect = this.ovCanvas.getBoundingClientRect();
        const lx = ev.clientX - rect.left;
        const ly = ev.clientY - rect.top;
        for (const pn of this.projectedNodes) {
          if (Math.hypot(lx - pn.x, ly - pn.y) < 30) {
            this.onSelectNode(pn.index);
            break;
          }
        }
      }
    };
    this._onResize = () => this.resize();

    window.addEventListener("mousemove", this._onMouseMove, { passive: true });
    this.ovCanvas.addEventListener("pointerdown", this._onPtrDown);
    window.addEventListener("pointerup", this._onPtrUp);
    window.addEventListener("resize", this._onResize);

    if (typeof ResizeObserver !== "undefined" && this.ovCanvas.parentElement) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.ovCanvas.parentElement);
    }
  }

  resize() {
    const parent = this.glCanvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    this.width = w;
    this.height = h;
    this.dpr = dpr;

    this.glCanvas.width = Math.floor(w * dpr);
    this.glCanvas.height = Math.floor(h * dpr);
    this.ovCanvas.width = Math.floor(w * dpr);
    this.ovCanvas.height = Math.floor(h * dpr);

    if (this.gl) {
      this.gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    }
  }

  setNodes(coreNodes) {
    if (!Array.isArray(coreNodes) || coreNodes.length === 0) return;
    this.nodes = coreNodes.slice(0, 5).map((n, i) => ({
      id: n.id,
      name: n.name,
      short: n.short || n.id.slice(0, 3).toUpperCase(),
      color: n.color || DEFAULT_CORE[i % 5].color,
      index: i,
    }));
  }

  setHypergraphData(tierACount, tierANodes = []) {
    this.tierACount = Math.max(this.nodes.length, Number(tierACount) || 5);
    this.tierANodes = Array.isArray(tierANodes) ? tierANodes : [];
    const shellCount = Math.max(40, Math.min(360, this.tierACount > 5 ? this.tierACount : 120));
    this.knShell = this._createFibonacciShell(shellCount, 2.85);
  }

  setMode(mode) {
    this.mode = mode === "kn" ? "kn" : "k5";
  }

  setDrips(enabled) {
    this.dripsEnabled = Boolean(enabled);
  }

  setHoveredEdge(edge) {
    this.hoveredEdge = edge;
  }

  resetVerification() {
    this.verifiedEdges.clear();
    this.edgeStatus.clear();
  }

  markEdgeStart(fromIdx, toIdx) {
    this.activeEdge = { from: fromIdx, to: toIdx, startedAt: performance.now(), label: "" };
    const col = this.nodes[fromIdx]?.color || "#ff2a55";
    this.pulses.push({
      from: fromIdx,
      to: toIdx,
      t: 0,
      speed: fromIdx === toIdx ? 1.8 : 2.15,
      color: hexToRgb(col),
      ok: true,
    });
    this.nodeFlash[fromIdx] = 1.0;
    this.globalFlash = Math.max(this.globalFlash, 0.45);
  }

  markEdgeResult(fromIdx, toIdx, ok, execMs, bytes) {
    const key = `${fromIdx}:${toIdx}`;
    this.edgeStatus.set(key, { ok, execMs, bytes });
    if (ok) this.verifiedEdges.add(key);

    const toCol = ok ? [0.05, 1.0, 0.56] : [1.0, 0.22, 0.28];
    this.nodeFlash[toIdx] = 1.0;
    this.globalFlash = Math.max(this.globalFlash, ok ? 0.75 : 0.4);
    this.shockwaves.push({ nodeIdx: toIdx, color: toCol, age: 0 });

    const fromName = this.nodes[fromIdx]?.short || String(fromIdx);
    const toName = this.nodes[toIdx]?.short || String(toIdx);
    this.activeEdge = {
      from: fromIdx,
      to: toIdx,
      startedAt: performance.now(),
      ok,
      label: `${fromName} → ${toName} · ${Math.round(execMs)}ms · ${ok ? "SHA-256 OK" : "MISMATCH"}`,
    };
  }

  start() {
    if (this.rafId) return;
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;
      this._update(dt, (now - this.tStart) / 1000);
      this._render((now - this.tStart) / 1000);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener("mousemove", this._onMouseMove);
    window.removeEventListener("pointerup", this._onPtrUp);
    window.removeEventListener("resize", this._onResize);
    if (this._ro) this._ro.disconnect();
  }

  _update(dt, t) {
    const targetHyper = this.mode === "kn" ? 1 : 0;
    this.hyperBlend += (targetHyper - this.hyperBlend) * Math.min(1, dt * 4.5);

    this.globalFlash = Math.max(0, this.globalFlash - dt * 1.9);
    for (let i = 0; i < 5; i++) {
      this.nodeFlash[i] = Math.max(0, this.nodeFlash[i] - dt * 2.2);
    }

    // Update live laser pulses along directed curves / self loops
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.t += dt * p.speed;
      if (p.t >= 1.15) {
        this.pulses.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].age += dt;
      if (this.shockwaves[i].age > 0.9) this.shockwaves.splice(i, 1);
    }

    // Subtle ambient pulse if nothing has fired recently so the stage feels alive
    if (this.pulses.length === 0 && Math.floor(t * 0.7) !== Math.floor((t - dt) * 0.7)) {
      const a = Math.floor(t * 1.3) % 5;
      const b = (a + 2) % 5; // pentagram star chord
      this.pulses.push({
        from: a,
        to: b,
        t: 0,
        speed: 0.78,
        color: [0.95, 0.25, 0.36],
        ambient: true,
      });
    }
  }

  _buildMVP(t) {
    const aspect = Math.max(0.5, this.width / Math.max(1, this.height));
    const camZ = 4.65 + this.hyperBlend * 2.65;
    const proj = mat4Perspective((46 * Math.PI) / 180, aspect, 0.1, 40);
    const trans = mat4Translate(0, 0.02, -camZ);

    const yaw = this.dragYaw + this.mouseX * 0.36 + t * (0.14 + this.hyperBlend * 0.1);
    const pitch = this.dragPitch + this.mouseY * 0.22 + Math.sin(t * 0.4) * 0.09;
    const roll = Math.sin(t * 0.22) * 0.06;

    const rot = mat4Mul(mat4RotateX(pitch), mat4Mul(mat4RotateY(yaw), mat4RotateZ(roll)));
    return mat4Mul(proj, mat4Mul(trans, rot));
  }

  _pushLine(arr, p0, p1, r, g, b, a) {
    arr.push(p0[0], p0[1], p0[2], r, g, b, a, p1[0], p1[1], p1[2], r, g, b, a);
  }

  _pushPoint(arr, p, r, g, b, a, size) {
    arr.push(p[0], p[1], p[2], r, g, b, a, size);
  }

  _render(t) {
    const mvp = this._buildMVP(t);
    this.projectedNodes = [];
    for (let i = 0; i < this.nodes.length; i++) {
      const p = projectPoint(mvp, this.pentVerts[i], this.width, this.height);
      if (p) this.projectedNodes.push({ ...p, index: i, node: this.nodes[i] });
    }

    if (this.useFallback2D || !this.gl) {
      this._renderFallback2D(t, mvp);
      this._renderOverlay(t, mvp);
      return;
    }

    const gl = this.gl;
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 1. Background plasma void shader
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.bgProg);
    gl.uniform1f(this.uBg.time, t);
    gl.uniform1f(this.uBg.hyper, this.hyperBlend);
    gl.uniform2f(this.uBg.mouse, this.mouseX, -this.mouseY);
    gl.uniform1f(this.uBg.flash, this.globalFlash);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Build dynamic line & point streams
    const lines = [];
    const points = [];

    // Starfield dust
    for (const s of this.stars) {
      const tw = 0.45 + 0.55 * Math.sin(t * 1.8 + s.phase);
      const r = this.hyperBlend > 0.5 ? 0.55 : 0.95;
      const g = 0.55 + this.hyperBlend * 0.25;
      const b = 0.72 + this.hyperBlend * 0.28;
      this._pushPoint(points, s.pos, r, g, b, tw * 0.42, s.size * 2.1);
    }

    // Arcane outer ritual circle + pentagon frame
    const ringSegs = 90;
    const outerR = this.pentRadius + 0.22;
    const innerR = this.pentRadius - 0.14;
    for (let k = 0; k < ringSegs; k++) {
      const a0 = (k / ringSegs) * Math.PI * 2;
      const a1 = ((k + 1) / ringSegs) * Math.PI * 2;
      const p0 = [Math.cos(a0) * outerR, Math.sin(a0) * outerR, 0];
      const p1 = [Math.cos(a1) * outerR, Math.sin(a1) * outerR, 0];
      const pulse = 0.24 + 0.08 * Math.sin(a0 * 5 - t * 2.0);
      this._pushLine(lines, p0, p1, 0.92, 0.14, 0.26, pulse);

      const q0 = [Math.cos(a0) * (innerR - 0.55), Math.sin(a0) * (innerR - 0.55), Math.sin(t * 0.6) * 0.08];
      const q1 = [Math.cos(a1) * (innerR - 0.55), Math.sin(a1) * (innerR - 0.55), Math.sin(t * 0.6) * 0.08];
      this._pushLine(lines, q0, q1, 0.45, 0.08, 0.18, 0.16);

      // Tilted equatorial orbit halo
      const e0 = [Math.cos(a0) * (outerR + 0.45), Math.sin(a0) * 0.36, Math.sin(a0) * (outerR + 0.45)];
      const e1 = [Math.cos(a1) * (outerR + 0.45), Math.sin(a1) * 0.36, Math.sin(a1) * (outerR + 0.45)];
      this._pushLine(lines, e0, e1, 0.22, 0.6, 0.95, 0.08 + this.hyperBlend * 0.16);
    }

    // Core pentagram star chords (0->2->4->1->3->0)
    const starOrder = [0, 2, 4, 1, 3, 0];
    for (let s = 0; s < 5; s++) {
      const va = this.pentVerts[starOrder[s]];
      const vb = this.pentVerts[starOrder[s + 1]];
      const glow = 0.42 + 0.16 * Math.sin(t * 2.8 + s * 1.2);
      this._pushLine(lines, va, vb, 1.0, 0.18, 0.32, glow);
    }

    // All 20 directed K5 edges
    for (const [key, curve] of this.directedCurves.entries()) {
      const [fi, ti] = key.split(":").map(Number);
      const isVerified = this.verifiedEdges.has(key);
      const isHovered = this.hoveredEdge && this.hoveredEdge.from === fi && this.hoveredEdge.to === ti;
      const isActive = this.activeEdge && this.activeEdge.from === fi && this.activeEdge.to === ti && (performance.now() - this.activeEdge.startedAt) < 1200;
      const status = this.edgeStatus.get(key);

      let r = 0.55, g = 0.16, b = 0.26, a = 0.15;
      if (isVerified) {
        r = 0.08; g = 0.95; b = 0.54; a = 0.48;
      } else if (status && !status.ok) {
        r = 1.0; g = 0.22; b = 0.24; a = 0.6;
      }
      if (isActive) {
        r = 0.95; g = 1.0; b = 0.85; a = 0.95;
      } else if (isHovered) {
        r = 0.42; g = 0.96; b = 1.0; a = 0.92;
      }

      const pts = curve.pts;
      for (let k = 0; k < pts.length - 1; k++) {
        this._pushLine(lines, pts[k], pts[k + 1], r, g, b, a);
      }
    }

    // 5 self-loop halos
    for (let i = 0; i < 5; i++) {
      const key = `${i}:${i}`;
      const loop = this.selfLoops[i];
      const baseCol = hexToRgb(this.nodes[i]?.color || "#ff2a55");
      const isVerified = this.verifiedEdges.has(key);
      const isHovered = this.hoveredEdge && this.hoveredEdge.from === i && this.hoveredEdge.to === i;
      const flash = this.nodeFlash[i];
      const r = isHovered ? 0.45 : isVerified ? 0.08 : baseCol[0];
      const g = isHovered ? 1.0 : isVerified ? 0.98 : baseCol[1];
      const b = isHovered ? 1.0 : isVerified ? 0.56 : baseCol[2];
      const a = Math.min(1, (isVerified ? 0.68 : 0.34) + flash * 0.65 + (isHovered ? 0.5 : 0));
      for (let k = 0; k < loop.pts.length - 1; k++) {
        this._pushLine(lines, loop.pts[k], loop.pts[k + 1], r, g, b, a);
      }
    }

    // K_N Hypergraph Fibonacci shell radiating around the pentagram core
    if (this.hyperBlend > 0.02) {
      const hb = this.hyperBlend;
      const rotSpeed = t * 0.12;
      const cosR = Math.cos(rotSpeed);
      const sinR = Math.sin(rotSpeed);
      for (let i = 0; i < this.knShell.length; i++) {
        const sn = this.knShell[i];
        const rx = sn.pos[0] * cosR - sn.pos[2] * sinR;
        const rz = sn.pos[0] * sinR + sn.pos[2] * cosR;
        const p = [rx * hb, sn.pos[1] * hb, rz * hb];
        const hubCol = hexToRgb(this.nodes[sn.hub % this.nodes.length]?.color || "#38b6ff");
        const pulse = 0.4 + 0.6 * Math.sin(t * 2.2 + sn.phase);
        this._pushPoint(points, p, hubCol[0], hubCol[1], hubCol[2], hb * (0.42 + pulse * 0.4), 18 + pulse * 10);
        if (i % 3 === 0) {
          this._pushLine(lines, this.pentVerts[sn.hub % 5], p, hubCol[0], hubCol[1], hubCol[2], hb * 0.14);
        }
      }
    }

    // Animated laser/plasma pulses with comet tails
    for (const pulse of this.pulses) {
      const tailLen = pulse.ambient ? 10 : 16;
      for (let k = 0; k < tailLen; k++) {
        const u = pulse.t - k * 0.028;
        if (u < 0 || u > 1) continue;
        let pos;
        if (pulse.from === pulse.to) {
          const loop = this.selfLoops[pulse.from];
          const idx = Math.floor(u * (loop.pts.length - 1));
          pos = loop.pts[idx];
        } else {
          const c = this.directedCurves.get(`${pulse.from}:${pulse.to}`);
          if (!c) continue;
          pos = evalQuadBezier(c.p0, c.p1, c.p2, u);
        }
        const fade = Math.pow(1 - k / tailLen, 1.8);
        const size = pulse.ambient ? 22 * fade : (k === 0 ? 78 : 54 * fade);
        const alpha = (pulse.ambient ? 0.48 : 0.96) * fade;
        this._pushPoint(points, pos, pulse.color[0], pulse.color[1], pulse.color[2], alpha, size);
      }
    }

    // Glowing 5 pentagram core vertex beacons
    for (let i = 0; i < 5; i++) {
      const v = this.pentVerts[i];
      const col = hexToRgb(this.nodes[i]?.color || "#ff2a55");
      const breathe = 0.5 + 0.5 * Math.sin(t * 3.1 + i * 1.25);
      const boost = this.nodeFlash[i] * 55;
      this._pushPoint(points, v, col[0], col[1], col[2], 0.95, 118 + breathe * 18 + boost);
      this._pushPoint(points, v, 1, 1, 1, 0.85, 42 + this.nodeFlash[i] * 24);
    }

    // Shockwave burst rings on verified arrival
    for (const sw of this.shockwaves) {
      const v = this.pentVerts[sw.nodeIdx];
      const r = 0.22 + sw.age * 1.05;
      const a = Math.max(0, 1 - sw.age / 0.9) * 0.85;
      const segs = 28;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        const p0 = [v[0] + Math.cos(a0) * r, v[1] + Math.sin(a0) * r, v[2]];
        const p1 = [v[0] + Math.cos(a1) * r, v[1] + Math.sin(a1) * r, v[2]];
        this._pushLine(lines, p0, p1, sw.color[0], sw.color[1], sw.color[2], a);
      }
    }

    // 3. Additive blend pass for lines & plasma points
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    if (lines.length > 0) {
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.uLineMVP, false, mvp);
      gl.bindVertexArray(this.lineVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVBO);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.LINES, 0, lines.length / 7);
    }

    if (points.length > 0) {
      gl.useProgram(this.pointProg);
      gl.uniformMatrix4fv(this.uPointMVP, false, mvp);
      gl.uniform1f(this.uPointDpr, this.dpr);
      gl.bindVertexArray(this.pointVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointVBO);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, points.length / 8);
    }

    this._renderOverlay(t, mvp);
  }

  _renderFallback2D(t, mvp) {
    const ctx = this.ovCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#0b0104";
    ctx.fillRect(0, 0, this.width, this.height);

    // Draw star chords & edges in 2D projection
    const starOrder = [0, 2, 4, 1, 3, 0];
    ctx.strokeStyle = "rgba(255,42,85,0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let s = 0; s < 5; s++) {
      const a = projectPoint(mvp, this.pentVerts[starOrder[s]], this.width, this.height);
      const b = projectPoint(mvp, this.pentVerts[starOrder[s + 1]], this.width, this.height);
      if (a && b) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();

    for (const [key, curve] of this.directedCurves.entries()) {
      const isVerified = this.verifiedEdges.has(key);
      ctx.strokeStyle = isVerified ? "rgba(0,230,118,0.65)" : "rgba(180,45,75,0.22)";
      ctx.lineWidth = isVerified ? 1.8 : 1;
      ctx.beginPath();
      curve.pts.forEach((pt, idx) => {
        const pr = projectPoint(mvp, pt, this.width, this.height);
        if (!pr) return;
        if (idx === 0) ctx.moveTo(pr.x, pr.y);
        else ctx.lineTo(pr.x, pr.y);
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderOverlay(t, mvp) {
    const ctx = this.ovCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.useFallback2D) {
      ctx.clearRect(0, 0, this.width, this.height);
    }

    // Optional subtle dripping blood effect along the top bezel
    if (this.dripsEnabled) {
      ctx.fillStyle = "rgba(190, 14, 34, 0.58)";
      for (const d of this.drips) {
        const x = d.xFrac * this.width;
        const len = 8 + ((Math.sin(t * 0.55 + d.phase) * 0.5 + 0.5) * d.maxLen);
        ctx.beginPath();
        ctx.roundRect(x - d.width / 2, 0, d.width, len, d.width);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, len, d.width * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Projected clickable node badges
    for (const pn of this.projectedNodes) {
      const col = pn.node.color || "#ff2a55";
      const selfOk = this.verifiedEdges.has(`${pn.index}:${pn.index}`);
      const isActive = this.activeEdge && (this.activeEdge.from === pn.index || this.activeEdge.to === pn.index) && (performance.now() - this.activeEdge.startedAt) < 900;

      const labelY = pn.y < this.height * 0.35 ? pn.y - 26 : pn.y + 28;
      const text = `${pn.node.short}`;
      ctx.font = '700 11px ui-monospace, "SF Mono", Menlo, monospace';
      const tw = ctx.measureText(text).width;
      const bw = tw + (selfOk ? 24 : 14);
      const bh = 20;

      // Subtle connecting tick
      ctx.strokeStyle = isActive ? "#ffffff" : col;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pn.x, pn.y);
      ctx.lineTo(pn.x, labelY > pn.y ? labelY - bh / 2 : labelY + bh / 2);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(10, 2, 6, 0.86)";
      ctx.strokeStyle = isActive ? "#ffffff" : selfOk ? "#00e676" : col;
      ctx.lineWidth = isActive ? 2 : 1.3;
      ctx.beginPath();
      ctx.roundRect(pn.x - bw / 2, labelY - bh / 2, bw, bh, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isActive ? "#ffffff" : "#f5eff2";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(selfOk ? `${text} ✓` : text, pn.x, labelY + 0.5);
    }

    // Active edge telemetry flash tag
    if (this.activeEdge && this.activeEdge.label) {
      const age = (performance.now() - this.activeEdge.startedAt) / 1000;
      if (age < 2.2) {
        const fade = age > 1.4 ? Math.max(0, 1 - (age - 1.4) / 0.8) : 1;
        let anchor = { x: this.width * 0.5, y: this.height * 0.5 };
        if (this.activeEdge.from === this.activeEdge.to) {
          const pn = this.projectedNodes[this.activeEdge.from];
          if (pn) anchor = { x: pn.x, y: Math.max(32, pn.y - 46) };
        } else {
          const c = this.directedCurves.get(`${this.activeEdge.from}:${this.activeEdge.to}`);
          if (c) {
            const mp = projectPoint(mvp, evalQuadBezier(c.p0, c.p1, c.p2, 0.5), this.width, this.height);
            if (mp) anchor = mp;
          }
        }
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.font = '700 11px ui-monospace, "SF Mono", Menlo, monospace';
        const w = ctx.measureText(this.activeEdge.label).width + 18;
        const clampedX = Math.max(w / 2 + 12, Math.min(this.width - w / 2 - 12, anchor.x));
        const clampedY = Math.max(24, Math.min(this.height - 24, anchor.y));
        ctx.fillStyle = "rgba(8, 2, 6, 0.9)";
        ctx.strokeStyle = this.activeEdge.ok === false ? "#ff3b4f" : "#00e676";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(clampedX - w / 2, clampedY - 12, w, 24, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = this.activeEdge.ok === false ? "#ff9aa2" : "#aaffcc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(this.activeEdge.label, clampedX, clampedY + 0.5);
        ctx.restore();
      }
    }

    // Hypergraph count badge inside canvas bottom-left when in KN mode
    if (this.hyperBlend > 0.25) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (this.hyperBlend - 0.25) / 0.5);
      ctx.font = '700 11px ui-monospace, "SF Mono", Menlo, monospace';
      const label = `K_${this.tierACount} HYPERGRAPH · ${this.tierACount * this.tierACount} DIRECTED EDGES`;
      ctx.fillStyle = "rgba(6, 12, 26, 0.85)";
      const tw = ctx.measureText(label).width + 16;
      ctx.strokeStyle = "#38b6ff";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(14, this.height - 36, tw, 24, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#b8ebff";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 22, this.height - 23.5);
      ctx.restore();
    }

    ctx.restore();
  }
}
