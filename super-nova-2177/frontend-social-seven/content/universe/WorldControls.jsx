"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IoArrowForward, IoGitBranchOutline } from "react-icons/io5";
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

export function WorldLaunch({ auto = false, onExit, label = "Enter universe", ...props }) {
  const [open, show] = useState(auto);
  return (
    <>
      <button
        type="button"
        className="sn-enter"
        onClick={(e) => {
          e.stopPropagation();
          show(true);
        }}
      >
        <Mark />
        {label}
        <IoArrowForward />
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

export function WorldOptions({ value, onChange, ...post }) {
  return (
    <div className="sn-options">
      <label>
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked ? { prompt: "", allow_forks: false } : null)}
        />
        <Mark /> Create a universe
      </label>
      {value && (
        <>
          <input
            type="text"
            aria-label="World prompt"
            maxLength={240}
            value={value.prompt}
            placeholder="Optional · Ice city, gold ocean, slow orbit…"
            onChange={(e) => onChange({ ...value, prompt: e.target.value })}
          />
          <p>Leave blank for an origami flight. Publishing lists this world and its prompt in Worlds.</p>
          <label>
            <input
              type="checkbox"
              checked={value.allow_forks}
              onChange={(e) => onChange({ ...value, allow_forks: e.target.checked })}
            />
            Let others fork this universe
          </label>
          <p>This choice is permanent. Forks add layers and keep your original intact.</p>
          <WorldLaunch preview label="Preview universe" world={value} {...post} />
        </>
      )}
    </div>
  );
}

export function PostWorld({ media, id, owner, detail, ...post }) {
  const [value, set] = useState(null);
  const [added, save] = useState(null);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const cache = useQueryClient();
  const world = media.world || added;
  const jump =
    detail &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("flight") === "1";
  if (world)
    return (
      <div className="sn-postworld">
        {world.allow_forks && (
          <small>
            <IoGitBranchOutline /> Open to forks
          </small>
        )}
        <WorldLaunch auto={jump} world={world} media={media} id={id} {...post} />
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
      save(data.root);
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
      <WorldOptions value={value} onChange={set} media={media} {...post} />
      {value && (
        <>
          <p>This adds a public world to your existing post. Its settings are permanent.</p>
          <button type="button" disabled={busy} onClick={attach}>
            {busy ? "Publishing…" : "Publish universe"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
