"""Who each new face belongs to, and how it is finished.
maps: options of portrait.compose and complexion.enliven.  shape: nudges along measures.py.  lids: (top, bottom) of the eye opening in eyeball radii.
iris: colour.  hair: a cut from cuts.py.  brows, tache, stubble: options of strands.grow."""

PEOPLE = {
    'renton': dict(lead=1, maps=dict(seed=1, cover=0.85, hairc='#4a3426', blood=1.1, vary=1.1, ease=0.7, shadow=0.3, tone=('#bc907a', 0.4)),
                   shape=dict(cheek=-0.5), lids=(0.18, -0.36), socket=0.3,
                   iris='#6a7680', red=0.35, hair=dict(style='buzz', line=dict(recede=0.008, nape=0.006, burn=0.006), shine=0.5, rough=0.55, gain=1.05, L=0.007,
                                                       fibres=dict(per=6, spread=0.005, clump=0.2, width=0.00022, frizz=0.0005)),
                   brows=dict(), stubble=dict(), teeth='#e8dcc8', age=0.2),
    'begbie': dict(lead=1, scale=1.04, maps=dict(seed=2, tache=1, trim=1.0, calm=0.7, cover=0.95, blood=0.6, capillaries=0.7, pores=1.5, shadow=0.5, relief=1.15, grain=0.9),
                   shape=dict(jaw=0.8, browout=0.6), lids=(0.16, -0.36), socket=0.3,
                   iris='#6a4a2c', red=0.3, hair=dict(style='back', fade=0.012, solid=0.022, H=0.008, L=0.06, sweep=0.35, quiff=0.005, gain=1.5, shine=0.7, line=dict(nape=-0.004, burn=0.002), fibres=dict(per=10, spread=0.007, clump=0.55, width=0.0003)),
                   brows=dict(n=180, len=0.008, lift=0.001), tache=dict(k=0.9, len=0.006), tachec='#4a362a', stubble=dict(strands=22000, ink=0.3),
                   teeth='#e0d4c0', age=0.35, uneven=1.3),
}
