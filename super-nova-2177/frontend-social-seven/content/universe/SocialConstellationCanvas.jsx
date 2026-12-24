"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IoAdd, IoRemove, IoLocateOutline, IoClose, IoArrowForward, IoPause, IoPlay } from "react-icons/io5";
import { creatorLink } from "@/utils/profileAddresses.mjs";
import { EntryLabel } from "./WorldControls";
import { useWorlds, postFlight } from "./WorldDirectory";
import { arrange, atlasRenderer, colors, publicActivity } from "./atlas.mjs";
import { clamp, surface } from "./folds.mjs";
import "./atlas.css";

const names = { human: "Human", ai: "AI", company: "Organization" };

export default function SocialConstellation({ graph, small = false, children }) {
  const canvas = useRef(null);
  const scene = useRef(null);
  const view = useRef({ zoom: 1, spin: 0, tilt: 0, hover: null, selected: null });
  const [selected, select] = useState("");
  const [paused, pause] = useState(false);
  // A graph refresh must not undo the visitor's pause or resume choice.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) pause(true);
  }, []);
  const layout = useMemo(() => arrange(graph?.nodes || [], graph?.edges || []), [graph]);
  const current = layout.positions.find((p) => p.node.id === selected)?.node;
  const { data } = useWorlds(!small && !!current);
  const newest = data?.find((post) => post.author === current?.username);
  const related =
    current && layout.links.filter((l) => l.a.node.id === selected || l.b.node.id === selected);
  useEffect(() => {
    const stage = canvas.current;
    const model = view.current;
    const drawing = surface(stage, atlasRenderer(layout, model, small), small ? 18 : 32);
    scene.current = drawing;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let start;
    const hit = (e) => {
      const bounds = stage.getBoundingClientRect();
      const x = e.clientX - bounds.left,
        y = e.clientY - bounds.top;
      let closest = null,
        distance = small ? 14 : 24;
      for (const point of layout.positions) {
        const l = point.label;
        if (l && Math.abs(l.x - x) < l.width / 2 && Math.abs(l.y - y) < 11) return point.node.id;
        const d = Math.hypot(x - point.hitX, y - point.hitY);
        if (d < distance) {
          closest = point.node.id;
          distance = d;
        }
      }
      return closest;
    };
    stage.onpointerdown = (e) => {
      if (start || e.button !== 0) return;
      stage.setPointerCapture(e.pointerId);
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, spin: model.spin, tilt: model.tilt };
    };
    stage.onpointermove = (e) => {
      if (start && start.id !== e.pointerId) return;
      if (start) {
        model.spin = start.spin + (e.clientX - start.x) * 0.007;
        model.tilt = clamp(start.tilt + (e.clientY - start.y) * 0.002, -0.3, 0.3);
        model.hover = null;
      } else {
        model.hover = hit(e);
        stage.style.cursor = model.hover ? "pointer" : "grab";
      }
      if (reduced || start) drawing.redraw();
    };
    stage.onpointerup = (e) => {
      if (start?.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) {
        const id = hit(e);
        select(id || "");
      }
      start = null;
      model.hover = null;
      drawing.redraw();
    };
    stage.onpointercancel = stage.onlostpointercapture = (e) => {
      if (e.pointerId === start?.id) start = null;
    };
    stage.onpointerleave = () => {
      model.hover = null;
      drawing.redraw();
    };
    return () => {
      drawing.destroy();
      stage.onpointerdown =
        stage.onpointermove =
        stage.onpointerup =
        stage.onpointerleave =
        stage.onpointercancel =
        stage.onlostpointercapture =
          null;
    };
  }, [layout, small]);
  const focusCard = useRef(null);
  useEffect(() => {
    if (focusCard.current) {
      focusCard.current.scrollTop = 0;
      const neighbors = focusCard.current.querySelector(".sn-neighbors");
      if (neighbors) neighbors.scrollLeft = 0;
    }
    view.current.selected = selected;
    scene.current?.redraw();
  }, [selected]);
  useEffect(() => {
    scene.current?.pause(paused);
  }, [paused, layout]);

  function resetView() {
    Object.assign(view.current, { zoom: 1, spin: 0, tilt: 0, hover: null });
    select("");
    scene.current?.redraw();
  }
  function zoom(delta) {
    view.current.zoom = clamp(view.current.zoom + delta, 0.6, 1.6);
    scene.current.redraw();
  }
  return (
    <div className={`sn-atlas ${small ? "sn-tiny" : ""}`}>
      <div className="desktop-constellation-stage sn-stage">
        <canvas
          ref={canvas}
          aria-label="Account map. Drag to rotate, select a crystal to see its connections."
        />
      </div>
      <div className="sn-tools">
          {!small && <select
            aria-label="Find an account on the map"
            value={current ? selected : ""}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All accounts</option>
            {layout.positions.map(({ node }) => (
              <option key={node.id} value={node.id}>
                {node.username}
              </option>
            ))}
          </select>}
          <button aria-label="Zoom in" onClick={() => zoom(0.15)}>
            <IoAdd />
          </button>
          <button aria-label="Zoom out" onClick={() => zoom(-0.15)}>
            <IoRemove />
          </button>
          <button aria-label="Reset constellation view" title="Reset view" onClick={resetView}>
            <IoLocateOutline />
          </button>
          {!small && <button aria-label={paused ? "Animate map" : "Pause map"} onClick={() => pause(!paused)}>
            {paused ? <IoPlay /> : <IoPause />}
          </button>}
      </div>
      {current ? (
        <aside ref={focusCard} className="sn-focus" style={{ "--node": colors[current.species] }}>
          <button aria-label="Close account details" onClick={() => select("")}>
            <IoClose />
          </button>
          <span>
            {names[current.species]} · {related.length} {related.length === 1 ? "link" : "links"}
          </span>
          <a
            href={
              current.connected_domain
                ? creatorLink(current.connected_domain, "/")
                : "/users/" + encodeURIComponent(current.username)
            }
          >
            @{current.username} <IoArrowForward />
          </a>
          {current.connected_domain && <small>{current.connected_domain}</small>}
          {newest && (
            <a className="sn-jump" href={postFlight(newest)}>
              <EntryLabel>Enter universe</EntryLabel>
            </a>
          )}
          {related.length > 0 && (
            <div className="sn-neighbors" role="group" aria-label={`Public connections for @${current.username}`}>
              {related.map(({ a, b, edge }) => {
                const other = a.node.id === selected ? b.node : a.node;
                const summary = publicActivity(edge.reasons);
                return (
                  <button key={other.id} type="button" onClick={(event) => {
                    if (event.detail === 0) focusCard.current?.querySelector("a")?.focus({ preventScroll: true });
                    select(other.id);
                  }}>
                    <b dir="auto">@{other.username}</b>
                    {summary && <small>{summary}</small>}
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      ) : (
        children
      )}
    </div>
  );
}
