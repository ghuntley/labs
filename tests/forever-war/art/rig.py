# The shared 26-bone humanoid rig. Model space: +y up, facing +z, left side +x.
import re
BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head',
         'clavL', 'uaL', 'faL', 'handL', 'fingL', 'fing2L',
         'clavR', 'uaR', 'faR', 'handR', 'fingR', 'fing2R',
         'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24]
B = {b: i for i, b in enumerate(BONES)}
SRC = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'chest2': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    SRC.update({'clav' + s: f'{s} Clavicle', 'ua' + s: f'{s} UpperArm', 'fa' + s: f'{s} Forearm', 'hand' + s: f'{s} Hand',
                'fing' + s: f'{s} Finger2', 'fing2' + s: f'{s} Finger21',
                'th' + s: f'{s} Thigh', 'sh' + s: f'{s} Calf', 'ft' + s: f'{s} Foot', 'toe' + s: f'{s} Toe0'})
REV = {v: B[k] for k, v in SRC.items()}


def fold(name):
    n = name.replace('Bip01 ', '')
    if n in REV:
        return REV[n]
    m = re.match(r'([LR]) Finger(\d)(\d?)', n)
    if m:
        s, f, k = m.groups()
        if f == '0':
            return B['hand' + s]
        return B[('fing2' if k else 'fing') + s]
    if 'Toe' in n:
        return B['toe' + n[0]]
    return B['head']


# Face bones, children of the head on human figures only: jaw, upper eyelids, brows.
FACE = ['jaw', 'lids', 'brows']


def face(name):
    """(index into FACE, share of the weight that follows it) for a facial bone."""
    n = name.replace('Bip01 ', '')
    if n in ('MJaw', 'MBottomLip', 'MTongue') or n.endswith('MouthBottom'):
        return 0, 1.0
    if n.endswith('MouthCorner'):
        return 0, 0.45
    if n.endswith('Masseter'):
        return 0, 0.3
    if n.endswith('EyeBlinkTop'):
        return 1, 1.0
    if n.endswith('Eyebrow'):
        return 2, 1.0
    return -1, 0.0
