"""Render the lightweight AgriTalk concept walkthrough (Pillow + imageio-ffmpeg)."""

from __future__ import annotations

import math
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/media/agritalk-demo-motion.mp4"
POSTER = ROOT / "docs/media/agritalk-demo-poster.png"
W, H, FPS = 1280, 720, 24
BG = (10, 12, 10)
SAGE = (141, 164, 137)
MUTED = (173, 180, 168)
TEXT = (242, 242, 238)
PANEL = (29, 34, 30)
WARM = (201, 138, 82)

FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
font = lambda size, bold=False: ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)

SCENES = [
    ("Every crop concern starts with a story.", "A small detail can get lost when it is hard to find the right words.", "THE COMMUNICATION GAP", "What changed on your crop?", "My maize leaves dey get spots and dry.", "Start by listening to the farmer's own words."),
    ("Speak in the language that feels natural.", "Describe what you see in Nigerian English or Pidgin.", "FAMILIAR LANGUAGE", "No problem. Tell me in your own words.", "The spots start last week. Some leaves don dry.", "Voice-first support can make it easier to be heard."),
    ("Good questions make details clearer.", "Follow up on crop, timing, affected plants and change over time.", "FOLLOW-UP QUESTIONS", "When did you notice? Is it spreading?", "Na last week. E dey spread small.", "Short questions turn a broad concern into useful detail."),
    ("Keep the farmer's context in view.", "Crop choices and confirmed preferences can guide a more relevant conversation.", "FARMER CONTEXT", "You grow maize and cassava in Oyo.", "Yes. I prefer short voice replies.", "Farmer-controlled context helps the conversation feel personal."),
    ("Turn answers into an investigation case.", "Crop, symptoms, timing and an optional photo belong together.", "STRUCTURED CASE", "Maize · leaf spots · started last week", "Photo added for review.", "A clearer case is easier to revisit and share."),
    ("Bring farmer and adviser closer.", "Clear notes can make the next conversation more useful.", "SHARED UNDERSTANDING", "Here is what I noticed on the crop.", "We can review this with local advice.", "AgriTalk supports the conversation and local expertise."),
    ("Clearer conversations. Better-informed next steps.", "Voice-first crop investigation for cassava, maize and pepper.", "AGRITALK MVP", "Ask · clarify · organize the concern", "Simulated mobile preview · no diagnosis", "The current mobile conversation is a scripted preview."),
]


