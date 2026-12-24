# Pinpoint

A web page for showing where it hurts. Rotate a real 3D body (female or male), tap a part to zoom in, tap again to mark
the exact spot, and it writes the clinical wording for that place. Add the type of pain, symptoms and where it spreads,
then copy a summary, save an image or PDF, or copy a ready-made question and open OpenEvidence.

**Hand to patient** turns the page into five big steps in everyday words: tap where it hurts, pick how it feels, how bad is it, when and how it started, what makes it better or worse. The last two can be skipped.
A patient can mark several places and say whether the pain travels between them and whether they started together. "Hand back" leads to
a neutral page, and from there the clinician opens the clinical wording. There is a list to choose from instead of tapping, for keyboards and screen readers.

**Exact at the joints:** 271 places on each body, 196 of them at the shoulder, elbow, wrist and hand, knee, ankle and foot. The heading names the smaller area
("Right medial arch", "Right lateral ankle"), and "over the" only appears when the finger is really on it, within about 1 cm (1.4 cm at the shoulder).
On a small screen the first tap at a joint comes closer and the next one marks, so places 1 cm apart can be hit with a finger.

**Painting an area:** press Paint under the body and colour in where it hurts, on the clinician's or the patient's screen. It shows in the image and the PDF, and the summary names the places it covers,
always as "roughly". Close up, labels name the patient's own left and right, and the bony points stand out and carry labelled dots: a tap on a dot marks exactly that place. The shading at the feet, hands and arms follows the
landmark list.

**Often goes with:** right on a place, the clinician sees what pain there commonly goes with and what can look the same, each with its source (`js/common.js`). Not a diagnosis.

**Everyday or medical words:** the switch at the top of the panel changes the whole page: the place, what is there, pain types, symptoms, warnings, search, the summary,
the image and the PDF. The question for OpenEvidence stays medical. The case itself doesn't change, so you can switch back and forth.

**When several spots are marked**, the clinician (never the patient's screen) also sees what they could have in common: a recognised referral pattern,
a nerve root or dermatome, neighbouring structures, or only the same side. Patterns that can be urgent are at the top. They are things to consider, not a diagnosis,
and they stay out of the copied summary and question. Every rule and its basis is in `js/connections.js`.

**From an organ to its pain:** choose an organ in the panel (or search for it), and the body turns to glass with that organ inside and soft patches on the skin where its pain is typically felt: red for
the main place, orange for where it can also be felt. Clinician only. 13 organs, each with the Merck Manual page it comes from; no clinician has checked the list yet. It is in `js/referred.js`.

**The slider under the body** goes from skin through muscle to bone. The view stands still, the layers fade into each other and the marked spots stay where they are. Muscles and bones load the first time it is touched.

**Muscles** are a layer of their own. A tap also says which muscles lie there, outermost first, and the search finds muscles by name (also "hamstrings" or "rotator cuff").
The muscles of the head, trunk and arms are one man's (BodyParts3D), reshaped to fit each body, so on the female body they are a man's muscles too. The hips, thighs and calves
come from scans of the same two people as the bodies. Where the fit isn't sure enough, no muscle is named: nothing is better than a wrong name.

**Bones:** the bodies came without bones in the feet, hands and arms. Those are one man's (BodyParts3D): 57 on each side, moved, turned and resized to fit each body but never bent, so on the female body
they are a man's bones too. They are approximate; a test keeps them inside the skin and near the places named after them. They load with the Bones or Muscles layer (585 KB, 346 KB zipped), never before.

**Loading:** a light body comes first and can be tapped straight away; the detailed skin replaces it a moment later, and muscles, bones, organs and vessels are
fetched when chosen. On a 5 Mbit/s line the first tap is possible after about 1.2 seconds (it was 11.2).

**Live page:** https://jameshho.github.io/pinpoint/ (GitHub Pages, from the `main` branch; pushing to `main` updates it).
The repository is public.
**On this Mac:** `python3 tools/serve.py` and open http://localhost:8174.

## What it can't do

- OpenEvidence has no way to receive a question through a link (checked 23 December 2026), so the question is copied for pasting.
  Showing its answers inside the page would need their paid API.
- Muscles are approximate. None are named at the bony points of the elbow and the muscle origins there, at much of the wrist and its edges, at the outer hamstring tendon and the fibular neck on
  some sides, in part of the armpit, and in part of the chest under the breast, because the fit disagreed with what is known to be there. The feet have no muscles, nor is there a fibularis brevis. The supraspinatus tendon is missing from
  the names at the shoulder, and the hamstring origin at the sit bone.
- The models have no skull, ribs, collarbone or shoulder blade, and no stomach. The wording for those areas comes from
  the landmark list instead, and so does the wording at the feet, hands and arms, where the bones are only shown. The skin's toes are not separated.
- The fitted foot bones and the places on the skin disagree in the midfoot: the three places at the tarsometatarsal joints lie 1.5 to 3 cm in front of the bones' joints, and the navicular on the inner side about
  2 cm below its bone. The bones agree with the foot they came from. In the hand the knuckles follow the places, so the metacarpals are up to a third too long and the finger bones too short. The olecranon lies about 2 cm under the skin, too deep.
- Dermatomes and distances are approximate: the map follows the ASIA key points, and distances are measured on the reference body.
- The connections between spots are a short list of taught patterns. Finding nothing doesn't mean the pains are unrelated, and a drawn spread isn't used.
- It has not been reviewed by a clinician. That includes the everyday words (places, descriptions, warnings), the connection rules, and where the places sit: the places
  at the feet, hands and arms were set by eye on the skin.

## Credits

- Bodies: *3D Reference Organ Set* for Male v1.5 and Female v1.5, Human Reference Atlas / HuBMAP, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), based on
  the Visible Human Project. Simplified, grouped and recoloured here.
- Bones of the feet, hands and arms, and muscles of the head, trunk and arms: BodyParts3D, © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
  Changed: reshaped to fit the bodies, simplified, merged and renamed.
- Muscles of the hips and legs: Center for Orthopaedic Biomechanics, University of Denver, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: moved into place, simplified and renamed.
  Andreassen, T. E., Hume, D. R., Hamilton, L. D., Walker, K. E., Higinbotham, S. E., & Shelburne, K. B. "Three-dimensional lower extremity musculoskeletal geometry of the
  Visible Human Female and Male." Scientific Data, 2022. doi: https://doi.org/10.1038/s41597-022-01905-2. And: Andreassen, T. E., Hume, D. R., Hamilton, L. D., Higinbotham, S. E. & Shelburne, K. B.
  "An Automated Process for 2D and 3D Finite Element Overclosure and Gap Adjustment using Radial Basis Function Networks." Arxiv, 1–13 2022. doi: https://doi.org/10.48550/arXiv.2209.06948.
  Full dataset: https://doi.org/10.56902/COB.vh.2022.0.
- [three.js](https://threejs.org) 0.188.0, MIT (`vendor/LICENSE`).
