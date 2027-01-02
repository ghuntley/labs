"""Feelings a line can be played with, and how invented words are said."""

# feeling: (plain direction, stronger direction, comparative, profile on kit/judge.py axes, dB, semitones, pace, kind)
# kind: r raw (strains the voice), k key (worth a second take), s slow and spacious, f flat
M = {
    'calm': ('calm and steady', 'serene and composed', 'calmer', dict(aro=-.6, tens=-.6, content=.5), 0, -.5, 1, ''),
    'think': ('thoughtful and reflective', 'deep in thought, musing', 'more thoughtful', dict(think=1.2, aro=-.5, attack=-.5), -.5, -.5, 1.05, ''),
    'warm': ('warm and friendly', 'warm, affectionate and smiling', 'warmer', dict(val=.8, cold=-.8, affect=.8, content=.5), -.5, .5, 1, ''),
    'tender': ('tender and gentle', 'deeply tender and loving', 'more tender', dict(affect=1.1, harsh=-.8, detach=-.6, cold=-.6, aro=-.5), -1.5, 0, 1.08, ''),
    'hope': ('hopeful and earnest', 'hopeful, heartfelt and uplifting', 'more hopeful', dict(hope=1.3, val=.8, aro=.3), 0, 1, 1, ''),
    'relief': ('relieved', 'deeply relieved, letting out a breath', 'more relieved', dict(relief=1.8, val=.7, tens=-.6, content=.5), -1, 0, 1.05, ''),
    'joy': ('joyful and delighted', 'very happy and delighted', 'happier and more joyful', dict(elation=1.3, val=1.1, aro=.9, hope=.6), 1, 3, .95, 'rk'),
    'excite': ('excited and eager', 'excited and delighted', 'more excited', dict(aro=1.2, hope=1, elation=.9, val=.7, expr=.6), 1.5, 3, .92, 'rk'),
    'triumph': ('triumphant and proud', 'triumphant and exultant', 'more triumphant', dict(triumph=1.3, pride=.8, aro=1, val=.8, dom=.6), 2, 3, 1, 'rk'),
    'joke': ('joking, amused and playful', 'joking with a laugh in the voice, clearly amused', 'more amused and playful', dict(hum=1.2, amuse=1.2, tease=.8, play=.5, val=.5), .5, 1.5, 1, 'k'),
    'wry': ('wry and dryly amused', 'sardonic, dryly amused', 'more wry and amused', dict(hum=.9, amuse=.7, tease=.5), 0, .5, 1, ''),
    'smug': ('smug and self-satisfied', 'smug, gloating with relish', 'smugger', dict(pride=1, tease=.6, dom=.6, contempt=.5, hum=.4), .5, .5, 1, ''),
    'sly': ('sly and insinuating', 'sly, scheming and insinuating', 'slyer', dict(malice=.6, tease=.6, hum=.4, dom=.4), -.5, 0, 1.05, ''),
    'menace': ('menacing and dangerous', 'cold, murderous menace', 'more menacing', dict(malice=1.3, dom=.8, cold=.8, val=-.8, harsh=.4), 0, -1, 1.08, 'k'),
    'anger': ('angry', 'angry and indignant', 'angrier', dict(anger=1.4, irrit=.7, contempt=.6, aro=.9, val=-.7, dom=.6), 2.5, 3.5, .95, 'rk'),
    'annoy': ('irritated and impatient', 'exasperated and irritated', 'more irritated', dict(irrit=1.3, anger=.6, val=-.6, harsh=.5), 1, 1.5, .95, ''),
    'disgust': ('disgusted and contemptuous', 'revolted, full of contempt', 'more contemptuous', dict(disgust=1.1, contempt=1.1, val=-.9, harsh=.5), .5, 0, 1, ''),
    'bitter': ('bitter and resentful', 'deeply bitter', 'more bitter', dict(bitter=1.3, sour=.7, contempt=.6, val=-.8), 0, 0, 1.05, ''),
    'command': ('commanding and authoritative', 'firm, commanding authority', 'more commanding', dict(dom=1.1, auth=1, hes=-.7, aro=.6, attack=.5), 2, 1.5, 1, ''),
    'resolve': ('determined and firm', 'deeply determined and firm', 'more determined', dict(hes=-.8, dom=.7, auth=.6, doubt=-.6, hum=-.5), .5, .5, 1, ''),
    'solemn': ('solemn and grave', 'deeply solemn and grave', 'more solemn', dict(hum=-.9, auth=.5, dom=.4, val=-.5, aro=-.4), 0, -1, 1.08, ''),
    'awe': ('awed, full of wonder', 'overwhelmed with awe and wonder', 'more awed', dict(awe=1.3, surprise=.7, expr=.4, val=.3), 0, 1, 1.1, ''),
    'surprise': ('surprised', 'astonished, in disbelief', 'more surprised', dict(surprise=1.4, aro=.9, expr=.5), 1.5, 3, 1, ''),
    'curious': ('curious and intrigued', 'intensely curious and intrigued', 'more curious', dict(interest=1.1, expr=.5, surprise=.3), 0, 1, 1, ''),
    'confuse': ('confused and puzzled', 'bewildered and confused', 'more confused', dict(confus=1.3, doubt=.8, hes=.6), 0, 1.5, 1.05, ''),
    'nervous': ('nervous and anxious', 'anxious and flustered', 'more nervous', dict(tens=.8, fear=.7, hes=.8, doubt=.5, val=-.5), -.5, 1.5, 1, ''),
    'fear': ('frightened', 'frightened and alarmed', 'more frightened', dict(fear=1.4, distress=1, breath=.7, helpless=.6, val=-.8), .5, 3, .95, 'rk'),
    'urgent': ('urgent and pressing', 'urgent and insistent', 'more urgent', dict(aro=1, tens=.9, attack=.8, tempo=.6, hum=-.5), 1.5, 3, .9, 'r'),
    'plead': ('pleading', 'pleading earnestly', 'more desperate', dict(helpless=1, distress=1, tens=.7, aro=.6, vuln=.6, breath=.5), 0, 2.5, 1, 'rk'),
    'sad': ('sad and sorrowful', 'deeply sad, voice heavy with sorrow', 'sadder', dict(sad=1.2, val=-.9, vuln=.8, aro=-.6, attack=-.6, tired=.5), -1.5, -1, 1.12, 's'),
    'grief': ('grieving, heartbroken', 'heartbroken, deeply sorrowful', 'more heartbroken', dict(sad=1.4, distress=.8, val=-1, vuln=1, affect=.5), -1, 0, 1.18, 'rks'),
    'guilt': ('guilty and ashamed', 'consumed by guilt and shame', 'more ashamed', dict(shame=1.3, sad=.7, val=-.9, vuln=.6), -1, -.5, 1.05, ''),
    'weary': ('weary and tired', 'utterly exhausted and drained', 'wearier', dict(tired=1.4, aro=-.6, disapp=.6, vuln=.5), -1.5, -1, 1.12, 's'),
    'pain': ('in pain, strained', 'strained with pain', 'more pained', dict(pain=1.4, distress=1.1, val=-1, tens=.7, breath=.6), 0, 2, 1.15, 'rks'),
    'tense': ('tense and on edge', 'intensely tense, suspenseful', 'more tense', dict(tens=1.1, fear=.5, val=-.6, hum=-.6, aro=.4), 0, 1, 1, ''),
    'dread': ('ominous, filled with dread', 'heavy with dread and foreboding', 'more ominous', dict(fear=.8, malice=.6, val=-.8, hum=-.8, cold=.5), -1, -1, 1.1, 's'),
    'cold': ('cold and detached', 'ice cold and unfeeling', 'colder', dict(cold=1, detach=.8, numb=.5, expr=-.4, val=-.6, hum=-.6), 0, -1, 1.03, 'f'),
    'flat': ('flat, emotionless monotone', 'completely flat, toneless monotone', 'flatter', dict(expr=-1.4, detach=1, numb=.8), 0, 0, 1, 'f'),
}

