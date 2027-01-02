"""The people in the crowd library.

(id, Rocketbox avatar, tags, options)
Tags drive casting in crowd/kinds.js. Options steer garment segmentation and surface response:
  rough: roughness of the top / legs; acc: 'tie' | 'auto' | 'rest' | 'none'; one: a single garment.
"""
SUIT = dict(acc='tie', noskin=1, rough=(0.78, 0.8), whites=1)
FSUIT = dict(noskin=1, rough=(0.76, 0.78))
CAS = dict(rough=(0.85, 0.88))
SHIRT = dict(noskin=1, rough=(0.78, 0.8))
KNIT = dict(noskin=1, rough=(0.92, 0.85))
LEATHER = dict(noskin=1, rough=(0.48, 0.85))

def o(base, **k): return {**base, **k}

ROSTER = [
    # tailoring
    ('suit1', 'Business_Male_01', 'm suit dark', SUIT),
    ('suit2', 'Business_Male_02', 'm suit', SUIT),
    ('suit3', 'Business_Male_03', 'm suit dark', SUIT),
    ('suit4', 'Business_Male_05', 'm suit dark', o(SUIT, accshirt=1, whites0=0.04)),
    ('vest1', 'Business_Male_04', 'm vest bald older', o(SUIT, bald=1, acc='none', sleeves=1, whites=0)),
    ('shirt1', 'Business_Male_06', 'm shirt', o(SHIRT, acc='none')),
    ('shirt2', 'Business_Male_07', 'm shirt bald older', o(SHIRT, bald=1, acc='tie')),
    ('shirt3', 'Male_Adult_08', 'm shirt', o(SHIRT, acc='none')),
    ('fsuit1', 'Business_Female_01', 'f suit dark', o(FSUIT, whites=1, acc='none')),
    ('fsuit2', 'Business_Female_02', 'f suit', o(FSUIT, glasses=1)),
    ('fsuit3', 'Business_Female_03', 'f suit skirt', o(FSUIT, noskin=0, skinonly=['shin', 'thigh'], loy0=0.55, loy1=0.85, acc='none')),
    ('fsuit4', 'Business_Female_04', 'f suit dark', FSUIT),
    ('fblazer1', 'Female_Adult_09', 'f suit blazer', o(FSUIT)),
    ('fblazer2', 'Female_Adult_14', 'f blazer', o(FSUIT, acc='none')),
    ('fblazer3', 'Female_Adult_05', 'f blazer', o(FSUIT, rough=(0.75, 0.88))),
    ('fblazer4', 'Female_Adult_15', 'f blazer skirt', o(FSUIT, noskin=0, skinonly=['shin'], boots=0.42, loy0=0.55, loy1=0.85, acc='none')),
    ('fblazer5', 'Female_Adult_07', 'f blazer', o(FSUIT, boots=0.4, loy0=0.5, loy1=0.8, rough=(0.6, 0.85))),
    ('fdress1', 'Female_Adult_11', 'f dress', dict(one=1, skinonly=['shin', 'thigh'], boots=0.4, acc='none', rough=(0.8, 0.8))),
    ('fshirt1', 'Female_Adult_02', 'f shirt skirt', dict(skinonly=['shin', 'thigh'], loy0=0.55, loy1=0.85, acc='none', rough=(0.78, 0.8))),
    ('fshirt2', 'Female_Adult_01', 'f shirt casual', o(CAS, noskin=1, acc='none')),
    ('fvest1', 'Female_Adult_13', 'f casual blonde', dict(skinonly=['uarm', 'farm'], acc='none', rough=(0.85, 0.88))),
    # everyday
    ('coat1', 'Male_Adult_03', 'm coat older casual', o(KNIT, rough=(0.88, 0.8), grey=1)),
    ('jacket1', 'Male_Adult_07', 'm jacket', o(CAS, noskin=1, rough=(0.6, 0.88))),
    ('jacket2', 'Male_Adult_04', 'm jacket casual', o(CAS, noskin=1, rough=(0.6, 0.88))),
    ('jacket3', 'Male_Adult_12', 'm jacket casual', o(CAS, noskin=1, tol=20)),
    ('jacket4', 'Male_Adult_05', 'm jacket older', o(CAS, noskin=1, acc='rest')),
    ('knit1', 'Male_Adult_02', 'm knit', o(KNIT, acc='none')),
    ('knit2', 'Male_Adult_20', 'm knit', o(KNIT, acc='none')),
    ('knit3', 'Male_Adult_06', 'm knit casual', o(KNIT, acc='none')),
    ('knit4', 'Male_Adult_13', 'm knit older', o(KNIT, acc='none', pattern=1, fill=0.5)),
    ('shirt4', 'Male_Adult_14', 'm shirt casual older', o(SHIRT, acc='none')),
    ('tee1', 'Male_Adult_09', 'm tee heavy', dict(skinonly=['uarm', 'farm'], acc='none', fill=0.6, rough=(0.88, 0.88))),
    ('tee2', 'Male_Adult_16', 'm tee', dict(skinonly=['uarm', 'farm'], acc='none', fill=0.6, rough=(0.88, 0.88))),
    ('tee3', 'Male_Adult_11', 'm tee', dict(skinonly=['uarm', 'farm'], acc='none', rough=(0.88, 0.88))),
    ('plaid1', 'Delivery_Male_01', 'm work casual', o(CAS, noskin=1, pattern=1, fill=0.5, acc='none')),
    ('work1', 'Wood_Male_01', 'm work casual', o(CAS, noskin=1, acc='none', hat=1, fixed=1)),
    ('ftee1', 'Female_Adult_08', 'f tee', dict(skinonly=['uarm', 'farm'], acc='none', fill=0.6, rough=(0.88, 0.88))),
    ('ftee2', 'Female_Adult_17', 'f tee blonde', dict(skinonly=['uarm', 'farm'], acc='none', rough=(0.88, 0.88))),
    ('ftop1', 'Female_Adult_03', 'f top', dict(skinonly=['uarm', 'farm', 'torso', 'head'], acc='none', rough=(0.6, 0.8))),
    ('fjacket1', 'Female_Adult_04', 'f jacket blonde', o(LEATHER, boots=0.42, loy0=0.5, loy1=0.8, acc='none')),
    ('fhood1', 'Female_Adult_12', 'f jacket casual', o(CAS, skinonly=['shin'], acc='none', fill=0.6)),
    ('chef1', 'Chef_Female_01', 'f work chef', dict(one=1, noskin=1, acc='none', bald=1, fixed=1, rough=(0.85, 0.85))),
    ('fparty1', 'Female_Party_02', 'f party skirt', dict(skinonly=['uarm', 'farm', 'shin', 'thigh'], pattern=1, fill=0.5, loy0=0.7, loy1=0.9, acc='none', rough=(0.55, 0.5))),
]

# Heads borrowed from other avatars. Every head above is also built on its own under the same id.
# (id, Rocketbox avatar, tags, options). `nohat` drops loose pieces such as caps; `grey` takes the colour out of hair.
HEADS = [
    ('hm1', 'Police_Male_07', 'm beard', {}),
    ('hm2', 'Medical_Male_01', 'm', {}),
    ('hm3', 'Sports_Male_01', 'm', {}),
    ('hm4', 'Sports_Male_03', 'm long', {}),
    ('hm5', 'Sports_Male_04', 'm', {}),
    ('hm7', 'Construction_Male_08', 'm', {}),
    ('hm9', 'Pilot_Male_03', 'm older bald', dict(nohat=1, bald=1)),
    ('hf1', 'Sports_Female_02', 'f', {}),
    ('hf2', 'Medical_Female_03', 'f', {}),
    ('hf3', 'Sports_Female_01', 'f blonde', {}),
]
