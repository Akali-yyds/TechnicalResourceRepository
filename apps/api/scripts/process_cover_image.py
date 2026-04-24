from __future__ import annotations

import argparse
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SRC_ROOT = PROJECT_ROOT / "src"
if str(SRC_ROOT) not in sys.path:
    sys.path.insert(0, str(SRC_ROOT))

from technical_resource_api.media.cover_processing import apply_edge_alpha


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Apply edge alpha feathering to a cover image")
    parser.add_argument("input_path", type=Path)
    parser.add_argument("output_path", type=Path)
    parser.add_argument("--feather-px", type=int, default=50)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    apply_edge_alpha(args.input_path, args.output_path, feather_px=args.feather_px)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
