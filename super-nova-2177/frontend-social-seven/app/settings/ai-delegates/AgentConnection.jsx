"use client";

import { useEffect, useRef, useState } from "react";
import { IoKeyOutline } from "react-icons/io5";
import { authHeaders } from "@/utils/authSession";
import { onCreatorDomain } from "@/utils/profileAddresses.mjs";

export default function AgentConnection() {
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const started = useRef(false);

  async function action(path) {
    if (onCreatorDomain()) return;
    setBusy(true);
    setNotice("");
    try {
      const request = await fetch("/api/agent/" + path, {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        headers: authHeaders({ "Content-Type": "application/json" }),
      });
      const data = await request.json();
      if (!request.ok) throw new Error(data.detail || "Connection unavailable.");
      if (path === "start") {
        const destination = new URL(data.url);
        if (destination.origin !== "https://openrouter.ai") throw new Error("Connection unavailable.");
        window.location.assign(destination.href);
        return;
      }
      setConnected(data.connected);
      if (path === "disconnect") setNotice("Disconnected here. You can also revoke the key in OpenRouter.");
    } catch (err) {
      setNotice(err.message || "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    const step = url.searchParams.get("agent");
    if (step) {
      url.searchParams.delete("agent");
      window.history.replaceState(window.history.state, "", url);
    }
    action(step === "finish" ? "finish" : "status");
  }, []);

  return (
    <section
      id="connection"
      className="mt-4 border-y border-[var(--horizontal-line)] py-3 text-xs leading-5 text-[var(--text-gray-light)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IoKeyOutline className="text-lg text-[var(--pink)]" />
          <strong className="text-sm text-[var(--text-black)]">
            {connected ? "OpenRouter connected" : "Your AI connection"}
          </strong>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => action(connected ? "disconnect" : "start")}
          className="border border-[var(--pink)] px-3 py-2 font-bold text-[var(--pink)] disabled:opacity-50"
        >
          {busy ? "Checking…" : connected ? "Disconnect" : "Connect OpenRouter"}
        </button>
      </div>
      <p className="mt-1">
        Your delegates send draft text and selected images through OpenRouter to GPT-4.1 mini. Each
        generation uses your credits, even if you discard the draft. Flights are free.
      </p>
      <p>
        {connected
          ? "Saved for this account in this browser for up to 90 days or until sign-out."
          : "Set a spending limit when you connect. We suggest $2. You can change it."}{" "}
        <a
          href="https://openrouter.ai/settings/keys"
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[var(--pink)] underline"
        >
          Manage keys
        </a>
      </p>
      {notice && (
        <p role="status" className="mt-1 font-bold text-[var(--text-black)]">
          {notice}
        </p>
      )}
    </section>
  );
}
