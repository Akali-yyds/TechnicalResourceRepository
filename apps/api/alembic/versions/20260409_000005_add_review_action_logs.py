"""add review action logs

Revision ID: 20260409_000005
Revises: 20260409_000004
Create Date: 2026-04-09 10:55:00
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision = "20260409_000005"
down_revision = "20260409_000004"
branch_labels = None
depends_on = None


review_action_enum = sa.Enum("submitted", "approved", "rejected", name="reviewaction")
review_action_enum_ref = postgresql.ENUM(
    "submitted",
    "approved",
    "rejected",
    name="reviewaction",
    create_type=False,
)


def upgrade() -> None:
    review_action_enum.create(op.get_bind(), checkfirst=True)
    op.create_table(
        "review_action_logs",
        sa.Column("resource_id", sa.UUID(), nullable=False),
        sa.Column("actor_user_id", sa.UUID(), nullable=False),
        sa.Column("action", review_action_enum_ref, nullable=False),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], name=op.f("fk_review_action_logs_actor_user_id_users")),
        sa.ForeignKeyConstraint(["resource_id"], ["resources.id"], name=op.f("fk_review_action_logs_resource_id_resources")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_review_action_logs")),
    )
    op.create_index("ix_review_action_logs_action", "review_action_logs", ["action"], unique=False)
    op.create_index("ix_review_action_logs_actor_user_id", "review_action_logs", ["actor_user_id"], unique=False)
    op.create_index("ix_review_action_logs_resource_id", "review_action_logs", ["resource_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_review_action_logs_resource_id", table_name="review_action_logs")
    op.drop_index("ix_review_action_logs_actor_user_id", table_name="review_action_logs")
    op.drop_index("ix_review_action_logs_action", table_name="review_action_logs")
    op.drop_table("review_action_logs")
    review_action_enum.drop(op.get_bind(), checkfirst=True)
