"use client";

import { useEffect, useState } from "react";
import { IoCopyOutline, IoGlobeOutline } from "react-icons/io5";
import { API_BASE_URL } from "@/utils/apiBase";
import { authHeaders } from "@/utils/authSession";
import { sharePath } from "@/utils/profileAddresses.mjs";

const base = API_BASE_URL + "/profile-addresses/mine";
const action = "rounded-xl bg-[var(--pink)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const quiet = "break-all text-left text-[var(--pink)] hover:underline";
const card = "mt-3 rounded-[0.9rem] border border-[var(--horizontal-line)] p-3 text-[0.82rem] leading-5";

function Copy({ value, label }) {
  const [notice, setNotice] = useState("");
  return (
    <div className="min-w-0">
      <span className="block text-xs text-[var(--text-gray-light)]">{label}</span>
      <button className="flex w-full items-center justify-between gap-2 py-1 text-left"
        type="button" aria-label={"Copy " + label} onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setNotice("Copied");
          } catch {
            setNotice("Select the text to copy it");
          }
        }}>
        <span className="select-all break-all font-semibold">{value}</span>
        <IoCopyOutline className="shrink-0 text-[var(--pink)]" />
      </button>
      {notice && <span role="status" className="text-xs">{notice}</span>}
    </div>
  );
}

export default function ProfileAddresses({ username, number, initiallyOpen }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [info, setInfo] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    const load = async () => {
      setError("");
      try {
        const response = await fetch(base, {
          signal: abort.signal, headers: authHeaders(), cache: "no-store",
        });
        if (!response.ok) throw new Error(response.status === 401
          ? "Sign in again to manage your address." : "Domain setup is unavailable right now.");
        const data = await response.json();
        if (data.username.toLowerCase() !== username.toLowerCase()) throw new Error("Please reload your profile.");
        setInfo(data);
      } catch (e) {
        if (!abort.signal.aborted) setError(e.message);
      }
    };
    load();
    return () => abort.abort();
  }, [open, username]);

  async function submit(method, host, operation = "") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(base + operation, {
        method, headers: authHeaders({ "Content-Type": "application/json" }),
        body: operation ? undefined : JSON.stringify({ host }),
      });
      const next = await res.json();
      if (!res.ok) throw new Error(typeof next.detail === "string" ? next.detail : "Please check the domain and retry.");
      setInfo((prev) => ({ ...next, account_number: prev.account_number }));
      setConfirm(false);
      setDraft("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const host = info?.host;
  const id = info?.account_number || number;
  const share = sharePath(username, id);
  return (
    <div className={card} id="profile-addresses">
      <button className="flex min-h-8 w-full items-center gap-2 text-left font-bold"
        aria-expanded={open} type="button" onClick={() => setOpen(!open)}>
        <IoGlobeOutline className="text-base text-[var(--pink)]" />
        Profile links &amp; domain
        <span className="ml-auto text-xs text-[var(--pink)]">{open ? "Close" : "Manage"}</span>
      </button>
      {open && <div className="grid gap-3 pt-2">
        {share && <Copy value={"https://supernova2177.com" + share} label="Profile link" />}
        {id && <Copy value={"https://supernova2177.com/id/" + id} label="Permanent account link" />}
        <div className="border-t border-[var(--horizontal-line)] pt-3">
          <b>Connect a domain</b>
          <p className="mt-1 text-[var(--text-gray-light)]">
            Your public profile and posts appear at both addresses. Sign-in stays on SuperNova.
          </p>
        </div>
        {!info && !error && <span role="status">Checking your addresses…</span>}
        {info?.status === "none" && (
          <form className="grid gap-2" onSubmit={(e) => {
            e.preventDefault();
            submit("POST", draft.trim().replace(/^https?:\/\//i, "").replace(/\/$/, ""));
          }}>
            <label htmlFor="profile-host" className="font-semibold">Domain or subdomain you own</label>
            <input id="profile-host" className="auth-input h-11 w-full rounded-xl px-3"
              placeholder="www.yourdomain.com" autoCapitalize="none" spellCheck="false"
              autoComplete="off" inputMode="url" required maxLength={253}
              onChange={(e) => setDraft(e.target.value)} value={draft} />
            <p>Already have a website? Use a subdomain like profile.yourdomain.com to keep it running.</p>
            <button type="submit" className={action} disabled={busy || !draft.trim()}>Get DNS instructions</button>
          </form>
        )}
        {info?.status === "pending" && (
          <>
            <p>Add this TXT record at your DNS provider within 24 hours. Keep it there for future checks.
              If your provider adds the domain automatically, enter only the part before it.</p>
            <Copy label="TXT name" value={info.name} />
            <Copy label="TXT value" value={info.value} />
            <p>This proves control. Keep your current website and email records until hosting is ready.</p>
            <button className={action} type="button" disabled={busy}
              onClick={() => submit("POST", host, "/verify")}>Check TXT record</button>
          </>
        )}
        {info?.status === "expired" && (
          <button type="button" className={action} disabled={busy}
            onClick={() => submit("POST", host)}>Renew check for {host}</button>
        )}
        {info?.status === "verified" && (
          <div>
            <b>Domain verified · {host}</b>
            {info.automated ? (
              <div className="my-2 grid gap-2">
                <p>Keep your TXT record. Add any DNS records shown below, then check hosting again.</p>
                {info.records?.map((record) => (
                  <Copy key={record.name + record.value} label={record.type + " · " + record.name} value={record.value} />
                ))}
                <button className={action} type="button" disabled={busy}
                  onClick={() => submit("POST", host, "/activate")}>
                  {info.records ? "Check hosting" : "Activate hosting"}
                </button>
              </div>
            ) : (
              <p>Ask SuperNova to add this exact hostname to its hosting project. Use the DNS instructions
                supplied for your hostname before switching traffic. Keep the TXT record in place.</p>
            )}
            <a className={quiet} href={"https://" + host} target="_blank" rel="noopener noreferrer">Test your address ↗</a>
          </div>
        )}
        {info?.status === "connected" && (
          <div>
            <b>Connected</b><br />
            <a className={quiet} href={"https://" + host} target="_blank" rel="noopener noreferrer">{host} ↗</a>
          </div>
        )}
        {host && (confirm ? (
          <div className="space-y-2">
            <p>Remove {host} from this profile? This leaves your posts and DNS records unchanged.</p>
            <div className="flex gap-4">
              <button type="button" disabled={busy} className={action} onClick={() => submit("DELETE", host)}>Remove connection</button>
              <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <button className={quiet} type="button" disabled={busy} onClick={() => setConfirm(true)}>
            {["expired","pending"].includes(info.status) ? "Cancel setup" : "Disconnect domain"}
          </button>
        ))}
        {busy && <span role="status">Checking…</span>}
        {error && <p role="alert" className="font-semibold text-[var(--pink)]">{error}</p>}
      </div>}
    </div>
  );
}
