"""Who each new face belongs to, and how it is finished.
maps: options of portrait.compose.  shape: nudges along measures.py.  lids: (top, bottom) of the eye opening in eyeball radii.
iris: colour.  hair: a cut from cuts.py.  brows, tache, stubble: options of strands.grow."""

PEOPLE = {
    'renton': dict(lead=1, maps=dict(seed=1, cover=0.8, hairc='#4a3426'),
                   shape=dict(cheek=-0.8), lids=(0.22, -0.37), socket=0.6,
                   iris='#6a7680', red=0.4, hair=dict(style='buzz', fade=0.013, solid=0.022, line=dict(recede=0.008, nape=0.006, burn=0.006), shine=0.4, rough=0.6, L=0.005, fibres=dict(per=6, spread=0.005, clump=0.1, width=0.0002, frizz=0.0004)),
                   brows=dict(), stubble=dict(), teeth='#e8dcc0', age=0.2),
    'begbie': dict(lead=1, scale=1.04, maps=dict(seed=2, tache=1, calm=0.8, cover=0.95),
                   shape=dict(jaw=0.8, browout=0.6), lids=(0.17, -0.37), socket=0.5,
                   iris='#6a4a2c', red=0.3, hair=dict(style='back', fade=0.012, solid=0.022, H=0.008, L=0.06, sweep=0.35, quiff=0.005, gain=1.5, shine=0.7, line=dict(nape=-0.004, burn=0.002), fibres=dict(per=10, spread=0.007, clump=0.55, width=0.0003)),
                   brows=dict(n=180, len=0.008, lift=0.001), tache=dict(k=0.9, len=0.0065), stubble=dict(),
                   teeth='#d8cbb4', age=0.35),
}
