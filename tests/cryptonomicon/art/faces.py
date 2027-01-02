# Facial shapes mixed from Rocketbox's visemes and ARKit keys, shared by the cast tools.
def both(a, b, w=1.0): return {a: w, b: w}
SHAPES = {
    'aa': {'AA_VI_10_aa': 1}, 'ee': {'AA_VI_11_E': 1}, 'oh': {'AA_VI_13_O': 1}, 'oo': {'AA_VI_14_U': 1},
    'mm': {'AA_VI_01_PP': 1}, 'ff': {'AA_VI_02_FF': 1}, 'ss': {'AA_VI_07_SS': 1}, 'ch': {'AA_VI_06_CH': 1},
    'blink': both('AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight'),
    'smile': {**both('AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight'), **both('AK_07_CheekSquintLeft', 'AK_08_CheekSquintRight', .6)},
    'frown': {**both('AK_30_MouthFrownLeft', 'AK_31_MouthFrownRight'), 'AK_42_MouthShrugLower': .4},
    'browDown': {**both('AK_01_BrowDownLeft', 'AK_02_BrowDownRight'), **both('AK_50_NoseSneerLeft', 'AK_51_NoseSneerRight', .25)},
    'browUp': {**both('AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight'), 'AK_03_BrowInnerUp': .6},
    'worry': {'AK_03_BrowInnerUp': 1, **both('AK_01_BrowDownLeft', 'AK_02_BrowDownRight', .3)},
    'squint': both('AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight'),
    'wide': both('AK_21_EyeWideLeft', 'AK_22_EyeWideRight'),
    'smirk': {'AK_44_MouthSmileLeft': .9, 'AK_28_MouthDimpleLeft': .6, 'AK_19_EyeSquintLeft': .3},
    'press': {**both('AK_36_MouthPressLeft', 'AK_37_MouthPressRight'), 'AK_40_MouthRollLower': .4},
}
# the source shapes are timid; a weight of one should read clearly
GAIN = {'aa': .7, 'ee': 1.3, 'oh': 1.0, 'oo': 2.0, 'mm': 1.2, 'ff': 1.1, 'ss': 1.4, 'ch': 1.1, 'blink': 1.0, 'smile': 1.6, 'frown': 1.9, 'browDown': 1.7,
        'browUp': 1.6, 'worry': 1.3, 'squint': 2.4, 'wide': 2.0, 'smirk': 1.9, 'press': 1.3}
