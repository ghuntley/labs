# How each delivery is performed and recognised.
#   say    the direction given to the actor when a line has none of its own (direction.txt)
#   push   a plainer, stronger direction for a retake that missed the feeling
#   want   what the listener expects: shifts from the speaker's resting voice, in spreads (see score.py)
#   db     final loudness offset; pace: relative speed; st: expected pitch shift in semitones
#   kind   hot = loud and intense, raw = bends identity and naturalness scores, mild = light colour, level = meant to be even
#   face   the expression the speaker wears in the game (MOODS in js/gfx/rig.js)

def R(say, push, want, db=0, pace=1.0, st=0, kind='', face=''):
    return dict(say=say, push=push, want=want, db=db, pace=pace, st=st, kind=kind, face=face)

D = {
    # storytelling
    'tell':     R('engaging storytelling, warm and natural', 'lively, engaging storytelling', 'expr.4 story.5 interest.3', kind='mild'),
    'casual':   R('casual and relaxed', 'easygoing, friendly and casual', 'conv.6 val.3', pace=1.04, kind='mild'),
    'intrigue': R('intrigued, leaning in with quiet suspense', 'mysterious and intrigued, building suspense', 'interest.8 surprise.4 dram.4', st=0.5),
    'curious':  R('curious, genuinely wondering', 'curious and inquisitive', 'interest.8 think.4 confus.3', st=1, kind='mild'),
    'realize':  R('sudden realization, dawning excitement', 'amazed realization, excited', 'surprise1 interest.6 aro.6 hope.4', db=0.5, st=2, face='wow'),
    'awe':      R('filled with awe and wonder', 'awestruck, full of wonder', 'awe1.2 surprise.6 val.4', pace=0.93, st=1, face='wow'),
    'hushed':   R('hushed and quiet, almost a whisper', 'softly, in a hushed near whisper', 'whis1.2 aro-.8 harsh-.6', db=-3, pace=0.92, kind='raw'),
    'grand':    R('grand, commanding proclamation', 'booming, majestic and commanding', 'dom1 auth1 dram.8 aro.6', db=1.5, pace=0.93, st=0.5, face='stern'),
    # light
    'warm':     R('warm and friendly', 'warm, affectionate and kind', 'val.8 cold-.8 affect.7 warm.5', db=-0.5, st=0.5, face='warm'),
    'fond':     R('fond and affectionate', 'deeply fond, with loving warmth', 'affect1 val.8 cold-.8 content.4', db=-0.5, pace=0.97, face='warm'),
    'bright':   R('bright and cheerful', 'very cheerful and upbeat', 'val1 hope.8 aro.6 elation.5', db=0.5, pace=1.05, st=2, face='happy'),
    'amused':   R('amused, with a smile in the voice', 'genuinely amused, almost laughing', 'amuse1.2 hum1 val.7', st=1.5, face='happy'),
    'joke':     R('joking playfully, landing the punchline', 'playful and funny, joking with a grin', 'hum1.3 amuse1 play.7 aro.4', db=0.5, pace=1.03, st=2, face='happy'),
    'tease':    R('playful teasing', 'teasing playfully with a smirk', 'tease1.2 hum.8 amuse.7 play.6', st=1.5, face='wry'),
    'wry':      R('wry, dry amusement', 'dry, ironic humor', 'hum.8 amuse.5 sour.3', st=0.5, face='wry'),
    'sly':      R('sly and knowing', 'sly, conspiratorial and pleased', 'tease.6 pride.6 amuse.5 hum.5', db=-0.5, face='wry'),
    'smug':     R('smug and self-satisfied', 'smug, arrogant confidence', 'pride1 contempt.6 dom.7 tease.4', db=0.5, pace=0.97, face='smug'),
    'proud':    R('proud and confident', 'beaming with pride', 'pride1.2 triumph.6 val.7 dom.5', db=1, st=1, face='happy'),
    'hope':     R('hopeful and sincere', 'hopeful, with quiet optimism', 'hope1 val.7 longing.4', pace=0.96, st=0.5, face='warm'),
    'relief':   R('relieved, letting out a breath', 'deeply relieved and grateful', 'relief1.2 val.7 content.4', db=-0.5, face='warm'),
    'eager':    R('with bright eager excitement', 'excited and enthusiastic', 'hope1 aro.9 elation.6 interest.5', db=1, pace=1.08, st=2.5, face='happy'),
    'joy':      R('overjoyed and excited', 'bursting with joy and excitement', 'elation1.3 val1.1 aro1.2 amuse.5', db=2, pace=1.06, st=4, kind='hot', face='joy'),
    'triumph':  R('triumphant and elated', 'triumphant, overjoyed victory', 'triumph1.3 elation1 aro1 val1', db=2, pace=1.02, st=3.5, kind='hot', face='joy'),
    'surprise': R('surprised and astonished', 'shocked, in utter disbelief', 'surprise1.4 aro.9', db=1.5, pace=1.03, st=3.5, face='wow'),
    # tender and low
    'tender':   R('tender and gentle', 'soft, tender and heartfelt', 'affect1 aro-.5 harsh-.7 detach-.7 cold-.6', db=-2, pace=0.92, st=-0.5, face='warm'),
    'shy':      R('shy and a little embarrassed', 'bashful, embarrassed and hesitant', 'embarr1 hes.7 vuln.5', db=-1.5, st=1, face='warm'),
    'wistful':  R('wistful and melancholy', 'wistful, nostalgic sadness', 'longing1 sad.7 think.5 aro-.5', db=-1.5, pace=0.93, st=-1, face='sad'),
    'weary':    R('weary and resigned', 'exhausted and weary', 'tired1.2 aro-.8 disapp.6 val-.5', db=-1, pace=0.94, st=-1.5, face='sad'),
    'sad':      R('quietly sad', 'with heavy, heartfelt sadness', 'sad1.3 val-1 aro-.6 detach-.6', db=-1.5, pace=0.92, st=-1.5, face='sad'),
    'grief':    R('grieving, with deep sorrow', 'heartbroken, overwhelmed with grief', 'sad1.6 distress.9 val-1.2 vuln1 detach-.8', db=-1.5, pace=0.88, kind='raw', face='grief'),
    'despair':  R('with heavy, deflated despair', 'hopeless and defeated', 'sad1.2 helpless1 disapp.8 val-1.1 aro-.6', db=-1, pace=0.92, st=-1.5, face='grief'),
    'solemn':   R('solemn and serious', 'grave and solemn', 'hum-.8 sad.5 aro-.3 dram.4', pace=0.94, st=-1, face='stern'),
    'grave':    R('grave and serious', 'grim, grave and weighty', 'hum-.9 val-.7 tens.5 dom.4', pace=0.95, st=-1, face='stern'),
    # edge
    'bitter':   R('bitter and resentful', 'bitter, resentful anger', 'bitter1.2 sour.7 val-.8 irrit.5', face='stern'),
    'disgust':  R('disgusted and contemptuous', 'with open disgust and contempt', 'disgust1.3 contempt.9 val-.9 harsh.5', db=0.5, face='sneer'),
    'sneer':    R('sneering, mocking contempt', 'mocking and scornful', 'contempt1.2 disgust.6 tease.6 dom.6', db=1, st=0.5, face='sneer'),
    'cold':     R('cold and detached', 'icy, cold and unfeeling', 'cold1 detach.8 val-.6 expr-.5', pace=0.96, st=-1, face='cold'),
    'stern':    R('stern and firm', 'stern, harsh and commanding', 'dom.9 auth.8 irrit.6 hum-.7 harsh.5', db=1, st=0.5, face='stern'),
    'menace':   R('low, cold menace', 'menacing and threatening', 'malice1.2 dom.8 cold.7 val-.8 harsh.4', db=0.5, pace=0.92, st=-0.5, face='sneer'),
    'angry':    R('angry and forceful', 'furious, raising the voice in anger', 'anger1.3 irrit.8 aro1 val-.8 harsh.8', db=2.5, pace=1.05, st=3.5, kind='hot', face='angry'),
    'protest':  R('indignant protest', 'outraged, protesting loudly', 'irrit1 anger.7 aro.8 val-.7', db=1.5, pace=1.05, st=3, kind='hot', face='angry'),
    'resolve':  R('firm and determined', 'fierce, unshakable determination', 'hes-.9 dom.8 focus.6 hum-.6 aro.4', db=1, st=0.5, face='stern'),
    'rally':    R('rousing, rallying cry', 'rousing battle cry, bold and inspiring', 'aro1.2 dom.8 triumph.7 hope.6 attack.6', db=2.5, pace=1.04, st=4, kind='hot', face='stern'),
    'shout':    R('shouting at full voice', 'yelling loudly and forcefully', 'aro1.6 attack1 dom.6 harsh.6', db=3.5, pace=1.05, st=6, kind='hot', face='angry'),
    # fear and tension
    'tense':    R('tense and on edge', 'tense, suspenseful and anxious', 'tens1 fear.5 hum-.6 val-.5 aro.4', pace=1.03, st=1, face='tense'),
    'dread':    R('with mounting dread', 'ominous, filled with dread', 'fear.9 tens.8 val-.9 hum-.8 dram.4', db=-0.5, pace=0.93, st=-0.5, face='tense'),
    'nervous':  R('nervous and anxious', 'very nervous and anxious', 'tens.8 fear.7 hes.8 doubt.5', db=-0.5, pace=1.05, st=1.5, face='tense'),
    'concern':  R('worried and concerned', 'deeply worried and caring', 'fear.5 affect.5 val-.6 tens.5 detach-.5', db=-0.5, face='tense'),
    'fear':     R('frightened', 'terrified and afraid', 'fear1.3 distress.8 tens.8 val-.8 dom-.6', db=1, pace=1.05, st=3, kind='raw', face='fear'),
    'shaken':   R('shaken and unsteady', 'badly shaken, voice trembling', 'fear.8 distress.8 vuln.8 hes.6 val-.7', db=-1, pace=0.96, st=1, kind='raw', face='fear'),
    'distress': R('distressed and upset', 'deeply distressed and upset', 'distress1.3 sad.8 val-.9 aro.7 vuln.7', db=0.5, pace=1.03, st=3, kind='raw', face='grief'),
    'plead':    R('pleading earnestly', 'pleading desperately', 'helpless1 distress.8 dom-.8 vuln.9', st=2.5, kind='raw', face='sad'),
    'dismay':   R('dismayed disbelief', 'appalled and dismayed', 'surprise.8 disapp.9 val-.8 distress.5', db=0.5, st=2, face='tense'),
    'panic':    R('panicked and desperate', 'in frantic, terrified panic', 'fear1.3 distress1.1 aro1.3 tens1 val-.8', db=2.5, pace=1.1, st=5, kind='hot', face='fear'),
    'alarm':    R('sudden alarm, sharp and fast', 'alarmed and urgent', 'aro1.1 surprise.8 fear.7 tens.8', db=2, pace=1.08, st=3.5, kind='hot', face='fear'),
    'urgent':   R('urgent and pressing', 'intense urgency, hurrying', 'aro1 tens.9 attack.5 hum-.6', db=1.5, pace=1.1, st=3, kind='hot', face='tense'),
    # level
    'deadpan':  R('flat deadpan', 'completely deadpan and unimpressed', 'expr-.8 aro-.4', pace=0.96, kind='level'),
    'flat':     R('flat, bored monotone', 'dull, emotionless monotone', 'expr-1 aro-.6 numb.5', db=-0.5, kind='level'),
    'sys':      R('calm, clear and polite', 'serene, polished announcement', 'aro-.3 harsh-.3', db=-0.5, kind='level'),
}
