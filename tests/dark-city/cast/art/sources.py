"""Freely licensed sources used by the cast build."""

# MakeHuman community asset packs: folder -> (path on files.makehumancommunity.org, licence)
PACKS = {
    'makehuman_system_assets_cc0': 'asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip',
    'faceunits01': 'functional/faceunits01.zip',
    'visemes02': 'functional/visemes02.zip',
    'hair01': 'asset_packs/hair01/hair01_cc0.zip',
    'hair02': 'asset_packs/hair02/hair02_ccby.zip',
}

# Hairstyles taken from those packs, and the size of the texture kept for each.
HAIRS = {
    'elvs_maxwell_hair': 512, 'short02': 512, 'short04': 512, 'culturalibre_hair_02': 512, 'cortu_short_messy_hair': 512,
    'elvs_adrienne_hair': 512, 'elvs_ashley_may_hair': 512, 'elvs_wavy_bob': 1024, 'toigo_curled_under_bob': 512,
    'toigo_curled_under_bob_with_bangs': 512, 'elvs_50s_updo': 512, 'rehmanpolanski_hair_bun_brown': 512,
    'elvs_short_daisy_hair': 512, 'elvs_daisy_hair': 512, 'cortu_strawberry_cloud_hair': 512, 'ponytail01': 512,
}

# Microsoft Rocketbox (MIT) motion capture.
_BOTH = """walk_neutral_01 walk_fast_01 walk_slow_01 run_neutral run_fast_01 run_slow_01 walk_bruised walk_drunk walk_stroll_01
idle_neutral_01 idle_neutral_02 idle_neutral_03 idle_nervous_01 idle_waiting_01 idle_angry_01 idle_drunk_01 idle_breathe_01
gestic_talk_neutral_01 gestic_talk_neutral_02 gestic_talk_angry_01 gestic_talk_sad_01 gestic_talk_nervous_01 gestic_talk_relaxed_01
gestic_listen_neutral_01 gestic_listen_sad_01 gestic_listen_nervous_01 gestic_thoughtful_01 gestic_shrug_01 gestic_laugh_low gestic_laugh_loud
gestic_listen_accept_01 gestic_listen_deny_01 idle_look_around_01 idle_touch_face_01 idle_scratch_head_01
sit_chair_idle_neutral_01 sit_chair_idle_relaxed_01 sit_chair_gestic_thoughtful sit_table_idle_neutral_01 sit_table_gestic_thoughtful
crouch_idle work_mid work_table documents_idle documents_note documents_check documentfile_idle drink_idle drink_drinking
knock_door wave_01 try_door_inwards trolley_idle listen_door""".split()
CLIPS = [f'{s}_{c}' for s in 'mf' for c in _BOTH] + """m_walk_cool_01 m_walk_neutral_02 m_gestic_talk_self_assured_01 m_gestic_talk_neutral_03
m_hold_bag_idle m_cell_phone_talk_01 m_idle_neutral_04 m_sit_chair_idle_nervous_01 m_idle_waiting_02 m_umbrella_idle_01 m_drunk_gestic_01
f_walk_self-assured f_walk_neutral_02 f_hold_bag_idle_01 f_cell_phone_talk_01 f_gestic_talk_self-assured_01 f_idle_touch_hair_01 f_umbrella_idle_01
f_dancing_affective f_gestic_talk_neutral_03""".split()
RB_REF = {'m': 'Male_Adult_08', 'f': 'Female_Adult_08'}
# Rocketbox heads whose photographic skin detail is borrowed.
RB_HEADS = """Male_Adult_08 Male_Adult_03 Male_Adult_05 Male_Adult_14 Business_Male_04 Business_Male_06 Male_Adult_12 Male_Adult_01
Male_Adult_02 Male_Adult_06 Male_Adult_07 Male_Adult_11 Male_Adult_13 Male_Adult_16 Male_Adult_20 Business_Male_01 Business_Male_03 Business_Male_07
Medical_Male_01 Medical_Male_03 Police_Male_06 Police_Male_07 Gardener_Male_01 Male_Child_01 Female_Child_01 Sports_Male_04
Female_Adult_08 Female_Adult_12 Female_Adult_02 Female_Adult_15 Female_Adult_01 Female_Adult_14 Female_Adult_04 Female_Adult_05 Female_Adult_07
Female_Adult_09 Female_Adult_13 Female_Adult_17 Business_Female_03 Business_Female_04 Medical_Female_02 Medical_Female_03 Female_Party_02""".split()

# Poly Haven (CC0) fabric scans.
FABRICS = {
    'wool': 'caban', 'tweed': 'poly_wool_herringbone', 'linen': 'rough_linen', 'velvet': 'velour_velvet',
    'leather': 'brown_leather', 'knit': 'knitted_fleece', 'felt': 'polar_fleece', 'satin': 'crepe_satin',
    'denim': 'denim_fabric', 'jersey': 'cotton_jersey', 'leather2': 'fabric_leather_02', 'terry': 'terry_cloth',
}
