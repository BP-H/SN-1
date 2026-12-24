"""Post worlds. Program text is inert storage, never executed by the server."""
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from sqlalchemy import func, text

from .profile_domains import connected_domains

MAX_DEPTH = 6
MAX_FORKS = 64


class World(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    prompt: str = Field("", max_length=240)
    allow_forks: bool = False
    program: Optional[str] = Field(None, min_length=1, max_length=24000)
    film: Optional[bool] = None

    @model_validator(mode="after")
    def one_renderer(self):
        if self.program and self.film:
            raise ValueError("Choose one renderer.")
        return self


class Fork(World):
    parent: int = Field(ge=0, le=MAX_FORKS)
    prompt: str = Field(min_length=1, max_length=240)


def new_world(value, kind):
    if not value:
        return None
    if kind not in ("post", "decision"):
        raise HTTPException(422, "Add a decision world before publishing.")
    try:
        if len(value) <= 100000:
            return World.model_validate_json(value).model_dump(exclude_none=True)
    except (ValidationError, ValueError):
        pass
    raise HTTPException(422, "Check the world format, 240-character description and 24,000-character program limit.")


def create_world_router(get_db, get_user, proposal, payload_dict):
    router = APIRouter(tags=["Post worlds"])
    path = "/proposals/{pid}/world"

    @router.get("/worlds")
    def discover(db=Depends(get_db)):
        # One turn per creator before their next post. Read summaries only,
        # excluding all non-world posts, private groups, media blobs and forks.
        if proposal is None:
            return []
        author = proposal.userName
        rank = func.row_number().over(partition_by=author, order_by=proposal.id.desc())
        live = text('SELECT username FROM harmonizers WHERE is_active IS NOT FALSE')
        entries = db.query(proposal.id, proposal.title, author).filter(
            proposal.payload["world"]["prompt"].as_string().isnot(None),
            proposal.group_id.is_(None), author.in_(live),
        ).order_by(rank, proposal.id.desc()).limit(60).all()
        domains = connected_domains(db, [name for _, _, name in entries])
        return [{"id": pid, "title": title[:100], "author": name, "host": domains.get(name)}
                for pid, title, name in entries]

    def member(authorization: Optional[str] = Header(None), db=Depends(get_db)):
        return get_user(authorization, db)

    def read(db, pid, write=False):
        if proposal is None:
            raise HTTPException(503, "Worlds are unavailable.")
        query = db.query(proposal).filter(proposal.id == pid)
        # Serialize the read/append/write on PostgreSQL. Reassign the entire JSON
        # column so SQLAlchemy detects the change and all media metadata survives.
        row = (query.with_for_update() if write else query).first()
        if row is None:
            raise HTTPException(404, "Post not found.")
        data = payload_dict(row.payload)
        # A decision can have a world at creation. No retroactive additions
        # after voting opens. Forks are separate from governance fields.
        if data.get("governance_kind", "post") != "post" and not data.get("world"):
            raise HTTPException(422, "Add a decision world before publishing.")
        return row, data

    def tree(data):
        root = data.get("world")
        if not root:
            raise HTTPException(404, "This post has no world.")
        return {"root": root, "forks": data.get("world_forks", [])}

    @router.get(path)
    def get_world(pid: int, db=Depends(get_db)):
        _, data = read(db, pid)
        return tree(data)

    @router.post(path, status_code=201)
    def enable_world(pid: int, body: World, user=Depends(member), db=Depends(get_db)):
        row, data = read(db, pid, True)
        owner_id = getattr(row, "author_id", None)
        owns = owner_id == user.id if owner_id else row.userName == user.username
        if not owns:
            raise HTTPException(403, "Only the author can add a world to this post.")
        if "world" in data:
            raise HTTPException(409, "A world already exists. Reopen the post.")
        if body.film and not getattr(row, "video", None):
            raise HTTPException(422, "A film needs an uploaded video.")
        updated = {**data, "world": body.model_dump(exclude_none=True)}
        row.payload = updated
        db.commit()
        return tree(updated)

    @router.post(path + "/forks", status_code=201)
    def fork_world(pid: int, body: Fork, user=Depends(member), db=Depends(get_db)):
        row, data = read(db, pid, True)
        if body.film and not getattr(row, "video", None):
            raise HTTPException(422, "A film needs an uploaded video.")
        current = tree(data)
        forks = current["forks"]
        if body.parent > len(forks):
            raise HTTPException(404, "Parent world not found.")
        parent = forks[body.parent - 1] if body.parent else current["root"]
        if not parent["allow_forks"]:
            raise HTTPException(403, "This creator has disabled forks.")
        depth = parent.get("depth", 0) + 1
        if depth > MAX_DEPTH or len(forks) >= MAX_FORKS:
            raise HTTPException(409, "This world has reached its branch limit.")
        if sum(f["creator_id"] == user.id for f in forks) >= 8:
            raise HTTPException(409, "You already have eight forks on this post.")
        branch = {
            **body.model_dump(exclude_none=True), "id": len(forks) + 1, "depth": depth,
            "creator": user.username, "creator_id": user.id,
            "allow_forks": body.allow_forks and depth < MAX_DEPTH,
        }
        updated = {**data, "world_forks": [*forks, branch]}
        row.payload = updated
        db.commit()
        return tree(updated)

    return router