# The script's own tags, for any line without written direction.
FROM = dict(calm='calm', warm='warm', joy='joy', wry='wry', angry='anger', cold='cold', sad='sad', grief='grief', fear='fear', awe='awe', tense='tense',
            urgent='urgent', weary='weary', grave='solemn', sly='sly', tender='tender', curious='curious', fierce='resolve', hushed='think', pain='pain', plain='calm')

# Respellings for the performer. A final -e in Karhidish is sounded.
SAY = {
    'Ai': 'Eye', 'rem ir': 'rem eer', 'Karhide': 'Kar-hide', 'Karhidish': 'Kar-hiddish', 'Karhiders': 'Kar-hiders', 'Orgoreyn': 'Orgorain', 'Orgoreyns': 'Orgorains',
    'Ekumen': 'Eckumen', 'Erhenrang': 'Errenrang', 'Meshe': 'Meshay', 'Tibe': 'Teebay', 'Faxe': 'Faxay', 'Obsle': 'Obslay', 'Yegey': 'Yeggay', 'Estre': 'Estray',
    'Hode': 'Hoday', 'Ashe': 'Ashay', 'Ipe': 'Eepay', 'Cime': 'Seemay', 'Slose': 'Slosay', 'Sorve': 'Sorvay', 'Harge': 'Hargay', 'Charuthe': 'Charoothay',
    'Pethethe': 'Pethethay', 'Udenushreke': 'Oodenushrekay', 'Dremegole': 'Dremmagolay', 'Grende': 'Grenday', 'Harmes': 'Harmess', 'Gaum': 'Gowm', 'Ey': 'Ay',
    'Rer': 'Rare', 'Otie': 'Otee', 'Sheney': 'Shennay', 'Siuwensin': 'See-oo-wensin', 'Shusgis': 'Shoosgis', 'Tuerresh': 'Too-erresh', 'Thessicher': 'Thessiker',
    'Osnoriner': 'Osnorriner', 'kyorremy': 'kyorremmy', 'dothe': 'dothay', 'Nusuth': 'Noosooth', 'pesthry': 'pesstry', 'Pesthry': 'Pesstry', 'thore': 'thor',
    'Yomesh': 'Yo-mesh', 'Yomeshta': 'Yomeshta', 'Handdara': 'Handarra', 'Kuseben': 'Kooseben', 'Pulefen': 'Poolefen', 'Susmy': 'Soosmee', 'gossiwors': 'gossy-wors',
    'Kadik': 'Kaddik', 'somer': 'soamer', 'Gde': 'Guh-day', 'Mr.': 'Mister', 'L': 'ell', 'Unshadow': 'Un-shadow', 'Hain': 'Hane', 'Hainish': 'Haynish',
    'Chenewich': 'Chennawitch', 'Orhoch': 'Orhock', 'Mavriva': 'Mavreeva', 'Geganner': 'Gheganner', 'Chiffewar': 'Chiffawar', 'Stabile': 'Staybile',
    'Stabiles': 'Staybiles', 'Edondurath': 'Edondoorath', 'Ollul': 'Ollool', 'Arek': 'Arrek', 'Therem': 'Therrem', 'Genry': 'Jenry', 'Genly': 'Jenly',
    'Turuf': 'Tooroof', 'Tiena': 'Tee-enna', 'Esagel': 'Essagel', 'Thangering': 'Thangerring', 'Gethenian': 'Gethennian', 'Ennoch': 'Ennock',
    'Harhahad': 'Har-hahad', 'Odarhad': 'Odar-had', 'Ebos': 'Ebbos', 'draughts': 'drafts',
}

