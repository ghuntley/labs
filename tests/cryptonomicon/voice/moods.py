# Direction for every mood named in story/script/*.txt.
#   say   directions for a character's line (one is chosen per line)
#   tell  directions for narration
#   want  (arousal, valence) shift from the voice's usual level, used to choose between takes
#   pace  expected characters per second; gain is a level offset in dB
#   fx    an optional vocal event that sometimes opens the line
M = {}
def m(name, want, pace, gain, say, tell, fx=None, **kw):
    M[name] = dict(want=want, pace=pace, gain=gain, say=say.split('|'), tell=tell.split('|'), fx=fx, **kw)

m('story', (0, 0), 13.5, 0,
  'explaining with relish|telling it with quiet relish',
  'vivid, engaging storytelling with relish|captivating storyteller, drawing the listener in|lively, intrigued storytelling')
m('think', (-0.07, 0.03), 13, -.5,
  'thoughtful, thinking out loud|pensive, musing|absorbed, working it out aloud',
  'thoughtful and intrigued, working through an idea|reflective and curious, musing aloud|fascinated, explaining a clever idea')
m('curious', (0.02, 0.05), 14, 0,
  'curious, genuinely interested|intrigued, leaning in|curious and lively',
  'curious and intrigued|intrigued, drawing the listener in|inquisitive and lively')
m('wonder', (0, 0.1), 12.5, -.5,
  'wonderstruck, marveling|amazed, softly marveling',
  'filled with wonder, softly marveling|marveling with a sense of discovery')
m('awe', (0.03, 0.05), 12.5, 0,
  'in awe, barely believing it|breathless with awe|hushed and awestruck',
  'awestruck, with sweeping cinematic wonder|full of awe and grandeur|breathless with awe, hushed and amazed')
m('calm', (-0.1, 0), 13, -1,
  'calm and assured|unhurried, perfectly composed|serene and steady',
  'calm and unhurried|peaceful, gently flowing')
m('warm', (0, 0.09), 13.5, -.5,
  'warm and friendly|affectionate, genuine warmth|kindly, smiling',
  'warm and affectionate, smiling|fond and warmhearted')
m('tender', (-0.07, 0.03), 12, -2,
  'tenderly, softly|gentle and heartfelt|soft and intimate',
  'tender and gentle, full of feeling|soft and heartfelt')
m('relief', (-0.03, 0.07), 13, -.5,
  'relieved, breathing out|relieved and heartfelt',
  'relieved, the tension easing away|relieved and grateful', fx='sighs')
m('wry', (0, 0.05), 13.5, 0,
  'wry and dryly amused|ironic, dry|amused, deadpan with a smirk',
  'wry and amused, with a knowing smirk|ironic, dry and knowing|sardonic and amused, savoring the irony')
m('joke', (0.06, 0.11), 13.5, .5,
  'amused, joking playfully|playful, landing the punchline|mischievous, teasing with a grin',
  'amused and playful, with comic timing|mischievous, savoring the punchline with a grin|playful and jokey, laughing under the words', fx='chuckles')
m('joy', (0.14, 0.14), 14, 1,
  'overjoyed, beaming|joyful, bright and delighted|delighted, laughing',
  'joyful and uplifting, bright|celebratory and delighted', fx='laughs')
m('excited', (0.13, 0.08), 15, 1,
  'excited, bright and eager|excited, words tumbling out|thrilled and animated',
  'excited and quickening|animated and exhilarated')
m('surprise', (0.15, 0.03), 13.5, 1,
  'startled and astonished|incredulous, caught off guard|stunned surprise',
  'startled, a sudden turn|astonished and incredulous')
m('proud', (0.05, 0.04), 13, 1,
  'proud, chest out|proud, swelling with pride|triumphant and proud',
  'proud and stirring|triumphant and grand')
m('smug', (0.02, 0.03), 13, 0,
  'smug and self-satisfied|smug, with a little smile|condescending and pleased',
  'sly and self-satisfied|smug and amused')
m('sly', (-0.02, 0.03), 13, -1,
  'sly and conspiratorial|sly, hinting at more|secretive, knowing',
  'sly and conspiratorial|intriguing, hinting at hidden schemes|secretive and knowing')
m('firm', (0.02, -0.04), 13.5, 1,
  'firm and decisive|firmly, brooking no argument|direct and commanding',
  'firm and decisive|authoritative and crisp')
m('resolve', (0.03, 0), 13.5, .5,
  'determined, quiet and steely|resolute and unwavering|determined, meaning every word',
  'resolute and determined|stirring, full of resolve')
m('cold', (-0.06, -0.05), 12.5, 0,
  'icy and controlled|cold, with quiet menace|clipped and cold',
  'cold and chilling|ominous and icy')
m('flat', (-0.08, -0.03), 13.5, -.5,
  'flat and deadpan|completely flat, matter-of-fact',
  'flat and clinical', live=0)
m('tense', (0.06, -0.06), 14, 0,
  'tense and on edge|low and tense|tight with tension',
  'tense and suspenseful|taut with suspense, danger close by|hushed, ominous storyteller building suspense')
m('nervous', (0.06, -0.05), 14.5, -.5,
  'nervous and uneasy|anxious and hesitant|worried and fidgety',
  'uneasy and anxious|nervous and apprehensive')
