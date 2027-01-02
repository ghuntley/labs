"""Chooses among takes of a line.

A take must carry the right words in the right voice, cleanly and at a plausible
length. Among those that do, the one that best carries the intended feeling wins.
"""
import math


def off(d, want):
    """Falling short of the intended feeling costs more than going past it."""
    e = d - want
    if abs(want) < 0.05: return 0.5 * max(0, abs(e) - 0.1)
    return max(0, abs(e) - 0.04) * (0.5 if e * want > 0 else 1.0)


def drift(o, r):
    """Semitones above or below the voice's usual pitch."""
    return 12 * math.log2(o["f0"] / r["f0"]) if o.get("f0") and r.get("f0") and o["speech"] > 1.2 else 0


def climb(o, r):
    """The same, allowing that deep voices climb further when raised."""
    st = drift(o, r)
    return st - min(st, max(0.0, 12 * math.log2(130 / r["f0"])) * 0.6) if st > 0 else st


def ratio(o, j): return (o["speech"] - o["idle"]) / j["exp"]


def score(o, j, r, base=None):
    base = base or (r["aro"], r["val"])
    sp, w = o["speech"], j["words"]
    o["miss"], o["feel"] = 9, -9
    if sp < 0.15: return -99, False, "silent"
    need = j.get("need", 0.55 if w <= 2 else 0.72 if w <= 4 else 0.82 if w <= 8 else 0.86)
    rt = ratio(o, j)
    tiny, hot, soft = sp < 1.6, j.get("hot"), j.get("soft")
    light = j.get("e") in ("joke", "mock", "surprise") and j.get("lvl", 2) < 3  # lively, but never shrieked
    simmin = 0.0 if tiny else j.get("simmin", 0.28 if sp < 3 or hot else 0.38)
    mosmin = (1.8 if sp > 0.8 and "mosmin" not in j else 0.0) if tiny else j.get("mosmin", 2.9 if light and sp >= 2 else 2.4 if sp < 3 or hot else 2.9)
    longest = 3.2 if w <= 3 else 2.4 if w <= 6 else 2.1
    st = 0 if soft else climb(o, r)
    wild = st > j.get("rise", 15 if light else 16 if hot else 12) or st < -12 or (light and o["aro"] > 0.88)
    why = [n for n, bad in (("pitch", wild), ("words", o["acc"] < need or o["lost"] > j.get("lost", 14)), ("length", not 0.5 <= rt <= longest),
                            ("pause", o["gap"] > 2.6), ("voice", o["sim"] < simmin), ("quality", o["mos"] < mosmin), ("cutoff", o.get("capped")),
                            ("overdone", not (tiny or soft) and o["aro"] > (0.96 if hot else 0.9))) if bad]
    f = j.get("feel") or {}
    a, v = f.get("a", 0.0), f.get("v", 0.0)
    a = min(a, max(0.0, 0.9 - base[0])) if a > 0 else max(a, min(0.0, 0.2 - base[0]))
    da, dv = o["aro"] - base[0], o["val"] - base[1]
    hit = min(1, sum(o["emo"].get(e, 0) for e in f.get("emo", [])))
    wrong = min(1, sum(o["emo"].get(e, 0) for e in f.get("avoid", [])))
    miss = min(1.2, off(da, a) * 4) + 0.35 * min(1.0, off(dv, v) * 3)  # valence mostly follows the words
    o["miss"] = round(miss * (1 - 0.6 * hit) + 0.4 * wrong, 3)
    o["feel"] = round(-miss + 0.5 * hit - 0.35 * wrong + (0 if f.get("flat") else 0.3 * min(o["rng"], 12) / 12), 3)
    o["da"], o["dv"] = round(da, 3), round(dv, 3)
    # beyond a safe level, polish and likeness stop competing with the acting
    s = 6 * min(o["acc"], 0.97) + (0.25 if soft else 0.5) * min(o["mos"], 3.8 if hot else 4.3)
    s += (0.8 if soft else 2.0) * min(o["sim"], 0.6 if hot else 0.75) + 1.3 * o["feel"]
    if not (tiny or soft): s -= 0.8 * max(0, (3.2 if hot else 3.6) - o["mos"])
    s -= max(0, rt - 1.2) * 2.5 + max(0, 0.7 - rt) * 4 + max(0, o["gap"] - 1.0) * 0.8 + (3 if o.get("capped") else 0)
    s -= max(0, o["aro"] - (0.88 if hot else 0.8)) * 8
    s -= 0.1 * max(0, abs(st) - (10 if hot else 7))
    return round(s, 3), not why, ",".join(why)


def overdone(o, j, r):
    return "aro" in o and not j.get("soft") and (o["aro"] > (0.88 if j.get("hot") else 0.8) or climb(o, r) > (12 if j.get("hot") else 8))


def drawn(j, takes):
    good = [t for t in takes if t["ok"]]
    return bool(good) and all(ratio(t, j) > 1.45 for t in good)


def upcoming(j, takes, everything=False):
    """Which takes of a line to record next. None means the line is finished."""
    have = {t["i"] for t in takes}
    left = [i for i in range(len(j["takes"])) if i not in have]
    if everything: return left
    least = j.get("min", 1)
    if len(takes) < least: return left[:least - len(takes)]
    good = [t for t in takes if t["ok"]]
    if not good:
        if len(takes) >= least + 2 and any(t.get("acc", 0) > 0.6 and t.get("speech", 0) > 0.3 for t in takes): return []
        return [i for i in left if not j["takes"][i].get("more")][:2] or left[:1]
    if len(takes) < least + 1 and (drawn(j, takes) or min(t["miss"] for t in good) > j.get("miss", 0.6)):
        return [i for i in left if j["takes"][i].get("more")][:1]
    return []
