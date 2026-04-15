from enum import StrEnum


class ResourceType(StrEnum):
    REPOSITORY = "repository"
    FRAMEWORK = "framework"
    APPLICATION = "application"
    WEBSITE = "website"
    SERVICE = "service"
    LOCAL_PROJECT = "local_project"
    TOOLKIT = "toolkit"
    MODEL = "model"
    DATASET = "dataset"


class SourceType(StrEnum):
    GITHUB = "github"
    GITLAB = "gitlab"
    WEBSITE = "website"
    LOCAL = "local"
    MANUAL = "manual"
    NPM = "npm"
    PYPI = "pypi"
    HUGGINGFACE = "huggingface"
    DOCKERHUB = "dockerhub"


class TagFacet(StrEnum):
    SCENARIO = "scenario"
    TECHNICAL = "technical"
    LANGUAGE = "language"
    FRAMEWORK = "framework"
    DEPENDENCY = "dependency"
    FORM = "form"
    RESOURCE = "resource"
    PLATFORM = "platform"
    PERSONAL_STATUS = "personal_status"


class PublicReviewStatus(StrEnum):
    DRAFT = "draft"
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class PublicVersionStatus(StrEnum):
    CURRENT = "current"
    NEEDS_REVIEW = "needs_review"
    SUPERSEDED = "superseded"


class PersonalResourceStatus(StrEnum):
    INBOX = "inbox"
    RESEARCHING = "researching"
    TESTED = "tested"
    ADOPTED = "adopted"
    DISCARDED = "discarded"


class PersonalResourceSourceKind(StrEnum):
    OWNED = "owned"
    PUBLIC_REFERENCE = "public_reference"
    IMPORTED_SNAPSHOT = "imported_snapshot"


class UserRole(StrEnum):
    MEMBER = "member"
    ADMIN = "admin"


class ReviewAction(StrEnum):
    SUBMITTED = "submitted"
    APPROVED = "approved"
    REJECTED = "rejected"
    MERGED = "merged"
