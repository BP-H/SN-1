"""One public profile per exact hostname. No account sessions on custom origins."""
import json
import logging
import re
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import bindparam, text
from sqlalchemy.exc import IntegrityError

from . import domain_hosting

log = logging.getLogger(__name__)
DAY = 86400
RECHECK = 900
# Platform-owned names and existing marketing aliases stay on the regular site.
RESERVED = (
    "2177.tech", "supernova2177.com", "2177.ai", "sn2177.com", "2277.tech",
    "2377.tech", "2477.tech", "2577.tech", "xn--01-f12i.com", "vercel.app",
    "digitalrightsarehumanrights.com", "digitalrightsarehumaneights.com",
    "thefutureisnonprofit.com", "localhost", "local", "internal", "test",
    "invalid", "example", "onion", "arpa",
)
# Operator-approved domains already verified and served by this Vercel project.
# Resolve the account once. A rename never transfers a domain to the new name holder.
APPROVED = {"www.synk.church": "syNk"}


def hostname(value):
    name = value.strip().lower().removesuffix(".")
    if not name.isascii() or len(name) > 239 or "." not in name:
        raise HTTPException(422, "Enter a public hostname such as www.yourdomain.com.")
    if not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
               for label in name.split(".")) or not re.fullmatch(r"[a-z]{2,63}|xn--[a-z0-9-]+", name.split(".")[-1]):
        raise HTTPException(422, "Use just the domain, without a path, scheme or port.")
    if name == "synk.church" or any(name == root or name.endswith("." + root) for root in RESERVED):
        raise HTTPException(422, "This is a platform address. Choose another domain.")
    return name


