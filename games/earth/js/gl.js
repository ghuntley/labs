// Thin WebGL2 helpers.
export function createGL(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
  if (!gl) return null;
  const ext = (n) => gl.getExtension(n);
  gl.caps = {
    float: !!(ext('EXT_color_buffer_float') || ext('EXT_color_buffer_half_float')),
    floatLinear: !!ext('OES_texture_float_linear'),
    clip: ext('EXT_clip_control'),
    aniso: ext('EXT_texture_filter_anisotropic'),
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
  };
  const dbg = ext('WEBGL_debug_renderer_info');
  gl.caps.renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  return gl;
}

export function program(gl, vs, fs, defines = {}) {
  const head = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\n' +
    Object.entries(defines).map(([k, v]) => `#define ${k} ${v}\n`).join('');
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, head + src);
    gl.compileShader(s);
    return s;
  };
  const p = gl.createProgram(), v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = [gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(p)].join('\n');
    throw new Error('Shader Error: ' + log);
  }
  const u = {}, types = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  let unit = 0;
  const samplers = {};
  gl.useProgram(p);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i), name = info.name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, name); types[name] = info.type;
    if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW].includes(info.type)) {
      samplers[name] = unit; gl.uniform1i(u[name], unit++);
    }
  }
  const prog = {
    p, u,
    use() { gl.useProgram(p); return prog; },
    set(name, val) {
      const l = u[name];
      if (l === undefined || l === null) return prog;
      switch (types[name]) {
        case gl.FLOAT: gl.uniform1f(l, val); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(l, val); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(l, val); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(l, val); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(l, false, val); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, val); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(l, val); break;
        default: {
          const target = types[name] === gl.SAMPLER_3D ? gl.TEXTURE_3D : types[name] === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : types[name] === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
          gl.activeTexture(gl.TEXTURE0 + samplers[name]); gl.bindTexture(target, val);
        }
      }
      return prog;
    },
  };
  return prog;
}

export function texture(gl, w, h, { internal, format, type, data = null, filter, wrap, mips = false, aniso = 0 } = {}) {
  internal ??= gl.RGBA8; format ??= gl.RGBA; type ??= gl.UNSIGNED_BYTE; filter ??= gl.LINEAR; wrap ??= gl.CLAMP_TO_EDGE;
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (mips) {
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.generateMipmap(gl.TEXTURE_2D);
  } else if (data) gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  else gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  const [ws, wt] = Array.isArray(wrap) ? wrap : [wrap, wrap];
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, ws);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wt);
  if (aniso && gl.caps.aniso) gl.texParameterf(gl.TEXTURE_2D, gl.caps.aniso.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
  return t;
}

export function target(gl, w, h, { internal, count = 1, depth = false, filter, depthTex = false } = {}) {
  internal ??= gl.caps.float ? gl.RGBA16F : gl.RGBA8;
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const texs = [];
  const list = Array.isArray(internal) ? internal : Array(count).fill(internal);
  list.forEach((fmt, i) => {
    const t = texture(gl, w, h, { internal: fmt, filter: fmt === gl.R32F ? gl.NEAREST : filter });
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    texs.push(t);
  });
  gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  let rb = null, dt = null;
  if (depthTex) {
    dt = texture(gl, w, h, { internal: gl.DEPTH_COMPONENT32F, filter: gl.NEAREST });
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0);
  } else if (depth) {
    rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return {
    fb, w, h, tex: texs[0], texs, depth: dt,
    bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); },
    dispose() { gl.deleteFramebuffer(fb); texs.forEach((t) => gl.deleteTexture(t)); if (rb) gl.deleteRenderbuffer(rb); if (dt) gl.deleteTexture(dt); },
  };
}

export const FULLSCREEN_VS = `
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }`;
