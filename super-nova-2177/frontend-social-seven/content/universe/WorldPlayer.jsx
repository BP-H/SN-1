"use client";

import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  IoClose,
  IoGitBranchOutline,
  IoPause,
  IoPlay,
  IoArrowForward,
  IoChevronForward,
  IoFlashOutline,
  IoLayersOutline,
} from "react-icons/io5";
import { useUser } from "@/content/profile/UserContext";
import { getYouTubeId } from "@/utils/videoUrls";
import { API_BASE_URL } from "@/utils/apiBase";
import { authHeaders } from "@/utils/authSession";
import { mainOrigin, onCreatorDomain } from "@/utils/profileAddresses.mjs";
import WorldDirectory from "./WorldDirectory";
import ProgramPlayer, { FilmPlayer, localAsset } from "./ProgramPlayer";
import { Studio, kindOf } from "./Studio";
import { fly, readFrame } from "./flight.mjs";
import { enterWorld } from "./passage.mjs";
import { pilot } from "./pilot.mjs";
import { lineage, sceneFor } from "./world.mjs";

function Flight({ scene, source, video, paused, boost, skipIntro, editing, onSteer }) {
  const canvas = useRef(null);
  const renderer = useRef(null);
  const texture = useRef(null);
  const [input] = useState(pilot);
  const blocked = paused || editing;
  const [status, report] = useState("");
  const [gates, score] = useState(0);
  useEffect(() => {
    const flight = fly(canvas.current, scene, input, null, () => score((n) => n + 1), skipIntro);
    renderer.current = flight;
    if (source) {
      report("Folding media…");
      const inline = !video && /^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(source);
      const url = inline || getYouTubeId(source) ? source : localAsset(source);
      if (url)
        texture.current = readFrame(url, video, (grid) => {
          if (grid) flight.changeFrame(grid);
          report(grid ? "" : "Frame unavailable · Using post text");
        });
      else report("External media · Using post text");
    }
    return () => {
      texture.current?.stop();
      texture.current = null;
      flight.destroy();
      input.stop();
    };
    // A distinct scene/media is mounted with a new key by the player.
  }, [scene, source, video, skipIntro, input]);
  useEffect(() => {
    renderer.current.pause(paused);
    texture.current?.pause?.(paused);
  }, [paused, scene, source, video, skipIntro]);
  useEffect(() => {
    input.boost = boost;
  }, [boost, input]);
  useEffect(() => {
    if (blocked) return;
    const steer = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (input.key(e.key, true)) {
        e.preventDefault();
        onSteer(true);
      }
    };
    const up = (e) => input.key(e.key, false);
    window.addEventListener("keydown", steer, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", input.stop);
    document.addEventListener("visibilitychange", input.stop);
    return () => {
      input.stop();
      window.removeEventListener("keydown", steer, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", input.stop);
      document.removeEventListener("visibilitychange", input.stop);
    };
  }, [blocked, input, onSteer]);
  return (
    <>
      <canvas
        ref={canvas}
        aria-label="Origami flight. Drag anywhere or use arrow keys or WASD to fly through the triangles."
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          const stage = e.currentTarget;
          if (!blocked && input.start(e, stage.clientWidth, stage.clientHeight)) stage.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!blocked && input.move(e)) onSteer(true);
        }}
        onPointerUp={(e) => input.release(e.pointerId)}
        onPointerCancel={(e) => input.release(e.pointerId)}
        onLostPointerCapture={(e) => input.release(e.pointerId)}
      />
      <div key={gates} className={gates ? "sn-score sn-gate" : "sn-score"}>
        {String(gates).padStart(2, "0")} △ <span>Gates</span>
      </div>
      {status && (
        <span className="sn-frame" role="status">
          {status}
        </span>
      )}
    </>
  );
}

