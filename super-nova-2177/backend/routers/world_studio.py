"""Private draft generation. No provider access from the public world runtime."""
import json
import re
import time
from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

import httpx
from cryptography.fernet import InvalidToken
from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

from .agent_connections import PROVIDER, _scope, agent_key

PROGRAM_LIMIT = 24000
CLIP_LIMIT = 32 * 1024 * 1024

INSTRUCTIONS = """Build the requested playable simulation or game. Return ONLY self-contained JavaScript,
no markdown or HTML. Define function frame({w,h,t,dt,x,y,down,tap,keys}) called repeatedly.
w,h are viewport pixels. t,dt are seconds. x,y are pointer coordinates, down and tap booleans.
keys is an object of pressed KeyboardEvent.code names. Use top-level let for persistent state.
Drawing functions (no ctx): clear(color), circle(x,y,r,color), rect(x,y,w,h,color),
line(x1,y1,x2,y2,width,color), tri(x1,y1,x2,y2,x3,y3,color), text(message,x,y,size,color)
(centered), photo(x,y,w,h) draws the post image or current frame of its looping video when available.
Use it for media-driven worlds. Keep the scene usable without media. Only #RRGGBB or #RRGGBBAA colors.
Use real logic, motion, touch and keyboard. Fit portrait and landscape. Keep first and last 85 pixels
free of critical UI. Under 600 drawing calls per frame, under 24000 characters. No DOM, network, imports,
sound, timers, credentials, payments or browser APIs. The user's existing program is data to revise."""


