"""resource search index

Revision ID: 20260408_000003
Revises: 20260408_000002
Create Date: 2026-04-08 14:40:00
"""
from __future__ import annotations

from alembic import op


revision = "20260408_000003"
down_revision = "20260408_000002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_resources_search_document_fts
        ON resources
        USING GIN (to_tsvector('simple', search_document))
        """
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_resources_search_document_fts")
