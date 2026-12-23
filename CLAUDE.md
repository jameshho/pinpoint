# Pinpoint

Static web app (no build step, no server code) meant to go online, so it is **not** a Local App Kit app: the kit is for local Mac apps.
Dev server: `pinpoint` in `.claude/launch.json`, port 8174. Tests: `node --test tests/`.

- `js/landmarks.js`: the clinical landmarks and where they sit on each body. `js/anatomy.js`: point → words, dermatome, search. `js/clinical.js`: pain words,
  symptoms, red flags, summary and questions. `js/viewer.js`: the 3D stage. `js/sheet.js`: PNG and PDF export. `js/app.js`: the page.
- After changing `js/landmarks.js`, run `node tools/build-landmarks.mjs` (writes `models/landmarks.json`), then the tests.
- `models/*.bin` come from `node --max-old-space-size=8000 tools/build-models.mjs`, which needs the original GLBs in `models-src/` (not in git):
  `https://cdn.humanatlas.io/digital-objects/ref-organ/united-{female,male}/v1.5/assets/3d-vh-{f,m}-united.glb`, saved as `female.glb` and `male.glb`.
- `tools/views.html?sex=male&view=front&c=x,y&h=height&m=1` shows a flat view with a coordinate grid and the landmarks, for placing new ones.
- Coordinates: metres, +x is the patient's left, +y up, +z front. The female body has six lumbar vertebrae, so her lumbosacral junction is at L6.
- Keep the page's credit line: the licence requires it. Nothing typed or marked leaves the browser; the case is kept in `sessionStorage` only.
- No new dependencies without asking. `vendor/` is copied from the pinned `three` package.
