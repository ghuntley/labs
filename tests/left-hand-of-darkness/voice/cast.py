"""Voices and direction for every speaking part.

Each voice is an original blend of the synthetic voices shipped with ZONOS3-Mini,
shaped along its identity, pitch and texture axes. Gethenian parts sit between
the usual masculine and feminine registers, as the book describes them.
"""

# name: (blend, shape)
# shape keys: g gender (+ feminine), a age, p pitch, r range, deep, husky, raspy, soft, auth, bright, and accent names
CAST = {
    'genly': ({'Wyatt': .65, 'Jett': .35}, dict(a=-.6, auth=1.2, r=.6, p=.3)),
    'estraven': ({'Imogen': .55, 'Cillian': .3, 'Rupert': .15}, dict(husky=1.6, auth=1.5, soft=.8, r=.8, p=.4)),
    'argaven': ({'Rupert': .6, 'Jett': .4}, dict(g=.5, p=1.4, bright=2.2, raspy=1.2, r=1.5, a=.6)),
    'tibe': ({'Rupert': .75, 'Imogen': .25}, dict(a=1.0, husky=1.5, bright=1, p=.6, british=.8)),
    'faxe': ({'Imogen': .45, 'Cillian': .35, 'Savannah': .2}, dict(soft=2, a=-.4, p=.2, r=.2)),
    'ashe': ({'Imogen': .6, 'Wyatt': .2, 'Savannah': .2}, dict(soft=1.8, a=-.4, husky=.8)),
    'obsle': ({'Thaddeus': .6, 'Imogen': .4}, dict(a=1.1, deep=1.5, raspy=1.2, r=1.2, p=.8)),
    'yegey': ({'Savannah': .55, 'Rupert': .45}, dict(bright=1.5, p=.3, r=.8)),
    'shusgis': ({'Jett': .4, 'Thaddeus': .45, 'Imogen': .15}, dict(a=1.2, r=1.2, deep=1.5, g=.3)),
    'slose': ({'Willow': .4, 'Cillian': .4, 'Imogen': .2}, dict(a=-.8, p=.8, r=1.5, auth=1.5)),
    'gaum': ({'Savannah': .6, 'Wyatt': .4}, dict(husky=2.2, soft=1.5, a=-.6)),
    'host': ({'Imogen': .6, 'Cillian': .4}, dict(a=1.2, r=1.5, irish=.8)),
    'goss': ({'Cillian': .55, 'Savannah': .45}, dict(a=-1.2, r=.8)),
    # tellers
    'teller': ({'Cillian': .7, 'Imogen': .3}, dict(a=1.8, raspy=1.2, deep=1, irish=1)),
    'chorhawa': ({'Imogen': .6, 'Thaddeus': .4}, dict(a=2, raspy=1.5, husky=1.5, welsh=1, r=1)),
    'oppong': ({'Imogen': .7, 'Savannah': .3}, dict(a=.4, auth=1.5, p=-.3)),
    'tuhulme': ({'Thaddeus': .7, 'Rupert': .3}, dict(auth=3, deep=2, a=1)),
    'myth': ({'Morgana': .5, 'Wyatt': .5}, dict(deep=2, a=1.2, husky=1.5)),
    # tale parts
    'getheren': ({'Cillian': .6, 'Savannah': .4}, dict(a=-1, r=.8)),
    'hode': ({'Willow': .6, 'Cillian': .4}, dict(soft=2.5, p=-.5, r=.5)),
    'berosty': ({'Thaddeus': .6, 'Cillian': .25, 'Imogen': .15}, dict(auth=2.5, raspy=1, r=1.2)),
    'odren': ({'Imogen': .6, 'Wyatt': .4}, dict(a=1.4, auth=2, r=-.5)),
    'herbor': ({'Wyatt': .4, 'Imogen': .6}, dict(soft=1.5, a=-.3)),
    'arek': ({'Cillian': .55, 'Imogen': .45}, dict(a=-1.2, p=.6, r=.8)),
    'stokven': ({'Rupert': .5, 'Savannah': .5}, dict(a=-.6, husky=1)),
    'young': ({'Cillian': .5, 'Imogen': .3, 'Jett': .2}, dict(a=-1.3, auth=1)),
    'meshe': ({'Rupert': .5, 'Willow': .3, 'Imogen': .2}, dict(soft=2, auth=1.5, r=.5)),
    'poor': ({'Jett': .5, 'Cillian': .3, 'Savannah': .2}, dict(raspy=1, welsh=1)),
    'edondurath': ({'Thaddeus': .8, 'Morgana': .2}, dict(deep=3.5, raspy=2, p=-1.5)),
    'last': ({'Willow': .5, 'Wyatt': .5}, dict(a=-1, r=.8)),
    # others
    'inspector': ({'Rupert': .55, 'Imogen': .3, 'Cillian': .15}, dict(r=-1, bright=1.5, auth=1.5)),
    'asra': ({'Cillian': .6, 'Imogen': .2, 'Wyatt': .2}, dict(a=1.3, husky=2, soft=1.5, welsh=.8)),
    'sorve': ({'Cillian': .5, 'Imogen': .5}, dict(a=-1.6, husky=1, r=1)),
    'esvans': ({'Wyatt': .6, 'Imogen': .4}, dict(a=2, raspy=2, deep=1.5, r=-.8)),
    'herald': ({'Thaddeus': .8, 'Imogen': .2}, dict(auth=3)),
    'guard': ({'Wyatt': .6, 'Cillian': .4}, dict(raspy=1.5, r=-.5, australian=.8)),
    'heohhew': ({'Savannah': .8, 'Imogen': .2}, dict(auth=1.5, a=.3)),
    'child': ({'Sakura': .6, 'Savannah': .4}, dict(a=-2, p=.5)),
    'stabile': ({'Imogen': .5, 'Thaddeus': .5}, dict(a=.8, auth=1.5)),
    'nim': ({'Jett': .4, 'Wyatt': .6}, dict(a=-.5, p=.5)),
    'mavriva': ({'Cillian': .6, 'Thaddeus': .4}, dict(a=2, raspy=2.2, scottish=1.2)),
    'sarf': ({'Wyatt': .6, 'Rupert': .4}, dict(r=-1.5, auth=2, p=-.5)),
    'healer': ({'Savannah': .5, 'Wyatt': .3, 'Cillian': .2}, dict(a=-1, soft=2)),
    'driver': ({'Cillian': .7, 'Jett': .3}, dict(a=.6, r=1.2, husky=1)),
    'cook2': ({'Imogen': .5, 'Cillian': .3, 'Thaddeus': .2}, dict(a=1, r=1.2, irish=1)),
    'tree': ({'Morgana': .6, 'Thaddeus': .4}, dict(deep=2.5, soft=1.5, p=-1)),
}