def rounded(draw: ImageDraw.ImageDraw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def fit_text(draw, text, xy, fnt, fill, max_width, spacing=8):
    words, lines, line = text.split(), [], ""
    for word in words:
        candidate = f"{line} {word}".strip()
        if draw.textbbox((0, 0), candidate, font=fnt)[2] <= max_width:
            line = candidate
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    x, y = xy
    for line in lines:
        draw.text((x, y), line, font=fnt, fill=fill)
        y += fnt.size + spacing
    return y


def leaf_silhouette(image: Image.Image, t: float) -> None:
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    for i in range(5):
        x = 82 + i * 62
        sway = math.sin(t * 1.2 + i * .75) * 12
        base_y = 680
        d.line([(x, base_y), (x + sway, 540), (x - 18 + sway, 408)], fill=(74, 103, 68, 68), width=3)
        for j in range(4):
            yy = 570 - j * 43
            side = -1 if (i + j) % 2 else 1
            ex = x + sway + side * (35 + j * 3)
            ey = yy - 34
            d.ellipse((min(ex, x + sway) - 8, min(ey, yy) - 7, max(ex, x + sway) + 8, max(ey, yy) + 7), fill=(84, 119, 75, 48))
    image.alpha_composite(overlay)


def phone_panel(draw: ImageDraw.ImageDraw, scene: int, progress: float, t: float) -> None:
    slide = int((1 - min(1, progress / .45)) * 28)
    x0, y0 = 760 + slide, 44
    x1, y1 = x0 + 402, y0 + 632
    rounded(draw, (x0, y0, x1, y1), 42, (20, 23, 20), outline=(65, 75, 64), width=2)
    rounded(draw, (x0 + 12, y0 + 12, x1 - 12, y1 - 12), 34, (15, 17, 15))
    rounded(draw, (x0 + 157, y0 + 8, x0 + 245, y0 + 26), 12, (8, 8, 8))
    d = draw
    d.text((x0 + 34, y0 + 48), "‹", font=font(34, True), fill=TEXT)
    d.text((x0 + 82, y0 + 53), "Crop investigation", font=font(18, True), fill=TEXT)
    d.text((x0 + 82, y0 + 79), "Maize  ·  demo conversation", font=font(12), fill=MUTED)
    rounded(d, (x0 + 22, y0 + 119, x1 - 22, y0 + 157), 13, (49, 39, 30))
    d.text((x0 + 36, y0 + 131), "SIMULATED PREVIEW  ·  NO DIAGNOSIS", font=font(10, True), fill=(228, 185, 142))

    bubble_y = y0 + 185
    rounded(d, (x0 + 24, bubble_y, x0 + 315, bubble_y + 92), 18, PANEL)
    fit_text(d, SCENES[scene][3], (x0 + 40, bubble_y + 14), font(13), TEXT, 253, 5)
    bubble_y += 108
    rounded(d, (x0 + 102, bubble_y, x1 - 24, bubble_y + 86), 18, (53, 69, 52))
    fit_text(d, SCENES[scene][4], (x0 + 117, bubble_y + 13), font(13), TEXT, 224, 5)
    if scene in (3, 4, 5):
        summary_y = bubble_y + 101
        rounded(d, (x0 + 24, summary_y, x1 - 24, summary_y + 74), 15, (41, 46, 39), outline=(76, 88, 72))
        summary = (
            "Farm context  ·  Maize  ·  Cassava" if scene == 3 else
            "Case notes  ·  leaf spots  ·  1 week" if scene == 4 else
            "Next step  ·  review with local adviser"
        )
        fit_text(d, summary, (x0 + 39, summary_y + 14), font(12, True), (194, 207, 187), 258, 4)
        if scene == 4:
            d.text((x0 + 39, summary_y + 49), "＋   Optional photo attached", font=font(11), fill=MUTED)

    # Floating composer; solid tonal surface avoids expensive glass blur.
    composer_y = y1 - 86
    rounded(d, (x0 + 22, composer_y, x1 - 22, composer_y + 54), 27, (34, 37, 33), outline=(59, 66, 57))
    d.text((x0 + 43, composer_y + 18), "Describe what you notice…", font=font(12), fill=(155, 158, 151))
    d.ellipse((x1 - 71, composer_y + 7, x1 - 30, composer_y + 48), fill=SAGE)
    d.text((x1 - 59, composer_y + 13), "↑", font=font(23, True), fill=BG)


def render_scene(index: int, progress: float, time_s: float) -> Image.Image:
    p = max(0, min(1, progress))
    easing = 1 - (1 - p) ** 3
    image = Image.new("RGBA", (W, H), BG + (255,))
    # Restrained radial field glow is static in shape and gently shifts position.
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gx, gy = 80 + int(math.sin(time_s * .4) * 14), 720
    for r in range(430, 0, -12):
        alpha = int(10 * (1 - r / 430))
        gd.ellipse((gx - r, gy - r, gx + r, gy + r), fill=(44, 74, 43, alpha))
    image.alpha_composite(glow)
    leaf_silhouette(image, time_s)
    d = ImageDraw.Draw(image)

    # Brand mark and calm overline.
    d.ellipse((84, 72, 130, 118), fill=(32, 40, 31), outline=(78, 98, 74), width=2)
    d.text((97, 81), "A", font=font(26, True), fill=SAGE)
    d.text((145, 85), "AGRITALK", font=font(16, True), fill=TEXT)
    d.text((145, 107), "FIELD NOTES  /  VOICE FIRST", font=font(10, True), fill=MUTED)

    title, subtitle, tag, _, _, footer = SCENES[index]
    label_p = min(1, p / .48)
    text_p = min(1, max(0, (p - .08) / .72))
    text_ease = 1 - (1 - text_p) ** 3
    label_color = (*SAGE, int(255 * label_p))
    d.text((84 + int((1 - label_p) * 18), 222), tag, font=font(12, True), fill=label_color)
    title_y = fit_text(d, title, (84 + int((1 - text_ease) * 22), 260), font(46, True), TEXT, 590, 6)
    fit_text(d, subtitle, (86 + int((1 - text_ease) * 22), title_y + 10), font(20), MUTED, 555, 11)

    # Process ribbon gives the walkthrough a clear narrative.
    items = [("01", "Speak"), ("02", "Clarify"), ("03", "Share")]
    y = 530
    for i, (n, label) in enumerate(items):
        x = 86 + i * 205
        active = (index in (0, 1) and i == 0) or (index in (2, 3) and i == 1) or index >= 4 and i == 2
        d.ellipse((x, y, x + 34, y + 34), fill=SAGE if active else (37, 42, 37))
        d.text((x + 8, y + 8), n, font=font(11, True), fill=BG if active else MUTED)
        d.text((x + 45, y + 8), label, font=font(14, True), fill=TEXT if active else MUTED)
    d.text((86, 640), footer, font=font(13), fill=(188, 197, 183))
    phone_panel(d, index, easing, time_s)
    return image.convert("RGB")


def render_frame(time_s: float) -> Image.Image:
    scene_len, fade = 8.9, .62
    index = min(len(SCENES) - 1, int(time_s // scene_len))
    local = time_s - index * scene_len
    if index > 0 and local < fade:
        old = render_scene(index - 1, 1, time_s)
        new = render_scene(index, local / fade, time_s)
        blend = 1 - (1 - local / fade) ** 3
        return Image.blend(old, new, blend)
    return render_scene(index, min(1, local / .5), time_s)


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    duration = len(SCENES) * 8.9
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    writer = imageio_ffmpeg.write_frames(
        str(OUT), (W, H), fps=FPS, codec="libx264", quality=8,
        macro_block_size=1, output_params=["-movflags", "+faststart"],
    )
    writer.send(None)
    for frame_number in range(round(duration * FPS)):
        t = frame_number / FPS
        writer.send(render_frame(t).tobytes())
    writer.close()
    render_frame(16.0).save(POSTER, optimize=True)
    print(f"Rendered {duration:.1f}s motion video: {OUT}")
    print(f"Poster: {POSTER}")
    print(f"Encoder: {ffmpeg}")


if __name__ == "__main__":
    main()
