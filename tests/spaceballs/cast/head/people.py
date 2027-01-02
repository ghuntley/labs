# The principal heads. Portraits are of invented people (see portraits/README.md).
#   views: portraits, the frontal one first.  vit: CharMorph Vitruvian morphs, for the other route.
#   look: skin.py options.  graft: graft.py placement.  hair: groom style.  mat: shader settings.

STARR_G = dict(seam=-.135, band=.03, zc=-.08, pivot=-.24, most=.28, all=.25)
VESPA_G = dict(scale=.95, seam=-.125, band=.03, zc=-.088, pivot=-.25, most=.17, fit=.3, slim=.92, drop=['locks', 'frizz'], dropc=[25])
STARR_B = ['starr', 'starr_guard', 'starr_prince']
VESPA_B = ['vespa', 'vespa_jacket', 'vespa_night']

starr_look = dict(soft=.5, hair='#4a3a2c', browc='#4e3c2c', brow=dict(thick=1.15, arch=.6, k=.45), stubble=.25, match=.85, liner=.35, sat=1.0)
vespa_look = dict(soft=1., low=.004, hair='#22150e', browc='#2a1a12', brow=dict(thick=.9, arch=1.2, k=.3), lip='#a8444c', lipk=.45, lipr=.3, blush=.45,
                  shadow='#7a5068', shadowk=.35, liner=.85, match=.85)

HEADS = {
    'starr': dict(male=1, views=['m5', 'm5_r', 'm5_m'], side=.4, bodies=STARR_B, graft=STARR_G, look=starr_look, iris='#56626c', seed=3,
                  eyes=(.27, -.37), lash=.9),
    'vespa': dict(male=0, views=['f2', 'f2_l', 'f2_m'], side=.15, bodies=VESPA_B, graft=VESPA_G, look=vespa_look, iris='#56708a', seed=5,
                  eyes=(.31, -.37), lash=1.25, calm=.7, socket=.5, jewel='drop', push=dict(chin=2.5, nose=-1.5, tip=.8)),
}

# The second route, kept for comparison: CharMorph Vitruvian shape and skin.
TRIALS = {
    'starr_v': dict(HEADS['starr'], vit=dict(Gender_Male=1, Race_White=.6, Jaw_Width=.5, Jaw_Definition=.6, Chin_ChinCleft=.5, Chin_Portrusion=.4, Chin_Height=.3,
                                             Cheeks_BoneDefinition=.5, Face_Zygomatic_Bone=.4, Generic_Assymetry=.6, Nose_BridgeProminence=.3, BodyType_MesoMorph=.5),
                    look=dict(starr_look, brow=dict(thick=1.2, arch=.6, k=.95), stubble=.5)),
    'vespa_v': dict(HEADS['vespa'], vit=dict(Gender_Female=1, Race_White=.6, Cheeks_UpperCheek_Bone=.6, Cheeks_BuccalFat=.3, Chin_Width=-.4, Chin_Portrusion=.4,
                                             Mouth_Lips_BottomLipDepth=.6, Mouth_Lips_UpperLipDepth=.6, Mouth_Lips_Height=.3, Nose_Potrusion=-.4, Nose_NostrilSize=-.3,
                                             Jaw_Width=-.3, Generic_Assymetry=.5, Eyes_Size=.4),
                    look=dict(vespa_look, brow=dict(thick=1.0, arch=1.2, k=.95))),
}

HEADS['starr']['hair'] = dict(main=dict(style='tousled', c='#46342a', c2='#6c5440', par=[.45, .9, .6, .25], sway=.4, hang=.2), hat=dict(style='hat', c='#46342a', sway=0, hang=0))
HEADS['vespa']['hair'] = dict(main=dict(style='big', c='#2a1c15', c2='#453024', sway=1.), frizz=dict(style='big', frizz=1., c='#2e2018', c2='#4a3628', sway=.6, hang=.3))
for k in ('starr', 'vespa'): TRIALS[k + '_v']['hair'] = {'main': HEADS[k]['hair']['main']}
