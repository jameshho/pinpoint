---
title: Pinpoint
kind: app
line: A public web page: tap where it hurts on a 3D body and get the clinical wording for that exact spot.
from: README.md, CLAUDE.md, index.html, css/style.css, js/app.js, js/viewer.js, js/patient.js, js/paint.js, js/depth.js, js/plain.js, js/clinical.js, js/sheet.js, js/landmarks.js, js/model.js
checked: f67ffd9
---
## At a glance
- What it is: a web page with a female and a male 3D body, 271 places on each
- For: clinicians, with a simple mode to hand to the patient
- Where it runs: any modern browser, on computer, tablet and phone. No account, nothing to install
- Online: a public page and a public project on GitHub. Every push to the main version changes the live page
- Privacy: nothing marked or typed leaves the browser
- Language: English, in medical or everyday words
- Cost: free; no Claude model is used
- State: test version, not reviewed by a clinician, not for patient care
- Other pages here: Places and names, What it knows about pain

## Who it is for
- Clinicians who want exact words for where a patient's pain is, for their notes or for a question to OpenEvidence.
- Patients, for a few minutes, when the clinician hands over the screen. They see only everyday words and nothing alarming.
- Anyone who prefers everyday words can switch the whole page to them.

## What it does
- Turn the body, tap a part to zoom in, tap again to mark the exact spot. Or search, or choose from a list.
- Names the place, what lies there, the skin nerve area (dermatome), and which muscles and parts lie beneath.
- Paint an area instead of a point, draw where the pain spreads, move or remove a spot. Undo takes back up to 60 steps.
- Asks for the type of pain, severity 0 to 10, red flags, how it started and how long, pattern, other symptoms, age group.
- Shows what pain at a place often goes with, what several spots could have in common, and where an organ's pain is felt. See What it knows about pain.
- Writes a summary for the notes, saves an image or a PDF, and copies a ready-made question for OpenEvidence.
- Slides from skin through muscle to bone. Other layers: Organs, Vessels, Dermatomes.
- Hand to patient: five big steps in everyday words.

## How it works
**A tap.** From far away a tap only comes closer. Close up it marks. At the shoulder, elbow, hand, knee and foot, places can lie 1 cm apart; if a centimetre is too small on this screen for a finger, the first tap comes closer still and the next one marks. A tap on a labelled dot means exactly that place.

**The name.** The spot gets the nearest known place on the same side of the body. "Over the ..." is only said when the finger is really on it; otherwise the page says how far away and in which direction.

**Several spots** become a list with name and severity. Each spot has its own type of pain, severity, start and pattern. Symptoms, red flags and age belong to the whole case.

**Painting.** The page names up to four places the paint covers, always with "roughly". A spot that was only painted marks no exact point, so it gets no exact structures, distances or common causes.

**Changing the body** from female to male moves the spots to the same places. Drawn spreads have to be drawn again.

**Everyday words** change only what is shown. The case keeps the medical words, and the question for OpenEvidence stays medical.

**The patient's five steps**

| Step | Question |
|---|---|
| 1 | Show where it hurts: tap, paint or choose from a list |
| 2 | How does it feel? As many as they like |
| 3 | How bad is it? 0 to 10, from "No pain now" to "The worst pain you can imagine" |
| 4 | When did it start? Can be skipped |
| 5 | What makes it better or worse? Can be skipped |

Then: does it hurt anywhere else? With two places or more: does the pain travel between them, and did they start together? "Hand back" leads to a neutral page; the clinician opens the notes from there. The patient never sees red flags, causes or clinical words.

**Loading.** A light body comes first and can be tapped at once. The detailed skin follows. Muscles, bones, organs and vessels load when they are first chosen.

## Screens
| Place | What is there |
|---|---|
| Top | Search, Female or Male, Hand to patient |
| Under the body | Spot or Paint, the slider Skin, Muscle, Bone, then Whole body, Front, Back, Right, Left and the layers |
| Panel beside it (below it on a phone) | Everyday or Medical, the spots, warnings, facts, pain questions, summary, question |
| Folded rows in the panel | How it started and how long, Pattern, Other symptoms, Age group, Look up an organ's pain. Red flags are never folded |
| Patient's screen | One question at a time, big buttons |

## Numbers to tune
| What | Now | What changing it does |
|---|---|---|
| "Over the" at hand and foot | within 0.8 cm | Wider says "over" more often, less exactly |
| "Over the" at the elbow | 1.0 cm | The same |
| "Over the" at the knee | 1.2 cm | The same |
| "Over the" at shoulder and head | 1.4 cm | The same |
| "Over the" at the neck | 1.6 cm | The same |
| "Over the" elsewhere | 2.0 cm, unless a place has its own | The same |
| Least distance between two places | 1 cm | Closer places can't be told apart by a finger |
| A finger needs | 22 screen points for 1 cm | Higher zooms in once more before marking, more often |
| After that extra zoom | 32 screen points for 1 cm | Higher comes closer |
| Closest and furthest view | 16 cm and 6 m | Closer shows more detail, and rougher skin |
| Brush | 20 screen points round, 0.7 to 4 cm on the skin | Larger paints faster and less exactly |
| Places named for a painted area | at most 4, each over 12% of it | More names, longer sentences |
| Undo | 60 steps | More steps, more memory |
| Slider snaps to a stop | within 4% of skin, muscle or bone | Larger snaps sooner |
| Severity words for the patient | 1 to 3 mild, 4 to 6 medium, 7 to 9 strong | Moves the borders |
| Spots with a common link shown | all urgent ones and at most 4 others | More makes the panel longer |
| Panel width | 430 px, 360 px on narrower windows, below the body up to 860 px | Wider leaves less room for the body |

