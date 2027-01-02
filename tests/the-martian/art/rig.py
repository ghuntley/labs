"""Shared skeleton for every character (Microsoft Rocketbox biped, reduced)."""
BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'MJaw']
PARENT = {'Pelvis': None, 'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck', 'MJaw': 'Head'}
for s in 'LR':
    chain = [(f'{s} Clavicle', 'Spine2'), (f'{s} UpperArm', f'{s} Clavicle'), (f'{s} Forearm', f'{s} UpperArm'), (f'{s} Hand', f'{s} Forearm'),
             (f'{s} Finger0', f'{s} Hand'), (f'{s} Finger1', f'{s} Hand'), (f'{s} Finger2', f'{s} Hand'), (f'{s} Finger21', f'{s} Finger2'),
             (f'{s} Thigh', 'Pelvis'), (f'{s} Calf', f'{s} Thigh'), (f'{s} Foot', f'{s} Calf'), (f'{s} Toe0', f'{s} Foot')]
    for b, p in chain: BONES.append(b); PARENT[b] = p
BI = {b: i for i, b in enumerate(BONES)}


def owner(name):
    """Map any source bone to the reduced bone that carries its weights."""
    n = name.replace('Bip01 ', '')
    if n in BI: return n
    if 'Finger' in n:
        s, f = n[0], n.split('Finger')[1]
        if f[0] == '0': return f'{s} Finger0'
        if f[0] == '1': return f'{s} Finger1'
        if len(f) == 1: return f'{s} Finger2'
        return f'{s} Finger21'
    if n in ('MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom'): return 'MJaw'
    return 'Head'
