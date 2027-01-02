// GLSL for the finish of world surfaces: silhouette parallax occlusion mapping,
// imperfections, weathering, edge wear, rounded arrises and panel seams.
// Spliced into the lit surface shader in shaders.js.

// Varyings shared by both stages.
export const SURF_IO = io => `
${io} vec3 vR;            // position relative to the eye, for steady derivatives
flat ${io} float vFace;   // >0 row in the face table; -1 chamfer, -2 wrapped, -3 faceted, -4 modelled prop
${io} vec4 vCv;           // curved: axis and radius; wear: x signed curvature
`;

const OBLIQUE = `bool oblique(vec3 n){ vec3 a = abs(normalize(n)); return max(a.x,max(a.y,a.z)) < 0.995; }
vec3 obliqueT(vec3 n){ return abs(n.y) < 0.98 ? normalize(cross(vec3(0,1,0),n)) : vec3(1,0,0); }
`;
export const SURF_VS = OBLIQUE + `
layout(location=5) in float aFace;
layout(location=6) in vec4 aCv;
uniform vec3 uEye;
uniform highp sampler2D uFaces;
` + SURF_IO('out');

export const SURF_VS_MAIN = `
  vR = w.xyz - uEye; vFace = aFace;
  if (aFace < -0.5 && aFace > -1.5) vCv = vec4(aCv.x, 0.0, 0.0, 0.0);
  else if (aFace < -3.5) vCv = vec4(0.0);
  else if (aCv.w > 0.0) vCv = vec4(mat3(M)*aCv.xyz, 0.02*exp2((aCv.w*127.0-1.0)/10.5));
  else vCv = vec4(0.0);
  if (aFace < -1.5 && aFace > -2.5) { // laid round a column or trunk
    vec3 ax = normalize(aCv.xyz), nn = normalize(aNrm.xyz);
    t = normalize(cross(ax,nn)+1e-5); b = cross(nn,t); uv = aUV;
    if (B.w > 0.5 && B.w < 1.5) { uv = vec2(uv.y,-uv.x); vec3 k=t; t=b; b=-k; }
    vUV = uv; vT = mat3(M)*t; vB = mat3(M)*b;
  } else if (aFace > 0.5 && B.w < 1.5 && oblique(aNrm.xyz)) { // square to a face that stands askew
    int i = (int(aFace+0.5)-1)*6;
    vec3 fn = texelFetch(uFaces, ivec2((i+2)%1020, (i+2)/1020), 0).xyz;
    t = obliqueT(fn); b = normalize(cross(fn,t)); uv = vec2(dot(aPos,t), dot(aPos,b));
    if (B.w > 0.5) { uv = vec2(uv.y,-uv.x); vec3 k=t; t=b; b=-k; }
    vUV = uv; vT = mat3(M)*t; vB = mat3(M)*b;
  }
`;

