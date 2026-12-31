// Real-time WebGL2 GLSL Raymarched 3D Demoscene & Parallax Blood Ouroboros Engine
// Features:
//  - Raymarched 3D Ouroboros Torus Knot with wet specular crimson Fresnel blood shading
//  - 3D Spiraling Blood Warp Tunnel & Multi-Layer Parallax Starfield
//  - 3D Perspective Scrolling Retrowave Horizon Grid + Copper Raster Bars
//  - Procedural Dripping Blood Fluid Curtain with glossy specular highlights
//  - Toggleable CRT post-processing (scanlines, barrel curvature, chromatic aberration, bloom)
//  - Transparent 2D overlay canvas for razor-sharp stage telemetry & sine-wave warez greetz scroller

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uProgress;
uniform float uSpeed;
uniform float uPulse;
uniform float uFlash;
uniform float uGreen;
uniform float uCrt;

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Smooth 2D hash for procedural starfield & dripping blood fluid
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

// Signed distance to a sculpted 3D Ouroboros torus knot
vec2 mapScene(vec3 p) {
  float t = uTime * 0.65;
  vec3 q = p;
  q.xz *= rot(t * 0.7 + uMouse.x * 1.1);
  q.xy *= rot(t * 0.45 + uMouse.y * 0.8);

  // Sculpted twisted torus with undulating organic snake scales
  float R = 1.25;
  float r = 0.24 + 0.04 * sin(atan(q.y, q.x) * 14.0 - uTime * 5.0);
  vec2 d = vec2(length(q.xy) - R, q.z);
  float ang = atan(q.y, q.x);
  // Subtle spiral twist cross-section
  d *= rot(ang * 2.0 + uTime * 2.0);
  float torus = length(d) - r;

  // Orbiting 3D chrome-crimson vector balls
  float balls = 1e6;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float a = uTime * 1.6 + fi * 1.0471975;
    vec3 bp = vec3(cos(a) * 1.95, sin(a * 2.0) * 0.65, sin(a) * 1.95);
    balls = min(balls, length(p - bp) - 0.16);
  }
  if (balls < torus) return vec2(balls, 2.0);
  return vec2(torus, 1.0);
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.004, 0.0);
  return normalize(vec3(
    mapScene(p + e.xyy).x - mapScene(p - e.xyy).x,
    mapScene(p + e.yxy).x - mapScene(p - e.yxy).x,
    mapScene(p + e.yyx).x - mapScene(p - e.yyx).x
  ));
}

// 3D Polar Blood Warp Tunnel + Horizon Grid Background
vec3 renderBackground(vec2 uv, float spd) {
  vec2 p = uv + uMouse * vec2(0.18, 0.12);
  float r = length(p) + 0.001;
  float a = atan(p.y, p.x);

  // Polar tunnel coordinates
  float z = 0.85 / r + uTime * (1.2 + spd * 2.6);
  float swirl = a + sin(z * 0.4 + uTime) * 0.22;
  float ring = sin(z * 6.0) * 0.5 + 0.5;
  float spoke = sin(swirl * 8.0) * 0.5 + 0.5;
  float tex = smoothstep(0.3, 0.7, ring * 0.65 + spoke * 0.35);

  vec3 baseDark = uGreen > 0.5 ? vec3(0.01, 0.05, 0.02) : vec3(0.05, 0.005, 0.015);
  vec3 wallCol = uGreen > 0.5 ? vec3(0.06, 0.85, 0.35) : vec3(0.85, 0.05, 0.14);
  vec3 tunnel = mix(baseDark, wallCol, tex) * smoothstep(0.05, 0.75, r);

  // Second Reality 3D perspective floor grid below horizon
  float hy = -0.18 + uMouse.y * 0.08;
  if (p.y < hy) {
    float fy = (hy - p.y) + 0.01;
    vec2 gridUv = vec2(p.x / fy, 0.55 / fy + uTime * (1.8 + spd * 2.0));
    vec2 g = abs(fract(gridUv * 1.4 - 0.5) - 0.5) / fwidth(gridUv * 1.4 + 0.0001);
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    float fog = smoothstep(0.0, 0.42, fy);
    vec3 gcol = uGreen > 0.5 ? vec3(0.2, 1.0, 0.55) : vec3(1.0, 0.16, 0.28);
    tunnel = mix(tunnel, gcol * line * 1.15 + vec3(0.08, 0.008, 0.02), fog * 0.85);
  }
  // Glowing copper horizon raster line
  float hGlow = exp(-abs(p.y - hy) * 28.0);
  tunnel += (uGreen > 0.5 ? vec3(0.3, 1.0, 0.6) : vec3(1.0, 0.35, 0.42)) * hGlow * 0.65;

  // Multi-layer 3D parallax starfield
  for (int L = 0; L < 3; L++) {
    float fl = float(L) + 1.0;
    vec2 suv = p * (5.0 + fl * 4.5);
    suv.x += uTime * fl * 0.12 + uMouse.x * fl * 0.35;
    vec2 id = floor(suv);
    vec2 f = fract(suv) - 0.5;
    float rnd = hash(id + fl * 17.3);
    if (rnd > 0.86) {
      float d = length(f - (vec2(rnd, fract(rnd * 13.7)) - 0.5) * 0.5);
      float s = exp(-d * 34.0) * (0.4 + 0.6 * sin(uTime * 5.0 + rnd * 40.0));
      tunnel += vec3(0.85, 0.96, 1.0) * s * 0.7;
    }
  }
  return tunnel;
}

