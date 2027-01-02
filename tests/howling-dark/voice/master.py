#!/usr/bin/env python3
"""Trim, treat, level and pack the takes into one file per chapter.

  python master.py LINES QUEUE WORKDIR

Reads takes from QUEUE/out/<phase>/<id>.flac, as pick.py leaves them (a later phase
replaces an earlier one), caches encoded clips in WORKDIR/enc/, and writes
games/howling-dark/assets/voice/NN.bin (MP3 clips end to end) and index.json:
{chapter: {id: [byte offset, byte length, milliseconds]}}.
"""
import concurrent.futures as cf, glob, hashlib, json, math, os, subprocess, sys
import numpy as np, soundfile as sf
from scipy import signal
from cast import CAST, voice, fx as fx_of
from moods import direct
from queue_lines import job

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../../games/howling-dark/assets/voice")
SR = 44100
VERSION = "7"
KBPS = os.environ.get("KBPS", "32")


def frames(x, h=441):
    n = len(x) // h
    return np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1) + 1e-12)


def trim(x, longest=0.8):
    h = 441
    e = frames(x, h)
    on = np.where(e > max(e.max() * 0.02, 2e-4))[0]
    if not len(on): return x
    a, b = max(0, on[0] - 5) * h, min(len(x), (on[-1] + 16) * h)
    y = x[a:b].copy()
    # shorten any dead air inside a take
    e = frames(y, h); quiet = e < e.max() * 0.02
    keep = np.ones(len(e), bool); run = 0; most = int(longest * 100)
    for i, q in enumerate(quiet):
        run = run + 1 if q else 0
        if run > most: keep[i - most // 2] = False
    if not keep.all(): y = y[:len(e) * h].reshape(-1, h)[keep].ravel()
    f = min(len(y) // 4, 600)
    y[:f] *= np.linspace(0, 1, f); y[-f * 3:] *= np.linspace(1, 0, f * 3)
    return y


def filt(x, kind, f, order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output="sos"), x)


def shelf(x, f, db, kind="low"):
    return x + filt(x, kind, f) * (10 ** (db / 20) - 1)


def shift(x, semis):
    """Pitch shift by overlap-add of windowed grains, keeping the length."""
    r = 2 ** (semis / 12); g = 2048; hop = g // 4
    w = np.hanning(g); span = int(g * r) + 2
    pad = np.concatenate([np.zeros(span), x, np.zeros(span * 2)])
    y = np.zeros(len(x) + g); idx = np.arange(g) * r
    for i in range(0, len(x), hop):
        c = i + span + g // 2 - int(span / 2)
        seg = pad[c:c + span]
        y[i:i + g] += np.interp(idx, np.arange(span), seg) * w
    return y[:len(x)] / 2


def delay(x, ms):
    d = int(SR * ms / 1000)
    return np.concatenate([np.zeros(d), x[:len(x) - d]])


def wobble(x, ms, depth, hz, ph=0.0):
    t = np.arange(len(x))
    d = (ms + depth * np.sin(2 * np.pi * hz * t / SR + ph)) * SR / 1000
    return np.interp(t - d, t, x, left=0)


_ir = {}
def verb(x, sec, wet, tone=4000):
    k = (sec, tone)
    if k not in _ir:
        n = int(SR * sec); r = np.random.default_rng(5).standard_normal(n)
        ir = filt(r, "low", tone) * np.exp(-6.9 * np.arange(n) / n)
        ir = filt(ir, "high", 200); ir[:int(SR * 0.02)] = 0
        _ir[k] = ir / np.sqrt((ir ** 2).sum())
    return x + signal.fftconvolve(x, _ir[k])[:len(x)] * wet


def ring(x, hz, mix):
    return x * (1 - mix) + x * np.sin(2 * np.pi * hz * np.arange(len(x)) / SR) * mix


def comb(x, ms, fb):
    d = int(SR * ms / 1000); a = np.zeros(d + 1); a[0] = 1; a[d] = -fb
    return signal.lfilter([1 - fb], a, x)


def tail(x, s): return np.concatenate([x, np.zeros(int(SR * s))])


def treat(x, fx):
    if fx == "kharn":  # an old king speaking through machines
        x = tail(x, 0.9)
        y = shelf(x, 180, 3) + 0.3 * shift(x, -12) + 0.2 * comb(x, 7, 0.5)
        return verb(y, 1.4, 0.1, 3000)
    if fx == "alien_deep":
        x = tail(x, 0.3)
        y = shelf(x, 200, 3) + 0.3 * shift(x, -7) + 0.12 * shift(x, 5)
        y = ring(y, 38, 0.15) + 0.2 * comb(x, 11, 0.45)
        return verb(np.tanh(y * 1.4) / 1.4, 0.7, 0.08)
    if fx == "alien":  # a doubled, glassy throat
        x = tail(x, 0.2)
        y = x + 0.2 * shift(x, 7) + 0.2 * shift(x, -5) + 0.25 * wobble(x, 9, 2, 5.5)
        return verb(ring(y, 62, 0.08), 0.5, 0.1, 6000)
    if fx == "chorus":  # many voices at once
        x = tail(x, 1.2)
        y = x * 1.5 + 0.35 * delay(shift(x, -12), 18) + 0.28 * delay(shift(x, -5), 30) + 0.22 * delay(shift(x, 4), 12) + 0.15 * delay(shift(x, 9), 40)
        return verb(y, 2.0, 0.14, 3500)
    if fx == "android":
        return x * 0.9 + 0.3 * comb(x, 5, 0.5) + 0.12 * ring(x, 90, 1.0)
    if fx == "cyborg":
        y = np.tanh(x * 2.2) / 2.2
        return y + 0.35 * comb(x, 8, 0.6) + 0.3 * shift(x, -6)
    if fx == "shimmer":
        x = tail(x, 0.3)
        return verb(x + 0.4 * wobble(x, 14, 4, 0.9) + 0.2 * shift(x, 12), 0.6, 0.15, 7000)
    if fx == "echo":
        x = tail(x, 0.9)
        return verb(x + 0.16 * delay(x, 190) + 0.07 * delay(x, 380), 1.2, 0.1)
    if fx == "quiet":
        x = tail(x, 1.4)
        return verb(x + 0.25 * shift(x, 12) + 0.25 * wobble(x, 20, 6, 0.6), 2.6, 0.18, 6000)
    if fx == "hall":
        return verb(tail(x, 1.0), 2.0, 0.13, 3500)
    if fx == "raven":
        return ring(filt(x, "band", [500, 5000]), 70, 0.35) + 0.3 * comb(x, 3, 0.6)
    return verb(tail(x, 0.12), 0.35, 0.05, 5000)  # a breath of room


def level(x):
    e = frames(x, 882)
    act = e[e > e.max() * 0.15]
    return 20 * np.log10(np.sqrt((act ** 2).mean()) + 1e-9)


def compress(x, thr=-20, ratio=2.5):
    h = 220; n = len(x) // h
    if n < 2: return x
    e = 20 * np.log10(frames(x, h))
    g = -np.maximum(0, e - thr) * (1 - 1 / ratio)
    s = np.zeros(n); c = 0.0
    for i in range(n):
        c += (g[i] - c) * (0.5 if g[i] < c else 0.06); s[i] = c
    return x * 10 ** (np.interp(np.arange(len(x)), np.arange(n) * h + h / 2, s) / 20)


def recipe(l):
    d = direct(l, CAST[voice(l["w"])]["style"])
    return fx_of(l["w"]), d["db"], job(l)["exp"], d["slow"]


def tempo(secs, exp, slow):
    """The model lingers over its lines. Drawn-out takes are hurried a little, never much."""
    want = (secs - 0.2) / (exp * (1.02 if slow else 0.94))
    return round(min(1.1 if slow else 1.18, 1 + max(0.0, want - 1) * 0.8), 3)


def hurry(x, k):
    if k < 1.02: return x
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", f"atempo={k}", "-f", "f32le", "-"],
                       input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(np.float64)


def master(x, l):
    fx, db, exp, slow = recipe(l)
    x = trim(x.astype(np.float64), 0.9 if slow else 0.7)
    x = filt(hurry(x, tempo(len(x) / SR, exp, slow)), "high", 70)
    x = x * 10 ** ((-20 - level(x)) / 20)
    x = compress(x)
    x = shelf(x, 3500, 1.5, "high")
    x = treat(x / (np.abs(x).max() + 1e-9) * 0.5, fx)
    x = x * 10 ** ((-17 + db - level(x)) / 20)
    # soft ceiling
    k = 0.7; a = np.abs(x); over = a > k
    x[over] = np.sign(x[over]) * (k + (1 - k) * np.tanh((a[over] - k) / (1 - k)))
    x *= 0.95
    if fx:
        e2 = frames(x); on = np.where(e2 > 0.002)[0]
        if len(on): x = x[:min(len(x), (on[-1] + 5) * 441)]
        f = min(len(x), 4000); x[-f:] *= np.linspace(1, 0, f)
    return x.astype(np.float32)


def takes(q):
    """The newest take of every line. Phases named a-* and b-* are auditions."""
    out = {}
    for d in sorted(glob.glob(f"{q}/out/*")):
        if os.path.basename(d)[:2] in ("a-", "b-"): continue
        for f in os.listdir(d):
            if f.endswith(".flac"): out[f[:-5]] = f"{d}/{f}"
    return out


def read(src):
    x, sr = sf.read(src, dtype="float32")
    if x.ndim > 1: x = x.mean(1)
    if sr != SR: g = math.gcd(sr, SR); x = signal.resample_poly(x, SR // g, sr // g)
    return x


def encode(job):
    l, src, W = job
    key = hashlib.sha1(f"{VERSION}{KBPS}{recipe(l)}".encode() + open(src, "rb").read()).hexdigest()[:8]
    dst = f"{W}/enc/{l['v']}_{key}.mp3"
    if not os.path.exists(dst + ".n"):
        y = master(read(src), l)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ar", "24000", "-c:a", "libmp3lame",
                        "-b:a", KBPS + "k", "-write_xing", "0", "-id3v2_version", "0", dst], input=y.tobytes(), check=True)
        open(dst + ".n", "w").write(str(round(len(y) / SR * 1000)))
    return l["v"], open(dst, "rb").read(), int(open(dst + ".n").read())


