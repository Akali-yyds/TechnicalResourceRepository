class DomainError(Exception):
    code = "domain_error"
    status_code = 400

    def __init__(self, message: str, *, details: list[dict] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class ConflictError(DomainError):
    code = "conflict"
    status_code = 409


class NotFoundError(DomainError):
    code = "not_found"
    status_code = 404


class AuthenticationError(DomainError):
    code = "authentication_required"
    status_code = 401


class AuthorizationError(DomainError):
    code = "forbidden"
    status_code = 403


class ExternalServiceError(DomainError):
    code = "external_service_error"
    status_code = 502