vec3 shadePixel(vec2 rawUv) {
  vec2 uv = rawUv;
  // Subtle CRT barrel curvature
  if (uCrt > 0.5) {
    vec2 c = uv * 2.0 - 1.0;
    c *= 1.0 + 0.085 * dot(c, c);
    uv = c * 0.5 + 0.5;
  }
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec3(0.0);
  }
  vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.0;
  float spd = clamp(uSpeed / 120.0, 0.0, 1.5);
  vec3 col = renderBackground(p, spd);

  // Raymarch 3D Ouroboros Torus + Orbiting Vector Balls
  vec3 ro = vec3(uMouse.x * 0.45, uMouse.y * 0.35, 3.8);
  vec3 rd = normalize(vec3(p * 0.78, -1.65));
  float t = 0.0;
  vec2 hit = vec2(1e6, 0.0);
  for (int i = 0; i < 42; i++) {
    vec3 pos = ro + rd * t;
    hit = mapScene(pos);
    if (hit.x < 0.008 || t > 9.0) break;
    t += hit.x * 0.85;
  }
  if (hit.x < 0.02) {
    vec3 pos = ro + rd * t;
    vec3 n = calcNormal(pos);
    vec3 ld = normalize(vec3(0.8, 0.9, 1.1));
    float diff = max(dot(n, ld), 0.0);
    vec3 h = normalize(ld - rd);
    float spec = pow(max(dot(n, h), 0.0), 42.0);
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);

    vec3 base;
    if (hit.y > 1.5) {
      // Shiny chrome-crimson vector ball
      base = uGreen > 0.5 ? vec3(0.15, 0.95, 0.55) : vec3(0.95, 0.14, 0.24);
    } else {
      // Progress-lit Ouroboros ring + bright white-hot moving head
      vec3 q = pos;
      q.xz *= rot(uTime * 0.65 * 0.7 + uMouse.x * 1.1);
      q.xy *= rot(uTime * 0.65 * 0.45 + uMouse.y * 0.8);
      float ang = fract((atan(q.y, q.x) + 1.5707963) / 6.2831853);
      float isDone = step(ang, max(0.08, uProgress));
      float headDist = abs(fract(ang - uProgress + 0.5) - 0.5);
      float isHead = exp(-headDist * 38.0);
      vec3 darkMetal = vec3(0.18, 0.12, 0.16);
      vec3 wetBlood = uGreen > 0.5 ? vec3(0.08, 0.95, 0.42) : vec3(0.88, 0.04, 0.10);
      base = mix(darkMetal, wetBlood, isDone) + vec3(1.0, 0.95, 0.88) * isHead * (1.2 + uPulse * 0.8);
    }
    vec3 rimCol = uGreen > 0.5 ? vec3(0.4, 1.0, 0.8) : vec3(1.0, 0.45, 0.52);
    col = base * (0.22 + 0.88 * diff) + vec3(1.0, 0.92, 0.94) * spec * 1.35 + rimCol * fres * 0.75;
  }

  // Procedural glossy dripping blood fluid curtain along top edge!
  float xScaled = uv.x * 26.0;
  float wave = sin(xScaled * 1.7 + sin(xScaled * 0.6) * 2.1) * 0.5 + 0.5;
  float dripLen = 0.055 + 0.11 * wave + 0.045 * sin(xScaled * 3.1 + uTime * (1.1 + spd * 1.8));
  dripLen += 0.05 * uPulse * hash(vec2(floor(xScaled), 1.0));
  float topDist = 1.0 - uv.y;
  if (topDist < dripLen) {
    float edge = smoothstep(dripLen, dripLen - 0.016, topDist);
    float highlight = smoothstep(0.02, 0.005, abs(topDist - (dripLen - 0.018))) * (0.5 + 0.5 * sin(xScaled * 4.0));
    vec3 bCol = mix(vec3(0.28, 0.0, 0.03), vec3(0.82, 0.03, 0.09), topDist / max(0.01, dripLen));
    bCol += vec3(1.0, 0.7, 0.75) * highlight * 0.75;
    col = mix(col, bCol, edge * 0.92);
  }

  // Subtle CRT scanlines + vignette
  if (uCrt > 0.5) {
    float scan = 0.86 + 0.14 * sin(rawUv.y * uRes.y * 3.14159);
    col *= scan;
    vec2 vc = rawUv - 0.5;
    col *= 1.0 - 0.35 * dot(vc, vc) * 2.0;
  }

  // Lap-closure flash burst
  if (uFlash > 0.01) {
    vec3 fc = uGreen > 0.5 ? vec3(0.1, 1.0, 0.45) : vec3(1.0, 0.25, 0.35);
    col = mix(col, fc, uFlash * 0.7);
  }
  return col;
}

