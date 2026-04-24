"""add resource cover image

Revision ID: 20260417_000009
Revises: 20260409_000008
Create Date: 2026-04-17 10:30:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "20260417_000009"
down_revision: str | None = "20260409_000008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("resources", sa.Column("cover_image_url", sa.String(length=2048), nullable=True))


def downgrade() -> None:
    op.drop_column("resources", "cover_image_url")
