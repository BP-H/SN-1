"""Provider contract tests. No network access or actual credentials."""
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from routers import world_studio as studio
from routers.agent_connections import create_connection_router
from routers.worlds import new_world


@pytest.fixture
def client(monkeypatch):
    studio.catalog.cache_clear()
    def user(token, db):
        if token not in ["a", "b"]:
            raise HTTPException(401)
        return SimpleNamespace(id=1 if token=="a" else 2, is_active=True)
    app = FastAPI()
    app.include_router(create_connection_router(lambda: None, user))
    monkeypatch.setattr(studio, "agent_key", lambda db, u, device: "account-"+str(u.id))
    with TestClient(app) as c:
        yield c
    studio.catalog.cache_clear()


a = {"authorization":"a", "x-sn-device":"ab"*32}
path = "/ai/world/"


def test_worlds_stay_compatible():
    assert new_world('{}', "post") == {"prompt":"", "allow_forks":False}
    assert new_world('{"film":true}', "post")["film"]
    program = "function frame() {}"
    assert new_world(json.dumps({"program":program}), "post")["program"] == program
    for bad in ({"program":""}, {"program":program,"film":True}, {"program":"p"*24001}, {"key":"secret"}):
        with pytest.raises(HTTPException):
            new_world(json.dumps(bad), "post")


def test_model_discovery_and_own_credits(client, monkeypatch):
    log=[]
    def provider(url,key=None,body=None):
        log.append((url,key,body))
        if url.endswith("/models"):
            return {"data":[{"id":"not-code","architecture":{"output_modalities":["speech"]}},
                            {"id":"vendor/new","architecture":{"input_modalities":["text"],"output_modalities":["text"]}}]}
        return {"choices":[{"message":{"content":"```js\nfunction frame() {}\n```"}}]}
    monkeypatch.setattr(studio,"request",provider)
    assert client.post(path+"models").status_code == 401
    assert client.post(path+"models",headers={"authorization":"a"}).status_code==428
    assert not log
    models=client.post(path+"models",headers=a).json()["models"]
    assert [m["id"] for m in models]==["vendor/new"]
    data={"prompt":"Move","model":"vendor/new"}
    for tweak in ({"model":"missing"},{"provider":"other"},{"prompt":" "}):
        assert client.post(path+"draft",headers=a,json={**data,**tweak}).status_code==422
    assert len(log)==1 and log[0][1] is None
    r=client.post(path+"draft",headers=a,json=data)
    assert r.json()=={"program":"function frame() {}"}
    assert len(log)==2 and log[1][1]=="account-1"
    assert log[1][2]["model"]=="vendor/new" and log[1][2]["provider"]["allow_fallbacks"] is False


def test_async_clip_account_and_device_tickets(client,monkeypatch):
    log=[]
    def provider(url,key=None,body=None):
        log.append((url,key,body))
        if url.endswith("/videos/models"):
            return {"data":[{"id":"movie","generate_audio":True,"supported_durations":[6,4]},
                            {"id":"requires-video","required_input_modalities":["video"],"generate_audio":True,"supported_durations":[4]}]}
        if url.endswith("/videos"):
            assert body=={"model":"movie","duration":4,"generate_audio":False,"prompt":"Light"}
            return {"polling_url":studio.PROVIDER+"/videos/abc"}
        return {"status":"completed","unsigned_urls":[studio.PROVIDER+"/videos/abc/content?index=0"]}
    monkeypatch.setattr(studio,"request",provider)
    monkeypatch.setattr(studio.httpx,"stream",lambda *args,**kwargs: mock_content())
    from contextlib import contextmanager
    @contextmanager
    def mock_content():
        yield httpx.Response(200,content=b"0000ftypisom")
    r=client.post(path+"draft?kind=film",headers=a,json={"model":"movie","prompt":"Light"})
    ticket=r.json()
    assert set(ticket)=={"ticket"} and "/videos/" not in r.text
    for mismatch in ({"authorization":"b"},{"x-sn-device":"ac"*32}):
        assert client.post(path+"clip",headers={**a,**mismatch},json=ticket).status_code==410
    assert len(log)==2
    result=client.post(path+"clip",headers=a,json=ticket)
    assert result.content==b"0000ftypisom" and "no-store" in result.headers["cache-control"]
    assert log[-1][1]=="account-1"
    for url in ("https://example.org/foo",studio.PROVIDER+"/videos/../models",None):
        with pytest.raises(HTTPException):
            studio.video_url(url)
