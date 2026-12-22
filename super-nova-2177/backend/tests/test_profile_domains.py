"""Isolated profile links. No public DNS, real accounts or project credentials."""
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from routers import profile_domains as addr


@pytest.fixture
def service(tmp_path):
    engine = create_engine("sqlite:///" + str(tmp_path / "domains.sqlite"))
    with Session(engine) as db:
        db.execute(text("CREATE TABLE harmonizers (id INTEGER PRIMARY KEY, username TEXT, is_active BOOLEAN)"))
        db.execute(text("INSERT INTO harmonizers VALUES (11,'syNk',1),(12,'Rose',1),(13,'River',1)"))
        addr.install_profile_domains(db)
        addr.install_profile_domains(db)

    def get_db():
        with Session(engine) as db:
            yield db

    def get_user(auth, db):
        if auth not in ["11", "12", "13"]:
            raise HTTPException(401)
        return SimpleNamespace(id=int(auth))

    app = FastAPI()
    app.include_router(addr.create_profile_domains_router(get_db, get_user))
    with TestClient(app, base_url="http://testserver/profile-addresses/") as client:
        yield client, engine


def headers(uid=12):
    return {"Authorization": str(uid)}


def test_operator_link_tracks_id_and_stays_disconnected(service):
    c, engine = service
    path = "resolve?host=WWW.SYNK.CHURCH."
    assert c.get(path).json() == {"username": "syNk", "account_number": 11}
    assert c.get("id/11").json() == c.get(path).json()
    assert c.get("id/404").status_code == 404
    with Session(engine) as db:
        db.execute(text("UPDATE harmonizers SET username='Renamed' WHERE id=11"))
        db.execute(text("UPDATE harmonizers SET username='syNk' WHERE id=13"))
        addr.install_profile_domains(db)
    assert c.get(path).json()["username"] == "Renamed"
    assert c.get("mine", headers=headers(11)).json()["status"] == "connected"
    payload = {"host": "www.synk.church"}
    assert c.post("mine", headers=headers(), json=payload).status_code == 409
    assert c.request("DELETE", "mine", headers=headers(), json=payload).status_code == 409
    assert c.request("DELETE", "mine", headers=headers(11), json=payload).is_success
    with Session(engine) as db:
        addr.install_profile_domains(db)
    assert c.get(path).status_code == 404
    assert c.post("mine", headers=headers(13), json=payload).status_code == 409
    assert c.post("mine", headers=headers(11), json=payload).json()["status"] == "connected"


@pytest.mark.parametrize("host", ["www.supernova2177.com", "2177.tech", "www.2177.tech", "localhost",
    "bad.vercel.app", "a.local", "one.com:443", "t.tld/path", "127.0.0.1", "169.254.169.254",
    "a..net", "a.localhost", "https://b.co", "a @a.co", "*.yourpage.com", "a-.xyz", "a.b%2Fc"])
def test_bad_host(service, host):
    c, _ = service
    assert c.post("mine", headers=headers(), json={"host": host}).status_code == 422


def test_proof_is_scoped_rechecked_and_revocable(service):
    c, engine = service
    body = {"host": "photos.RoseGallery.com"}
    lookup = "resolve?host=photos.rosegallery.com"
    assert c.get("mine").status_code == 401
    assert c.post("mine", json=body).status_code == 401
    assert c.post("mine", json=dict(**body, account_id=11), headers=headers()).status_code == 422
    rose = c.post("mine", json=body, headers=headers()).json()
    other = c.post("mine", json=body, headers=headers(13)).json()
    assert c.get(lookup).status_code == 404
    assert rose["name"] == "_supernova.photos.rosegallery.com"
    assert rose["value"] != other["value"]
    with patch.object(addr, "matches_dns", side_effect=lambda h, v: v == rose["value"]):
        assert c.post("mine/verify", headers=headers(13)).status_code == 409
        assert c.post("mine/verify", headers=headers(13)).status_code == 429
        assert c.post("mine/verify", headers=headers()).json()["status"] == "verified"
        assert c.get(lookup).json()["username"] == "Rose"
    with Session(engine) as db:
        db.execute(text("UPDATE profile_domains SET checked=0"))
        db.commit()
    with patch.object(addr, "matches_dns", return_value=False):
        assert c.get(lookup).status_code == 404
    with patch.object(addr, "matches_dns", return_value=True):
        assert c.post("mine/verify", headers=headers(13)).status_code == 409
        assert c.get(lookup).json() == {"username": "Rose", "account_number": 12}
    assert c.request("DELETE", "mine", json=body, headers=headers()).is_success
    assert c.get(lookup).status_code == 404


