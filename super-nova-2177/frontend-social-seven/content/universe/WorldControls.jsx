"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IoArrowForward, IoGitBranchOutline, IoPlay } from "react-icons/io5";
import { API_BASE_URL } from "@/utils/apiBase";
import { authHeaders } from "@/utils/authSession";
import "./world.css";

const Player = dynamic(() => import("./WorldPlayer"), {
  ssr: false,
  loading: () => (
    <span role="status" className="sn-load">
      Folding the landscape…
    </span>
  ),
});

export function Mark() {
  return (
    <svg viewBox="0 0 38 28" width="30" height="23" aria-hidden="true">
      <path d="M1 2 20 13 15 23Z" fill="#ff417d" />
      <path d="M6 1 26 10 20 17Z" fill="#fff451" />
      <path d="m15 23 6-8 6 3Z" fill="#fff" />
      <path d="M21 15 29 3 33 4 26 18Z" fill="#32ffd2" />
      <path d="M33 4 38 10 31 8Z" fill="#ff5986" />
      <path d="M1 21 14 22 9 18Z" fill="#a8ff44" />
    </svg>
  );
}

export function WorldLaunch({ auto = false, onExit, label = "Enter universe", forkIcon = false, ...props }) {
  const [open, show] = useState(auto);
  return (
    <>
      <button
        type="button"
        className={props.preview && label === "Preview universe" ? "sn-preview" : "sn-enter"}
        aria-label={label}
        aria-description={forkIcon ? "Open to forks" : undefined}
        title={forkIcon ? "Open to forks" : undefined}
        onPointerEnter={() => { import("./WorldPlayer").catch(() => {}); }}
        onFocus={() => { import("./WorldPlayer").catch(() => {}); }}
        onClick={(e) => {
          e.stopPropagation();
          show(true);
        }}
      >
        {props.preview && label === "Preview universe" ? (
          <>
            <IoPlay /> Preview
          </>
        ) : (
          <>
            <Mark />
            {label}
            {forkIcon ? <IoGitBranchOutline aria-hidden="true" /> : <IoArrowForward aria-hidden="true" />}
          </>
        )}
      </button>
      {open && (
        <Player
          {...props}
          onClose={() => {
            show(false);
            onExit?.();
          }}
        />
      )}
    </>
  );
}

export function WorldToggle({ value, onChange, attach = false, disabled = false }) {
  return (
    <label
      className={`sn-world-toggle ${attach ? "sn-world-add" : "composer-icon-button"} ${value ? "is-on" : ""}`}
      title={value ? "Remove universe" : "Create a universe"}
    >
      <input
        type="checkbox"
        aria-label="Create a universe"
        disabled={disabled}
        checked={!!value}
        onChange={(e) => onChange(e.target.checked ? { prompt: "", allow_forks: false } : null)}
      />
      <Mark />
      {attach && (value ? "Cancel" : "Add universe")}
    </label>
  );
}

export function WorldOptions({ value, onChange, disabled = false, ...post }) {
  if (!value) return null;
  return (
    <section className="sn-options" aria-label="Universe settings">
      <div className="sn-world-row">
        <strong>Origami flight</strong>
        <WorldLaunch preview label="Preview universe" world={value} {...post} />
      </div>
      <input
        type="text"
        disabled={disabled}
        aria-label="World prompt"
        maxLength={240}
        value={value.prompt}
        placeholder="Optional prompt · pink orbit, ice city…"
        onChange={(e) => onChange({ ...value, prompt: e.target.value })}
      />
      <div className="sn-world-row">
        <label title="Forks add layers and keep your original intact.">
          <input
            type="checkbox"
            aria-label="Let others fork this universe"
            checked={value.allow_forks}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, allow_forks: e.target.checked })}
          />
          Allow forks
        </label>
        <span>Public world &amp; prompt</span>
      </div>
      <p>Fork settings lock when published.{value.allow_forks && " Copies keep your original intact."}</p>
    </section>
  );
}

export function PostWorld({ media, id, owner, detail, world, onPublish, overlay, ...post }) {
  const [value, set] = useState(null);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const cache = useQueryClient();
  const jump =
    detail &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("flight") === "1";
  if (world)
    return (
      <div className="sn-postworld">
        {world.allow_forks && !overlay && (
          <small>
            <IoGitBranchOutline /> Open to forks
          </small>
        )}
        <WorldLaunch forkIcon={overlay && world.allow_forks} auto={jump} world={world} media={media} id={id} {...post} />
      </div>
    );
  if (!owner) return null;
  async function attach() {
    wait(true);
    warn("");
    try {
      const res = await fetch(`${API_BASE_URL}/proposals/${id}/world`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(value),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not attach this world.");
      onPublish(data.root);
      cache.invalidateQueries({ queryKey: ["home-feed"] });
      cache.invalidateQueries({ queryKey: ["proposals"] });
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="sn-attach">
      <WorldToggle value={value} onChange={set} attach disabled={busy} />
      <WorldOptions value={value} onChange={set} disabled={busy} media={media} {...post} />
      {value && (
        <>
          <button type="button" disabled={busy} onClick={attach}>
            {busy ? "Publishing…" : "Publish universe"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
