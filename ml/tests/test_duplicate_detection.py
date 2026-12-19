from io import BytesIO

from PIL import Image, ImageDraw

from agritalk_ml.data.validation.duplicates import difference_hash, near_duplicate_groups


def _leaf_image(*, shift: int = 0) -> bytes:
    image = Image.new("RGB", (96, 80), "white")
    draw = ImageDraw.Draw(image)
    draw.ellipse((20 + shift, 15, 72 + shift, 67), fill=(50, 130, 60))
    draw.line((20 + shift, 48, 70 + shift, 32), fill=(20, 80, 30), width=4)
    output = BytesIO()
    image.save(output, format="JPEG")
    return output.getvalue()


def test_difference_hash_groups_near_duplicate_images() -> None:
    first = difference_hash(_leaf_image())
    near = difference_hash(_leaf_image(shift=1))
    different = first ^ 0xFFFFFFFFFFFFFFFF
    assert near_duplicate_groups({"a.jpg": first, "b.jpg": near, "c.jpg": different}) == [
        ["a.jpg", "b.jpg"]
    ]
