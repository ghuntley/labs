# relief

Parallax occlusion mapping for library and custom materials. The renderer installs it; sets need no code beyond the settings below.

## Custom materials
Pack height into the blue channel of `normalMap` (1 = polygon plane, 0 = `depth` metres below) and set, before the first draw:

```js
material.userData.pom = { depth: 0.02, silhouette: true, shadow: 0.8 };
```

## Library materials
On automatically. `R.material('brick', { pom: 0.03 })` or `pom: false`. glTF extras named `pom` work too, as a number or JSON text.

## Per mesh
`mesh.userData.pom = false` turns relief off for that mesh and its children.

## Debug
`?gfx=nopom` disables it. `R.ext.live.pom = 0` switches it off live. `R.ext.refresh(material)` rereads settings changed after the first draw.