export default function WorldPlayer({
  world,
  id,
  text = "",
  media = {},
  imageIndex = 0,
  author,
  preview = false,
  trigger,
  onClose,
}) {
  const dialog = useRef(null);
  const [tree, update] = useState({ root: world, forks: [] });
  const [choice, choose] = useState(0);
  const [panel, toggle] = useState(false);
  const [prompt, edit] = useState("");
  const [draft, setDraft] = useState(null);
  const [generating, generate] = useState(false);
  const [tested, markTested] = useState(null);
  const [permit, allow] = useState(false);
  const [trying, tryLayer] = useState("");
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const [paused, pause] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const secondaryBoost = useRef(null);
  const [steered, markSteered] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [boost, speed] = useState(false);
  const [index, show] = useState(imageIndex);
  const { isAuthenticated } = useUser();
  const images = media.images?.length ? media.images : media.image ? [media.image] : [];
  const youtube = getYouTubeId(media.video || media.link);
  const source = images[index] || media.video || (youtube ? media.link : "");
  const isMovie = !images.length && !!media.video && !youtube;
  const url = `${API_BASE_URL}/proposals/${id}/world`;
  const chain = lineage(tree, choice);
  const current = chain.at(-1);
  const editing = draft ?? current;
  const custom = kindOf(editing) !== "flight";
  const playing = trying ? editing : current;
  const program = playing.program;
  const film = playing.film;
  const classic = !film && !program;
  const title = classic ? "" : playing.prompt || (film ? "Cinema" : "Interactive world");
  const summary = prompt.trim() || (custom ? editing.film ? "Film" : "Interactive world" : "");
  const playable = !!summary && editing.program?.trim() !== "" && !generating && !busy;
  const sceneKey = JSON.stringify([
    text + " " + (media.link || ""),
    ...chain.map((item) => item.prompt),
    ...(trying ? [trying] : []),
  ]);
  const scene = useMemo(() => {
    const [sourceText, ...prompts] = JSON.parse(sceneKey);
    return sceneFor(sourceText, prompts);
  }, [sceneKey]);
  useEffect(() => {
    if (!panel || !current.allow_forks || custom) return;
    const timer = setTimeout(() => tryLayer(prompt.trim()), 480);
    return () => clearTimeout(timer);
  }, [prompt, panel, current.allow_forks, custom]);
  const exit = useRef(onClose);
  exit.current = onClose;

  useEffect(() => {
    const element = dialog.current;
    const origin = trigger.current;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    window.dispatchEvent(new CustomEvent("supernova:video-play", { detail: { id: "flight" } }));
    const endPassage = enterWorld(element, origin);
    const handleBack = () => exit.current();
    let active = true;
    let pushed = false;
    // Only the surviving effect owns a history entry during a Strict Mode remount.
    queueMicrotask(() => {
      if (!active) return;
      const url = new URL(location.href);
      if (url.searchParams.has("flight")) {
        url.searchParams.delete("flight");
        window.history.replaceState(history.state, "", url);
      }
      window.history.pushState({ ...history.state, snFlight: true }, "", url);
      pushed = true;
    });
    window.addEventListener("popstate", handleBack);
    return () => {
      active = false;
      window.removeEventListener("popstate", handleBack);
      if (pushed && history.state?.snFlight) history.back();
      endPassage?.();
      element.close();
      // React can detach a portal before the browser returns focus to its opener.
      if (origin?.isConnected && document.activeElement === document.body) {
        origin.focus({ preventScroll: true });
      }
      window.dispatchEvent(new Event("supernova:show-header"));
      document.body.style.overflow = before;
    };
  }, [trigger]);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) update(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) warn("Couldn’t load forks. Close and reopen to retry.");
      });
    return () => controller.abort();
  }, [url, preview]);

  function switchTo(next) {
    speed(false);
    choose(next);
    setDraft(null);
    markTested(null);
    edit("");
    allow(false);
    tryLayer("");
    toggle(false);
    warn("");
  }
  async function fork() {
    if (!playable || !current.allow_forks || (custom && tested!==editing)) return;
    const body = { parent: choice, prompt: summary, allow_forks: permit,
      ...(editing.program ? {program:editing.program} : editing.film ? {film:true} : {}) };
    if (preview) {
      const next = tree.forks.length + 1;
      update({ ...tree, forks: [...tree.forks, { ...body, id: next, creator: "You", allow_forks: true }] });
      switchTo(next);
      return;
    }
    wait(true);
    warn("");
    try {
      const res = await fetch(url + "/forks", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not create this fork.");
      update(data);
      switchTo(data.forks.at(-1).id);
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }

  return createPortal(
    <dialog
      className="sn-player"
      ref={dialog}
      aria-label="Origami universe"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {program ? <ProgramPlayer key={choice + ":" + index + ":" + program} program={program}
          source={source} video={isMovie} paused={paused || panel || browsing} />
        : film ? <FilmPlayer source={media.video} paused={paused || panel || browsing} onPause={pause} />
        : <Flight
        key={sceneKey + index}
        scene={scene}
        skipIntro={!!trying}
        paused={paused || browsing}
        editing={panel}
        onSteer={markSteered}
        boost={boost}
        source={source}
        video={isMovie}
      />}
      <div className="sn-iris" aria-hidden="true" />
      <div className="sn-hud">
        <button type="button" aria-label="Exit universe" onClick={onClose}>
          <IoClose />
        </button>
        <div>
          <small>
            {preview ? "Local preview" : `@${author}`} ·{" "}
            {trying ? "Draft" : choice ? "Fork " + choice : "Original"}
          </small>
          <h2>{title || scene.name}</h2>
        </div>
        <button
          type="button"
          aria-label={paused ? "Resume flight" : "Pause flight"}
          onClick={() => pause(!paused)}
        >
          {paused ? <IoPlay /> : <IoPause />}
        </button>
      </div>
      <div className="sn-pilot">
        {classic && !panel && (paused || !steered) && (
          <p className="sn-hint">{paused ? "Flight paused" : <>Drag anywhere <span>or use arrow keys </span>to fly through the gates</>}</p>
        )}
        <div>
          {!trying && <WorldDirectory current={id} onBrowse={setBrowsing} />}
          {classic && <button type="button" aria-label="Boost" aria-pressed={boost}
            title={boost ? "Return to cruising speed" : "Boost speed"}
            onPointerDown={(e) => {
              // A secondary finger does not reliably generate a synthetic click.
              secondaryBoost.current = e.pointerType === "touch" && !e.isPrimary ? e.pointerId : null;
              if (secondaryBoost.current !== null) {
                e.preventDefault();
                speed(value => !value);
              }
            }}
            onClick={(e) => {
              if (secondaryBoost.current === null || e.nativeEvent.pointerId !== secondaryBoost.current) {
                speed(value => !value);
              }
              secondaryBoost.current = null;
            }}>
            <IoFlashOutline />
          </button>}
          {!film && images.length > 1 && (
            <button type="button" aria-label="Next image" onClick={() => show((index + 1) % images.length)}>
              {index + 1}/{images.length}
              <IoChevronForward />
            </button>
          )}
          {trying && (
            <button
              type="button"
              onClick={() => {
                tryLayer("");
                setDraft(null);
                markTested(null);
                edit("");
              }}
            >
              Undo
            </button>
          )}
          <button type="button" className="sn-solid" disabled={generating || busy} aria-expanded={panel} onClick={() => toggle(!panel)}>
            {panel ? <IoClose /> : current.allow_forks ? <IoGitBranchOutline /> : <IoLayersOutline />}
            {panel
              ? "Close"
              : trying
                ? "Edit draft"
                : current.allow_forks
                  ? preview
                    ? "Go deeper"
                    : "Fork universe"
                  : "World layers"}
          </button>
        </div>
      </div>
      {panel && (
        <section className="sn-layers">
          <div>
            <small>{preview ? "Private preview" : "Public worlds"}</small>
            <select
              aria-label="Choose a world"
              disabled={generating || busy}
              value={choice}
              onChange={(e) => switchTo(Number(e.target.value))}
            >
              <option value={0}>Original · @{author}</option>
              {tree.forks.map((f) => (
                <option key={f.id} value={f.id}>
                  #{f.id} · @{f.creator} · {f.prompt}
                </option>
              ))}
            </select>
          </div>
          <ol>
            {chain.map((item, i) => (
              <li key={item.id || 0}>
                <b>{i ? `#${item.id} @${item.creator}` : `Original @${author}`}</b>{" "}
                {item.prompt || (item.film ? "Film" : item.program ? "Interactive world" : "Origami flight")}
              </li>
            ))}
          </ol>
          {current.allow_forks ? (
            <>
              <label htmlFor="sn-flight-prompt">{custom?"Public fork title":"Add a layer"}</label>
              <input
                id="sn-flight-prompt"
                value={prompt}
                maxLength={240}
                disabled={generating || busy} placeholder={custom?"Name this version":"Try pink mountains or a slow gold ocean"}
                onChange={(e) => edit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (playable) {
                      markTested(editing);
                      tryLayer(summary);
                      toggle(false);
                    }
                  }
                }}
              />
              <Studio value={editing} locked={generating || busy} onBusy={generate}
                video={!!media.video && !/^https?:/i.test(media.video)}
                onChange={next => { setDraft(next); tryLayer(""); }} />
              {!custom && <><div className="sn-picks">
                {["Ice city", "Gold ocean", "Neon forest", "Moon orbit"].map((p) => (
                  <button type="button" key={p} onClick={() => edit(p)}>
                    {p}
                  </button>
                ))}
              </div>
              <p>
                The flight updates as you type. Try colors, terrain and speed. Every phrase changes the
                landscape.
              </p></>}
              {custom && <p>Try your version privately first. Publishing shares the title and {editing.film?"film":"program"} without changing the original.</p>}
              {!preview && (
                <label>
                  <input type="checkbox" checked={permit} onChange={(e) => allow(e.target.checked)} /> Let
                  others fork my layer
                </label>
              )}
              {preview && (
                <p>This preview disappears when you exit. Publish from a post to keep a world.</p>
              )}
              <div className="sn-actions">
                <button
                  type="button"
                  disabled={!playable}
                  onClick={() => {
                    markTested(editing);
                    tryLayer(summary);
                    toggle(false);
                  }}
                >
                  Try it
                </button>
                {preview || isAuthenticated ? (
                  <button
                    type="button"
                    className="sn-solid"
                    disabled={!playable || (custom && tested!==editing)}
                    onClick={fork}
                  >
                    {preview ? "Add to preview" : busy ? "Publishing…" : "Publish fork"} <IoArrowForward />
                  </button>
                ) : onCreatorDomain() ? (
                  <a href={mainOrigin + "/proposals/" + id}>Open SuperNova to fork</a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      window.dispatchEvent(
                        new CustomEvent("supernova:open-account", { detail: { mode: "login" } }),
                      );
                    }}
                  >
                    Sign in to fork
                  </button>
                )}
              </div>
            </>
          ) : (
            <p>This creator has kept the world closed to forks. You can still explore it.</p>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
      )}
    </dialog>,
    document.body,
  );
}