void main() {
  // Subtle RGB chromatic aberration triggered on live stage handoffs!
  float ca = (0.0012 + uPulse * 0.0045) * uCrt;
  vec3 col;
  if (ca > 0.0005) {
    col.r = shadePixel(vUv + vec2(ca, 0.0)).r;
    col.g = shadePixel(vUv).g;
    col.b = shadePixel(vUv - vec2(ca, 0.0)).b;
  } else {
    col = shadePixel(vUv);
  }
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class Demo3DEngine {
  constructor(glCanvas, hudCanvas) {
    this.glCanvas = glCanvas;
    this.hudCanvas = hudCanvas;
    this.hudCtx = hudCanvas.getContext("2d");
    this.w = 640;
    this.h = 400;
    glCanvas.width = this.w;
    glCanvas.height = this.h;
    hudCanvas.width = this.w;
    hudCanvas.height = this.h;

    this.gl = glCanvas.getContext("webgl2", { antialias: false, alpha: false });
    this.webglOk = false;
    this.crtOn = true;
    this.mouseX = 0;
    this.mouseY = 0;
    this.targetMouseX = 0;
    this.targetMouseY = 0;

    // Live quine telemetry
    this.mode = "idle";
    this.totalStages = 9502;
    this.stageIdx = 0;
    this.lap = 0;
    this.currentName = "READY.";
    this.langsPerSec = 0;
    this.bytesPerSec = 0;
    this.pulse = 0;
    this.flash = 0;
    this.greenTimer = 0;
    this.frame = 0;
    this.startTime = performance.now();
    this.scrollText = "   *** BLOOD OUROBOROS // GHUNTLEY.COM ***   GREETZ: MY 12 YEAR OLD SON WHO IS IN SURGERY RIGHT NOW * RAZOR 1911 * FAIRLIGHT * FUTURE CREW * @MAMETTER * ALL 9,502 LANGUAGES * HAPPY NEW YEAR 2027 * MOVE MOUSE FOR 3D PARALLAX * MWUAHAHAHAHA ***   ";

    if (this.gl) {
      this.initGL();
    }
  }

  initGL() {
    const gl = this.gl;
    const vs = this.compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("WebGL2 link error:", gl.getProgramInfoLog(prog));
      return;
    }
    this.prog = prog;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.u = {
      res: gl.getUniformLocation(prog, "uRes"),
      time: gl.getUniformLocation(prog, "uTime"),
      mouse: gl.getUniformLocation(prog, "uMouse"),
      progress: gl.getUniformLocation(prog, "uProgress"),
      speed: gl.getUniformLocation(prog, "uSpeed"),
      pulse: gl.getUniformLocation(prog, "uPulse"),
      flash: gl.getUniformLocation(prog, "uFlash"),
      green: gl.getUniformLocation(prog, "uGreen"),
      crt: gl.getUniformLocation(prog, "uCrt"),
    };
    this.webglOk = true;
  }

  compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("WebGL2 shader compile error:", gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  setPointer(nx, ny) {
    this.targetMouseX = Math.max(-1, Math.min(1, nx));
    this.targetMouseY = Math.max(-1, Math.min(1, ny));
  }

  setCrt(on) {
    this.crtOn = on;
  }

  setManifest(stages) {
    this.totalStages = stages?.length || 9502;
  }

  onStageEvent(evt) {
    this.mode = evt.mode;
    this.totalStages = evt.totalStages;
    this.stageIdx = evt.stageIdx;
    this.lap = evt.lap;
    this.currentName = String(evt.name || evt.id || "").toUpperCase();
    this.langsPerSec = evt.langsPerSec || 0;
    this.bytesPerSec = evt.bytesPerSec || 0;
    this.pulse = 1.0;
  }

  onLapComplete(exact) {
    this.flash = 1.0;
    if (exact) this.greenTimer = 110;
  }

  hitTest(clientX, clientY) {
    const rect = this.hudCanvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((clientY - rect.top) / rect.height) * 2 - 1;
    const dist = Math.hypot(x * (this.w / this.h), y);
    if (dist < 0.28 || dist > 0.92) return -1;
    let ang = Math.atan2(y, x) + Math.PI / 2;
    if (ang < 0) ang += Math.PI * 2;
    return Math.max(0, Math.min(this.totalStages - 1, Math.floor((ang / (Math.PI * 2)) * this.totalStages)));
  }

  tick() {
    this.frame++;
    const t = (performance.now() - this.startTime) / 1000;
    this.mouseX += (this.targetMouseX - this.mouseX) * 0.08;
    this.mouseY += (this.targetMouseY - this.mouseY) * 0.08;
    this.pulse *= 0.88;
    this.flash *= 0.84;
    if (this.greenTimer > 0) this.greenTimer--;

    const progress = (this.stageIdx + 1) / Math.max(1, this.totalStages);

    if (this.webglOk) {
      const gl = this.gl;
      gl.viewport(0, 0, this.w, this.h);
      gl.uniform2f(this.u.res, this.w, this.h);
      gl.uniform1f(this.u.time, t);
      gl.uniform2f(this.u.mouse, this.mouseX, this.mouseY);
      gl.uniform1f(this.u.progress, progress);
      gl.uniform1f(this.u.speed, this.langsPerSec);
      gl.uniform1f(this.u.pulse, this.pulse);
      gl.uniform1f(this.u.flash, this.flash);
      gl.uniform1f(this.u.green, this.greenTimer > 0 ? 1.0 : 0.0);
      gl.uniform1f(this.u.crt, this.crtOn ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // Crisp 2D HUD overlay + Razor 1911-style sine-wave warez greetz scroller
    const ctx = this.hudCtx;
    ctx.clearRect(0, 0, this.w, this.h);

    // Top-left live shader badge
    ctx.textAlign = "left";
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "rgba(10, 0, 4, 0.72)";
    ctx.fillRect(10, 10, 232, 22);
    ctx.strokeStyle = this.greenTimer > 0 ? "#00ff88" : "#ff5566";
    ctx.strokeRect(10, 10, 232, 22);
    ctx.fillStyle = this.greenTimer > 0 ? "#aaffaa" : "#aaffee";
    ctx.fillText(this.webglOk ? "WEBGL2 RAYMARCHED 3D · 60 FPS" : "CANVAS FALLBACK", 18, 25);

    // Center translucent readout inside the raymarched Ouroboros torus!
    const cx = this.w / 2 + this.mouseX * -14;
    const cy = this.h / 2 + this.mouseY * 10;
    ctx.textAlign = "center";
    ctx.font = "bold 13px monospace";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 8;
    const pct = (progress * 100).toFixed(1);
    ctx.fillText(this.mode === "pilot4" ? "LIVE WASM 4-LANG" : `LAP ${this.lap || 1} · ${pct}%`, cx, cy - 22);

    ctx.font = "bold 24px monospace";
    ctx.fillStyle = this.frame % 12 < 6 ? "#ffffff" : "#eeee77";
    const nm = this.currentName.length > 14 ? this.currentName.slice(0, 14) : this.currentName;
    ctx.fillText(nm, cx, cy + 5);

    ctx.font = "bold 13px monospace";
    ctx.fillStyle = "#aaffee";
    ctx.fillText(`${(this.stageIdx + 1).toLocaleString()} / ${this.totalStages.toLocaleString()}`, cx, cy + 25);

    ctx.fillStyle = "#ff7777";
    ctx.fillText(`${this.langsPerSec.toFixed(this.langsPerSec < 10 ? 1 : 0)} L/S · ${(this.bytesPerSec / 1e6).toFixed(2)} MB/S`, cx, cy + 43);
    ctx.shadowBlur = 0;

    // Bottom Razor 1911-style sine-wave warez greetz scroller bar
    ctx.fillStyle = "rgba(8, 0, 18, 0.88)";
    ctx.fillRect(0, this.h - 36, this.w, 36);
    ctx.fillStyle = this.greenTimer > 0 ? "#00ff88" : "#ff4466";
    ctx.fillRect(0, this.h - 36, this.w, 2);

    ctx.textAlign = "left";
    ctx.font = "bold 16px monospace";
    const sc = this.scrollText;
    const charW = 10.5;
    const scrollPx = (this.frame * 2.1) % (sc.length * charW);
    const startChar = Math.floor(scrollPx / charW);
    const frac = scrollPx % charW;
    for (let k = 0; k < 64; k++) {
      const ch = sc[(startChar + k) % sc.length];
      const sx = k * charW - frac;
      const sy = this.h - 14 + Math.sin((sx + this.frame * 4.5) * 0.04) * 6.5;
      const tint = (k + Math.floor(this.frame / 4)) % 4;
      ctx.fillStyle = tint === 0 ? "#ffffff" : tint === 1 ? "#aaffee" : tint === 2 ? "#ff7777" : "#eeee77";
      ctx.fillText(ch, sx, sy);
    }
  }
}
