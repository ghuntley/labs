// Thin WebGL2 helpers. Every program shares one header and a uniform cache.

export const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
precision highp sampler2DArray;
precision highp sampler2DShadow;
`;

export const FULLSCREEN_VS = `out vec2 vUv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

export class GL {
  constructor(canvas, opts = {}) {
    const gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve,
      premultipliedAlpha: false,
    });
    if (!gl) throw new Error('WebGL 2 is not available in this browser.');
    this.gl = gl;
    this.canvas = canvas;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    this.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(this.gpu);
    this.float = !!gl.getExtension('EXT_color_buffer_float');
    this.half = this.float || !!gl.getExtension('EXT_color_buffer_half_float');
    if (!this.half) throw new Error('WebGL 2 floating-point render targets are not available on this device.');
    this.floatLinear = !!gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.maxAniso = this.aniso ? gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    this.hdr = this.half ? gl.RGBA16F : gl.RGBA8;
    this.hdrSmall = this.float ? gl.R11F_G11F_B10F : this.hdr;
    this.emptyVao = gl.createVertexArray();
    this.unit = 0;
  }

  program(vs, fs, defines = '', name = 'shader') {
    const gl = this.gl;
    const head = HEADER + defines + '\n';
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, head + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        const log = gl.getShaderInfoLog(s);
        const m = /0:(\d+)/.exec(log || '');
        const line = m ? (head + src).split('\n')[+m[1] - 1] : '';
        throw new Error(`Shader ${name}: ${log} ${line}`);
      }
      return s;
    };
    const p = gl.createProgram();
    const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(`Shader ${name}: ${gl.getProgramInfoLog(p)}`);
    gl.deleteShader(v); gl.deleteShader(f);
    const uniforms = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    let unit = 0;
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(p, i);
      const key = u.name.replace(/\[0\]$/, '');
      const loc = gl.getUniformLocation(p, u.name);
      const e = { loc, type: u.type, size: u.size, unit: -1 };
      if ([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE].includes(u.type)) {
        e.unit = unit++;
        e.target = u.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : u.type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY
          : u.type === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
      }
      uniforms[key] = e;
    }
    gl.useProgram(p);
    for (const k in uniforms) if (uniforms[k].unit >= 0) gl.uniform1i(uniforms[k].loc, uniforms[k].unit);
    const prog = {
      p, uniforms, name,
      use() { gl.useProgram(p); return prog; },
      set(k, v) {
        const u = uniforms[k];
        if (!u) return prog;
        switch (u.type) {
          case gl.FLOAT: if (u.size > 1) gl.uniform1fv(u.loc, v); else gl.uniform1f(u.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
          case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
          case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break;
          default:
            if (u.unit >= 0 && v) {
              gl.activeTexture(gl.TEXTURE0 + u.unit);
              gl.bindTexture(u.target, v.tex || v);
            }
        }
        return prog;
      },
      all(obj) { for (const k in obj) prog.set(k, obj[k]); return prog; },
    };
    return prog;
  }

  pass(fs, defines, name) { return this.program(FULLSCREEN_VS, 'in vec2 vUv;\nout vec4 o;\n' + fs, defines, name); }

  fullscreen() {
    const gl = this.gl;
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Texture wrapper. fmt: internal format.
  texture(w, h, fmt, { filter = 'linear', wrap = 'clamp', mips = false, data = null, aniso = 0, levels } = {}) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const lv = levels || (mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1);
    gl.texStorage2D(gl.TEXTURE_2D, lv, fmt, w, h);
    const t = { tex, w, h, fmt, levels: lv, target: gl.TEXTURE_2D };
    if (data) this.upload(t, data);
    this.params(gl.TEXTURE_2D, filter, wrap, lv > 1, aniso);
    return t;
  }

  formatOf(fmt) {
    const gl = this.gl;
    switch (fmt) {
      case gl.RGBA8: case gl.SRGB8_ALPHA8: return [gl.RGBA, gl.UNSIGNED_BYTE];
      case gl.R8: return [gl.RED, gl.UNSIGNED_BYTE];
      case gl.RG8: return [gl.RG, gl.UNSIGNED_BYTE];
      case gl.RGBA16F: return [gl.RGBA, gl.HALF_FLOAT];
      case gl.R16F: return [gl.RED, gl.HALF_FLOAT];
      case gl.RG16F: return [gl.RG, gl.HALF_FLOAT];
      case gl.RGBA32F: return [gl.RGBA, gl.FLOAT];
      case gl.R32F: return [gl.RED, gl.FLOAT];
      case gl.RG32F: return [gl.RG, gl.FLOAT];
      case gl.R11F_G11F_B10F: return [gl.RGB, gl.HALF_FLOAT];
      case gl.DEPTH_COMPONENT24: case gl.DEPTH_COMPONENT16: return [gl.DEPTH_COMPONENT, gl.UNSIGNED_INT];
      case gl.DEPTH_COMPONENT32F: return [gl.DEPTH_COMPONENT, gl.FLOAT];
    }
    throw new Error('format ' + fmt);
  }

  upload(t, data, level = 0) {
    const gl = this.gl;
    let [f, ty] = this.formatOf(t.fmt);
    if (data instanceof Float32Array) ty = gl.FLOAT;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, level, 0, 0, Math.max(1, t.w >> level), Math.max(1, t.h >> level), f, ty, data);
  }

  params(target, filter, wrap, mips, aniso) {
    const gl = this.gl;
    const mag = filter === 'nearest' ? gl.NEAREST : gl.LINEAR;
    const min = !mips ? mag : filter === 'nearest' ? gl.NEAREST_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR;
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
    const w = wrap === 'repeat' ? gl.REPEAT : wrap === 'mirror' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, w);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, w);
    if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, w);
    if (aniso && this.aniso) gl.texParameterf(target, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, this.maxAniso));
  }

  texture3D(w, h, d, fmt, data, { wrap = 'repeat', mips = false, array = false } = {}) {
    const gl = this.gl;
    const target = array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_3D;
    const tex = gl.createTexture();
    gl.bindTexture(target, tex);
    const lv = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.texStorage3D(target, lv, fmt, w, h, d);
    if (data) {
      let [f, ty] = this.formatOf(fmt);
      if (data instanceof Float32Array) ty = gl.FLOAT;
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage3D(target, 0, 0, 0, 0, w, h, d, f, ty, data);
    }
    this.params(target, 'linear', wrap, mips, 0);
    if (mips && data) gl.generateMipmap(target);
    return { tex, w, h, d, fmt, target };
  }

  mip(t) {
    const gl = this.gl;
    gl.bindTexture(t.target, t.tex);
    gl.generateMipmap(t.target);
    return t;
  }

  // Framebuffer with one or more colour attachments and optional depth.
  target(w, h, fmts, { depth = false, depthTex = false, filter = 'linear', wrap = 'clamp', mips = false, aniso = 0 } = {}) {
    const gl = this.gl;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const fb = gl.createFramebuffer();
    const list = (Array.isArray(fmts) ? fmts : fmts ? [fmts] : []).map(f => this.texture(w, h, f, { filter, wrap, mips, aniso }));
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    list.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
    const rt = { fb, w, h, colors: list, tex: list[0]?.tex, color: list[0], target: gl.TEXTURE_2D };
    if (depth || depthTex) {
      rt.depth = this.texture(w, h, depth === 32 ? gl.DEPTH_COMPONENT32F : gl.DEPTH_COMPONENT24, { filter: 'nearest' });
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, rt.depth.tex, 0);
    }
    gl.drawBuffers(list.length ? list.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    if (!list.length) gl.readBuffer(gl.NONE);
    return rt;
  }

  bind(rt) {
    const gl = this.gl;
    if (rt) { gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.viewport(0, 0, rt.w, rt.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
  }

  free(o) {
    if (!o) return;
    const gl = this.gl;
    if (o.fb) {
      gl.deleteFramebuffer(o.fb);
      o.colors.forEach(c => gl.deleteTexture(c.tex));
      if (o.depth) gl.deleteTexture(o.depth.tex);
    } else if (o.tex) gl.deleteTexture(o.tex);
  }

  // Interleaved float vertex buffer. layout: [[location, size], ...]
  mesh(vertices, layout, indices) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    const stride = layout.reduce((a, l) => a + l[1], 0) * 4;
    let off = 0;
    for (const [loc, size] of layout) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
      off += size * 4;
    }
    let ib = null, type = gl.UNSIGNED_SHORT, count = vertices.length / (stride / 4);
    if (indices) {
      ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      type = indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      count = indices.length;
    }
    gl.bindVertexArray(null);
    return {
      vao, vb, ib, count, type,
      draw(instances = 0, mode = gl.TRIANGLES) {
        gl.bindVertexArray(vao);
        if (ib) { if (instances) gl.drawElementsInstanced(mode, count, type, 0, instances); else gl.drawElements(mode, count, type, 0); }
        else if (instances) gl.drawArraysInstanced(mode, 0, count, instances); else gl.drawArrays(mode, 0, count);
      },
      free() { gl.deleteVertexArray(vao); gl.deleteBuffer(vb); if (ib) gl.deleteBuffer(ib); },
    };
  }
}
