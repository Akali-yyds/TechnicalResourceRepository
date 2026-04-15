"""add resource public state logs

Revision ID: 20260409_000006
Revises: 20260409_000005
Create Date: 2026-04-09 19:10:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "20260409_000006"
down_revision: str | None = "20260409_000005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "resource_public_state_logs",
        sa.Column("resource_id", sa.Uuid(), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=False),
        sa.Column("before_state", sa.JSON(), nullable=False),
        sa.Column("after_state", sa.JSON(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["resource_id"], ["resources.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_resource_public_state_logs_actor_user_id"),
        "resource_public_state_logs",
        ["actor_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_resource_public_state_logs_resource_id"),
        "resource_public_state_logs",
        ["resource_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_resource_public_state_logs_resource_id"), table_name="resource_public_state_logs")
    op.drop_index(op.f("ix_resource_public_state_logs_actor_user_id"), table_name="resource_public_state_logs")
    op.drop_table("resource_public_state_logs")
