"""The family each directed line belongs to. The words given to the performer are in direction.txt;
these describe what a good take of that family tends to measure.

code:  one letter stored in the pack, read by the game to pose the speaker
aro, val: shift in arousal and valence from the role's resting delivery
emo, avoid: emotion classes that fit and that clash
pace:  speaking rate relative to ordinary delivery
db:    loudness offset after levelling
plain: a blunter direction, tried when the specific one keeps failing
mild:  a gentler direction, used when the performer overheats
hot:   shouted or broken delivery, where identity and naturalness scores run low
"""


def M(code, aro, val, plain, mild, emo=(), avoid=(), pace=1.0, db=0.0, hot=False):
    return dict(code=code, aro=aro, val=val, plain=plain, mild=mild, emo=list(emo), avoid=list(avoid), pace=pace, db=db, hot=hot)


MOODS = {
    'angry':      M('A', 0.28, -0.14, 'angry and indignant', 'controlled anger', ['angry'], ['sad', 'happy'], 1.05, 2.0, True),
    'irritated':  M('I', 0.14, -0.10, 'irritated and exasperated', 'mildly annoyed', ['angry', 'disgusted'], [], 1.05, 0.8),
    'cold':       M('C', 0.02, -0.10, 'cold, icy and controlled', '', [], ['happy'], 0.95),
    'disgusted':  M('D', 0.12, -0.14, 'disgusted, dripping with contempt', 'cool disdain', ['disgusted', 'angry'], ['happy'], 0.95, 0.5),
    'sad':        M('S', -0.06, -0.15, 'deeply sad and sorrowful', '', ['sad'], ['happy', 'angry'], 0.88, -1.5),
    'weary':      M('W', -0.06, -0.06, 'weary and exhausted', '', ['sad'], ['angry'], 0.92, -1.0),
    'afraid':     M('F', 0.24, -0.14, 'frightened and alarmed', 'worried and alarmed', ['fearful'], ['happy'], 1.1, 1.2, True),
    'uneasy':     M('N', 0.08, -0.08, 'nervous and uneasy', '', ['fearful'], [], 1.0, -0.5),
    'urgent':     M('U', 0.22, -0.05, 'urgent and alarmed, speaking fast', 'brisk and pressing', [], ['sad'], 1.12, 1.2, True),
    'joyful':     M('H', 0.2, 0.14, 'overjoyed and delighted', 'warmly pleased', ['happy', 'surprised'], ['sad', 'angry'], 1.05, 1.2),
    'joking':     M('J', 0.1, 0.10, 'joking playfully, amused and smiling', 'lightly amused', ['happy'], ['sad'], 1.02, 0.3),
    'wry':        M('Y', 0.04, 0.04, 'dry, wry amusement', '', [], ['angry'], 1.0),
    'commanding': M('P', 0.14, 0.00, 'commanding and authoritative', 'firm and assured', [], ['sad', 'fearful'], 1.0, 1.2),
    'awed':       M('O', 0.04, 0.06, 'awestruck, full of wonder', '', [], ['angry'], 0.92, -0.3),
    'surprised':  M('Q', 0.18, 0.02, 'astonished and surprised', 'mildly surprised', ['surprised', 'happy'], ['sad'], 1.05, 0.8),
    'curious':    M('K', 0.04, 0.02, 'curious and intrigued', '', [], ['angry'], 1.0),
    'tender':     M('T', -0.03, 0.0, 'soft, tender and loving', '', [], ['angry', 'disgusted'], 0.9, -1.2),
    'resolute':   M('R', 0.1, -0.03, 'firm and determined', 'steady resolve', [], [], 0.98, 0.5),
    'pleading':   M('E', 0.14, -0.10, 'pleading desperately, earnest', 'earnest and sincere', ['sad', 'fearful'], ['happy'], 1.02, 0.3),
    'ominous':    M('M', 0.0, -0.08, 'low, ominous and suspenseful', '', [], ['happy'], 0.93, -0.3),
    'grave':      M('G', -0.02, -0.08, 'grave and solemn', '', ['sad'], ['happy'], 0.93, -0.3),
    'flat':       M('X', -0.03, 0.00, 'flat, emotionless monotone', '', ['neutral'], [], 1.0),
    'synthetic':  M('Z', 0.0, 0.02, 'calm, polite and even', '', [], ['angry'], 1.0),
    'calm':       M('L', 0.0, 0.03, 'calm and conversational', '', [], ['angry'], 1.0),
    'dramatic':   M('V', 0.16, -0.03, 'intense, dramatic and gripping', 'engaging and vivid', [], [], 1.07, 0.8),
    'unhinged':   M('B', 0.22, -0.14, 'frantic, unhinged desperation', 'distressed and unsettled', ['fearful', 'angry', 'sad'], ['happy'], 1.0, 0.5, True),
    'title':      M('G', 0.03, 0.00, 'engaging storyteller opening a chapter', '', [], [], 0.97),
}