if __name__ == "__main__":
    chapters, Q, W = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
    os.makedirs(f"{W}/enc", exist_ok=True); os.makedirs(OUT, exist_ok=True)
    uniq = {l["v"]: l for c in chapters for l in c["lines"]}
    have = takes(Q)
    missing = [v for v in uniq if v not in have]
    if missing: print(f"{len(missing)} takes missing")
    with cf.ProcessPoolExecutor(4) as ex:
        clips = {v: (b, ms) for v, b, ms in ex.map(encode, [(l, have[v], W) for v, l in uniq.items() if v in have], chunksize=8)}
    idx, total, secs = {}, 0, 0
    for c in chapters:
        buf, ent = bytearray(), {}
        for l in c["lines"]:
            if l["v"] in ent or l["v"] not in clips: continue
            b, ms = clips[l["v"]]; ent[l["v"]] = [len(buf), len(b), ms]; buf += b; secs += ms / 1000
        if not ent: continue
        open(f"{OUT}/{c['n']:02d}.bin", "wb").write(buf); idx[c["n"]] = ent; total += len(buf)
    json.dump(idx, open(os.path.join(HERE, "index.json"), "w"), separators=(",", ":"))
    print(f"{len(clips)} clips, {secs / 60:.0f} min, {total / 1e6:.1f} MB")