m('urgent', (0.18, -0.02), 15.5, 1.5,
  'urgent and pressing|fast and urgent, no time to lose',
  'urgent and racing|urgent, fast and breathless')
m('shout', (0.22, -0.05), 14.5, 2.5,
  'shouting over the noise|shouting loudly|shouting urgently',
  'intense and explosive', loud=1)
m('angry', (0.15, -0.1), 14, 2,
  'angry and forceful|furious, snapping|indignant, heated',
  'angry and indignant|fierce and outraged', loud=1)
m('disgust', (0.04, -0.12), 13, 0,
  'disgusted|disgusted, with open distaste',
  'disdainful and disgusted')
m('bitter', (0.02, -0.1), 12.5, 0,
  'bitter and resentful|contemptuous, bitter',
  'bitter and cutting')
m('fear', (0.12, -0.12), 14, 1,
  'frightened, voice shaking|panicked and afraid|terrified',
  'alarmed and harrowing|dread-filled and frightened', loud=1)
m('grave', (-0.07, -0.04), 12, -.5,
  'grave and solemn|grave and low|solemn, heavy seriousness',
  'grave and solemn|somber and weighty|dark and foreboding')
m('weary', (-0.14, -0.04), 12.5, -1.5,
  'weary and worn out|tired, with a sigh in the voice|exhausted and resigned',
  'weary and world-worn|tired and heavyhearted', fx='sighs')
m('sad', (-0.14, -0.08), 12, -1.5,
  'sad and quiet|sad, heavy and quiet|sorrowful',
  'sad and mournful, slow|sorrowful and quiet')
m('grief', (-0.03, -0.1), 11.5, -1,
  'grief-stricken, voice breaking|heartbroken, close to tears|anguished with grief',
  'sorrowful and aching|grief-stricken, heavy with emotion')
m('whisper', (-0.03, 0), 13, -4,
  'whispering|hushed whisper|whispering urgently',
  'hushed, almost whispering', hush=1)

# What a good take of each mood should sound like to the listener (VoiceCLAP):
# a caption to match, and attributes expected to rise (or, with a leading -, fall).
HEAR = {
    'story': ('engaging storytelling narration', 'S_STRY S_NARR'),
    'think': ('thoughtful and contemplative, thinking aloud', 'Contemplation Concentration -AROU'),
    'curious': ('curious and intrigued', 'Interest'),
    'wonder': ('filled with wonder and amazement', 'Awe Astonishment_Surprise VALN'),
    'awe': ('awestruck, filled with awe', 'Awe S_DRAM'),
    'calm': ('calm, relaxed and composed', '-AROU -TENS Contentment'),
    'warm': ('warm, friendly and affectionate', 'Affection Contentment VALN'),
    'tender': ('tender, gentle and affectionate', 'Affection -ATCK -TENS'),
    'relief': ('relieved, breathing a sigh of relief', 'Relief VALN'),
    'wry': ('wry, dry and amused', 'Amusement Serious_vs._Humorous'),
    'joke': ('amused, joking and playful', 'Amusement Teasing Serious_vs._Humorous S_PLAY'),
    'joy': ('overjoyed, happy and delighted', 'Elation VALN VALS Hope_Enthusiasm_Optimism'),
    'excited': ('excited and enthusiastic', 'Hope_Enthusiasm_Optimism Elation AROU'),
    'surprise': ('surprised and astonished', 'Astonishment_Surprise'),
    'proud': ('proud and triumphant', 'Pride Triumph'),
    'smug': ('smug, self-satisfied and condescending', 'Pride Contempt'),
    'sly': ('sly, secretive and conspiratorial', 'Teasing Malevolence_Malice'),
    'firm': ('firm, authoritative and decisive', 'S_AUTH STNC'),
    'resolve': ('determined and resolute', 'STNC -Confident_vs._Hesitant'),
    'cold': ('cold, detached and menacing', 'Emotional_Numbness Malevolence_Malice -Affection'),
    'flat': ('flat, monotone and emotionless', 'Emotional_Numbness -Monotone_vs._Expressive'),
    'tense': ('tense and suspenseful', 'TENS Fear'),
    'nervous': ('nervous, anxious and uneasy', 'Fear Doubt Confident_vs._Hesitant'),
    'urgent': ('urgent, hurried and intense', 'AROU TENS ATCK'),
    'shout': ('shouting loudly', 'AROU ATCK S_RANT'),
    'angry': ('angry and furious', 'Anger Impatience_and_Irritability S_RANT'),
    'disgust': ('disgusted and disdainful', 'Disgust Contempt'),
    'bitter': ('bitter and resentful', 'Bitterness Contempt'),
    'fear': ('frightened, scared and panicked', 'Fear Distress'),
    'grave': ('grave, solemn and serious', '-Serious_vs._Humorous S_FORM -AROU'),
    'weary': ('weary, tired and exhausted', 'Fatigue_Exhaustion -AROU'),
    'sad': ('sad and sorrowful', 'Sadness Disappointment'),
    'grief': ('grief-stricken, heartbroken and tearful', 'Sadness Distress VULN'),
    'whisper': ('whispering softly', 'S_WHIS S_ASMR'),
}
