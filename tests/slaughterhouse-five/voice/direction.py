"""How each mood is played by Fish Audio Drama 3.

say:   direction for a character        tell: direction for the narrator
aro, val: intended arousal and valence, as offsets from the speaker's resting voice
emo, avoid: emotion classes that fit or clash        pace: speaking speed        g: level in dB"""


def D(say, tell, aro, val, emo=(), avoid=(), pace=1.0, g=0.0, hot=False, live=True):
    return dict(say=say, tell=tell or say, aro=aro, val=val, emo=list(emo), avoid=list(avoid), pace=pace, g=g, hot=hot, live=live)


MOODS = {
 'tell':     D('natural and engaged, conversational', 'engaging, conversational storytelling with natural emphasis', 0.02, 0.0),
 'wry':      D('wry and dryly amused, with a knowing half smile', 'wry and amused, with a knowing smile and dry comic timing', 0.02, 0.06, ['happy']),
 'joke':     D('jokey and playful, grinning, with comic timing', 'amused and jokey, smiling as you savor the absurdity, with comic timing', 0.08, 0.12, ['happy'], ['sad'], g=0.5),
 'warm':     D('warm, affectionate and smiling', 'warm, affectionate storytelling, gently smiling', 0.0, 0.10, ['happy'], pace=0.97),
 'calm':     D('calm, serene and untroubled', 'calm, serene and unhurried', -0.06, 0.04, avoid=['angry', 'fearful'], pace=0.95, g=-0.5),
 'flat':     D('flat, quiet and matter-of-fact', 'quiet, plain and resigned, understated', -0.08, -0.04, avoid=['happy', 'angry'], pace=0.95, g=-1, live=False),
 'sad':      D('sad and sorrowful, quiet', 'sad, wistful and heavy-hearted', -0.06, -0.14, ['sad'], ['happy'], pace=0.92, g=-1),
 'grief':    D('heartbroken, voice breaking with grief', 'deeply sorrowful and grieving, slow and heavy', 0.02, -0.18, ['sad'], ['happy'], pace=0.88, g=-0.5),
 'angry':    D('angry and indignant, sharp and forceful', 'indignant, with rising anger', 0.24, -0.16, ['angry', 'disgusted'], pace=1.05, g=2, hot=True),
 'shout':    D('shouting loudly at the top of your voice', 'crying out with force', 0.30, -0.06, ['angry', 'surprised'], pace=1.0, g=3, hot=True),
 'fear':     D('frightened and trembling, breathless', 'tense and fearful, hushed with dread', 0.18, -0.14, ['fearful', 'surprised', 'sad'], g=0.5, hot=True, pace=1.03),
 'awe':      D('filled with awe and wonder', 'hushed with awe and wonder, marveling', 0.02, 0.10, ['surprised', 'happy'], pace=0.92),
 'joy':      D('overjoyed and delighted, bright and beaming', 'joyful and delighted, bright and buoyant', 0.20, 0.16, ['happy'], ['sad'], pace=1.05, g=1.5, hot=True),
 'weary':    D('weary, exhausted and resigned', 'world-weary and tired', -0.08, -0.10, ['sad'], ['happy'], pace=0.92, g=-1, live=False),
 'cold':     D('cold, hard and unfeeling', 'cold, stark and unsparing', -0.02, -0.12, avoid=['happy'], pace=0.96, live=False),
 'menace':   D('low, menacing and threatening, savoring the threat', 'low and ominous', 0.02, -0.14, ['angry', 'disgusted'], pace=0.92),
 'proud':    D('proud and self-assured, chest out', 'proud and stirring, with conviction', 0.12, 0.06, ['happy'], g=1),
 'plead':    D('pleading and desperate, imploring', 'imploring', 0.14, -0.12, ['sad', 'fearful'], ['happy'], hot=True),
 'confused': D('bewildered and confused, uncertain', 'puzzled and disoriented', 0.06, -0.04, ['surprised'], pace=0.96),
 'whisper':  D('whispering softly, hushed and close', 'soft, hushed and intimate', -0.08, -0.02, pace=0.93, g=-4, hot=True, live=False),
 'solemn':   D('solemn, grave and weighty', 'solemn, grave and measured, letting each phrase land', -0.04, -0.10, ['sad', 'neutral'], ['happy'], pace=0.9, g=-0.5),
 'tender':   D('soft, tender and loving', 'soft, tender and gentle', -0.08, 0.06, avoid=['angry'], pace=0.93, g=-1.5),
 'excited':  D('excited and eager, words tumbling out', 'excited and quickening', 0.20, 0.12, ['happy', 'surprised'], ['sad'], pace=1.08, g=1.5, hot=True),
 'smug':     D('smug and self-satisfied, condescending', 'smug and knowing', 0.06, 0.04, ['happy'], pace=0.97),
 'disgust':  D('disgusted and contemptuous', 'with distaste and contempt', 0.12, -0.16, ['disgusted', 'angry'], ['happy'], g=0.5),
 'dazed':    D('dazed and groggy, slow and faraway', 'drifting and dreamlike, a little dazed', -0.08, -0.04, avoid=['angry'], pace=0.88, g=-1, live=False),
 'urgent':   D('urgent and alarmed, fast and pressing', 'urgent and tense, quickening', 0.24, -0.08, ['fearful', 'surprised'], pace=1.1, g=1.5, hot=True),
 'dreamy':   D('dreamy and entranced, floating', 'dreamlike, floating and hypnotic', -0.08, 0.06, avoid=['angry'], pace=0.9, g=-1),
 'nervous':  D('nervous and hesitant, uneasy', 'uneasy and apprehensive', 0.08, -0.08, ['fearful'], pace=1.02, g=-0.5),
 'bitter':   D('bitter and resentful', 'bitter, with sour irony', 0.08, -0.14, ['disgusted', 'angry', 'sad'], ['happy']),
 'curious':  D('curious and intrigued', 'curious and intrigued, leaning in', 0.05, 0.03),
 'firm':     D('firm, resolute and commanding', 'firm and resolute', 0.10, -0.04, g=1),
}
