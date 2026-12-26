"use client";

import { useEffect, useRef, useState } from "react";
import { IoCodeSlashOutline, IoSparklesOutline } from "react-icons/io5";
import { authHeaders } from "@/utils/authSession";
import { onCreatorDomain, mainOrigin } from "@/utils/profileAddresses.mjs";
import { starter } from "./program.mjs";
import "./studio.css";

export const kindOf = (value) =>
  value?.film ? "film" : typeof value?.program === "string" ? "game" : "flight";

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

// Only rendering fields are replaced. Never copy private instructions, a model
// choice or an old fork permission into a public draft when undoing an edit.
function rendering(world) {
  if (world.film) return { film: true };
  if (typeof world.program === "string") return { program: world.program };
  return {};
}

export function Studio({ value, onChange, onClip, video, locked = false, onBusy }) {
  const [tools, expand] = useState("");
  const [previous, save] = useState(null);
  const [models, list] = useState([]);
  const [selected, pick] = useState("");
  const [search, filter] = useState("");
  const [prompt, edit] = useState("");
  const [status, report] = useState("");
  const [error, warn] = useState("");
  const [reload, refresh] = useState(0);
  const [ticket, remember] = useState("");
  const pending = useRef(null);
  const clipTarget = useRef(onClip);
  const canAttach = !!onClip;
  const ai = tools === "ai";
  const code = tools === "code";
  const programmed = typeof value.program === "string";
  const busy = Boolean(status);
  const account = (onCreatorDomain() ? mainOrigin : "") + "/settings/ai-delegates#connection";
  const matches = models.filter((m) =>
    (canAttach || m.kind !== "film") && (m.id + " " + m.name + " " + m.group).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const model = matches.find((m) => m.key === selected);
  const film = !!ticket || model?.kind === "film";
  const replace = (next, undo = false) => {
    const world = { ...value };
    delete world.program;
    delete world.film;
    save(undo ? null : rendering(value));
    onChange({ ...world, ...next });
  };
  const setProgram = (program) => (programmed ? onChange({ ...value, program }) : replace({ program }));

  useEffect(() => {
    clipTarget.current = onClip;
  }, [onClip]);
  // Only an incompatible video choice needs clearing after a media change.
  useEffect(() => {
    if (!canAttach && selected.startsWith("film:") && !ticket) {
      pick("");
      filter("");
    }
  }, [canAttach, selected, ticket]);
  useEffect(() => {
    if (!ai || ticket) return;
    const abort = new AbortController();
    warn("");
    list([]);
    if (onCreatorDomain() || !authHeaders({}).Authorization) {
      warn("Connect your OpenRouter account in AI Genesis.");
      return;
    }
    // Keep the other catalog usable if one capability is unavailable.
    const kinds = canAttach ? ["game", "film"] : ["game"];
    Promise.allSettled(
      kinds.map(async (kind) => {
        const { models } = await ask("models", kind, {}, abort.signal);
        if (!models?.length) throw new Error("No compatible models available.");
        return models.map((m) => ({
          ...m,
          kind,
          key: kind + ":" + m.id,
          group: kind === "film" ? "Video" : "Interactive code",
        }));
      }),
    ).then((results) => {
      if (abort.signal.aborted) return;
      const choices = results.flatMap((result) => result.value || []);
      list(choices);
      if (!choices.length) warn(results[0].reason.message);
      else if (results.some((result) => result.status === "rejected")) warn("Some models couldn’t load.");
    });
    return () => abort.abort();
  }, [ai, canAttach, reload, ticket]);
  useEffect(() => () => pending.current?.abort(), []);
  async function generate(resume = false) {
    if (pending.current || locked || (film && !canAttach) || (!resume && (!model || !prompt.trim())))
      return;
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
            model.kind,
            {
              model: model.id,
              prompt: prompt.trim(),
              ...(!film && programmed && value.program !== starter && { program: value.program }),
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
              if (!clipTarget.current) {
                throw new Error("Remove the other attachment, then check the video job again.");
              }
              clipTarget.current(output);
              remember("");
              expand("");
              edit("");
            }
            return;
          }
        }
        throw new Error("Still rendering. Check again without submitting a new job.");
      }
      if (!output.program) throw new Error("No program returned.");
      if (!c.signal.aborted) {
        replace({ program: output.program });
        expand("code");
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
  return (
    <div className="sn-studio">
      <div className="sn-studio-tools">
        <button
          type="button"
          aria-expanded={ai}
          disabled={locked || busy || !!ticket}
          onClick={() => expand(ai ? "" : "ai")}
        >
          <IoSparklesOutline aria-hidden="true" /> Create with AI
        </button>
        <button
          type="button"
          aria-expanded={code}
          disabled={locked || busy || !!ticket}
          onClick={() => expand(code ? "" : "code")}
        >
          <IoCodeSlashOutline aria-hidden="true" /> Edit code
        </button>
      </div>
      {video && !programmed && (
        <label className="sn-cinema">
          <input
            type="checkbox"
            checked={!!value.film}
            disabled={locked || busy}
            onChange={(event) => replace(event.target.checked ? { film: true } : {})}
          />
          Play full screen instead of in the folds
        </label>
      )}
      {code && (
        <div className="sn-editor">
          {!programmed && <p>Edit the example or choose Use starter to apply it.</p>}
          <textarea
            className="sn-source"
            aria-label="World program"
            spellCheck={false}
            maxLength={24000}
            disabled={locked || busy}
            value={value.program ?? starter}
            onChange={(e) => setProgram(e.target.value)}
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
              keys.KeyW for controls. Use photo to draw the post image or current video frame.
            </p>
          </details>

          <div className="sn-editor-actions">
            <button
              type="button"
              disabled={locked || busy || value.program === starter}
              onClick={() => replace({ program: starter })}
            >
              {programmed ? "Load starter" : "Use starter"}
            </button>
            {programmed && (
              <button
                type="button"
                disabled={locked || busy}
                onClick={() => {
                  replace({});
                  expand("");
                }}
              >
                Use origami
              </button>
            )}
          </div>
        </div>
      )}
      {previous && (!previous.film || video) && !ticket && (
        <button
          type="button"
          className="sn-undo"
          disabled={locked || busy}
          onClick={() => {
            replace(previous, true);
            expand(typeof previous.program === "string" ? "code" : "");
          }}
        >
          Undo replacement
        </button>
      )}
      {ai && (
        <div className="sn-editor">
          <p>Private instructions · sent to your model when you generate</p>
          <textarea
            rows="2"
            maxLength={3000}
            aria-label="Private instructions"
            disabled={busy || locked || !!ticket}
            placeholder="What should happen in this universe?"
            value={prompt}
            onChange={(e) => edit(e.target.value)}
          />
          {!ticket && models.length > 0 && (
            <>
              {(models.length > 8 || search) && (
                <input
                  type="search"
                  aria-label="Find a model"
                  placeholder="Find a model"
                  disabled={locked || busy}
                  value={search}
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
                <option value="">{matches.length ? "Choose a model" : "No models found"}</option>
                {["Interactive code", "Video"].map((group) => {
                  const options = matches.filter((m) => m.group === group);
                  return options.length ? (
                    <optgroup key={group} label={group}>
                      {options.map((m) => (
                        <option value={m.key} key={m.key}>
                          {m.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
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
                  ? "The clip becomes your post’s video. "
                  : programmed && value.program !== starter && "Your edited code goes to the model too. "}
                Generate uses your OpenRouter credits.
              </p>
            </>
          )}
          {ticket && !canAttach && <p>Remove the other attachment to collect your video.</p>}
          {(models.length > 0 || ticket) && (
            <div className="sn-generate">
              {ticket && !busy ? (
                <button type="button" disabled={locked || !canAttach} onClick={() => generate(true)}>
                  Check video job
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || locked || !model || !prompt.trim() || (film && !canAttach)}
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
          )}
          {!models.length && !ticket && !error && <p role="status">Looking up models…</p>}
          {error && (
            <p role={error.startsWith("Connect") ? "status" : "alert"}>
              {error.startsWith("Connect") ? (
                <>
                  Use your credits for AI generation.{" "}
                  <a href={account} target="_blank" rel="noopener noreferrer">
                    Connect in AI Genesis ↗
                  </a>
                </>
              ) : (
                error
              )}{" "}
              {!ticket && (
                <button type="button" disabled={busy} onClick={() => refresh((n) => n + 1)}>
                  Retry
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
