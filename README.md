# svashish305.github.io

Personal site, built with Astro as a static page.

- `src/content.js`: all work and job history text.
- `src/lib/shapes.js`: where every point goes in each 3D scene, including the rendezvous hashing. Tested in `test/`.
- `src/lib/stage.js`: the three.js stage. It loads after the text and draws fewer points on slow machines.

```bash
npm install
npm run dev      # http://localhost:4321
npm test
npm run build
```

Every push to `main` runs the tests, builds and deploys to GitHub Pages. Pull requests are tested and built only.

Earlier designs are in the git history: `2d1e231` (2024, island) and `c61440e` (2023, desktop).
