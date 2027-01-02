# The singers. Each began as a voice designed from a written description with Qwen3-TTS VoiceDesign.
# SoulX-Singer then sang a short phrase in that voice, and that sung phrase became the reference.
# id: (description, centre of the comfortable range as a MIDI note, usual shift from the written melody)
SINGERS = {
    'alto': ("Female, around 35, clear warm mid-range voice.", 62, -12),
    'mezzo': ("Female, around 40, warm bright articulate mezzo voice.", 62, -12),
    'baritone': ("Male, around 55, warm velvety baritone.", 51, -24),
    'god': ("The voice of God: an ageless, deep resonant bass.", 51, -24),
}
# Hymns in a plainer or more plaintive mood suit the baritone.
LOW = set('almighty appreciate blinded childish completed despairing downfall efforts epicurus exiled fairness fishermen fog free furnishing hearsay keeping kept mightest nay permitted personal proponent purpose reasoning reliance restless science spokest struggles twins vengeance wisdom worship'.split())


def cast(scores):
    """Who sings the human part of each hymn. A woman's voice answers God, for contrast."""
    out, k = {}, 0
    for s in scores:
        god = any(q[6] for q in s['notes'])
        if s['name'] in LOW and not god: out[s['name']] = 'baritone'
        else: out[s['name']] = ('alto', 'mezzo')[k % 2]; k += 1
    return out

# The phrases sung to make each reference: word:semitones:beats, with + carrying a word over more notes.
# The first is sung from the spoken audition clip; that take then serves as reference for the second.
PHRASES = [
    ("come:0:1 and:2:0.5 sing:4:1.5 with:5:0.5 me:7:2 _::0.5 the:4:0.5 light:5+7:1+1 is:9:0.5 shining:7+5:1+1 over:4+2:1+1 all:0:2.5", .4),
    ("oh:0:1 sing:-3:0.5 a:-1:0.5 new:0:1 song:4:1.5 _::0.5 let:2:0.5 the:0:0.5 morning:2+4:1+1 rise:7+5:1.5+1 and:4:0.5 fill:5:1 our:4:0.5 hearts:2:1 with:0:0.5 joy:-1+0:1+2", .42),
]
BASE = {'alto': 60, 'mezzo': 61, 'baritone': 50, 'god': 49}
