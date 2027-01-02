"""Turns pages into an image file and into pictures that look like phone photos."""
import os, cv2, numpy as np, pypdfium2 as pdfium
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(7)
page = lambda n, p, dpi=200: cv2.cvtColor(np.array(pdfium.PdfDocument(f'{n}.pdf')[p - 1].render(scale=dpi / 72).to_pil().convert('RGB')), cv2.COLOR_RGB2BGR)
cv2.imwrite('5-class-registration-image.png', page('2-class-registration-sections', 1, 150))
def photo(img, out, corners, light, blur, noise, desk, q):
    W, H = 1512, 2016; h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); bend = 9 * np.sin(xx / w * np.pi * 1.3)
    img = cv2.remap(img, xx, yy + bend, cv2.INTER_LINEAR, borderValue=(255, 255, 255))
    m = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(corners) * np.float32([W, H]))
    m = m.astype(np.float64)
    grain = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), sigmaX=60, sigmaY=1.2); grain /= grain.std()
    bg = np.float32(desk)[None, None] + grain[..., None] * 7
    small = cv2.warpPerspective(img, m, (W, H), flags=cv2.INTER_AREA).astype(np.float32)
    mask = cv2.GaussianBlur(cv2.warpPerspective(np.full((h, w), 1, np.float32), m, (W, H)), (0, 0), 1)[..., None]
    sh = cv2.GaussianBlur(np.roll(mask[..., 0], (14, 12), (0, 1)), (0, 0), 14)[..., None]
    pic = bg * (1 - .45 * sh) * (1 - mask) + small * np.float32([.90, .95, .97]) * mask
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); x /= W; y /= H
    l = light[0] + (light[1] - light[0]) * np.clip(x * .6 + y * .5, 0, 1); hand = 1 / (1 + np.exp(-(x + y * .7 - light[2]) * 16)); l = l * (1 - light[3] * hand)
    pic = pic * l[..., None]
    if blur: pic = cv2.GaussianBlur(pic, (0, 0), blur)
    cv2.imwrite(out, np.clip(pic + rng.normal(0, noise, pic.shape), 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
photo(page('1-visit-feedback-no-sections', 1), '6-visit-feedback-photo-good.jpg', [[.09, .07], [.93, .05], [.96, .95], [.05, .93]], (1.02, .9, 1.25, .18), .5, 2.5, (70, 105, 140), 88)
photo(page('3-volunteer-application-long', 2), '7-volunteer-page-2-photo-poor.jpg', [[.17, .05], [.95, .13], [.84, .96], [.03, .84]], (.78, .42, .95, .35), 1.7, 8, (60, 62, 66), 60)
