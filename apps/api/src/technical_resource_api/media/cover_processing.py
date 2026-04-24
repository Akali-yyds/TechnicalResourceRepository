from pathlib import Path

from PIL import Image, ImageChops

EDGE_ALPHA_STOPS = (
    (0.0, 0.0),
    (0.2, 0.2),
    (1.0, 1.0),
)


def interpolate_progress(progress: float) -> float:
    clamped_progress = max(0.0, min(progress, 1.0))

    for index in range(1, len(EDGE_ALPHA_STOPS)):
        left_position, left_alpha = EDGE_ALPHA_STOPS[index - 1]
        right_position, right_alpha = EDGE_ALPHA_STOPS[index]

        if clamped_progress <= right_position:
            segment_span = max(right_position - left_position, 1e-6)
            local_progress = (clamped_progress - left_position) / segment_span
            return left_alpha + (right_alpha - left_alpha) * local_progress

    return EDGE_ALPHA_STOPS[-1][1]


def build_edge_alpha_mask(size: tuple[int, int], feather_px: int = 50) -> Image.Image:
    width, height = size
    mask = Image.new("L", (width, height), color=255)
    if width == 0 or height == 0 or feather_px <= 0:
        return mask

    effective_feather = min(feather_px, max(1, min(width, height) // 2))
    denominator = max(effective_feather - 1, 1)
    pixels = mask.load()

    for y in range(height):
        for x in range(width):
            distance_to_edge = min(x, y, width - 1 - x, height - 1 - y)
            if distance_to_edge >= effective_feather:
                alpha = 255
            else:
                progress = max(distance_to_edge, 0) / denominator
                alpha = round(255 * interpolate_progress(progress))
            pixels[x, y] = alpha

    return mask


def apply_edge_alpha(input_path: Path, output_path: Path, feather_px: int = 50) -> Path:
    with Image.open(input_path) as source_image:
        rgba_image = source_image.convert("RGBA")
        feather_mask = build_edge_alpha_mask(rgba_image.size, feather_px=feather_px)
        alpha_channel = rgba_image.getchannel("A")
        rgba_image.putalpha(ImageChops.multiply(alpha_channel, feather_mask))
        output_path.parent.mkdir(parents=True, exist_ok=True)
        rgba_image.save(output_path, format="PNG")

    return output_path
