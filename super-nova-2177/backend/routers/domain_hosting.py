"""Optional Vercel provisioning for an already proven, exact profile hostname."""
import os
from urllib.parse import quote

import httpx
from fastapi import HTTPException


def settings():
    return [os.environ.get("SN_DOMAIN_" + name, "").strip() for name in ("PROJECT", "TEAM", "TOKEN")]


def activate(host):
    project, team, token = settings()
    if not all((project, team, token)):
        raise HTTPException(503, "SuperNova must approve this hostname in the hosting dashboard.")
    path = "/v9/projects/" + quote(project, safe="") + "/domains/" + host
    with httpx.Client(base_url="https://api.vercel.com", timeout=5, follow_redirects=False,
                      headers={"Authorization": "Bearer " + token}, params={"teamId": team}) as api:
        try:
            result = api.get(path)
            if result.status_code == 404:
                result = api.post("/v10/projects/" + quote(project, safe="") + "/domains", json={"name": host})
            result.raise_for_status()
            domain = result.json()
            if domain.get("name") != host or domain.get("redirect") or domain.get("gitBranch"):
                raise HTTPException(409, "This hostname needs a hosting review.")
            if not domain.get("verified"):
                check = api.post(path + "/verify")
                if check.is_success and check.json().get("verified"):
                    domain = check.json()
                else:
                    records = [{"type": "TXT", "name": r["domain"], "value": r["value"]}
                               for r in domain.get("verification", []) if r.get("type") == "TXT"]
                    if not records:
                        raise HTTPException(409, "Hosting verification is still pending.")
                    return records
            result = api.get("/v6/domains/" + host + "/config", params={"projectIdOrName": project})
            result.raise_for_status()
            config = result.json()
            if config.get("misconfigured") is False:
                return []
            apex = domain.get("apexName") == host
            candidates = config.get("recommendedIPv4" if apex else "recommendedCNAME", [])
            record = next((item["value"] for item in candidates if item.get("rank") == 1), None)
            if not record or not domain.get("apexName"):
                raise HTTPException(409, "DNS setup needs a hosting review.")
            return [{"type": "A" if apex else "CNAME", "name": host,
                     "value": record[0] if isinstance(record, list) else record}]
        except (ValueError, httpx.HTTPError, KeyError, TypeError, AttributeError):
            raise HTTPException(502, "Hosting setup is pending. Retry or contact SuperNova.") from None