export const SURF_FS = SURF_IO('in') + OBLIQUE + `
uniform mat4 uM;
uniform highp sampler2DArray uHgt;
uniform highp sampler2D uFaces;
uniform sampler2D uWearT;  // r smudge, g scratches, b chips, a runs
uniform sampler2D uWearN;  // rg detail normal, b fine roughness
uniform vec4 uRelief;      // x reach in metres, y depth gain, z pixels per metre at 1 m, w height field size
uniform vec4 uAge;         // x weathering, y moss, z dust, w wear

// ---- the face under this fragment
bool gFace = false;
vec3 gO = vec3(0.0), gU = vec3(1,0,0), gV = vec3(0,1,0), gN = vec3(0,0,1); vec2 gSize = vec2(1.0), gQ = vec2(0.0);
float gLim = 1.0, gFoot = 0.0, gSeed = 0.0, gBev = 0.0, gThick = 1.0;
vec4 gKind = vec4(0.0), gT0 = vec4(0.0), gT1 = vec4(0.0);
vec4 faceTex(int i, int k){ int t = i*6+k; return texelFetch(uFaces, ivec2(t%1020, t/1020), 0); }
void loadFace(){
  if (vFace < 0.5) return;
  int i = int(vFace+0.5)-1;
  vec4 a = faceTex(i,0), b = faceTex(i,1), c = faceTex(i,2), d = faceTex(i,3), e = faceTex(i,5);
  gFace = true; gO = a.xyz; gU = b.xyz; gN = c.xyz; gV = cross(gN,gU); gSize = vec2(a.w,b.w); gLim = c.w;
  gKind = floor(d*0.5+0.01); gT1 = faceTex(i,4); gT0 = d-gKind*2.0;
  gFoot = e.x; gSeed = e.y; gBev = e.z; gThick = e.w;
  vec3 r = vL-gO; gQ = vec2(dot(r,gU), dot(r,gV));
}
// distance inward from each edge: bottom, right, top, left
vec4 edgeDist(vec2 q){ return vec4(q.y, gSize.x-q.x, gSize.y-q.y, q.x); }
// 1 where edge i has kind k at face point q
vec4 edgeIs(vec2 q, float k){
  vec4 t = vec4(q.x/gSize.x, q.y/gSize.y, q.x/gSize.x, q.y/gSize.y);
  return vec4(equal(gKind, vec4(k)))*step(gT0-0.002,t)*step(t,gT1+0.002);
}
float nearest(vec4 d, vec4 m){ d = mix(vec4(1e4), d, m); return min(min(d.x,d.y),min(d.z,d.w)); }
// outward direction, in face coordinates, summed over the edges near q
vec2 edgePush(vec4 w){ return vec2(w.y-w.w, w.z-w.x); }

// ---- relief
#ifdef LOWQ
#define POMX 4
#else
#define POMX 16
#endif
float gLayer = 0.0, gLod = 0.0, gScale = 1.0, gTurn = 0.0;
vec3 gGU = vec3(0.0), gGV = vec3(0.0);   // change of texture coordinate per metre moved
vec2 gUV0 = vec2(0.0);
float gHit = 0.0;      // depth of the hit below the face, 0..1
float gDepth = 0.0;    // depth of the relief in metres
float gH = 1.0, gCav = 0.0, gRidge = 0.0;
float gOn = 0.0, gWearV = 0.0;
vec3 gOff = vec3(0.0); // where the hit lies from the entry point

float hgt(vec2 uv){ return textureLod(uHgt, vec3(uv,gLayer), gLod).r; }
vec2 uvAt(vec3 off){ return gUV0 + vec2(dot(off,gGU), dot(off,gGV)); }

// the same projection the vertex shader lays on a face with normal n
vec2 projUV(vec3 p, vec3 n){
  vec3 an = abs(n), t, b;
  if (oblique(n)) { // the frame relief.js gives such a face
    t = obliqueT(n); b = normalize(cross(n,t));
    vec2 q = vec2(dot(p,t), dot(p,b));
    if (gTurn > 0.5) q = vec2(q.y, -q.x);
    return vec2(q.x,-q.y)*gScale;
  }
  if (an.y > 0.7) { t = vec3(1,0,0); b = vec3(0,0,-1); }
  else if (an.x > an.z) { t = vec3(0,0,-sign(n.x)); b = vec3(0,1,0); }
  else { t = vec3(sign(n.z+1e-4),0,0); b = vec3(0,1,0); }
  vec2 uv = vec2(dot(p,t), dot(p,b));
  if (gTurn > 0.5) uv = vec2(uv.y, -uv.x);
  return vec2(uv.x,-uv.y)*gScale;
}

// How far a point sits inside the carved solid (>0 inside), in units of depth.
// Near an outside corner the solid is what both faces' reliefs leave standing.
vec4 gCut = vec4(0.0);
float carved(vec3 off, float z, bool corners){
  float s = z - (1.0-hgt(uvAt(off)));
  if (corners) {
    vec2 q = gQ + vec2(dot(off,gU), dot(off,gV));
    vec4 d = edgeDist(q)/gDepth;
    vec4 act = gCut*step(d, vec4(1.0));
    if (act.x+act.y+act.z+act.w > 0.0) {
      vec3 p = vL+off;
      if (act.x>0.0) s = min(s, d.x-(1.0-hgt(projUV(p,-gV))));
      if (act.y>0.0) s = min(s, d.y-(1.0-hgt(projUV(p,gU))));
      if (act.z>0.0) s = min(s, d.z-(1.0-hgt(projUV(p,gV))));
      if (act.w>0.0) s = min(s, d.w-(1.0-hgt(projUV(p,-gU))));
    }
  }
  return s;
}

// March the view ray D (unit, pointing into the surface) through the relief.
// N is the surface normal in the same frame as D and the gradients.
// Returns false when the ray leaves through an edge or over a curve.
bool march(vec3 D, vec3 N, float depth, float dist, bool cut, float curv){
  gDepth = depth; gOn = 1.0;
  float c = max(-dot(D,N), 0.0);
  // steps follow how many pixels the relief spans
  float px = depth*uRelief.z/max(dist,0.1);
  float L;
  bool corners = false;
  float tExit = 1e9;
  if (curv > 0.0) {
    float k = 0.5*curv*max(1.0-c*c, 1e-4);
    float disc = c*c-4.0*k*depth;
    L = disc > 0.0 ? (c-sqrt(disc))/(2.0*k) : c/k;   // to the floor, or back out over the curve
    if (disc <= 0.0) tExit = L;
    L = min(L, depth*12.0);
  } else {
    float cc = max(c, 0.12);
    D = normalize(D + N*c - N*cc); // hold grazing rays to a sane length
    c = cc; L = depth/c;
    if (cut && gFace) {
      vec2 dq = vec2(dot(D,gU), dot(D,gV));
      vec2 qe = gQ + dq*L;
      vec4 m = edgeIs(gQ, 1.0)*edgeIs(clamp(qe, vec2(0.0), gSize), 1.0);
      vec4 d0 = edgeDist(gQ), d1 = edgeDist(qe);
      gCut = m*step(min(d0,d1), vec4(depth));
      corners = gCut.x+gCut.y+gCut.z+gCut.w > 0.0;
      if (corners) {
        vec4 rate = vec4(-dq.y, dq.x, dq.y, -dq.x); // closing speed on each edge
        vec4 te = mix(vec4(1e9), d0/max(rate,vec4(1e-5)), gCut*step(1e-5,rate));
        tExit = min(min(te.x,te.y),min(te.z,te.w));
        // past the floor but still inside a neighbour's relief: keep going a while
        if (tExit < 1e8 && tExit > L) L = min(tExit, L + depth*3.0);
        else if (tExit > 1e8) L += depth*1.5;
        L = min(L, max(tExit, 1e-4));
      }
    }
  }
  int n = int(clamp(mix(float(POMN)*0.35, float(POMN), 1.0-c)*clamp(px/10.0,0.4,1.0), 4.0, float(POMN)));
  if (corners) n = min(n*2, POMN+POMX);
  float dt = L/float(n), t = 0.0, tp = 0.0, sp = -1.0, s = -1.0;
  float k = 0.5*curv*max(1.0-c*c, 0.0);
  bool hit = false;
  for (int i=0;i<=POMN+POMX;i++){
    if (i>n) break;
    t = dt*float(i);
    float z = (c*t - k*t*t)/depth;
    s = carved(D*t, z, corners);
    if (s >= 0.0) { hit = true; break; }
    tp = t; sp = s;
  }
  if (hit && t > 0.0) {
#ifdef LOWQ
    t = mix(tp, t, clamp(sp/(sp-s),0.0,1.0));
#else
    float a = tp, b = t, sa = sp, sb = s;
    for (int j=0;j<4;j++){
      float m = mix(a,b,clamp(sa/(sa-sb),0.15,0.85));
      float sm = carved(D*m, (c*m-k*m*m)/depth, corners);
      if (sm >= 0.0) { b = m; sb = sm; } else { a = m; sa = sm; }
    }
    t = mix(a,b,clamp(sa/min(sa-sb,-1e-5),0.0,1.0));
#endif
  } else if (!hit) {
    if (tExit <= L+1e-4) return false;
    t = min(L, depth/max(c,0.05));
  }
  gOff = D*t;
  gHit = clamp((c*t-k*t*t)/depth, 0.0, 1.0);
  return true;
}

// Soft shadow the relief casts on itself toward light L.
float reliefShadow(vec3 L, vec3 N){
#if POMS > 0
  float c = dot(L,N);
  if (gOn <= 0.0 || c <= 0.02 || gHit < 0.03) return 1.0;
  float len = min(gHit*gDepth/max(c,0.15), gDepth*6.0);
  float occ = 0.0;
  for (int i=1;i<=POMS;i++){
    float f = float(i)/float(POMS); f *= f*0.7+0.3;
    float t = len*f;
    float z = gHit - c*t/gDepth;
    float over = z - (1.0-textureLod(uHgt, vec3(uvAt(gOff+L*t),gLayer), gLod+0.5).r);
    occ = max(occ, over*(1.0-f*0.6));
  }
  return 1.0-smoothstep(0.02,0.35,occ)*0.7*gOn;
#else
  return 1.0;
#endif
}

// occlusion in hollows and exposure on ridges, read against a blurred copy
void reliefShade(vec2 uv, float k){
  gH = hgt(uv);
  float wide = textureLod(uHgt, vec3(uv,gLayer), max(gLod,0.0)+3.5).r;
  float d = gH-wide;
  gCav = clamp(-d*1.8 + (1.0-gH)*0.15, 0.0, 1.0)*k;
  gRidge = clamp(d*4.0, 0.0, 1.0)*k;
}

// ---- finish
// Families: 1 stone, 2 wood, 3 paint, 4 metal, 5 cloth, 6 leaf, 7 earth, 8 gloss, 9 paper, 10 render.
struct Surf { vec3 alb; float rough; float metal; vec3 N; float ao; };

vec3 toW(vec3 v){ return normalize(mat3(uM)*v); }

void finishSurf(inout Surf S, int fam, float seam, float soil, vec3 Ng, vec3 T, vec3 B, vec2 uvm, float dist, float px, float mark){
  if (fam == 0 || fam == 6) return;
  float near = 1.0-smoothstep(18.0, 45.0, dist);
  bool hard = fam==3 || fam==4 || fam==8;
  bool masonry = fam==1 || fam==10;
  float age = uAge.x*soil, wearK = uAge.w*soil;
  vec2 wuv = uvm*0.43;
  vec4 W = texture(uWearT, wuv);

  // imperfections: handling marks, fine scratches and an uneven sheen
  if (fam != 7 && fam != 5) {
    float k = (hard ? 1.0 : fam==2 ? 0.7 : 0.4)*mark;
    S.rough = clamp(S.rough + (W.r-0.45)*0.16*k, 0.04, 1.0);
#ifndef LOWQ
    float fine = 1.0-smoothstep(0.004, 0.012, px); // marks thinner than a pixel only shimmer
    if (near > 0.0 && fine > 0.0) {
      vec4 W2 = texture(uWearT, uvm*1.37+0.31);
      float scr = max(W.g*0.6, W2.g)*fine*k*(0.4+wearK*0.6)*smoothstep(0.3,0.6,W.r);
      S.rough = clamp(S.rough + scr*0.2, 0.04, 1.0);
      S.alb = mix(S.alb, S.alb*1.2+0.015, scr*0.4);
      if (hard || fam==10 || fam==2) {
        vec3 dn = texture(uWearN, uvm*(hard?0.9:1.6)).rgb;
        float st = (fam==8 ? 0.05 : fam==4 ? 0.1 : fam==3 ? 0.1 : fam==10 ? 0.15 : 0.12)*fine*mark;
        S.N = normalize(S.N + (T*(dn.x*2.0-1.0)+B*(dn.y*2.0-1.0))*st);
        S.rough = clamp(S.rough+(dn.z-0.5)*0.06*fine*mark, 0.04, 1.0);
      }
    }
#endif
    if (hard) S.alb *= 0.97+0.06*W.r;
  }

  float convex = 1e4, concave = 1e4; vec2 push = vec2(0.0);
  float up = 1e4, down = 1e4; // metres above the foot and below the head of a wall
  bool wall = abs(Ng.y) < 0.5;
  float span = 1.0;
  if (gFace) {
    vec4 d = edgeDist(gQ);
    vec4 cx = max(edgeIs(gQ,1.0), edgeIs(gQ,3.0)), cc = edgeIs(gQ,2.0);
    convex = nearest(d,cx); concave = nearest(d,cc);
    span = min(gSize.x,gSize.y);
    if (wall) {
      if (gFoot > -0.4) up = max(gQ.y-gFoot, 0.0); else if (cc.x > 0.0) up = gQ.y;
      down = (cx.z>0.0 || cc.z>0.0) ? d.z : 1e4;
    }
    // a rounded arris a few millimetres wide, never thinner than a pixel
    if (gBev <= 0.0 && (gOn < 0.5 || gDepth < 0.012)) {
      float bw = clamp(span*0.08, 0.004, masonry ? 0.02 : 0.012);
      float fw = max(bw, px*1.5);
      vec4 w = clamp(1.0-d/fw, 0.0, 1.0)*edgeIs(gQ,1.0);
      push = edgePush(w*w*(3.0-2.0*w))*(bw/fw);
      if (dot(push,push) > 0.0) S.N = normalize(S.N + toW(gU*push.x+gV*push.y+1e-6)*1.1*min(1.0,length(push)*4.0));
    }

    // panel seams fitted to the face
    if (seam > 0.0 && span > seam*(fam==1?0.9:0.6) && max(gSize.x,gSize.y) > seam*1.5) {
      vec2 pitch = vec2(seam, fam==1 ? seam*0.6 : seam*1.25);
      vec2 cnt = max(floor(gSize/pitch+0.5), vec2(1.0));
      if (cnt.x*cnt.y > 1.0) {
        vec2 cell = gSize/cnt, g = gQ/cell, id = min(floor(g),cnt-1.0), f = (g-id)*cell;
        // no seam along the border of the face itself
        vec2 lo = mix(vec2(1e3), f, step(0.5,id)), hi = mix(vec2(1e3), cell-f, step(id,cnt-1.5));
        vec2 e = min(lo,hi);
        float gw = fam==1 ? 0.008 : 0.004, fw = max(gw, px);
        vec2 line = (1.0-smoothstep(fw*0.5, fw*1.5, e))*(gw/fw*0.6+0.4*(1.0-smoothstep(gw,gw*6.0,px)));
        float sm = max(line.x,line.y);
        float r = h21(id+gSeed*91.0);
        float sk = fam==1 ? 0.55 : 1.0; sm *= sk;
        S.alb *= (1.0+(r-0.5)*0.08*sk)*(1.0-0.6*sm);
        S.rough = clamp(S.rough+(r-0.5)*0.08+sm*0.2, 0.05, 1.0);
        S.ao *= 1.0-0.5*sm;
        vec2 lip = (1.0-smoothstep(fw*0.5, fw*3.5, e))*vec2(lo.x<hi.x?-1.0:1.0, lo.y<hi.y?-1.0:1.0)*min(1.0,gw*2.0/fw);
        if (dot(lip,lip)>0.0) S.N = normalize(S.N + (mat3(uM)*(gU*lip.x+gV*lip.y))*0.6);
        if (fam!=1) convex = min(convex, min(e.x,e.y)*1.5+0.006);
#ifndef LOWQ
        if ((fam==3 || fam==4) && near>0.0 && cell.x>0.5) { // a fixing in each corner of a sheet
          vec2 cq = min(f,cell-f)-0.035; float rr = length(cq);
          float bolt = 1.0-smoothstep(0.007,0.007+px+0.002,rr);
          S.alb *= 1.0-0.35*bolt*near; S.metal = max(S.metal, bolt*0.6*near);
          vec2 sg = sign(cell*0.5-f);
          if (bolt>0.0) S.N = normalize(S.N + mat3(uM)*(gU*cq.x*sg.x+gV*cq.y*sg.y)*60.0*bolt*near);
        }
#endif
      }
    }
  }
  float wearV = gWearV;

  // edge wear
  if (fam != 7 && fam != 9 && fam != 5) {
    float ww = (masonry ? 0.05 : fam==2 ? 0.025 : 0.022)*(0.6+0.8*wearK);
    ww = min(ww, max(span*0.25, 0.006));
    float prox = 1.0-smoothstep(0.0, ww*2.0, convex);
    prox = max(prox, clamp(wearV-0.15,0.0,1.0)*0.75);
    prox = max(prox, gRidge*0.3);
    if (prox > 0.01) {
      float chipN = W.b;
#ifndef LOWQ
      chipN = chipN*0.55 + texture(uWearT, uvm*2.3+0.7).b*0.45;
#endif
      float m = smoothstep(0.62, 0.7, prox*0.62 + (chipN-0.5)*0.9 + wearK*0.12 - 0.05)*min(1.0,wearK*2.5);
      float soft = prox*prox*wearK;
      if (fam==3) { // paint knocked back to the metal or primer beneath
        vec3 under = mix(vec3(0.32,0.31,0.30), vec3(0.16,0.09,0.05), age*0.6);
        S.alb = mix(S.alb, under, m*0.7); S.metal = mix(S.metal, 0.8*(1.0-age*0.6), m*0.7); S.rough = mix(S.rough, 0.45+age*0.3, m);
      } else if (fam==4) { // rubbed bright
        S.alb = mix(S.alb, min(S.alb*1.35+0.05, vec3(0.9)), m*0.6); S.metal = mix(S.metal, 1.0, m*0.5); S.rough = mix(S.rough, min(S.rough,0.3), m*0.6);
      } else if (fam==2) { // varnish rubbed through to pale wood
        S.alb = mix(S.alb, S.alb*1.5+vec3(0.05,0.035,0.02), max(m*0.6, soft*0.5)); S.rough = mix(S.rough, 0.6, m*0.5);
      } else if (fam==8) {
        S.alb = mix(S.alb, S.alb*0.8+0.06, m*0.4); S.rough = mix(S.rough, 0.6, m*0.6);
      } else { // chipped and bleached arrises
        S.alb = mix(S.alb, S.alb*1.3+0.03, max(m*0.55, soft*0.35)); S.rough = mix(S.rough, 0.95, m*0.5);
      }
    }
  }

  // weathering
  if (age > 0.0 && fam != 7) {
    float broad = textureLod(uNoise, uvm*0.09+0.37, 0.0).r;
    vec3 dirt = mix(vec3(0.10,0.085,0.07), S.alb*0.45, 0.4);
    float g = 0.0;
    // splash and rising damp at the foot
    if (up < 50.0) g += (1.0-smoothstep(0.0, 0.5+0.9*broad+0.5*W.a, up + (W.b-0.5)*0.3))*0.75;
    // runs down from the head
    // rain runs only in the open, and in scattered places
    float runK = smoothstep(0.2, 0.6, uAge.x)*smoothstep(0.35,0.65,broad);
    if (down < 50.0) g += (1.0-smoothstep(0.0, 0.4+1.8*W.a*W.a+broad*0.6, down))*smoothstep(0.4,0.85,W.a+0.1)*0.6*runK;
    else if (wall && masonry) g += smoothstep(0.6,0.95,W.a)*smoothstep(0.5,0.75,broad)*0.25*runK;
    // grime packed into creases and hollows
    g += (1.0-smoothstep(0.0, 0.18+0.2*W.b, concave))*0.6;
    g += clamp(-wearV,0.0,1.0)*0.3 + gCav*0.3;
    g += smoothstep(0.55,0.9,broad)*0.25;
    g = clamp(g*age, 0.0, 0.85);
    if (fam==4 || fam==3) {
      // rust bleeds from seams and edges
      float rs = clamp(g*1.2*smoothstep(0.4,0.8,W.a*0.6+W.b*0.5),0.0,1.0)*smoothstep(0.3,0.8,age);
      S.alb = mix(S.alb, dirt, g*0.6); S.metal *= 1.0-g*0.7; S.rough = mix(S.rough, 0.85, g*0.7);
      if (fam==4) { S.alb = mix(S.alb, vec3(0.16,0.07,0.03)*(0.6+0.8*W.b), rs*0.7); S.metal *= 1.0-rs*0.8; S.rough = mix(S.rough,0.9,rs); }
    } else {
      S.alb = mix(S.alb, dirt, g*(fam==5||fam==9 ? 0.35 : 0.65));
      S.rough = mix(S.rough, max(S.rough,0.85), g*0.6);
    }
    // sun bleaching on open faces
    if (fam==2 || fam==3) { float l = dot(S.alb,vec3(0.33)); S.alb = mix(S.alb, vec3(l)*1.05, age*0.25*smoothstep(0.3,0.8,broad)); }
    // moss and lichen in the damp and the joints
    if (uAge.y > 0.0 && (masonry || fam==2)) {
      float mm = (1.0-smoothstep(0.0,1.2,up))*0.5 + gCav*0.6 + (1.0-smoothstep(0.0,0.3,concave))*0.4 + max(Ng.y,0.0)*0.25;
      mm = smoothstep(0.55,0.8, mm*uAge.y + (broad-0.5)*0.8 + (W.b-0.5)*0.5);
      S.alb = mix(S.alb, vec3(0.06,0.085,0.025)*(0.6+0.8*W.r), mm*0.8); S.rough = mix(S.rough,0.95,mm);
    }
  }
  // dust settles on whatever faces up
  if (uAge.z > 0.0 && fam != 7) {
    float du = smoothstep(0.6,0.95,Ng.y)*uAge.z*soil*smoothstep(0.25,0.75,W.r*0.6+textureLod(uNoise, vW.xz*0.21, 1.0).g*0.6+gCav*0.4);
    du *= fam==8 ? 0.4 : 1.0;
    S.alb = mix(S.alb, vec3(0.30,0.27,0.23), du*0.5); S.rough = mix(S.rough,0.95,du*0.7); S.metal *= 1.0-du*0.7;
  }
  // contact darkening in inside corners
  S.ao *= mix(0.55, 1.0, smoothstep(0.0, 0.35, concave));
}
`;

