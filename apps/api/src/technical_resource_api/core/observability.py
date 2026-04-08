from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger("technical_resource_api.observability")


def record_event(name: str, **payload: Any) -> None:
    logger.info("event=%s payload=%s", name, payload)


def capture_exception(name: str, exc: Exception, **payload: Any) -> None:
    logger.exception("error=%s payload=%s", name, payload, exc_info=exc)