def install_profile_domains(db):
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS profile_domains (
            account_id INTEGER PRIMARY KEY,
            host VARCHAR(239) NOT NULL,
            active_host VARCHAR(239) UNIQUE,
            approved_host VARCHAR(239) UNIQUE,
            proof VARCHAR(80),
            issued BIGINT NOT NULL DEFAULT 0,
            checked BIGINT NOT NULL DEFAULT 0,
            hosted INTEGER NOT NULL DEFAULT 0
        )
    """))
    for host, owner in APPROVED.items():
        db.execute(text("""
            INSERT INTO profile_domains (account_id, host, active_host, approved_host)
            SELECT id, :host, :host, :host FROM harmonizers WHERE username = :owner
            ON CONFLICT DO NOTHING
        """), {"owner": owner, "host": host})
    db.commit()


def matches_dns(host, proof):
    """Only contact a fixed resolver, never a host supplied by a member."""
    try:
        with httpx.stream("GET", "https://dns.google/resolve",
                          params={"name": "_supernova." + host, "type": "TXT"},
                          timeout=2.5, follow_redirects=False) as res:
            if res.status_code != 200:
                return False
            raw = bytearray()
            for chunk in res.iter_bytes():
                raw.extend(chunk)
                if len(raw) > 32768:
                    return False
        body = json.loads(raw)
        if body.get("Status") != 0 or body.get("TC"):
            return False
        for rr in body.get("Answer", []):
            if (rr["type"] == 16 and rr["name"].lower().rstrip(".") == "_supernova." + host
                    and rr["data"] in (proof, json.dumps(proof))):
                return True
    except (ValueError, AttributeError, TypeError, KeyError, httpx.HTTPError):
        pass
    return False


def connection(db, uid):
    return db.execute(text("SELECT * FROM profile_domains WHERE account_id=:uid"),
                      {"uid": uid}).mappings().first()


# Bound concurrent lookups across directory requests. DNS workers never receive
# a database handle or a URL chosen by a visitor.
_proof_checks = ThreadPoolExecutor(max_workers=8, thread_name_prefix="domain-proof")


def verified_hosts(db, rows):
    """Shared by direct visits, the account map and the opt-in world directory."""
    valid = {}
    stale = []
    now = time.time()
    for row in rows:
        host = row["active_host"]
        if row["approved_host"] == host or row["checked"] + RECHECK > now:
            valid[row["account_id"]] = host
        elif row["proof"]:
            stale.append((row["account_id"], host, row["proof"]))
    if not stale:
        return valid

    # Release the read transaction for the duration of the DNS checks. Only
    # refresh the exact account, hostname and proof originally looked up.
    db.rollback()
    checks = [(entry, _proof_checks.submit(matches_dns, entry[1], entry[2])) for entry in stale]
    confirmed = [entry for entry, future in checks if future.result()]
    for uid, host, proof in confirmed:
        result = db.execute(text("""
            UPDATE profile_domains SET checked=:now
            WHERE account_id=:uid AND active_host=:host AND proof=:proof
        """), {"uid": uid, "host": host, "proof": proof, "now": int(time.time())})
        if result.rowcount == 1:
            valid[uid] = host
    if confirmed:
        db.commit()
    return valid


def connected_domains(db, usernames):
    """Only advertise active, verified addresses. Never use the free-form profile URL."""
    if not usernames:
        return {}
    statement = text("""
        SELECT h.username, d.account_id, d.active_host, d.approved_host, d.proof, d.checked
        FROM profile_domains d JOIN harmonizers h ON h.id = d.account_id
        WHERE h.username IN :names AND h.is_active IS NOT FALSE AND d.active_host IS NOT NULL
    """).bindparams(bindparam("names", expanding=True))
    rows = db.execute(statement, {"names": list(usernames)}).mappings().all()
    hosts = verified_hosts(db, rows)
    return {r["username"]: hosts[r["account_id"]] for r in rows if r["account_id"] in hosts}


def public_account(db, uid):
    row = db.execute(text("SELECT id, username FROM harmonizers WHERE id=:uid AND is_active IS NOT FALSE"),
                     {"uid": uid}).mappings().first()
    if not row:
        raise HTTPException(404, "Profile not found.")
    return {"account_number": row["id"], "username": row["username"]}


def state(row):
    if not row or not row["host"]:
        return {"status": "none"}
    if row["active_host"]:
        return {"status": "connected" if row["approved_host"] == row["host"] or row["hosted"] else "verified",
                "automated": all(domain_hosting.settings()),
                "host": row["host"]}
    if not row["proof"] or row["issued"] + DAY <= time.time():
        return {"status": "expired", "host": row["host"]}
    return {"status": "pending", "host": row["host"], "name": "_supernova." + row["host"],
            "value": row["proof"], "expires": row["issued"] + DAY}


class Claim(BaseModel):
    model_config = ConfigDict(extra="forbid")
    host: str = Field(min_length=1, max_length=255)


def create_profile_domains_router(get_db, get_user):
    router = APIRouter(prefix="/profile-addresses", tags=["Profile addresses"])

    def me(authorization: Optional[str] = Header(default=None), db=Depends(get_db)):
        user = get_user(authorization, db)
        if getattr(user, "is_active", True) is False:
            raise HTTPException(403, "Sign in to an active account.")
        return user.id

    @router.get("/id/{account_id}")
    def by_id(account_id: int, db=Depends(get_db)):
        if not 0 < account_id <= 2147483647:
            raise HTTPException(404, "Profile not found.")
        return public_account(db, account_id)

    @router.get("/resolve")
    def resolve(host: str, db=Depends(get_db)):
        name = hostname(host)
        row = db.execute(text("SELECT * FROM profile_domains WHERE active_host=:host"),
                         {"host": name}).mappings().first()
        if not row:
            raise HTTPException(404, "No connected profile.")
        uid = row["account_id"]
        if verified_hosts(db, [row]).get(uid) != name:
            raise HTTPException(404, "Domain proof unavailable.")
        return public_account(db, uid)

    @router.get("/mine")
    def mine(uid=Depends(me), db=Depends(get_db)):
        return {**public_account(db, uid), **state(connection(db, uid))}

    @router.post("/mine")
    def claim(payload: Claim, uid=Depends(me), db=Depends(get_db)):
        host = hostname(payload.host)
        current = connection(db, uid)
        if current and current["active_host"]:
            if current["host"] == host:
                return state(current)
            raise HTTPException(409, "Disconnect your current domain first.")
        if current and current["host"] == host and state(current)["status"] == "pending":
            return state(current)
        if host in APPROVED and (not current or current["approved_host"] != host):
            raise HTTPException(409, "That domain is reserved.")
        if db.execute(text("SELECT 1 FROM profile_domains WHERE active_host=:host"),
                      {"host": host}).first():
            raise HTTPException(409, "That domain is already connected.")
        approved = current and current["approved_host"] == host
        params = {"uid": uid, "host": host, "active": host if approved else None,
                  "proof": None if approved else "supernova=" + secrets.token_urlsafe(24),
                  "now": int(time.time())}
        db.execute(text("""
            INSERT INTO profile_domains (account_id, host, proof, issued, active_host)
            VALUES (:uid, :host, :proof, :now, :active)
            ON CONFLICT(account_id) DO UPDATE SET host=excluded.host, proof=excluded.proof,
                issued=excluded.issued, active_host=excluded.active_host, checked=0
            WHERE profile_domains.active_host IS NULL
        """), params)
        db.commit()
        return state(connection(db, uid))

    @router.post("/mine/verify")
    def verify(uid=Depends(me), db=Depends(get_db)):
        row = connection(db, uid)
        status = state(row)["status"]
        if status == "connected":
            return state(row)
        if status not in ("pending", "verified"):
            raise HTTPException(409, "Start a fresh domain check.")
        now = int(time.time())
        if row["checked"] + 12 > now:
            raise HTTPException(429, "Wait a few seconds before checking again.")
        # Bound outbound work and release the database during DNS resolution.
        params = {"uid": uid, "host": row["host"], "proof": row["proof"], "now": now}
        result = db.execute(text("""
            UPDATE profile_domains SET checked=:now
            WHERE account_id=:uid AND host=:host AND proof=:proof AND checked<=:now-12
                  AND active_host IS NULL
        """), params)
        db.commit()
        if status == "pending" and result.rowcount != 1:
            raise HTTPException(409, "Check already in progress or domain changed.")
        if not matches_dns(row["host"], row["proof"]):
            raise HTTPException(409, "The TXT record is not visible yet. Check its name and value, then retry.")
        try:
            params["now"] = int(time.time())
            result = db.execute(text("""
                UPDATE profile_domains SET active_host=host, checked=:now
                WHERE account_id=:uid AND host=:host AND proof=:proof
                  AND (issued+86400>:now OR active_host=host)
            """), params)
            if result.rowcount != 1:
                raise HTTPException(409, "Connection changed or expired. Start again.")
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, "Another account already connected this domain.")
        log.info("Profile domain verified for account %s", uid)
        return state(connection(db, uid))

    @router.post("/mine/activate")
    def activate(uid=Depends(me), db=Depends(get_db)):
        row = connection(db, uid)
        if state(row)["status"] != "verified" or not row["proof"]:
            raise HTTPException(409, "Verify your domain first.")
        now = int(time.time())
        params = {"uid": uid, "host": row["host"], "proof": row["proof"], "now": now}
        db.rollback()
        if not matches_dns(row["host"], row["proof"]):
            raise HTTPException(409, "Restore your verification TXT record before activating.")
        # The only provider action is to attach this proven hostname to this
        # project. DNS edits and alias removal stay with their respective owners.
        records = domain_hosting.activate(row["host"])
        result = db.execute(text("""
            UPDATE profile_domains SET hosted=:ready, checked=:now
            WHERE account_id=:uid AND active_host=:host AND proof=:proof
        """), {**params, "ready": 0 if records else 1})
        if result.rowcount != 1:
            raise HTTPException(409, "Connection changed.")
        db.commit()
        return {**state(connection(db, uid)), "records": records}

    @router.delete("/mine")
    def disconnect(payload: Claim, uid=Depends(me), db=Depends(get_db)):
        result = db.execute(text("""
            UPDATE profile_domains SET host='', proof=NULL, active_host=NULL, hosted=0, checked=0
            WHERE account_id=:uid AND host=:host
        """), {"uid": uid, "host": hostname(payload.host)})
        if result.rowcount != 1:
            raise HTTPException(409, "Connection changed. Refresh and retry.")
        db.commit()
        return {"status": "none"}

    return router
