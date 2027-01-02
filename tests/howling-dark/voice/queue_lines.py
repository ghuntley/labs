#!/usr/bin/env python3
"""Turns compiled lines into recording jobs.

  node ../compile.mjs lines.json
  python queue_lines.py again QUEUE PHASE            the auditions that won their parts (refs.json)
  python queue_lines.py cast QUEUE PHASE [who ...]   fresh auditions
  python queue_lines.py batch QUEUE PHASE lines.json [chapter ...]
"""
import json, os, re, sys, zlib
from cast import CAST, SAY, voice
from moods import direct, plain

SAYRE = re.compile(r"(?<![\w-])(" + "|".join(re.escape(k) for k in sorted(SAY, key=len, reverse=True)) + r")(?!\w)")


def speakable(t):
    t = SAYRE.sub(lambda m: SAY[m.group(1)], t)
    t = t.replace('"', "").replace(";", ",").replace("—", ", ").strip()
    return re.sub(r"^\.+\s*", "", t)


CALM = "The ship leaves in the morning, I believe. Have you decided whether you're coming with us? There's still time to think it over."


def recast_jobs(who, start=10, n=3):
    """Second auditions for roles whose first came out strained: plainer words and a calmer brief."""
    out = []
    for r in range(n):
        for w in who:
            c = CAST[w]; d = c["design"].split(" Speaking in a natural")[0]
            for x, y in (("booming, ", ""), ("Boisterous, good-humored and fearless.", "Easygoing and good-humored."), ("A theatrical, mocking crime lord: amused, insinuating and dangerous.", "Cultured and quietly amused."),
                         ("Eager, nervous and fast-talking.", "Polite and a little fussy."), ("Shifty, anxious and ingratiating.", "Polite and cautious."), ("Chatty and oddly upbeat.", "Friendly and relaxed."),
                         ("loud, hearty, gravelly showman's", "warm, gravelly"), ("irate ", ""), ("blustering, nasal", "slightly nasal"), ("gruff, pompous, blustering", "gruff, dignified"), ("Haughty, impatient and old-fashioned.", "Formal and old-fashioned."),
                         ("enthusiastic ", ""), ("bubbly, eager", "friendly"), ("frightened, exhausted ", ""), ("weak, trembling", "soft, tired"), ("shrill, indignant", "haughty"), ("anxious, ", ""), ("strong, stern", "firm"),
                         ("Stern and suspicious.", "Formal and reserved."), ("Brisk and dutiful.", "Calm and dutiful."), ("You want to die out here?", "")):
                d = d.replace(x, y)
            d = RECAST.get(w, d) + " Speaking calmly and naturally in an ordinary conversation, at a moderate pace. Clean studio recording, close microphone."
            out.append(dict(id=f"{w}-{start + r}", kind="cast", text=CALM if r != 2 else c["text"], design=d, seed=zlib.crc32(w.encode()) % 10000 + (start + r) * 101))
    return out


RECAST = {
    "naia": "Female voice. A 28-year-old woman with a soft, gentle, medium-pitched voice. Attentive and polite.",
    "eva": "Female voice. A 28-year-old receptionist with a pleasant, placid, medium-pitched voice.",
    "captive": "Female voice. A 28-year-old woman with a soft, tired, medium-pitched voice.",
    "waitress": "Female voice. A 30-year-old waitress with a polite, pleasant, medium-pitched voice.",
    "painted": "Male voice. A 40-year-old man with a smooth, velvety, medium-pitched voice and a posh English accent. A cultured, quietly amused and insinuating gentleman.",
    "ghen": "Male voice. A large, powerfully built 35-year-old man with a very deep, resonant bass voice. Relaxed, friendly and good-humored.",
    "pallino": "Male voice. A 60-year-old veteran with a gravelly, rough, deep voice and a working-class English accent. Gruff but good-natured.",
    "jinan": "Female voice. A 30-year-old woman with a warm, rich, slightly husky mezzo voice and a light Spanish accent. Affectionate, confident and lively.",
    "switch": "Male voice. A 25-year-old man with a warm, friendly, medium-pitched voice and a light Irish accent. Earnest, good-natured and relaxed.",
    "crim": "Male voice. A 30-year-old charming rogue with a smooth, warm tenor voice and a light Italian accent. Relaxed, playful and confident.",
    "kharn": "Male voice. A 70-year-old king with an extremely deep, gravelly, cold bass voice. Weary, imperious and unhurried.",
    "brethren": "Male voice. A 60-year-old oracle with a deep, hollow, resonant voice. Solemn and eerily calm.",
    "jari": "Male voice. A 50-year-old man with a thin, hoarse, breathy, wavering voice. Distant and dreamlike.",
    "song": "Male voice. An 80-year-old gentleman with a thin, reedy, slightly quavering voice. Genial, courtly and amused.",
    "aranata": "Male voice. A 50-year-old warlord with a very deep, cold, rasping bass voice. Proud and regal.",
    "nazzareno": "Male voice. A 35-year-old pilot with a friendly, lilting, medium-pitched voice and a light Italian accent. Relaxed and good-natured.",
    "ren": "A young child, a boy of about nine, with a high-pitched, soft, clear child's voice. Shy and gentle.",
    "nobuta": "A young child of about twelve with a high-pitched, clear, sharp voice. Proud and haughty.",
    "tanaran": "Female voice. A 40-year-old woman with a low, smooth, androgynous contralto. Formal, dignified and precise, speaking carefully.",
    "yume": "Female voice. A 35-year-old woman with a smooth, low, androgynous voice. Serene, polished and impeccably polite.",
}


