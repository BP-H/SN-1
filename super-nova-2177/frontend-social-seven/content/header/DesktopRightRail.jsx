"use client";

import { rememberMapEntry } from "@/content/universe/passage.mjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { IoExpandOutline, IoPeopleOutline, IoPulseOutline } from "react-icons/io5";
import { API_BASE_URL } from "@/utils/apiBase";
import { useUser } from "@/content/profile/UserContext";
import SocialConstellation from "@/content/universe/SocialConstellationCanvas";

function useDesktopViewport() {
  const [isDesktopViewport, setIsDesktopViewport] = useState(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mediaQuery = window.matchMedia("(min-width: 1280px)");
    const updateViewport = () => setIsDesktopViewport(mediaQuery.matches);
    updateViewport();
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", updateViewport);
      return () => mediaQuery.removeEventListener("change", updateViewport);
    }
    mediaQuery.addListener(updateViewport);
    return () => mediaQuery.removeListener(updateViewport);
  }, []);

  return isDesktopViewport;
}

function compactNumber(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return "0";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(number);
}

export default function DesktopRightRail() {
  const isDesktopViewport = useDesktopViewport();
  const { userData, isAuthenticated } = useUser();
  const currentUser = isAuthenticated ? userData?.name?.trim() || "" : "";

  const statusQuery = useQuery({
    queryKey: ["desktop-supernova-status"],
    enabled: isDesktopViewport === true,
    queryFn: async () => {
      const response = await fetch(`${API_BASE_URL}/supernova-status`);
      if (!response.ok) throw new Error("Failed to load status");
      return response.json();
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
  });

  const graphQuery = useQuery({
    queryKey: ["desktop-social-graph", currentUser],
    enabled: isDesktopViewport === true,
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "18" });
      if (currentUser) params.set("username", currentUser);
      const response = await fetch(`${API_BASE_URL}/social-graph?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to load constellation");
      return response.json();
    },
    staleTime: 45_000,
    refetchInterval: 90_000,
  });

  const metrics = statusQuery.data?.supernova?.supernova_available
    ? statusQuery.data?.supernova
    : statusQuery.data?.metrics || {};
  const connected = Boolean(statusQuery.data?.supernova_connected || statusQuery.data?.status === "online");

  return (
    <aside className="desktop-right-rail" aria-label="Desktop social context">
      <section className="desktop-insight-panel">
        <div className="desktop-panel-heading">
          <span className="desktop-panel-icon">
            <IoPulseOutline />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[0.86rem] font-black">Network pulse</span>
            <span className="block truncate text-[0.66rem] text-[var(--text-gray-light)]">
              {connected ? "Network live" : statusQuery.isLoading ? "Checking network" : "Network warming up"}
            </span>
          </span>
        </div>

        <dl className="desktop-metric-grid">
          <div>
            <dt className="desktop-metric-label">Protocol</dt>
            <dd>{compactNumber(metrics?.core_routes_count || 0)}</dd>
          </div>
          <div>
            <dt className="desktop-metric-label">Connections</dt>
            <dd>{compactNumber(graphQuery.data?.meta?.edge_count || 0)}</dd>
          </div>
        </dl>
      </section>

      <section className="desktop-insight-panel desktop-constellation-panel">
        <div className="desktop-panel-heading">
          <span className="desktop-panel-icon">
            <IoPeopleOutline />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[0.86rem] font-black">Live Constellation</span>
            <span className="block truncate text-[0.66rem] text-[var(--text-gray-light)]">
              Choose a crystal to explore
            </span>
          </span>
          <Link
            href="/universe"
            onClick={rememberMapEntry}
            className="desktop-panel-action ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
            aria-label="Open universe map"
            title="Open universe map"
          >
            <IoExpandOutline />
          </Link>
        </div>

        {graphQuery.isLoading ? (
          <div className="desktop-empty-rail">Mapping the constellation...</div>
        ) : (
          <SocialConstellation graph={graphQuery.data} small />
        )}
      </section>
    </aside>
  );
}
