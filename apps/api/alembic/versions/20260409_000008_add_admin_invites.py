"""add admin invites

Revision ID: 20260409_000008
Revises: 20260409_000007
Create Date: 2026-04-09 20:35:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "20260409_000008"
down_revision: str | None = "20260409_000007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "admin_invites",
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("token", sa.String(length=255), nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_admin_invites_created_by_user_id"), "admin_invites", ["created_by_user_id"], unique=False)
    op.create_index(op.f("ix_admin_invites_email"), "admin_invites", ["email"], unique=False)
    op.create_index(op.f("ix_admin_invites_token"), "admin_invites", ["token"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_admin_invites_token"), table_name="admin_invites")
    op.drop_index(op.f("ix_admin_invites_email"), table_name="admin_invites")
    op.drop_index(op.f("ix_admin_invites_created_by_user_id"), table_name="admin_invites")
    op.drop_table("admin_invites")
