# 3D knife block

- `knife3d.src.js` — source of `../knife3d.js` (three.js viewer). Rebuild:
  `npm i three esbuild && npx esbuild knife3d.src.js --bundle --minify --format=iife --target=es2019 --legal-comments=none --outfile=../knife3d.js`
- `../karambit.glb` — karambit assembled from the MakerWorld model "Karambit knife fidget toy" (blade, two handle scales, pins), decimated to ~105k triangles and compressed with meshopt (`gltf-transform meshopt`).
- `../karambit-poster.webp` — still frame shown until the 3D model loads (and for browsers without WebGL).

Pages load these files only when the "Обери свій ніж" block is about to scroll into view.
