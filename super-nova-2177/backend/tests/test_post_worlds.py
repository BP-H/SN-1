from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import text, JSON, Column, Integer, String, create_engine
from sqlalchemy.orm import Session, declarative_base

from routers.profile_domains import install_profile_domains
from routers.worlds import create_world_router, new_world

Base = declarative_base()


class Post(Base):
    __tablename__ = "posts"
    id = Column(Integer, primary_key=True)
    title = Column(String, default="Untitled")
    group_id = Column(Integer)
    userName = Column(String)
    payload = Column(JSON)


@pytest.fixture()
def client(tmp_path):
    engine = create_engine("sqlite:///" + str(tmp_path / "worlds.db"))
    with Session(engine) as db:
        Base.metadata.create_all(engine)
        db.execute(text("CREATE TABLE harmonizers (id INTEGER PRIMARY KEY, username TEXT, is_active BOOLEAN)"))
        db.execute(text("INSERT INTO harmonizers VALUES (1,'Rose',1),(2,'Gugu',1),(3,'syNk',1),(4,'Away',0)"))
        install_profile_domains(db)
        world = {"world": {"prompt": "", "allow_forks": False}}
        for pid, name in enumerate(("Rose", "Gugu", "syNk", "syNk", "Away"), start=3):
            db.add(Post(id=pid, userName=name, payload=world))
        db.add(Post(id=8, userName="syNk", payload=world, group_id=13))
        db.add(Post(id=1, userName="Rose", payload={"media_layout": "grid"}))
        db.add(Post(id=2, userName="Rose", payload={"governance_kind": "decision"}))
        db.commit()

    def get_db():
        with Session(engine) as db:
            yield db

    def user(token, _db):
        if token not in ("Rose", "Gugu"):
            raise HTTPException(401)
        return SimpleNamespace(id=1 if token == "Rose" else 2, username=token)

    app = FastAPI()
    app.state.engine = engine
    app.include_router(create_world_router(get_db, user, Post, dict))
    with TestClient(app) as c:
        yield c
    with Session(engine) as db:
        assert db.get(Post, 1).payload["media_layout"] == "grid"


root = "/proposals/1/world"
fork = root + "/forks"
owner = {"Authorization": "Rose"}
other = {"Authorization": "Gugu"}


def test_ordinary_posts_and_strict_opt_ins():
    assert new_world(None, "post") is None
    assert new_world("{}", "post") == {"prompt": "", "allow_forks": False}
    assert new_world('{"prompt":" snow  ","allow_forks":true}', "post")["prompt"] == "snow"
    for value in ['{"allow_forks":1}', '{"creator":"Rose"}', "[]", "invalid", '{"prompt":"' + "x"*241 + '"}']:
        with pytest.raises(HTTPException):
            new_world(value, "post")
    assert new_world("{}", "decision") == {"prompt": "", "allow_forks": False}
    with pytest.raises(HTTPException):
        new_world("{}", "unknown")


def test_immutable_root_permissions_and_decisions(client):
    assert client.get(root).status_code == 404
    assert client.post(root, json={}).status_code == 401
    assert client.post(root, headers=other, json={}).status_code == 403
    assert client.post("/proposals/2/world", headers=owner, json={}).status_code == 422
    assert client.post(root, headers=owner, json={}).status_code == 201
    assert client.post(root, headers=owner, json={"allow_forks": True}).status_code == 409
    assert client.post(fork, headers=other, json={"parent": 0, "prompt": "hi"}).status_code == 403


def test_branches_inherit_ancestry_and_are_separately_locked(client):
    original = {"prompt": "pink ice", "allow_forks": True}
    client.post(root, headers=owner, json=original).raise_for_status()
    request = {"parent": 0, "prompt": "sunset"}
    assert client.post(fork, json=request).status_code == 401
    for bad in [{"creator": "Rose"}, {"prompt": " "}, {"parent": -1}, {"depth": 0}]:
        assert client.post(fork, headers=other, json={**request, **bad}).status_code == 422
    assert client.post(fork, headers=other, json={**request, "parent": 3}).status_code == 404
    first = client.post(fork, headers=other, json=request).json()["forks"][0]
    assert first["creator"] == "Gugu"
    assert client.post(fork, headers=owner, json={**request, "parent": 1}).status_code == 403
    for depth in range(1, 7):
        result = client.post(fork, headers=other, json={
            "parent": depth if depth > 1 else 0, "prompt": "sun " + str(depth), "allow_forks": True,
        })
        assert result.status_code == 201
        assert result.json()["forks"][-1]["depth"] == depth
    final = client.get(root).json()
    assert final["root"] == original
    assert final["forks"][0] == first
    assert final["forks"][-1]["allow_forks"] is False
    assert client.post(fork, headers=owner, json={**request, "parent": 7}).status_code == 403


def test_public_discovery_respects_opt_in_and_rotates_creators(client):
    results = client.get("/worlds").json()
    assert [row["id"] for row in results] == [6, 4, 3, 5]
    assert results[0]["host"] == "www.synk.church"
    assert results[1]["host"] is None
    assert set(results[0]) == {"id", "title", "author", "host"}
    client.post(root, headers=owner, json={}).raise_for_status()
    assert [row["id"] for row in client.get("/worlds").json()] == [6, 4, 3, 5, 1]


def test_fork_does_not_change_decision_terms(client):
    with Session(client.app.state.engine) as db:
        original = {"governance_kind": "decision", "approval_threshold": 0.75, "voting_days": 7,
                    "world": {"prompt": "sea", "allow_forks": True}}
        db.add(Post(id=20, userName="Rose", payload=original))
        db.commit()
        path = "/proposals/20/world"
        assert client.get(path).json()["root"] == original["world"]
        assert client.post(path+"/forks", headers=other, json={"parent": 0, "prompt": "ice"}).status_code == 201
        current = db.get(Post, 20).payload
        assert {k: v for k, v in current.items() if k != "world_forks"} == original
