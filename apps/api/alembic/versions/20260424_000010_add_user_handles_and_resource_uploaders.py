"""add user handles and resource uploaders

Revision ID: 20260424_000010
Revises: 20260417_000009
Create Date: 2026-04-24 10:15:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = "20260424_000010"
down_revision: str | None = "20260417_000009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _slugify_local_part(value: str) -> str:
    normalized = "".join(char.lower() if char.isalnum() else "-" for char in value.strip())
    normalized = "-".join(part for part in normalized.split("-") if part)
    return normalized[:48] or "user"


def upgrade() -> None:
    op.add_column("users", sa.Column("immutable_handle", sa.String(length=80), nullable=True))
    op.add_column("users", sa.Column("avatar_url", sa.String(length=2048), nullable=True))
    op.add_column("resources", sa.Column("uploader_user_id", sa.Uuid(), nullable=True))
    op.create_index(op.f("ix_resources_uploader_user_id"), "resources", ["uploader_user_id"], unique=False)
    op.create_foreign_key(
        "fk_resources_uploader_user_id_users",
        "resources",
        "users",
        ["uploader_user_id"],
        ["id"],
    )

    connection = op.get_bind()
    metadata = sa.MetaData()
    users = sa.Table(
        "users",
        metadata,
        sa.Column("id", sa.Uuid()),
        sa.Column("email", sa.String(length=320)),
        sa.Column("immutable_handle", sa.String(length=80)),
    )
    resources = sa.Table(
        "resources",
        metadata,
        sa.Column("id", sa.Uuid()),
        sa.Column("uploader_user_id", sa.Uuid()),
    )
    user_resource_entries = sa.Table(
        "user_resource_entries",
        metadata,
        sa.Column("resource_id", sa.Uuid()),
        sa.Column("user_id", sa.Uuid()),
        sa.Column("source_kind", sa.String(length=32)),
        sa.Column("created_at", sa.DateTime(timezone=True)),
    )

    existing_handles: set[str] = set()
    user_rows = connection.execute(sa.select(users.c.id, users.c.email)).mappings().all()
    for row in user_rows:
        base = _slugify_local_part((row["email"] or "").split("@", 1)[0])
        candidate = base
        suffix = 2
        while candidate in existing_handles:
            candidate = f"{base}-{suffix}"
            suffix += 1
        existing_handles.add(candidate)
        connection.execute(
            users.update().where(users.c.id == row["id"]).values(immutable_handle=candidate)
        )

    owned_entry_rows = connection.execute(
        sa.select(
            user_resource_entries.c.resource_id,
            user_resource_entries.c.user_id,
            user_resource_entries.c.created_at,
        )
        .where(sa.cast(user_resource_entries.c.source_kind, sa.String(length=32)) == "owned")
        .order_by(user_resource_entries.c.resource_id.asc(), user_resource_entries.c.created_at.asc())
    ).mappings().all()
    seen_resources: set[object] = set()
    for row in owned_entry_rows:
        resource_id = row["resource_id"]
        if resource_id in seen_resources:
            continue
        seen_resources.add(resource_id)
        connection.execute(
            resources.update().where(resources.c.id == resource_id).values(uploader_user_id=row["user_id"])
        )

    op.alter_column("users", "immutable_handle", existing_type=sa.String(length=80), nullable=False)
    op.create_index(op.f("ix_users_immutable_handle"), "users", ["immutable_handle"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_users_immutable_handle"), table_name="users")
    op.drop_constraint("fk_resources_uploader_user_id_users", "resources", type_="foreignkey")
    op.drop_index(op.f("ix_resources_uploader_user_id"), table_name="resources")
    op.drop_column("resources", "uploader_user_id")
    op.drop_column("users", "avatar_url")
    op.drop_column("users", "immutable_handle")
