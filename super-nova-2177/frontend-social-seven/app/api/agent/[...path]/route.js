import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { API_BASE_URL } from "@/utils/apiBase";
import { siteHost } from "@/utils/profileAddresses.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const drafts = new Set([
  "ai/delegates/persona-draft",
  "ai/world/models",
  "ai/world/draft",
  "ai/world/clip",
  "connector/actions/draft-ai-delegate-review",
  "connector/actions/draft-ai-delegate-comment",
  "connector/actions/draft-ai-delegate-post",
]);
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const result = (data, status = 200) => NextResponse.json(data, { status, headers });
const error = (detail, status = 400) => result({ detail }, status);
const connect = "Connect OpenRouter in AI Genesis to use your own credits on this device.";
const failed = "Could not reach your private agent. Try again shortly.";

function site(request) {
  const host = (request.headers.get("host") || "").toLowerCase();
  const local = !process.env.VERCEL && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  if (!local && (!siteHost(host) || host.endsWith(".vercel.app") || !/^[a-z0-9.-]+$/.test(host)))
    return null;
  const origin = (local ? "http://" : "https://") + host;
  const name = (key) => (local ? "sn-" : "__Host-sn-") + key;
  return {
    origin,
    read: (key) => request.cookies.get(name(key))?.value || "",
    set: (res, key, value, maxAge) =>
      res.cookies.set(name(key), value, {
        httpOnly: true,
        secure: !local,
        path: "/",
        sameSite: "lax",
        maxAge,
      }),
  };
}

// The OAuth code never reaches client components, Supabase or analytics scripts.
export async function GET(request, context) {
  const app = site(request);
  if (!app || (await context.params).path.join("/") !== "return") return error("Unavailable.", 404);
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code") || "";
  const [state, verifier, account, device] = app.read("pending").split(".");
  const valid = state && state === searchParams.get("state") && /^[a-zA-Z0-9._~-]{6,1024}$/.test(code);
  const location = app.origin + "/settings/ai-delegates?agent=" + (valid ? "finish" : "cancel");
  const res = NextResponse.redirect(location, { status: 303, headers });
  if (valid) {
    app.set(res, "pending", "", 0);
    app.set(
      res,
      "proof",
      Buffer.from(JSON.stringify({ code, verifier, account: Number(account), device })).toString(
        "base64url",
      ),
      180,
    );
  }
  return res;
}

export async function POST(request, context) {
  const app = site(request);
  const path = (await context.params).path.join("/");
  if (
    !app ||
    request.headers.get("origin") !== app.origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  ) {
    return error("Use the main SuperNova site.", 403);
  }
  if (
    !API_BASE_URL.startsWith("https://") &&
    !(!process.env.VERCEL && /^http:\/\/(?:localhost|127\.0\.0\.1)(:\d+)?$/.test(API_BASE_URL))
  )
    return error(failed, 503);
  const auth = request.headers.get("authorization") || "";
  const device = app.read("device");
  const linked = /^[a-f0-9]{64}$/.test(device);
  const backend = (target, method, id, body) =>
    fetch(API_BASE_URL + "/" + target, {
      method,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(path === "forget" ? 2200 : path.startsWith("ai/world/") ? 59000 : 31000),
      headers: { Authorization: auth, "Content-Type": "application/json", "X-SN-Device": id },
      body,
    });
  if (path === "forget") {
    // Revoke the encrypted record when possible. Always expire the
    // browser proof at sign-out, including during a backend outage.
    if (linked && /^Bearer \S+$/i.test(auth)) {
      await backend("ai/connection", "DELETE", device).catch(() => {});
    }
    const res = result({ connected: false });
    for (const key of ["pending", "proof", "device"]) app.set(res, key, "", 0);
    return res;
  }
  if (!/^Bearer \S+$/i.test(auth)) return error("Sign in to connect an agent.", 401);
  try {
    if (path === "start" || path === "status") {
      const id = linked ? device : randomBytes(32).toString("hex");
      const check = await backend("ai/connection", "GET", id);
      if (!check.ok) return error("Sign in again to manage this connection.", check.status);
      const { account, connected, model } = await check.json();
      if (!Number.isSafeInteger(account)) return error(failed, 502);
      if (path === "status") return result({ connected: linked && connected, model });
      const verifier = randomBytes(32).toString("base64url");
      const state = randomBytes(24).toString("hex");
      const url = new URL("https://openrouter.ai/auth");
      url.search = new URLSearchParams({
        state,
        callback_url: app.origin + "/api/agent/return",
        limit: "2",
        key_label: "SuperNova",
        code_challenge_method: "S256",
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      });
      const res = result({ url: url.href });
      app.set(res, "proof", "", 0);
      app.set(res, "pending", [state, verifier, account, id].join("."), 600);
      return res;
    }
    if (path === "finish") {
      const proof = app.read("proof");
      if (!proof) return error("This connection expired. Start again.");
      const {
        code,
        verifier,
        account,
        device: id,
      } = JSON.parse(Buffer.from(proof, "base64url").toString());
      const response = await backend(
        "ai/connection",
        "POST",
        id,
        JSON.stringify({ code, verifier, account }),
      );
      const res = response.ok
        ? result({ connected: true })
        : error("Could not connect this account. Start again in AI Genesis.", response.status);
      if (response.ok) app.set(res, "device", id, 90 * 86400);
      app.set(res, "proof", "", 0);
      return res;
    }
    if (path === "disconnect") {
      if (linked && !(await backend("ai/connection", "DELETE", device)).ok) return error(failed, 502);
      const res = result({ connected: false });
      for (const key of ["pending", "proof", "device"]) app.set(res, key, "", 0);
      return res;
    }
    if (!drafts.has(path)) return error("Unavailable.", 404);
    if (!linked) return error(connect, 428);
    const body = await request.text();
    if (Buffer.byteLength(body) > 4_000_000) return error("Choose smaller images for your AI draft.", 413);
    const studio = path.startsWith("ai/world/");
    if (studio && Buffer.byteLength(body) > 120000) return error("Shorten the draft.", 413);
    const kind = request.nextUrl.searchParams.get("kind") === "film" ? "film" : "game";
    const response = await backend(studio ? path + "?kind=" + kind : path, "POST", device, body);
    if (path === "ai/world/clip" && response.ok && response.headers.get("content-type") === "video/mp4") {
      return new Response(response.body, { headers: { ...headers, "Content-Type": "video/mp4", "X-Content-Type-Options": "nosniff" } });
    }
    const data = await response.json();
    if (!response.ok)
      return error(
        typeof data.detail === "string" ? data.detail : "Check your draft and try again.",
        response.status,
      );
    return result(data);
  } catch {
    return error(failed, 502);
  }
}
