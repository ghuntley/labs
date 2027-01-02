"""Freely licensed sources used to build the prop textures.
Poly Haven scans (CC0), Art Institute of Chicago images (CC0), Library of Congress photographs (public domain),
and fonts from the google/fonts repository (OFL or Apache-2.0), which are only rasterised into the atlas."""

SCANS = {
    'walnut': 'smoked_walnut_veneer',
    'oak': 'oak_veneer_01',
    'worn': 'wood_table',
    'planks': 'weathered_planks',
    'peel': 'wood_peeling_paint_weathered',
    'leather': 'brown_leather',
    'velvet': 'velour_velvet',
    'linen': 'rough_linen',
    'tweed': 'poly_wool_herringbone',
    'fur': 'curly_teddy_natural',
    'rust': 'rust_coarse_01',
    'flake': 'rusty_metal_04',
    'scuff': 'green_metal_rust',
    'brick': 'red_brick_03',
    'smear': 'grey_plaster',
    'tooth': 'white_plaster_02',
    'stone': 'rock_surface',
}

# key: (source, credit)
ART = {
    'rugA': ('aic:14840:d0a5cfe0-eaa4-c1c6-04d5-cb66ee891254', 'Unknown maker, Carpet (1875-1900)'),
    'rugB': ('aic:47947:75c9cedb-c001-c22e-cf6c-8bc764e0e638', 'William Morris, "Swan House" Carpet (1887)'),
    'rugC': ('aic:15951:fd217f64-8e33-bd56-a289-637c89e526ae', 'Unknown maker, Carpet (1875-1900)'),
    'flowers': ('aic:110982:bdb9f780-83be-dd12-191d-54a77c5444ab', 'Odilon Redon, Still Life with Flowers (1905)'),
    'lady': ('aic:20686:99c39143-a45c-5fa1-ddd3-0dae633fbb87', 'Jean-Léon Gérôme, Portrait of a Woman (1851)'),
    'gent': ('aic:2179:371ba960-c86a-ec5b-d5aa-40b510917c4c', 'Antonio María Esquivel, Portrait of a Man (1843)'),
    'moon': ('aic:64754:4425984b-e241-6413-1404-cdac0fb06518', 'George Inness, Moonrise (1891)'),
    'sea': ('aic:495:5a47a0b8-d21b-b5ae-c8f2-3b99476e6e75', 'Reinier Nooms, Coast Scene (c. 1655)'),
    'damask': ('aic:1895:f17aa6ce-bda2-53b2-1be7-07fed381715a', 'Unknown maker, Panel (16th century)'),
    'quilt': ('aic:54071:85495116-d429-e52d-ab48-6d1c87578b5b', 'Ella Maria Deacon, Friendship Quilt (1842)'),
    'fish': ('aic:43070:c7e9bf14-eb78-9f9d-ee37-72d5ab828603', 'Maezawa Otei, Fish and Bamboo (1860s)'),
    'beach': ('loc:det/4a10000/4a17000/4a17100/4a17169r.jpg', 'Detroit Publishing Co., Bathing beach, Narragansett Pier, R.I. (c. 1900-1910)'),
    'board': ('loc:det/4a10000/4a18000/4a18200/4a18205r.jpg', 'Detroit Publishing Co., Atlantic City, N.J., roller chairs on the boardwalk (c. 1890-1910)'),
    'wed': ('loc:fsa/8d17000/8d17300/8d17334r.jpg', 'Marjory Collins, wedding in Buffalo, New York (1943), FSA/OWI'),
    'couple': ('loc:fsa/8c30000/8c30200/8c30292r.jpg', 'Marion Post Wolcott, young couple at Canal Point, Florida (1939), FSA/OWI'),
    'man': ('loc:fsa/8d14000/8d14200/8d14218r.jpg', 'FSA/OWI, untitled portrait (1935-1945)'),
    'fam': ('loc:fsa/8c31000/8c31000/8c31069r.jpg', 'Marion Post Wolcott, family picnicking at Sarasota, Florida (1941), FSA/OWI'),
    'woman': ('loc:fsa/8d25000/8d25100/8d25132r.jpg', 'FSA/OWI, untitled portrait (1935-1945)'),
}

FONTS = {
    'deco': ('ofl/limelight/Limelight-Regular.ttf', 'Limelight (OFL)'),
    'script': ('ofl/lobster/Lobster-Regular.ttf', 'Lobster (OFL)'),
    'type': ('apache/specialelite/SpecialElite-Regular.ttf', 'Special Elite (Apache-2.0)'),
    'child': ('ofl/patrickhand/PatrickHand-Regular.ttf', 'Patrick Hand (OFL)'),
    'hand': ('ofl/caveat/Caveat%5Bwght%5D.ttf', 'Caveat (OFL)'),
    'serif': ('ofl/oldstandardtt/OldStandard-Regular.ttf', 'Old Standard TT (OFL)'),
    'serifb': ('ofl/oldstandardtt/OldStandard-Bold.ttf', 'Old Standard TT (OFL)'),
    'serifi': ('ofl/oldstandardtt/OldStandard-Italic.ttf', 'Old Standard TT (OFL)'),
    'sans': ('ofl/oswald/Oswald%5Bwght%5D.ttf', 'Oswald (OFL)'),
    'fraktur': ('ofl/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf', 'UnifrakturMaguntia (OFL)'),
}


def credits():
    L = ['# Prop library credits', '', 'Models, procedural textures and drawn artwork were made for this game by the scripts in `tests/dark-city/props/`.',
         'They draw on the freely licensed sources below.', '', '## Surface scans: Poly Haven (CC0)', '']
    L += [f'- [{a}](https://polyhaven.com/a/{a})' for a in sorted(set(SCANS.values()))]
    L += ['', '## Artworks: Art Institute of Chicago (CC0)', '']
    L += [f'- {c}, https://www.artic.edu/artworks/{s.split(":")[1]}' for s, c in ART.values() if s.startswith('aic')]
    L += ['', '## Photographs: Library of Congress, Prints & Photographs Division (public domain)', '']
    L += [f'- {c}, https://tile.loc.gov/storage-services/service/pnp/{s.split(":")[1]}' for s, c in ART.values() if s.startswith('loc')]
    L += ['', '## Typefaces rasterised into the artwork', '']
    L += [f'- {c}, https://github.com/google/fonts/tree/main/{p.rsplit("/", 1)[0]}' for p, c in FONTS.values()]
    return '\n'.join(L) + '\n'


if __name__ == '__main__':
    import os
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/dark-city/assets/props/CREDITS.md'), 'w').write(credits())
