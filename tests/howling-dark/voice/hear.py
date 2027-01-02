"""Judges one round of takes in a process of its own and stores each, trimmed, at 24 kHz."""
import json, os, sys
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
import listen as L
from judge import score

E = json.load(open(sys.argv[1]))
R, seen = E["refs"], E["seen"]


def rest(v):
    """Where a voice sits at ease: its reference, drifting toward what its takes have shown."""
    r, s = R[v], seen.get(v, [])
    if not s: return r["aro"], r["val"]
    w = min(1, len(s) / 6); out = []
    for n, k in enumerate(("aro", "val")):
        mid = sorted(x[n] for x in s)[len(s) // 2]
        out.append(r[k] + w * max(-0.2, min(0.2, mid - r[k])))
    return out


heard = []
for e in E["items"]:
    j, p = e["line"], e["path"]
    head = {"b": e["b"], "id": j["id"], "i": e["i"], "text": e["text"], "wall": e["wall"]}
    if not os.path.exists(p + ".wav"):
        heard.append((e, {**head, "ok": False, "score": -100, "miss": 9, "feel": -9, "why": "empty", "err": e["err"]})); continue
    a, sr = sf.read(p + ".wav", dtype="float32")
    if a.ndim > 1: a = a.mean(1)
    o = L.listen(L.to16(a, sr), j["want"], np.array(R[j["voice"]]["vp"], np.float32))
    o["capped"] = bool(e["limit"] and not (o["acc"] > 0.95 and o["dur"] - o["t1"] > 0.3))
    y = a[max(0, int((o["t0"] - 0.1) * sr)):int((o["t1"] + 0.3) * sr)] if o["speech"] >= 0.15 else a[:sr // 2]
    sf.write(p + ".flac", np.clip(resample_poly(y, 80, 147), -1, 1), 24000, format="FLAC", subtype="PCM_16")
    heard.append((e, {**head, **o}))
    f = j.get("feel") or {}
    if o["speech"] > 2 and not j.get("hot") and o["acc"] > 0.8:
        seen.setdefault(j["voice"], []).append((o["aro"] - 0.7 * f.get("a", 0), o["val"] - 0.5 * f.get("v", 0)))
for e, o in heard:
    if "aro" in o: o["score"], o["ok"], o["why"] = score(o, e["line"], R[e["line"]["voice"]], rest(e["line"]["voice"]))
json.dump({"takes": [o for _, o in heard], "seen": {v: s[-60:] for v, s in seen.items()}}, open(sys.argv[2], "w"))