// Light that the plain direct term leaves out. Shared by scenery and figures.
export const LIGHT2 = `
uniform vec4 uBounce;  // rgb light thrown back up off the ground, w height of that ground
uniform vec4 uBounce2; // rgb light thrown back off the surroundings, w gain on light lamps throw back
uniform vec4 uRimL;    // direction toward the rim light, w strength
uniform vec3 uRimC;

// Bounce: sun and lamps returned by the ground below and the walls around.
vec3 bounce(vec3 P, vec3 N, float vis){
  float h = max(P.y-uBounce.w, 0.0);
  float fall = exp(-h*0.12);
  float below = clamp(0.55-0.5*N.y, 0.0, 1.0);
  // walls facing away from the sun look toward sunlit ground and facades
  float side = clamp(0.5-0.5*dot(N,uSunDir), 0.0, 1.0)*(1.0-abs(N.y)*0.6);
  return uBounce.rgb*below*fall*vis + uBounce2.rgb*side*(0.4+0.6*fall);
}
// How much sun reaches the ground in front of a surface.
float bounceVis(vec3 P, vec3 N){
#if defined(SHADOW) && !defined(LOWQ)
  vec3 q = vec3(P.x+N.x*1.5, uBounce.w+0.3, P.z+N.z*1.5);
  vec3 s = (uSVP*vec4(q,1.0)).xyz*0.5+0.5;
  if (s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z>1.0) return 0.8;
  return 0.35+0.65*texture(uShadow, vec3(s.xy, s.z-0.002));
#else
  return 0.8;
#endif
}
// Lamps returned off the floor beneath them.
vec3 lampBounce(vec3 P, vec3 N){
  vec3 acc = vec3(0.0);
#ifdef LOWQ
  const int NB = 2;
#else
  const int NB = MAXL;
#endif
  for (int i=0;i<NB;i++){
    if (i>=uNL) break;
    vec3 c = vec3(uLP[i].x, mix(uBounce.w, uLP[i].y, 0.25), uLP[i].z);
    vec3 L = c-P; float d2 = dot(L,L), r = uLP[i].w*1.3;
    float x = clamp(1.0-d2/(r*r),0.0,1.0);
    acc += uLC[i].rgb*uLC[i].a*x*x/(1.0+d2*0.08)*(0.55+0.45*dot(N,L)*inversesqrt(d2+1e-3));
  }
  return acc;
}
// Subsurface scattering: each colour wraps its own distance past the terminator,
// and thin parts glow when lit from behind.
vec3 scatter(vec3 N, vec3 V, float wrapd, vec3 L, vec3 tintS, float k, float thin){
  float nl = dot(N,L);
  vec3 w = tintS*wrapd;
  vec3 d = clamp((vec3(nl)+w)/(1.0+w), 0.0, 1.0);
  d = d*d*(3.0-2.0*d)*0.5+d*0.5;
  vec3 extra = max(d-max(nl,0.0), 0.0);
  vec3 H = normalize(L+N*0.4);
  float tr = pow(clamp(dot(V,-H),0.0,1.0), 4.0)*thin + 0.15*thin*clamp(-nl,0.0,1.0);
  return (extra + tintS*tr)*k;
}
// A rim of light from behind the subject, broken up by the surface it grazes.
vec3 rimLight(vec3 N, vec3 Ng, vec3 V, vec3 alb){
  float f = 1.0-clamp(dot(Ng,V),0.0,1.0);
  float side = clamp(dot(N,uRimL.xyz)*0.7+0.3, 0.0, 1.0);
  float r = smoothstep(0.35, 0.95, f)*side;
  return uRimC*uRimL.w*r*(alb*0.9+0.06);
}
`;
