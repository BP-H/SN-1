"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { IoArrowForward, IoClose, IoPlanetOutline } from "react-icons/io5";
import { API_BASE_URL } from "@/utils/apiBase";
import { creatorLink } from "@/utils/profileAddresses.mjs";

export const routes = [
  { key: "canyon", name: "Solar canyon", prompt: "", tint: "#ff417d" },
  { key: "city", name: "Crystal city", prompt: "Ice city", tint: "#4cfbe9" },
  { key: "sea", name: "Paper sea", prompt: "Calm gold ocean", tint: "#fff451" },
  { key: "orbit", name: "Moon orbit", prompt: "Moon orbit", tint: "#b897ff" },
];

export function useWorlds(enabled) {
  return useQuery({
    queryKey: ["public-post-worlds"],
    enabled,
    staleTime: 30000,
    queryFn: async () => {
      const res = await fetch(API_BASE_URL + "/worlds", { cache: "no-store" });
      if (!res.ok) throw new Error("Worlds unavailable");
      return res.json();
    },
  });
}

export function postFlight(post) {
  return creatorLink(post.host, `/proposals/${post.id}?flight=1`);
}

export default function WorldDirectory({ current, onBrowse }) {
  const ref = useRef(null);
  const [open, set] = useState(false);
  const [search, filter] = useState("");
  const { data, isLoading, isError, refetch } = useWorlds(open);
  const options = (data || []).filter(
    (p) =>
      String(p.id) !== String(current) &&
      [p.title, p.author, p.host].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <button
        className="sn-bridge"
        type="button"
        aria-label="Browse worlds"
        title="Jump to another world"
        onClick={() => {
          set(true);
          onBrowse?.(true);
          ref.current.showModal();
        }}
      >
        <IoPlanetOutline />
        <span>Worlds</span>
      </button>
      <dialog
        className="sn-directory"
        ref={ref}
        aria-label="Browse worlds"
        onClose={() => { set(false); onBrowse?.(false); }}
        onCancel={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" aria-label="Close worlds" onClick={() => ref.current.close()}>
          <IoClose />
        </button>
        <h2>Jump to a world</h2>
        <p>Travel between creators. Each world opens on its creator’s connected domain or SuperNova.</p>
        <small>Creator worlds</small>
        {data?.length > 0 && (
          <input
            type="search"
            aria-label="Find a world"
            placeholder="Creator, post or domain"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
        )}
        {isLoading ? (
          <p>Finding worlds…</p>
        ) : isError ? (
          <button type="button" onClick={() => refetch()}>
            Retry loading worlds
          </button>
        ) : options.length ? (
          <div className="sn-destinations">
            {options.map((p) => (
              <a key={p.id} href={postFlight(p)} referrerPolicy="no-referrer">
                <span>
                  <b>{p.title}</b>
                  <em>
                    @{p.author} · {p.host || "SuperNova"}
                  </em>
                </span>
                <IoArrowForward />
              </a>
            ))}
          </div>
        ) : (
          <p>
            {search
              ? "No matching worlds."
              : "No other worlds yet. Choose “Create a universe” on your post to appear here."}
          </p>
        )}
        <small>Sample flights</small>
        <div className="sn-samples">
          {routes.map((r) => (
            <a key={r.key} href={"/universe?flight=" + r.key} style={{ "--tint": r.tint }}>
              <i />
              {r.name}
              <IoArrowForward />
            </a>
          ))}
        </div>
      </dialog>
    </>
  );
}
