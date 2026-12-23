# Pinpoint

A web page for showing where it hurts. Rotate a real 3D body (female or male), tap a part to zoom in, tap again to mark
the exact spot, and it writes the clinical wording for that place. Add the type of pain, symptoms and where it spreads,
then copy a summary, save an image or PDF, or copy a ready-made question and open OpenEvidence.

**Try it here:** `python3 tools/serve.py` and open http://localhost:8174.
**Not online yet** (checked 23 December 2026): GitHub Pages is off and the repository is private. Once it is on, the page is
https://jameshho.github.io/pinpoint/, from the `main` branch, and pushing to `main` updates it.

## What it can't do

- OpenEvidence has no way to receive a question through a link (checked 23 December 2026), so the question is copied for pasting.
  Showing its answers inside the page would need their paid API.
- The models have no muscles (apart from the rectus femoris), skull, ribs, arm, hand or foot bones, and no stomach. The wording for those areas comes from
  the landmark list instead. Toes are not separated.
- Dermatomes and distances are approximate: the map follows the ASIA key points, and distances are measured on the reference body.
- It has not been reviewed by a clinician.

## Credits

- Bodies: *3D Reference Organ Set* for Male v1.5 and Female v1.5, Human Reference Atlas / HuBMAP, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), based on
  the Visible Human Project. Simplified, grouped and recoloured here.
- [three.js](https://threejs.org) 0.188.0, MIT (`vendor/LICENSE`).
