import json, os, numpy as np, cv2
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "dist", "assets", "character", "layers")
cut = np.array(Image.open("cut.png").convert("RGBA"))
H, W = cut.shape[:2]
def poly(pts):
    im = Image.new("L", (W, H), 0); ImageDraw.Draw(im).polygon(pts, fill=1); return np.array(im).astype(bool)
A = cut[..., 3] > 0
P = {
 "head":  [(0,0),(W,0),(W,258),(131,258),(129,272),(96,272),(94,258),(0,258)],
 "torso": [(0,246),(W,246),(W,470),(178,470),(166,468),(118,434),(58,434),(56,462),(0,462)],
 "armL":  [(44,288),(60,288),(74,300),(70,340),(64,390),(58,440),(55,458),(54,504),(10,504),(12,440),(20,380),(28,330),(38,298)],
 "armR":  [(150,288),(178,290),(196,320),(204,380),(210,440),(210,497),(172,497),(171,455),(167,400),(160,350),(150,320)],
 "case":  [(168,497),(226,497),(226,612),(166,612)],
 "legL":  [(48,426),(116,426),(116,502),(106,512),(102,640),(98,H),(4,H),(10,650),(54,640),(56,500)],
 "legR":  [(106,426),(176,426),(170,620),(214,650),(214,H),(128,H),(124,640),(114,512),(106,502)],
}
M = {k: poly(v) for k, v in P.items()}
behind = {"armL": poly([(54,296),(74,296),(72,460),(54,460)]),
          "armR": poly([(148,296),(170,300),(170,400),(168,466),(160,466)])}
rgb = cut[..., :3].copy()
def fill(rgbsrc, have, want):
    # colour-extend: inpaint pixels in want-but-not-have from have
    hole = (want & ~have).astype(np.uint8) * 255
    known = rgbsrc.copy(); known[~have] = 0
    return cv2.inpaint(known, hole, 5, cv2.INPAINT_TELEA)
layers = {}
# head
layers["head"] = (rgb, A & M["head"])
# torso base: minus arms, plus body behind arms and neck under chin, colour-extended
tor = A & M["torso"] & ~M["armL"] & ~M["armR"]
neck = poly([(97,246),(128,246),(128,262),(97,262)])
tor_rgb = rgb.copy()
for y in range(246, 262): tor_rgb[y, 97:129] = rgb[266, 97:129]
tor_have = tor & ~neck
want = tor | behind["armL"] | behind["armR"] | neck
t2 = fill(tor_rgb, tor_have, want & ~neck); t2[neck] = tor_rgb[neck]
layers["torso"] = (t2, want)
# arms: arm R keeps the hand; the case (with its dark handle up into the fist) is its own child layer
dark = cut[..., :3].max(-1) < 125
handle = poly([(180,476),(201,476),(201,506),(180,506)]) & dark
case_m = A & (M["case"] | handle)
layers["armL"] = (rgb, A & M["armL"])
arm_r = A & M["armR"] & ~M["case"]
skin = arm_r & ~handle
layers["armR"] = (fill(rgb, skin, arm_r), arm_r)
layers["case"] = (rgb, case_m)
# legs: pixels hidden under the jacket become trouser colour so a swing never shows jacket below the hem
for k in ("legL", "legR"):
    lm = A & M[k] & ~M["armL"] & ~M["armR"] & ~M["case"]
    under = lm & M["torso"]
    trous = lm & ~M["torso"]
    l2 = fill(rgb, trous, lm)
    layers[k] = (l2, lm)
S = 0.6
rig = {"source": "assets/character/source.avif", "scale": S, "size": [round(W*S), round(H*S)], "layers": {}}
piv = {"head": (112,266), "torso": (112,462), "armL": (56,308), "armR": (166,308), "case": (191,500), "legL": (84,446), "legR": (140,446)}
anch = {"armL": {"shoulder": (56,308), "hand": (34,488)}, "armR": {"shoulder": (166,308), "hand": (190,488)}, "legL": {"hip": (84,446), "foot": (56,672)}, "legR": {"hip": (140,446), "foot": (168,672)},
        "head": {"neck": (112,266)}, "torso": {"neck": (112,266), "shoulderL": (56,308), "shoulderR": (166,308), "hipL": (84,446), "hipR": (140,446)},
        "case": {"handle": (191,488)}}
total = 0
for k, (src, m) in layers.items():
    ys, xs = np.where(m); x0, y0, x1, y1 = xs.min(), ys.min(), xs.max()+1, ys.max()+1
    im = np.zeros((H, W, 4), np.uint8); im[..., :3] = src; im[..., 3] = np.where(m, np.maximum(cut[..., 3], 255 * (~A)), 0)
    im[..., 3] = np.where(m & A, cut[..., 3], np.where(m, 255, 0))
    crop = Image.fromarray(im[y0:y1, x0:x1])
    w, h = round((x1-x0)*S), round((y1-y0)*S)
    crop = crop.resize((w, h), Image.LANCZOS)
    crop.save(f"{OUT}/{k}.webp", "WEBP", quality=82, method=6, alpha_quality=90)
    crop.save(f"{OUT}/{k}.png", optimize=True)
    sz = __import__("os").path.getsize(f"{OUT}/{k}.webp"); total += sz
    rig["layers"][k] = {"file": f"layers/{k}.webp", "fallback": f"layers/{k}.png", "width": w, "height": h,
        "x": round(x0*S, 1), "y": round(y0*S, 1),
        "pivot": [round(piv[k][0]*S, 1), round(piv[k][1]*S, 1)],
        "anchors": {n: [round(p[0]*S, 1), round(p[1]*S, 1)] for n, p in anch[k].items()}}
rig["layers"]["case"]["parent"] = "armR"
rig["order"] = ["legL", "legR", "torso", "armL", "armR", "head"]
rig["ranges"] = {"armL": [-35, 38], "armR": [-35, 35], "legL": [-12, 12], "legR": [-12, 12], "head": [-6, 6]}
json.dump(rig, open(f"{OUT}/../rig.json", "w"), indent=1)
print("webp bytes", total)
# rest composite vs original
canvas = Image.new("RGBA", (round(W*S), round(H*S)), (236,231,219,255))
for k in ["legL","legR","torso","armL","armR","case","head"]:
    L = rig["layers"][k]; canvas.alpha_composite(Image.open(f"{OUT}/{k}.png"), (round(L["x"]), round(L["y"])))
ref = Image.new("RGBA", canvas.size, (236,231,219,255)); ref.alpha_composite(Image.open("cut.png").resize(canvas.size, Image.LANCZOS))
d = np.abs(np.array(canvas).astype(int) - np.array(ref).astype(int))[..., :3].max(-1)
print("rest diff: px>40:", int((d > 40).sum()), "max", int(d.max()))
c = Image.new("RGB", (canvas.width*2, canvas.height)); c.paste(canvas.convert("RGB"), (0,0)); c.paste(ref.convert("RGB"), (canvas.width,0)); c.save("rest.png")
