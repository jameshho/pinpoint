# Pinpoint

Static web app (no build step, no server code) meant to go online, so it is **not** a Local App Kit app: the kit is for local Mac apps.
Dev server: `pinpoint` in `.claude/launch.json`, port 8174. Tests: `node --test tests/`.

- `js/landmarks.js`: the clinical landmarks and where they sit on each body. `js/anatomy.js`: point → words, dermatome, search. `js/clinical.js`: pain words,
  symptoms, red flags, summary and questions. `js/connections.js`: what several spots could have in common (clinician only; each rule names its basis).
  `js/patient.js`: the patient's simple mode, `js/plain.js`: its everyday words. `js/viewer.js`: the 3D stage. `js/model.js`: fetches the models, `js/mesh.js`: unpacks them. `js/sheet.js`: PNG and PDF export. `js/app.js`: the page.
- After changing `js/landmarks.js`, add its everyday name to `js/plain.js`, run `node tools/build-landmarks.mjs` (writes `models/landmarks.json`), then the tests.
- Each body is cut into `models/{sex}-simple.bin` (light skin plus the list of parts), `-detail`, `-beneath`, `-bones`, `-organs`, `-heart` and `-vessels`. Only the first is needed
  for a tap. Every tap is measured on the simple skin (`body.touch`), also after the detailed one is shown, so a place never changes its wording. Keep it that way.
- `-beneath.bin` holds the names of what lies under each corner of the detailed skin: run `node tools/build-beneath.mjs` (about 40 s) after rebuilding the models or moving landmarks.
- The patient's screen never shows clinical or alarming text: `js/patient.js` must not import `clinical.js` or `connections.js` (a test checks). While it is on, the clinician's panel is emptied.
- Muscles: `node --max-old-space-size=8000 tools/build-muscles.mjs [--cache folder] [--sex male]` (3 to 4 minutes; steps are cached, by default in the temp folder, so delete a cached step after changing its code or its sources) writes
  `-muscles.bin` and `-musclenames.bin` (which muscles lie under each corner of the detailed skin, outermost first). Run it after rebuilding the models or moving landmarks.
  `tools/muscle-sources.mjs` reads the sources, `tools/warp.mjs` has the maths. Sources, not in git: `models-src/bodyparts3d`, `models-src/denver-female`, `models-src/denver-male`.
  They are never in the simple file, and the names load after the detailed skin, so the first tap stays fast. `AGREE` in the builder lists the places where a name is left out unless it fits.
- The model files come from `node --max-old-space-size=8000 tools/build-models.mjs`, which needs the original GLBs in `models-src/` (not in git):
  `https://cdn.humanatlas.io/digital-objects/ref-organ/united-{female,male}/v1.5/assets/3d-vh-{f,m}-united.glb`, saved as `female.glb` and `male.glb`.
- `tools/views.html?sex=male&view=front&c=x,y&h=height&m=1` shows a flat view with a coordinate grid and the landmarks, for placing new ones.
- Coordinates: metres, +x is the patient's left, +y up, +z front. The female body has six lumbar vertebrae, so her lumbosacral junction is at L6.
- Keep the page's credit line: the licence requires it. Nothing typed or marked leaves the browser; the case is kept in `sessionStorage` only.
- No new dependencies without asking. `vendor/` is copied from the pinned `three` package.
