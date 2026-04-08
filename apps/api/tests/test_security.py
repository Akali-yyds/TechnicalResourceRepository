from uuid import uuid4

from technical_resource_api.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def test_password_hash_roundtrip() -> None:
    password = "very-secure-password"
    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_access_token_roundtrip() -> None:
    user_id = uuid4()
    token = create_access_token(user_id=user_id)

    assert decode_access_token(token) == user_id
