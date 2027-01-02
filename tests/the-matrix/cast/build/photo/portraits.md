# Portraits behind the faces

Each face in `assets/cast/face/` starts from portraits of an invented adult, made with an image generator.

- Prompts describe an invented person by age, build, bone structure, complexion and hair. They never name an actor, a character or any real person, and no film frame or photograph is given as input.
- `front.jpg` faces the camera with a relaxed, closed mouth under flat, shadowless light on a plain grey backdrop, shot with a long lens. Hair is cropped short or pulled back, and the face is clean-shaven unless the beard is meant to stay in the texture.
- `l40.jpg` and `r40.jpg` show the same person turned about 40 degrees each way, generated with `front.jpg` as the only reference.
- Children are never generated. Their heads stay on the statistical pipeline in `people.py`.

To rebuild: `sh fetch.sh fit`, put the images in `$MX_SRC/gen/<name>/`, fit them with `fitface.py`, then run `python3 portrait.py <name>` and `python3 build.py kit`. The fitted identities are stored in `ids.npz`, so head shapes rebuild without the portraits.
