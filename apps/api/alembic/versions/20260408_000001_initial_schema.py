"""initial schema

Revision ID: 20260408_000001
Revises: None
Create Date: 2026-04-08 11:30:00
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision = "20260408_000001"
down_revision = None
branch_labels = None
depends_on = None


public_review_status = postgresql.ENUM(
    "draft", "pending", "approved", "rejected", name="publicreviewstatus", create_type=False
)
public_version_status = postgresql.ENUM(
    "current",
    "needs_review",
    "superseded",
    name="publicversionstatus",
    create_type=False,
)
resource_type = postgresql.ENUM(
    "repository",
    "framework",
    "application",
    "website",
    "service",
    "local_project",
    "toolkit",
    "model",
    "dataset",
    name="resourcetype",
    create_type=False,
)
source_type = postgresql.ENUM(
    "github",
    "gitlab",
    "website",
    "local",
    "manual",
    "npm",
    "pypi",
    "huggingface",
    "dockerhub",
    name="sourcetype",
    create_type=False,
)
tag_facet = postgresql.ENUM(
    "scenario",
    "technical",
    "language",
    "framework",
    "dependency",
    "form",
    "resource",
    "platform",
    "personal_status",
    name="tagfacet",
    create_type=False,
)
personal_resource_status = postgresql.ENUM(
    "inbox",
    "researching",
    "tested",
    "adopted",
    "discarded",
    name="personalresourcestatus",
    create_type=False,
)
personal_resource_source_kind = postgresql.ENUM(
    "owned",
    "public_reference",
    "imported_snapshot",
    name="personalresourcesourcekind",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    public_review_status.create(bind, checkfirst=True)
    public_version_status.create(bind, checkfirst=True)
    resource_type.create(bind, checkfirst=True)
    source_type.create(bind, checkfirst=True)
    tag_facet.create(bind, checkfirst=True)
    personal_resource_status.create(bind, checkfirst=True)
    personal_resource_source_kind.create(bind, checkfirst=True)

    op.create_table(
        "resources",
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("normalized_name", sa.String(length=255), nullable=False),
        sa.Column("aliases", sa.JSON(), nullable=False),
        sa.Column("resource_type", resource_type, nullable=False),
        sa.Column("source_type", source_type, nullable=False),
        sa.Column("source_url", sa.String(length=1024), nullable=False),
        sa.Column("official_site_url", sa.String(length=1024), nullable=True),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("technical_overview", sa.Text(), nullable=False),
        sa.Column("use_cases", sa.Text(), nullable=False),
        sa.Column("advantages", sa.Text(), nullable=False),
        sa.Column("limitations", sa.Text(), nullable=False),
        sa.Column("pricing_model", sa.String(length=120), nullable=True),
        sa.Column("platform_support", sa.JSON(), nullable=False),
        sa.Column("metadata_snapshot", sa.JSON(), nullable=False),
        sa.Column("metadata_enriched", sa.Boolean(), nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("search_document", sa.Text(), nullable=False),
        sa.Column("search_vector", sa.String(length=2048), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_resources")),
        sa.UniqueConstraint("resource_type", "source_url", name="uq_resources_resource_type"),
    )
    op.create_index(op.f("ix_resources_name"), "resources", ["name"], unique=False)
    op.create_index(op.f("ix_resources_normalized_name"), "resources", ["normalized_name"], unique=False)
    op.create_index(op.f("ix_resources_resource_type"), "resources", ["resource_type"], unique=False)
    op.create_index(op.f("ix_resources_source_type"), "resources", ["source_type"], unique=False)

    op.create_table(
        "tags",
        sa.Column("facet", tag_facet, nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("display_name_zh", sa.String(length=120), nullable=False),
        sa.Column("display_name_en", sa.String(length=120), nullable=True),
        sa.Column("aliases", sa.JSON(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tags")),
        sa.UniqueConstraint("facet", "slug", name="uq_tags_facet"),
    )
    op.create_index(op.f("ix_tags_facet"), "tags", ["facet"], unique=False)

    op.create_table(
        "users",
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=True),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
    )
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=True)

    op.create_table(
        "resource_public_states",
        sa.Column("resource_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("review_status", public_review_status, nullable=False),
        sa.Column("is_public", sa.Boolean(), nullable=False),
        sa.Column("is_featured", sa.Boolean(), nullable=False),
        sa.Column("is_archived", sa.Boolean(), nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=False),
        sa.Column("admin_notes", sa.Text(), nullable=False),
        sa.Column("version_status", public_version_status, nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["resource_id"], ["resources.id"], name=op.f("fk_resource_public_states_resource_id_resources")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_resource_public_states")),
        sa.UniqueConstraint("resource_id", name="uq_resource_public_states_resource_id"),
    )
    op.create_index(op.f("ix_resource_public_states_review_status"), "resource_public_states", ["review_status"], unique=False)

    op.create_table(
        "resource_tag_assignments",
        sa.Column("resource_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("tag_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["resource_id"], ["resources.id"], name=op.f("fk_resource_tag_assignments_resource_id_resources")),
        sa.ForeignKeyConstraint(["tag_id"], ["tags.id"], name=op.f("fk_resource_tag_assignments_tag_id_tags")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_resource_tag_assignments")),
        sa.UniqueConstraint("resource_id", "tag_id", name="uq_resource_tag_assignments_resource_id"),
    )

    op.create_table(
        "user_resource_entries",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("resource_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_kind", personal_resource_source_kind, nullable=False),
        sa.Column("personal_status", personal_resource_status, nullable=False),
        sa.Column("personal_note", sa.Text(), nullable=False),
        sa.Column("rating", sa.Numeric(precision=3, scale=2), nullable=True),
        sa.Column("private_tags", sa.JSON(), nullable=False),
        sa.Column("saved_at", sa.String(length=40), nullable=True),
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["resource_id"], ["resources.id"], name=op.f("fk_user_resource_entries_resource_id_resources")),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_user_resource_entries_user_id_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_resource_entries")),
        sa.UniqueConstraint("user_id", "resource_id", name="uq_user_resource_entries_user_id"),
    )
    op.create_index(op.f("ix_user_resource_entries_personal_status"), "user_resource_entries", ["personal_status"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_user_resource_entries_personal_status"), table_name="user_resource_entries")
    op.drop_table("user_resource_entries")
    op.drop_table("resource_tag_assignments")
    op.drop_index(op.f("ix_resource_public_states_review_status"), table_name="resource_public_states")
    op.drop_table("resource_public_states")
    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.drop_table("users")
    op.drop_index(op.f("ix_tags_facet"), table_name="tags")
    op.drop_table("tags")
    op.drop_index(op.f("ix_resources_source_type"), table_name="resources")
    op.drop_index(op.f("ix_resources_resource_type"), table_name="resources")
    op.drop_index(op.f("ix_resources_normalized_name"), table_name="resources")
    op.drop_index(op.f("ix_resources_name"), table_name="resources")
    op.drop_table("resources")

    bind = op.get_bind()
    personal_resource_source_kind.drop(bind, checkfirst=True)
    personal_resource_status.drop(bind, checkfirst=True)
    tag_facet.drop(bind, checkfirst=True)
    source_type.drop(bind, checkfirst=True)
    resource_type.drop(bind, checkfirst=True)
    public_version_status.drop(bind, checkfirst=True)
    public_review_status.drop(bind, checkfirst=True)
