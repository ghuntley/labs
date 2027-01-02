"""How each emotion in the script is directed.

say    the direction at intensity 1, 2 and 3
a, v   the change in arousal and valence expected against the voice at rest
emo    emotion classes a listener may hear; avoid those that would be wrong
pace   speaking rate relative to normal
db     level offset when mastering
hot    a forceful read, judged more leniently for polish and likeness
"""
import re, zlib


def M(say, a=0.0, v=0.0, emo="", avoid="", pace=1.0, db=0.0, hot=False):
    s = [x.strip() for x in say.split("|")]
    if len(s) == 1: s = ["slightly " + s[0], s[0], "intensely " + s[0]]
    return dict(say=s, a=a, v=v, emo=emo.split(), avoid=avoid.split(), pace=pace, db=db, hot=hot)


MOODS = {
    "calm": M("relaxed and easy | calm and composed | utterly calm and unshaken", -0.03, avoid="angry fearful", db=-0.5),
    "think": M("musing | thoughtful and reflective | deep in thought, weighing every word", -0.02, avoid="angry", pace=0.95),
    "curious": M("mildly curious | curious and intrigued | fascinated, eager to know", 0.07, 0.03),
    "doubt": M("a little skeptical | doubtful and skeptical | openly incredulous and disbelieving", 0.05, -0.05),
    "warm": M("kindly | warm and affectionate | deeply warm and heartfelt", 0.03, 0.12, "happy", "angry disgusted", 0.97),
    "tender": M("gently | tender and soft-spoken | achingly tender and intimate", -0.06, 0.08, "", "angry", 0.9, -1.5),
    "relief": M("mildly relieved | relieved, letting out the tension | overwhelmed with relief", 0.0, 0.1, "happy", "angry", 0.97),
    "happy": M("warmly pleased | happy and bright | joyful and delighted", 0.18, 0.2, "happy", "sad angry", 1.05, 1, True),
    "joke": M("lightly amused | cheeky and lighthearted | laughing and good-humored", 0.1, 0.16, "happy", "sad", 1.04, 0.5, True),
    "wry": M("dryly amused | wry and sardonic | dry, biting sarcasm", 0.05, 0.05),
    "sly": M("knowingly | sly and insinuating | cunning and conspiratorial, savoring the scheme", -0.03, 0.04, pace=0.94, db=-0.5),
    "proud": M("quietly proud | proud and assured | proud and triumphant", 0.11, 0.08, "", "sad fearful", db=1),
    "mock": M("teasingly condescending | mocking and scornful | cruelly mocking and contemptuous", 0.11, 0.0, "happy disgusted", "sad", db=0.5, hot=True),
    "scorn": M("cool disdain | scornful and contemptuous | disgusted and contemptuous", 0.12, -0.12, "disgusted angry", "sad", db=0.5, hot=True),
    "bitter": M("rueful and a little bitter | bitter and resentful | deeply bitter and resentful", 0.08, -0.12, "angry disgusted sad", "happy", 0.97),
    "firm": M("steady and assured | steady resolve | firm, unwavering resolve", 0.1, avoid="fearful sad", db=0.5),
    "command": M("firm and assured | commanding and authoritative | firm and commanding", 0.16, -0.05, "angry", "sad fearful", db=1.5, hot=True),
    "angry": M("mildly annoyed | controlled anger | angry", 0.22, -0.08, "angry", "sad", 1.05, 2, True),
    "shout": M("forceful | forceful and urgent | intense and forceful", 0.26, -0.1, "angry", "sad", 1.06, 3, True),
    "cold": M("cool and detached | cold and clipped | icy, merciless calm", 0.0, -0.1, "", "happy", 0.96),
    "menace": M("quietly threatening | low and menacing | cold, deadly menace", 0.0, -0.1, "angry", "happy", 0.85),
    "sad": M("wistful | sad and sorrowful | heartbroken, voice heavy with sorrow", -0.08, -0.1, "sad", "happy angry", 0.9, -1),
    "grief": M("grieving quietly | grieving and sorrowful | heartbroken", -0.08, -0.14, "sad", "happy", 0.86, -0.5, True),
    "tired": M("a little weary | weary and resigned | exhausted and drained", -0.1, -0.06, "sad", "happy", 0.85, -1),
    "pain": M("wincing | strained, in pain | in pain, strained and breathless", 0.1, -0.14, "sad fearful", "happy", 0.9, 0, True),
    "plead": M("earnest and sincere | pleading earnestly | pleading desperately", 0.12, -0.12, "sad fearful", "happy", 1.03, 0.5, True),
    "tense": M("guarded | tense and on edge | tense and strained", 0.09, -0.08, "fearful angry", "happy", 1.03),
    "dread": M("uneasy | ominous, filled with dread | horrified and shaken", 0.0, -0.12, "fearful sad", "happy", 0.9, -1),
    "nervous": M("a little uneasy | nervous and uneasy | anxious and flustered", 0.0, -0.08, "fearful", "happy", 1.05, -0.5),
    "fear": M("worried and alarmed | frightened and shaken | terrified", 0.2, -0.08, "fearful", "happy", 1.08, 0.5, True),
    "urgent": M("brisk and pressing | urgent and pressing | urgent and alarmed", 0.17, -0.07, "angry fearful", "", 1.12, 1.5, True),
    "whisper": M("hushed | whispering softly | whispering urgently", -0.03, pace=0.95, db=-3.5, hot=True),
    "surprise": M("mildly surprised | surprised | astonished and amazed", 0.14, 0.0, "surprised", "", 1.03, 1, True),
    "awe": M("quietly impressed | awestruck, full of wonder | overwhelmed with awe", 0.08, 0.06, "surprised happy", "angry", 0.92),
    "flat": M("flat and toneless | flat, emotionless monotone | dead, hollow and lifeless", -0.08, avoid="happy angry", db=-0.5),
}
# The memoirist recounts rather than relives.
NARR = {
    "calm": "measured, intimate storytelling", "think": "reflective, philosophical storytelling", "firm": "grave and resolute storytelling",
    "cold": "cool, detached storytelling", "angry": "storytelling with remembered anger", "shout": "fierce, vivid storytelling",
    "fear": "storytelling haunted by remembered fear", "whisper": "hushed, intimate storytelling", "tense": "suspenseful storytelling",
    "dread": "ominous, foreboding storytelling", "urgent": "urgent storytelling", "joke": "amused storytelling",
    "command": "weighty, commanding storytelling", "grief": "mournful storytelling, heavy with grief", "sad": "sorrowful, wistful storytelling",
    "awe": "awestruck storytelling, full of wonder", "pain": "storytelling through remembered pain", "nervous": "uneasy storytelling",
}
# Other ways to ask for the commonest moods, so that no two neighbours are directed alike.
ALSO = {
    "firm": ["steady and determined", "calm and resolute", "direct and assured"],
    "cold": ["coolly dismissive", "flat, controlled displeasure", "distant and unmoved"],
    "sad": ["quietly sorrowful", "with a heavy heart", "subdued and melancholy"],
    "wry": ["dry and sardonic", "with dry irony", "sardonically amused"],
    "angry": ["resentful and annoyed", "angry, holding it in", "angry and frustrated"],
    "calm": ["calm and even", "composed and at ease", "calm, natural and engaged"],
    "warm": ["warm and friendly", "with genuine warmth", "fond and good-natured"],
    "joke": ["playful, with a smile in the voice", "playful, half laughing", "amused and joking"],
    "curious": ["curious and interested", "inquiring, genuinely interested"],
    "tense": ["tense and wary", "strained and guarded", "on edge, keeping control"],
    "awe": ["full of quiet wonder", "wondering, deeply moved"],
    "tired": ["tired and worn down", "weary and resigned"],
    "fear": ["afraid and shaken", "fearful, trying to stay calm"],
    "nervous": ["anxious and hesitant", "nervous, ill at ease"],
    "proud": ["proud and self-assured", "with quiet pride"],
    "urgent": ["insistent and brisk", "hurried and insistent"],
}
LEVEL = {"1": 0.65, "2": 1.0, "3": 1.3}
MODS = {
    "soft": dict(say="softly", db=-1.5, a=-0.05), "loud": dict(say="intensely", db=1.5, a=0.07),
    "hush": dict(say="in a hushed near-whisper", db=-2.5, a=-0.03), "slow": dict(say="slowly", pace=0.88), "fast": dict(say="quickly", pace=1.12),
}


