import numpy as np, cv2
from PIL import Image
from rembg import remove, new_session
src = Image.open("src.png").convert("RGB")
rgbi = np.array(src).astype(int)
out = remove(src, session=new_session("isnet-general-use"))
al = np.array(out)[..., 3]
m = (al > 128).astype(np.uint8)
# briefcase box: rebuild from colour (case is blue-tinted or dark, checker is neutral 204/255)
x0, x1, y0, y1 = 348, 408, 500, 645
R, G, B = rgbi[..., 0], rgbi[..., 1], rgbi[..., 2]
neutral = (np.abs(B - R) < 7) & (np.abs(G - R) < 7) & (R > 190)
case = ((B - R) > 9) | (np.maximum(np.maximum(R, G), B) < 170)
box = np.zeros_like(m); box[y0:y1, x0:x1] = 1
cm = (case & ~neutral & (box == 1)).astype(np.uint8)
cm = cv2.morphologyEx(cm, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
cnts, _ = cv2.findContours(cm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
cm2 = np.zeros_like(cm); cv2.drawContours(cm2, cnts, -1, 1, -1)
pass
m = np.maximum(m, cm2)
m[(box == 1) & neutral] = 0
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
m = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 400]).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
m = cv2.erode(m, np.ones((3, 3), np.uint8), 1)
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
m = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 400]).astype(np.uint8)
alpha = cv2.GaussianBlur(m.astype(np.float32), (3, 3), 0.7) * m + cv2.GaussianBlur(m.astype(np.float32), (3, 3), 0.7) * (1 - m) * 0.0
rgb = rgbi.astype(np.uint8).copy()
inner = cv2.erode(m, np.ones((5, 5), np.uint8), 1)
edge = (m == 1) & (inner == 0)
fill = cv2.inpaint(rgb, (edge * 255).astype(np.uint8), 3, cv2.INPAINT_TELEA)
hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
checker = edge & (hsv[..., 1] < 25) & (hsv[..., 2] > 185)
rgb[checker] = fill[checker]
res = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
ys, xs = np.where(res[..., 3] > 0)
oy, ox = ys.min() - 4, xs.min() - 4
res = res[oy:ys.max() + 5, ox:xs.max() + 5]
Image.fromarray(res).save("cut.png")
open("cut_offset.txt", "w").write(f"{ox} {oy}")
print(res.shape, "offset", ox, oy, "checker-edge fixed", int(checker.sum()))
ims = []
for col in ((201, 242, 91), (236, 231, 219)):
    bg = Image.new("RGBA", (res.shape[1], res.shape[0]), col + (255,)); bg.alpha_composite(Image.fromarray(res)); ims.append(bg.convert("RGB"))
w = res.shape[1]; c = Image.new("RGB", (w * 2 + 260, res.shape[0]), "white"); c.paste(ims[0], (0, 0)); c.paste(ims[1], (w, 0))
c.paste(ims[0].crop((w - 90, 440, w, 620)).resize((260, 520), Image.NEAREST), (2 * w, 0)); c.save("prev_both.png")
