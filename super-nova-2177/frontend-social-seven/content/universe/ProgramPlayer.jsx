"use client";

import { useEffect, useRef, useState } from "react";
import { absoluteApiUrl, API_BASE_URL } from "@/utils/apiBase";
import { getYouTubeId, loadYouTubePoster } from "@/utils/videoUrls";
import { movingTexture } from "./movingTexture.mjs";
import { paint } from "./program.mjs";

export function localAsset(source) {
  if (!source) return "";
  try {
    const url = new URL(absoluteApiUrl(source), location.href);
    if (
      (url.protocol === "blob:" && url.origin === location.origin) ||
      (["https:", "http:"].includes(url.protocol) &&
        url.origin === new URL(API_BASE_URL, location.href).origin)
    )
      return url.href;
  } catch {
    /* Keep the game playable without a photo. */
  }
  return "";
}

export default function ProgramPlayer({ program, source, video, paused }) {
  const canvas = useRef(null);
  const stopped = useRef(paused);
  const texture = useRef(null);
  const [error, fail] = useState("");
  const [ready, start] = useState(false);
  useEffect(() => {
    stopped.current = paused;
    texture.current?.pause(paused);
  }, [paused]);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el.getContext("2d", { alpha: false });
    let worker;
    try {
      worker = new Worker(new URL("./program.worker.mjs", import.meta.url), { type: "module" });
    } catch {
      fail("This browser couldn’t start the isolated player.");
      return;
    }
    let image, poster;
    const url = localAsset(source);
    if (getYouTubeId(source)) {
      poster = loadYouTubePoster(source, frame => { image = frame; }, () => {});
    } else if (url && video) {
      texture.current = movingTexture(url, frame => { image = frame; }, () => {});
      texture.current.pause(stopped.current);
    } else if (url) {
      image = new Image();
      image.src = url;
    }
    const input = {
      x: el.clientWidth / 2,
      y: el.clientHeight * 0.6,
      t: 0,
      dt: 0,
      down: false,
      tap: false,
      keys: {},
    };
    let pointer,
      last,
      loading,
      timeout,
      raf,
      done = false;
    function release() {
      input.down = false;
      input.tap = false;
      pointer = null;
      input.keys = {};
    }
    const move = (e) => {
      if (!e.isPrimary || (pointer != null && pointer !== e.pointerId)) return;
      const box = el.getBoundingClientRect();
      input.x = e.clientX - box.left;
      input.y = e.clientY - box.top;
    };
    el.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || stopped.current) return;
      pointer = e.pointerId;
      el.setPointerCapture(pointer);
      move(e);
      input.down = input.tap = true;
    };
    el.onpointermove = move;
    el.onpointerup =
      el.onpointercancel =
      el.onlostpointercapture =
        (e) => {
          if (pointer === e.pointerId) {
            pointer = null;
            input.down = false;
          }
        };
    function key(e) {
      // A key can be released after focus or a modifier has changed.
      if (e.type === "keyup") {
        delete input.keys[e.code];
        return;
      }
      if (
        done ||
        stopped.current ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      )
        return;
      if (!/^(Arrow(Up|Right|Left|Down)|Space|Key[A-Z]|Digit[0-9])$/.test(e.code)) return;
      if (e.code === "Space" && e.target.tagName === "BUTTON") return;
      e.preventDefault();
      input.keys[e.code] = 1;
    }
    function halt(message) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      cancelAnimationFrame(raf);
      poster?.stop();
      texture.current?.stop();
      texture.current = null;
      worker.terminate();
      if (message) fail(message);
    }
    const guard = (ms) => {
      timeout = setTimeout(() => halt("Program timed out. Simplify the scene and retry."), ms);
    };
    function frame(now) {
      if (done) return;
      if (document.hidden || (stopped.current && last)) {
        release();
        last = now;
        raf = requestAnimationFrame(frame);
        return;
      }
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) {
        raf = requestAnimationFrame(frame);
        return;
      }
      if (!last && !input.down) {
        input.x = w / 2;
        input.y = h * 0.6;
      }
      const ratio = Math.min(2, devicePixelRatio, Math.sqrt(2200000 / (w * h)));
      if (w && h && (input.w !== w || input.h !== h)) {
        input.w = w;
        input.h = h;
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      input.dt = last ? Math.min(0.08, (now - last) / 1000) : 1 / 60;
      input.t += input.dt;
      last = now;
      guard(1800);
      worker.postMessage({ input });
      input.tap = false;
    }
    worker.onmessage = ({ data }) => {
      if (done) return;
      clearTimeout(timeout);
      if (data.error) return halt(data.error);
      if (data.commands) {
        try {
          texture.current?.sync();
          paint(ctx, data.commands, input.w, input.h, image);
        } catch {
          return halt("This program returned invalid drawing data.");
        }
        if (!loading) {
          loading = true;
          start(true);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    worker.onerror = () => halt("The game could not start. Try reloading this page.");
    guard(18000);
    worker.postMessage({ program });
    // The modal stops keydown bubbling so the feed stays still.
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener("blur", release);
    return () => {
      halt();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
      window.removeEventListener("blur", release);
      el.onpointerdown =
        el.onpointermove =
        el.onpointercancel =
        el.onpointerup =
        el.onlostpointercapture =
          null;
    };
  }, [program, source, video]);
  return (
    <>
      <canvas className="sn-program" ref={canvas} aria-label="Interactive world" data-ready={ready} />
      {(error || !ready) && (
        <p className="sn-runtime-status" role={error ? "alert" : "status"}>
          {error || "Starting world…"}
        </p>
      )}
    </>
  );
}

export function FilmPlayer({ source, paused, onPause }) {
  const ref = useRef(null);
  const [error, fail] = useState(false);
  const url = localAsset(source);
  useEffect(() => {
    if (!url) return;
    const film = ref.current;
    if (paused) film.pause();
    else
      film.play().catch((err) => {
        if (err.name !== "AbortError") onPause(true);
      });
  }, [paused, url, onPause]);
  return !url || error ? (
    <p className="sn-runtime-status" role="alert">
      This video is unavailable.
    </p>
  ) : (
    <video
      ref={ref}
      className="sn-film"
      src={url}
      playsInline
      muted
      loop
      onError={() => fail(true)}
      onClick={() => onPause(!paused)}
    />
  );
}
