# Credits: light

Runtime
- Geometry stream decoders in `core/geo.js` are adapted from meshoptimizer by Arseny Kapoulkine, MIT licence. https://github.com/zeux/meshoptimizer. The full notice is in that file.
- The Geomerics reconstruction of L1 harmonics in `gl/glsl.js` follows the published method by Graham Hazel (CEDEC 2015).

Offline tools (fetched by `tools/light/setup.sh`, not shipped to games)
- Intel Embree 4, Apache-2.0. https://github.com/RenderKit/embree
- Intel Open Image Denoise 2, Apache-2.0. https://github.com/RenderKit/oidn
- meshoptimizer, Arseny Kapoulkine, MIT. https://github.com/zeux/meshoptimizer
- xatlas, Jonathan Young, MIT. https://github.com/jpcy/xatlas

Example set (`tools/light/examples/study.py`, not shipped)
- Models, textures and HDRIs from Poly Haven, CC0. https://polyhaven.com. Every baked set lists the Poly Haven assets it used in its manifest under `credits`.
- `rug.webp` is an original generated texture.
