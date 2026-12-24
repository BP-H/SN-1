"use client";

import { useEffect, useRef, useState } from "react";
import { IoCodeSlashOutline, IoSparklesOutline, IoVideocamOutline } from "react-icons/io5";
import { authHeaders } from "@/utils/authSession";
import { onCreatorDomain, mainOrigin } from "@/utils/profileAddresses.mjs";
import { starter } from "./program.mjs";
import "./studio.css";

export const kindOf = (value) =>
  value?.film ? "film" : typeof value?.program === "string" ? "game" : "flight";

export function Formats({ value, onChange, video, disabled }) {
  const kind = kindOf(value);
  const previous = useRef("");
  return (
    <div role="group" aria-label="World type" className="sn-formats">
      {[["flight", "Flight"], ["game", "Program"], ...(video ? [["film", "Film"]] : [])].map(
        ([key, label]) => (
          <button
            type="button"
            key={key}
            disabled={disabled}
            aria-pressed={kind === key}
            onClick={() => {
              if (kind === key) return;
              if (kind === "game") previous.current = value.program;
              const change = { ...value };
              delete change.program;
              delete change.film;
              if (key === "game") change.program = previous.current || starter;
              if (key === "film") change.film = true;
              onChange(change);
            }}
          >
            {key === "game" ? (
              <IoCodeSlashOutline />
            ) : key === "film" ? (
              <IoVideocamOutline />
            ) : (
              <IoSparklesOutline />
            )}
            {label}
          </button>
        ),
      )}
    </div>
  );
}

