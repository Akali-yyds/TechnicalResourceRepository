"""add merged review action

Revision ID: 20260409_000007
Revises: 20260409_000006
Create Date: 2026-04-09 19:20:00
"""

from collections.abc import Sequence

from alembic import op


revision: str = "20260409_000007"
down_revision: str | None = "20260409_000006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TYPE reviewaction ADD VALUE IF NOT EXISTS 'merged'")


def downgrade() -> None:
    # PostgreSQL enums do not support dropping a single value safely in-place.
    pass
