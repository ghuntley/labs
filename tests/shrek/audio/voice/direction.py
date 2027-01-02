"""Turns a line's mood, power and acting direction into prompts for Fish Audio Drama 3
and into the expectations kit/judge.py holds each take against."""
import hashlib, re
from speak import speak, even, stutters, tidy
from cast import VOICES, role


def parse(s): return {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', s)}


def M(say, feel='', pace=1.0, db=0.0, st=0.0, alt='', cue='', kind=''):
    return dict(say=[x.strip() for x in say.split('|')], feel=parse(feel), pace=pace, db=db, st=st, alt=alt, cue=cue.split(), kind=kind)


# mood: direction at three strengths | expected shift on judge axes | pace | dB | semitones | another wording | words that already carry it | kind
# kind: hot = heated delivery the model tends to overplay; big = worth extra takes; low = quiet and slow
MOODS = {
    'neutral':     M('casually, matter-of-fact | natural and conversational | animated and engaged', '', 1.0, 0, 0, 'relaxed and conversational'),
    'warm':        M('warm and easygoing | warm and friendly, smiling | warmly affectionate', 'val1 warm1 disapp-.5', .98, 0, .5, 'kind and warm, with a smile', 'warm fond kind friendl affection gracious content pleased'),
    'tender':      M('gently | tender and gentle | deeply tender and loving', 'affect1.1 soft.9 vuln.8 aro-.6 warm.6', .92, -1.5, 0, 'soft and affectionate', 'tender gentle loving soft', 'big low'),
    'joyful':      M('cheerful and glad | joyful and delighted | overjoyed and beaming', 'elation1.3 val1.3 aro.8 pride.5', 1.05, 1.5, 4, 'happy and delighted', 'joy delight happ glee cheer glad', 'hot big'),
    'excited':     M('eager and enthusiastic | with bright eager excitement | thrilled and excited', 'aro1.2 elation1.1 val.8 tempo.7', 1.1, 1.5, 5, 'excited and enthusiastic', 'excit eager enthus thrill', 'hot big'),
    'giddy':       M('giddy and cheerful | giddy with delight, half laughing | giddy and ecstatic, laughing', 'elation1.4 val1.2 aro1.1 amuse.8 hum.6', 1.1, 1.5, 5, 'bubbling over with glee', 'giddy ecstatic glee', 'hot big'),
    'playful':     M('lightly amused | playful and teasing, with a grin | joking playfully, laughing through the words', 'hum1.4 tease.8 amuse.8 val.8 sad-.6', 1.03, .5, 2, 'amused and playful', 'play teas amus jok fun', 'big'),
    'cheeky':      M('cheekily amused | cheeky and mischievous | impish and mischievous, grinning', 'tease1.2 hum1.1 amuse.7 val.6', 1.02, .5, 2, 'mischievous and teasing', 'cheek mischiev impish teas sly', 'big'),
    'smug':        M('quietly pleased with yourself | smug and self-satisfied | gloating and smug', 'pride1 tease.8 hum.6 val.4 hes-.6', .97, .5, 1.5, 'cocky and amused, pleased with yourself', 'smug gloat cocky smirk', 'big'),
    'sarcastic':   M('dryly, with a hint of sarcasm | sarcastic and mocking | dripping with sarcasm', 'hum.9 tease.8 contempt.7', .98, 0, 1, 'wry and sardonic, mocking', 'sarcas mock sardonic wry wither sneer iron', 'big'),
    'deadpan':     M('dry and understated | flat, dry deadpan | completely flat deadpan', 'expr-1 aro-.6 hum.3', .98, -.5, -1, 'deadpan, unimpressed', 'deadpan flat dry unimpress'),
    'annoyed':     M('mildly irritated | annoyed and exasperated | thoroughly exasperated', 'irrit1.4 anger.7 aro.5 soft-.5', 1.05, .5, 3, 'irritated and impatient', 'annoy irrit exasper impatien fed up', 'big'),
    'grumpy':      M('a little grumpy | grumpy and grumbling | gruff and thoroughly grumpy', 'irrit1.1 bitter.6 val-.6 soft-.5', .98, 0, 0, 'grumbling and cranky', 'grump grumbl gruff cranky grouch'),
    'angry':       M('angry, holding it in | angry and indignant | angry and heated', 'anger1.5 irrit1 aro1 val-.8 soft-.8', 1.05, 2, 5, 'angry and resentful', 'angr fur indignan outrag', 'hot big'),
    'furious':     M('furious, barely contained | furious and outraged | furious, erupting with rage', 'anger1.7 irrit1 aro1.3 val-.9 harsh1', 1.06, 2.5, 6, 'enraged and forceful', 'fur rage enrag outrag', 'hot big'),
    'menacing':    M('quietly threatening | low and menacing | cold, dangerous menace', 'malice1.3 dom.8 val-.7 soft-.4', .9, 0, -1, 'threatening and intimidating', 'menac threat intimidat', 'low'),
    'sinister':    M('sly and ominous | sinister and ominous | sinister, with wicked relish', 'malice1.4 val-.6 contempt.5', .92, -.5, -1, 'wicked and ominous', 'sinister ominous wicked venom evil', 'low'),
    'afraid':      M('uneasy and alarmed | frightened and scared | terrified, voice trembling', 'fear1.4 distress1.1 tens.8 val-.8', 1.05, .5, 4, 'scared and shaken', 'afraid fright scar terrif fear', 'hot big'),
    'panicked':    M('frightened, trying to stay calm | panicked and frantic | in a full panic, frantic', 'fear1.3 distress1.2 aro1.3 tens1 tempo.6', 1.12, 2, 6, 'frantic and alarmed', 'panic frantic hyster', 'hot big'),
    'nervous':     M('a little uneasy | nervous and anxious | very nervous and flustered', 'hes1 doubt.7 fear.7 helpless.7 tens.5', 1.05, -.5, 2.5, 'worried and uneasy', 'nervous anxious worr uneas trembl'),
    'awkward':     M('slightly awkward | awkward and hesitant | painfully awkward and fumbling', 'embarr1.1 hes1.1 dom-.6 dflu.5', .98, -1, 1, 'uncomfortable and unsure', 'awkward hesitan fumbl uncomfort'),
    'embarrassed': M('a little sheepish | sheepish and embarrassed | mortified and flustered', 'embarr1.4 hes.8 dom-.7', 1.03, -1, 1.5, 'embarrassed and flustered', 'embarr sheepish mortif cring', 'big'),
    'surprised':   M('mildly surprised | surprised and astonished | utterly astonished', 'surprise1.4 aro.9', 1.03, 1, 4, 'amazed, caught off guard', 'surpris astonish stunn shock startl', 'hot big'),
    'amazed':      M('quietly impressed | amazed and full of wonder | awestruck and amazed', 'awe1.3 surprise.8 interest.7 val.6', .95, 0, 2, 'impressed and wonderstruck', 'amaz awe wonder impress astonish', 'big'),
    'confused':    M('slightly puzzled | confused and puzzled | utterly bewildered', 'confus1.4 doubt.8 hes.5', .98, 0, 2, 'baffled and unsure', 'confus puzzl baffl bewilder'),
    'disgusted':   M('distasteful, wrinkling your nose | disgusted and revolted | utterly disgusted', 'disgust1.5 val-.7', .97, .5, 1, 'grossed out, disgusted', 'disgust revolt gross recoil gag', 'hot big'),
    'sad':         M('wistful and a little sad | sad and heavy-hearted | deeply sorrowful', 'sad1.4 val-1 aro-.7 hum-.6', .92, -1.5, -1, 'sad and downcast', 'sad sorrow hurt downcast', 'big low'),
    'heartbroken': M('quietly heartbroken | heartbroken, voice breaking | devastated and heartbroken', 'sad1.5 vuln1.2 distress1 val-1', .9, -1, 1, 'grief-stricken, close to tears', 'heartbroken devastat anguish despair', 'hot big low'),
    'lonely':      M('wistful and subdued | lonely and forlorn | achingly lonely', 'longing1.3 sad1 vuln.8 aro-.8', .9, -2, -1, 'forlorn and wistful', 'lonely forlorn wistful hollow', 'big low'),
    'guilty':      M('a little guilty | guilty and remorseful | deeply ashamed and sorry', 'shame1.3 embarr.6 sad.6 vuln.6', .95, -1, 0, 'apologetic and ashamed', 'guilt asham remorse apolog sorry'),
    'hopeful':     M('cautiously hopeful | hopeful and optimistic | deeply hopeful and moved', 'hope1.2 val1 aro.2', 1.0, 0, 1.5, 'optimistic and encouraged', 'hope optimis'),
    'determined':  M('quietly determined | determined and resolute | fiercely determined', 'auth.9 dom.8 pride.6 hes-.8', 1.02, 1, 1.5, 'firm and resolute', 'determin resol firm'),
    'proud':       M('pleased and satisfied | proud and confident | beaming with pride', 'pride1.3 val1 hope.5 dom.4', 1.0, 1, 2, 'proud and delighted', 'proud pride'),
    'triumphant':  M('pleased and victorious | triumphant and proud | exultant and triumphant', 'triumph1.4 pride1 aro1 val.9', 1.02, 2, 4, 'victorious and elated', 'triumph victor exult', 'hot big'),
    'pleading':    M('appealing earnestly | pleading and imploring | begging desperately', 'helpless1.2 distress.9 vuln1 dom-.8', 1.03, 0, 4, 'imploring earnestly', 'plead beg implor desper', 'hot big'),
    'sly':         M('knowingly | sly and knowing | sly, cunning and conspiratorial', 'tease.7 malice.6 hum.5 dom.4', .96, -.5, 0, 'cunning and insinuating', 'sly cunning knowing conspirat schem calculat'),
    'dreamy':      M('softly dreamy | dreamy and wistful | dreamy and enchanted', 'content.9 longing.6 soft.7 aro-.5 val.5', .92, -1, .5, 'wistful and enchanted', 'dream wistful bliss smitten swoon', 'low'),
    'bored':       M('uninterested | bored and unimpressed | utterly bored and listless', 'expr-1.1 aro-1 tired.7', .95, -1, -1, 'bored and dismissive', 'bored listless uninterest'),
    'weary':       M('a little tired | weary and long-suffering | utterly drained and exhausted', 'tired1.3 aro-.9 disapp.6', .93, -1, -1.5, 'tired and worn out', 'wear tired exhaust drain', 'low'),
    'pompous':     M('rather grand | pompous and self-important | grandly pompous and imperious', 'pride1.1 auth.8 dom.8 dram.5', .96, 1, 1, 'haughty and grandiose', 'pompous grand imperious haughty'),
    'showman':     M('with showy charm | showy and theatrical, playing to the crowd | booming, theatrical showmanship', 'expr1.1 dram.8 pride.7 aro.8 val.6', 1.04, 1.5, 3, 'like a flamboyant ringmaster', 'showman showboat theatric host announc', 'hot big'),
    'whisper':     M('hushed | whispering softly | whispering urgently', 'hush1.5 aro-.5', .97, -4, 0, 'in a hushed whisper', 'whisper hush'),
    'shouting':    M('calling out loudly | shouting forcefully | shouting at full volume', 'aro1.5 harsh.9 dom.6', 1.04, 3, 6, 'loud and forceful', 'shout yell bellow scream roar', 'hot big'),
    'singing':     M('softly singing a melody | singing a melody | singing out a big melody', 'expr1', .7, 1, 5, 'singing', 'sing'),
}

# Words in a direction that add to the delivery: (pattern, words for the prompt, extra feeling, pace, dB, semitones)
MODS = {
    'whisper': (r'whisper|under (his|her|their|my) breath|barely breathed', 'whispering', 'hush1.5 aro-.5', .97, -3.5, 0),
    'soft':    (r'(?<!the )(?<!falls )\b(soft|softly|softer|quiet|quietly|quieter|hush|hushed|gentle|gently|gentler|small|tiny|faint|murmur\w*|mutter\w*|mumbl\w*|subdued|barely audible|barely above|inner voice)\b', 'softly', 'soft.6 aro-.5', .97, -2, -.5),
    'loud':    (r'\b(loud|loudly|louder|calling|called out|full[- ]volume|booming|project\w*|to the crowd|whole camp|hail|summons)\b', 'loudly', 'aro.7', 1.0, 1.5, 2),
    'shout':   (r'\b(shout\w*|yell\w*|bellow\w*|scream\w*|shriek\w*|barked|bark|roar|roared|roaring|eruption|exploding|explosive)\b', 'shouting', 'aro1.2 harsh.6', 1.03, 2.5, 4),
    'slow':    (r'(?<!without )\b(slow|slowly|slower|slowing|drawn[- ]out|deliberate|ponderous|droning|languid|unhurried|leisurely|lazy|plodding|drawl|lingering)\b', 'slowly', 'tempo-.8', .9, 0, 0),
    'fast':    (r'\b(quick|quickly|quicker|quickening|fast|faster|rapid\S*|rush\w*|hurr\w*|hast\w*|brisk\w*|babbl\w*|tumbling|run-on|racing|frantic\w*|speed|rattled off|full tilt|scrambling)\b', 'quickly', 'tempo.8', 1.1, 0, .5),
    'breath':  (r'breathless|out of breath|winded|panting|gallop|mid-sprint|on the run|at a run|wheez', 'breathless', 'breath1.1', 1.0, 0, 0),
    'strain':  (r'strain\w*|gritted teeth|clenched teeth|grunt\w*|struggl\w*|mouthful|heav(es|ing)|hauling|effort', 'straining', 'tens.7 pain.4', .95, 0, 0),
    'pain':    (r'\b(pain|painful|yelp\w*|strangled|howl|agony)\b', 'wincing in pain', 'pain1 distress.6', 1.0, .5, 2),
    'cry':     (r'\b(tears|sob\w*|crying(?! out)|sniffl\w*|weeping|voice breaking|voice catching)\b', 'tearful', 'distress.8 sad.6 vuln.6', .95, 0, 1),
    'cold':    (r'\b(icy|cold|chilly|cutting|cool|guarded|stiff)\b', 'coldly', 'warm-.7 val-.5 expr-.4', .97, 0, -1),
    'bitter':  (r'\bbitter\w*|resent\w*|scalding|venom\w*', 'bitterly', 'bitter1 val-.5', 1.0, 0, 0),
    'urgent':  (r'\burgen\w*', 'urgently', 'aro.6 tempo.5 tens.5', 1.06, .5, 1.5),
    'command': (r'\b(command\w*|orders?|demanding|authorit\w*|taking charge|laying down the law)\b', 'commanding', 'auth.8 dom.7', 1.0, 1, 1),
    'doubt':   (r'sceptic\w*|skeptic\w*|unconvinced|disbelie\w*|incredulous|wary|suspicio\w*', 'skeptically', 'doubt1', 1.0, 0, 0),
    'curious': (r'\b(curious|curiosity|intrigued|nosy|searching)\b', 'curiously', 'interest1', 1.0, 0, 1),
    'amused':  (r'(?<!un)\bamus\w*|chuckl\w*|laugh\w*|grin\w*|smirk\w*|enjoying|wink|smile|cackl\w*', 'amused', 'amuse.8 hum.6', 1.0, 0, .5),
    'hurt':    (r'\b(hurt|hurting|wounded|stung|raw|vulnerable|unguarded|stricken|pained)\b', 'hurt', 'vuln.8 sad.6', 1.0, 0, 0),
    'sincere': (r'sincer\w*|honest|earnest|heartfelt|genuine|plain', 'sincerely', 'vuln.4 warm.5 hum-.5', 1.0, 0, 0),
    'relief':  (r'relie\w*', 'relieved', 'relief1.2 val.6', .97, -.5, 0),
    'grand':   (r'theatric\w*|grandeur|grand\b|ceremon\w*|proclam\w*|recit\w*|courtly|flowery|storybook|oratory|stately|lofty|ornate', 'theatrically', 'dram.8', .97, .5, 0),
    'flat':    (r'\b(flat|flatly|monotone|toneless|level|bone-dry)\b', 'flatly', 'expr-.8', 1.0, 0, 0),
    'halt':    (r'halting|falter\w*|stumbl\w*|stammer\w*|hesita\w*|fumbl\w*|groping|tangled', 'hesitantly', 'hes.8 dflu.6', .97, 0, 0),
    'tired':   (r'drowsy|groggy|sleep-talk|tired|weary|long-suffering|deflated|defeated|hollow', 'wearily', 'tired.8 aro-.4', .97, -.5, -.5),
}
# Vocal events named in a direction: (pattern, tag, where)
EVENTS = [
    (r'\bsigh(s|ing|ed)?\b|exhale|tired breath', '[sighs]', 'pre'),
    (r'chuckl\w*|laugh\w*|cackl\w*', '[chuckles]', 'post'),
    (r'cough\w*', '[coughs]', 'pre'),
    (r'clear\w* (his |her )?throat|throat-clear', '[clears throat]', 'pre'),
    (r'sniff\w*', '[sniffs]', 'pre'),
    (r'(deep|long|shaky|steadying) breath|^a breath', '[inhales]', 'pre'),
    (r'gulp\w*', '[gulps]', 'pre'),
    (r'yawn\w*', '[yawns]', 'pre'),
    (r'\bgasp(s|ed)?\b', '[gasps]', 'pre'),
]
NOISE = re.compile(r"^(a+h*|o+h*|o+|m+|h?m+(-h+m+)?|ahem|u+g*h+|o+w+|o+u+c+h+|y+e*o+w+c*h+|o+f+|u+m+f*|a+r*g+h*|a+i+e+|a+w+|e+w+|blech|bleh|gr+|w+h?o+a+h*|h+u+h+|p+f+t+|hmph|tsk|(ha ?)+|hee|haw|uh[ -]oh|e+k+|ya+h*|h[ai]*-?ya+h*|hngh|nngh|unh|hup|hah|oof|umph|ugh|wha|oops|eh)$", re.I)

# Lines that carry the story or land its biggest jokes get more takes.
KEY = set('''storybook/book.1 storybook/rip.1 mob/worse.2 mob/run.1 bounty/brag.1 bounty/brag.2 bounty/bump.5 tagalong/ogre.4 tagalong/home.3 tagalong/stay.6
tagalong/inside.2 squatters/wolf.1 squatters/overrun.2 squatters/drag.1 gingerbread/buttons.2 gingerbread/muffin.5 gingerbread/show.1 gingerbread/chosen.5
duloc/arrive.3 tournament/spotted.2 tournament/deal.3 tournament/speech.5 onions/onion.7 onions/cake.5 bridge/fear.3 bridge/gate.3 keep/charm.1 keep/charm.5
keep/wake.2 tower/wake.4 tower/door.2 escape/sword.3 unmasked/ogre.1 unmasked/ogre.2 unmasked/carry.3 stars/dusk.6 stars/ours.4 stars/push.14 stars/truth.2
stars/truth.4 stars/truth.5 stars/truth.6 stars/moon.4 songbird/burp.4 songbird/burp.7 merrymen/enough.1 arrow/panic.3 arrow/why.2 courtship/toad.2
supper/almost.4 supper/invite.3 supper/nudge.9 secret/reveal.6 secret/spell.5 secret/comfort.2 secret/overhear.1 secret/overhear.2 sunrise/parting.6
sunrise/parting.7 sunrise/parting.8 sunrise/short.2 alone/tidy.1 alone/dinner.2 apology/listen.6 apology/door.4 apology/sorry.2 apology/sorry.4 apology/sorry.6
objection/object.2 trueform/laugh.2 trueform/true.1 trueform/threat.3 trueform/gulp.1 trueform/love.4 trueform/love.5 trueform/form.2 everafter/end.1'''.split())

# Hand direction for lines whose delivery turns partway through.
HAND = {
    'storybook/book.4': '[heroic, swelling storybook grandeur] Knight after gallant knight rode out to win her freedom. [pause] [flat and unimpressed] Not <emphasis>one</emphasis> came home.',
    'storybook/rip.1': "[laughs] Ha! [scornful contempt] Aye, <emphasis>that'll</emphasis> happen. What a pile of...",
    'storybook/sign.1': '[muttering to yourself] Keep out. No, <emphasis>bigger</emphasis>. [with relish, emphatic] Keep out!',
    'mob/gag.1': '[dryly] Dropped his pitchfork. [pause] [dryly amused] And one <emphasis>boot</emphasis>.',
    'bounty/queue.2': "[whispering to yourself, coaching] Play it cool. You're just an <emphasis>ordinary</emphasis> donkey. [awkward, unconvincing imitation] Hee. Haw.",
    'bounty/fraud.2': '[frantic] No, no, he <emphasis>does</emphasis> talk! Listen! [in a ridiculous squeaky puppet voice] "Hello there! Oh, how I adore talking! I\'m the chattiest creature you ever did meet!"',
    'bounty/bump.1': "[winded] Oof! [hurried] Sorry, sorry, I didn't see... [pause] [awed and nervous, trailing off] oh. Oh <emphasis>my</emphasis>.",
    'tagalong/stay.7': "[desperate begging] I'm begging you! You've no idea how it feels when everybody calls you a <emphasis>freak</emphasis>! [pause] [sheepish realization] Okay, perhaps you have. [eager again] All the more reason to team up!",
    'tagalong/stay.8': '[giving in loudly] <emphasis>All right</emphasis>! All right! [firmly laying down the law] But one night only!',
    'squatters/grab.2': "[delighted] I've found some cheese. [pause] [spitting in disgust] Blech, <emphasis>dreadful</emphasis> stuff!",
    'squatters/overrun.1': '[stunned, quietly] No. Oh, no. [mounting despair] No, no, nooo!',
    'gingerbread/table.1': '[clears throat] Ahem.',
    'gingerbread/table.2': '[sing-song nursery taunt] "Run, run, as fast as you can!" [mock sympathy] Oh dear. That\'ll be rather <emphasis>difficult</emphasis> without these.',
    'gingerbread/defy.2': '[offended disbelief] <emphasis>Me</emphasis>? [cold contempt] You creatures are the monsters, the whole storybook rabble, sullying my flawless realm.',
    'gingerbread/show.1': "[chuckles nervously] [smooth game-show host] Make yourself comfortable, my lord, and say hello to today's <emphasis>eligible</emphasis> bachelorettes!",
    'gingerbread/show.3': '[racing through it] Her hobbies include scrubbing and cooking for her two wicked sisters. [big showy reveal] Give it up for <emphasis>Cinderella</emphasis>!',
    'gingerbread/show.5': "[bouncy and suggestive] She's a heavy sleeper, but one kiss will wake her wild side. [booming] Say hello to <emphasis>Snow White</emphasis>!",
    'duloc/again.2': '[firm and fast] <emphasis>No</emphasis>. No, no, no. [shouting] No!',
    'tournament/speech.5': '[brisk and businesslike] If he should fail, the runner-up will go in his place, and so on. A few of you may perish, [solemn and noble] but that is a price <emphasis>I</emphasis> am willing to pay.',
    'tournament/spotted.3': '[coldly] Quite so. [gleeful command] Knights, change of plan! My <emphasis>champion</emphasis> shall be whichever of you slays the ogre!',
    'tournament/pint.4': '[shrugging] No? Have it <emphasis>your</emphasis> way, then. [with relish] Come on!',
    'onions/onion.3': '[agreeing without thinking] Yes. [sharp correction] <emphasis>No</emphasis>!',
    'onions/cake.2': '[thoughtful] Mind you, onions aren\'t for everyone. [lighting up] <emphasis>Cake</emphasis>! Everybody adores cake, and cake has layers!',
    'onions/cake.4': '[chatty and rapturous] Or <emphasis>trifles</emphasis>! Ever offered someone a trifle and heard [in a prim, snooty voice] "No thanks, I hate trifle"? [dreamy] Trifles are heavenly.',
    'onions/cake.5': '[furious torrent] No! You thick, maddening little pack animal! Ogres are like <emphasis>onions</emphasis>! [clipped dismissal] That\'s final. Goodbye!',
    'bridge/fear.3': "[measured sarcastic understatement] No! I'm just slightly uneasy about a wobbly bridge [shooting up into a shriek] over a bubbling lake of <emphasis>lava</emphasis>!",
    'bridge/bounce.7': "[wailing in panic] This is it! I'm a <emphasis>goner</emphasis>! Shrek, I'm a goner! [pause] [surprised, suddenly calm] Oh.",
    'keep/charm.4': "[scrambling] And another thing! You're... [jolt of discovery] you're a <emphasis>lady</emphasis> dragon!",
    'keep/charm.7': '[puzzled] Oh. [dawning horror] Ohhh <emphasis>no</emphasis>.',
    'tower/alive.2': "[harried sarcasm] It's on my list of <emphasis>chores</emphasis>. [commanding] Now run!",
    'escape/woo.5': '[dread] Why are you puckering? Oh no. [accelerating into panic] <emphasis>No</emphasis>, no, no!',
    'unmasked/demand.4': '[startled surrender] All right! Steady on. [mocking drawl] Whatever you say, <emphasis>Your Highness</emphasis>.',
    'unmasked/ogre.1': "[stunned disbelief] You... [recoiling in horror] you're an <emphasis>ogre</emphasis>!",
    'stars/advice.3': "[bored, droning recitation] You simply tell her she isn't your true love. Everyone knoweth what happens once you find your... [jolted, outraged] <emphasis>Hey</emphasis>!",
    'stars/stars.2': "[politely unconvinced] Sure, sure. [perking up] Hey, can those stars tell me my <emphasis>fortune</emphasis>?",
    'stars/stars.7': "[quietly meaningful] You know, Donkey, sometimes there's more to a thing than meets the eye. [pause] [sighs] [giving up] Ah, <emphasis>never</emphasis> mind.",
    'stars/truth.3': '[bitter and hurt] Folk catch one glimpse and it\'s [mocking, in a panicked falsetto] "Help! Run! A great, thick, hideous <emphasis>ogre</emphasis>!"',
    'songbird/pop.2': '[glancing around guiltily] Well, [brisk and practical] it would be a shame to <emphasis>waste</emphasis> them.',
    'merrymen/ambush.4': '[purring romantically, French accent] Hush now, ma belle. Your hero has come to free you from zis green... [spitting with disgust] <emphasis>brute</emphasis>.',
    'arrow/panic.3': '[slow, processing] Wounded? [rocketing into hysteria] Oh no, Shrek is going to <emphasis>die</emphasis>!',
    'arrow/caught.1': '[clears throat loudly] Ahem.',
    'courtship/web.2': "[bashful surprise] For me? You really <emphasis>shouldn't</emphasis> have. [happily munching] Mm, crunchy!",
    'supper/view.3': "[babbling cheerfully] Right? Shrek thinks Farkwad's making up for something, which I guess means he's got a really big... [yelp of pain] <emphasis>Ow</emphasis>!",
    'supper/stall.2': "[agreeing too quickly] Of course. [seizing an excuse] Only, Shrek, I'm <emphasis>concerned</emphasis> about Donkey.",
    'supper/stall.5': "[grave bedside murmur] They all say that. Then suddenly you're flat on your back. [pause] <emphasis>Dead</emphasis>.",
    'supper/sick.4': "[spiralling panic] Hey, where's everybody going? My toes have gone numb! I haven't even <emphasis>got</emphasis> toes! [pause] [small, lonely plea] Could I get a hug?",
    'supper/sunset.2': "[alarmed] <emphasis>Sunset</emphasis>? Oh no! [scrambling to cover, overly casual] That is... it's getting late. Terribly late.",
    'supper/sunset.5': "[easy, kindly reassurance] Don't be ashamed. I used to fear the dark too, until... [dawning realization] wait, I <emphasis>still</emphasis> do.",
    'secret/reveal.5': "[horrified] Good heavens, you <emphasis>ate</emphasis> her! [frantic yelling] Can you hear me in there? Keep breathing! I'll rescue you!",
    'secret/comfort.1': "[clumsy comfort] Easy now. It's not so terrible. You're not <emphasis>that</emphasis> ugly. [pause] [blunt honesty] Okay, I won't fib, you are ugly.",
    'secret/flower.3': "[groaning in despair] I'm <emphasis>doomed</emphasis>. [inhales] [steadying yourself] Right then. In we go.",
    'sunrise/petals.2': "[inhales] [sudden resolve] I'll <emphasis>tell</emphasis> him.",
    'sunrise/bitter.7': '[bitter] Oh, I understand. In your own words: [mocking mimicry] "Honestly, who could ever love such a <emphasis>hideous</emphasis>, ugly creature?"',
    'sunrise/propose.4': "[urgent panic] No! [hastily sweet] That is, why delay? Let's marry <emphasis>today</emphasis>, before the sun sets.",
    'apology/listen.7': '[mock-sweet agreement] Aye, fair point, Donkey. [pause] [venomous] I forgive you for going <emphasis>behind</emphasis> my back!',
    'apology/door.3': '[exasperated] There you go again, same as with Fiona! [easing into an earnest plea] She only ever cared for you. She might even <emphasis>love</emphasis> you.',
    'apology/door.5': "[impatient] That wasn't about you! She meant... [catching yourself] um, somebody <emphasis>else</emphasis>.",
    'trueform/reason.4': '[shrill outrage] Preposterous! [oily reassurance] Fiona, pay him no <emphasis>heed</emphasis>.',
    'trueform/seen.1': '[stunned] Well. [pause] [easy and warm, with dawning relief] That clears up a <emphasis>good</emphasis> many things.',
    'trueform/love.3': '[inhales shakily] [plain, unguarded, completely honest] I... [hesitates] I <emphasis>love</emphasis> you.',
}


LEADS = ('shrek', 'donkey', 'fiona', 'farquaad', 'mirror', 'gingy', 'hood')


def level(p): return 0 if p < 0.48 else 1 if p < 0.78 else 2


def lower(d): return d[0].lower() + d[1:] if d and not d[1:2].isupper() and not re.match(r"(Shrek|Donkey|Fiona|Farquaad|DuLoc|I\b)", d) else d


def clean_note(d):
    """-> (how to say it, what lies under it, quoted stresses)"""
    d = tidy(d)
    quoted = []
    m = re.search(r'[;.,]?\s*\bstress ((?:"[^"]*"(?:,? and |, )?)+)\.?', d, re.I)
    how, under = d, ''
    if m:
        quoted = re.findall(r'"([^"]*)"', m.group(1)); how, under = d[:m.start()], d[m.end():]
    how = re.sub(r'\b(muffled|echoing slightly|echoing|layered)( (through|from|in|inside) (the |a )?\w+)?[,.;]?\s*', '', how, flags=re.I).strip(' ,;.') or how.strip(' ,;.')
    return lower(how), under.strip().rstrip('.'), quoted


def is_noise(t):
    parts = [p.strip() for p in re.split(r'[,.!?]+', tidy(t)) if p.strip()]
    return bool(parts) and all(NOISE.match(p) for p in parts)


def find(w, text):
    """The pattern that finds a stressed word in the spoken text."""
    w = w.strip().strip('.,!?"')
    if not w: return None
    for c in (w, speak(w).rstrip('.')):
        pat = r"(?<![\w'])" + re.escape(c) + r"(?![\w'])"
        if re.search(pat, text, re.I): return pat
    return None


def read(line, ch=''):
    """What the line asks for."""
    mood = line.get('mood') if line.get('mood') in MOODS else 'neutral'
    m = MOODS[mood]; p = float(line.get('power', 0.6)); note, under, quoted = clean_note(line.get('dir') or '')
    low = note.lower(); text = speak(line['text'], stutters(line['text']))
    mods = [k for k, (pat, *_) in MODS.items() if re.search(pat, low)]
    if mood == 'whisper' and 'whisper' not in mods: mods.append('whisper')
    if 'whisper' in mods: mods = [k for k in mods if k not in ('soft', 'loud', 'shout')]
    if mood == 'shouting' or 'shout' in mods: mods = [k for k in mods if k != 'loud' and not (k == 'shout' and mood == 'shouting')]
    if 'shout' in mods or 'loud' in mods: mods = [k for k in mods if k != 'soft']
    if 'fast' in mods and 'slow' in mods: mods = [k for k in mods if k not in ('fast', 'slow')]
    for md, drop in (('deadpan', 'flat'), ('tender', 'soft'), ('weary', 'tired'), ('awkward', 'halt')):
        if mood == md: mods = [k for k in mods if k != drop]
    if re.search(r'\bOw\b|\bOuch\b|Yeeow', text) and 'pain' not in mods and len(text.split()) < 6: mods.append('pain')
    ev = []
    for pat, tag, where in EVENTS:
        hit = re.search(pat, low) if ch != 'barks' else None
        if not hit or re.search(r'(before|without|no|not|half a|prompted by) [^,.]*(' + pat + ')', low): continue
        if tag == '[chuckles]':
            if re.match(r'\W*(ha|heh)\b', text, re.I): continue
            if re.search(r'bursting into laughter|helpless|through laughter|cackl', low): tag, where = '[laughs]', 'pre'
            elif re.match(r'[^,]*(laugh|chuckl)', low) and not re.search(r'with a|ending in|followed by|into a', low[:hit.end()]): where = 'pre'
        if tag == '[sighs]' and re.match(r'\W*(a+h+|o+h+)\b', text, re.I): continue
        if tag == '[sighs]' and 'giving up' in low: where = 'post'
        ev.append((tag, where))
    words = [w for w in (line.get('stress') or ','.join(quoted)).split(',') if w.strip()]
    emph = []
    if len(text.split()) > 2:
        for w in words[:2]:
            pat = find(w, text)
            if pat: emph.append((w.strip().strip('.,!?'), pat))
    key = f"{ch}/{line['id']}"
    return dict(mood=mood, m=m, p=p, k=level(p), note=note, under=under, text=text, mods=mods, ev=ev[:1], emph=emph, key=key, star=bool(line.get('key')),
                beat=tidy(line['text']).startswith('...'), hand=HAND.get(key))


def expect(r, v):
    m, k = r['m'], r['k']; g = 0.55 + 0.9 * r['p']; c = VOICES[v]
    prof = {a: x * g for a, x in m['feel'].items()}; pace = (1 + (m['pace'] - 1) * g) * c.get('pace', 1.0); db = m['db'] * g; st = m['st'] * g
    for mod in r['mods']:
        if mod == 'whisper' and r['mood'] == 'whisper': continue
        _, _, f, mp, mdb, mst = MODS[mod]
        for a, x in parse(f).items(): prof[a] = prof.get(a, 0) + x
        pace *= mp; db += mdb; st += mst
    whis = 'whisper' in r['mods']
    if whis or 'soft' in r['mods']:
        if prof.get('aro', 0) > 0: prof['aro'] *= .4
        st = min(st, 1.5)
    t = r['text']; n = len(t.split()); noise = is_noise(t)
    stops = len(re.findall(r'[.?!;:]+["]?\s', t)); dots = t.count('...')
    stretched = len(re.findall(r'([a-zA-Z])\1\1', t))
    exp = (0.3 + len(t) / 15.5) / pace + 0.22 * stops + 0.25 * dots + (0.8 if r['ev'] else 0) + (0.5 * r['hand'].count('[pause]') if r['hand'] else 0) + 0.6 * stretched
    if noise: exp = max(exp, 0.7 + 0.5 * n)
    hot = 'hot' in m['kind'] or 'shout' in r['mods']
    raw = (hot and k >= 1) or (k == 2 and r['mood'] not in ('neutral', 'deadpan', 'bored')) or bool({'shout', 'whisper', 'pain', 'cry', 'strain'} & set(r['mods'])) or any(e[0] == '[laughs]' for e in r['ev'])
    x = dict(mood=r['mood'], k=k, prof={a: round(val, 2) for a, val in prof.items()}, exp=round(exp, 2), cap=round(min(30, exp * 2.2 + 2.5), 1), words=n,
             db=round(max(-5, min(4, db)), 1), st=round(st, 1), raw=raw, whis=whis, live=r['mood'] not in ('deadpan', 'bored'),
             gap=1.6 if 'low' in m['kind'] or 'slow' in r['mods'] or dots or r['hand'] else 1.15,
             top=0.93 if (hot and k == 2) or r['mood'] == 'shouting' else 0.89 if hot else 0.84)
    if r['ev']: x['event'] = 1
    if noise: x['noise'] = 1
    if r['mood'] in ('shouting', 'panicked', 'furious') or 'shout' in r['mods']: x['rise'] = 18
    elif hot: x['rise'] = 16
    if hot and k == 2: x['mosmin'] = 1.7
    return x


def body(r, tags=True, calm=False, stress=True):
    t = even(r['text']) if calm else r['text']
    if tags:
        if stress:
            for _, pat in r['emph']: t = re.sub(pat, lambda q: f'<emphasis>{q.group(0)}</emphasis>', t, count=1, flags=re.I)
        t = re.sub(r'([.!?]) \.\.\. ', r'\1 [pause] ', t)
        for tag, where in r['ev']: t = f'{tag} {t}' if where == 'pre' else f'{t} {tag}'
    else: t = t.replace(' ... ', ' ')
    return t


def short(note, most=70):
    """The first clause or two of a note, for a bracketed style."""
    s = note.split('. ')[0].split(';')[0]
    if len(s) > most: s = s[:most].rsplit(',', 1)[0] if ',' in s[:most] else s[:most].rsplit(' ', 1)[0]
    return s.replace('"', '').strip(' ,')


def style(r, k=None, own=True):
    m = r['m']; k = r['k'] if k is None else k; base = m['say'][k]
    if own and r['note']:
        n = short(r['note']); s = n if any(c in n.lower() for c in m['cue']) else f'{base}, {n}'
    else: s = base
    for mod in r['mods']:
        w = MODS[mod][1]
        if mod in ('whisper', 'shout', 'fast', 'slow', 'breath', 'soft') and w[:5] not in s.lower() and not re.search(MODS[mod][0], s.lower()): s = f'{w}, {s}' if mod in ('whisper', 'shout') else f'{s}, {w}'
    return s


def describe(r): return f"The speaker sounds {r['m']['say'][max(1, r['k'])]}. {r['note']}."


def key_of(line, v, salt=''):
    """A recording's identity: who says what, and how."""
    src = '\x1f'.join([v, tidy(line['text']), str(line.get('mood')), str(line.get('power')), str(line.get('dir')), str(line.get('stress') or ''), 'sung' if line.get('sung') else '', salt])
    return hashlib.sha1(src.encode()).hexdigest()[:12]


def job(line, ch='', v=None, rnd=0, extra=False):
    v = v or role(line['who'])['voice']; c = VOICES[v]
    r = read(line, ch); x = expect(r, v); m, k = r['m'], r['k']
    jid = key_of(line, v); seed = int(jid[:6], 16) % 100000 + rnd * 1000
    hot = 'hot' in m['kind'] or 'shout' in r['mods']; n = x['words']
    tone = c.get('tone', '')
    burr = f", {c['burr']}" if c.get('burr') else ''
    steady = '' if not tone or (hot and k == 2) else f', {tone}' if ('accent' in tone or k < 2) and not x['whis'] else ''
    if v == 'donkey' and r['mood'] not in ('neutral', 'determined', 'playful', 'cheeky', 'smug', 'proud', 'sly', 'sarcastic'): steady = ''
    if v == 'shrek' and r['mood'] in ('tender', 'lonely', 'heartbroken', 'sad', 'guilty', 'warm', 'hopeful', 'joyful', 'dreamy', 'awkward', 'nervous', 'pleading', 'embarrassed'): steady = ''
    steady += burr
    if v == 'farquaad' and r['mood'] == 'tender': steady = ', insincerely'
    if v == 'farquaad' and r['mood'] == 'dreamy': steady = ''
    if v == 'mirror' and r['mood'] != 'showman': steady = ', smooth and polished'
    if v == 'gingy' and r['mood'] in ('warm', 'guilty'): steady = ''
    lead = lambda s, t: f'Direction: {s.rstrip(".")}. Line: {t}'
    br = lambda s, t: f'[{s}] {t}'
    calm = {'temperature': 0.85, 'top_p': 0.85}
    T = lambda text, i, **o: {'text': text, 'seed': seed + i, **o}
    cap1 = lambda s: s[0].upper() + s[1:]
    full = r['note'] or m['say'][k]
    # The model plays heat harder than asked, so heated lines are asked for one step down.
    d = max(0, k - 1) if hot and k >= 1 else k
    anchored = full if any(q in full.lower() for q in m['cue']) else f"{m['say'][d]}. {cap1(full)}"
    if d < k and k == 2: anchored += '. Play it with some restraint'
    sub = f". Subtext: {r['under']}" if r['under'] and len(r['under']) < 90 and n > 7 and ch != 'barks' else ''
    lean = '. Put the stress on ' + ' and '.join(f'"{w}"' for w, _ in r['emph']) if r['emph'] else ''
    pace = '' if 'low' in m['kind'] or 'slow' in r['mods'] or n < 4 else '. Keep the pace brisk' if c.get('pace', 1) > 1.05 or 'fast' in r['mods'] else '. Keep a lively, natural pace'
    low = ', keeping the voice low and grounded'
    hand = None if extra else r['hand']
    deep = c['f0'] < 125   # low voices lose themselves fastest when pushed up
    bark = ch == 'barks'
    big = not extra and (r['key'] in KEY or r['star'])
    if x.get('noise'):
        s = short(r['note']) or m['say'][k]
        if 'pain' in r['mods'] and 'pain' not in s: s += ', in pain'
        takes = [T(hand or br(s, r['text']), 0), T(lead(anchored, r['text']), 1), T(br(m['say'][k], r['text']), 2, opt=calm, **{'if': 'bad'})]
        least = 2 if not extra and not bark else 1
    elif x['whis']:
        s = style(r)
        takes = [T(hand or br(s, body(r)), 0), T(br(s, f"<whisper>{body(r, False)}</whisper>"), 1),
                 T(br(style(r, own=False), f"<whisper>{body(r, False)}</whisper>"), 2, opt=calm, **{'if': 'bad'}), T(br('whispering', body(r, False)), 3, **{'if': 'last'})]
        least = 2 if n > 2 and big and not extra else 1
    else:
        keep = steady if 'accent' in steady else ''
        raised = hot or ('!' in r['text'] and r['mood'] not in ('neutral', 'deadpan', 'bored'))
        # A gentler wording of the same line, used when this voice has been overplaying.
        mild = lambda: {'mild': lead(m['say'][0] + low + keep + lean, body(r, calm=True, stress=False))} if raised else {}
        opt = {'opt': calm} if raised else {}
        first = T(lead(anchored + steady + sub + lean + pace, body(r, calm=raised and (hot or deep or k < 2), stress=False)), 0, **opt, **mild())
        second = T(br(style(r, d) + keep, body(r, calm=raised and k < 2)), 1, **opt, **({'mild': br(m['say'][0] + low + keep, body(r, calm=True))} if raised else {}))
        if n <= 7 or bark: first, second = second, first   # a long direction before a short line tempts the model to repeat it
        if hand: first, second = T(re.sub(r'^\[([^\]]*)\]', lambda q: f'[{q.group(1)}{burr}]', hand) if burr and not re.match(r'\[(laughs|sighs|inhales|clears|chuckles|gasps)', hand) else hand, 0), first
        more = T(br((style(r, min(2, k + 1), own=False) if k < 2 else m['alt'] or m['say'][2]) + keep, body(r)), 2, **{'if': 'more'})
        soft = T(lead(('firm and insistent' if r['mood'] in ('shouting', 'furious', 'angry') else m['say'][0 if raised else max(0, k - 1)]) + low + keep, body(r, False, calm=True)), 3, opt=calm, **{'if': 'soft'})
        brisk = T(br(m['say'][d] + ', briskly' + keep, body(r, False, calm=hot)), 4, **{'if': 'brisk'})
        bad = T(br(style(r, min(d, 1), own=False) + keep, body(r, False, calm=hot)), 5, opt=calm, **{'if': 'bad'})
        last = T(br(m['say'][0] + keep, body(r, False, calm=True)), 6, opt={'temperature': 0.8, 'top_p': 0.85}, **{'if': 'last'})
        third = T(br((m['alt'] or m['say'][k]) + (steady if not hot else keep), body(r, calm=hot)), 7, **opt)
        least = 1 if extra or bark else 3 if big and n > 1 and (r['star'] or (r['p'] >= 0.7 and n < 18)) else 2 if big or hand or (r['p'] >= 0.9 and 1 < n < 20) or ('big' in m['kind'] and r['p'] >= 0.85 and 3 < n < 12 and v in LEADS) else 1
        if r['mood'] == 'shouting' and not hand:
            first, second = T(lead(anchored + low + keep + lean, body(r, calm=True, stress=False)), 0, opt=calm, mild=lead('firm and insistent' + low + keep, body(r, False, calm=True))), T(br(style(r, 1) + low + keep, body(r)), 1, opt=calm, mild=br('firm and insistent' + low + keep, body(r, False, calm=True)))
            if n <= 7 or bark: first, second = second, first
        if extra: first = T(br(m['say'][0] + low + keep, body(r, False, calm=True)), 0, opt=calm)
        takes = [first, second] + ([third] if least == 3 else []) + [more, soft, brisk, bad, last]
    if big: x['key'] = 1
    if bark: x['bark'] = 1
    j = dict(id=jid, voice=v, who=line['who'], line=r['key'], want=list(dict.fromkeys([r['text'], tidy(line['text'])])), takes=takes, min=least, **x)
    if n > 2 and m['feel'] and not x['whis'] and not extra and not bark: j['floor'] = 0.25 if big else -0.15
    else: j['floor'] = -9
    if extra: j.update(max=2, mosmin=1.2, simmin=0.05, rise=22)
    if c.get('temper'): j['temper'] = c['temper']
    if c.get('acc') in ('france', 'germany', 'italy', 'scotland'): j['tol'] = 0.14 if n > 6 else 0.2 if n > 4 else 0.3 if n > 2 else 0.55
    if 'Mais oui' in r['text'] or 'belle' in r['text'] or 'chérie' in r['text'] or 'garde' in r['text']: j.update(tol=0.4, lost=14)
    if stutters(line['text']): j.update(tol=0.25, lost=14)
    j['desc'] = describe(r)
    return j


def jobs(line, ch='', rnd=0):
    R = role(line['who'])
    return [job(line, ch, R['voice'], rnd)] + [job(line, ch, v, rnd, extra=True) for v in R.get('group', [])]
