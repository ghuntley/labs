"""The families of feeling a line can be played in.

Each line in the story carries `{mood: note}`. The note is what the actor is told; the mood
supplies a fallback direction and tells the selector what to listen for.
aro, val: shift from the voice at rest. emo/avoid: emotion classes wanted or unwanted.
pace: speed relative to ordinary speech. gain: dB in the mix. hot: extreme delivery, judged more loosely.
"""


def M(say, aro=0.0, val=0.0, emo=(), avoid=(), pace=1.0, gain=0.0, hot=False, live=1):
    return dict(say=say, aro=aro, val=val, emo=list(emo), avoid=list(avoid), pace=pace, gain=gain, hot=hot, live=live)


MOODS = {
    'tell':   M('vivid, engaged storytelling', 0.0, 0.0),
    'curio':  M('intrigued and curious, leaning in', 0.06, 0.04),
    'muse':   M('thoughtful and reflective, unhurried', -0.06, 0.0, pace=0.93, gain=-0.5),
    'wry':    M('dry, wry amusement', 0.02, 0.08, ['happy'], ['sad']),
    'joke':   M('playful and jokey, grinning, comic timing', 0.1, 0.15, ['happy'], ['sad', 'angry'], 1.04, 0.5),
    'joy':    M('bright, delighted joy', 0.15, 0.2, ['happy'], ['sad', 'angry'], 1.05, 1, True),
    'eager':  M('eager and excited', 0.18, 0.08, ['happy', 'surprised'], (), 1.08, 1, True),
    'smug':   M('cocky and smug, self-satisfied', 0.06, 0.08, ['happy'], ['sad'], 1.0, 0.5),
    'warm':   M('warm, tender and affectionate', -0.06, 0.12, ['happy'], ['angry'], 0.94, -0.5),
    'hope':   M('quietly hopeful, moved', 0.02, 0.1, ['happy'], ['angry'], 0.96),
    'relief': M('relief, tension draining away', -0.04, 0.08, ['happy'], ['angry'], 0.95),
    'calm':   M('serene and peaceful', -0.12, 0.08, (), ['angry', 'fearful'], 0.92, -1),
    'awe':    M('hushed awe and wonder', 0.05, 0.06, ['surprised'], ['angry'], 0.92),
    'shock':  M('startled, incredulous shock', 0.2, -0.03, ['surprised', 'fearful'], (), 1.05, 1.5, True),
    'puzzle': M('puzzled and uncertain', 0.03, -0.02, ['surprised']),
    'dread':  M('low, ominous and heavy with dread', -0.08, -0.1, ['fearful', 'sad'], ['happy'], 0.9, -0.5),
    'grave':  M('grave and solemn, with weight', -0.06, -0.1, ['sad'], ['happy'], 0.9),
    'tense':  M('tense and uneasy, on edge', 0.08, -0.1, ['fearful'], ['happy'], 1.03),
    'fear':   M('frightened, voice trembling', 0.18, -0.12, ['fearful', 'surprised'], (), 1.06, 1, True),
    'panic':  M('panicked and terrified, breathless', 0.3, -0.15, ['fearful', 'surprised'], (), 1.15, 2, True),
    'urgent': M('urgent and pressing, talking fast', 0.2, -0.05, (), ['happy'], 1.12, 1.5, True),
    'shout':  M('shouting at the top of the lungs', 0.35, -0.05, (), (), 1.08, 3, True),
    'firm':   M('firm, resolute determination', 0.1, -0.02, (), ['fearful'], 1.0, 1),
    'angry':  M('angry and forceful', 0.28, -0.12, ['angry'], ['happy', 'sad'], 1.06, 2, True),
    'cross':  M('irritated and exasperated', 0.15, -0.1, ['angry', 'disgusted'], ['happy'], 1.04, 0.5, True),
    'bitter': M('bitter and resentful', 0.0, -0.12, ['disgusted', 'angry'], ['happy']),
    'cold':   M('icy, controlled menace', -0.04, -0.12, ['angry', 'disgusted'], ['happy'], 0.93),
    'plead':  M('pleading, desperate', 0.15, -0.12, ['sad', 'fearful'], ['happy'], 1.04, 0.5, True),
    'guilt':  M('ashamed and apologetic', -0.04, -0.1, ['sad'], ['happy'], 0.95, -0.5),
    'sad':    M('sad and sorrowful', -0.1, -0.12, ['sad'], ['happy', 'angry'], 0.9, -1),
    'grief':  M('grieving, heartbroken, close to tears', -0.04, -0.15, ['sad'], ['happy', 'angry'], 0.86, -0.5, True),
    'pain':   M('strained, in physical pain', 0.1, -0.14, ['sad', 'fearful'], ['happy'], 0.93, 0, True),
    'weary':  M('exhausted and weary', -0.12, -0.08, ['sad'], ['happy'], 0.9, -1),
    'hush':   M('hushed, almost whispering', -0.15, 0.0, (), ['angry'], 0.92, -3, True),
    'manic':  M('feverish and unhinged, racing', 0.25, -0.05, (), (), 1.15, 1, True),
    'prim':   M('crisp, composed and precise', -0.02, 0.0),
    'flat':   M('flat, numb and emotionless', -0.12, -0.05, ['neutral'], ['happy', 'angry'], 0.95, -1, False, 0),
}
