from types import SimpleNamespace

from technical_resource_api.services import imports as imports_service


def test_duplicate_public_import_adds_public_reference_for_any_actor(monkeypatch) -> None:
    actor = SimpleNamespace(id="member-1", role="member")
    resource = SimpleNamespace(
        id="resource-1",
        public_state=SimpleNamespace(is_public=True),
    )
    calls: list[tuple[str, str]] = []

    monkeypatch.setattr(imports_service, "get_user_resource_entry", lambda **_: None)
    monkeypatch.setattr(
        imports_service,
        "save_resource_to_personal_library",
        lambda **_: calls.append(("public_reference", "created")),
    )

    restored = imports_service.attach_existing_resource_for_actor(
        session=object(),
        actor=actor,
        resource=resource,
    )

    assert restored is resource
    assert calls == [("public_reference", "created")]


def test_duplicate_import_returns_existing_entry_when_actor_already_has_it(monkeypatch) -> None:
    actor = SimpleNamespace(id="member-1", role="member")
    resource = SimpleNamespace(
        id="resource-1",
        public_state=SimpleNamespace(is_public=False),
    )
    calls: list[str] = []

    monkeypatch.setattr(imports_service, "get_user_resource_entry", lambda **_: object())
    monkeypatch.setattr(imports_service, "save_resource_to_personal_library", lambda **_: calls.append("saved"))

    restored = imports_service.attach_existing_resource_for_actor(
        session=object(),
        actor=actor,
        resource=resource,
    )

    assert restored is resource
    assert calls == []


def test_member_duplicate_public_import_adds_public_reference(monkeypatch) -> None:
    actor = SimpleNamespace(id="member-1", role="member")
    resource = SimpleNamespace(
        id="resource-1",
        public_state=SimpleNamespace(is_public=True),
    )
    calls: list[tuple[str, str]] = []

    monkeypatch.setattr(imports_service, "get_user_resource_entry", lambda **_: None)
    monkeypatch.setattr(
        imports_service,
        "create_owned_resource_entry",
        lambda **_: calls.append(("owned", "created")),
    )
    monkeypatch.setattr(
        imports_service,
        "save_resource_to_personal_library",
        lambda **_: calls.append(("public_reference", "created")),
    )

    restored = imports_service.attach_existing_resource_for_actor(
        session=object(),
        actor=actor,
        resource=resource,
    )

    assert restored is resource
    assert calls == [("public_reference", "created")]
