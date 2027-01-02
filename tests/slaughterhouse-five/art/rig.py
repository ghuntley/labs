# Shared skeleton for people and animals. Y up, facing +Z, left is +X.
HUMAN = [('hips', 'Pelvis', None), ('spine', 'Spine', 'hips'), ('chest', 'Spine1', 'spine'), ('upper', 'Spine2', 'chest'),
         ('neck', 'Neck', 'upper'), ('head', 'Head', 'neck'), ('jaw', 'MJaw', 'head')]
for s in 'LR':
    HUMAN += [('clav' + s, f'{s} Clavicle', 'upper'), ('arm' + s, f'{s} UpperArm', 'clav' + s), ('fore' + s, f'{s} Forearm', 'arm' + s), ('hand' + s, f'{s} Hand', 'fore' + s)]
for s in 'LR':
    HUMAN += [('thigh' + s, f'{s} Thigh', 'hips'), ('shin' + s, f'{s} Calf', 'thigh' + s), ('foot' + s, f'{s} Foot', 'shin' + s), ('toe' + s, f'{s} Toe0', 'foot' + s)]

BEAST = [('hips', 'Pelvis', None), ('spine', 'Spine1', 'hips'), ('chest', 'Spine2', 'spine'), ('neck', 'Neck1', 'chest'), ('neck2', 'Neck2', 'neck'),
         ('head', 'Head', 'neck2'), ('tail', 'Tail', 'hips'), ('tail2', 'Tail2', 'tail')]
for s in 'LR':
    BEAST += [('arm' + s, f'{s} UpperArm', 'chest'), ('fore' + s, f'{s} Forearm', 'arm' + s), ('hand' + s, f'{s} Hand', 'fore' + s),
              ('thigh' + s, f'{s} Thigh', 'hips'), ('shin' + s, f'{s} Calf', 'thigh' + s), ('foot' + s, f'{s} Foot', 'shin' + s)]
BIRD = [('hips', 'Pelvis', None), ('head', 'Head', 'hips'), ('tail', 'Tail', 'hips')]