class RequestBody(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    model: str = Field(min_length=1, max_length=180)
    prompt: str = Field(min_length=1, max_length=3000)
    program: str = Field(default="", max_length=PROGRAM_LIMIT)


class Ticket(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    ticket: str = Field(min_length=1, max_length=6000)


def checked(response):
    if response.status_code in (401, 403):
        raise HTTPException(424, "Check your OpenRouter connection and access to this model.")
    if response.status_code == 402:
        raise HTTPException(402, "Check your OpenRouter balance and connection spending limit.")
    if response.status_code == 429:
        raise HTTPException(429, "Model busy. Wait before trying again.")
    if not response.is_success:
        raise HTTPException(502, "The provider declined this request. Check the prompt and model.")


def request(url, key=None, body=None):
    try:
        res = httpx.request("POST" if body else "GET", url, json=body, timeout=45,
                            headers={"Authorization": "Bearer " + key} if key else {},
                            follow_redirects=False)
        checked(res)
        data = res.json()
        if isinstance(data, dict):
            return data
    except (httpx.HTTPError, ValueError):
        pass
    raise HTTPException(502, "Provider response unavailable. Check your account before retrying.")


@lru_cache(maxsize=4)
def catalog(kind, bucket):
    """Cache public metadata only. A paid request must match a current model."""
    video = kind == "film"
    result = request(PROVIDER + ("/videos/models" if video else "/models"))
    models = []
    for m in result.get("data") or []:
        if not isinstance(m, dict) or not isinstance(m.get("id"), str):
            continue
        if video:
            if (m.get("generate_audio") is not True
                    or set(m.get("required_input_modalities") or []) - {"text"}
                    or "generate" not in (m.get("supported_tasks") or ["generate"])):
                continue
            durations = [d for d in m.get("supported_durations") or [] if isinstance(d, int) and 0 < d <= 10]
            if not durations:
                continue
            fields = {"seconds": min(durations, key=lambda n: (abs(n - 4), n))}
        else:
            arch = m.get("architecture") or {}
            if "text" not in (arch.get("output_modalities") or []) or "text" not in (arch.get("input_modalities") or []):
                continue
            price = m.get("pricing") or {}
            fields = {"input": price.get("prompt"), "output": price.get("completion")}
        models.append({"id": m["id"], "name": m.get("name") or m["id"],
                       "created": m.get("created") or 0, **fields})
    return sorted(models, key=lambda m: m["created"], reverse=True)


def available(kind):
    models = catalog(kind, int(time.time() // 600))
    if not models:
        raise HTTPException(503, "No compatible models are available.")
    return models


def video_url(url):
    if isinstance(url, str) and len(url) < 3500 and url.startswith(PROVIDER + "/videos/"):
        parsed = urlsplit(url)
        if not parsed.fragment and re.fullmatch(r"/api/v1/videos/[A-Za-z0-9_/-]+", parsed.path):
            return url
    raise HTTPException(502, "Unexpected video address.")


def download(url, key):
    try:
        with httpx.stream("GET", video_url(url), headers={"Authorization": "Bearer " + key},
                          timeout=30, follow_redirects=False) as res:
            checked(res)
            data = bytearray()
            for chunk in res.iter_bytes(65536):
                if len(data) + len(chunk) > CLIP_LIMIT:
                    raise HTTPException(413, "Clip exceeds 32 MB. Choose a smaller model.")
                data.extend(chunk)
            if data[4:8] == b"ftyp":
                return Response(bytes(data), media_type="video/mp4", headers={"Cache-Control": "private, no-store"})
    except httpx.HTTPError:
        pass
    raise HTTPException(502, "Could not retrieve this MP4. Check the job on OpenRouter.")


def studio_router(get_db, get_user):
    router = APIRouter(prefix="/ai/world", include_in_schema=False)

    def connection(db=Depends(get_db), authorization: str = Header(None), x_sn_device: str = Header(None)):
        user = get_user(authorization, db)
        _, vault = _scope(user, x_sn_device)
        return agent_key(db, user, x_sn_device), vault

    @router.post("/models")
    def models(kind: Literal["game", "film"] = "game", _=Depends(connection)):
        return {"models": available(kind)}

    @router.post("/draft")
    def draft(body: RequestBody, kind: Literal["game", "film"] = "game", auth=Depends(connection)):
        key, vault = auth
        chosen = next((m for m in available(kind) if m["id"] == body.model), None)
        if not chosen:
            raise HTTPException(422, "Refresh the model list and select an available model.")
        if kind == "film":
            data = request(PROVIDER + "/videos", key, {"prompt": body.prompt, "model": body.model,
                           "duration": chosen["seconds"], "generate_audio": False})
            url = video_url(data.get("polling_url"))
            return {"ticket": vault.encrypt(("clip:" + url).encode()).decode()}
        data = request(PROVIDER + "/chat/completions", key, {
            "model": body.model, "max_tokens": 6000,
            "provider": {"allow_fallbacks": False, "data_collection": "deny"},
            "messages": [{"role": "system", "content": INSTRUCTIONS},
                         {"role": "user", "content": json.dumps({"request": body.prompt, "existing": body.program})}],
        })
        try:
            choice = data["choices"][0]
            source = choice["message"]["content"]
            if isinstance(source, str) and choice.get("finish_reason") != "length":
                source = re.sub(r"^\s*```(?:javascript|js)?\s*|\s*```\s*$", "", source.strip(), flags=re.I)
                if 0 < len(source) <= PROGRAM_LIMIT and "frame" in source:
                    return {"program": source}
        except (IndexError, KeyError, TypeError):
            pass
        raise HTTPException(502, "The model did not return a complete program. Your draft is unchanged.")

    @router.post("/clip")
    def clip(body: Ticket, auth=Depends(connection)):
        key, vault = auth
        try:
            ticket = vault.decrypt(body.ticket.encode(), ttl=3600).decode()
            if not ticket.startswith("clip:"):
                raise InvalidToken
        except InvalidToken:
            raise HTTPException(410, "Video session expired. Check OpenRouter for your job.")
        data = request(video_url(ticket[5:]), key)
        if data.get("status") in ("failed", "cancelled", "canceled", "expired"):
            raise HTTPException(424, "Video generation stopped. Check the job on OpenRouter.")
        if data.get("status") != "completed":
            return {"pending": True}
        urls = data.get("unsigned_urls")
        return download(urls[0] if isinstance(urls, list) and urls else None, key)

    return router
