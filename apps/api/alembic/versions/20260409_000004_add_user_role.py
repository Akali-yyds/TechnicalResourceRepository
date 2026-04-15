"""add user role

Revision ID: 20260409_000004
Revises: 20260408_000003
Create Date: 2026-04-09 10:30:00
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op


revision = "20260409_000004"
down_revision = "20260408_000003"
branch_labels = None
depends_on = None


user_role_enum = sa.Enum("member", "admin", name="userrole")


def upgrade() -> None:
    user_role_enum.create(op.get_bind(), checkfirst=True)
    op.add_column(
        "users",
        sa.Column("role", user_role_enum, nullable=False, server_default="member"),
    )
    op.create_index("ix_users_role", "users", ["role"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_users_role", table_name="users")
    op.drop_column("users", "role")
    user_role_enum.drop(op.get_bind(), checkfirst=True)
