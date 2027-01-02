# The principal heads. Portraits are of invented people (see portraits/README.md).
#   views: portraits, the frontal one first.  vit: CharMorph Vitruvian morphs, for the other route.
#   look: skin.py options.  graft: graft.py placement.  hair: groom style.  mat: shader settings.

STARR_G = dict(seam=-.165, band=.035, zc=-.08)
VESPA_G = dict(scale=.95, seam=-.15, band=.045, zc=-.088, drop=['locks', 'frizz'], dropc=[25])
STARR_B = ['starr', 'starr_guard', 'starr_prince']
VESPA_B = ['vespa', 'vespa_jacket', 'vespa_night']

starr_look = dict(soft=.5, hair='#4a3420', browc='#4e3826', brow=dict(thick=1.15, arch=.6, k=.45), stubble=.35, match=.85, liner=.35, sat=1.0)
vespa_look = dict(soft=1., low=.004, hair='#22150e', browc='#2a1a12', brow=dict(thick=.9, arch=1.2, k=.3), lip='#a8444c', lipk=.45, lipr=.3, blush=.45,
                  shadow='#7a5068', shadowk=.35, liner=.85, match=.85)

HEADS = {
    'starr': dict(male=1, views=['m2', 'm2_l', 'm2_r'], side=.5, bodies=STARR_B, graft=STARR_G, look=starr_look, iris='#56626c', seed=3,
                  eyes=(.27, -.37), lash=.9, push=dict(chin=1.5, jaw=1.0)),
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

HEADS['starr']['hair'] = dict(main=dict(style='feathered', c='#4e3822', c2='#7c5c36', sway=.4, hang=.2), hat=dict(style='hat', c='#4e3822', sway=0, hang=0))
HEADS['vespa']['hair'] = dict(main=dict(style='volume', c='#24160f', c2='#3a261a', sway=1.), frizz=dict(style='volume', frizz=1., c='#2a1c14', c2='#4a3426', sway=.6, hang=.3))
for k in ('starr', 'vespa'): TRIALS[k + '_v']['hair'] = {'main': HEADS[k]['hair']['main']}
