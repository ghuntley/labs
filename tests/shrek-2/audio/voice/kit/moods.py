# How each directed mood is performed by Fish Audio Drama 3.
#
# say    directions for a character, from understated to full force
# tell   directions for the narrator, understated then full
# feel   expected shift from the speaker's resting delivery, in spreads of each axis in judge.py
# pace   speaking speed relative to the speaker's own
# db     loudness offset applied when mastering
# st     expected pitch shift in semitones
import re

def M(say, tell, feel, pace=1.0, db=0.0, st=0.0):
    return {'say': say.split(' | '), 'tell': tell.split(' | '),
            'feel': {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', feel)}, 'pace': pace, 'db': db, 'st': st}

MOODS = {
    # storytelling
    'tell':     M('casually, matter-of-fact | natural and conversational | animated, telling a story',
                  'calm, engaging storytelling | engaging, warm storytelling', '', 1.0),
    'explain':  M('explaining plainly | explaining clearly, with interest | explaining eagerly',
                  'clear, informative narration | engaging, informative storytelling', 'focus.6 interest.6', 1.02),
    'think':    M('musing quietly | thoughtful, working it out aloud | deeply absorbed in thought',
                  'thoughtful, measured narration | reflective, weighing the problem', 'think1 focus.5 aro-.4', 0.94, -0.5, -0.5),
    'curious':  M('mildly curious | curious and intrigued | fascinated, eager to know',
                  'intriguing narration | curious, intrigued storytelling', 'interest1.3 surprise.4 awe.4', 1.0, 0, 1),
    'focus':    M('quietly focused | focused and businesslike | intensely focused, clipped',
                  'brisk, purposeful narration | focused, purposeful narration', 'focus1 hum-.5 auth.4', 1.03),
    'flat':     M('flat, emotionless monotone | flat, emotionless monotone | flat, emotionless monotone',
                  'flat, detached narration | flat, detached narration', 'expr-1.5 numb1 aro-.6', 0.97, -1, -1),

    # bright
    'warm':     M('warm and easygoing | warm and friendly | warmly affectionate',
                  'gently warm narration | warm, fond storytelling', 'val1 warm1 disapp-.5', 0.98, 0, 0.5),
    'joke':     M('lightly amused | joking playfully, with a grin | joking, laughing through the words',
                  'lightly amused narration | amused, playful storytelling', 'hum1.5 tease.7 val.8 sad-.7', 1.03, 0.5, 1.5),
    'wry':      M('dryly, with a hint of amusement | dry, wry humor | sarcastic and deadpan',
                  'dry, understated narration | wry, amused narration', 'hum1 tease.6', 0.96, 0, 0),
    'smug':     M('quietly pleased with yourself | smug and self-satisfied | gloating and smug',
                  'sly, knowing narration | sly, conspiratorial storytelling', 'pride1 tease.8 dom.7 hes-.6', 0.97, 0.5, 0.5),
    'proud':    M('quietly satisfied | proud and confident | triumphant, beaming with pride',
                  'quietly admiring narration | proud, admiring narration', 'pride1.3 val.8 dom.6 aro.4', 1.0, 1, 1.5),
    'joy':      M('happy and delighted | joyful and delighted | joyful and triumphant',
                  'happy, bright storytelling | joyful, uplifting narration', 'elation1.3 val1.3 hum.8 aro.9', 1.05, 1.5, 3.5),
    'excited':  M('eager and enthusiastic | with bright eager excitement | thrilled and excited',
                  'eager, lively narration | excited, lively storytelling', 'aro1.3 elation1.1 val.8 tempo.7', 1.1, 1.5, 3.5),
    'relief':   M('mildly relieved | with deep relief | deeply relieved and grateful',
                  'easing, relieved narration | relieved narration', 'relief1.2 val.9 elation.5 bitter-.5', 0.95, -0.5, 0),
    'hope':     M('cautiously hopeful | hopeful and optimistic | hopeful and inspired, deeply moved',
                  'gently hopeful narration | hopeful, warm storytelling', 'hope1 val1 aro.2', 0.98, 0, 1),
    'awe':      M('quietly impressed | filled with awe and wonder | deeply awestruck, full of wonder',
                  'wondering narration | awestruck, wondrous narration', 'awe1.3 interest.8 val.6 surprise.5', 0.91, -0.5, 1),
    'surprise': M('mildly surprised | surprised and astonished | utterly astonished',
                  'surprised narration | astonished, dramatic narration', 'surprise1.4 aro1', 1.03, 1, 3),

    # tender and low
    'sincere':  M('earnest and plain | sincere and heartfelt | deeply sincere, from the heart',
                  'earnest narration | sincere, heartfelt narration', 'vuln.7 hum-.9 warm.6', 0.94, 0, -0.5),
    'tender':   M('gently | tender and gentle | deeply tender, moved',
                  'gentle, tender narration | tender, moving narration', 'affect1 soft.9 vuln.8 aro-.6', 0.91, -1.5, -0.5),
    'sad':      M('wistful and a little sad | sad, heavy-hearted | deeply sorrowful, voice heavy with sadness',
                  'wistful, subdued narration | sorrowful, melancholy narration', 'sad1.4 val-1 aro-.8 hum-.6', 0.9, -1.5, -1),
    'grief':    M('grieving, holding it together | heartbroken, voice breaking with grief | devastated and heartbroken',
                  'mournful narration | mournful, grieving narration', 'sad1.5 vuln1.2 distress1 val-1', 0.87, -1.5, 0),
    'weary':    M('a little tired | weary and exhausted | utterly drained and exhausted',
                  'tired, unhurried narration | weary, heavy narration', 'tired1.3 aro-1 sad.6 val-.5', 0.92, -1, -1.5),
    'grim':     M('serious and sober | grim and grave | bleak and grim',
                  'serious, sober narration | grim, grave narration', 'val-.9 hum-1 aro-.4 think.5', 0.93, 0, -1),
    'dread':    M('uneasy, sensing trouble | with quiet dread | filled with dread',
                  'uneasy, foreboding narration | ominous, foreboding narration', 'fear1 hum-1 val-.8 bitter.5', 0.92, -0.5, -0.5),

    # pressure
    'tense':    M('slightly tense | tense and on edge | extremely tense, strained',
                  'tense narration | tense, suspenseful narration', 'tens1 fear.9 distress.7 hum-.7', 1.05, 0.5, 1.5),
    'urgent':   M('pressing, insistent | urgent and pressing | intensely urgent',
                  'brisk, pressing narration | urgent, gripping narration', 'aro1.3 tempo1.1 tens.8', 1.12, 1.5, 3),
    'panic':    M('frightened, trying to stay calm | panicked and frightened | panicked and alarmed',
                  'alarmed narration | alarmed, gripping narration', 'fear1.3 distress1.2 aro1.4 tens1', 1.12, 2, 5),
    'nervous':  M('a little uneasy | nervous and anxious | very nervous, voice shaking',
                  'uneasy narration | anxious, uneasy narration', 'hes1 doubt.8 fear.7 helpless.7 val-.5', 1.04, -0.5, 1.5),
    'shock':    M('taken aback | shocked and stunned | shocked and alarmed',
                  'startled narration | shocking, dramatic narration', 'surprise1.3 aro1.1 val-.6 distress.6', 0.98, 1, 3),
    'pain':     M('wincing slightly | wincing, hurt and weary | hurt, gritting your teeth',
                  'strained narration | strained, pained narration', 'pain1.4 distress1 breath.8 val-.8', 0.93, 0, 2),
    'plead':    M('appealing earnestly | pleading, imploring | pleading urgently',
                  'imploring narration | imploring, emotional narration', 'helpless1.2 distress.9 vuln1 dom-.8', 1.02, 0, 2.5),

    # edge
    'angry':    M('angry, holding it in | angry and indignant | angry and heated',
                  'indignant narration | angry, forceful narration', 'anger1.5 irrit1 aro1.1 val-.8 soft-.8', 1.05, 2, 3.5),
    'annoyed':  M('mildly irritated | annoyed and exasperated | thoroughly exasperated',
                  'mildly exasperated narration | exasperated, impatient narration', 'irrit1.4 anger.7 aro.5 soft-.5', 1.04, 0.5, 1),
    'disgust':  M('distasteful, wrinkling your nose | disgusted and revolted | utterly disgusted',
                  'squeamish narration | disgusted narration', 'disgust1.5 val-.7', 0.96, 0.5, 0.5),
    'firm':     M('firm but even | firm and decisive | commanding, brooking no argument',
                  'firm narration | firm, decisive narration', 'dom1.1 auth1 hes-.8', 1.0, 1, 0.5),
    'resolve':  M('quietly determined | determined and resolute | fiercely determined',
                  'determined narration | resolute, determined narration', 'auth.9 dom.8 pride.8 hes-.8', 0.98, 1, 0.5),
    'cold':     M('cool and reserved | cold and cutting | icy and merciless',
                  'cool, detached narration | cold, stark narration', 'expr-1 val-.7 vuln-.8 aro-.5 dom.4', 0.94, 0, -1),

    # unsure
    'doubt':    M('slightly doubtful | skeptical and doubtful | deeply skeptical, incredulous',
                  'doubtful narration | skeptical narration', 'doubt1.3 confus.8', 0.96, 0, 0.5),
    'sheepish': M('a little sheepish | sheepish and embarrassed | mortified, apologetic',
                  'sheepish, amused narration | sheepish, rueful narration', 'embarr1.3 hes.8 dom-.7', 1.0, -1, 0.5),
    # comedy
    'deadpan':  M('dry and understated | deadpan, perfectly straight-faced | utterly deadpan, bone dry',
                  'dry, deadpan narration | bone-dry deadpan narration', 'expr-.6 hum.4 aro-.3', 0.96, 0, -0.5),
    'sarcastic': M('lightly sarcastic | sarcastic and mocking | dripping with sarcasm',
                  'lightly ironic narration | ironic, sardonic narration', 'tease1.2 contempt.7 irrit.6', 1.0, 0.5, 0.5),
    'indignant': M('mildly offended | indignant and outraged | spluttering with outrage',
                  'indignant narration | outraged, indignant narration', 'anger1 irrit1 surprise.7 aro1', 1.06, 1.5, 3),
    'baffled':  M('mildly puzzled | baffled and confused | utterly bewildered',
                  'puzzled narration | bewildered narration', 'confus1.4 doubt.7 surprise.4', 0.97, 0, 1.5),
    'gloom':    M('glum and flat | gloomy, morose and hopeless | funereal, bottomless gloom',
                  'gloomy narration | bleak, gloomy narration', 'sad1.1 tired1 disapp.8 aro-.8', 0.9, -0.5, -1.5),
    'manic':    M('giddy and excitable | manic, giddy excitement | wildly manic and over the top',
                  'giddy, lively narration | wildly exuberant narration', 'aro1.4 elation1.2 hum.8 expr1', 1.1, 1.5, 4),
    'pompous':  M('self-important | pompous and grandiose | thunderously grandiose and pompous',
                  'mock-grand narration | grand, mock-epic narration', 'pride1.2 auth1 dom.8', 0.95, 1, 0),
    'sly':      M('sly and knowing | sly and conspiratorial | scheming, wickedly sly',
                  'knowing narration | sly, conspiratorial storytelling', 'tease1 hum.6 contempt.4', 0.97, -0.5, 0),
    'menace':   M('quietly threatening | menacing and sinister | cold, menacing threat',
                  'ominous narration | dark, menacing narration', 'dom1 contempt.7 val-.8 soft-.6', 0.93, 0.5, -1.5),
    'scorn':    M('dismissive | scornful and condescending | withering contempt',
                  'dismissive narration | scornful, disdainful narration', 'contempt1.5 disgust.6 dom.6', 0.98, 0.5, 0),
    'flustered': M('slightly flustered | flustered and stammering | hopelessly flustered',
                  'flustered narration | flustered, hurried narration', 'hes1.1 embarr1 dflu.8 aro.6', 1.08, 0, 2),
    'hysterical': M('on the edge of hysteria | frantic and flustered | frantic, comic exasperation',
                  'frantic narration | frantic, chaotic narration', 'distress1.2 aro1.5 fear1 tempo.8', 1.12, 2, 5),
    'breezy':   M('casual and offhand | breezy and nonchalant | airily nonchalant, utterly unbothered',
                  'breezy, light narration | breezy, cheerful storytelling', 'content.8 val.7 tens-.6 hum.5', 1.03, 0, 0.5),
    'cheery':   M('cheerful | bright and relentlessly cheerful | gushing, over-the-top cheer',
                  'cheerful narration | bright, cheerful storytelling', 'elation1.3 val1.2 aro.8 hum.6', 1.07, 1, 3),
    'polite':   M('polite | courteous and polite | exquisitely, excessively polite',
                  'courteous narration | gracious, courteous narration', 'warm.6 soft.5 content.4', 0.98, 0, 0.5),
    'epic':     M('stately and grand | grand, epic and majestic | thunderous, epic proclamation',
                  'grand, sweeping narration | majestic, epic narration', 'awe1 auth1 pride.8 aro.6', 0.93, 1.5, 0.5),
    'whisper':  M('hushed | hushed, low and confidential | a tense, urgent whisper',
                  'hushed narration | hushed, secretive narration', 'hush1.5 aro-.3 breath.6', 1.0, -4, 0),
    'bluff':    M('improvising confidently | bluffing with forced confidence | bluffing wildly, making it up as you go',
                  'mock-confident narration | mock-confident narration', 'hes.6 dflu.6 pride.5', 1.04, 0.5, 1),
    # fairy-tale comedy
    'calm':     M('calm and easy | calm, steady and reassuring | serene and unshakably calm',
                  'calm, gentle narration | serene, peaceful narration', 'aro-.8 tens-.8 content.8', 0.96, -0.5, -0.5),
    'flirt':    M('playfully charming | flirtatious and charming, smooth | smooth, velvety and flirtatious',
                  'playful, charming narration | charming, playful storytelling', 'tease1 affect.7 hum.6 val.6', 0.96, -0.5, 0),
    'triumph':  M('pleased and victorious | triumphant and proud | exultant, triumphant and ringing',
                  'proud narration | triumphant, stirring narration', 'pride1.4 elation.9 aro1 val.8', 1.0, 1.5, 3),
    'sing':     M('sing-song, half singing | singing melodically, in a musical show tune | belting out a big musical number, singing',
                  'lilting, sing-song narration | lilting, musical storytelling', 'expr1.2 elation.7 hum.5 aro.6', 0.85, 1, 4),
    'fury':     M('furious, barely contained | furious and outraged | furious, roaring with rage',
                  'angry, forceful narration | furious, thundering narration', 'anger1.7 irrit.8 aro1.4 val-.9 soft-1', 1.05, 2.5, 4.5),
    'shout':    M('calling out loudly | shouting loudly | yelling at the top of your lungs',
                  'forceful narration | booming, forceful narration', 'aro1.5 dom.8 soft-.8', 1.03, 2.5, 5),
    'command':  M('firm and authoritative | commanding, giving a firm order | barking a sharp command',
                  'firm narration | commanding, forceful narration', 'dom1.3 auth1.2 hes-.9 aro.6', 1.02, 1.5, 1.5),
    'fear':     M('uneasy and a little scared | frightened, voice trembling | terrified, shaking with fear',
                  'uneasy narration | frightened, tense narration', 'fear1.5 distress1 tens.8 val-.8', 1.03, 0, 3),
    'desperate': M('anxious and imploring | desperate and frantic | utterly desperate, frantic',
                  'strained narration | desperate, gripping narration', 'distress1.4 helpless1 fear.8 aro1.2', 1.08, 1.5, 4),
    'bored':    M('unimpressed | bored and unimpressed | utterly bored, droning',
                  'dry, weary narration | bored, deadpan narration', 'tired1 expr-1 aro-.9', 0.93, -1, -1.5),
    'whine':    M('a little whiny | whiny and complaining | whining pitifully',
                  'plaintive narration | plaintive, comic narration', 'irrit.8 distress.7 dom-.7 disapp.6', 1.0, 0.5, 2.5),
    'guilt':    M('a little guilty | guilty and ashamed | consumed by guilt and remorse',
                  'regretful narration | remorseful, heavy narration', 'embarr.8 sad.9 vuln.8 val-.8', 0.93, -1.5, -0.5),
    'bitter':   M('a little resentful | bitter and resentful | seething with bitterness',
                  'bitter narration | bitter, resentful narration', 'bitter1.4 contempt.6 val-.8', 0.97, 0, 0),
}

# Delivery that bends identity and naturalness scores.
RAW = {'fury', 'shout', 'fear', 'desperate', 'sing', 'triumph', 'hysterical', 'manic', 'indignant', 'cheery', 'angry', 'panic', 'urgent', 'joy', 'excited', 'shock', 'pain', 'grief', 'plead', 'disgust'}
# Everyday delivery, where a character's habitual manner shows through.
PLAIN = {'calm', 'breezy', 'polite', 'tell', 'explain', 'think', 'curious', 'focus', 'firm', 'doubt', 'wry', 'warm'}
# Moods worth a second take when the first one misses.
STRONG = RAW | {'flirt', 'command', 'whine', 'guilt', 'bitter', 'sly', 'sheepish', 'weary', 'bored', 'whisper', 'tense', 'sarcastic', 'baffled', 'pompous', 'menace', 'scorn', 'flustered', 'epic', 'wry', 'deadpan','joke', 'sad', 'surprise', 'proud', 'smug', 'annoyed', 'awe', 'relief', 'tender', 'nervous', 'dread'}
# How much of the direction to follow in moods the model tends to overplay.
# The remainder is blended toward the same words spoken without direction.
TEMPER = {'fury': .58, 'shout': .62, 'desperate': .68, 'fear': .78, 'triumph': .75, 'command': .82, 'angry': .6, 'indignant': .65, 'excited': .7, 'panic': .68, 'hysterical': .65, 'manic': .7, 'urgent': .78, 'joy': .75,
          'annoyed': .8, 'shock': .8, 'grief': .85, 'cheery': .9}
TEMPER_NARR = {'fury': .6, 'shout': .6, 'desperate': .6, 'fear': .7, 'triumph': .7, 'angry': .6, 'indignant': .6, 'excited': .6, 'urgent': .6, 'panic': .6, 'hysterical': .6, 'manic': .6, 'joy': .65,
               'annoyed': .65, 'shock': .75, 'surprise': .8, 'cheery': .85}
# Moods in which a sigh, laugh or breath before the words belongs to the performance.
BREATHY = {'fear', 'desperate', 'bored', 'guilt', 'whine', 'tender', 'awe', 'joke', 'wry', 'smug', 'relief', 'weary', 'annoyed', 'grief', 'sad', 'pain', 'joy', 'disgust', 'sheepish', 'panic', 'gloom', 'sarcastic', 'scorn', 'flustered', 'whisper'}

# How clearly the listeners usually hear each mood; a take well below this is tried again.
TYPICAL = dict(manic=2.2, hysterical=2.0, weary=1.6, baffled=1.6, angry=1.6, fury=1.6, shout=1.5, pain=1.5, shock=1.5, nervous=1.5, excited=1.5, flat=1.4,
               relief=1.3, indignant=1.3, explain=1.2, grief=1.2, whisper=1.2, awe=1.1, surprise=1.1, flustered=1.1, urgent=1.1, epic=1.0, think=1.0, panic=1.0,
               fear=1.1, desperate=1.3, sheepish=0.9, pompous=0.9, joke=0.9, plead=0.9, doubt=0.8, dread=0.8, warm=0.7, menace=0.7, annoyed=0.7, gloom=0.7,
               firm=0.7, command=0.9, cheery=0.6, sad=0.6, deadpan=0.6, tense=0.6, grim=0.5, curious=0.5, scorn=0.5, disgust=0.4, sarcastic=0.35, bored=0.9,
               whine=0.8, guilt=0.7, bitter=0.5, triumph=0.8, sing=0.8, tender=0.4, calm=0.5, flirt=0.3, proud=0.3, wry=0.2, cold=0.2, smug=0.15, sly=0.0)