## Look and art
![The Pinpoint icon: a gingerbread figure with a sore knee](icons/icon-512.png)

- Icon: the gingerbread with a sore knee.
- Calm and clinical: light grey page #eef2f6, white panel, dark ink #13212e, one blue #1f55c4 for actions.
- Pain is red #dc2f3e, warnings are brown-orange on pale orange #fff2e0. Painted areas are deep red. A drawn spread is orange.
- Layers: bones cream, tendons and ligaments pale blue, arteries red, veins blue, nerves yellow, muscles in many slightly different reds, each organ its own colour.
- Always light, never a dark page. Letters: the device's own font.
- Nothing stands in front of the body. Close up, labels name the patient's own left and right.

**Where the bodies come from** (the credit line on the page is required by the licences)

| Part | Source | Licence |
|---|---|---|
| Both bodies, organs, vessels, most bones | Human Reference Atlas, HuBMAP, based on the Visible Human Project | CC BY 4.0 |
| Bones of feet, hands and arms; muscles of head, trunk and arms | BodyParts3D: one man, reshaped to fit both bodies | CC BY 4.0 |
| Muscles of hips and legs | University of Denver: the same two people as the bodies | CC BY 4.0 |
| The 3D engine | three.js | MIT |

## Words and languages
- English only.
- Every place, symptom, red flag and rule has two versions, medical and everyday. The everyday one is never softer.
- "Right" and "left" always mean the patient's own.
- Always "often goes with", "consider" and "roughly", never a diagnosis.

## Data and privacy
| What | Where it goes |
|---|---|
| Spots, answers, summary | Only this browser tab; gone when the tab is closed |
| The question for OpenEvidence | Copied to the clipboard; you paste it there yourself. The page reminds you to leave out names |
| Image and PDF | Saved on the device; they carry the date and the test version warning |
| Links to sources | Open in a new tab, without telling the site where you came from |
| Loading the page | Its files come from GitHub, like any web page |

- No counting of visitors, no cookies, no accounts, no server of its own.
- The project is public: everything saved in it can be read by anyone, this page included.

## Costs
- Nothing to run: GitHub hosts the page for free.
- Showing OpenEvidence answers inside the page would need their paid service.

## Your decisions
- 23 December 2026: put it online for everyone.
- 23 December 2026: add the muscles, from two free sets, even though the upper body is one man's on both bodies.
- 23 December 2026: the icon: the gingerbread with a sore knee.
- Standing: very exact places, in everyday and medical names.
- Standing: pushing to the live page needs your yes each time.

## Not wanted
- Compare with the last visit (23 December 2026)
- A page for a clinician to check everything (23 December 2026)
- The patient's screen in other languages (23 December 2026)
- A map of the single nerves (23 December 2026)
- Paint numbness and tingling in their own colours (23 December 2026)
- What to ask and check next at a marked place (23 December 2026)
- From a muscle to where its pain is felt (23 December 2026)
- Works without internet (23 December 2026)
- A clear view to explain it to the patient (24 December 2026)
- Describe the pain in one sentence (24 December 2026)
- Show the tendons together with the muscles (24 December 2026)

## Open points
- No clinician has reviewed anything: places, everyday words, warnings, rules, causes.
- Fault: "fever" is written down as a red flag for back and for hip, but the page never offers it there, neither as a red flag nor as a symptom. The step that removes doubles removes it by mistake.
- Muscles and the bones of feet, hands and arms are approximate. On the female body the upper muscles and those bones are a man's.
- The models have no skull, ribs, collarbone, shoulder blade or stomach. Those places are named from the list only.
- The feet have no muscles. No muscle is named where the fit is not sure enough.
- In the midfoot the places and the fitted bones disagree by 1.5 to 3 cm. The point of the elbow lies about 2 cm too deep.
- Dermatomes and distances are measured on a reference body, so they are approximate.
- OpenEvidence can't receive a question through a link, so it has to be pasted.

## Ideas to build on
- Waiting for your answer in Judgment: common causes for more places, such as around the eye and at the side of the back.

## How to ask for changes
- "In Pinpoint, rename 'Hand to patient' to 'Patient mode'."
- "Make the Paint brush a little smaller."
- "Fix the missing red flag 'fever' for the back and the hip."
- "On the patient's screen, add 'Tight' to How does it feel."
- "Open the page in Everyday words from the start."
- "Put the newest version online." (this is the yes for a push)

## For Claude
- Static page, no build step, not a Local App Kit app. Dev server: pinpoint in the workspace's .claude/launch.json, port 8174. Tests: node --test tests/.
- js/app.js the page, js/viewer.js the 3D stage, js/patient.js the patient's mode (must not import clinical.js, connections.js or referred.js; a test checks), js/clinical.js questions and wording, js/plain.js everyday words, js/landmarks.js places (OVER holds the distances).
- The fever fault: symptomsFor in js/clinical.js deletes the flag "fever" because it starts with "fever" itself. It should only go when another fever flag, such as "fever with a hot joint", is there. No test covers it.
- After changing places: everyday name and description in js/plain.js, then tools/build-landmarks.mjs, build-beneath.mjs, build-shape.mjs, then the tests. CLAUDE.md has the order for muscles and bones.
- Every tap is measured on the simple skin, also when the detailed one is shown. Keep it so, or wording changes.
- Keep the credit line and the warning. No new dependencies without asking. Pushing to main publishes at once: only on a yes.
- Never put anything about a patient or the user into this repository.
