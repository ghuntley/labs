#!/usr/bin/env python3
"""Chooses one audition per character and writes the reference voices.

  python choose.py QUEUE lines.json [--write] [--force who=id ...]

Auditions are read from QUEUE/out/a-cast*/. The busiest roles choose first. Each
choice weighs naturalness, fit to the wanted pitch, a resting delivery that leaves
room to act, and distance from the voices already cast, above all those it shares scenes with.
"""
import collections, glob, itertools, json, math, os, sys
import numpy as np, soundfile as sf
from cast import CAST, voice
from queue_lines import CALM

# Resting arousal wanted of each voice; the rest sit near the middle.
REST = {"narr": 0.42, "kharn": 0.42, "brethren": 0.4, "jari": 0.4, "quiet": 0.4, "yume": 0.42, "som": 0.38, "ren": 0.42, "duke": 0.4,
        "cento": 0.58, "marko": 0.6, "jacopo": 0.58, "nazzareno": 0.56, "crim": 0.54, "switch": 0.52, "ghen": 0.54, "painted": 0.52}


def auditions(q):
    out = collections.defaultdict(list)
    for f in sorted(glob.glob(f"{q}/out/a-cast*/*.json")):
        o = json.load(open(f)); jid = os.path.basename(f)[:-5]; w = jid.split("-")[0]
        if w not in CAST or "vp" not in o: continue
        if "text" not in o and f.split("/")[-2] == "a-cast": continue  # an abandoned first round
        v = np.array(o.pop("vp"), np.float32); o["vp"] = v / np.linalg.norm(v)
        o["id"] = f"{f.split('/')[-2]}/{jid}"; o["path"] = f[:-5] + ".flac"; o.setdefault("text", CAST[w]["text"])
        out[w].append(o)
    return out


def fit(w, o):
    c = CAST[w]; lo, hi = c["hz"]; f0 = o["f0"] or 1
    st = 12 * math.log2(lo / f0) if f0 < lo else 12 * math.log2(f0 / hi) if f0 > hi else 0
    mid = abs(12 * math.log2(f0 / math.sqrt(lo * hi)))
    wps = len(o["text"].split()) / max(1, o["speech"] - o["idle"])
    rest = REST.get(w, 0.47)
    s = 1.5 * min(o["mos"], 4.5) + 4 * o["acc"]
    s -= 0.45 * st + 0.08 * mid
    s -= 8 * max(0, abs(o["aro"] - rest) - 0.06)
    s -= 1.5 * max(0, 2.1 - wps) + 1.5 * max(0, wps - 3.6)
    s -= 0.8 * max(0, o["gap"] - 1.2)
    if w not in ("yume", "som", "machine"): s -= 0.2 * max(0, 9 - o["rng"])
    s -= 0.1 * max(0, o["rng"] - 16)
    if o["text"] == CALM: s -= 0.4  # a reading in character carries more of the part
    s -= 0.5 * (o["emo"].get("angry", 0) + o["emo"].get("disgusted", 0) + o["emo"].get("fearful", 0))
    return s


def flawed(w, o):
    c = CAST[w]; lo, hi = c["hz"]; f0 = o["f0"] or 1
    st = 12 * math.log2(lo / f0) if f0 < lo else 12 * math.log2(f0 / hi) if f0 > hi else 0
    return [n for n, bad in (("pitch", st > 2.5), ("hot", o["aro"] > REST.get(w, 0.47) + 0.17), ("low", o["aro"] < 0.3), ("mos", o["mos"] < 3.9), ("words", o["acc"] < 0.93)) if bad]


def choose(q, chapters, force={}):
    A = auditions(q); count = collections.Counter(); share = collections.Counter()
    for ch in chapters:
        ws = [voice(l["w"]) for l in ch["lines"]]; count.update(ws)
        for a, b in itertools.combinations(sorted(set(ws)), 2): share[a, b] += 1; share[b, a] += 1
    picked = {}
    for w in sorted(A, key=lambda w: -count[w]):
        def total(o):
            near = 0
            for v, p in picked.items():
                k = 0.3 + min(1.7, share[w, v] / 3) + (0.5 if count[v] > 50 else 0)
                near = max(near, k * max(0, float(o["vp"] @ p["vp"]) - 0.5) * 4)
            return fit(w, o) - near
        c = [o for o in A[w] if o["id"].endswith(force[w])] if w in force else A[w]
        picked[w] = max(c, key=total)
        picked[w]["near"] = max(((float(picked[w]["vp"] @ p["vp"]), v) for v, p in picked.items() if v != w), default=(0, ""))
    return picked, count


def write(q, picked):
    os.makedirs(f"{q}/refs", exist_ok=True); refs = {}
    for w, o in picked.items():
        x, sr = sf.read(o["path"], dtype="float32")
        x = x[int(max(0, o["t0"] - 0.08) * sr):int((o["t1"] + 0.15) * sr)].copy()
        h = sr // 50; n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1))
        x *= 0.1 / (np.sqrt((e[e > e.max() * 0.15] ** 2).mean()) + 1e-9)
        x *= min(1, 0.95 / (np.abs(x).max() + 1e-9))
        f = sr // 100; x[:f] *= np.linspace(0, 1, f); x[-f * 3:] *= np.linspace(1, 0, f * 3)
        sf.write(f"{q}/refs/{w}.wav", x, sr, subtype="PCM_16")
        refs[w] = dict(text=o["text"], aro=o["aro"], val=o["val"], f0=o["f0"], src=o["id"], secs=round(len(x) / sr, 2), vp=[round(float(c), 4) for c in o["vp"]])
    json.dump(refs, open(f"{q}/refs/refs.json", "w"), indent=0)


if __name__ == "__main__":
    q, chapters = sys.argv[1], json.load(open(sys.argv[2]))
    force = dict(a.split("=") for a in sys.argv[3:] if "=" in a)
    picked, count = choose(q, chapters, force)
    for w, o in picked.items():
        print(f"{w:11} {count[w]:4} {o['id']:24} f0={o['f0']:3} mos={o['mos']:.2f} A={o['aro']:.2f} V={o['val']:.2f} rng={o['rng']:4} {o['speech']:5}s near {o['near'][1]} {o['near'][0]:.2f} {' '.join(flawed(w, o))}")
    print("missing:", " ".join(w for w in CAST if w not in picked))
    if "--write" in sys.argv: write(q, picked)