async function ask(path, kind, body, signal) {
  const response = await fetch("/api/agent/ai/world/" + path + "?kind=" + kind, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  if (response.ok && response.headers.get("content-type") === "video/mp4") {
    return new File([await response.blob()], "SuperNova-film.mp4", { type: "video/mp4" });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      [401, 403, 428].includes(response.status)
        ? "Connect your OpenRouter account in AI Genesis."
        : data.detail || "The provider is unavailable. Your draft is unchanged.",
    );
  return data;
}

function cost(model) {
  const rate = (v) => (v == null || Number(v) < 0 ? "variable" : "$" + Number((v * 1e6).toFixed(4)));
  return model.seconds
    ? model.seconds + "s silent clip · video pricing varies"
    : rate(model.input) + " input · " + rate(model.output) + " output per 1M tokens";
}

export function Studio({ value, onProgram, onClip, locked = false, onBusy }) {
  const kind = kindOf(value);
  const [models, list] = useState([]);
  const [selected, pick] = useState("");
  const [search, filter] = useState("");
  const matches = models.filter((m) =>
    (m.id + " " + m.name).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const [prompt, edit] = useState("");
  const [status, report] = useState("");
  const [error, warn] = useState("");
  const [reload, refresh] = useState(0);
  const [previous, save] = useState(null);
  const [ticket, remember] = useState("");
  const pending = useRef(null);
  const model = models.find((m) => m.id === selected);
  const film = kind === "film";
  const busy = Boolean(status);
  const account = (onCreatorDomain() ? mainOrigin : "") + "/settings/ai-delegates#connection";
  const canGenerate = !film || Boolean(onClip);
  useEffect(() => {
    if (!canGenerate) return;
    const abort = new AbortController();
    warn("");
    if (onCreatorDomain() || !authHeaders({}).Authorization) {
      warn("Connect your OpenRouter account in AI Genesis.");
      return;
    }
    ask("models", kind, {}, abort.signal)
      .then(({ models }) => {
        if (abort.signal.aborted) return;
        if (!models?.length) throw new Error("No compatible models available.");
        list(models);
      })
      .catch((e) => {
        if (!abort.signal.aborted) warn(e.message);
      });
    return () => abort.abort();
  }, [kind, canGenerate, reload]);
  useEffect(() => () => pending.current?.abort(), []);
  async function generate(resume = false) {
    if (pending.current || locked || (!resume && (!model || !prompt.trim()))) return;
    const c = new AbortController();
    pending.current = c;
    onBusy(true);
    warn("");
    report(film ? "Submitting film…" : "Writing program…");
    try {
      let output = resume
        ? { ticket }
        : await ask(
            "draft",
            kind,
            {
              model: model.id,
              prompt: prompt.trim(),
              ...(!film && value.program !== starter && { program: value.program }),
            },
            c.signal,
          );
      if (film) {
        if (c.signal.aborted) return;
        if (!output.ticket) throw new Error("Missing video job. Check OpenRouter.");
        const token = output.ticket;
        remember(token);
        for (let i = 0; i < 40; i++) {
          report("Rendering film · " + (i + 1));
          if (!resume || i) await new Promise((r) => setTimeout(r, 12000));
          if (c.signal.aborted) return;
          output = await ask("clip", "film", { ticket: token }, c.signal);
          if (output instanceof File) {
            if (!c.signal.aborted) {
              onClip(output);
              remember("");
              edit("");
            }
            return;
          }
        }
        throw new Error("Still rendering. Check again without submitting a new job.");
      }
      if (!output.program) throw new Error("No program returned.");
      if (!c.signal.aborted) {
        save(value.program);
        onProgram(output.program);
        edit("");
      }
    } catch (e) {
      if (!c.signal.aborted) warn(e.message || "Generation failed. Check your connection.");
    } finally {
      if (!c.signal.aborted) {
        pending.current = null;
        report("");
        onBusy(false);
      }
    }
  }
  if (film && !onClip) return <p>Play the post’s uploaded video as a full-screen loop.</p>;
  return (
    <div className="sn-studio">
      {!film && (
        <details>
          <summary>Edit JavaScript</summary>
          <textarea
            className="sn-source"
            aria-label="World program"
            spellCheck={false}
            maxLength={24000}
            disabled={locked || busy}
            value={value.program}
            onChange={(e) => onProgram(e.target.value)}
          />
          <p>
            Define frame with w, h, t, dt, x, y, down, tap and keys. Time is in seconds. The program runs
            locally without network or browser access.
          </p>
          <details>
            <summary>Drawing reference</summary>
            <pre>{`clear(color)
circle(x,y,radius,color)
rect(x,y,width,height,color)
tri(x1,y1,x2,y2,x3,y3,color)
line(x1,y1,x2,y2,width,color)
text(message,x,y,size,color)
photo(x,y,width,height)`}</pre>
            <p>
              Use #RRGGBB or #RRGGBBAA colors. Draw up to 600 items per frame. Read keys.ArrowLeft or
              keys.KeyW for controls. Use photo to draw the selected post image.
            </p>
          </details>
          <button
            type="button"
            disabled={locked || busy}
            onClick={() => {
              save(value.program);
              onProgram(starter);
            }}
          >
            Load starter
          </button>
        </details>
      )}
      {!film && previous !== null && (
        <button
          type="button"
          disabled={locked || busy}
          onClick={() => {
            onProgram(previous);
            save(null);
          }}
        >
          Undo replacement
        </button>
      )}
      <textarea
        rows="2"
        maxLength={3000}
        aria-label="Private instructions"
        disabled={busy || locked}
        placeholder={film ? "Describe a short film…" : "Build a game, change the physics, invent new rules…"}
        value={prompt}
        onChange={(e) => edit(e.target.value)}
      />
      {models.length > 0 && (
        <>
          {models.length > 8 && (
            <input
              type="search"
              aria-label="Find a model"
              placeholder="Search by provider or model"
              value={search}
              disabled={busy || locked}
              onChange={(e) => {
                filter(e.target.value);
                pick("");
              }}
            />
          )}
          <select
            aria-label="Generation model"
            value={selected}
            disabled={busy || locked}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">{matches.length ? "Choose model · newest first" : "No models found"}</option>
            {matches.map((m) => (
              <option value={m.id} key={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {model && (
            <p>
              {cost(model)} ·{" "}
              <a target="_blank" rel="noopener noreferrer" href={"https://openrouter.ai/" + model.id}>
                Rates ↗
              </a>
            </p>
          )}
          <p>
            {film
              ? "Only your instructions go to the video provider."
              : "Your instructions and edited code go to the model."}{" "}
            Uses your OpenRouter credits.
          </p>
          <div className="sn-generate">
            {ticket && !busy ? (
              <button type="button" disabled={locked} onClick={() => generate(true)}>
                Check video job
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || locked || !model || !prompt.trim()}
                onClick={() => generate()}
              >
                <IoSparklesOutline />
                {status || (film ? "Generate video" : "Generate program")}
              </button>
            )}
            {ticket && (
              <button
                type="button"
                onClick={() => {
                  pending.current?.abort();
                  pending.current = null;
                  onBusy(false);
                  report("");
                  if (!busy) remember("");
                  warn("The provider may still finish and charge for the submitted job.");
                }}
              >
                {busy ? "Stop checking" : "Dismiss job"}
              </button>
            )}
          </div>
        </>
      )}
      {!models.length && !error && <p role="status">Looking up models…</p>}
      {error && (
        <p role={error.startsWith("Connect") ? "status" : "alert"}>
          {error.startsWith("Connect") ? "Use your credits for AI generation." : error}{" "}
          <a href={account} target="_blank" rel="noopener noreferrer">
            Connect in AI Genesis ↗
          </a>{" "}
          <button type="button" disabled={busy} onClick={() => refresh((n) => n + 1)}>
            Retry
          </button>
        </p>
      )}
    </div>
  );
}
