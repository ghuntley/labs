// Small WebGL 2 toolkit.
export class GL {
  constructor(canvas, opts = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl; this.canvas = canvas;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.floatLinear = !!gl.getExtension('OES_texture_float_linear');
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    this.aniso = an ? Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0; this.anisoExt = an;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    this.emptyVao = gl.createVertexArray();
    this.programs = [];
  }

  program(name, vs, fs, defines = {}) {
    const gl = this.gl;
    const head = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler2DShadow;\nprecision highp sampler2DArray;\n' +
      Object.entries(defines).map(([k, v]) => `#define ${k} ${v}\n`).join('');
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, head + src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        const log = gl.getShaderInfoLog(s);
        const line = +(/0:(\d+)/.exec(log)?.[1] ?? 0);
        throw new Error(`Shader ${name}: ${log}\n${(head + src).split('\n').slice(Math.max(0, line - 3), line + 2).join('\n')}`);
      }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Program ${name}: ${gl.getProgramInfoLog(p)}`);
    const u = {}; let unit = 0;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    gl.useProgram(p);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i), key = info.name.replace(/\[0\]$/, ''), loc = gl.getUniformLocation(p, info.name);
      let set;
      switch (info.type) {
        case gl.FLOAT: set = info.size > 1 ? v => gl.uniform1fv(loc, v) : v => gl.uniform1f(loc, v); break;
        case gl.FLOAT_VEC2: set = v => gl.uniform2fv(loc, v); break;
        case gl.FLOAT_VEC3: set = v => gl.uniform3fv(loc, v); break;
        case gl.FLOAT_VEC4: set = v => gl.uniform4fv(loc, v); break;
        case gl.INT: case gl.BOOL: set = v => gl.uniform1i(loc, v); break;
        case gl.FLOAT_MAT4: set = v => gl.uniformMatrix4fv(loc, false, v); break;
        case gl.FLOAT_MAT3: set = v => gl.uniformMatrix3fv(loc, false, v); break;
        default: {
          const t = unit++, target = info.type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : info.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : info.type === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
          gl.uniform1i(loc, t); set = v => { gl.activeTexture(gl.TEXTURE0 + t); gl.bindTexture(target, v); };
        }
      }
      u[key] = set;
    }
    const blk = gl.getUniformBlockIndex(p, 'Frame'); if (blk !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, blk, 0);
    const blk2 = gl.getUniformBlockIndex(p, 'Bones'); if (blk2 !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, blk2, 1);
    const prog = { p, name, use() { gl.useProgram(p); return prog; }, set(k, v) { const f = u[k]; if (f) f(v); return prog; }, all(o) { for (const k in o) { const f = u[k]; if (f) f(o[k]); } return prog; } };
    this.programs.push(prog);
    return prog;
  }

  /** attrs: [{loc, data, size, type?, norm?, int?, divisor?, stride?, offset?, buf?}] */
  mesh(attrs, index, o = {}) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const bufs = [];
    for (const a of attrs) {
      let b = a.buf;
      if (!b) { b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a.data, a.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); bufs.push(b); a.buf = b; }
      else gl.bindBuffer(gl.ARRAY_BUFFER, b);
      const d = a.data, type = a.type ?? (d instanceof Float32Array ? gl.FLOAT : d instanceof Uint8Array ? gl.UNSIGNED_BYTE : d instanceof Int8Array ? gl.BYTE : d instanceof Uint16Array ? gl.UNSIGNED_SHORT : d instanceof Int16Array ? gl.SHORT : gl.FLOAT);
      gl.enableVertexAttribArray(a.loc);
      if (a.int) gl.vertexAttribIPointer(a.loc, a.size, type, a.stride ?? 0, a.offset ?? 0);
      else gl.vertexAttribPointer(a.loc, a.size, type, !!a.norm, a.stride ?? 0, a.offset ?? 0);
      if (a.divisor) gl.vertexAttribDivisor(a.loc, a.divisor);
    }
    let ib = null, itype = gl.UNSIGNED_SHORT;
    if (index) { ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); itype = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; bufs.push(ib); }
    gl.bindVertexArray(null);
    const count = index ? index.length : o.count ?? attrs[0].data.length / attrs[0].size;
    return { vao, count, itype, ib, bufs, attrs,
      draw(n = count, first = 0, inst = 0) {
        gl.bindVertexArray(vao);
        if (ib) { const off = first * (itype === gl.UNSIGNED_INT ? 4 : 2); inst ? gl.drawElementsInstanced(gl.TRIANGLES, n, itype, off, inst) : gl.drawElements(gl.TRIANGLES, n, itype, off); }
        else inst ? gl.drawArraysInstanced(o.mode ?? gl.TRIANGLES, first, n, inst) : gl.drawArrays(o.mode ?? gl.TRIANGLES, first, n);
      },
      update(i, data, len = data.length) { gl.bindBuffer(gl.ARRAY_BUFFER, attrs[i].buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, len); },
      free() { gl.deleteVertexArray(vao); for (const b of bufs) gl.deleteBuffer(b); } };
  }

  texture(src, o = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    const w = o.w ?? src.width, h = o.h ?? src.height;
    const ifmt = o.ifmt ?? (o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8), fmt = o.fmt ?? gl.RGBA, type = o.type ?? gl.UNSIGNED_BYTE;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (src && !ArrayBuffer.isView(src)) { gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, fmt, type, src); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, src);
    const mip = o.mip ?? !!(src && !o.data);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    const f = o.nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (mip && this.aniso && o.aniso !== false) gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.aniso);
    return t;
  }
  solid(r, g, b, a = 255) { return this.texture(new Uint8Array([r, g, b, a]), { w: 1, h: 1, data: true }); }

  target(w, h, o = {}) {
    const gl = this.gl; w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const hdr = o.hdr !== false && this.hdr;
    const tex = o.color === false ? null : this.texture(null, { w, h, ifmt: o.ifmt ?? (hdr ? gl.RGBA16F : gl.RGBA8), type: o.type ?? (hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE), fmt: o.fmt, nearest: o.nearest, data: true });
    if (tex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let depth = null, rb = null;
    if (o.depth === 'tex' || o.shadow) {
      depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
      const f = o.shadow ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (o.shadow) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    } else if (o.depth) {
      rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    if (!tex) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, depth, w, h, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); },
      free() { gl.deleteFramebuffer(fb); if (tex) gl.deleteTexture(tex); if (depth) gl.deleteTexture(depth); if (rb) gl.deleteRenderbuffer(rb); } };
  }
  screen() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
  fullscreen() { const gl = this.gl; gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
}
export const FS_VERT = `out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }`;
