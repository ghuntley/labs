# How each `{mood}` in the script is performed. The script holds the direction written for each line;
# this table supplies a fallback direction, the feeling a good take should land on, and the mix level.

# mood: (fallback direction, arousal shift, valence shift, emotion classes, mix gain dB)
MOODS = {
    'title':    ('clear, measured audiobook chapter announcement', 0.0, 0.0, [], 0),
    'tell':     ('engaging, natural storytelling', 0.02, 0.0, [], 0),
    'calm':     ('calm, steady and reassuring', -0.05, 0.04, [], -0.5),
    'firm':     ('firm, confident and decisive', 0.08, -0.02, [], 0.5),
    'ask':      ('an intriguing question put to the listener', 0.04, 0.0, [], 0),
    'no':       ('gently correcting, offering a hint', 0.0, 0.0, [], 0),
    'curious':  ('curious and intrigued', 0.05, 0.03, [], 0),
    'wry':      ('wry and dryly amused', 0.04, 0.08, [], 0),
    'joke':     ('joking and playful, clearly amused', 0.10, 0.14, ['happy'], 0),
    'proud':    ('proud and self-assured', 0.08, 0.10, ['happy'], 0.5),
    'joy':      ('overjoyed and delighted', 0.18, 0.18, ['happy'], 1),
    'eager':    ('eager and enthusiastic', 0.14, 0.12, ['happy'], 0.5),
    'warm':     ('warm, kind and affectionate', -0.03, 0.12, [], -0.5),
    'awe':      ('awestruck and reverent', 0.06, 0.08, [], 0),
    'wonder':   ('filled with quiet wonder', 0.03, 0.08, [], 0),
    'surprise': ('genuinely surprised and astonished', 0.16, 0.02, ['surprised'], 0.5),
    'tense':    ('tense and on edge', 0.12, -0.10, [], 0.5),
    'urgent':   ('urgent and pressing, no time to lose', 0.20, -0.12, [], 1),
    'nervous':  ('nervous and uneasy', 0.06, -0.12, ['fearful'], -0.5),
    'alarm':    ('shouting in alarm', 0.28, -0.14, ['fearful', 'surprised', 'angry'], 1.5),
    'fear':     ('frightened and shaken', 0.18, -0.18, ['fearful'], 0.5),
    'grave':    ('grave, solemn and weighty', -0.02, -0.10, [], 0),
    'dread':    ('ominous, low and foreboding', -0.02, -0.14, [], 0),
    'cold':     ('cold, hard and quietly menacing', 0.0, -0.12, [], 0),
    'sad':      ('deeply sad and sorrowful', -0.10, -0.18, ['sad'], -1),
    'wistful':  ('wistful and reflective', -0.07, -0.08, ['sad'], -0.5),
    'weary':    ('weary and exhausted', -0.10, -0.10, ['sad'], -1),
    'hush':     ('hushed and soft', -0.12, 0.0, [], -2.5),
    'stern':    ('stern and uncompromising', 0.12, -0.12, ['angry'], 0.5),
    'angry':    ('angry and indignant', 0.26, -0.18, ['angry'], 1.5),
    'scorn':    ('scornful and dismissive', 0.10, -0.12, ['disgusted', 'angry'], 0),
    'flat':     ('flat, even and matter-of-fact', -0.04, 0.0, [], 0),
}
HOT = {'alarm', 'angry', 'fear', 'joy', 'urgent'}
STRONG = HOT | {'joke', 'surprise', 'sad', 'stern', 'eager'}
AVOID = {'joke': ['sad', 'angry'], 'joy': ['sad', 'angry'], 'eager': ['sad'], 'sad': ['happy', 'angry'], 'angry': ['happy'],
         'dread': ['happy'], 'grave': ['happy'], 'fear': ['happy'], 'wistful': ['angry']}
