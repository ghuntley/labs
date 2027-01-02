#!/usr/bin/env python3
"""Gathers every take recorded by batch.py, judges them afresh and keeps the best of each line.

  python pick.py QUEUE lines.json WORKDIR [PHASE]

Writes WORKDIR/out/z-pick/<id>.flac for master.py and WORKDIR/picked.json.
Given a PHASE, lines still without a good take are queued again under that name.
"""
import collections, difflib, json, os, re, statistics, sys, tarfile
import judge
from queue_lines import batches, job, speakable
from moods import plain


def gather(q, w):
    """{id: [take, ...]} over every recorded round."""
    out = collections.defaultdict(list)
    for f in sorted(os.listdir(f"{q}/done")):
        if not f.endswith(".tar"): continue
        d = f"{w}/raw/{f[:-4]}"
        if not os.path.exists(d + ".ok"):
            with tarfile.open(f"{q}/done/{f}") as t: t.extractall(d, filter="data")
            open(d + ".ok", "w").close()
        n = f.split(".")[0]
        for row in list(open(f"{d}/{n}/log.jsonl"))[1:]:
            r = json.loads(row)
            for t in r["takes"]:
                if "aro" not in t: continue
                p = f"{d}/{n}/{r['id']}.{t['i']}.flac"
                out[r["id"]].append(dict(t, batch=n, path=p if os.path.exists(p) else None))
    return out


def resting(T, J, R):
    seen = collections.defaultdict(list)
    for i, ts in T.items():
        j = J.get(i)
        if not j or j.get("hot"): continue
        seen[j["voice"]] += [(t["aro"] - 0.7 * j["feel"]["a"], t["val"] - 0.5 * j["feel"]["v"]) for t in ts if t["speech"] > 2 and t["acc"] > 0.8]
    base = {}
    for v, r in R.items():
        s = seen[v]; w = min(1, len(s) / 6)
        base[v] = tuple(r[k] + (w * max(-0.2, min(0.2, statistics.median(x[n] for x in s) - r[k])) if s else 0) for n, k in enumerate(("aro", "val")))
    return base


def pick(T, J, R):
    base, best = resting(T, J, R), {}
    for i, ts in T.items():
        j = J.get(i)
        if not j: continue
        for t in ts:
            t["score"], t["ok"], t["why"] = judge.score(t, j, R[j["voice"]], base[j["voice"]])
            if t["ok"]:
                if "flaw" not in t: t["flaw"] = flaw(t, j)
                if t["flaw"]: t["ok"], t["why"], t["score"] = False, t["flaw"], t["score"] - 3
            if not t["text"].startswith(("Direction:", "[")): t["score"] -= 0.8  # an undirected reading is a last resort
        kept = [t for t in ts if t["path"]]
        if kept: best[i] = max(kept, key=lambda t: (t["ok"], t["score"]))
    return best


def skeleton(t):
    """The same forgiving spelling listen.py compares, with the transcriber's abbreviations spelled out."""
    t = re.sub(r"\[[^\]]*\]|<[^>]*>", " ", t).lower().replace("’", "'").replace("-", " ").replace("%", " percent")
    t = re.sub(r"\bdr\b", "doctor", t); t = re.sub(r"(\w) ?\bm\b", r"\1 metres", t)
    if re.search(r"\d", t):
        from num2words import num2words
        t = re.sub(r"(?<=\d),(?=\d)", "", t)
        t = re.sub(r"(\d+)(st|nd|rd|th)\b", lambda m: " " + num2words(int(m[1]), to="ordinal") + " ", t)
        t = re.sub(r"\d+", lambda m: " " + num2words(int(m[0])) + " ", t)
    t = re.sub(r"[^a-z]", "", re.sub(r"\b(ha|haha|hah|heh|ah|oh|uh|um|er|hm+|m+|huh|o+h|eh|ugh|and|hundred|thousand)\b", " ", re.sub(r"our\b", "or", t)))
    for a, b in (("ph", "f"), ("ck", "k"), ("c", "k"), ("q", "k"), ("z", "s"), ("y", "i"), ("h", "")): t = t.replace(a, b)
    return re.sub(r"(.)\1+", r"\1", t)


def flaw(t, j):
    """Faults the running judge lets through: a word dropped or added, a clipped ending, the direction read aloud."""
    heard, timed = t["heard"], "audio tokens" in t["text"]
    if "<unk>" in heard: return "words"
    if re.search(r"\bdirection\b", heard, re.I) and not re.search(r"\bdirection\b", j["want"][0], re.I): return "words"
    abrupt = timed and t["dur"] - t["t1"] < 0.1
    if abrupt and t.get("path"):
        import numpy as np, soundfile as sf
        x, sr = sf.read(t["path"]); h = sr // 50; n = len(x) // h
        e = 20 * np.log10(np.sqrt((x[len(x) - n * h:].reshape(n, h) ** 2).mean(1)) + 1e-9)
        if e[-2:].mean() - e.max() > -24: return "cutoff"
    if t["acc"] >= 0.999: return ""
    if t["acc"] < 0.7 and "need" not in j: return "words"
    b, worst = skeleton(heard), None
    for w in j["want"]:
        a = skeleton(w)
        if not a: return ""
        ops = [o for o in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if o[0] != "equal"]
        net = max([abs((i2 - i1) - (j2 - j1)) for _, i1, i2, j1, j2 in ops] or [0])
        edge = max([max(i2 - i1, j2 - j1) for _, i1, i2, j1, j2 in ops if i1 == 0 or i2 == len(a)] or [0])
        end = max([max(i2 - i1, j2 - j1) for _, i1, i2, j1, j2 in ops if i2 == len(a)] or [0])
        bad = net >= 4 or (edge >= 3 and len(a) > 8) or (timed and end >= 2)
        if not bad: return ""
        worst = "cutoff" if timed and end >= 2 else "words"
    return worst or ""


