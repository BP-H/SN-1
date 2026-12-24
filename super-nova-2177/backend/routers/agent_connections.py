"""Account + device scoped model connections. Never serialize provider credentials."""
import base64
import hashlib
import json
import re
import time

import httpx
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import text
from starlette.concurrency import run_in_threadpool


MODEL = "openai/gpt-4.1-mini"
PROVIDER = "https://openrouter.ai/api/v1"
LINK_NEEDED = "Connect OpenRouter in AI Genesis to use your own credits on this device."
LIFETIME = 90 * 86400


def install_agent_connections(db):
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS agent_connections (
            account_id INTEGER NOT NULL REFERENCES harmonizers(id) ON DELETE CASCADE,
            device_id TEXT NOT NULL,
            sealed TEXT NOT NULL,
            expires_at BIGINT NOT NULL,
            PRIMARY KEY(account_id, device_id)
        )
    """))
    db.commit()


def _scope(user, device):
    if not user.id or not getattr(user, "is_active", False):
        raise HTTPException(403, "Sign in with an active account.")
    if not re.fullmatch(r"[a-f0-9]{64}", device or ""):
        raise HTTPException(428, LINK_NEEDED)
    # The 32 random bytes are in a host-only HttpOnly cookie on the main site.
    # A database dump or a legacy identity token alone cannot unlock a balance.
    secret = bytes.fromhex(device)
    scope = {"account_id": user.id, "device_id": hashlib.sha256(secret).hexdigest()}
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None,
               info=f"supernova/agent/openrouter/v1/{user.id}".encode()).derive(secret)
    return scope, Fernet(base64.urlsafe_b64encode(key))


def _sealed(db, scope):
    return db.execute(text("""
        SELECT sealed FROM agent_connections
        WHERE account_id=:account_id AND device_id=:device_id AND expires_at > :now
    """), {**scope, "now": int(time.time())}).scalar()


def agent_key(db, user, device):
    if device is None:
        # Pre-connection clients only receive the old offline templates.
        return None
    scope, vault = _scope(user, device)
    sealed = _sealed(db, scope)
    if sealed:
        try:
            return vault.decrypt(sealed.encode(), ttl=LIFETIME).decode()
        except InvalidToken:
            pass
    raise HTTPException(428, LINK_NEEDED)


def _send(path, body, key=None):
    # Fixed hosts and no redirects, automatic retries, forwarded headers or error bodies.
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    try:
        response = httpx.post(PROVIDER + path, json=body, headers=headers,
                              follow_redirects=False, timeout=24.0)
        if response.status_code == 200:
            result = response.json()
            if isinstance(result, dict):
                return result
        if response.status_code in (401, 403):
            raise HTTPException(424, "OpenRouter rejected this connection. Reconnect in AI Genesis.")
        if response.status_code == 402:
            raise HTTPException(402, "Check your OpenRouter balance and key limit.")
        if response.status_code == 429:
            raise HTTPException(429, "OpenRouter is busy. Wait a moment before trying again.")
    except (httpx.HTTPError, ValueError):
        pass
    raise HTTPException(502, "OpenRouter could not complete this request.")


def complete(body, key):
    return _send("/chat/completions", {
        **body, "model": MODEL, "max_tokens": 1400,
        "provider": {"allow_fallbacks": False, "data_collection": "deny"},
    }, key)


def create_connection_router(get_db, get_user):
    from .world_studio import studio_router
    router = APIRouter(include_in_schema=False)
    router.include_router(studio_router(get_db, get_user))
    path = "/ai/connection"

    def member(request: Request, db=Depends(get_db), authorization: str = Header(None)):
        user = get_user(authorization, db)
        return _scope(user, request.headers.get("x-sn-device"))

    @router.get(path)
    def status(member_scope=Depends(member), db=Depends(get_db)):
        scope, _ = member_scope
        return {"account": scope["account_id"], "connected": bool(_sealed(db, scope)), "model": MODEL}

    @router.post(path)
    async def connect(request: Request, member_scope=Depends(member), db=Depends(get_db)):
        scope, _ = member_scope
        # Read the short-lived proof without Pydantic echoing it in validation errors.
        content = bytearray()
        async for chunk in request.stream():
            content.extend(chunk)
            if len(content) > 2048:
                raise HTTPException(413, "Connection request too large.")
        try:
            data = json.loads(content)
        except (ValueError, TypeError):
            data = None
        if (not isinstance(data, dict) or data.get("account") != scope["account_id"]
                or not isinstance(data.get("code"), str)
                or not re.fullmatch(r"[a-zA-Z0-9._~-]{6,1024}", data["code"])
                or not isinstance(data.get("verifier"), str)
                or not re.fullmatch(r"[a-zA-Z0-9_-]{43,128}", data["verifier"])):
            raise HTTPException(400, "Restart the connection from AI Genesis.")
        return await run_in_threadpool(_exchange, db, member_scope, data["code"], data["verifier"])

    @router.delete(path)
    def disconnect(member_scope=Depends(member), db=Depends(get_db)):
        scope, _ = member_scope
        db.execute(text("DELETE FROM agent_connections WHERE account_id=:account_id AND device_id=:device_id"), scope)
        db.commit()
        return {"connected": False}

    return router


def _exchange(db, member_scope, code, verifier):
    scope, vault = member_scope
    data = _send("/auth/keys", {"code": code, "code_verifier": verifier, "code_challenge_method": "S256"})
    key = data.get("key")
    if not isinstance(key, str) or not re.fullmatch(r"sk-or-v1-[0-9a-f]{64}", key):
        raise HTTPException(502, "OpenRouter did not complete authorization.")
    now = int(time.time())
    db.execute(text("DELETE FROM agent_connections WHERE expires_at <= :now"), {"now": now})
    db.execute(text("""
        INSERT INTO agent_connections (account_id, device_id, sealed, expires_at)
        VALUES (:account_id, :device_id, :sealed, :expires)
        ON CONFLICT (account_id, device_id) DO UPDATE SET
            sealed=excluded.sealed, expires_at=excluded.expires_at
    """), {**scope, "sealed": vault.encrypt(key.encode()).decode(), "expires": now + LIFETIME})
    db.commit()
    return {"connected": True, "model": MODEL}
