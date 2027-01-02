# Who plays whom. Sources are Microsoft Rocketbox avatars (MIT).
CAST = {
    'deckard': dict(src='Male_Adult_07', hero=1, top=(0.36, 0.30, 0.22), legs=(0.16, 0.15, 0.14)),
    'iran': dict(src='Female_Adult_14', lashes=0.8, hero=1, top=(0.42, 0.36, 0.44)),
    'barbour': dict(src='Male_Adult_14'),
    'bryant': dict(src='Male_Adult_08', hero=1, hair=(0.36, 0.15, 0.06), top=(0.40, 0.36, 0.28), legs=(0.17, 0.16, 0.15), waist=0.86),
    'marsten': dict(src='Female_Adult_01', lashes=0.8, hair=(0.62, 0.28, 0.10), top=(0.25, 0.38, 0.36), legs=(0.16, 0.16, 0.18), waist=0.86),
    'rachael': dict(src='Female_Adult_09', lashes=0.8, clean=1, hair=(0.07, 0.06, 0.06), top=(0.32, 0.32, 0.34), legs=(0.10, 0.10, 0.11), hero=1),
    'eldon': dict(src='Male_Adult_03'),
    'isidore': dict(src='Medical_Male_01', hero=1),
    'sloat': dict(src='Gardener_Male_01', desat=0.9, gloves=1),
    'milt': dict(src='Male_Adult_13', top=(0.24, 0.28, 0.34), flat=0.12, even=1, skinprot=0, legs=(0.17, 0.17, 0.18), waist=0.86),
    'pilsen': dict(src='Female_Adult_02', lashes=0.8, top=(0.40, 0.33, 0.30), legs=(0.2, 0.19, 0.2), waist=0.9),
    'polokov': dict(src='Male_Adult_05', top=(0.26, 0.22, 0.18), flat=0.3, legs=(0.15, 0.14, 0.13), hero=1),
    'luba': dict(src='Female_Adult_15', lashes=0.8, top=(0.60, 0.46, 0.22), legs=(0.14, 0.12, 0.11), skinprot=0, hero=1),
    'crams': dict(src='Police_Male_03', top=(0.12, 0.16, 0.30), legs=(0.10, 0.12, 0.22), flat=0.6),
    'garland': dict(src='Business_Male_03', hero=1),
    'resch': dict(src='Male_Adult_02', beard=1.0, top=(0.20, 0.20, 0.19), legs=(0.15, 0.14, 0.13), waist=0.84, hero=1),
    'roy': dict(src='Male_Adult_20', top=(0.42, 0.38, 0.32), legs=(0.22, 0.20, 0.17), hero=1),
    'irmgard': dict(src='Female_Adult_13', lashes=0.8, top=(0.45, 0.16, 0.14), legs=(0.16, 0.14, 0.15), waist=0.86, hero=1),
    'buster': dict(src='Business_Male_01'),
    'vera': dict(src='Business_Female_01', lashes=0.8, hero=1),
    'agnes': dict(src='Business_Female_02', lashes=0.8),
    'tomas': dict(src='Male_Adult_12', hero=1),
    'otto': dict(src='Business_Male_04'),
    'kenji': dict(src='Male_Adult_10', top=(0.22, 0.25, 0.30), flat=0.4, legs=(0.15, 0.15, 0.17), waist=0.84),
}

# name: (source clip, start frame, length in 30fps frames or 0, sample fps, close the loop)
CLIPS = {
    'idle': ('idle_neutral_01', 0, 300, 10, True),
    'talk': ('gestic_talk_neutral_01', 60, 300, 12, True),
    'nervous': ('idle_nervous_01', 0, 240, 10, True),
    'sit': ('sit_table_idle_neutral_01', 0, 300, 10, True),
    'chair': ('sit_chair_idle_neutral_01', 0, 240, 10, True),
    'walk': ('walk_neutral', 0, 0, 30, True),
}

SHAPES = {
    'blink': {'AU_45_Blink': 1},
    'squint': {'AU_44_Squint': 1, 'AU_07_LidTightener': 0.6},
    'wide': {'AU_05_UpperLidRaiser': 1.3},
    'browDown': {'AU_04_BrowLowerer': 0.6},
    'browUp': {'AU_01_InnerBrowRaiser': 1},
    'browOut': {'AU_02_OuterBrowRaiser': 0.8},
    'browOne': {'AU_02_L_OuterBrowRaiser': 0.8},
    'cheek': {'AU_06_CheekRaiser': 1},
    'sneer': {'AU_09_NoseWrinkler': 1},
    'smile': {'AU_12_LipCornerPuller': 1.3},
    'smirk': {'AU_12_L_LipCornerPuller': 1.3},
    'frown': {'AU_15_LipCornerDepressor': 1.3},
    'press': {'AU_24_LipPressor': 1, 'AU_17_ChinRaiser': 0.5},
    'stretch': {'AU_20_LipStretcher': 1},
    'jaw': {'AU_26_JawDrop': 1.3},
    'aa': {'AA_VI_10_aa': 0.8},
    'oh': {'AA_VI_13_O': 1},
    'ee': {'AA_VI_11_E': 1},
    'mm': {'AA_VI_01_PP': 1},
    'ff': {'AA_VI_02_FF': 1},
    'lookDown': {'AU_64_EyesDown': 1},
    'lookUp': {'AU_63_EyesUp': 1},
}

RELAX = {'AA_VI_01_PP': 0.7, 'AU_41_LidDroop': 0.3}
