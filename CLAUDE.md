# Pinpoint

Static web app (no build step, no server code) meant to go online, so it is **not** a Local App Kit app: the kit is for local Mac apps.
Dev server: `pinpoint` in `.claude/launch.json`, port 8174. Tests: `node --test tests/`.

- `js/landmarks.js`: the clinical landmarks and where they sit on each body. `js/anatomy.js`: point → words, dermatome, search. `js/clinical.js`: pain words,
  symptoms, red flags, summary and questions. `js/connections.js`: what several spots could have in common (clinician only; each rule names its basis).
  `js/referred.js`: from an organ to where its pain is felt (clinician only; a place is only added when the page in `source` states it; `organ` in `js/app.js` is the one shown, never part of the case).
  `js/patient.js`: the patient's simple mode, `js/plain.js`: its everyday words. `js/viewer.js`: the 3D stage. `js/model.js`: fetches the models, `js/mesh.js`: unpacks them. `js/sheet.js`: PNG and PDF export. `js/app.js`: the page.
- `js/common.js`: what pain at one exact place often goes with (clinician only, only for a tap right on a place, never for a painted area). Every entry needs a source that was opened; not yet reviewed by a clinician.
- `js/paint.js`: painted areas (`spot.area`): strokes on the skin, which places they cover, and how that is said. `own: true` means the spot was only painted, so its number marks no exact place: no exact structures, distances or common patterns for it, and always "roughly".
  The paint is one value per corner of the detailed skin, drawn in `skinShader` in `js/viewer.js`; the first stroke cuts that skin finer (`refine` in `js/mesh.js`), names are still looked up at the old corners (`body.corners`). One frame of painting takes 1 to 4 ms on this Mac.
- `js/joints.js`: the labelled dots near a joint; a tap on one marks exactly that landmark. Close up, the labels on the body name the patient's own left and right. They hang on landmarks that were checked to be in sight (`findPoints`), so they stay right from every angle.
- `models/{sex}-shape.bin` (85 KB, made from our own models by `node tools/build-shape.mjs`, 10 s) shades the bony points. Light only: the skin and every tap stay where they are. Run it after rebuilding the models or moving landmarks.
- After changing `js/landmarks.js`, add its everyday name (`PLACE`) and description (`WHAT`) to `js/plain.js`, run `node tools/build-landmarks.mjs` (writes `models/landmarks.json`; `check` after it lists the closest
  pairs and writes nothing), then `build-beneath` and `build-shape`, then the tests. No two places may be closer than 1 cm. The kinds of position (along the leg, round the knee, in % of the foot) are explained at the top of the file.
- Dermatomes are pinned to `DERM_ANCHORS` in `js/anatomy.js`, not to landmarks, so moving a landmark never moves the map.
- Everyday mode (`words` in `js/app.js`, `sessionStorage` key `pinpoint-words`) only changes what is shown. Its words: places, areas, descriptions and model parts in `js/plain.js`; symptoms and red flags in `SAY` in
  `js/clinical.js`; each rule's `plain` in `js/connections.js`. Every new symptom, flag or rule needs both versions, and the everyday one is never softer. A new model part or muscle gets its phrase in `EVERYDAY_PART`; without one its own name is shown.
- Each body is cut into `models/{sex}-simple.bin` (light skin plus the list of parts), `-detail`, `-beneath`, `-bones`, `-organs`, `-heart`, `-vessels`, and later `-limbbones` and `-muscles`. Only the first is needed
  for a tap. Every tap is measured on the simple skin (`body.touch`), also after the detailed one is shown, so a place never changes its wording. Keep it that way.
- `-beneath.bin` holds the names of what lies under each corner of the detailed skin: run `node tools/build-beneath.mjs` (about 40 s) after rebuilding the models or moving landmarks.
- The patient's screen never shows clinical or alarming text: `js/patient.js` must not import `clinical.js`, `connections.js` or `referred.js` (a test checks). While it is on, the clinician's panel is emptied.
- Muscles: `node --max-old-space-size=8000 tools/build-muscles.mjs [--cache folder] [--sex male]` (3 to 4 minutes; steps are cached, by default in the temp folder, so delete a cached step after changing its code or its sources) writes
  `-muscles.bin` and `-musclenames.bin` (which muscles lie under each corner of the detailed skin, outermost first). Run it after rebuilding the models or moving landmarks.
  `tools/muscle-sources.mjs` reads the sources, `tools/warp.mjs` has the maths. Sources, not in git: `models-src/bodyparts3d`, `models-src/denver-female`, `models-src/denver-male`.
  They are never in the simple file, and the names load after the detailed skin, so the first tap stays fast. `AGREE` in the builder lists the places where a name is left out unless it fits:
  add a new landmark there when the model names something its own text contradicts (`tests/muscles.test.mjs` has the same list). The arms are fitted to the elbow, wrist, hand and shoulder landmarks, so moving those moves the muscles.
- Bones of the feet, hands and arms: `node --max-old-space-size=8000 tools/build-limb-bones.mjs [--sex male] [--only foot|arm] [--log]` (under 5 minutes the first time, seconds with its cached steps) writes `-limbbones.bin`
  from the same BodyParts3D zip. Run it after rebuilding the models or moving landmarks (delete the cached `limb-arm-*` step first). Each bone is moved, turned and resized in one piece, never bent. `LIMB_BONES` in `js/plain.js` holds their names
  for the search and everyday words. `tests/limb-bones.test.mjs` has the greatest distance allowed between each bony place and its bone: don't widen one without looking at the bone.
- The slider from skin to bone: `js/depth.js` has the sums, `slide`, `sink`, `paint` and `picture` in `js/viewer.js` draw it. It fades two finished pictures of the same view, never see-through models, so nothing shines through in the wrong order and a
  step costs under 1 ms at phone size; the pictures are drawn again only when something else changes (`dirty`). Its three stops are exactly the views of the Skin, Muscles and Bones buttons. What a view shows is decided in `dress`, never by setting `visible` elsewhere.
  It has its own row under the body, never over it, and is not on the patient's screen.
- `aside` in `js/viewer.js` cuts the other leg away in a close-up from the inner side; `covered` fades numbers hidden behind the body and leaves them out of pictures.
- The model files come from `node --max-old-space-size=8000 tools/build-models.mjs`, which needs the original GLBs in `models-src/` (not in git):
  `https://cdn.humanatlas.io/digital-objects/ref-organ/united-{female,male}/v1.5/assets/3d-vh-{f,m}-united.glb`, saved as `female.glb` and `male.glb`.
- `tools/views.html?sex=male&view=front&c=x,y&h=height&m=1` shows a flat view with a coordinate grid and the landmarks, for placing new ones. `names=1`, `only=foot`, `side=R`, `cut=0` (clip away what is in front) and `at=x,y,z&turn=&tilt=` help at the joints.
- Coordinates: metres, +x is the patient's left, +y up, +z front. The female body has six lumbar vertebrae, so her lumbosacral junction is at L6.
- The one lamp hangs on the camera and shines where the camera looks (its target is its own child), so every close-up and the export pictures are lit like the whole body.
- Keep the page's credit line: the licence requires it. On the patient's screen the model credits sit behind one tap, the warning always shows. Nothing typed or marked leaves the browser; the case is kept in `sessionStorage` only.
- Optional questions sit in `fold()` rows that show what was chosen. Red flags are never folded.
- No new dependencies without asking. `vendor/` is copied from the pinned `three` package.