# Minor parts draw from a pool of further blends, fixed per name.
POOL = [
    ({'Rupert': .5, 'Cillian': .3, 'Savannah': .2}, dict(a=.5, husky=1)),
    ({'Imogen': .6, 'Jett': .4}, dict(a=.3, r=.8)),
    ({'Wyatt': .5, 'Imogen': .5}, dict(raspy=1, a=.8)),
    ({'Savannah': .5, 'Thaddeus': .5}, dict(a=-.5, p=.3)),
    ({'Jett': .6, 'Imogen': .4}, dict(auth=1.5, a=.5)),
    ({'Cillian': .5, 'Willow': .5}, dict(r=1, husky=1.2)),
    ({'Thaddeus': .5, 'Rupert': .3, 'Savannah': .2}, dict(a=1.5, deep=1)),
    ({'Savannah': .6, 'Rupert': .2, 'Wyatt': .2}, dict(a=1, soft=1)),
    ({'Rupert': .7, 'Wyatt': .3}, dict(bright=1.5, auth=2)),
    ({'Imogen': .7, 'Thaddeus': .3}, dict(a=1.6, husky=1.5)),
]
FIXED = {'villager': 1, 'villager2': 0, 'prisoner': 3, 'prisoner2': 2, 'hearthman': 4, 'hearthman2': 6, 'shape': 2, 'shape2': 5, 'shape3': 7,
         'alshel': 8, 'yemenbey': 6, 'kaharosile': 4, 'mersen': 0, 'elder3': 9, 'physician': 6, 'captain': 8, 'thessicher': 5, 'dead': 2,
         'haharath': 3, 'examiner': 5, 'radio': 7, 'mason': 6, 'crowd': 4, 'aide': 8, 'doctor': 2, 'traveller': 0, 'cook': 7, 'mate': 4,
         'clerk': 3, 'warder': 8, 'raider': 6, 'worker': 1, 'trader': 9, 'oldsorve': 6}

KEYS = dict(g='identity.gender', a='identity.age', p='pitch.pitch', r='pitch.pitch_range', deep='texture.deep', husky='texture.husky',
            raspy='texture.raspy', soft='texture.soft', auth='texture.authoritative', bright='texture.shrill')