# Moods this model tends to overplay. Their lines are also read with the exclamation marks
# taken out and with the voice held down, and the listeners choose.
FORCE = {"angry", "shout", "command", "urgent", "fear", "plead", "scorn", "pain"}
# Moods that may take their time.
SLOW = {"sad", "grief", "tired", "menace", "dread", "tender", "awe", "think", "pain", "whisper", "sly"}


def direct(l, style=""):
    """The direction and expectations for one line."""
    m = MOODS[l["e"]]
    head, _, note = l.get("d", "").partition(":")
    toks = head.split()
    if not all(t in LEVEL or t in MODS for t in toks): toks, note = [], l.get("d", "")
    lvl = next((t for t in toks if t in LEVEL), "2")
    mods = [MODS[t] for t in toks if t in MODS]
    k = LEVEL[lvl]
    say = note.strip() or m["say"][int(lvl) - 1]; alt = say
    if not note.strip() and lvl == "2" and l["e"] in ALSO:
        ways = [say, *ALSO[l["e"]]]; i = zlib.crc32(l["t"].encode()) % len(ways); say, alt = ways[i], ways[(i + 1) % len(ways)]
    if l["w"] == "narr":
        k *= 0.8
        if not note.strip():
            say = NARR[l["e"]] if l["e"] in NARR and lvl != "3" else say + ", storytelling"; alt = say
    elif style and not note.strip() and not (m["hot"] and lvl == "3"): say += ", " + style; alt += ", " + style
    say, alt = (", ".join([x] + [y["say"] for y in mods]) for x in (say, alt))
    pace, db, a = 1 + (m["pace"] - 1) * min(k, 1.2), m["db"] * min(k, 1.2), m["a"] * k
    for x in mods: pace *= x.get("pace", 1); db += x.get("db", 0); a += x.get("a", 0)
    hot = (m["hot"] and lvl != "1") or "hush" in toks or "loud" in toks
    if l["w"] == "narr" and lvl != "3": hot = "hush" in toks
    feel = dict(a=round(a, 3), v=round(m["v"] * k, 3), emo=m["emo"], avoid=m["avoid"])
    if l["e"] == "flat": feel["flat"] = 1
    return dict(say=say, alt=alt, plain=m["say"][1], strong=m["say"][2], gentle=m["say"][0], feel=feel, pace=pace, db=round(db, 2), hot=hot, k=k, lvl=int(lvl),
                force=l["e"] in FORCE and l["w"] != "narr", slow=l["e"] in SLOW or "slow" in toks or "hush" in toks)


def plain(t): return re.sub(r"\s+", " ", re.sub(r"\[[^\]]*\]|<[^>]*>", " ", t)).strip()