def weak(t, j):
    if not t["ok"]: return True
    if t["speech"] < 1.6 or j.get("soft"): return False
    return t["miss"] > 0.9 or judge.ratio(t, j) > 1.7 or (t["mos"] < 2.8 and t["speech"] > 2)


def retake(l, t, salt):
    """Fresh readings, leaning away from whatever went wrong."""
    j = job(l, salt)
    plan = j["takes"]
    text = speakable(l["t"]).replace("!", ".")
    seed = plan[0]["seed"] + 50
    say = lambda how, k, s=text: dict(text=f"Direction: {how}. Line: {s}", seed=seed + k, temp=0.8, top_p=0.85)
    if t["aro"] > 0.82 or "pitch" in t["why"] or "overdone" in t["why"]:
        plan = [say("controlled and intense, keeping the voice low", 0), say("tense but restrained, in a low voice", 1), say("serious and steady", 2)] + plan[j.get("min", 1):]
    elif judge.ratio(t, j) > 1.5:
        timed = text if "[" in text else text + f" [audio tokens: {int((j['exp'] * 1.2 + 0.15) * 21.53)}]"
        how = t["text"].split(". Line: ")[0].removeprefix("Direction: ") if t["text"].startswith("Direction: ") else "natural"
        how = how.split(". Keep the pace")[0].replace(", at a natural conversational pace", "")
        plan = [say(how + ", at a brisk pace", 0), say(how, 1, timed), say(how + ", speaking quickly", 2)] + plan
    elif "quality" in t["why"] or t["mos"] < 2.8:
        plan = [say("clear and natural", 0), dict(text=plain(text), seed=seed + 1, temp=0.8, top_p=0.85)] + plan
    elif t["ok"]:
        plan = [p for p in plan if p.get("more")] + [p for p in plan if not p.get("more")]
    if t.get("flaw") == "words" and "[" not in text:
        # a word the model keeps swallowing: try it without the spoken preamble, and run together
        joined = re.sub(r"^(\w+)[.?!] (\w)", lambda m: f"{m[1]}, {m[2] if m[2] == 'I' else m[2].lower()}", text)
        how = t["text"].split(". Line: ")[0].removeprefix("Direction: ").split(". ")[0].split(",")[0] if t["text"].startswith("Direction: ") else "natural"
        plan = [dict(text=f"[{how}] {text}", seed=seed, temp=0.8, top_p=0.85),
                dict(text=f"[{how}] {joined}", seed=seed + 1, temp=0.8, top_p=0.85), dict(text=f"[{how}] {text}", seed=seed + 3, temp=0.75, top_p=0.8),
                dict(text=joined, seed=seed + 2, temp=0.8, top_p=0.85)]
    j["takes"] = [{k: v for k, v in p.items() if k not in ("more", "mild", "brisk")} for p in plan]
    j["min"] = 3
    return j


if __name__ == "__main__":
    q, lines, w = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
    L = {}
    for c in lines:
        for l in c["lines"]: L.setdefault(l["v"], l)
    J = {i: job(l) for i, l in L.items()}
    R = json.load(open(f"{q}/refs/refs.json"))
    T = gather(q, w); best = pick(T, J, R)
    out = f"{w}/out/z-pick"; os.makedirs(out, exist_ok=True)
    for i, t in best.items():
        dst = f"{out}/{i}.flac"
        if not (os.path.exists(dst) and os.path.samefile(dst, t["path"])):
            if os.path.exists(dst): os.remove(dst)
            os.link(t["path"], dst)
    json.dump({i: dict(t, n=len(T[i]), voice=J[i]["voice"], e=J[i]["e"], exp=J[i]["exp"], want=J[i]["want"][-1], words=J[i]["words"]) for i, t in best.items()}, open(f"{w}/picked.json", "w"))
    bad = [i for i, t in best.items() if weak(t, J[i])]
    m = lambda k: statistics.mean(t[k] for t in best.values())
    print(f"{len(best)}/{len(J)} lines, {sum(map(len, T.values()))} takes, {sum(t['ok'] for t in best.values())} pass, {len(bad)} weak; "
          f"acc {m('acc'):.3f} mos {m('mos'):.2f} sim {m('sim'):.2f}; {sum(t['speech'] for t in best.values()) / 60:.0f} min")
    print(collections.Counter(x for t in best.values() for x in t["why"].split(",") if x))
    if len(sys.argv) > 4 and bad:
        batches(q, sys.argv[4], [retake(L[i], best[i], 11 + len(T[i])) for i in bad], size=300)
