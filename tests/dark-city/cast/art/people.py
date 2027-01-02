"""Faces built on the scanned head (gface.py). `photo` names an invented adult of the Synthetic Identity Faces set."""
from gface import push

G = {}
HERO = dict(res=2048, nres=2048, mres=1024, q=88, nq=80)
MID = dict(res=1024, nres=1024, mres=512, q=80, nq=70)
LOW = dict(res=512, nres=512, mres=256, q=80)


def face(n, fr='m', photo=None, tier=MID, **kw): G[n] = dict(fr=fr, photo=photo, **{**tier, **kw})


face('john', photo='b_id0053', tier=HERO, hairc='#1e1612', stubble=.08, lash=.7, lipk=.6, adj='chinout=.3 ears=-.8')
face('schreber', photo='id0751', tier=HERO, hairc='#8a7454', scalp=.8, age=.4, crease=.6, bags=.25, pallor=.1, brow='#6e5a40', browk=.8, lash=.6, stubble=.05, adj='ears=.4 cheek=.6 jowl=.4')

# The other route tried: the Vitruvian character, shaped by its morphs and wearing its own maps.
ALT = {
    'john': dict(fr='m', vit={'Gender_Male': 1, 'Jaw_Mandible': .4, 'Jaw_Width': .4, 'Jaw_Definition': .6, 'Chin_Portrusion': .3, 'Cheeks_BoneDefinition': .5, 'Cheeks_BuccalFat': -.3, 'Generic_Assymetry': .5},
                 tone='#c49a84', hairc='#1e1612', brow='#2a1e16', bw=1.1, stubble=.3, iris='#5a4a30', lash=.75, **HERO),
    'schreber': dict(fr='m', vit={'Gender_Male': 1, 'Age_Old': .4, 'BodyType_EctoMorph': 1, 'Cheeks_BuccalFat': -.8, 'Chin_Width': -.4, 'Chin_Portrusion': -.4, 'Nose_NoseHeight': .5, 'Eyes_EyeBagsProminence': .8, 'Ears_Potrusion': .5},
                     tone='#c8a898', hairc='#8a7454', scalp=.8, brow='#6e5a40', age=.5, bags=.4, iris='#4a6070', lash=.6, **HERO),
}