# emotion: (raw speaker-emotion doses, hidden controls, loudness offset dB)
EMO = {
    'plain': ({}, {}, 0),
    'calm': ({}, {'emotions.serene': 2.5, 'expressive.expressive': 2}, 0),
    'warm': ({'happy': .4}, {'emotions.content': 1.5, 'mood.valence': 2, 'expressive.expressive': 2}, 0),
    'joy': ({'happy': .8}, {'emotions.happy': 1.8, 'mood.valence': 2, 'expressive.expressive': 2}, 1.5),
    'wry': ({'happy': .7}, {'emotions.happy': 1.2, 'mood.valence': 1.5, 'mood.dominance': 1.5, 'expressive.expressive': 3}, 0),
    'angry': ({'angry': .9}, {'emotions.angry': 1.6, 'mood.valence': -2, 'mood.dominance': 2}, 2.5),
    'cold': ({'disgusted': .6}, {'mood.valence': -2.5, 'mood.arousal': -1.5, 'mood.dominance': 2, 'expressive.expressive': -2}, 0),
    'sad': ({'sad': 1.3}, {'emotions.sad': 4, 'mood.valence': -2}, -1),
    'grief': ({'sad': 1.8}, {'emotions.sad': 5, 'emotions.distressed': 1, 'delivery.tempo': -.25}, -.5),
    'fear': ({'fearful': .9}, {'emotions.scared': 5, 'delivery.tempo': .3}, 1),
    'awe': ({'surprised': 1.0}, {'emotions.surprised': 1.5, 'delivery.whisper': .4, 'delivery.tempo': -.25, 'expressive.expressive': 4}, 0),
    'tense': ({'fearful': .6}, {'emotions.scared': 3, 'mood.valence': -1.5, 'delivery.tempo': .2}, 0),
    'urgent': ({'fearful': .6, 'angry': .4}, {'mood.arousal': 2, 'delivery.tempo': .5, 'delivery.loud': .6}, 2),
    'weary': ({'sad': .8}, {'emotions.disappointed': 2.5, 'mood.arousal': -2.5, 'delivery.tempo': -.25}, -1),
    'grave': ({'sad': .5}, {'mood.valence': -1.5, 'mood.dominance': 2.5, 'mood.articulation': 1}, 0),
    'sly': ({'happy': .6, 'disgusted': .4}, {'emotions.proud': 2, 'mood.dominance': 2, 'expressive.expressive': 4}, 0),
    'tender': ({'happy': .3, 'sad': .4}, {'emotions.adoring': 2.5, 'delivery.whisper': .4, 'mood.valence': 1.5}, -1.5),
    'curious': ({'surprised': .6}, {'emotions.interested': 2.5, 'expressive.expressive': 3.5}, 0),
    'fierce': ({'angry': .8}, {'emotions.angry': 1.2, 'mood.dominance': 3, 'delivery.loud': .8, 'expressive.expressive': 3}, 2.5),
    'hushed': ({}, {'delivery.whisper': 1.1, 'emotions.serene': 2, 'delivery.tempo': -.2}, -3),
    'pain': ({'sad': 1.0, 'fearful': .6}, {'emotions.pained': 3, 'emotions.distressed': 1.5}, .5),
}

SAY = {
    'Ai': 'Eye', 'Estraven': 'Estruven', 'rem': 'remm', 'ir': 'eer', 'Gethen': 'Gethen', 'Gethenian': 'Gethenian', 'Getheren': 'Getheren', 'Karhide': 'Kar-hide',
    'Karhidish': 'Kar-hidish', 'Orgoreyn': 'Orgorrain', 'Orgoreyns': 'Orgorrains', 'Ekumen': 'Eck-you-men', 'Erhenrang': 'Erren-rang',
    'Meshe': 'Meshay', 'Tibe': 'Teebay', 'Faxe': 'Faxay', 'Obsle': 'Obslay', 'Yegey': 'Yeggay', 'Estre': 'Estray', 'Hode': 'Hoday',
    'Ashe': 'Ash', 'Ipe': 'Eepay', 'Cime': 'Seemay', 'Slose': 'Sloze', 'Sorve': 'Sorvay', 'Harge': 'Hargay', 'Charuthe': 'Charoothay',
    'Pethethe': 'Pethethay', 'Udenushreke': 'Ooden-oosh-rekay', 'Dremegole': 'Dremma-goal', 'Gaum': 'Gowm', 'Ey': 'Ay', 'Rer': 'Rare',
    'Otie': 'Ohtee', 'Sheney': 'Shenny', 'Siuwensin': 'See-oo-wensin', 'Shusgis': 'Shoosgis', 'Tuerresh': 'Too-erresh', 'Thessicher': 'Thessiker',
    'Osnoriner': 'Oz-norinner', 'kyorremy': 'kyor-remmy', 'shifgrethor': 'shif-grethor', 'dothe': 'dothay', 'thangen': 'thangen',
    'Nusuth': 'Noo-sooth', 'pesthry': 'pesstry', 'thore': 'thor', 'Yomesh': 'Yo-mesh', 'Yomeshta': 'Yo-meshta', 'Handdara': 'Han-darra',
    'Kuseben': 'Koo-seben', 'Pulefen': 'Pool-effen', 'Susmy': 'Soosmee', 'Streth': 'Streth', 'gossiwors': 'gossy-wors', 'orsh': 'orsh',
    'gichy-michy': 'gitchy mitchy', 'kadik': 'kaddik', 'Kadik': 'Kaddik', 'somer': 'sohmer', 'Gde': 'Guh-day', 'Mr.': 'Mister',
    'L': 'letter ell', 'Unshadow': 'Un-shadow', 'Hain': 'Hane', 'Hainish': 'Haynish', 'Chenewich': 'Chenny-witch', 'Esherhoth': 'Esher-hoth',
    'Orhoch': 'Orhock', 'Mavriva': 'Mavreeva', 'Geganner': 'Geh-ganner', 'Chiffewar': 'Chiffy-war', 'Stabile': 'Staybile', 'Stabiles': 'Staybiles',
    'ansible': 'ansible', 'Edondurath': 'Edon-doo-rath', 'Ollul': 'Ollool', 'Arek': 'Arrek', 'Therem': 'Therrem', 'Genry': 'Jenry', 'Genly': 'Jenly',
}
