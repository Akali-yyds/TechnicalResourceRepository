"""resource soft delete and normalized locator

Revision ID: 20260408_000002
Revises: 20260408_000001
Create Date: 2026-04-08 12:10:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20260408_000002"
down_revision = "20260408_000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("resources", sa.Column("normalized_source_url", sa.String(length=1024), nullable=True))
    op.add_column("resources", sa.Column("deleted_at", sa.DateTime(), nullable=True))
    op.execute("UPDATE resources SET normalized_source_url = source_url WHERE normalized_source_url IS NULL")
    op.alter_column("resources", "normalized_source_url", nullable=False)
    op.drop_constraint("uq_resources_resource_type", "resources", type_="unique")
    op.create_unique_constraint(
        "uq_resources_resource_type_normalized_source_url",
        "resources",
        ["resource_type", "normalized_source_url"],
    )
    op.create_index(op.f("ix_resources_normalized_source_url"), "resources", ["normalized_source_url"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_resources_normalized_source_url"), table_name="resources")
    op.drop_constraint("uq_resources_resource_type_normalized_source_url", "resources", type_="unique")
    op.create_unique_constraint("uq_resources_resource_type", "resources", ["resource_type", "source_url"])
    op.drop_column("resources", "deleted_at")
    op.drop_column("resources", "normalized_source_url")
