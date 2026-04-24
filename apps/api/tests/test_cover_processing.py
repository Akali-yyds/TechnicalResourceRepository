from pathlib import Path

from PIL import Image

from technical_resource_api.media.cover_processing import apply_edge_alpha


def test_apply_edge_alpha_adds_transparency_to_all_edges(tmp_path: Path) -> None:
    input_path = tmp_path / "input.png"
    output_path = tmp_path / "output.png"

    Image.new("RGBA", (80, 60), (255, 255, 255, 255)).save(input_path)

    apply_edge_alpha(input_path, output_path, feather_px=50)

    with Image.open(output_path) as processed:
        alpha = processed.getchannel("A")
        assert alpha.getpixel((0, 0)) == 0
        assert alpha.getpixel((40, 0)) == 0
        assert alpha.getpixel((0, 30)) == 0
        assert alpha.getpixel((40, 30)) == 255
        assert 150 < alpha.getpixel((40, 15)) < 255
        assert 150 < alpha.getpixel((15, 30)) < 255
