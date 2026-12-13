Character pipeline (run from a scratch folder holding src.png, the source converted with `sips -s format png`):
1. `python cut.py`: rembg (isnet-general-use) cut-out plus a colour mask for the silver briefcase, 1px erode, defringe. Writes cut.png.
2. `python rig.py`: slices cut.png into layers (WebP + PNG fallback) and writes dist/assets/character/rig.json.
3. `node tools/character/markup.mjs`: writes the layered markup into dist/index.html between the rig markers.
Needs Pillow, numpy, opencv-python-headless, rembg.
