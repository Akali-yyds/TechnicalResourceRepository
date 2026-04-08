from sqlalchemy.orm import Session

from technical_resource_api.db import get_db_session


def get_session() -> Session:
    yield from get_db_session()
