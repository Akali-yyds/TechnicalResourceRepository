import uuid
from datetime import datetime
from enum import Enum as PythonEnum

from sqlalchemy import Enum, MetaData, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class UUIDPrimaryKeyMixin:
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class SearchDocumentMixin:
    search_document: Mapped[str] = mapped_column(
        Text,
        default="",
        nullable=False,
        comment="Unified weighted search text assembled from name, aliases, content, and tags.",
    )
    search_vector: Mapped[str | None] = mapped_column(
        String(2048),
        nullable=True,
        comment="Reserved for PostgreSQL tsvector materialization in a future migration.",
    )


def enum_column(enum_cls: type[PythonEnum]) -> Enum:
    return Enum(
        enum_cls,
        values_callable=lambda members: [member.value for member in members],
        native_enum=True,
    )
