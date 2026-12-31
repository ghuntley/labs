// Zero-dependency browser WASI preview1 + wasi_unstable + wasix_32v1 shim
// Supports shared WebAssembly.Memory (for wasixcc guests like lua.wasm & brainfuck.wasm),
// stdin/stdout/stderr byte buffers, args/env, and an in-memory Virtual Filesystem.

const ERRNO = {
  SUCCESS: 0,
  BADF: 8,
  EXIST: 20,
  INVAL: 28,
  IO: 29,
  ISDIR: 31,
  NOENT: 44,
  NOSYS: 52,
  NOTDIR: 54,
  NOTEMPTY: 55,
  PERM: 63,
  SPIPE: 70,
};

const FILETYPE = {
  UNKNOWN: 0,
  CHARACTER_DEVICE: 2,
  DIRECTORY: 3,
  REGULAR_FILE: 4,
};

const PREOPENTYPE_DIR = 0;

class ProcExit {
  constructor(code) {
    this.code = code;
  }
}

function normalizePath(p) {
  const parts = [];
  for (const seg of String(p || "").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return "/" + parts.join("/");
}

function readBytesCopy(buf, ptr, len) {
  // Always copy out so TextDecoder works even when buf is a SharedArrayBuffer!
  return new Uint8Array(buf, ptr >>> 0, len >>> 0).slice();
}

const textDecoder = new TextDecoder("utf-8", { fatal: false });
const textEncoder = new TextEncoder();

export function createVFS(initialFiles = {}) {
  // Map normalized path -> Uint8Array (files) or Set<string> (dirs tracked via prefix)
  const files = new Map();
  const dirs = new Set(["/"]);
  for (const [k, v] of Object.entries(initialFiles)) {
    const p = normalizePath(k);
    files.set(p, v instanceof Uint8Array ? v : textEncoder.encode(String(v)));
    let cur = p;
    while (cur.lastIndexOf("/") > 0) {
      cur = cur.slice(0, cur.lastIndexOf("/"));
      dirs.add(cur);
    }
  }
  return { files, dirs };
}

export async function runWasmGuest(compiledModule, {
  stdin = new Uint8Array(0),
  args = [],
  env = {},
  preopens = [],
  vfs = null,
  memoryHint = null,
} = {}) {
  const fs = vfs || createVFS();
  const inBytes = stdin instanceof Uint8Array ? stdin : new Uint8Array(stdin);
  let stdinPos = 0;
  const stdoutChunks = [];
  const stderrChunks = [];
  let stdoutLen = 0;

  const argv = ["guest", ...args];
  const envEntries = Object.entries(env).map(([k, v]) => `${k}=${v}`);

  // FD table: 0=stdin, 1=stdout, 2=stderr, 3+=preopens/files
  const fds = new Map();
  fds.set(0, { type: "stdin", flags: 0 });
  fds.set(1, { type: "stdout", flags: 0 });
  fds.set(2, { type: "stderr", flags: 0 });
  let nextFd = 3;
  for (const dir of preopens) {
    const norm = normalizePath(dir);
    fs.dirs.add(norm);
    fds.set(nextFd++, { type: "preopen", path: norm, flags: 0 });
  }

  // Check if module imports env.memory (e.g. wasixcc lua.wasm / brainfuck.wasm)
  const imports = WebAssembly.Module.imports(compiledModule);
  const importsEnvMem = imports.some((i) => i.module === "env" && i.name === "memory");
  let memory = null;
  if (importsEnvMem) {
    const initial = memoryHint?.initial ?? 129;
    const maximum = memoryHint?.maximum ?? 65536;
    const shared = memoryHint?.shared ?? true;
    try {
      memory = new WebAssembly.Memory({ initial, maximum, shared });
    } catch {
      memory = new WebAssembly.Memory({ initial, maximum });
    }
  }

  let instance = null;
  const getMem = () => memory || instance.exports.memory;
  const getDV = () => new DataView(getMem().buffer);
  const getU8 = () => new Uint8Array(getMem().buffer);

  const wasi = {
    args_get(argvPtr, argvBufPtr) {
      const dv = getDV();
      const u8 = getU8();
      let bufOff = argvBufPtr >>> 0;
      for (let i = 0; i < argv.length; i++) {
        dv.setUint32((argvPtr >>> 0) + i * 4, bufOff, true);
        const enc = textEncoder.encode(argv[i]);
        u8.set(enc, bufOff);
        u8[bufOff + enc.length] = 0;
        bufOff += enc.length + 1;
      }
      return ERRNO.SUCCESS;
    },
    args_sizes_get(argcPtr, argvBufSizePtr) {
      const dv = getDV();
      dv.setUint32(argcPtr >>> 0, argv.length, true);
      let sz = 0;
      for (const a of argv) sz += textEncoder.encode(a).length + 1;
      dv.setUint32(argvBufSizePtr >>> 0, sz, true);
      return ERRNO.SUCCESS;
    },
    environ_get(environPtr, environBufPtr) {
      const dv = getDV();
      const u8 = getU8();
      let bufOff = environBufPtr >>> 0;
      for (let i = 0; i < envEntries.length; i++) {
        dv.setUint32((environPtr >>> 0) + i * 4, bufOff, true);
        const enc = textEncoder.encode(envEntries[i]);
        u8.set(enc, bufOff);
        u8[bufOff + enc.length] = 0;
        bufOff += enc.length + 1;
      }
      return ERRNO.SUCCESS;
    },
    environ_sizes_get(countPtr, bufSizePtr) {
      const dv = getDV();
      dv.setUint32(countPtr >>> 0, envEntries.length, true);
      let sz = 0;
      for (const e of envEntries) sz += textEncoder.encode(e).length + 1;
      dv.setUint32(bufSizePtr >>> 0, sz, true);
      return ERRNO.SUCCESS;
    },
    clock_time_get(_id, _precision, timePtr) {
      const dv = getDV();
      const ns = BigInt(Math.floor(performance.now() * 1e6));
      dv.setBigUint64(timePtr >>> 0, ns, true);
      return ERRNO.SUCCESS;
    },
    clock_res_get(_id, resPtr) {
      getDV().setBigUint64(resPtr >>> 0, 1000n, true);
      return ERRNO.SUCCESS;
    },
    random_get(bufPtr, bufLen) {
      const u8 = getU8();
      const tmp = new Uint8Array(bufLen >>> 0);
      crypto.getRandomValues(tmp);
      u8.set(tmp, bufPtr >>> 0);
      return ERRNO.SUCCESS;
    },
    fd_prestat_get(fd, bufPtr) {
      const entry = fds.get(fd);
      if (!entry || entry.type !== "preopen") return ERRNO.BADF;
      const dv = getDV();
      const nameBytes = textEncoder.encode(entry.path);
      dv.setUint8(bufPtr >>> 0, PREOPENTYPE_DIR);
      dv.setUint32((bufPtr >>> 0) + 4, nameBytes.length, true);
      return ERRNO.SUCCESS;
    },
    fd_prestat_dir_name(fd, pathPtr, pathLen) {
      const entry = fds.get(fd);
      if (!entry || entry.type !== "preopen") return ERRNO.BADF;
      const nameBytes = textEncoder.encode(entry.path);
      if (pathLen < nameBytes.length) return ERRNO.INVAL;
      getU8().set(nameBytes, pathPtr >>> 0);
      return ERRNO.SUCCESS;
    },
    fd_fdstat_get(fd, bufPtr) {
      const entry = fds.get(fd);
      if (!entry) return ERRNO.BADF;
      const dv = getDV();
      let ftype = FILETYPE.REGULAR_FILE;
      if (entry.type === "stdin" || entry.type === "stdout" || entry.type === "stderr") {
        ftype = FILETYPE.CHARACTER_DEVICE;
      } else if (entry.type === "preopen" || entry.type === "dir") {
        ftype = FILETYPE.DIRECTORY;
      }
      dv.setUint8(bufPtr >>> 0, ftype);
      dv.setUint16((bufPtr >>> 0) + 2, entry.flags || 0, true);
      dv.setBigUint64((bufPtr >>> 0) + 8, 0xffffffffffffffffn, true);
      dv.setBigUint64((bufPtr >>> 0) + 16, 0xffffffffffffffffn, true);
      return ERRNO.SUCCESS;
    },
    fd_fdstat_set_flags(fd, flags) {
      const entry = fds.get(fd);
      if (!entry) return ERRNO.BADF;
      entry.flags = flags;
      return ERRNO.SUCCESS;
    },
    fd_filestat_get(fd, bufPtr) {
      const entry = fds.get(fd);
      if (!entry) return ERRNO.BADF;
      const dv = getDV();
      for (let i = 0; i < 64; i++) dv.setUint8((bufPtr >>> 0) + i, 0);
      if (entry.type === "file") {
        const data = fs.files.get(entry.path) || new Uint8Array(0);
        dv.setUint8((bufPtr >>> 0) + 16, FILETYPE.REGULAR_FILE);
        dv.setBigUint64((bufPtr >>> 0) + 24, 1n, true);
        dv.setBigUint64((bufPtr >>> 0) + 32, BigInt(data.length), true);
      } else if (entry.type === "preopen" || entry.type === "dir") {
        dv.setUint8((bufPtr >>> 0) + 16, FILETYPE.DIRECTORY);
      } else {
        dv.setUint8((bufPtr >>> 0) + 16, FILETYPE.CHARACTER_DEVICE);
      }
      return ERRNO.SUCCESS;
    },
    fd_filestat_set_size(fd, size) {
      const entry = fds.get(fd);
      if (!entry || entry.type !== "file") return ERRNO.BADF;
      const n = Number(size);
      const cur = fs.files.get(entry.path) || new Uint8Array(0);
      const next = new Uint8Array(n);
      next.set(cur.subarray(0, Math.min(n, cur.length)));
      fs.files.set(entry.path, next);
      return ERRNO.SUCCESS;
    },
    fd_close(fd) {
      if (!fds.has(fd)) return ERRNO.BADF;
      if (fd > 2) fds.delete(fd);
      return ERRNO.SUCCESS;
    },
    fd_seek(fd, offset, whence, newOffsetPtr) {
      const entry = fds.get(fd);
      if (!entry) return ERRNO.BADF;
      if (entry.type !== "file") return ERRNO.SPIPE;
      const data = fs.files.get(entry.path) || new Uint8Array(0);
      const off = Number(offset);
      let pos = entry.pos || 0;
      if (whence === 0) pos = off;
      else if (whence === 1) pos += off;
      else if (whence === 2) pos = data.length + off;
      if (pos < 0) pos = 0;
      entry.pos = pos;
      getDV().setBigUint64(newOffsetPtr >>> 0, BigInt(pos), true);
      return ERRNO.SUCCESS;
    },
    fd_tell(fd, offPtr) {
      const entry = fds.get(fd);
      if (!entry || entry.type !== "file") return ERRNO.SPIPE;
      getDV().setBigUint64(offPtr >>> 0, BigInt(entry.pos || 0), true);
      return ERRNO.SUCCESS;
    },
    fd_read(fd, iovsPtr, iovsLen, nreadPtr) {
      const entry = fds.get(fd);
      if (!entry) return ERRNO.BADF;
      const dv = getDV();
      const u8 = getU8();
      let total = 0;
      if (entry.type === "stdin") {
        for (let i = 0; i < iovsLen; i++) {
          const ptr = dv.getUint32((iovsPtr >>> 0) + i * 8, true);
          const len = dv.getUint32((iovsPtr >>> 0) + i * 8 + 4, true);
          const avail = Math.min(len, inBytes.length - stdinPos);
          if (avail <= 0) break;
          u8.set(inBytes.subarray(stdinPos, stdinPos + avail), ptr);
          stdinPos += avail;
          total += avail;
          if (avail < len) break;
        }
      } else if (entry.type === "file") {
        const data = fs.files.get(entry.path) || new Uint8Array(0);
        let pos = entry.pos || 0;
        for (let i = 0; i < iovsLen; i++) {
          const ptr = dv.getUint32((iovsPtr >>> 0) + i * 8, true);
          const len = dv.getUint32((iovsPtr >>> 0) + i * 8 + 4, true);
          const avail = Math.min(len, data.length - pos);
          if (avail <= 0) break;
          u8.set(data.subarray(pos, pos + avail), ptr);
          pos += avail;
          total += avail;
          if (avail < len) break;
        }
        entry.pos = pos;
      } else {
        return ERRNO.BADF;
      }
      dv.setUint32(nreadPtr >>> 0, total, true);
      return ERRNO.SUCCESS;
    },
    fd_pread(fd, iovsPtr, iovsLen, offset, nreadPtr) {
      const entry = fds.get(fd);
      if (!entry || entry.type !== "file") return ERRNO.BADF;
      const dv = getDV();
      const u8 = getU8();
      const data = fs.files.get(entry.path) || new Uint8Array(0);
      let pos = Number(offset);
      let total = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = dv.getUint32((iovsPtr >>> 0) + i * 8, true);
        const len = dv.getUint32((iovsPtr >>> 0) + i * 8 + 4, true);
        const avail = Math.min(len, data.length - pos);
        if (avail <= 0) break;
        u8.set(data.subarray(pos, pos + avail), ptr);
        pos += avail;
        total += avail;
      }
      dv.setUint32(nreadPtr >>> 0, total, true);
      return ERRNO.SUCCESS;
    },
    fd_write(fd, iovsPtr, iovsLen, nwrittenPtr) {
      const entry = fds.get(fd);
      if (!entry) return ERRNO.BADF;
      const dv = getDV();
      const buf = getMem().buffer;
      let total = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = dv.getUint32((iovsPtr >>> 0) + i * 8, true);
        const len = dv.getUint32((iovsPtr >>> 0) + i * 8 + 4, true);
        if (len === 0) continue;
        const copy = readBytesCopy(buf, ptr, len);
        if (entry.type === "stdout") {
          stdoutChunks.push(copy);
          stdoutLen += copy.length;
        } else if (entry.type === "stderr") {
          stderrChunks.push(copy);
        } else if (entry.type === "file") {
          const cur = fs.files.get(entry.path) || new Uint8Array(0);
          const pos = entry.pos || 0;
          const end = Math.max(cur.length, pos + copy.length);
          const next = new Uint8Array(end);
          next.set(cur);
          next.set(copy, pos);
          fs.files.set(entry.path, next);
          entry.pos = pos + copy.length;
        } else {
          return ERRNO.BADF;
        }
        total += len;
      }
      dv.setUint32(nwrittenPtr >>> 0, total, true);
      return ERRNO.SUCCESS;
    },
    fd_pwrite(fd, iovsPtr, iovsLen, offset, nwrittenPtr) {
      const entry = fds.get(fd);
      if (!entry || entry.type !== "file") return ERRNO.BADF;
      const dv = getDV();
      const buf = getMem().buffer;
      let pos = Number(offset);
      let total = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = dv.getUint32((iovsPtr >>> 0) + i * 8, true);
        const len = dv.getUint32((iovsPtr >>> 0) + i * 8 + 4, true);
        const copy = readBytesCopy(buf, ptr, len);
        const cur = fs.files.get(entry.path) || new Uint8Array(0);
        const end = Math.max(cur.length, pos + copy.length);
        const next = new Uint8Array(end);
        next.set(cur);
        next.set(copy, pos);
        fs.files.set(entry.path, next);
        pos += copy.length;
        total += copy.length;
      }
      dv.setUint32(nwrittenPtr >>> 0, total, true);
      return ERRNO.SUCCESS;
    },
    fd_readdir(_fd, _bufPtr, _bufLen, _cookie, bufusedPtr) {
      getDV().setUint32(bufusedPtr >>> 0, 0, true);
      return ERRNO.SUCCESS;
    },
    fd_renumber(from, to) {
      const e = fds.get(from);
      if (!e) return ERRNO.BADF;
      fds.set(to, e);
      fds.delete(from);
      return ERRNO.SUCCESS;
    },
    fd_sync: () => ERRNO.SUCCESS,
    fd_datasync: () => ERRNO.SUCCESS,
    fd_advise: () => ERRNO.SUCCESS,
    fd_allocate: () => ERRNO.SUCCESS,
    sched_yield: () => ERRNO.SUCCESS,
    poll_oneoff(_in, _out, _nsub, neventsPtr) {
      getDV().setUint32(neventsPtr >>> 0, 0, true);
      return ERRNO.SUCCESS;
    },
    path_open(dirfd, _dirflags, pathPtr, pathLen, oflags, _fsRightsBase, _fsRightsInheriting, fdflags, openedFdPtr) {
      const dirEntry = fds.get(dirfd);
      if (!dirEntry) return ERRNO.BADF;
      const rel = textDecoder.decode(readBytesCopy(getMem().buffer, pathPtr, pathLen));
      const full = normalizePath((dirEntry.path || "/") + "/" + rel);
      const exists = fs.files.has(full);
      const isDir = fs.dirs.has(full);
      const creat = (oflags & 1) !== 0;
      const trunc = (oflags & 8) !== 0;
      if (isDir) {
        const fd = nextFd++;
        fds.set(fd, { type: "dir", path: full, flags: fdflags });
        getDV().setUint32(openedFdPtr >>> 0, fd, true);
        return ERRNO.SUCCESS;
      }
      if (!exists && !creat) return ERRNO.NOENT;
      if (!exists && creat) fs.files.set(full, new Uint8Array(0));
      if (trunc) fs.files.set(full, new Uint8Array(0));
      const fd = nextFd++;
      fds.set(fd, { type: "file", path: full, pos: 0, flags: fdflags });
      getDV().setUint32(openedFdPtr >>> 0, fd, true);
      return ERRNO.SUCCESS;
    },
    path_filestat_get(dirfd, _flags, pathPtr, pathLen, bufPtr) {
      const dirEntry = fds.get(dirfd);
      if (!dirEntry) return ERRNO.BADF;
      const rel = textDecoder.decode(readBytesCopy(getMem().buffer, pathPtr, pathLen));
      const full = normalizePath((dirEntry.path || "/") + "/" + rel);
      const dv = getDV();
      for (let i = 0; i < 64; i++) dv.setUint8((bufPtr >>> 0) + i, 0);
      if (fs.files.has(full)) {
        const data = fs.files.get(full);
        dv.setUint8((bufPtr >>> 0) + 16, FILETYPE.REGULAR_FILE);
        dv.setBigUint64((bufPtr >>> 0) + 24, 1n, true);
        dv.setBigUint64((bufPtr >>> 0) + 32, BigInt(data.length), true);
        return ERRNO.SUCCESS;
      }
      if (fs.dirs.has(full)) {
        dv.setUint8((bufPtr >>> 0) + 16, FILETYPE.DIRECTORY);
        return ERRNO.SUCCESS;
      }
      return ERRNO.NOENT;
    },
    path_create_directory(dirfd, pathPtr, pathLen) {
      const dirEntry = fds.get(dirfd);
      if (!dirEntry) return ERRNO.BADF;
      const rel = textDecoder.decode(readBytesCopy(getMem().buffer, pathPtr, pathLen));
      fs.dirs.add(normalizePath((dirEntry.path || "/") + "/" + rel));
      return ERRNO.SUCCESS;
    },
    path_remove_directory: () => ERRNO.NOSYS,
    path_unlink_file(dirfd, pathPtr, pathLen) {
      const dirEntry = fds.get(dirfd);
      if (!dirEntry) return ERRNO.BADF;
      const rel = textDecoder.decode(readBytesCopy(getMem().buffer, pathPtr, pathLen));
      const full = normalizePath((dirEntry.path || "/") + "/" + rel);
      if (fs.files.delete(full)) return ERRNO.SUCCESS;
      return ERRNO.NOENT;
    },
    path_rename: () => ERRNO.NOSYS,
    path_readlink: () => ERRNO.NOENT,
    path_symlink: () => ERRNO.NOSYS,
    path_filestat_set_times: () => ERRNO.SUCCESS,
    proc_exit(code) {
      throw new ProcExit(code);
    },
    proc_raise: () => ERRNO.NOSYS,
  };

  // The 14 wasix_32v1 functions imported across the Blood Ouroboros guest fleet
  const wasix = {
    callback_signal: () => ERRNO.SUCCESS,
    thread_signal: () => ERRNO.SUCCESS,
    proc_signals_sizes_get(countPtr, bufSizePtr) {
      const dv = getDV();
      dv.setUint32(countPtr >>> 0, 0, true);
      dv.setUint32(bufSizePtr >>> 0, 0, true);
      return ERRNO.SUCCESS;
    },
    proc_signals_get: () => ERRNO.SUCCESS,
    futex_wait: () => ERRNO.SUCCESS,
    futex_wake: (_addr, wokenPtr) => {
      if (wokenPtr) getDV().setUint32(wokenPtr >>> 0, 0, true);
      return ERRNO.SUCCESS;
    },
    fd_dup2(from, to) {
      const e = fds.get(from);
      if (!e) return ERRNO.BADF;
      fds.set(to, e);
      return ERRNO.SUCCESS;
    },
    fd_fdflags_get(fd, flagsPtr) {
      const e = fds.get(fd);
      if (!e) return ERRNO.BADF;
      getDV().setUint16(flagsPtr >>> 0, e.flags || 0, true);
      return ERRNO.SUCCESS;
    },
    fd_fdflags_set(fd, flags) {
      const e = fds.get(fd);
      if (!e) return ERRNO.BADF;
      e.flags = flags;
      return ERRNO.SUCCESS;
    },
    getcwd(pathPtr, pathLenPtr) {
      const dv = getDV();
      const max = dv.getUint32(pathLenPtr >>> 0, true);
      const cwd = textEncoder.encode("/");
      if (max < 2) {
        dv.setUint32(pathLenPtr >>> 0, 2, true);
        return ERRNO.INVAL;
      }
      const u8 = getU8();
      u8[pathPtr >>> 0] = cwd[0];
      u8[(pathPtr >>> 0) + 1] = 0;
      dv.setUint32(pathLenPtr >>> 0, 2, true);
      return ERRNO.SUCCESS;
    },
    path_open2(dirfd, dirflags, pathPtr, pathLen, oflags, rightsBase, rightsInh, fdflags, _fstFlags, _atime, _mtime, openedFdPtr) {
      return wasi.path_open(dirfd, dirflags, pathPtr, pathLen, oflags, rightsBase, rightsInh, fdflags, openedFdPtr);
    },
    proc_exit2(code) {
      throw new ProcExit(code);
    },
    proc_join: () => ERRNO.NOENT,
    proc_spawn3: () => ERRNO.NOSYS,
  };

  const importObj = {
    wasi_snapshot_preview1: wasi,
    wasi_unstable: wasi,
    wasix_32v1: wasix,
    env: memory ? { memory } : {},
  };

  // Fill any rare missing import cleanly so instantiation never surprises us
  for (const imp of imports) {
    if (!importObj[imp.module]) importObj[imp.module] = {};
    if (!(imp.name in importObj[imp.module]) && imp.kind === "function") {
      importObj[imp.module][imp.name] = () => ERRNO.NOSYS;
    }
  }

  instance = await WebAssembly.instantiate(compiledModule, importObj);
  if (typeof instance.exports.__wasm_call_ctors === "function") {
    try { instance.exports.__wasm_call_ctors(); } catch {}
  }

  let exitCode = 0;
  try {
    instance.exports._start();
  } catch (e) {
    if (e instanceof ProcExit) {
      exitCode = e.code;
    } else {
      const stderr = concatBytes(stderrChunks);
      throw new Error(`Wasm trap: ${e.message}${stderr.length ? " | stderr: " + textDecoder.decode(stderr).slice(0, 300) : ""}`);
    }
  }

  const stdout = concatBytes(stdoutChunks, stdoutLen);
  const stderr = concatBytes(stderrChunks);
  if (exitCode !== 0) {
    throw new Error(`Guest exited with code ${exitCode}${stderr.length ? ": " + textDecoder.decode(stderr).slice(0, 300) : ""}`);
  }
  return { stdout, stderr, exitCode, vfs: fs };
}

function concatBytes(chunks, total = -1) {
  if (total < 0) total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}