# Words the recogniser cannot be expected to spell.
NAMES = set('''Ai Arek Argaven Arhad Ariskostor Asen Ashe Asra Benth Berosty Charuthe Chenewich Chiffewar Cime Commensal Commensality Commensals
Dremegole Drumner Ebos Edondurath Ekumen Emran Ennoch Erhenrang Esagel Esherhoth Eskar Estraven Estre Ethwen Ey Faxe Foreth Gaum Gde Geganner Genly Genry
Gethen Gethenian Getheren Gobrin Goss Grende Guthen Haharath Hain Hainish Handdara Harge Harhahad Harmes Harth Herbor Hode Ipe Kadik Kargav Karhide Karhiders
Karhidish Kerm Kostor Kuseben Mavriva Mersen Meshe Mishnory Nim Nimmer Nusuth Obsle Odarhad Odren Odstreth Ollul Ong Oppong Orgoreyn Orgoreyns Orgota Orhoch
Ornen Osnoriner Otherhord Otie Ovord Passerer Pemmer Pering Pesthry Pethethe Pulefen Remny Rer Sarf Sassinoth Sastrugi Sess Shath Shelt Sheney Shorth Shusgis
Sinoth Siuwensin Slose Sorve Stabile Stabiles Stok Stokven Streth Susmy Terra Thanern Thangering Thener Therem Thern Thessicher Tibe Tiena Tormenbod Tot
Tuerresh Turuf Udenushreke Unshadow Wehoth Yegey Yomesh Yomeshta Zanies Indwellers ansible beryls commensalities dothe gossiwors hemmen hemmens kemmer
kemmering kyorremy pesthry rem ir serem shifgrethor somer thangen thore mindspeech'''.split())