def cast_jobs(only=(), start=0):
    out = []
    for r in range(4):
        for w, c in CAST.items():
            if (w in only if only else r < c["n"]) and (not only or r < 3):
                out.append(dict(id=f"{w}-{start + r}", kind="cast", text=c["text"], design=c["design"], seed=zlib.crc32(w.encode()) % 10000 + (start + r) * 101))
    return out


HEATED = {"hadrian"}  # voices that overplay anger even without exclamation marks


def job(l, salt=0):
    c = CAST[voice(l["w"])]; d = direct(l, c["style"])
    text = speakable(l["t"]); bare = plain(text)
    n = len(bare.split()); chars = len(re.sub(r"[^A-Za-z]", "", bare))
    events = len(re.findall(r"\[", text))
    slow = 1.15 if l["w"] in ("brethren", "aranata") else 1.0
    exp = round((chars / 12 * slow + 0.25 * len(re.findall(r"[.!?,]", bare[:-1]))) / d["pace"] + 0.35 + 0.6 * events, 2)
    seed = (int(l["v"][:6], 16) + salt * 7919) % 1000000
    narr = l["w"] == "narr"
    lead = lambda s, t=text: f"Direction: {s}. Line: {t}"
    style = f", {c['style']}" if c["style"] and not narr else ""
    j = dict(id=l["v"], voice=voice(l["w"]), e=l["e"], want=list(dict.fromkeys([bare, plain(l["t"])])), exp=exp, words=n, feel=d["feel"], lvl=d["lvl"])
    if d["hot"]: j["hot"] = 1
    if l["e"] == "shout" or d["lvl"] == 3: j["rise"] = 17
    lore = l.get("kind") == "lore"
    felt = abs(d["feel"]["a"]) >= 0.1 or abs(d["feel"]["v"]) >= 0.1
    T = lambda s, k, t=text, **o: dict(text=lead(s, t), seed=seed + k, **{"temp": 0.85, "top_p": 0.85, **o})
    many = 3 if d["lvl"] == 3 and n > 2 and not lore else 2 if felt and n > 2 and not lore and not (narr and d["lvl"] < 3) else 1
    even = re.sub(r"\?!|!\?", "?", text).replace("!", ".")  # exclamation marks alone send this model into a shriek
    low = ", keeping the voice low and grounded"
    if d["force"] or (even != text and l["e"] not in ("happy", "joke", "relief")):
        say, alt = d["say"], d["alt"]
        heated = d["force"] and j["voice"] in HEATED and l["e"] in ("angry", "shout", "command", "urgent", "fear")
        if heated:
            # this voice runs hot whenever it is raised, so every first reading holds it down
            first = [T(say + low, 0, even), T((alt if alt != say else d["gentle"]) + low, 1, even), T(d["plain"] + low, 5, even)]
            if l["e"] == "shout": first[1] = T("firm and urgent" + low, 1, even)
            if l["e"] == "urgent": first[1] = T(alt, 1, even)
            many = max(many, 2)
        elif l["e"] == "shout": first = [T(say + low, 1, even), T(say, 0, even), T(d["strong"] + low, 5, even)]
        elif d["force"]: first = [T(say, 0, even), T(alt + low, 1), T(d["strong"], 5, even)]
        else: first = [T(say, 0, even), T(alt, 1), T(d["strong"], 5, even)]
        if many == 1 and d["force"] and n > 2 and not lore: many = 2
        mild = lead(d["gentle"] + low, even)
        calm = [T(d["plain"] + low, 2, even), T(d["gentle"], 3, even), T(d["gentle"] + low, 7, even)]
        if l["e"] == "shout" or heated:
            mild = lead("firm and insistent" + low, even)
            calm = [T("firm and insistent" + low, 2, even), T("controlled anger" + low, 3, even), T("steady resolve", 7, even)]
        takes = first[:many] + [T(d["strong"] if d["lvl"] < 3 else alt, 6, text if l["e"] != "shout" and not heated else even, mild=mild, more=1), *calm,
                                dict(text=f"[{d['gentle']}] {even}", seed=seed + 4, temp=0.8, top_p=0.85)]
    else:
        # left alone the model lingers; ask for an ordinary pace, and now and then for a length
        pace = "" if d["slow"] else ". Keep the pace brisk" if narr else ", at a natural conversational pace"
        say, alt = d["say"] + pace, d["alt"] + pace
        timed = text + f" [audio tokens: {int((exp * 1.05 + 0.15) * 21.53)}]" if n >= 5 and not events else text
        strong = d["say"] if narr else d["strong"] + style
        gentle = d["say"] + ", understated" if narr else d["gentle"] + style
        mild = lead(gentle + low, even)
        first = [T(say, 0), T(alt, 1, timed if not d["slow"] else text), T(d["plain"] + style if not narr else d["say"], 5)]
        takes = first[:many]
        if n > 2: takes.append(T(d["say"] if d["hot"] or d["lvl"] == 3 else strong, 6, mild=mild, more=1, brisk=lead(say, timed)))
        takes += [T(gentle, 2), dict(text=f"[{gentle if d['hot'] else d['plain'] + style}] {bare}", seed=seed + 3, temp=0.8, top_p=0.85), dict(text=bare, seed=seed + 4, temp=0.8)]
    if many > 1: j["min"] = many
    if n > 2: j["miss"] = 0.45 if felt else 0.6
    j["takes"] = takes
    if l["e"] == "whisper" or "hush" in l.get("d", ""): j.update(simmin=0.1, mosmin=1.0, soft=1)
    if c["g"] == "c": j.update(simmin=0.3, mosmin=2.2)
    if SAYRE.search(l["t"]): j.update(need=0.5 if n <= 3 else 0.7, lost=18)
    return j