def test_expired_challenge(service):
    c, engine = service
    body = {"host": "profile.example.org"}
    old = c.post("mine", json=body, headers=headers()).json()
    with Session(engine) as db:
        db.execute(text("UPDATE profile_domains SET issued=0 WHERE account_id=12"))
        db.commit()
    assert c.post("mine/verify", headers=headers()).status_code == 409
    assert c.post("mine", json=body, headers=headers()).json()["value"] != old["value"]


def test_resolver_only_accepts_exact_txt():
    host = "photos.example.org"
    answer = {"type": 16, "name": "_supernova.photos.example.org.", "data": '"supernova=ok"'}
    def check(payload):
        with patch.object(httpx, "stream") as stream:
            stream.return_value.__enter__.return_value = httpx.Response(200, json=payload)
            return addr.matches_dns(host, "supernova=ok")
    assert check({"Status": 0, "Answer": [answer]})
    assert not check({"Status": 0, "Answer": [dict(answer, name="different.org.")]})
    assert not check({"Status": 0, "Answer": [dict(answer, data="supernova=other")]})
    assert not check({"Status": 3, "Answer": [answer]})
    assert not check({"Status": 0, "Answer": [answer], "padding": "x" * 33000})



def test_activation_uses_only_authenticated_proven_host(service):
    c, _ = service
    c.post("mine", headers=headers(), json={"host": "photos.example.org"})
    with patch.object(addr, "matches_dns", return_value=True), \
            patch.object(addr.domain_hosting, "activate", return_value=[]) as activate:
        assert c.post("mine/activate", headers=headers()).status_code == 409
        assert c.post("mine/verify", headers=headers()).is_success
        assert c.post("mine/activate", headers=headers(13)).status_code == 409
        assert c.post("mine/activate", headers=headers()).json()["status"] == "connected"
        activate.assert_called_once_with("photos.example.org")


def test_provider_uses_project_specific_record():
    host = "www.example.org"
    def reply(code, body):
        return httpx.Response(code, json=body, request=httpx.Request("GET", "https://api.vercel.com"))
    with patch.object(addr.domain_hosting, "settings", return_value=["project", "team", "fake"]), \
            patch.object(httpx, "Client") as client:
        api = client.return_value.__enter__.return_value
        api.get.side_effect = [reply(404, {}), reply(200, {
            "misconfigured": True, "recommendedCNAME": [{"value": "provided.example.", "rank": 1}]
        })]
        api.post.return_value = reply(200, {"name": host, "verified": True, "apexName": "example.org"})
        assert addr.domain_hosting.activate(host) == [
            {"type": "CNAME", "name": host, "value": "provided.example."}
        ]
        api.post.assert_called_once_with("/v10/projects/project/domains", json={"name": host})


def test_discovery_revalidates_stale_destinations_without_a_direct_visit(service):
    c, engine = service
    host = "photos.rosegallery.com"
    proof = c.post("mine", json={"host": host}, headers=headers()).json()["value"]
    with patch.object(addr, "matches_dns", return_value=True):
        assert c.post("mine/verify", headers=headers()).is_success
    with Session(engine) as db:
        db.execute(text("UPDATE profile_domains SET checked=0"))
        db.commit()
        with patch.object(addr, "matches_dns", return_value=False):
            assert addr.connected_domains(db, ["Rose", "syNk"]) == {"syNk": "www.synk.church"}
        with patch.object(addr, "matches_dns", return_value=True) as check:
            assert addr.connected_domains(db, ["Rose", "Rose"]) == {"Rose": host}
            assert addr.connected_domains(db, ["Rose"]) == {"Rose": host}
            assert c.get("resolve?host=" + host).json()["username"] == "Rose"
            check.assert_called_once_with(host, proof)
        db.execute(text("UPDATE profile_domains SET checked=0"))
        db.commit()

        def disconnect_while_checking(*_):
            with Session(engine) as other:
                other.execute(text("UPDATE profile_domains SET active_host=NULL WHERE account_id=12"))
                other.commit()
            return True

        with patch.object(addr, "matches_dns", side_effect=disconnect_while_checking):
            assert addr.connected_domains(db, ["Rose"]) == {}
