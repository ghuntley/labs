# Portraits behind the faces

Each face in `assets/cast/face/` starts from portraits of an invented adult, made with the **Grok Imagine** image generator (the images carry its C2PA manifest).

- Prompts describe an invented person by age, build, bone structure, complexion and hair. They never name an actor, a character or any real person, and no film frame or photograph is given as input.
- `front.jpg` faces the camera with a relaxed, closed mouth under flat, shadowless light on a plain grey backdrop, shot with a long lens. Hair is cropped short or pulled back, and the face is clean-shaven unless the beard is meant to stay in the texture.
- `l40.jpg` and `r40.jpg` show the same person turned about 40 degrees each way, generated with `front.jpg` as the only reference.
- `zoom.jpg` (optional) is a close crop of `front.jpg`, enlarged and rendered again by the same generator with that crop as its only reference. `zoom.py` registers it and takes only its fine detail.
- Children are never generated. Their heads stay on the statistical pipeline in `people.py`.

The source images and their fits are kept outside the repository as `portraits.tar` (`gen/<name>/` and `fits/<name>.npz`).

To rebuild: `MX_PORTRAIT_ARCHIVE=path/to/portraits.tar sh fetch.sh`, then `python3 portrait.py <name>` and `python3 build.py kit`. To fit new portraits, run `sh fetch.sh fit` and `fitface.py`. The fitted identities are stored in `ids.npz`, so head shapes rebuild without the portraits.
