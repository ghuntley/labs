# How each directed mood is performed by Fish Audio Drama 3.
#
# say    directions for a character, from understated to full force
# tell   directions for the narrator, understated then full
# feel   expected shift from the speaker's resting delivery, in spreads of each axis in judge.py
# pace   speaking speed relative to the speaker's own
# db     loudness offset applied when mastering
# st     expected pitch shift in semitones
# also   another wording for a character and for the narrator, used on retakes
import re

def M(say, tell, feel, *a):
    also = a[-1]; pace, db, st = list(a[:-1]) + [1.0, 0.0, 0.0][len(a) - 1:]
    return {'say': say.split(' | '), 'tell': tell.split(' | '), 'also': also.split(' | '),
            'feel': {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', feel)}, 'pace': pace, 'db': db, 'st': st}

MOODS = {
    # storytelling
    'tell':     M('casually, matter-of-fact | natural and conversational | animated, telling a story',
                  'calm, engaging storytelling | engaging, warm storytelling', '', 1.0,
                  'relaxed and conversational | vivid, engaging storytelling'),
    'explain':  M('explaining plainly | explaining clearly, with interest | explaining eagerly',
                  'clear, informative narration | engaging, informative storytelling', 'focus.6 interest.6', 1.02,
                  'explaining, matter-of-fact | lucid, engaging narration'),
    'think':    M('musing quietly | thoughtful, working it out aloud | deeply absorbed in thought',
                  'thoughtful, measured narration | reflective, weighing the problem', 'think1 focus.5 aro-.4', 0.94, -0.5, -0.5,
                  'thoughtful and contemplative | pensive, thoughtful narration'),
    'curious':  M('mildly curious | curious and intrigued | fascinated, eager to know',
                  'intriguing narration | curious, intrigued storytelling', 'interest1 surprise.6 doubt.5 confus.4', 1.0, 0, 1.5,
                  'genuinely curious | intrigued, engaging narration'),
    'focus':    M('quietly focused | focused and businesslike | intensely focused, clipped',
                  'brisk, purposeful narration | focused, purposeful narration', 'focus1 hum-.5 auth.4', 1.03,
                  'concentrating, crisp and precise | crisp, purposeful storytelling'),
    'flat':     M('flat, emotionless monotone | flat, emotionless monotone | flat, emotionless monotone',
                  'flat, detached narration | flat, detached narration', 'expr-1.5 numb1 aro-.6', 0.97, -1, -1,
                  'toneless and detached | detached, toneless narration'),

    # bright
    'warm':     M('warm and easygoing | warm and friendly | warmly affectionate',
                  'gently warm narration | warm, fond storytelling', 'val1 warm1 disapp-.5', 0.98, 0, 0,
                  'kind and warm, smiling | fond, affectionate narration'),
    'joke':     M('lightly amused | joking playfully, with a grin | joking, laughing through the words',
                  'lightly amused narration | amused, playful storytelling', 'hum1.5 tease.7 val.8 sad-.7', 1.03, 0.5, 2,
                  'playful and teasing, amused | humorous, lighthearted narration'),
    'wry':      M('dryly, with a hint of amusement | dry, wry humor | sarcastic and deadpan',
                  'dry, understated narration | wry, amused narration', 'hum1 tease.6', 0.96, 0, 0,
                  'wry and sardonic, amused | humorous, amused narration'),
    'smug':     M('quietly pleased with yourself | smug and self-satisfied | gloating and smug',
                  'sly, knowing narration | sly, conspiratorial storytelling', 'pride.9 tease.7 hum.6 val.5 hes-.6', 0.97, 0.5, 1.5,
                  'cocky and teasing, pleased with yourself | sly, amused narration'),
    'proud':    M('pleased and satisfied | proud and confident | triumphant, beaming with pride',
                  'quietly admiring narration | proud, admiring narration', 'pride1.2 val1 hope.6 dom.4', 1.0, 1, 2,
                  'proud and delighted | stirring, proud narration'),
    'joy':      M('cheerful and glad | joyful and delighted | joyful and triumphant',
                  'happy, bright storytelling | joyful, uplifting narration', 'elation1.3 val1.3 pride.6 aro.9', 1.05, 1.5, 5,
                  'happy and delighted | bright, celebratory narration'),
    'excited':  M('eager and enthusiastic | with bright eager excitement | thrilled and excited',
                  'eager, lively narration | excited, lively storytelling', 'aro1.3 elation1.1 val.8 tempo.7', 1.1, 1.5, 6,
                  'excited and enthusiastic | lively, thrilling narration'),
    'relief':   M('mildly relieved | with deep relief | deeply relieved and grateful',
                  'easing, relieved narration | relieved narration', 'relief1.2 val.9 content.5 bitter-.5', 0.95, -0.5, 0.5,
                  'relieved, letting out a breath | narration easing with relief'),
    'hope':     M('cautiously hopeful | hopeful and optimistic | hopeful and inspired, deeply moved',
                  'gently hopeful narration | hopeful, warm storytelling', 'hope1 val1 aro.2', 0.98, 0, 1,
                  'optimistic and encouraged | optimistic, uplifting narration'),
    'awe':      M('quietly impressed | filled with awe and wonder | deeply awestruck, full of wonder',
                  'wondering narration | awestruck, wondrous narration', 'awe1.3 interest.8 val.6 surprise.5', 0.91, -0.5, 1,
                  'amazed and reverent | narration filled with wonder'),
    'surprise': M('mildly surprised | surprised and astonished | utterly astonished',
                  'surprised narration | astonished, dramatic narration', 'surprise1.4 aro1', 1.03, 1, 5,
                  'amazed, caught off guard | startling, vivid narration'),

    # tender and low
    'sincere':  M('earnest and plain | sincere and heartfelt | deeply sincere, from the heart',
                  'earnest narration | sincere, heartfelt narration', 'vuln.5 hum-.9 warm.8 soft.5', 0.94, 0, -0.5,
                  'earnest and heartfelt | earnest, moving narration'),
    'tender':   M('gently | tender and gentle | deeply tender, moved',
                  'gentle, tender narration | tender, moving narration', 'affect1 soft.9 vuln.8 aro-.6', 0.91, -1.5, -0.5,
                  'soft and affectionate | soft, tender storytelling'),
    'sad':      M('wistful and a little sad | sad, heavy-hearted | deeply sorrowful, voice heavy with sadness',
                  'wistful, subdued narration | sorrowful, melancholy narration', 'sad1.4 val-1 aro-.8 hum-.6', 0.9, -1.5, -1.5,
                  'sad and downcast | sad, subdued storytelling'),
    'grief':    M('grieving quietly | heartbroken, grieving | devastated and heartbroken',
                  'mournful narration | mournful, grieving narration', 'sad1.5 vuln1.2 distress1 val-1', 0.87, -1.5, 1,
                  'sorrowful and grieving | desolate, mournful narration'),
    'weary':    M('a little tired | weary and exhausted | utterly drained and exhausted',
                  'tired, unhurried narration | weary, heavy narration', 'tired1.3 aro-1 sad.6 val-.5', 0.92, -1, -1.5,
                  'tired and worn out | tired, heavy storytelling'),
    'grim':     M('serious and sober | grim and grave | bleak and grim',
                  'serious, sober narration | grim, grave narration', 'val-.9 hum-1 aro-.4 think.5', 0.93, 0, -1,
                  'solemn and grave | solemn, weighty narration'),
    'dread':    M('uneasy, sensing trouble | with quiet dread | filled with dread',
                  'uneasy, foreboding narration | ominous, foreboding narration', 'fear1 hum-1 val-.8 bitter.5', 0.92, -0.5, -0.5,
                  'dreading what comes next | ominous, suspenseful storytelling'),

    # pressure
    'tense':    M('slightly tense | tense and on edge | extremely tense, strained',
                  'tense narration | tense, suspenseful narration', 'tens1 fear.7 distress.7 val-.6 hum-.7', 1.05, 0.5, 2,
                  'tense and anxious | gripping, suspenseful storytelling'),
    'urgent':   M('pressing, insistent | urgent and pressing | intensely urgent',
                  'brisk, pressing narration | urgent, gripping narration', 'aro1.3 tempo1.1 tens.8', 1.12, 1.5, 6,
                  'urgent and insistent | driving, urgent narration'),
    'panic':    M('frightened, trying to stay calm | panicked and frightened | panicked and alarmed',
                  'alarmed narration | alarmed, gripping narration', 'fear1.3 distress1.2 aro1.4 tens1', 1.12, 2, 6,
                  'frightened and alarmed | fearful, tense narration'),
    'nervous':  M('a little uneasy | nervous and anxious | very nervous, voice shaking',
                  'uneasy narration | anxious, uneasy narration', 'hes1 doubt.8 fear.7 helpless.7 val-.5', 1.04, -0.5, 2.5,
                  'worried and uneasy | worried, uneasy storytelling'),
    'shock':    M('taken aback | shocked and stunned | utterly shocked, horrified',
                  'startled narration | shocking, dramatic narration', 'surprise1.3 aro.8 val-.5 distress.7', 0.98, 1, 5,
                  'stunned disbelief | startling, dramatic narration'),
    'pain':     M('wincing slightly | wincing, hurt and weary | hurt, gritting your teeth',
                  'strained narration | strained, pained narration', 'pain1.4 distress1 breath.8 val-.8', 0.93, 0, 1.5,
                  'strained, in pain | pained, heavy narration'),
    'plead':    M('appealing earnestly | pleading, imploring | pleading urgently',
                  'imploring narration | imploring, emotional narration', 'helpless1.2 distress.9 vuln1 dom-.8', 1.02, 0, 4,
                  'imploring earnestly | earnest, imploring narration'),

    # edge
    'angry':    M('angry, holding it in | angry and indignant | angry and heated',
                  'indignant narration | angry, forceful narration', 'anger1.5 irrit1 aro1.1 val-.8 soft-.8', 1.05, 2, 6,
                  'angry and resentful | intense, hard-edged narration'),
    'annoyed':  M('mildly irritated | annoyed and exasperated | thoroughly exasperated',
                  'mildly exasperated narration | exasperated, impatient narration', 'irrit1.4 anger.7 aro.5 soft-.5', 1.04, 0.5, 4,
                  'irritated and impatient | irritated, wry narration'),
    'disgust':  M('distasteful, wrinkling your nose | disgusted and revolted | utterly disgusted',
                  'squeamish narration | disgusted narration', 'disgust1.5 val-.7', 0.96, 0.5, 1,
                  'grossed out, disgusted | distasteful narration'),
    'firm':     M('firm but even | firm and decisive | commanding, brooking no argument',
                  'firm narration | firm, decisive narration', 'dom1.1 auth1 hes-.8', 1.0, 1, 1,
                  'assertive and assured | assured, authoritative narration'),
    'resolve':  M('quietly determined | determined and resolute | fiercely determined',
                  'determined narration | resolute, determined narration', 'auth.9 dom.8 pride.8 hes-.8', 0.98, 1, 1.5,
                  'steadfast determination | steadfast, stirring narration'),
    'cold':     M('cool and reserved | cold and cutting | icy and merciless',
                  'cool, detached narration | cold, stark narration', 'expr-.6 val-.8 warm-.7 vuln-.6 auth.4', 0.94, 0, -1,
                  'cold and dismissive | stark, chilly narration'),

    # unsure
    'doubt':    M('slightly doubtful | skeptical and doubtful | deeply skeptical, incredulous',
                  'doubtful narration | skeptical narration', 'doubt1.3 confus.8 dom-.4', 0.96, 0, 0.5,
                  'unconvinced, skeptical | doubtful, questioning narration'),
    'sheepish': M('a little sheepish | sheepish and embarrassed | mortified, apologetic',
                  'sheepish, amused narration | sheepish, rueful narration', 'embarr1.3 hes.8 dom-.7', 1.0, -1, 0.5,
                  'embarrassed and awkward | rueful, amused narration'),
}

# How much of the direction to follow in moods the model tends to overplay.
# The remainder is blended toward the same words spoken without direction.
TEMPER = {'angry': .55, 'excited': .55, 'urgent': .6, 'panic': .6, 'joy': .65, 'annoyed': .75, 'shock': .7, 'grief': .8,
          'surprise': .75, 'plead': .8, 'pain': .8, 'disgust': .85}
TEMPER_NARR = {'angry': .5, 'excited': .5, 'urgent': .5, 'panic': .5, 'joy': .55, 'annoyed': .55, 'shock': .7, 'surprise': .7,
               'pain': .75, 'disgust': .8}
# Delivery that bends identity and naturalness scores.
RAW = {'angry', 'panic', 'urgent', 'joy', 'excited', 'shock', 'pain', 'grief', 'plead', 'disgust'}
# Everyday delivery, where a character's habitual manner shows through.
PLAIN = {'tell', 'explain', 'think', 'curious', 'focus', 'firm', 'doubt', 'wry', 'warm'}
# Moods worth a second take when the first one misses.
STRONG = RAW | {'joke', 'wry', 'sad', 'surprise', 'proud', 'smug', 'annoyed', 'awe', 'relief', 'tender', 'nervous', 'dread', 'tense', 'sheepish', 'cold', 'sincere', 'weary'}
# Moods in which a sigh, laugh or breath before the words belongs to the performance.
BREATHY = {'joke', 'wry', 'smug', 'relief', 'weary', 'annoyed', 'grief', 'sad', 'pain', 'joy', 'disgust', 'sheepish', 'panic'}
# Hand-directed lines in these moods get two takes up front.
PEAK = RAW | {'joke', 'sad', 'surprise', 'smug', 'annoyed', 'awe', 'relief', 'tender', 'proud'}
# A plain cue added to a hand-written direction when the first take of it fell flat.
CUE = {'explain': 'explaining with interest', 'think': 'thoughtful', 'curious': 'curious', 'focus': 'focused', 'warm': 'warmly',
       'joke': 'joking playfully', 'wry': 'wryly amused', 'smug': 'smugly pleased', 'proud': 'proud', 'joy': 'joyful', 'excited': 'excited',
       'relief': 'deeply relieved', 'hope': 'hopeful', 'awe': 'awestruck', 'surprise': 'surprised', 'sincere': 'heartfelt', 'tender': 'tender',
       'sad': 'sad', 'grief': 'grieving', 'weary': 'exhausted', 'grim': 'grim', 'dread': 'dreading', 'tense': 'tense', 'urgent': 'urgent',
       'panic': 'panicked', 'nervous': 'nervous', 'shock': 'shocked', 'pain': 'in pain', 'plead': 'pleading', 'angry': 'angry',
       'annoyed': 'exasperated', 'disgust': 'disgusted', 'firm': 'firmly', 'resolve': 'determined', 'cold': 'cold',
       'doubt': 'skeptical', 'sheepish': 'embarrassed'}