def batches(q, phase, jobs, size=360, **extra):
    """Splits jobs into batches of about `size` seconds, keeping each voice together."""
    os.makedirs(f"{q}/batch", exist_ok=True)
    cost = lambda j: j["exp"] * j.get("min", 1)
    jobs = sorted(jobs, key=lambda j: j["voice"]); total = sum(map(cost, jobs))
    k = max(1, round(total / size)); out, cur, acc = [], [], 0
    for j in jobs:
        cur.append(j); acc += cost(j)
        if acc >= total * (len(out) + 1) / k and len(out) < k - 1: out.append(cur); cur = []
    if cur: out.append(cur)
    for i, b in enumerate(out):
        p = f"{q}/batch/{phase}_{i:02d}.json"
        json.dump({"lines": b, **extra}, open(p + ".tmp", "w")); os.replace(p + ".tmp", p)
    print(f"{phase}: {len(jobs)} jobs in {len(out)} batches, {total / 60:.0f} min of speech")


def line_jobs(chapters, only=(), skip=()):
    seen, out = set(skip), []
    for lore in (False, True):
        for ch in chapters:
            if only and ch["n"] not in only: continue
            for l in ch["lines"]:
                if (l["kind"] == "lore") == lore and l["v"] not in seen:
                    seen.add(l["v"]); out.append(job(l))
    return out


def write(q, phase, jobs):
    p = f"{q}/jobs/{phase}.json"
    json.dump(jobs, open(p + ".tmp", "w")); os.replace(p + ".tmp", p)
    print(f"{phase}: {len(jobs)} jobs, {sum(j.get('exp', 8) for j in jobs) / 60:.0f} min of speech")


if __name__ == "__main__":
    what, q, phase, *rest = sys.argv[1:]
    if what == "again":
        R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "refs.json")))
        write(q, phase, [dict(id=r["src"].split("/")[1], kind="cast", text=r["text"], design=r["design"], seed=r["seed"]) for r in R.values()])
    elif what == "cast": write(q, phase, cast_jobs(set(rest), 10 if rest else 0))
    elif what == "recast": write(q, phase, recast_jobs(rest))
    elif what == "batch": batches(q, phase, line_jobs(json.load(open(rest[0])), {int(x) for x in rest[1:]}))
    else: sys.exit(__doc__)
