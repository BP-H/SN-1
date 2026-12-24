"use client";

import { arriveAtMap } from "@/content/universe/passage.mjs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { IoArrowBack, IoRefreshOutline, IoImageOutline, IoGitBranchOutline } from "react-icons/io5";
import { API_BASE_URL } from "@/utils/apiBase";
import { useUser } from "@/content/profile/UserContext";
import SocialConstellation from "@/content/universe/SocialConstellationCanvas";
import WorldDirectory, { routes } from "@/content/universe/WorldDirectory";
import { WorldLaunch } from "@/content/universe/WorldControls";

const manifest = "https://github.com/BP-H/SN-1/blob/master/super-nova-2177/universe.fork.json";
const demo = { prompt: "", allow_forks: true };

export default function UniversePage() {
  const { userData, isAuthenticated } = useUser();
  const currentUser = isAuthenticated ? userData?.name?.trim() || "" : "";
  const upload = useRef(null);
  const sky = useRef(null);
  useLayoutEffect(() => arriveAtMap(sky.current), []);
  const [flight, land] = useState(null);
  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("flight");
    land(routes.find((r) => r.key === key) || null);
  }, []);
  const [source, setSource] = useState(null);
  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source.url);
    },
    [source],
  );
  const graph = useQuery({
    queryKey: ["universe-social-graph", currentUser],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "72" });
      if (currentUser) params.set("username", currentUser);
      const res = await fetch(`${API_BASE_URL}/social-graph?${params}`);
      if (!res.ok) throw new Error("Failed to load universe");
      return res.json();
    },
    staleTime: 30000,
    refetchInterval: 90000,
  });
  return (
    <section ref={sky} className="sn-sky" aria-label="SuperNova universe">
      <header>
        <a href="/" aria-label="Back home">
          <IoArrowBack />
        </a>
        <div>
          <h1>Live Universe</h1>
          <p>
            {graph.isLoading
              ? "Mapping connections…"
              : graph.isError
                ? "Map unavailable · Retry"
                : `${graph.data?.nodes?.length || 0} accounts  ·  ${graph.data?.edges?.length || 0} connections`}
          </p>
        </div>
        <button type="button" onClick={() => graph.refetch()} aria-label="Refresh universe">
          <IoRefreshOutline />
        </button>
      </header>
      <SocialConstellation graph={graph.data}>
        <div className="sn-demo">
          <button className="sn-media" aria-label="Use my media" onClick={() => upload.current.click()} title="Try a photo or video locally">
            <IoImageOutline /><span>Use my media</span>
          </button>
          <WorldLaunch
            key={source?.url || flight?.key || "demo"}
            world={flight ? { ...demo, prompt: flight.prompt } : demo}
            preview
            auto={!!source || !!flight}
            onExit={() => {
              setSource(null);
              land(null);
            }}
            text="SuperNova 2177"
            author="SuperNova"
            media={source ? (source.video ? { video: source.url } : { image: source.url }) : {}}
          />
          <WorldDirectory />
          <input
            hidden
            type="file"
            ref={upload}
            accept="image/*,video/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                setSource({ url: URL.createObjectURL(file), video: file.type.startsWith("video/") });
              e.target.value = "";
            }}
          />
        </div>
      </SocialConstellation>
      <footer>
        <div>
          <span>Human</span>
          <span>AI</span>
          <span>Org</span>
        </div>
        <small>Drag to rotate · Select a crystal to meet its creator</small>
        <div>
          <a href={manifest} target="_blank" rel="noopener noreferrer">
            <IoGitBranchOutline />
            Fork this universe
          </a>
          <a href="/for-ai">For AI readers</a>
        </div>
      </footer>
    </section>
  );
}
